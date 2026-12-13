"""Gemini calls for video ads: analyse sources, write the scene plan, review the result.

Every function either returns real model output or raises / reports a failure.
Nothing here invents an analysis when Gemini didn't actually produce one.
"""
import io
import json
import re
import time
from pathlib import Path

import httpx
from PIL import Image, ImageOps

from .config import (
    APPROVE_MIN_COMPLIANCE,
    APPROVE_MIN_HOOK,
    APPROVE_MIN_READABILITY,
    APPROVE_MIN_SCORE,
    END_CARD_SECONDS,
    GEMINI_MODEL,
    MAX_SCENE_SECONDS,
    MIN_SCENE_SECONDS,
    genai_client,
)


class AnalysisError(Exception):
    pass


def _types():
    from google.genai import types
    return types


def _json(text: str):
    text = (text or "").strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", text, re.S)
        if not m:
            raise AnalysisError("Gemini didn't return valid JSON.")
        return json.loads(m.group(0))


def _is_temporary(e: Exception) -> bool:
    return isinstance(e, httpx.TransportError) or getattr(e, "code", None) in (429, 500, 502, 503, 504)


def _with_retry(fn):
    """Retries overloads and short connection drops; any other error is raised straight away."""
    for attempt in range(len(RETRY_WAITS) + 1):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            if not _is_temporary(e) or attempt == len(RETRY_WAITS):
                raise
            time.sleep(RETRY_WAITS[attempt])


def _upload_video(local: Path, mime: str, timeout: float = 180):
    client = genai_client()
    f = _with_retry(lambda: client.files.upload(file=str(local), config={"mime_type": mime}))
    start = time.time()
    while f.state.name == "PROCESSING":
        if time.time() - start > timeout:
            raise AnalysisError("Gemini took too long to process the video.")
        time.sleep(2)
        f = _with_retry(lambda: client.files.get(name=f.name))
    if f.state.name != "ACTIVE":
        raise AnalysisError(f"Gemini couldn't process the video (state: {f.state.name}).")
    return f


def _delete_file(f):
    try:
        genai_client().files.delete(name=f.name)
    except Exception:  # noqa: BLE001
        pass


def _image_part(local: Path):
    with Image.open(local) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((1536, 1536))
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=88)
    return _types().Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg")


def _as_object(data, list_key=None):
    """Gemini sometimes wraps the JSON object in a list, or returns just the list."""
    if isinstance(data, dict):
        return data
    if isinstance(data, list):
        if list_key and all(isinstance(x, dict) and "start" in x for x in data):
            return {list_key: data}
        if len(data) == 1 and isinstance(data[0], dict):
            return data[0]
    raise AnalysisError("Gemini's answer wasn't in the expected format.")


def friendly_error(e: Exception) -> str:
    """A short reason the creator can understand. The full error goes to the server log."""
    if isinstance(e, AnalysisError):
        return str(e)
    if isinstance(e, httpx.TransportError):
        return "The connection to Gemini dropped. Check the internet connection and try again."
    code = getattr(e, "code", None)
    if code in (500, 502, 503, 504):
        return "Gemini is overloaded right now. Try again in a few minutes."
    if code == 429:
        return "The Gemini usage limit was reached. Try again later."
    if code in (401, 403):
        return "Gemini refused the request. Check the API key on the server."
    return f"Gemini didn't complete the request ({e.__class__.__name__})."


RETRY_WAITS = (4, 12)  # seconds; temporary overloads usually clear quickly


def _generate(contents, temperature=0.2):
    t = _types()
    r = _with_retry(lambda: genai_client().models.generate_content(
        model=GEMINI_MODEL,
        contents=contents,
        config=t.GenerateContentConfig(response_mime_type="application/json", temperature=temperature),
    ))
    if not r.text:
        raise AnalysisError("Gemini returned an empty answer.")
    return _json(r.text)


VIDEO_MIME = {"mp4": "video/mp4", "mov": "video/quicktime", "webm": "video/webm"}


def analyze_source(local: Path, info: dict, name: str) -> dict:
    """Asks Gemini to look at one uploaded clip or photo. Raises AnalysisError on failure."""
    if info["kind"] == "video":
        prompt = f"""You are a video editor choosing moments for a short vertical social ad.
Watch this clip (duration {info['duration']:.1f} seconds) including its audio.
Return JSON only:
{{"summary": "one sentence: what the clip shows",
  "moments": [{{"start": seconds, "end": seconds, "description": "what happens", "energy": 1-5, "has_people": true/false}}],
  "audio": "short description of the sound (speech, music, noise, silence)"}}
Rules: list 2-6 of the most engaging moments, each 1.5-6 seconds long, inside 0..{info['duration']:.1f}.
Prefer action, faces and clear subjects. Describe only what you actually see and hear."""
        f = _upload_video(local, VIDEO_MIME.get(local.suffix.lstrip(".").lower(), "video/mp4"))
        try:
            data = _as_object(_generate([f, prompt]), "moments")
        finally:
            _delete_file(f)
        moments = []
        for m in data.get("moments") or []:
            try:
                s, e = float(m["start"]), float(m["end"])
            except (KeyError, TypeError, ValueError):
                continue
            s, e = max(0.0, s), min(info["duration"], e)
            if e - s >= 0.8:
                moments.append({"start": round(s, 2), "end": round(e, 2), "description": str(m.get("description", ""))[:200],
                                "energy": m.get("energy"), "has_people": m.get("has_people")})
        if not data.get("summary"):
            raise AnalysisError("Gemini's answer had no description of the clip.")
        return {"status": "analyzed", "summary": str(data["summary"])[:300], "moments": moments, "audio": str(data.get("audio", ""))[:200]}

    prompt = """You are choosing photos for a short vertical social ad.
Look at this photo. Return JSON only:
{"summary": "one sentence: what the photo shows", "has_people": true/false, "quality": 1-5, "best_use": "hook | middle | ending"}
Describe only what you actually see."""
    data = _as_object(_generate([_image_part(local), prompt]))
    if not data.get("summary"):
        raise AnalysisError("Gemini's answer had no description of the photo.")
    return {"status": "analyzed", "summary": str(data["summary"])[:300], "has_people": data.get("has_people"),
            "quality": data.get("quality"), "best_use": data.get("best_use")}


def brand_lines(context: dict) -> str:
    """What Gemini is told about the brand. Says so plainly when there is no Brand Kit."""
    b = context.get("brand") or {}
    parts = [f"{label}: {str(b[key]).strip()[:400]}" for label, key in
             (("Name", "brand_name"), ("What they do", "description"), ("Tone of voice", "tone"), ("Audience", "audience"),
              ("Main colour", "primary_color"), ("Accent colour", "secondary_color")) if b.get(key)]
    if not parts:
        return "Brand: no Brand Kit has been set up, so judge only how well everything fits the offer."
    return "Brand (keep to this): " + " | ".join(parts)


def write_plan(sources: list, copy: dict, context: dict, target: int, feedback: str = None, previous: dict = None) -> dict:
    """Gemini writes the scene list from the analysed sources and the ad copy."""
    scene_seconds = target - END_CARD_SECONDS
    lines = []
    for i, s in enumerate(sources):
        a = s.get("analysis") or {}
        head = f"Source {i} ({s['kind']}, {s.get('name', '')}"
        head += f", {s['duration']:.1f}s" if s["kind"] == "video" else ""
        head += ")"
        if a.get("status") == "analyzed":
            lines.append(f"{head}: {a.get('summary')}")
            for m in a.get("moments", []):
                lines.append(f"   moment {m['start']:.1f}-{m['end']:.1f}s: {m['description']} (energy {m.get('energy')})")
        else:
            lines.append(f"{head}: NOT ANALYSED (no description available) - only use it if needed, with neutral captions.")
    prev = ""
    if previous:
        prev = "\nPrevious version's scenes (improve on these):\n" + json.dumps(previous.get("scenes", []), ensure_ascii=False)[:2500]
    fb = f"\nCREATOR FEEDBACK (highest priority, follow it):\n{feedback}\n" if feedback else ""

    prompt = f"""You are a performance-marketing video editor. Plan a {target}-second vertical (9:16) {context.get('platform', 'Instagram')} ad.
Niche: {context.get('niche', '')}. Offer: {context.get('brief', '')}
Ad copy: HOOK: {copy.get('hook', '')} | BODY: {copy.get('body', '')} | CTA: {copy.get('cta', '')}
{brand_lines(context)}

Available footage:
{chr(10).join(lines)}
{prev}{fb}
Return JSON only:
{{"scenes": [{{"source": index, "start": seconds, "end": seconds, "caption": "on-screen text", "reason": "why this shot"}}]}}

Rules:
- Scenes must total about {scene_seconds:.0f} seconds (a {END_CARD_SECONDS:.0f}s end card with the CTA is added after them).
- 3 to 8 scenes, each {MIN_SCENE_SECONDS + 0.5:.1f}-6 seconds. Fast, varied cuts. Never reuse the same seconds of a clip, and use each photo at most once. If there isn't enough footage, make the ad shorter.
- Videos: start/end must be inside that clip's length; use the listed moments. Photos: start 0, end = how long to show it (2-4s).
- Scene 1 must stop the scroll: strongest visual + a short punchy version of the HOOK.
- Captions: max 8 words each, plain language, no hashtags or emojis, building from hook to benefit to the CTA.
- Captions must match the brand's tone and audience when given.
- Only describe or promise what the footage and copy support."""
    data = _as_object(_generate([prompt], temperature=0.5), "scenes")
    scenes = data.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        raise AnalysisError("Gemini didn't return any scenes.")
    return {"scenes": scenes}


def _clean_caption(text: str, words: int = 10) -> str:
    text = re.sub(r"[#\n]+", " ", str(text or "")).strip()
    parts = text.split()
    return " ".join(parts[:words])


def fallback_plan(sources: list, copy: dict, target: int) -> dict:
    """Used only when Gemini planning fails: evenly spaced shots and captions taken from the copy."""
    scene_seconds = target - END_CARD_SECONDS
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", copy.get("body", "") or "") if s.strip()]
    captions = [copy.get("hook", "")] + sentences + [copy.get("cta", "")]
    n = max(3, min(8, len(sources) * 2, int(scene_seconds // 3)))
    per = scene_seconds / n
    scenes, used = [], {}
    for i in range(n):
        si = i % len(sources)
        s = sources[si]
        if s["kind"] == "video":
            k = used.get(si, 0)
            used[si] = k + 1
            slots = max(1, (n + len(sources) - 1) // len(sources))
            start = min(max(0.0, s["duration"] - per), (s["duration"] / slots) * k)
            scenes.append({"source": si, "start": round(start, 2), "end": round(min(s["duration"], start + per), 2)})
        else:
            scenes.append({"source": si, "start": 0, "end": round(per, 2)})
        scenes[-1]["caption"] = _clean_caption(captions[i] if i < len(captions) else "", 8)
        scenes[-1]["reason"] = "Chosen automatically (AI planning was unavailable)."
    return {"scenes": scenes}


def _fit_scenes(scenes: list, sources: list, scene_seconds: float) -> list:
    """Fits the total to the target without showing the same moment of a clip twice.
    If there isn't enough footage the result is shorter than the target, and the plan says so."""
    # A short clip can only be cut into so many scenes; keep the earliest ones.
    kept, count = [], {}
    for s in scenes:
        src = sources[s["source"]]
        room = max(1, int(src["duration"] / 1.5)) if src["kind"] == "video" else 1
        count[s["source"]] = count.get(s["source"], 0) + 1
        if count[s["source"]] <= room:
            kept.append(s)

    def limit(s):
        return min(MAX_SCENE_SECONDS, sources[s["source"]]["duration"]) if sources[s["source"]]["kind"] == "video" else 5.0

    lengths = [min(limit(s), s["end"] - s["start"]) for s in kept]
    for _ in range(20):
        # never use more of a clip than it has
        for si in {s["source"] for s in kept}:
            mine = [i for i, s in enumerate(kept) if s["source"] == si]
            used = sum(lengths[i] for i in mine)
            if sources[si]["kind"] == "video" and used > sources[si]["duration"]:
                # shrink longer scenes more, and never below the minimum
                extra = sum(max(0.0, lengths[i] - MIN_SCENE_SECONDS) for i in mine) or 1.0
                over = used - sources[si]["duration"]
                for i in mine:
                    lengths[i] -= over * max(0.0, lengths[i] - MIN_SCENE_SECONDS) / extra
        diff = scene_seconds - sum(lengths)
        if abs(diff) < 0.05:
            break
        if diff < 0:
            able = [i for i, n in enumerate(lengths) if n > MIN_SCENE_SECONDS]
        else:
            spare = {si: sources[si]["duration"] - sum(n for n, s in zip(lengths, kept) if s["source"] == si)
                     for si in {s["source"] for s in kept} if sources[si]["kind"] == "video"}
            able = [i for i, s in enumerate(kept) if lengths[i] < limit(s) - 0.01 and spare.get(s["source"], 1) > 0.01]
        if not able:
            break
        for i in able:
            lengths[i] = max(MIN_SCENE_SECONDS, min(limit(kept[i]), lengths[i] + diff / len(able)))

    # Place each clip's scenes side by side, as close as possible to where the AI wanted them.
    for si in {s["source"] for s in kept}:
        mine = sorted((i for i, s in enumerate(kept) if s["source"] == si), key=lambda i: kept[i]["start"])
        if sources[si]["kind"] != "video":
            for i in mine:
                kept[i]["end"] = round(lengths[i], 2)
            continue
        latest = sources[si]["duration"]
        starts = {}
        for i in reversed(mine):
            starts[i] = max(0.0, min(kept[i]["start"], latest - lengths[i]))
            latest = starts[i]
        at = 0.0
        for i in mine:
            at = max(at, starts[i])
            kept[i]["start"], kept[i]["end"] = round(at, 2), round(min(at + lengths[i], sources[si]["duration"]), 2)
            at = kept[i]["end"]
    return kept


def validate_plan(plan: dict, sources: list, target: int, fit: bool = True) -> dict:
    """Clamps every scene to real media lengths and (if fit) fits the total to the target. Pure code, no AI.
    fit=False keeps the creator's own timing (used when rendering an edited plan)."""
    scene_seconds = target - END_CARD_SECONDS
    clean = []
    for sc in plan.get("scenes", []):
        try:
            si = int(sc.get("source"))
        except (TypeError, ValueError):
            continue
        if not 0 <= si < len(sources):
            continue
        src = sources[si]
        try:
            start, end = float(sc.get("start", 0)), float(sc.get("end", 0))
        except (TypeError, ValueError):
            continue
        if src["kind"] == "video":
            dur = src["duration"]
            start = max(0.0, min(start, dur - MIN_SCENE_SECONDS))
            end = max(start + MIN_SCENE_SECONDS, min(end, dur, start + MAX_SCENE_SECONDS))
        else:
            length = max(MIN_SCENE_SECONDS, min(end - start if end > start else 3.0, MAX_SCENE_SECONDS))
            start, end = 0.0, length
        clean.append({"source": si, "start": round(start, 2), "end": round(end, 2),
                      "caption": _clean_caption(sc.get("caption", ""), 12), "reason": str(sc.get("reason", ""))[:200]})
    clean = clean[:10]
    if not clean:
        raise AnalysisError("No usable scenes were left after checking the timings.")

    if fit:
        clean = _fit_scenes(clean, sources, scene_seconds)
    for i, s in enumerate(clean):
        s["index"] = i + 1
    return {"scenes": clean, "scene_seconds": round(sum(s["end"] - s["start"] for s in clean), 2)}


def _apply_video_rules(review: dict) -> dict:
    ok = (
        (review.get("score") or 0) >= APPROVE_MIN_SCORE
        and (review.get("hook_strength") or 0) >= APPROVE_MIN_HOOK
        and (review.get("caption_readability") or 0) >= APPROVE_MIN_READABILITY
        and (review.get("compliance") or 0) >= APPROVE_MIN_COMPLIANCE
    )
    review["verdict"] = "APPROVED" if ok else "REVISE"
    return review


REVIEW_KEYS = ["hook_strength", "caption_readability", "pacing", "visual_quality", "brand_alignment", "cta_clarity", "platform_fit", "compliance"]


def review_video(mp4: Path, copy: dict, context: dict) -> dict:
    """Gemini watches the finished ad and scores it. Raises AnalysisError if it couldn't."""
    prompt = f"""You are a strict creative director reviewing a finished vertical video ad for {context.get('platform', 'Instagram')}.
Niche: {context.get('niche', '')}. Offer: {context.get('brief', '')}
Intended copy: HOOK: {copy.get('hook', '')} | CTA: {copy.get('cta', '')}
{brand_lines(context)}
Watch the whole video, including the on-screen captions and the end card. Score honestly; most ads are average (60-75).
Return JSON only:
{{"score": 0-100,
  "hook_strength": 0-100,       // do the first 3 seconds stop the scroll?
  "caption_readability": 0-100, // big, short, on screen long enough, readable on a phone?
  "pacing": 0-100,
  "visual_quality": 0-100,
  "brand_alignment": 0-100,
  "cta_clarity": 0-100,         // is it obvious what to do next?
  "platform_fit": 0-100,
  "compliance": 0-100,          // brand-safe, no misleading claims
  "feedback": "2-3 sentences on what works and what doesn't",
  "suggestions": ["specific, actionable change", "..."]}}
The overall score must not be more than 10 points above hook_strength. Base everything on what you actually saw."""
    f = _upload_video(mp4, "video/mp4")
    try:
        data = _as_object(_generate([f, prompt], temperature=0.2))
    finally:
        _delete_file(f)
    review = {}
    for k in ["score", *REVIEW_KEYS]:
        try:
            review[k] = max(0, min(100, int(round(float(data.get(k))))))
        except (TypeError, ValueError):
            raise AnalysisError(f"Gemini's review was missing the '{k}' score.")
    review["feedback"] = str(data.get("feedback", ""))[:800]
    review["suggestions"] = [str(s)[:240] for s in (data.get("suggestions") or [])][:5]
    review["reviewed_by"] = GEMINI_MODEL
    return _apply_video_rules(review)
