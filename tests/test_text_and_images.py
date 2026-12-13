"""Ad copy, image ads, campaigns and daily limits."""
import pytest

import api
import nodes.image_pipeline as pipeline
from nodes.image_generator import ImageGenerationError

COPY = {"hook": "h", "body": "b", "cta": "c"}
AD = {"brief": "Soy candles", "platform": "Instagram"}
IMAGE = {**AD, "variant": COPY, "variant_index": 0}
GOOD = {"verdict": "APPROVED", "score": 90}
WEAK = {"verdict": "REVISE", "score": 60, "feedback": "closer"}


def returns(*results):
    """A stand-in that gives each result in turn, raising the ones that are errors."""
    left = list(results)

    def fn(*_, **__):
        result = left.pop(0)
        if isinstance(result, Exception):
            raise result
        return result
    return fn


@pytest.fixture
def copywriter(monkeypatch):
    def use(*results):
        monkeypatch.setattr(api.agent, "invoke", returns(*results), raising=False)
    return use


@pytest.fixture
def images(monkeypatch):
    def use(generate, review):
        monkeypatch.setattr(pipeline, "build_image_prompt", lambda *_: "prompt")
        monkeypatch.setattr(pipeline, "generate_ad_image", returns(*generate))
        monkeypatch.setattr(pipeline, "review_ad_image", returns(*review))
    return use


WRITTEN = {"copy_variants": [COPY], "review": {"score": 88, "feedback": "ok"}, "approved": True, "revision_count": 1}


def test_writes_copy_and_counts_it(client, anna, copywriter, used):
    copywriter(WRITTEN)
    response = client.post("/generate-ad", json=AD, headers=anna)
    assert response.json() == {"copy_variants": [COPY], "review": WRITTEN["review"], "approved": True, "revisions_used": 1}
    assert used("text") == 1


def test_failed_copy_is_not_counted(client, anna, copywriter, used):
    copywriter(RuntimeError("x"), {**WRITTEN, "copy_variants": None})
    assert [client.post("/generate-ad", json=AD, headers=anna).status_code for _ in range(2)] == [502, 502]
    assert used("text") == 0


def test_an_unreadable_review_is_not_shown_as_a_score(client, anna, copywriter):
    copywriter({**WRITTEN, "review": {"score": 0, "feedback": "Reviewer response could not be parsed."}})
    review = client.post("/generate-ad", json=AD, headers=anna).json()["review"]
    assert "score" not in review and review["error"]


def test_daily_limit_per_user(client, anna, ben, copywriter, monkeypatch):
    monkeypatch.setenv("DAILY_LIMIT_TEXT", "1")
    copywriter(WRITTEN, WRITTEN)
    assert client.post("/generate-ad", json=AD, headers=anna).status_code == 200
    refused = client.post("/generate-ad", json=AD, headers=anna)
    assert refused.status_code == 429 and "today's limit of 1 text ads" in refused.text
    assert client.post("/generate-ad", json=AD, headers=ben).status_code == 200
    assert client.get("/usage", headers=anna).json()["items"][0] == {"kind": "text", "label": "text ads", "used": 1, "limit": 1}


def test_daily_limit_for_everyone_together(client, anna, ben, copywriter, monkeypatch, used):
    monkeypatch.setenv("DAILY_TOTAL_TEXT", "1")
    copywriter(WRITTEN)
    assert client.post("/generate-ad", json=AD, headers=anna).status_code == 200
    refused = client.post("/generate-ad", json=AD, headers=ben)  # a new account doesn't help
    assert refused.status_code == 429 and "all the text ads it can today" in refused.text
    assert used("text") == 1


def test_no_ai_work_when_the_limit_cannot_be_checked(client, db, anna, copywriter):
    copywriter()  # any AI call would fail the test
    db.broken = {("rpc", "usage_take")}
    assert client.post("/generate-ad", json=AD, headers=anna).status_code == 503


def test_regenerated_copy_is_saved_to_the_campaign(client, db, anna, monkeypatch):
    db.tables["campaigns"] = [{"id": "c", "user_id": "anna", "copy_variants": [COPY, COPY]}]
    monkeypatch.setattr(api, "regenerate_variant", lambda **_: ({**COPY, "hook": "new"}, {"score": 91}))
    ask = {**AD, "campaign_id": "c", "variant_index": 1}
    assert client.post("/regenerate-ad", json=ask, headers=anna).json()["saved"] is True
    assert db.tables["campaigns"][0]["copy_variants"] == [COPY, {**COPY, "hook": "new", "_score": 91}]
    assert client.post("/regenerate-ad", json={**ask, "variant_index": 5}, headers=anna).status_code == 400


# ---------- images ----------

def test_image_is_saved_and_waits_for_the_user(client, db, anna, images, used):
    images([(b"1", "image/jpeg")], [GOOD])
    asset = client.post("/generate-image-ad", json=IMAGE, headers=anna).json()["asset"]
    assert (asset["ai_status"], asset["user_status"], asset["version"]) == ("ai_approved", "awaiting_user", 1)
    assert asset["storage_path"].startswith("anna/") and db.files[("ad-images", asset["storage_path"])] == b"1"
    assert used("image") == 1


@pytest.mark.parametrize("generate,review,kept,verdict", [
    ([(b"1", "i")], [RuntimeError("down")], b"1", None),                           # the review fails: keep the image, unscored
    ([(b"1", "i"), (b"2", "i")], [WEAK, RuntimeError("down")], b"1", "REVISE"),     # a later review fails: keep the reviewed one
    ([(b"1", "i"), (b"2", "i")], [WEAK, GOOD], b"2", "APPROVED"),
    ([(b"1", "i"), ImageGenerationError("busy")], [WEAK], b"1", "REVISE"),
])
def test_a_finished_image_is_never_lost(images, generate, review, kept, verdict):
    images(generate, review)
    image, _, result, *_ = pipeline.run_image_ad_pipeline("b", "Instagram", "n", COPY)
    assert image == kept and result["verdict"] == verdict


def test_a_failed_review_is_stored_as_failed(client, anna, images):
    images([(b"1", "image/png")], [RuntimeError("down")])
    asset = client.post("/generate-image-ad", json=IMAGE, headers=anna).json()["asset"]
    assert asset["ai_status"] is None and asset["review"]["error"]


def test_no_image_means_no_record_and_no_charge(client, db, anna, images, used):
    images([ImageGenerationError("internal detail")], [])
    reply = client.post("/generate-image-ad", json=IMAGE, headers=anna).json()
    assert reply["success"] is False and "internal" not in reply["error"]
    assert used("image") == 0 and not db.tables.get("image_assets")


def test_a_record_that_cannot_be_saved_leaves_no_file_behind(client, db, anna, images, used):
    images([(b"1", "image/png")], [GOOD])
    db.broken = {("image_assets", "insert")}
    assert client.post("/generate-image-ad", json=IMAGE, headers=anna).json()["success"] is False
    assert db.files == {} and used("image") == 0


def test_improving_an_image_keeps_the_old_version(client, db, anna, images):
    db.tables["campaigns"] = [{"id": "c", "user_id": "anna"}]
    images([(b"1", "image/png"), (b"2", "image/png")], [GOOD, GOOD])
    first = client.post("/generate-image-ad", json={**IMAGE, "campaign_id": "c"}, headers=anna).json()["asset"]
    second = client.post("/generate-image-ad", json={**IMAGE, "parent_id": first["id"], "user_feedback": "warmer"}, headers=anna).json()["asset"]
    assert (second["version"], second["parent_id"], second["campaign_id"]) == (2, first["id"], "c")
    old = db.tables["image_assets"][0]
    assert (old["user_status"], old["user_feedback"]) == ("changes_requested", "warmer") and len(db.files) == 2


def test_approve_then_delete_an_image(client, db, anna):
    db.tables["image_assets"] = [{"id": "i", "user_id": "anna", "storage_path": "anna/i.jpg"}]
    db.files = {("ad-images", "anna/i.jpg"): b"1"}
    assert client.patch("/image-assets/i/status", json={"status": "user_approved"}, headers=anna).json()["asset"]["user_status"] == "user_approved"
    assert client.patch("/image-assets/i/status", json={"status": "hacked"}, headers=anna).status_code == 422
    db.broken = {("ad-images", "remove")}
    assert client.delete("/image-assets/i", headers=anna).status_code == 502 and db.tables["image_assets"]
    db.broken = set()
    assert client.delete("/image-assets/i", headers=anna).status_code == 200
    assert db.files == {} and db.tables["image_assets"] == []


def test_deleting_a_campaign_takes_its_files_and_nothing_else(client, db, anna):
    db.tables = {"campaigns": [{"id": "c", "user_id": "anna"}, {"id": "keep", "user_id": "anna"}],
                 "image_assets": [{"id": "1", "user_id": "anna", "campaign_id": "c", "storage_path": "anna/1.jpg"},
                                  {"id": "2", "user_id": "anna", "campaign_id": "keep", "storage_path": "anna/2.jpg"}],
                 "video_assets": [{"id": "v", "user_id": "anna", "campaign_id": "c", "storage_path": "anna/v.mp4", "sources": [{"path": "anna/s.mp4"}]}]}
    db.files = {("ad-images", "anna/1.jpg"): b"", ("ad-images", "anna/2.jpg"): b"", ("ad-videos", "anna/v.mp4"): b"", ("video-sources", "anna/s.mp4"): b""}
    assert client.delete("/campaigns/c", headers=anna).json() == {"success": True, "deleted_id": "c", "images": 1, "videos": 1}
    assert [c["id"] for c in db.tables["campaigns"]] == ["keep"] and list(db.files) == [("ad-images", "anna/2.jpg")]
