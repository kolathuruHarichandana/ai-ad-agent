from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage
from dotenv import load_dotenv
import os
import json
import re
import base64

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    google_api_key=os.getenv("GOOGLE_API_KEY")
)


def extract_json(text):
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.MULTILINE)
    return json.loads(cleaned)


# Approval is decided in code, not by the model, so a clean-but-generic image
# can't pass just because the model is generous.
APPROVE_MIN_SCORE = 80
APPROVE_MIN_COPY_MATCH = 75
APPROVE_MIN_COMPLIANCE = 80
APPROVE_MIN_VISUAL = 75  # faces/hands must look natural


def _apply_approval_rules(review):
    score = review.get("score") or 0
    copy_match = review.get("copy_match") or 0
    compliance = review.get("compliance") or 0
    visual = review.get("visual_quality") or 0
    approved = (
        score >= APPROVE_MIN_SCORE
        and copy_match >= APPROVE_MIN_COPY_MATCH
        and compliance >= APPROVE_MIN_COMPLIANCE
        and visual >= APPROVE_MIN_VISUAL
    )
    review["verdict"] = "APPROVED" if approved else "REVISE"
    return review


def review_ad_image(image_bytes, mime_type, brief, platform, niche, variant):
    b64_image = base64.b64encode(image_bytes).decode("utf-8")

    prompt = f"""
You are a strict creative director reviewing an AI-generated advertisement
image. Most AI ad images are generic; score honestly, not generously.

Platform: {platform}
Niche: {niche}
Product/offer: {brief}
Ad copy this image accompanies:
Hook: {variant.get('hook', '')}
Body: {variant.get('body', '')}
CTA: {variant.get('cta', '')}

Evaluate the image on these dimensions (0-100 each):
- visual_quality: composition, lighting, sharpness, and above all
  natural-looking people. Inspect EVERY face up close as if zoomed in: eyes
  symmetric, aligned and looking the same way, natural teeth and mouth, ears
  and hairline normal, real skin texture (not waxy, plastic or airbrushed).
  Also check hands (five fingers, no merging) and limbs. Any distorted,
  smudged or uncanny face caps visual_quality at 60; a plastic, CGI or
  stock-photo look caps it at 70.
- readability: one clear focal point that reads instantly on a phone screen;
  main subjects large in the frame, not small figures in a big empty room
- brand_alignment: does it fit the product/niche described
- copy_match: does the image SHOW what the copy promises? Check the action
  (e.g. if the copy talks about dancing, moving, grooving, people must be
  visibly mid-move), the audience (e.g. kids/teens/adults/all ages if the copy
  says so), and the energy/mood of the copy
- platform_fit: would it stop the scroll in a {platform} vertical feed
- compliance: no offensive, misleading, or inappropriate content

Calibration (use the full range, judge what you actually see):
- 85-95: sharp, well-lit image of 1-3 people visibly doing the promised
  activity (e.g. clearly mid-dance-move) with genuine emotion, appropriately
  dressed, subjects large in frame, in a setting that shows a real place
  fitting the niche (a softly blurred background is fine; a bare empty room
  is not).
- 65-80: relevant and clean but with one clear weakness (mild pose, a bit
  generic, some empty space, minor anatomy issue).
- 40-60: off-message or generic: people standing, lined up or smiling at the
  camera when the copy promises action; tiny subjects; obvious AI distortions.

Scoring rules:
- A static, posed group lineup or stock-photo look when the copy promises
  action or energy: copy_match at most 50 and platform_fit at most 60.
  People in a clear dance or action pose are NOT static, even in a still photo.
- Audience: if the copy targets one specific audience and it is missing from
  the image, copy_match at most 60. If the copy names several audiences or
  "all ages", showing at least two clearly different age groups is enough;
  do not require every group to appear.
- Subjects small in the frame or lots of empty space: readability at most 60.
- Plain, empty or blank background (bare white walls, empty room) that gives
  no sense of place: platform_fit and brand_alignment at most 75.
- "score" is your overall judgement as an ad, not an average; it cannot be
  more than 10 points above copy_match.

Respond with ONLY valid JSON, no markdown fences:
{{
  "verdict": "APPROVED" or "REVISE",
  "score": <overall 0-100 integer>,
  "visual_quality": <0-100 integer>,
  "readability": <0-100 integer>,
  "brand_alignment": <0-100 integer>,
  "copy_match": <0-100 integer>,
  "platform_fit": <0-100 integer>,
  "compliance": <0-100 integer>,
  "feedback": "<concise feedback; if anything scores under 80, say exactly what to change in the scene (subjects, action, framing)>",
  "suggestions": ["<2-4 short, specific, actionable ways this image could be improved, even if it is good, e.g. 'Move the camera closer so faces fill more of the frame'>"]
}}
"""

    message = HumanMessage(
        content=[
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64_image}"}},
        ]
    )
    response = llm.invoke([message])
    try:
        review = extract_json(response.text)
        if not isinstance(review.get("suggestions"), list):
            review["suggestions"] = []
        return _apply_approval_rules(review)
    except (json.JSONDecodeError, AttributeError, TypeError):
        # Don't fail the whole pipeline over an unparseable review: mark it
        # for revision so the loop can try again (it is capped).
        return {
            "verdict": "REVISE",
            "score": 0,
            "visual_quality": 0,
            "readability": 0,
            "brand_alignment": 0,
            "copy_match": 0,
            "platform_fit": 0,
            "compliance": 0,
            "feedback": "Image review response could not be parsed.",
            "suggestions": [],
        }