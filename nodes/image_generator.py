import base64
import os
import re
import time
import urllib.parse

import requests
from dotenv import load_dotenv

load_dotenv()

# Order of image sources, best free option first:
#   1. Cloudflare Workers AI (free 10,000 neurons/day, resets 00:00 UTC = 5:30 AM IST)
#   2. Pollinations with an API key (paid balance), falling back to cheaper models
#   3. Pollinations free endpoint (no key, rate limited, watermark)
CLOUDFLARE_ACCOUNT_ID = (os.getenv("CLOUDFLARE_ACCOUNT_ID") or "").strip()
CLOUDFLARE_API_TOKEN = (os.getenv("CLOUDFLARE_API_TOKEN") or "").strip()
CLOUDFLARE_MODEL = os.getenv("CLOUDFLARE_MODEL", "@cf/black-forest-labs/flux-2-klein-4b")

# Without a key: the old free endpoint (~1 image / 45s per IP, watermark, low quality).
# With a key (https://enter.pollinations.ai): the new endpoint, which is the
# only one that accepts keys, and a chosen model.
FREE_URL = "https://image.pollinations.ai/prompt"
KEY_URL = "https://gen.pollinations.ai/image"

POLLINATIONS_API_KEY = os.getenv("POLLINATIONS_API_KEY")
# Default: FLUX 1.1 Pro - most natural faces and photo realism (~0.03 pollen/image).
# Cheaper options via POLLINATIONS_MODEL in .env: "klein" (FLUX.2 Klein, good,
# ~0.005) or "zimage" (Z-Image Turbo, ~0.004, plastic-looking faces).
POLLINATIONS_MODEL = os.getenv("POLLINATIONS_MODEL", "black-forest-labs/flux.1.1-pro")

SIZES = {
    "9:16": (768, 1344),
    "1:1": (1024, 1024),
    "16:9": (1344, 768),
}

# Status codes worth retrying: rate limit / free limit / server busy.
RETRYABLE = {402, 429, 500, 502, 503, 504}
MAX_ATTEMPTS = 4
DEFAULT_WAIT = 20   # seconds, when the server doesn't say how long
MAX_WAIT = 50       # never sleep longer than this per attempt


# Cheaper models to fall back to, in order, when the balance can't cover the chosen one.
FALLBACK_MODELS = ["klein", "zimage"]


class ImageGenerationError(Exception):
    pass


class InsufficientBalanceError(ImageGenerationError):
    pass


def _retry_after(response):
    """Seconds to wait, from a Retry-After header or the 'Retry after Ns'
    text Pollinations puts in its free-limit error."""
    header = response.headers.get("Retry-After")
    if header and header.isdigit():
        return int(header)
    match = re.search(r"[Rr]etry after (\d+)\s*s", response.text or "")
    if match:
        return int(match.group(1)) + 2
    return DEFAULT_WAIT


def _error_message(response):
    try:
        return response.json().get("error", {}).get("message") or response.text[:200]
    except ValueError:
        return f"HTTP {response.status_code}"


def generate_ad_image(visual_prompt, aspect_ratio="9:16", seed=None):
    """Generate an ad image via Pollinations.ai.
    Retries with backoff when the service is rate limited or busy, and falls
    back to cheaper models when the account balance is too low.
    Returns raw image bytes and a mime type."""

    width, height = SIZES.get(aspect_ratio, SIZES["9:16"])

    full_prompt = (
        f"{visual_prompt}. Professional commercial advertisement photograph, "
        f"sharp focus, subject in focus and clearly visible, bright even lighting, "
        f"high detail, rich atmospheric background with soft bokeh, "
        f"brand-safe and family-friendly, people fully and modestly clothed, "
        f"no text, no logos, no watermark"
    )
    encoded = urllib.parse.quote(full_prompt)

    errors = []

    if CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN:
        try:
            return _cloudflare_generate(full_prompt, width, height, seed)
        except ImageGenerationError as e:
            errors.append(f"Cloudflare: {e}")

    if POLLINATIONS_API_KEY:
        # Try the chosen model, then cheaper ones if the balance can't cover it.
        headers = {"Authorization": f"Bearer {POLLINATIONS_API_KEY}"}
        for model in _model_chain():
            params = {"width": width, "height": height, "model": model,
                      "nologo": "true", "safe": "true", **_seed(seed)}
            try:
                return _request_with_retries(f"{KEY_URL}/{encoded}", params, headers)
            except InsufficientBalanceError:
                continue
            except ImageGenerationError as e:
                errors.append(f"Pollinations ({model}): {e}")
                break
        else:
            errors.append("Pollinations: balance too low (top up at enter.pollinations.ai)")

    # Last resort: free Pollinations endpoint (no key needed).
    try:
        return _request_with_retries(f"{FREE_URL}/{encoded}", {"width": width, "height": height, **_seed(seed)}, {})
    except ImageGenerationError as e:
        errors.append(f"Pollinations free: {e}")

    raise ImageGenerationError("No image source could generate an image. " + " | ".join(errors))


def _cloudflare_generate(prompt, width, height, seed=None):
    """FLUX.2 models on Workers AI take multipart form data and return
    {"result": {"image": "<base64>"}}."""
    url = (f"https://api.cloudflare.com/client/v4/accounts/{CLOUDFLARE_ACCOUNT_ID}"
           f"/ai/run/{CLOUDFLARE_MODEL}")
    fields = {"prompt": prompt[:2048], "width": str(width), "height": str(height)}
    if seed is not None:
        fields["seed"] = str(seed)
    files = {k: (None, v) for k, v in fields.items()}  # send as multipart form fields

    try:
        response = requests.post(url, files=files, timeout=120,
                                 headers={"Authorization": f"Bearer {CLOUDFLARE_API_TOKEN}"})
    except requests.RequestException as e:
        raise ImageGenerationError(f"network error: {e}")

    try:
        data = response.json()
    except ValueError:
        raise ImageGenerationError(f"HTTP {response.status_code}")

    image_b64 = (data.get("result") or {}).get("image")
    if response.status_code == 200 and image_b64:
        return base64.b64decode(image_b64), "image/jpeg"

    msgs = "; ".join(e.get("message", "") for e in data.get("errors") or []) or f"HTTP {response.status_code}"
    raise ImageGenerationError(msgs)


def _seed(seed):
    return {"seed": seed} if seed is not None else {}


def _model_chain():
    chain = []
    for m in [POLLINATIONS_MODEL, *FALLBACK_MODELS]:
        if m not in chain:
            chain.append(m)
    return chain


def _is_insufficient_balance(response):
    text = (response.text or "").lower()
    return response.status_code == 402 and ("balance" in text or "top up" in text or "needs $" in text)


def _request_with_retries(url, params, headers):
    last_error = "unknown error"
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            response = requests.get(url, params=params, headers=headers, timeout=120)
        except requests.RequestException as e:
            last_error = f"network error: {e}"
            wait = DEFAULT_WAIT
        else:
            content_type = response.headers.get("Content-Type", "")
            if response.status_code == 200 and content_type.startswith("image/"):
                return response.content, content_type.split(";")[0]

            # Out of credits: retrying can't help, let the caller try a cheaper model.
            if _is_insufficient_balance(response):
                raise InsufficientBalanceError(_error_message(response))

            last_error = f"{response.status_code}: {_error_message(response)}"
            if response.status_code not in RETRYABLE:
                break
            wait = _retry_after(response)

        if attempt < MAX_ATTEMPTS:
            time.sleep(min(wait, MAX_WAIT))

    raise ImageGenerationError(
        f"Image service unavailable after {MAX_ATTEMPTS} tries ({last_error}). "
        "Please try again in a minute."
    )
