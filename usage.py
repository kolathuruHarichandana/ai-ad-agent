"""Daily limits per user, so one person can't use up the whole AI quota.

Counts live in Supabase (supabase/usage_limits.sql), so they survive a restart and are shared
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
NOT_INSTALLED = ("PGRST202", "PGRST205")  # the SQL file hasn't been run yet


def limit_for(kind: str) -> int:
    setting, default, _ = KINDS[kind]
    value = os.getenv(setting, "").strip()
    return int(value) if value.isdigit() else default


def _today():
    return datetime.now(timezone.utc).date()


def _resets_in() -> str:
    now = datetime.now(timezone.utc)
    midnight = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    minutes = max(1, int((midnight - now).total_seconds() // 60))
    count, unit = (minutes // 60, "hour") if minutes >= 60 else (minutes, "minute")
    return f"{count} {unit}{'' if count == 1 else 's'}"


def take(user_id: str, kind: str):
    """Counts one use, or raises 429 when today's limit is reached.
    Returns a function that gives the use back; call it when the work fails."""
    limit, day = limit_for(kind), _today().isoformat()
    args = {"p_user": user_id, "p_day": day, "p_kind": kind}
    try:
        allowed = supabase_admin().rpc("usage_take", {**args, "p_limit": limit}).execute().data
    except Exception as e:
        if getattr(e, "code", None) in NOT_INSTALLED:
            log.warning("DAILY LIMITS ARE OFF: run supabase/usage_limits.sql in Supabase.")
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
