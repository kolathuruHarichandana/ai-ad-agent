from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv
import os
import json
import re

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    google_api_key=os.getenv("GOOGLE_API_KEY")
)


def extract_json(text):
    """Strip markdown code fences if Gemini wraps the JSON in them."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.MULTILINE)
    return json.loads(cleaned)


def copywriter_node(state):
    feedback_section = ""
    if state.get("review_feedback"):
        feedback_section = f"""
Previous reviewer feedback to address:
{state['review_feedback']}

Revise the copy to fix these issues while keeping what worked.
"""

    plan_section = ""
    if state.get("strategy"):
        plan_section = f"""
Key points: {json.dumps(state['content_notes'])}
Audience research: {json.dumps(state['research_notes'])}
Strategy to follow: {json.dumps(state['strategy'])}

Use one of the strategy's variant angles for each version. Facts about the product must come from the brief.
"""

    prompt = f"""
You are an expert ad copywriter for {state['platform']}.

Brief: {state['brief']}
Niche: {state['niche']}
{plan_section}{feedback_section}

Generate exactly 5 ad copy variants.

Respond with ONLY valid JSON, no markdown code fences, no extra text.
Use exactly this structure:

{{
  "variants": [
    {{"hook": "...", "body": "...", "cta": "..."}},
    {{"hook": "...", "body": "...", "cta": "..."}},
    {{"hook": "...", "body": "...", "cta": "..."}},
    {{"hook": "...", "body": "...", "cta": "..."}},
    {{"hook": "...", "body": "...", "cta": "..."}}
  ]
}}
"""
    response = llm.invoke(prompt)

    try:
        parsed = extract_json(response.text())
        variants = parsed.get("variants", [])
    except (json.JSONDecodeError, AttributeError):
        # Fallback: keep the raw text so nothing crashes, frontend can
        # still show something even if parsing failed.
        variants = [{"hook": "", "body": response.text(), "cta": ""}]

    state['copy_variants'] = variants
    return state