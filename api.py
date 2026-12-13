from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, field_validator
from typing import Optional, Dict, Literal
from datetime import datetime, timezone
from auth import verified_user_id
from graph import build_graph, next_step
from nodes.regenerate import regenerate_variant
from nodes.image_generator import ImageGenerationError
from nodes.image_pipeline import run_image_ad_pipeline
import usage
from video.routes import delete_video, router as video_router
from supabase import create_client
import json
import logging
import os
import uuid
from dotenv import load_dotenv

load_dotenv()
log = logging.getLogger("adcraft.api")

supabase_url = os.getenv("SUPABASE_URL")
supabase_service_key = os.getenv("SUPABASE_SERVICE_KEY")
supabase_admin = (
    create_client(supabase_url, supabase_service_key)
    if supabase_url and supabase_service_key
    else None
)

# The interactive API pages list every route, so they are off unless API_DOCS=1 is set.
app = FastAPI(**({} if os.getenv("API_DOCS") == "1" else {"openapi_url": None}))

MAX_BODY_BYTES = 1024 * 1024  # plain JSON requests; large video uploads have their own limit


class SafeErrors:
    """Turns unexpected crashes into a normal JSON answer. It sits inside the CORS layer, so the
    browser can read the answer instead of reporting that the backend can't be reached."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        size = dict(scope["headers"]).get(b"content-length", b"0")
        limited = scope["path"] != "/video-ads/upload-large"
        if limited and size.isdigit() and int(size) > MAX_BODY_BYTES:
            return await JSONResponse({"detail": "That request is too large."}, 413)(scope, receive, send)
        started, received = False, 0

        async def counted_receive():
            """Also stops requests that don't say how large they are."""
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if limited and received > MAX_BODY_BYTES:
                raise HTTPException(413, "That request is too large.")
            return message

        async def tracked_send(message):
            nonlocal started
            started = started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self.app(scope, counted_receive, tracked_send)
        except Exception:
            log.exception("Unexpected error on %s", scope["path"])
            if started:
                raise
            await JSONResponse({"detail": "Something went wrong on the server. Please try again."}, 500)(scope, receive, send)


app.add_middleware(SafeErrors)  # added first, so it runs inside the CORS layer
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    """Says which field is wrong without sending the rejected text back."""
    return JSONResponse({"detail": [{"loc": [str(x) for x in e["loc"]], "msg": e["msg"]} for e in exc.errors()]}, 422)


agent = build_graph()

# Phase 5 video ads live in their own package (video/), separate from text and image.
app.include_router(video_router)


class BriefFields(BaseModel):
    """Limits keep one request from using up a large amount of AI quota."""
    brief: str = Field(max_length=5000)
    platform: str = Field(min_length=1, max_length=50)
    niche: str = Field("", max_length=200)

    @field_validator("brief")
    @classmethod
    def brief_not_blank(cls, value):
        if not value.strip():
            raise ValueError("Describe your product or offer first.")
        return value


def _short_copy(variant: Optional[Dict]) -> Optional[Dict]:
    if variant is not None and len(json.dumps(variant)) > 10000:
        raise ValueError("This ad copy is too long.")
    return variant


class AdRequest(BriefFields):
    focus: str = Field("", max_length=1000)


class RegenerateRequest(BriefFields):
    focus: str = Field("", max_length=1000)
    variant_index: Optional[int] = None
    current_variant: Optional[Dict] = None
    review_feedback: Optional[str] = Field(None, max_length=5000)
    campaign_id: Optional[str] = None  # when set, the new copy is saved to this campaign

    _copy_size = field_validator("current_variant")(_short_copy)


class ImageAdRequest(BriefFields):
    variant: Dict
    variant_index: int
    campaign_id: Optional[str] = None
    user_id: Optional[str] = None      # ignored: the user comes from the login token
    parent_id: Optional[str] = None    # set when improving an existing image version
    user_feedback: Optional[str] = Field(None, max_length=2000)

    _copy_size = field_validator("variant")(_short_copy)


class ImageStatusRequest(BaseModel):
    status: Literal["awaiting_user", "user_approved", "changes_requested", "rejected"]
    feedback: Optional[str] = Field(None, max_length=2000)


BUCKET = "ad-images"


def _now():
    return datetime.now(timezone.utc).isoformat()


def require_storage():
    if not supabase_admin:
        raise HTTPException(503, "Supabase storage not configured on the backend.")


def current_user_id(authorization: Optional[str] = Header(None)) -> str:
    require_storage()
    return verified_user_id(authorization, supabase_admin)


def _owned_asset(asset_id: str, user_id: str) -> Dict:
    """Return the image row if it exists and belongs to this user; 404 otherwise
    (same answer for 'missing' and 'not yours', so ids can't be probed)."""
    try:
        rows = supabase_admin.table("image_assets").select("*").eq("id", asset_id).limit(1).execute().data
    except Exception:
        rows = []
    if not rows or rows[0]["user_id"] != user_id:
        raise HTTPException(404, "Image not found.")
    return rows[0]


def _owned_campaign(campaign_id: str, user_id: str) -> Dict:
    """The campaign row if it belongs to this user; 404 otherwise."""
    try:
        rows = supabase_admin.table("campaigns").select("*").eq("id", campaign_id).eq("user_id", user_id).limit(1).execute().data
    except Exception:
        rows = []
    if not rows:
        raise HTTPException(404, "Campaign not found.")
    return rows[0]


def _ai_error(e: Exception) -> str:
    """A reason the user can act on. The full error goes to the server log, never to the browser."""
    log.error("AI request failed", exc_info=e)
    if isinstance(e, ImageGenerationError):
        return "The image service couldn't make an image right now. Please try again in a minute."
    text = str(e)
    if "RESOURCE_EXHAUSTED" in text or "429" in text:
        return "The AI usage limit was reached. Please try again later."
    if "UNAVAILABLE" in text or "503" in text or "overloaded" in text:
        return "The AI is overloaded right now. Please try again in a minute."
    if "API key" in text or "API_KEY" in text or "PERMISSION_DENIED" in text:
        return "The AI refused the request. Check the API key on the server."
    if isinstance(e, json.JSONDecodeError):
        return "The AI's answer couldn't be read. Please try again."
    return "The AI request failed. Please try again."


# The reviewers return this feedback, with every score at 0, when Gemini's answer was unreadable.
UNREADABLE_REVIEWS = ("Reviewer response could not be parsed.", "Image review response could not be parsed.")


def _honest_review(review: Optional[Dict]) -> Dict:
    """A review that never happened must not look like a score of 0."""
    if review and review.get("feedback") not in UNREADABLE_REVIEWS:
        return review
    return {"verdict": None, "error": "The AI reviewer's answer couldn't be read.", "suggestions": []}


def _next_version(user_id: str, campaign_id: Optional[str], variant_index: int, parent: Optional[Dict]) -> int:
    if campaign_id:
        rows = (supabase_admin.table("image_assets").select("version")
                .eq("user_id", user_id).eq("campaign_id", campaign_id)
                .eq("variant_index", variant_index)
                .order("version", desc=True).limit(1).execute().data)
        return (rows[0]["version"] or 0) + 1 if rows else 1
    return (parent.get("version") or 1) + 1 if parent else 1


def _improvement_brief(parent: Dict, user_feedback: Optional[str]) -> str:
    """What the art director should change compared with the previous version."""
    review = parent.get("review") or {}
    parts = [f"Previous image version {parent.get('version') or 1} showed: {parent.get('prompt') or 'unknown scene'}"]
    if user_feedback:
        parts.append("The client reviewed it and asked for these changes (HIGHEST PRIORITY, "
                     f"follow them exactly, keep everything else that worked):\n{user_feedback}")
    else:
        parts.append("The client was not happy with it and asked for an improved version.")
    if review.get("feedback"):
        parts.append(f"AI reviewer notes on that version: {review['feedback']}")
    if review.get("suggestions"):
        parts.append("AI suggestions: " + "; ".join(review["suggestions"]))
    return "\n\n".join(parts)


def _first_state(request: AdRequest) -> Dict:
    combined_brief = request.brief
    if request.focus:
        combined_brief += f" Focus on: {request.focus}."

    return {
        "brief": combined_brief,
        "platform": request.platform,
        "niche": request.niche or "general",
        "copy_variants": None,
        "selected_copy": None,
        "review": None,
        "review_feedback": None,
        "approved": False,
        "revision_count": 0,
        "content_notes": None,
        "research_notes": None,
        "strategy": None,
    }


def _ad_reply(final_state: Dict) -> Dict:
    return {
        "copy_variants": final_state["copy_variants"],
        "review": _honest_review(final_state["review"]),
        "approved": final_state["approved"],
        "revisions_used": final_state["revision_count"],
    }


NO_COPY = "The AI didn't return any ad copy. Please try again."


@app.post("/generate-ad")
def generate_ad(request: AdRequest, user_id: str = Depends(current_user_id)):
    give_back = usage.take(user_id, "text")
    try:
        final_state = agent.invoke(_first_state(request))
    except Exception as e:
        give_back()
        raise HTTPException(502, _ai_error(e))
    if not final_state.get("copy_variants"):
        give_back()
        raise HTTPException(502, NO_COPY)
    return _ad_reply(final_state)


@app.post("/generate-ad/stream")
def generate_ad_with_progress(request: AdRequest, user_id: str = Depends(current_user_id)):
    """The same work as /generate-ad, sent as one JSON object per line: {"step"} each time a step
    really starts, then {"result"} or {"error"}."""
    give_back = usage.take(user_id, "text")  # before the answer starts, so a reached limit is a normal 429

    def lines():
        state = _first_state(request)
        yield {"step": "understand"}
        try:
            for update in agent.stream(state, stream_mode="updates"):
                for node, changes in update.items():
                    state = {**state, **changes}
                    step = next_step(node, state)
                    if step:
                        yield {"step": step}
            if not state.get("copy_variants"):
                give_back()
                yield {"error": NO_COPY}
                return
            reply = _ad_reply(state)
        except Exception as e:
            give_back()
            yield {"error": _ai_error(e)}
            return
        yield {"result": reply}

    return StreamingResponse((json.dumps(line) + "\n" for line in lines()), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@app.post("/regenerate-ad")
def regenerate_ad(request: RegenerateRequest, user_id: str = Depends(current_user_id)):
    if request.campaign_id:
        variants = _owned_campaign(request.campaign_id, user_id).get("copy_variants") or []
        if request.variant_index is None or not 0 <= request.variant_index < len(variants):
            raise HTTPException(400, "That copy variant isn't part of this campaign.")

    combined_brief = request.brief
    if request.focus:
        combined_brief += f" Focus on: {request.focus}."

    give_back = usage.take(user_id, "text")
    try:
        variant, review = regenerate_variant(
            brief=combined_brief,
            platform=request.platform,
            niche=request.niche or "general",
            current_variant=request.current_variant,
            feedback=request.review_feedback,
        )
    except Exception as e:
        give_back()
        return {"success": False, "error": _ai_error(e)}

    score = (review or {}).get("score")
    saved = False
    if request.campaign_id:
        try:
            # Read the row again: another variant may have been regenerated meanwhile.
            variants = list(_owned_campaign(request.campaign_id, user_id)["copy_variants"])
            variants[request.variant_index] = {**variant, "_score": score} if score is not None else variant
            saved = bool(supabase_admin.table("campaigns").update({"copy_variants": variants})
                         .eq("id", request.campaign_id).eq("user_id", user_id).execute().data)
        except Exception:
            log.exception("Saving regenerated copy failed")
    return {"success": True, "variant": variant, "review": review, "saved": saved}


@app.delete("/campaigns/{campaign_id}")
def delete_campaign(campaign_id: str, user_id: str = Depends(current_user_id)):
    """Deletes a campaign with its images, videos and their files. The campaign row goes last,
    so if anything fails the user still sees the campaign and can try again."""
    campaign = _owned_campaign(campaign_id, user_id)
    deleted = {}
    for table, remove in (("image_assets", delete_image), ("video_assets", delete_video)):
        try:
            rows = supabase_admin.table(table).select("id").eq("user_id", user_id).eq("campaign_id", str(campaign["id"])).execute().data
        except Exception:
            raise HTTPException(502, "Couldn't check what belongs to this campaign. Please try again.")
        for row in rows:
            remove(row["id"], user_id)
        deleted[table] = len(rows)
    try:
        supabase_admin.table("campaigns").delete().eq("id", campaign["id"]).eq("user_id", user_id).execute()
    except Exception:
        log.exception("Deleting campaign failed")
        raise HTTPException(500, "Its images and videos were deleted, but the campaign itself couldn't be. Please try again.")
    return {"success": True, "deleted_id": campaign["id"], "images": deleted["image_assets"], "videos": deleted["video_assets"]}


@app.post("/generate-image-ad")
def generate_image_ad(request: ImageAdRequest, user_id: str = Depends(current_user_id)):
    if request.user_id and request.user_id != user_id:
        raise HTTPException(403, "You can only create images for your own account.")

    campaign_id = request.campaign_id
    variant_index = request.variant_index
    parent = None
    initial_feedback = None

    if request.parent_id:
        # Improving an existing version: keep it, record the request on it,
        # and create a NEW version linked to it.
        parent = _owned_asset(request.parent_id, user_id)
    elif campaign_id:
        _owned_campaign(campaign_id, user_id)

    give_back = usage.take(user_id, "image")
    if parent:
        campaign_id = parent.get("campaign_id")
        variant_index = parent.get("variant_index") if parent.get("variant_index") is not None else variant_index
        feedback_text = (request.user_feedback or "").strip() or None
        supabase_admin.table("image_assets").update({
            "user_status": "changes_requested",
            "user_feedback": feedback_text,
            "user_decided_at": _now(),
        }).eq("id", parent["id"]).execute()
        initial_feedback = _improvement_brief(parent, feedback_text)

    try:
        image_bytes, mime_type, review, visual_prompt, revisions_used = run_image_ad_pipeline(
            brief=request.brief,
            platform=request.platform,
            niche=request.niche or "general",
            variant=request.variant,
            initial_feedback=initial_feedback,
        )
    except Exception as e:
        give_back()
        return {"success": False, "error": _ai_error(e)}
    review = _honest_review(review)

    ext = "png" if "png" in mime_type else "jpg"
    file_path = f"{user_id}/{uuid.uuid4()}.{ext}"
    try:
        supabase_admin.storage.from_(BUCKET).upload(file_path, image_bytes, {"content-type": mime_type})
    except Exception:
        log.exception("Image upload failed")
        give_back()
        return {"success": False, "error": "The image was made but couldn't be saved. Please try again."}
    public_url = supabase_admin.storage.from_(BUCKET).get_public_url(file_path)

    try:
        row = supabase_admin.table("image_assets").insert({
            "user_id": user_id,
            "campaign_id": campaign_id,
            "variant_index": variant_index,
            "prompt": visual_prompt,
            "platform": request.platform,
            "niche": request.niche,
            "image_url": public_url,
            "storage_path": file_path,
            "status": "completed",
            "review": review,
            "aspect_ratio": "9:16",
            "revisions_used": revisions_used,
            "version": _next_version(user_id, campaign_id, variant_index, parent),
            "parent_id": parent["id"] if parent else None,
            # null = the AI review failed (review.error says why)
            "ai_status": None if review.get("error") else "ai_approved" if review.get("verdict") == "APPROVED" else "ai_needs_revision",
            "user_status": "awaiting_user",  # AI approval never means user approval
        }).execute()
    except Exception:
        log.exception("Saving the image record failed")
        give_back()
        # Don't leave an orphaned file in storage if the record couldn't be saved.
        try:
            supabase_admin.storage.from_(BUCKET).remove([file_path])
        except Exception:
            pass
        return {"success": False, "error": "The image was made but its record couldn't be saved. Please try again."}

    return {
        "success": True,
        "image_url": public_url,
        "review": review,
        "asset": row.data[0] if row.data else None,
    }


@app.patch("/image-assets/{asset_id}/status")
def update_image_status(asset_id: str, request: ImageStatusRequest, user_id: str = Depends(current_user_id)):
    asset = _owned_asset(asset_id, user_id)
    changes = {"user_status": request.status, "user_decided_at": _now()}
    if request.feedback is not None:
        changes["user_feedback"] = request.feedback.strip() or None
    try:
        row = supabase_admin.table("image_assets").update(changes).eq("id", asset["id"]).execute()
    except Exception:
        log.exception("Image status update failed")
        raise HTTPException(500, "Couldn't save your decision. Please try again.")
    return {"success": True, "asset": row.data[0] if row.data else {**asset, **changes}}


@app.delete("/image-assets/{asset_id}")
def delete_image(asset_id: str, user_id: str = Depends(current_user_id)):
    """Delete ONE image version: its file in Storage, then its database row.
    The campaign and other versions are untouched (children keep existing,
    their parent link is set to null by the foreign key)."""
    asset = _owned_asset(asset_id, user_id)
    path = asset.get("storage_path") or ""

    if path:
        if not path.startswith(f"{user_id}/"):
            raise HTTPException(403, "This image file does not belong to your account.")
        try:
            # Removing a file that is already gone is not an error, so a retry
            # after a half-finished delete still succeeds.
            supabase_admin.storage.from_(BUCKET).remove([path])
        except Exception:
            log.exception("Deleting the image file failed")
            raise HTTPException(502, "Couldn't delete the image file, so nothing was deleted. Please try again.")

    try:
        supabase_admin.table("image_assets").delete().eq("id", asset["id"]).eq("user_id", user_id).execute()
    except Exception:
        log.exception("Deleting the image record failed")
        raise HTTPException(500, "The image file was removed but its record couldn't be deleted. Please try again.")

    return {"success": True, "deleted_id": asset["id"]}


@app.get("/usage")
def my_usage(user_id: str = Depends(current_user_id)):
    return usage.today(user_id)


@app.get("/")
def health_check():
    return {"status": "AdCraft AI backend is running"}