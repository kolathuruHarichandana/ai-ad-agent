"""Shared settings for the video ad pipeline."""
import os
from pathlib import Path

import imageio_ffmpeg
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

ROOT = Path(__file__).resolve().parent.parent
FONTS_DIR = ROOT / "assets" / "fonts"
WORK_DIR = Path(os.getenv("VIDEO_WORK_DIR", ROOT / ".video_work"))  # temp files, git-ignored

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

GEMINI_MODEL = "gemini-2.5-flash"

SOURCES_BUCKET = "video-sources"   # private, uploaded by the user
OUTPUT_BUCKET = "ad-videos"        # public, written by the backend
LOGO_BUCKET = "brand-assets"       # public, uploaded by the user

MAX_SOURCES = 5
MAX_STORED_BYTES = 50 * 1024 * 1024   # Supabase's per-file cap for this project
MAX_UPLOAD_BYTES = 100 * 1024 * 1024  # bigger videos are shrunk here before they are stored
MAX_UPLOADS_PER_DAY = 60            # per user; the database applies the same number (security_hardening.sql)
MAX_SOURCE_SECONDS = 180           # longest clip we accept
VIDEO_TYPES = {"video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm"}
IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}

OUT_W, OUT_H, FPS = 1080, 1920, 30
END_CARD_SECONDS = 3.0
MIN_SCENE_SECONDS = 1.0
MAX_SCENE_SECONDS = 10.0
ALLOWED_DURATIONS = (20, 30)       # target ad length, including the end card

# Approval rules for the AI video review (decided in code, like images).
APPROVE_MIN_SCORE = 80
APPROVE_MIN_HOOK = 75
APPROVE_MIN_READABILITY = 75
APPROVE_MIN_COMPLIANCE = 80

FONT_FILES = {
    "Montserrat": ("Montserrat.ttf", 800),
    "Poppins": ("Poppins-Bold.ttf", None),
    "Playfair Display": ("PlayfairDisplay.ttf", 800),
    "Bebas Neue": ("BebasNeue-Regular.ttf", None),
    "Lora": ("Lora.ttf", 700),
}

_supabase = None


def supabase_admin():
    global _supabase
    if _supabase is None:
        url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_KEY")
        if not url or not key:
            raise RuntimeError("Supabase is not configured on the server.")
        _supabase = create_client(url, key)
    return _supabase


_genai = None


def genai_client():
    global _genai
    if _genai is None:
        from google import genai

        key = os.getenv("GOOGLE_API_KEY")
        if not key:
            raise RuntimeError("GOOGLE_API_KEY is not set on the server.")
        _genai = genai.Client(api_key=key, http_options={"timeout": 120_000})  # ms; never wait forever
    return _genai
