"""FastAPI routes for video ads (mounted by api.py). Separate from the text/image endpoints."""
import asyncio
import logging
import shutil
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Literal, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from PIL import Image
from pydantic import BaseModel, Field

import usage
from auth import verified_user_id

from . import analysis, jobs, media
from .config import (
    ALLOWED_DURATIONS,
    END_CARD_SECONDS,
    IMAGE_TYPES,
    LOGO_BUCKET,
    MAX_SOURCES,
    MAX_STORED_BYTES,
    MAX_UPLOAD_BYTES,
    MAX_UPLOADS_PER_DAY,
    OUTPUT_BUCKET,
    SOURCES_BUCKET,
    VIDEO_TYPES,
    WORK_DIR,
    supabase_admin,
)
from .graph import build_plan_graph, build_render_graph, new_job_dir

router = APIRouter()
log = logging.getLogger("adcraft.video")
_plan_graph = build_plan_graph()
_render_graph = build_render_graph()
ALLOWED_EXTS = set(VIDEO_TYPES.values()) | set(IMAGE_TYPES.values()) | {"jpeg"}


# ---------- auth & ownership ----------

def video_user_id(authorization: Optional[str] = Header(None)) -> str:
    return verified_user_id(authorization, supabase_admin())


def _check_sources(user_id: str, sources: List["SourceIn"]):
    if not sources:
        raise HTTPException(400, "Add at least one clip or photo.")
    if len(sources) > MAX_SOURCES:
        raise HTTPException(400, f"Use at most {MAX_SOURCES} clips or photos.")
    for s in sources:
        p = s.path
        if not p.startswith(f"{user_id}/") or ".." in p or "\\" in p or p.count("/") != 1:
            # same message for "not yours" and "malformed" so paths can't be probed
            raise HTTPException(403, "One of the files doesn't belong to your account.")
        if p.rsplit(".", 1)[-1].lower() not in ALLOWED_EXTS:
            raise HTTPException(400, f"{s.name or 'A file'} isn't a supported video or photo type.")


def _owned_video(asset_id: str, user_id: str) -> Dict:
    try:
        rows = supabase_admin().table("video_assets").select("*").eq("id", asset_id).limit(1).execute().data
    except Exception:  # noqa: BLE001
        raise HTTPException(404, "Video not found.")
    if not rows or rows[0]["user_id"] != user_id:
        raise HTTPException(404, "Video not found.")
    return rows[0]


def _normalize_link(raw: Optional[str]):
    text = (raw or "").strip()
    if not text:
        return None
    if not text.lower().startswith(("http://", "https://")):
        text = "https://" + text
    u = urlparse(text)
    if u.scheme not in ("http", "https") or "." not in (u.hostname or "") or " " in text:
        return None
    return text


def _display_link(href: str) -> str:
    s = href.split("://", 1)[-1]
    s = s[4:] if s.lower().startswith("www.") else s
    return s.rstrip("/")


# ---------- request models ----------

class SourceIn(BaseModel):
    path: str = Field(max_length=200)
    name: Optional[str] = Field("", max_length=300)


class CopyIn(BaseModel):
    hook: str = Field("", max_length=1000)
    body: str = Field("", max_length=5000)
    cta: str = Field("", max_length=300)


class PlanRequest(BaseModel):
    sources: List[SourceIn]
    copy_text: CopyIn = Field(alias="copy")
    brief: str = Field("", max_length=5000)
    platform: str = Field("Instagram", max_length=50)
    niche: str = Field("", max_length=200)
    duration: int = 20
    feedback: Optional[str] = Field(None, max_length=2000)
    parent_id: Optional[str] = None

    model_config = {"populate_by_name": True}


class SceneIn(BaseModel):
    source: int
    start: float = Field(allow_inf_nan=False)
    end: float = Field(allow_inf_nan=False)
    caption: str = Field("", max_length=300)


class AudioIn(BaseModel):
    muted: bool = False
    volume: float = Field(1.0, ge=0, le=2, allow_inf_nan=False)


class EndCardIn(BaseModel):
    cta: str = Field("", max_length=100)
    link: Optional[str] = Field(None, max_length=500)
    show_qr: bool = True


class RenderRequest(BaseModel):
    sources: List[SourceIn]
    scenes: List[SceneIn]
    audio: AudioIn = AudioIn()
    end_card: EndCardIn = EndCardIn()
    copy_text: CopyIn = Field(alias="copy")
    brief: str = Field("", max_length=5000)
    platform: str = Field("Instagram", max_length=50)
    niche: str = Field("", max_length=200)
    campaign_id: Optional[str] = None
    variant_index: Optional[int] = None
    parent_id: Optional[str] = None
    user_feedback: Optional[str] = Field(None, max_length=2000)
    analysis: Optional[List[Dict]] = None   # per-source analysis from the plan step, stored with the version
    planner: Optional[str] = None
    caption_style: Literal["words", "slide", "static"] = "words"

    model_config = {"populate_by_name": True}


class VideoStatusRequest(BaseModel):
    status: Literal["awaiting_user", "user_approved", "changes_requested", "rejected"]
    feedback: Optional[str] = Field(None, max_length=2000)


def _start_job(user_id: str, kind: str, work, counts_as: Optional[str] = None):
    """counts_as: the daily limit this job uses up. A job that fails doesn't count."""
    give_back = usage.take(user_id, counts_as) if counts_as else lambda: None

    def counted(progress):
        try:
            return work(progress)
        except Exception:
            give_back()
            raise

    try:
        return {"job_id": jobs.start(user_id, kind, counted)}
    except jobs.Busy as e:
        give_back()
        raise HTTPException(429, str(e))


# ---------- large uploads ----------

RECEIVE_SECONDS = 20 * 60  # a slower upload than this would keep a place busy for everyone else


def _check_uploads_today(user_id: str):
    """The same daily limit the database applies to smaller files, which skip this server."""
    try:
        newest = supabase_admin().storage.from_(SOURCES_BUCKET).list(
            user_id, {"limit": MAX_UPLOADS_PER_DAY, "sortBy": {"column": "created_at", "order": "desc"}})
    except Exception:  # noqa: BLE001
        log.exception("Counting uploads failed")
        raise HTTPException(503, "Couldn't check your uploads. Please try again.")
    day_ago = datetime.now(timezone.utc) - timedelta(days=1)
    if len(newest) >= MAX_UPLOADS_PER_DAY and datetime.fromisoformat(newest[-1]["created_at"]) > day_ago:
        raise HTTPException(429, "You've reached today's upload limit. Please try again tomorrow.")


@router.post("/video-ads/upload-large")
async def upload_large(request: Request, user_id: str = Depends(video_user_id)):
    """Videos over Supabase's 50 MB cap: receive up to 100 MB, shrink to 1080p, store in the user's own folder."""
    ext = VIDEO_TYPES.get((request.headers.get("content-type") or "").split(";")[0].strip().lower())
    if not ext:
        raise HTTPException(400, "Only MP4, MOV or WebM videos can be larger than 50 MB.")
    too_big = HTTPException(413, "This video is too large. The limit is 100 MB.")
    if int(request.headers.get("content-length") or 0) > MAX_UPLOAD_BYTES:
        raise too_big
    await run_in_threadpool(_check_uploads_today, user_id)
    try:
        place = jobs.hold_place(user_id)  # before receiving 100 MB for nothing
    except jobs.Busy as e:
        raise HTTPException(429, str(e))
    job_dir = media.Path(new_job_dir())
    src, size = job_dir / f"original.{ext}", 0
    try:
        with open(src, "wb") as f:
            async with asyncio.timeout(RECEIVE_SECONDS):
                async for chunk in request.stream():
                    size += len(chunk)
                    if size > MAX_UPLOAD_BYTES:
                        raise too_big
                    f.write(chunk)
        if not size:
            raise HTTPException(400, "This file is empty.")
    except TimeoutError:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(408, "The upload took too long. Try a smaller video or a faster connection.")
    except BaseException:  # includes the browser disconnecting half-way
        shutil.rmtree(job_dir, ignore_errors=True)
        raise
    finally:
        jobs.free_place(place)

    def work(progress):
        try:
            info = media.probe(src, "video")
            small = job_dir / "small.mp4"
            progress(2, "Shrinking")
            media.shrink_video(src, info["duration"], small, MAX_STORED_BYTES, lambda p: progress(2 + p * 37, "Shrinking"))
            progress(40, "Saving")
            path = f"{user_id}/{uuid.uuid4()}.mp4"
            stored = small.stat().st_size
            media.store_source(small, path, lambda p: progress(40 + p * 59, "Saving"))
            media.keep_local_copy(small, path)
            return {"path": path, "original_bytes": size, "stored_bytes": stored}
        finally:
            shutil.rmtree(job_dir, ignore_errors=True)

    try:
        return _start_job(user_id, "upload", work)
    except HTTPException:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise


# ---------- plan ----------

@router.post("/video-ads/plan")
def plan_video(req: PlanRequest, user_id: str = Depends(video_user_id)):
    _check_sources(user_id, req.sources)
    if req.duration not in ALLOWED_DURATIONS:
        raise HTTPException(400, "Choose a 20 or 30 second video.")
    previous, feedback = None, (req.feedback or "").strip() or None
    if req.parent_id:
        parent = _owned_video(req.parent_id, user_id)
        previous = parent.get("scene_plan") or None
        notes = (parent.get("review") or {})
        extra = "; ".join(notes.get("suggestions") or [])
        if extra:
            feedback = f"{feedback}\nAI review suggestions for the previous version: {extra}" if feedback else f"AI review suggestions: {extra}"

    state = {"sources": [s.model_dump() for s in req.sources], "copy": req.copy_text.model_dump(),
             "context": {"platform": req.platform, "niche": req.niche, "brief": req.brief},
             "target": req.duration, "feedback": feedback, "previous": previous}

    def work(progress):
        state["context"]["brand"], brand_note = _brand_row(user_id)
        try:
            out = _plan_graph.invoke(state, config={"configurable": {"progress": progress}})
        except media.MediaError as e:
            raise RuntimeError(str(e))
        public = [{k: v for k, v in s.items() if k != "local"} for s in out["sources"]]
        return {"sources": public, "scenes": out["plan"]["scenes"], "scene_seconds": out["plan"]["scene_seconds"],
                "end_card_seconds": END_CARD_SECONDS, "planner": out["planner"],
                "planner_note": " ".join(n for n in (out["planner_note"], brand_note and "Your Brand Kit couldn't be loaded for planning.") if n)}

    return _start_job(user_id, "plan", work, "video_plan")


# ---------- render ----------

def _brand_row(user_id: str):
    """The user's Brand Kit and, if it couldn't be loaded, a note saying so."""
    try:
        rows = supabase_admin().table("brand_kits").select("*").eq("user_id", user_id).limit(1).execute().data
        return (rows[0] if rows else {}), None
    except Exception:  # noqa: BLE001
        log.exception("Brand Kit lookup failed")
        return {}, "Your Brand Kit couldn't be loaded, so default colours and font were used."


def _brand_logo(user_id: str, brand: dict, job_dir: str):
    """Loads the logo from the user's own storage folder and proves it opens. Returns (path, note).
    logo_url is never fetched: users can edit that field, and it could point at the server's own network."""
    stored = brand.get("logo_path") or ""
    if not stored and not brand.get("logo_url"):
        return None, None
    try:
        if not stored.startswith(f"{user_id}/") or ".." in stored:
            raise ValueError("the logo isn't in this user's folder")
        path = media.Path(job_dir) / "logo"
        path.write_bytes(supabase_admin().storage.from_(LOGO_BUCKET).download(stored))
        with Image.open(path) as im:
            im.load()
        return str(path), None
    except Exception:  # noqa: BLE001
        log.exception("Brand logo failed")
        return None, "Your logo couldn't be loaded, so this video was made without it."


def _check_campaign(campaign_id, user_id: str):
    if campaign_id is None:
        return
    try:
        rows = supabase_admin().table("campaigns").select("id").eq("id", str(campaign_id)).eq("user_id", user_id).limit(1).execute().data
    except Exception:  # noqa: BLE001
        raise HTTPException(502, "Couldn't check the campaign. Please try again.")
    if not rows:
        raise HTTPException(404, "Campaign not found.")


def _retry(fn, what: str):
    """Network blips shouldn't throw away a finished render."""
    for attempt in range(3):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            if attempt == 2:
                raise RuntimeError(f"Couldn't {what}. Check the connection and try again.") from e
            time.sleep(3 * (attempt + 1))


def _next_version(user_id, campaign_id, variant_index, parent):
    if campaign_id is None:
        return (parent.get("version") or 1) + 1 if parent else 1
    rows = _retry(lambda: supabase_admin().table("video_assets").select("version").eq("user_id", user_id)
                  .eq("campaign_id", str(campaign_id)).eq("variant_index", variant_index)
                  .order("version", desc=True).limit(1).execute().data, "work out the version number")
    return (rows[0]["version"] + 1) if rows else 1


@router.post("/video-ads/render")
def render_video(req: RenderRequest, user_id: str = Depends(video_user_id)):
    _check_sources(user_id, req.sources)
    if not req.scenes:
        raise HTTPException(400, "Add at least one scene.")
    if len(req.scenes) > 10:
        raise HTTPException(400, "Use at most 10 scenes.")
    for sc in req.scenes:
        if not 0 <= sc.source < len(req.sources):
            raise HTTPException(400, "A scene points to a file that isn't in this video.")
    total = sum(max(0.0, sc.end - sc.start) for sc in req.scenes) + END_CARD_SECONDS
    if total > 65:
        raise HTTPException(400, f"The video would be {total:.0f}s long. Keep it under 60 seconds.")
    parent = _owned_video(req.parent_id, user_id) if req.parent_id else None
    campaign_id = parent["campaign_id"] if parent else req.campaign_id
    variant_index = parent["variant_index"] if parent else req.variant_index
    if not parent:
        _check_campaign(campaign_id, user_id)

    link = _normalize_link(req.end_card.link)
    if req.end_card.link and not link:
        raise HTTPException(400, "The button link doesn't look like a web address.")

    def work(progress):
        job_dir = new_job_dir()
        uploaded = []
        sb = supabase_admin()
        try:
            progress(2, "Loading your Brand Kit")
            brand, brand_note = _brand_row(user_id)
            logo_path, logo_note = _brand_logo(user_id, brand, job_dir)
            sources = [s.model_dump() for s in req.sources]
            # Measure real media lengths and keep the creator's timing inside them.
            for i, s in enumerate(sources):
                kind = media.kind_for_path(s["path"])
                local = media.download_source(s["path"])
                sources[i] = {**s, **media.probe(local, kind), "local": str(local)}
            checked = analysis.validate_plan({"scenes": [sc.model_dump() for sc in req.scenes]}, sources, int(total), fit=False)
            copy = req.copy_text.model_dump()
            end_card = {"cta": req.end_card.cta or copy.get("cta") or "Learn more", "link": link,
                        "link_display": _display_link(link) if link else "", "show_qr": bool(req.end_card.show_qr and link)}
            media.check_text(
                [(f"Scene {i + 1}'s caption", sc["caption"]) for i, sc in enumerate(checked["scenes"])]
                + [("The button text", end_card["cta"]), ("Your brand name", brand.get("brand_name"))],
                brand.get("font") or "Montserrat")
            out = _render_graph.invoke(
                {"sources": sources, "scenes": checked["scenes"], "audio": req.audio.model_dump(), "end_card": end_card,
                 "brand": brand, "logo_path": logo_path, "copy": copy, "caption_style": req.caption_style,
                 "context": {"platform": req.platform, "niche": req.niche, "brief": req.brief, "brand": brand}, "job_dir": job_dir},
                config={"configurable": {"progress": progress}})

            progress(95, "Saving your video")
            vid_path = f"{user_id}/{uuid.uuid4().hex}.mp4"
            thumb_path = vid_path.replace(".mp4", ".jpg")
            store = sb.storage.from_(OUTPUT_BUCKET)
            # upsert: a retry may follow an upload that landed but whose reply was lost
            _retry(lambda: store.upload(vid_path, media.Path(out["output"]).read_bytes(), {"content-type": "video/mp4", "upsert": "true"}), "upload the finished video")
            uploaded.append(vid_path)
            _retry(lambda: store.upload(thumb_path, media.Path(out["thumbnail"]).read_bytes(), {"content-type": "image/jpeg", "upsert": "true"}), "upload the thumbnail")
            uploaded.append(thumb_path)

            review = out.get("review")
            if review:
                ai_status = "ai_approved" if review.get("verdict") == "APPROVED" else "ai_needs_revision"
            else:
                ai_status = "ai_review_failed"
                review = {"error": out.get("review_error") or "The AI review didn't complete.", "verdict": None}

            analysis_by_path = {a.get("path"): a.get("analysis") for a in (req.analysis or []) if isinstance(a, dict)}
            stored_sources = [{"path": s["path"], "name": s.get("name"), "kind": s["kind"], "duration": s.get("duration"),
                               "width": s.get("width"), "height": s.get("height"), "has_audio": s.get("has_audio"),
                               "analysis": analysis_by_path.get(s["path"])} for s in out["sources"]]
            row = {
                "id": str(uuid.uuid4()), "user_id": user_id, "campaign_id": str(campaign_id) if campaign_id is not None else None,
                "variant_index": variant_index, "platform": req.platform, "niche": req.niche,
                "version": _next_version(user_id, campaign_id, variant_index, parent),
                "parent_id": parent["id"] if parent else None,
                "storage_path": vid_path, "video_url": store.get_public_url(vid_path).rstrip("?"),
                "thumbnail_path": thumb_path, "thumbnail_url": store.get_public_url(thumb_path).rstrip("?"),
                "duration": out["duration"], "width": 1080, "height": 1920,
                "sources": stored_sources,
                "scene_plan": {"scenes": checked["scenes"], "end_card": end_card, "planner": req.planner, "copy": copy,
                               "caption_style": req.caption_style, "target": 30 if out["duration"] >= 25 else 20,
                               "brand": {"saved": bool(brand), "name": brand.get("brand_name"), "font": brand.get("font") or "Montserrat",
                                         "logo": bool(logo_path)},
                               "notes": [n for n in (brand_note, logo_note) if n]},
                "audio": req.audio.model_dump(), "review": review, "ai_status": ai_status, "user_status": "awaiting_user",
            }
            saved = _retry(lambda: sb.table("video_assets").upsert(row).execute().data, "save the video's record")
            if not saved:
                raise RuntimeError("The video was made but its record couldn't be saved. Please try again.")
            if parent and req.user_feedback is not None:
                sb.table("video_assets").update({
                    "user_status": "changes_requested", "user_feedback": req.user_feedback.strip() or None,
                    "user_decided_at": datetime.now(timezone.utc).isoformat()}).eq("id", parent["id"]).execute()
            return {"asset": saved[0]}
        except Exception:
            if uploaded:
                try:
                    sb.storage.from_(OUTPUT_BUCKET).remove(uploaded)
                except Exception:  # noqa: BLE001
                    pass
            raise
        finally:
            shutil.rmtree(job_dir, ignore_errors=True)

    return _start_job(user_id, "render", work, "video_render")


# ---------- jobs, status, delete ----------

@router.get("/video-jobs/{job_id}")
def job_status(job_id: str, user_id: str = Depends(video_user_id)):
    j = jobs.get(job_id)
    if not j or j["user_id"] != user_id:
        raise HTTPException(404, "This job wasn't found. If the server restarted, please start again.")
    return {k: j[k] for k in ("id", "kind", "status", "progress", "stage", "result", "error")}


@router.patch("/video-assets/{asset_id}/status")
def update_video_status(asset_id: str, req: VideoStatusRequest, user_id: str = Depends(video_user_id)):
    asset = _owned_video(asset_id, user_id)
    changes = {"user_status": req.status, "user_decided_at": datetime.now(timezone.utc).isoformat()}
    if req.feedback is not None:
        changes["user_feedback"] = req.feedback.strip() or None
    try:
        rows = supabase_admin().table("video_assets").update(changes).eq("id", asset["id"]).execute().data
    except Exception:  # noqa: BLE001
        raise HTTPException(500, "Couldn't save your decision. Please try again.")
    return {"success": True, "asset": rows[0] if rows else {**asset, **changes}}


@router.delete("/video-assets/{asset_id}")
def delete_video(asset_id: str, user_id: str = Depends(video_user_id)):
    asset = _owned_video(asset_id, user_id)
    sb = supabase_admin()
    files = [p for p in (asset.get("storage_path"), asset.get("thumbnail_path")) if p]
    if any(not p.startswith(f"{user_id}/") for p in files):
        raise HTTPException(403, "This video can't be deleted from your account.")
    try:
        if files:
            sb.storage.from_(OUTPUT_BUCKET).remove(files)
    except Exception:  # noqa: BLE001
        raise HTTPException(502, "Couldn't delete the video file, so nothing was deleted. Please try again.")
    try:
        sb.table("video_assets").delete().eq("id", asset["id"]).execute()
    except Exception:  # noqa: BLE001
        raise HTTPException(500, "The video file was removed but its record could not be deleted. Please try again.")

    # Remove uploaded source files that no other version of this user's videos still uses.
    removed_sources, kept_sources = [], []
    try:
        mine = [s.get("path") for s in (asset.get("sources") or []) if s.get("path", "").startswith(f"{user_id}/")]
        if mine:
            others = sb.table("video_assets").select("sources").eq("user_id", user_id).execute().data or []
            in_use = {s.get("path") for r in others for s in (r.get("sources") or [])}
            unused = [p for p in mine if p not in in_use]
            kept_sources = [p for p in mine if p in in_use]
            if unused:
                media.forget_sources(unused)
                sb.storage.from_(SOURCES_BUCKET).remove(unused)
                removed_sources = unused
    except Exception:  # noqa: BLE001
        pass  # the video itself is gone; leftover uploads can be cleaned later
    return {"success": True, "deleted_id": asset["id"], "removed_sources": len(removed_sources), "kept_sources": len(kept_sources)}
