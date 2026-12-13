"""Login, email confirmation, ownership, request size and what the API gives away."""
import pytest

import api
from video import media

AD = {"brief": "Soy candles", "platform": "Instagram"}
COPY = {"hook": "h", "body": "b", "cta": "c"}
PRIVATE_ROUTES = [
    ("POST", "/generate-ad"), ("POST", "/generate-ad/stream"), ("POST", "/regenerate-ad"), ("POST", "/generate-image-ad"), ("GET", "/usage"),
    ("DELETE", "/campaigns/1"), ("PATCH", "/image-assets/1/status"), ("DELETE", "/image-assets/1"),
    ("POST", "/video-ads/upload-large"), ("POST", "/video-ads/plan"), ("POST", "/video-ads/render"),
    ("GET", "/video-jobs/1"), ("PATCH", "/video-assets/1/status"), ("DELETE", "/video-assets/1"),
]


def body_for(path):
    return {"/generate-image-ad": {**AD, "variant": COPY, "variant_index": 0},
            "/video-ads/plan": {"sources": [], "copy": COPY},
            "/video-ads/render": {"sources": [], "scenes": [], "copy": COPY}}.get(path, {"status": "rejected"} if "status" in path else AD)


def test_every_route_is_listed_above():
    """A new route must be added to PRIVATE_ROUTES, so it can't be forgotten."""
    def routes(items):
        for r in items:
            inner = getattr(r, "original_router", None)
            yield from routes(inner.routes) if inner else [r]
    real = {(m, r.path.replace("{campaign_id}", "1").replace("{asset_id}", "1").replace("{job_id}", "1"))
            for r in routes(api.app.routes) for m in r.methods}
    assert real - {("GET", "/")} == set(PRIVATE_ROUTES)


@pytest.mark.parametrize("method,path", PRIVATE_ROUTES)
@pytest.mark.parametrize("headers,status", [({}, 401), ({"Authorization": "Bearer wrong"}, 401), ({"Authorization": "Basic x"}, 401),
                                            ({"Authorization": "Bearer token-new"}, 403)])
def test_needs_a_confirmed_login(client, method, path, headers, status):
    response = client.request(method, path, headers=headers, json=None if method in ("GET", "DELETE") else body_for(path))
    assert response.status_code == status, response.text


def test_other_peoples_things_look_missing(client, db, anna, ben):
    db.tables = {"image_assets": [{"id": "i", "user_id": "ben", "storage_path": "ben/i.jpg"}],
                 "video_assets": [{"id": "v", "user_id": "ben", "storage_path": "ben/v.mp4"}],
                 "campaigns": [{"id": "c", "user_id": "ben", "copy_variants": [COPY]}]}
    status = {"status": "user_approved"}
    for response in (
        client.patch("/image-assets/i/status", json=status, headers=anna), client.delete("/image-assets/i", headers=anna),
        client.patch("/video-assets/v/status", json=status, headers=anna), client.delete("/video-assets/v", headers=anna),
        client.delete("/campaigns/c", headers=anna),
        client.post("/regenerate-ad", json={**AD, "campaign_id": "c", "variant_index": 0}, headers=anna),
        client.post("/generate-image-ad", json={**AD, "variant": COPY, "variant_index": 0, "campaign_id": "c"}, headers=anna),
        client.post("/generate-image-ad", json={**AD, "variant": COPY, "variant_index": 0, "parent_id": "i"}, headers=anna),
    ):
        assert response.status_code == 404
    assert client.patch("/image-assets/i/status", json=status, headers=ben).status_code == 200


@pytest.mark.parametrize("path", ["ben/clip.mp4", "anna/../ben/clip.mp4", "anna/sub/clip.mp4", "/anna/clip.mp4", "anna\\clip.mp4"])
def test_video_files_outside_your_folder_are_refused(client, anna, path):
    response = client.post("/video-ads/plan", json={"sources": [{"path": path}], "copy": COPY}, headers=anna)
    assert response.status_code == 403


def test_large_requests_are_refused(client, anna):
    assert client.post("/generate-ad", content=b"x" * (api.MAX_BODY_BYTES + 1), headers=anna).status_code == 413
    pieces = (b"x" * 100_000 for _ in range(12))  # sent without saying how large it is
    assert client.post("/generate-ad", content=pieces, headers={**anna, "Content-Type": "application/json"}).status_code == 413


def test_bad_fields_are_named_but_not_repeated(client, anna):
    response = client.post("/generate-ad", json={"brief": "secret" * 1000, "platform": "TikTok"}, headers=anna)
    assert response.status_code == 422 and "brief" in response.text and "secret" not in response.text
    assert client.post("/generate-ad", json={"brief": "   ", "platform": "TikTok"}, headers=anna).status_code == 422


def test_errors_never_show_internal_details(client, anna, monkeypatch):
    def fail(*_, **__):
        raise RuntimeError("503 key=AIzaSECRET at D:\\server\\path")
    monkeypatch.setattr(api.agent, "invoke", fail, raising=False)
    response = client.post("/generate-ad", json=AD, headers=anna)
    assert response.status_code == 502 and "overloaded" in response.text
    assert "AIza" not in response.text and "server" not in response.text


def test_only_our_website_may_call_the_api(client):
    ask = {"Access-Control-Request-Method": "POST"}
    assert client.options("/generate-ad", headers={**ask, "Origin": "http://localhost:5173"}).headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "access-control-allow-origin" not in client.options("/generate-ad", headers={**ask, "Origin": "https://evil.example"}).headers


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_the_route_list_is_hidden(client, path):
    assert client.get(path).status_code == 404


def test_a_playlist_dressed_up_as_a_video_is_refused(tmp_path):
    """ffmpeg would otherwise open whatever file or address the playlist names."""
    real = tmp_path / "other_user.mp4"
    media._run([media.FFMPEG, "-y", "-f", "lavfi", "-i", "testsrc=d=2:s=320x240", str(real)], "test clip")
    assert media.probe(real, "video")["duration"] == 2
    fakes = {"concat": "ffconcat version 1.0\nfile other_user.mp4\nduration 2\n",
             "hls": "#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\nother_user.mp4\n#EXT-X-ENDLIST\n"}
    for name, text in fakes.items():
        fake = tmp_path / f"{name}.mp4"
        fake.write_text(text)
        with pytest.raises(media.MediaError):
            media.probe(fake, "video")
