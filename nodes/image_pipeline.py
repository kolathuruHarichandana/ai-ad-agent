import logging

from nodes.image_strategy import build_image_prompt
from nodes.image_generator import generate_ad_image
from nodes.image_review import review_ad_image

MAX_REVISIONS = 2
log = logging.getLogger("adcraft.image")


def run_image_ad_pipeline(brief, platform, niche, variant, aspect_ratio="9:16", initial_feedback=None):
    """Strategy -> Generate -> Review loop with a revision cap so it can
    never run forever. Keeps the best-scoring image; if the image service
    fails on a revision, returns the best image so far instead of failing."""

    # initial_feedback: what to change compared with a previous image version
    # (the user's own feedback and/or the AI review of that version).
    feedback = initial_feedback
    best = None  # (score, image_bytes, mime_type, review, visual_prompt)
    revisions_used = 0

    for attempt in range(MAX_REVISIONS + 1):
        try:
            visual_prompt = build_image_prompt(brief, platform, niche, variant, feedback)
            image_bytes, mime_type = generate_ad_image(visual_prompt, aspect_ratio)
        except Exception:
            if best is None:
                raise  # nothing to fall back to
            log.exception("Image revision failed, keeping the best image so far")
            break
        try:
            review = review_ad_image(image_bytes, mime_type, brief, platform, niche, variant)
        except Exception:
            # Never lose a finished image because its review failed. An earlier
            # reviewed image wins; otherwise keep this one, honestly unscored.
            log.exception("Image review failed")
            if best is None:
                revisions_used = attempt + 1
                review = {"verdict": None, "error": "The AI reviewer couldn't be reached.", "suggestions": []}
                best = (0, image_bytes, mime_type, review, visual_prompt)
            break
        revisions_used = attempt + 1

        score = review.get("score") or 0
        if best is None or score > best[0]:
            best = (score, image_bytes, mime_type, review, visual_prompt)

        if review.get("verdict") == "APPROVED":
            break
        # Keep the original (user) feedback in every retry, plus the new AI notes.
        notes = review.get("feedback") or ""
        feedback = f"{initial_feedback}\n\nLatest AI review notes:\n{notes}" if initial_feedback else notes

    _, image_bytes, mime_type, review, visual_prompt = best
    return image_bytes, mime_type, review, visual_prompt, revisions_used
