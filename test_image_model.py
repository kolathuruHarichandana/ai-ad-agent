"""
STEP 0 — Minimal image generation test.
Model: gemini-3.1-flash-image
SDK:   google-genai (from google import genai)
Goal:  Confirm the model works with the current GOOGLE_API_KEY.
       Saves the returned image as test_output.png if successful.
"""
import os
import sys
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    print("ERROR: GOOGLE_API_KEY not found in .env")
    sys.exit(1)

print(f"API key loaded: {api_key[:8]}...")

from google import genai
from google.genai import types

client = genai.Client(api_key=api_key)

MODEL = "gemini-3.1-flash-image"
PROMPT = (
    "Create a clean, minimal advertisement image for a fitness brand. "
    "Show a person doing yoga on a mat, natural lighting, modern style. "
    "Suitable for Instagram Stories (9:16 portrait format)."
)

print(f"\nModel: {MODEL}")
print(f"Prompt: {PROMPT[:80]}...")
print("\nCalling API...")

try:
    response = client.models.generate_content(
        model=MODEL,
        contents=PROMPT,
        config=types.GenerateContentConfig(
            response_modalities=["IMAGE", "TEXT"],
        ),
    )

    image_saved = False
    for part in response.candidates[0].content.parts:
        if part.inline_data is not None:
            image_bytes = part.inline_data.data
            mime_type  = part.inline_data.mime_type
            ext = mime_type.split("/")[-1] if "/" in mime_type else "png"
            out_path = Path(__file__).parent / f"test_output.{ext}"
            out_path.write_bytes(image_bytes)
            print(f"\n✅ SUCCESS")
            print(f"   MIME type : {mime_type}")
            print(f"   Image size: {len(image_bytes):,} bytes")
            print(f"   Saved to  : {out_path}")
            image_saved = True

        elif part.text:
            print(f"\n   Text from model: {part.text[:200]}")

    if not image_saved:
        print("\n⚠️  Model responded but returned no image data.")
        print("   Full response:", response)

except Exception as e:
    print(f"\n❌ FAILED")
    print(f"   Error type : {type(e).__name__}")
    print(f"   Error detail: {e}")
    sys.exit(1)
