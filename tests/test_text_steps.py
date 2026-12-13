"""The five steps behind a text ad, run through the real graph with a stand-in for Gemini."""
import json
from types import SimpleNamespace as NS

import pytest

import nodes.copywriter as copywriter
import nodes.reviewer as reviewer
import nodes.strategist as strategist

AD = {"brief": "Soy candles", "platform": "Instagram", "niche": "home", "focus": "gifts"}
COPY = {"hook": "h", "body": "b", "cta": "c"}
CONTENT = {"offer": "candles", "key_points": ["soy"], "core_message": "cozy"}
RESEARCH = {"audience": "gift buyers", "needs": ["easy gifts"], "objections": ["price"], "trends": ["slow mornings"]}
STRATEGY = {"main_angle": "a calm gift", "tone": "warm", "variant_angles": ["1", "2", "3", "4", "5"], "call_to_action": "shop"}
WRITTEN = {"variants": [COPY] * 5}
GOOD = {"verdict": "APPROVED", "score": 90, "feedback": "ok"}
WEAK = {"verdict": "REVISE", "score": 50, "feedback": "shorter hook"}


class Text(str):
    def __call__(self): return str(self)  # some nodes read .text, others .text()


@pytest.fixture
def gemini(monkeypatch):
    """Gives each answer in turn and keeps the prompts."""
    prompts = []

    def use(*answers):
        left = list(answers)

        def invoke(prompt):
            prompts.append(prompt)
            answer = left.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return NS(text=Text(answer if isinstance(answer, str) else json.dumps(answer)))
        for module in (strategist, copywriter, reviewer):
            monkeypatch.setattr(module, "llm", NS(invoke=invoke))
        return prompts
    return use


def lines(client, who):
    response = client.post("/generate-ad/stream", json=AD, headers=who)
    assert response.status_code == 200
    return [json.loads(line) for line in response.text.splitlines()]


def test_each_step_runs_and_feeds_the_next(client, anna, gemini, used):
    prompts = gemini(CONTENT, RESEARCH, STRATEGY, WRITTEN, GOOD)
    *steps, last = lines(client, anna)
    assert [s["step"] for s in steps] == ["understand", "research", "strategize", "copywriter", "reviewer"]
    assert last["result"] == {"copy_variants": [COPY] * 5, "review": GOOD, "approved": True, "revisions_used": 1}
    assert "Soy candles" in prompts[0] and "Focus on: gifts" in prompts[0]
    assert "cozy" in prompts[1] and "gift buyers" in prompts[2]
    assert all(text in prompts[3] for text in ("cozy", "gift buyers", "a calm gift"))
    assert used("text") == 1


def test_changes_go_back_to_writing_without_repeating_the_analysis(client, anna, gemini):
    prompts = gemini(CONTENT, RESEARCH, STRATEGY, WRITTEN, WEAK, WRITTEN, GOOD)
    *steps, last = lines(client, anna)
    assert [s["step"] for s in steps][3:] == ["copywriter", "reviewer", "copywriter", "reviewer"]
    assert "shorter hook" in prompts[5] and "a calm gift" in prompts[5]
    assert last["result"]["revisions_used"] == 2


def test_stops_after_three_rounds(client, anna, gemini):
    gemini(CONTENT, RESEARCH, STRATEGY, *[WRITTEN, WEAK] * 3)
    assert lines(client, anna)[-1]["result"]["approved"] is False


def test_an_unreadable_step_is_tried_once_more(client, anna, gemini):
    gemini("sorry", CONTENT, RESEARCH, STRATEGY, WRITTEN, GOOD)
    assert "result" in lines(client, anna)[-1]


@pytest.mark.parametrize("answers, message", [
    (["sorry", "sorry"], "couldn't be read"),
    ([CONTENT, {"audience": "x"}, {"audience": "x"}], "couldn't be read"),
    ([CONTENT, RuntimeError("429 RESOURCE_EXHAUSTED key=abc")], "usage limit"),
])
def test_a_failed_step_is_an_error_not_a_pretend_analysis(client, anna, gemini, used, answers, message):
    gemini(*answers)
    last = lines(client, anna)[-1]
    assert message in last["error"] and "abc" not in last["error"]
    assert used("text") == 0


def test_the_plain_route_runs_the_same_steps(client, anna, gemini):
    prompts = gemini(CONTENT, RESEARCH, STRATEGY, WRITTEN, GOOD)
    assert client.post("/generate-ad", json=AD, headers=anna).json()["approved"] is True
    assert len(prompts) == 5


def test_the_daily_limit_is_checked_before_any_ai_work(client, anna, gemini, monkeypatch):
    monkeypatch.setenv("DAILY_LIMIT_TEXT", "0")
    prompts = gemini()
    assert client.post("/generate-ad/stream", json=AD, headers=anna).status_code == 429
    assert prompts == []
