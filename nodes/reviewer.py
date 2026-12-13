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
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.MULTILINE)
    return json.loads(cleaned)


def reviewer_node(state):
    variants_text = json.dumps(state['copy_variants'], indent=2)

    prompt = f"""
You are a brand and platform compliance reviewer.

Platform: {state['platform']}
Niche: {state['niche']}
Ad copy variants to review:
{variants_text}

Check them for platform ad rules and brand safety: no misleading, harmful or offensive claims.
Evaluate the variants as a set. Score each dimension 0-100.

Respond with ONLY valid JSON, no markdown code fences, no extra text.
Use exactly this structure:

{{
  "verdict": "APPROVED" or "REVISE",
  "score": <overall 0-100 integer>,
  "hook_strength": <0-100 integer>,
  "tone_fit": <0-100 integer>,
  "compliance": <0-100 integer>,
  "cta_clarity": <0-100 integer>,
  "feedback": "<concise feedback string, mention specific variant numbers if REVISE>"
}}
"""
    response = llm.invoke(prompt)

    try:
        parsed = extract_json(response.text())
    except (json.JSONDecodeError, AttributeError):
        parsed = {
            "verdict": "REVISE",
            "score": 0,
            "hook_strength": 0,
            "tone_fit": 0,
            "compliance": 0,
            "cta_clarity": 0,
            "feedback": "Reviewer response could not be parsed.",
        }

    state['review'] = parsed
    state['review_feedback'] = parsed.get("feedback", "")
    state['approved'] = parsed.get("verdict") == "APPROVED"
    state['revision_count'] += 1
    return state