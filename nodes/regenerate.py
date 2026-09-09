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

MAX_REVISIONS = 3


def extract_json(text):
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.MULTILINE)
    return json.loads(cleaned)


def generate_single_variant(brief, platform, niche, current_variant=None, feedback=None):
    context = ""
    if current_variant:
        context += f"""
The current variant to improve:
{json.dumps(current_variant, indent=2)}
"""
    if feedback:
        context += f"""
Feedback to address:
{feedback}
"""

    prompt = f"""
You are an expert ad copywriter for {platform}.

Brief: {brief}
Niche: {niche}
{context}

Generate ONE improved ad copy variant. Keep what works, fix what doesn't.

Respond with ONLY valid JSON, no markdown fences, no extra text:
{{"hook": "...", "body": "...", "cta": "..."}}
"""
    response = llm.invoke(prompt)
    return extract_json(response.text)


def review_single_variant(variant, platform, niche):
    prompt = f"""
You are a brand and platform compliance reviewer.

Platform: {platform}
Niche: {niche}
Ad copy variant:
{json.dumps(variant, indent=2)}

Respond with ONLY valid JSON, no markdown fences:
{{
  "verdict": "APPROVED" or "REVISE",
  "score": <0-100 integer>,
  "hook_strength": <0-100 integer>,
  "tone_fit": <0-100 integer>,
  "compliance": <0-100 integer>,
  "cta_clarity": <0-100 integer>,
  "feedback": "<concise feedback>"
}}
"""
    response = llm.invoke(prompt)
    return extract_json(response.text)


def regenerate_variant(brief, platform, niche, current_variant=None, feedback=None):
    """Regenerate a single variant, looping through Copywriter->Reviewer
    up to MAX_REVISIONS times, respecting the same cap as the main graph."""
    variant = None
    review = None

    for attempt in range(MAX_REVISIONS):
        try:
            variant = generate_single_variant(
                brief, platform, niche,
                current_variant=current_variant if attempt == 0 else variant,
                feedback=feedback if attempt == 0 else review.get("feedback"),
            )
            review = review_single_variant(variant, platform, niche)
        except (json.JSONDecodeError, AttributeError, KeyError) as e:
            if variant is None:
                raise
            break

        if review.get("verdict") == "APPROVED":
            break

    return variant, review