"""The three thinking steps before any copy is written: understand the offer, study the audience, pick a strategy.

Each step is its own AI request and passes its notes on to the next. Research comes from what Gemini already
knows, not from a live web search, so the prompts forbid made-up figures. If a step fails, the ad fails with an
error instead of carrying on as if the analysis had happened.
"""
import json

from nodes.copywriter import extract_json, llm

ATTEMPTS = 2  # an unreadable answer gets one more try


def _ask(prompt, keys):
    fields = ",\n".join(f'  "{key}": {shape}' for key, shape in keys.items())
    full = f"{prompt}\nKeep every entry to one short sentence.\nRespond with ONLY valid JSON, no markdown code fences, no extra text:\n{{\n{fields}\n}}"
    for attempt in range(ATTEMPTS):
        try:
            notes = extract_json(llm.invoke(full).text)
            if isinstance(notes, dict) and all(notes.get(key) for key in keys):
                return {key: notes[key] for key in keys}
        except json.JSONDecodeError:
            pass
    raise json.JSONDecodeError("The analysis step gave no readable answer", "", 0)


def understand_node(state):
    return {"content_notes": _ask(f"""
You are an advertising planner. Read this brief and pull out what the ad must say.

Brief: {state['brief']}
Niche: {state['niche']}

Use only facts that are in the brief. Never invent prices, offers, results or features.
""", {"offer": '"what is being offered"', "key_points": '["up to 4 facts from the brief"]', "core_message": '"the one thing people should remember"'})}


def research_node(state):
    return {"research_notes": _ask(f"""
You are an audience researcher. Describe who this ad should reach on {state['platform']}.

Niche: {state['niche']}
What the ad is about: {json.dumps(state['content_notes'])}

Use general knowledge of this market. You have no live data, so never give statistics, dates, sources or
competitor names.
""", {"audience": '"who is most likely to buy"', "needs": '["up to 3 things they want"]', "objections": '["up to 3 reasons they hesitate"]',
      "trends": '["up to 3 content styles that suit this niche on this platform"]'})}


def strategy_node(state):
    return {"strategy": _ask(f"""
You are an advertising strategist. Choose the best approach for this ad on {state['platform']}.

Brief: {state['brief']}
What the ad is about: {json.dumps(state['content_notes'])}
Audience research: {json.dumps(state['research_notes'])}

If the brief says what to focus on, the strategy must follow it.
""", {"main_angle": '"the main idea of the ad"', "tone": '"how it should sound"', "variant_angles": '["5 different angles, one for each copy version"]',
      "call_to_action": '"what people should do next"'})}
