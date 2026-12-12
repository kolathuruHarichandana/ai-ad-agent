from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Literal
from datetime import datetime, timezone
from graph import build_graph
from nodes.regenerate import regenerate_variant
from nodes.image_pipeline import run_image_ad_pipeline
from supabase import create_client
import os
import uuid
from dotenv import load_dotenv

load_dotenv()

supabase_url = os.getenv("SUPABASE_URL")
supabase_service_key = os.getenv("SUPABASE_SERVICE_KEY")
supabase_admin = (
    create_client(supabase_url, supabase_service_key)
    if supabase_url and supabase_service_key
    else None
)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

agent = build_graph()


class AdRequest(BaseModel):
    brief: str
    platform: str
    niche: str = ""
    focus: str = ""


class RegenerateRequest(BaseModel):
    brief: str
    platform: str
    niche: str = ""
    focus: str = ""
    variant_index: Optional[int] = None
    current_variant: Optional[Dict] = None
    review_feedback: Optional[str] = None


class ImageAdRequest(BaseModel):
    brief: str
    platform: str
    niche: str = ""
    variant: Dict
    variant_index: int
    campaign_id: Optional[str] = None
    user_id: Optional[str] = None      # ignored: the user comes from the login token
    parent_id: Optional[str] = None    # set when improving an existing image version
    user_feedback: Optional[str] = None


class ImageStatusRequest(BaseModel):
    status: Literal["awaiting_user", "user_approved", "changes_requested", "rejected"]
    feedback: Optional[str] = None


BUCKET = "ad-images"


def _now():
    return datetime.now(timezone.utc).isoformat()


def require_storage():
    if not supabase_admin:
        raise HTTPException(503, "Supabase storage not configured on the backend.")


def current_user_id(authorization: Optional[str] = Header(None)) -> str:
    """Verify the Supabase login token sent by the frontend and return the
    user's id. The backend writes with the service key (which bypasses RLS),
    so every write must be tied to the verified user, never a client-sent id."""
    require_storage()
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "You are not signed in. Please sign in again.")
    token = authorization.split(" ", 1)[1].strip()
    try:
        result = supabase_admin.auth.get_user(token)
    except Exception:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    if not result or not getattr(result, "user", None):
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    return result.user.id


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


@app.post("/generate-ad")
def generate_ad(request: AdRequest):
    combined_brief = request.brief
    if request.focus:
        combined_brief += f" Focus on: {request.focus}."

    initial_state = {
        "brief": combined_brief,
        "platform": request.platform,
        "niche": request.niche or "general",
        "copy_variants": None,
        "selected_copy": None,
        "review": None,
        "review_feedback": None,
        "approved": False,
        "revision_count": 0,
        "research_notes": None,
    }

    final_state = agent.invoke(initial_state)

    return {
        "copy_variants": final_state["copy_variants"],
        "review": final_state["review"],
        "approved": final_state["approved"],
        "revisions_used": final_state["revision_count"],
    }


@app.post("/regenerate-ad")
def regenerate_ad(request: RegenerateRequest):
    combined_brief = request.brief
    if request.focus:
        combined_brief += f" Focus on: {request.focus}."

    try:
        variant, review = regenerate_variant(
            brief=combined_brief,
            platform=request.platform,
            niche=request.niche or "general",
            current_variant=request.current_variant,
            feedback=request.review_feedback,
        )
        return {"success": True, "variant": variant, "review": review}
    except Exception as e:
        return {"success": False, "error": str(e)}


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
        return {"success": False, "error": str(e)}

    ext = "png" if "png" in mime_type else "jpg"
    file_path = f"{user_id}/{uuid.uuid4()}.{ext}"
    try:
        supabase_admin.storage.from_(BUCKET).upload(file_path, image_bytes, {"content-type": mime_type})
    except Exception as e:
        return {"success": False, "error": f"Could not save the image: {e}"}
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
            "ai_status": "ai_approved" if review.get("verdict") == "APPROVED" else "ai_needs_revision",
            "user_status": "awaiting_user",  # AI approval never means user approval
        }).execute()
    except Exception as e:
        # Don't leave an orphaned file in storage if the record couldn't be saved.
        try:
            supabase_admin.storage.from_(BUCKET).remove([file_path])
        except Exception:
            pass
        return {"success": False, "error": f"Could not save the image record: {e}"}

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
    except Exception as e:
        raise HTTPException(500, f"Could not update the image status: {e}")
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
        except Exception as e:
            raise HTTPException(502, f"Could not delete the image file, nothing was deleted. Please try again. ({e})")

    try:
        supabase_admin.table("image_assets").delete().eq("id", asset["id"]).eq("user_id", user_id).execute()
    except Exception as e:
        raise HTTPException(500, f"The image file was removed but its record could not be deleted. Please try again. ({e})")

    return {"success": True, "deleted_id": asset["id"]}


@app.get("/")
def health_check():
    return {"status": "AdCraft AI backend is running"}