"""Daily limits per user, so one person can't use up the whole AI quota.

Counts live in Supabase (supabase/migrations/20261213080100_usage_limits.sql), so they survive a restart and are shared
by every copy of the server. A day runs from midnight to midnight UTC.
"""
import logging
import os
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from video.config import supabase_admin

log = logging.getLogger("adcraft.usage")

# kind: (setting, default, what the user sees)
KINDS = {
    "text": ("DAILY_LIMIT_TEXT", 40, "text ads"),
    "image": ("DAILY_LIMIT_IMAGE", 15, "image ads"),
    "video_plan": ("DAILY_LIMIT_VIDEO_PLAN", 10, "video plans"),
    "video_render": ("DAILY_LIMIT_VIDEO_RENDER", 10, "video renders"),
}
# All users together. New accounts can't get around these, so they protect the AI bill.
TOTALS = {
    "text": ("DAILY_TOTAL_TEXT", 400),
    "image": ("DAILY_TOTAL_IMAGE", 150),
    "video_plan": ("DAILY_TOTAL_VIDEO_PLAN", 100),
    "video_render": ("DAILY_TOTAL_VIDEO_RENDER", 100),
}
NOT_INSTALLED = ("PGRST202", "PGRST205")  # the SQL file hasn't been run yet


def _setting(name: str, default: int) -> int:
    value = os.getenv(name, "").strip()
    return int(value) if value.isdigit() else default


def limit_for(kind: str) -> int:
    return _setting(*KINDS[kind][:2])


def _today():
    return datetime.now(timezone.utc).date()


def _resets_in() -> str:
    now = datetime.now(timezone.utc)
    midnight = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    minutes = max(1, int((midnight - now).total_seconds() // 60))
    count, unit = (minutes // 60, "hour") if minutes >= 60 else (minutes, "minute")
    return f"{count} {unit}{'' if count == 1 else 's'}"


def _total_reached(kind: str, day: str) -> bool:
    """Read just before counting, so a few requests at the same moment can go slightly over."""
    rows = (supabase_admin().table("usage_daily").select("used").eq("day", day).eq("kind", kind)
            .order("used", desc=True).limit(1000).execute().data)
    return sum(r["used"] for r in rows) >= _setting(*TOTALS[kind])


def take(user_id: str, kind: str):
    """Counts one use, or raises 429 when today's limit is reached.
    Returns a function that gives the use back; call it when the work fails."""
    limit, day = limit_for(kind), _today().isoformat()
    args = {"p_user": user_id, "p_day": day, "p_kind": kind}
    try:
        if _total_reached(kind, day):
            log.warning("The daily total for %s is reached. Raise %s to allow more.", kind, TOTALS[kind][0])
            raise HTTPException(429, f"AdCraft AI has made all the {KINDS[kind][2]} it can today. Please try again in {_resets_in()}.")
        allowed = supabase_admin().rpc("usage_take", {**args, "p_limit": limit}).execute().data
    except HTTPException:
        raise
    except Exception as e:
        if getattr(e, "code", None) in NOT_INSTALLED:
            log.warning("DAILY LIMITS ARE OFF: run supabase/migrations/20261213080100_usage_limits.sql in Supabase.")
            return lambda: None
        log.exception("Usage check failed")
        raise HTTPException(503, "Couldn't check your daily limit. Please try again.")
    if not allowed:
        raise HTTPException(429, f"You've reached today's limit of {limit} {KINDS[kind][2]}. It resets in {_resets_in()}.")

    def give_back():
        try:
            supabase_admin().rpc("usage_give_back", args).execute()
        except Exception:
            log.exception("Giving back a use failed")

    return give_back


def today(user_id: str) -> dict:
    """What the user has used today, for the Settings page."""
    try:
        rows = supabase_admin().table("usage_daily").select("kind, used").eq("user_id", user_id).eq("day", _today().isoformat()).execute().data
    except Exception as e:
        if getattr(e, "code", None) in NOT_INSTALLED:
            return {"enabled": False}
        log.exception("Reading usage failed")
        raise HTTPException(503, "Couldn't load your usage. Please try again.")
    used = {r["kind"]: r["used"] for r in rows}
    return {"enabled": True, "resets_in": _resets_in(),
            "items": [{"kind": k, "label": label, "used": used.get(k, 0), "limit": limit_for(k)} for k, (_, _, label) in KINDS.items()]}
