"""Video ads: uploads, background jobs, scene timing and a real render with ffmpeg. Only the AI is replaced."""
import time

import pytest
from PIL import Image

from video import analysis, config, graph, jobs, media, routes

COPY = {"hook": "Cozy nights", "body": "Hand-poured candles. Free delivery.", "cta": "Shop now"}


def finish(client, headers, response):
    assert response.status_code == 200, response.text
    for _ in range(600):
        job = client.get(f"/video-jobs/{response.json()['job_id']}", headers=headers).json()
        if job["status"] != "running":
            return job
        time.sleep(0.1)
    raise AssertionError("the job never finished")


@pytest.fixture
def work_dir(tmp_path, monkeypatch):
    for module in (media, graph, routes):
        monkeypatch.setattr(module, "WORK_DIR", tmp_path)
    return tmp_path


@pytest.fixture
def media_files(db, work_dir):
    clip, photo = work_dir / "clip.mp4", work_dir / "photo.jpg"
    media._run([config.FFMPEG, "-y", "-f", "lavfi", "-i", "testsrc=d=4:s=640x360", "-f", "lavfi", "-i", "sine=d=4", "-pix_fmt", "yuv420p", "-shortest", str(clip)], "test clip")
    Image.new("RGB", (800, 600), "teal").save(photo)
    db.files = {("video-sources", "anna/clip.mp4"): clip.read_bytes(), ("video-sources", "anna/photo.jpg"): photo.read_bytes()}
    return [{"path": "anna/clip.mp4", "name": "clip"}, {"path": "anna/photo.jpg", "name": "photo"}]


def render_request(sources, **extra):
    return {"sources": sources, "copy": COPY, "scenes": [{"source": 0, "start": 0, "end": 2, "caption": "Cozy nights"}, {"source": 1, "start": 0, "end": 1.5}],
            "end_card": {"cta": "Shop now", "link": "example.com"}, **extra}


def test_a_real_video_is_rendered_saved_and_waits_for_the_user(client, db, anna, media_files, monkeypatch, used, work_dir):
    monkeypatch.setattr(analysis, "review_video", lambda *_: {"verdict": "APPROVED", "score": 90})
    job = finish(client, anna, client.post("/video-ads/render", json=render_request(media_files), headers=anna))
    assert job["status"] == "done", job
    asset = job["result"]["asset"]
    assert (asset["ai_status"], asset["user_status"], asset["version"]) == ("ai_approved", "awaiting_user", 1)
    saved = work_dir / "saved.mp4"
    saved.write_bytes(db.files[("ad-videos", asset["storage_path"])])
    info = media.probe(saved, "video")
    assert (info["width"], info["height"], info["has_audio"]) == (1080, 1920, True) and info["duration"] == pytest.approx(6.5, abs=0.2)
    assert used("video_render") == 1


def test_a_failed_ai_review_is_reported_not_hidden(client, anna, media_files, monkeypatch):
    def down(*_):
        raise analysis.AnalysisError("Gemini is down")
    monkeypatch.setattr(analysis, "review_video", down)
    asset = finish(client, anna, client.post("/video-ads/render", json=render_request(media_files), headers=anna))["result"]["asset"]
    assert asset["ai_status"] == "ai_review_failed" and asset["review"]["error"]


def test_failed_jobs_give_the_use_back(client, anna, db, work_dir, used):
    job = finish(client, anna, client.post("/video-ads/plan", json={"sources": [{"path": "anna/gone.mp4"}], "copy": COPY}, headers=anna))
    assert job["status"] == "error" and used("video_plan") == 0


def test_a_plan_without_ai_says_so(client, anna, media_files, monkeypatch):
    def down(*_, **__):
        raise RuntimeError("503 UNAVAILABLE")
    monkeypatch.setattr(analysis, "analyze_source", down)
    result = finish(client, anna, client.post("/video-ads/plan", json={"sources": media_files, "copy": COPY}, headers=anna))["result"]
    assert result["planner"] == "fallback" and result["planner_note"] and result["scenes"]


@pytest.mark.parametrize("change", [
    {"scenes": []}, {"scenes": [{"source": 9, "start": 0, "end": 2}]}, {"scenes": [{"source": 0, "start": 0, "end": 99}]},
    {"end_card": {"link": "javascript:alert(1)"}}, {"sources": []}, {"sources": [{"path": "anna/a.exe"}]},
])
def test_bad_render_requests_are_refused(client, anna, change, used):
    request = {**render_request([{"path": "anna/a.mp4"}, {"path": "anna/b.jpg"}]), **change}
    assert client.post("/video-ads/render", json=request, headers=anna).status_code == 400
    assert used("video_render") == 0


def test_a_job_belongs_to_one_user(client, db, anna, ben):
    job = jobs.start("anna", "plan", lambda progress: 1)
    assert client.get(f"/video-jobs/{job}", headers=ben).status_code == 404
    assert client.get(f"/video-jobs/{job}", headers=anna).status_code == 200


def test_each_user_and_the_server_have_a_job_limit(db):
    places = [jobs.hold_place(u) for u in ("a", "a", "b", "b")]
    with pytest.raises(jobs.Busy):
        jobs.hold_place("a")
    with pytest.raises(jobs.Busy):
        jobs.hold_place("c")
    for p in places:
        jobs.free_place(p)
    jobs.hold_place("a")


# ---------- videos over 50 MB ----------

def test_large_upload_is_shrunk_and_stored(client, db, anna, media_files, monkeypatch, work_dir):
    stored = []
    monkeypatch.setattr(media, "store_source", lambda local, path, on_progress=None: stored.append(path))
    data = db.files[("video-sources", "anna/clip.mp4")]
    job = finish(client, anna, client.post("/video-ads/upload-large", content=data, headers={**anna, "Content-Type": "video/mp4"}))
    assert job["status"] == "done", job
    assert stored == [job["result"]["path"]] and stored[0].startswith("anna/")


def test_large_upload_limits(client, db, anna, work_dir, monkeypatch):
    def send(content=b"x", kind="video/mp4"):
        return client.post("/video-ads/upload-large", content=content, headers={**anna, "Content-Type": kind}).status_code
    assert send(kind="text/html") == 400
    assert send(b"") == 400
    monkeypatch.setattr(routes, "MAX_UPLOAD_BYTES", 10)
    assert send(b"x" * 11) == 413
    assert send(iter([b"x" * 6, b"x" * 6])) == 413
    assert jobs._jobs == {}  # refused uploads don't keep their place
    places = [jobs.hold_place("anna") for _ in range(2)]
    assert send() == 429
    [jobs.free_place(p) for p in places]
    db.files = {("video-sources", f"anna/{n}.mp4"): b"" for n in range(config.MAX_UPLOADS_PER_DAY)}
    assert send() == 429


# ---------- timing ----------

@pytest.mark.parametrize("target", [20, 30])
def test_scene_timing_fits_the_target_without_repeats(target):
    sources = [{"kind": "video", "duration": 40.0}, {"kind": "image", "duration": None}]
    scenes = [{"source": 0, "start": s, "end": s + 4} for s in (0, 2, 35, 39)] + [{"source": 1, "start": 0, "end": 3}, {"source": 7, "start": 0, "end": 3}]
    plan = analysis.validate_plan({"scenes": scenes}, sources, target)
    assert plan["scene_seconds"] == pytest.approx(target - config.END_CARD_SECONDS, abs=0.2)
    clips = sorted((s["start"], s["end"]) for s in plan["scenes"] if s["source"] == 0)
    assert all(a[1] <= b[0] + 0.01 for a, b in zip(clips, clips[1:])) and clips[-1][1] <= 40


def test_a_plan_with_no_usable_scene_is_refused():
    with pytest.raises(analysis.AnalysisError):
        analysis.validate_plan({"scenes": [{"source": "x"}]}, [{"kind": "image", "duration": None}], 20)


@pytest.mark.parametrize("raw,link", [("example.com", "https://example.com"), ("http://a.b/c", "http://a.b/c"), ("javascript:alert(1)", None), ("not a link", None), ("", None)])
def test_button_links(raw, link):
    assert routes._normalize_link(raw) == link
