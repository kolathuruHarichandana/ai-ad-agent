"""LangGraph workflows for video ads.

plan graph:   prepare_sources -> analyze_sources -> write_plan -> check_timing
render graph: render_video -> review_video

Progress is reported through config["configurable"]["progress"](percent, stage).
"""
import logging
import uuid
from typing import Any, Dict, List, Optional, TypedDict

from langgraph.graph import END, StateGraph

from . import analysis, media
from .config import END_CARD_SECONDS, WORK_DIR

log = logging.getLogger("adcraft.video")


def _progress(config, pct, stage):
    cb = (config or {}).get("configurable", {}).get("progress")
    if cb:
        cb(pct, stage)


# ---------------- plan ----------------

class PlanState(TypedDict, total=False):
    sources: List[Dict[str, Any]]      # [{path, name}] in; enriched with kind/duration/analysis
    copy: Dict[str, str]
    context: Dict[str, str]
    target: int
    feedback: Optional[str]
    previous: Optional[Dict[str, Any]]
    plan: Dict[str, Any]
    planner: str
    planner_note: str


def prepare_sources(state: PlanState, config):
    out = []
    n = len(state["sources"])
    for i, s in enumerate(state["sources"]):
        _progress(config, 5 + int(15 * i / n), f"Checking {s.get('name') or 'file'} ({i + 1}/{n})")
        kind = media.kind_for_path(s["path"])
        local = media.download_source(s["path"])
        info = media.probe(local, kind)
        out.append({**s, **info, "local": str(local)})
    return {"sources": out}


def analyze_sources(state: PlanState, config):
    out = []
    n = len(state["sources"])
    for i, s in enumerate(state["sources"]):
        label = "Gemini is watching" if s["kind"] == "video" else "Gemini is looking at"
        _progress(config, 20 + int(50 * i / n), f"{label} {s.get('name') or 'file'} ({i + 1}/{n})")
        try:
            a = analysis.analyze_source(media.Path(s["local"]), s, s.get("name", ""))
        except Exception as e:  # noqa: BLE001  - record the real failure, never fake an analysis
            log.exception("Source analysis failed")
            a = {"status": "failed", "error": analysis.friendly_error(e)}
        out.append({**s, "analysis": a})
    return {"sources": out}


def write_plan(state: PlanState, config):
    _progress(config, 75, "Writing the scene plan")
    analysed = [s for s in state["sources"] if (s.get("analysis") or {}).get("status") == "analyzed"]
    if not analysed:
        return {"plan": analysis.fallback_plan(state["sources"], state["copy"], state["target"]),
                "planner": "fallback", "planner_note": "Gemini couldn't analyse any of the files, so scenes were spaced out automatically."}
    try:
        plan = analysis.write_plan(state["sources"], state["copy"], state["context"], state["target"], state.get("feedback"), state.get("previous"))
        note = "" if len(analysed) == len(state["sources"]) else "Some files couldn't be analysed; their scenes were not chosen from an AI description."
        return {"plan": plan, "planner": "gemini", "planner_note": note}
    except Exception as e:  # noqa: BLE001
        log.exception("Scene planning failed")
        return {"plan": analysis.fallback_plan(state["sources"], state["copy"], state["target"]),
                "planner": "fallback", "planner_note": f"{analysis.friendly_error(e)} Scenes were spaced out automatically instead."}


def check_timing(state: PlanState, config):
    _progress(config, 92, "Checking timings")
    plan = analysis.validate_plan(state["plan"], state["sources"], state["target"], fit=True)
    total, note = plan["scene_seconds"] + END_CARD_SECONDS, state.get("planner_note") or ""
    if total < state["target"] - 1.5:
        short = f"Your footage only fills {total:.0f} of {state['target']} seconds without repeating shots. Add more clips or scenes for a longer video."
        note = f"{note} {short}".strip()
    return {"plan": plan, "planner_note": note}


def build_plan_graph():
    g = StateGraph(PlanState)
    g.add_node("prepare_sources", prepare_sources)
    g.add_node("analyze_sources", analyze_sources)
    g.add_node("write_plan", write_plan)
    g.add_node("check_timing", check_timing)
    g.set_entry_point("prepare_sources")
    g.add_edge("prepare_sources", "analyze_sources")
    g.add_edge("analyze_sources", "write_plan")
    g.add_edge("write_plan", "check_timing")
    g.add_edge("check_timing", END)
    return g.compile()


# ---------------- render ----------------

class RenderState(TypedDict, total=False):
    sources: List[Dict[str, Any]]
    scenes: List[Dict[str, Any]]
    audio: Dict[str, Any]
    end_card: Dict[str, Any]
    caption_style: str
    brand: Dict[str, Any]
    logo_path: Optional[str]
    copy: Dict[str, str]
    context: Dict[str, str]
    job_dir: str
    output: str
    thumbnail: str
    duration: float
    review: Optional[Dict[str, Any]]
    review_error: Optional[str]


def render_video(state: RenderState, config):
    job_dir = media.Path(state["job_dir"])
    job_dir.mkdir(parents=True, exist_ok=True)
    sources, scenes = state["sources"], state["scenes"]
    # make sure every source is local and measured (render may run long after planning)
    for i, s in enumerate(sources):
        if not s.get("local") or not media.Path(s["local"]).exists() or "kind" not in s:
            _progress(config, 3, f"Preparing {s.get('name') or 'file'}")
            kind = media.kind_for_path(s["path"])
            local = media.download_source(s["path"])
            sources[i] = {**s, **media.probe(local, kind), "local": str(local)}
    logo_png = None
    if state.get("logo_path"):
        logo_png = job_dir / "logo_overlay.png"
        media.logo_overlay(state["logo_path"], logo_png)
    segments = []
    n = len(scenes)
    for i, sc in enumerate(scenes):
        _progress(config, 8 + int(62 * i / (n + 1)), f"Rendering scene {i + 1} of {n}")
        src = sources[sc["source"]]
        dur = float(sc["end"]) - float(sc["start"])
        caption = media.caption_frames(sc.get("caption") or "", i == 0, state["brand"], state.get("caption_style") or "words", dur, job_dir / f"cap{i}")
        seg = job_dir / f"seg_{i}.mp4"
        media.render_scene({**sc, "index": i + 1}, media.Path(src["local"]), src, caption, logo_png, state["audio"], seg)
        segments.append(seg)
    _progress(config, 72, "Rendering the end card")
    card_png = job_dir / "end_card.png"
    media.end_card_png(state["end_card"], state["brand"], state.get("logo_path"), card_png)
    card = job_dir / "end_card.mp4"
    media.render_end_card(card_png, card)
    segments.append(card)
    total = sum(float(s["end"]) - float(s["start"]) for s in scenes) + END_CARD_SECONDS
    _progress(config, 78, "Joining scenes")
    out = job_dir / f"ad_{uuid.uuid4().hex[:8]}.mp4"
    media.concat(segments, total, out)
    thumb = job_dir / "thumb.jpg"
    media.thumbnail(out, thumb, at=min(1.2, total / 2))
    return {"output": str(out), "thumbnail": str(thumb), "duration": round(total, 2), "sources": sources}


def review_video_node(state: RenderState, config):
    _progress(config, 85, "Gemini is reviewing the finished video")
    try:
        return {"review": analysis.review_video(media.Path(state["output"]), state["copy"], state["context"]), "review_error": None}
    except Exception as e:  # noqa: BLE001  - an honest failure, not a made-up score
        log.exception("Video review failed")
        return {"review": None, "review_error": analysis.friendly_error(e)}


def build_render_graph():
    g = StateGraph(RenderState)
    g.add_node("render_video", render_video)
    g.add_node("review_video", review_video_node)
    g.set_entry_point("render_video")
    g.add_edge("render_video", "review_video")
    g.add_edge("review_video", END)
    return g.compile()


def new_job_dir() -> str:
    d = WORK_DIR / "jobs" / uuid.uuid4().hex
    d.mkdir(parents=True, exist_ok=True)
    return str(d)
