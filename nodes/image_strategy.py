from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv
import os

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    google_api_key=os.getenv("GOOGLE_API_KEY")
)


def build_image_prompt(brief, platform, niche, variant, feedback=None):
    """Turns the selected ad copy and campaign context into a concrete
    visual scene description for the image generator."""

    feedback_section = f"\nPrevious feedback to address:\n{feedback}\n" if feedback else ""

    prompt = f"""
You are an art director creating the visual concept for a {platform} ad.

Product/offer: {brief}
Niche: {niche}
Ad copy hook: {variant.get('hook', '')}
Ad copy body: {variant.get('body', '')}
Ad copy CTA: {variant.get('cta', '')}
{feedback_section}

Describe ONE specific visual scene for a 9:16 vertical advertisement image
that matches this copy. Do not describe text or typography. The image should
be a clean photo, not a graphic with words on it.

First, silently pick from the copy: the ONE key action it promises, the
audience it names, and the mood. Then build the scene around them.

Rules for the scene:
- Subjects: 1 to 3 people at most, never a group lineup or crowd. If the copy
  names several audiences (e.g. kids, teens and adults), show 2-3 people of
  those different ages together.
- Action: they are DOING the key action at its peak moment, described as a
  specific pose (e.g. "mid-spin with arms flung wide", "jumping with knees
  tucked", "hitting a Bollywood hand pose while laughing"). Never standing
  still, smiling at the camera, or posing for a photo.
- With 2-3 people, each one does their OWN clearly recognisable move side by
  side (in sync or mirroring each other), with some space between them. No
  hugging, holding, grabbing or leaning on each other: physical contact
  between people reads as wrestling or hugging, not the activity.
- Framing: a tight medium shot (knees-up), slightly low camera angle, close to
  the subjects; the people fill most of the frame from top to bottom with
  faces large and clearly visible. No big empty walls, ceiling or floor.
- Crisp, frozen action as with a fast shutter: sharp subjects, no motion blur,
  no silhouettes, no strong backlighting or lens flare.
- Setting: a real, lived-in place that instantly says what the business is,
  never a plain empty room or blank wall. Name 2-3 specific details that fit
  the niche (e.g. for a dance studio: wall-length mirrors, a wooden ballet
  barre, warm pendant or string lights, a colourful accent wall, a speaker,
  other students dancing softly out of focus behind). Shallow depth of field so
  the background is rich and atmospheric but softly blurred and doesn't
  compete with the subjects.
- Lighting and colour: bright, warm, natural light with a few vivid colour
  accents that make the image pop in a feed.
- Brand-safe for all ages: people fully and appropriately dressed for the
  activity (e.g. t-shirts, track pants, joggers, hoodies), nothing revealing:
  no crop tops, sports bras, bare midriffs or shorts. Clothes in plain solid
  colours: no printed graphics, faces, slogans or logos on them.
- Genuine emotion matching the copy's mood (joy, confidence, excitement).

Start the description with the shot type and the exact number of people
(e.g. "Tight medium shot of two dancers, ..."), since image models follow the
start of a prompt most closely.

Respond with ONLY the visual description, 2-3 sentences, no preamble.
"""
    response = llm.invoke(prompt)
    return response.text.strip()