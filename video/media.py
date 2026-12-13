"""Media helpers: download, probe, overlays (Pillow) and rendering (ffmpeg)."""
import base64
import io
import logging
import os
import hashlib
import re
import subprocess
import time
from pathlib import Path
from urllib.parse import urljoin

import segno
import requests
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

from .config import (
    END_CARD_SECONDS,
    FFMPEG,
    FONT_FILES,
    FONTS_DIR,
    FPS,
    IMAGE_TYPES,
    MAX_SOURCE_SECONDS,
    OUT_H,
    OUT_W,
    SOURCES_BUCKET,
    VIDEO_TYPES,
    WORK_DIR,
    supabase_admin,
)

# Photos, clips and the end card arrive in different colour formats. Every segment must match, or
# players can flicker or shift brightness where a photo is joined to a video.
SAME_FORMAT = ("scale=out_range=tv:out_color_matrix=bt709,format=yuv420p,"
               "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709")
ENCODE = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", str(FPS), "-g", str(FPS * 2),
          "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2"]


# ffmpeg decides by content, not by name: a playlist renamed to .mp4 could make it open other files on this
# server or web addresses. Uploads may only be real MP4/MOV/WebM files, read from disk.
UPLOAD_ONLY = ["-protocol_whitelist", "file", "-format_whitelist", "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm"]

log = logging.getLogger("adcraft.video")


class MediaError(Exception):
    """A problem with an uploaded file or rendering, safe to show to the user."""


def _run(cmd, what):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        log.error("%s failed: %s", what, "\n".join(r.stderr.strip().splitlines()[-4:]))
        raise MediaError(f"{what} failed. Please try again.")
    return r


# ---------- sources ----------

def kind_for_path(path: str) -> str:
    ext = path.rsplit(".", 1)[-1].lower()
    if ext in VIDEO_TYPES.values():
        return "video"
    if ext in IMAGE_TYPES.values() or ext == "jpeg":
        return "image"
    raise MediaError(f"Unsupported file type: .{ext}")


CACHE_MAX_AGE = 24 * 60 * 60  # local copies of uploads are kept for a day at most


def _cache_path(path: str) -> Path:
    ext = path.rsplit(".", 1)[-1].lower()
    return WORK_DIR / "sources" / f"{hashlib.sha256(path.encode()).hexdigest()[:24]}.{ext}"


def forget_sources(paths):
    """Removes the server's local copies of deleted uploads."""
    for p in paths:
        try:
            _cache_path(p).unlink(missing_ok=True)
        except OSError:
            pass  # in use right now; the age limit removes it later


def _prune_cache(cache: Path):
    cutoff = time.time() - CACHE_MAX_AGE
    for f in cache.iterdir():
        try:
            if f.stat().st_mtime < cutoff:
                f.unlink()
        except OSError:
            pass


def download_source(path: str) -> Path:
    """Downloads a file from the private sources bucket into a short-lived local cache."""
    local = _cache_path(path)
    local.parent.mkdir(parents=True, exist_ok=True)
    _prune_cache(local.parent)
    if not local.exists() or local.stat().st_size == 0:
        try:
            data = supabase_admin().storage.from_(SOURCES_BUCKET).download(path)
        except Exception as e:  # noqa: BLE001
            if "not_found" in str(e) or "not found" in str(e).lower():
                raise MediaError("One of your uploaded files is no longer in storage. Please upload it again.") from e
            raise MediaError("Couldn't fetch your uploaded file from storage. Check the connection and try again.") from e
        local.write_bytes(data)
    return local


def probe(local: Path, kind: str) -> dict:
    """Real measurements of a file. Raises MediaError if it isn't readable media."""
    if kind == "image":
        try:
            with Image.open(local) as im:
                im.verify()
            with Image.open(local) as im:
                im = ImageOps.exif_transpose(im)
                return {"kind": "image", "width": im.width, "height": im.height, "duration": None, "has_audio": False}
        except Exception as e:  # noqa: BLE001
            raise MediaError("This photo couldn't be opened. It may be damaged or not a real image.") from e

    r = subprocess.run([FFMPEG, "-hide_banner", *UPLOAD_ONLY, "-i", str(local)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    info = r.stderr
    dur = re.search(r"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)", info)
    vid = re.search(r"Stream #\S+.*Video: .*?(\d{2,5})x(\d{2,5})", info)
    if not dur or not vid:
        raise MediaError("This video couldn't be read. Try exporting it again as MP4 (H.264).")
    h, m, s = dur.groups()
    duration = int(h) * 3600 + int(m) * 60 + float(s)
    if duration > MAX_SOURCE_SECONDS:
        raise MediaError("This video is longer than 3 minutes. Trim it and try again.")
    w, ht = int(vid.group(1)), int(vid.group(2))
    rot = re.search(r"rotation of (-?\d+(?:\.\d+)?)|rotate\s*:\s*(-?\d+)", info)
    if rot:
        angle = abs(float(rot.group(1) or rot.group(2))) % 180
        if angle == 90:
            w, ht = ht, w
    return {"kind": "video", "width": w, "height": ht, "duration": round(duration, 2), "has_audio": " Audio: " in info,
            "untagged_hd": min(w, ht) >= 720 and not re.search(r" Video: .*?(bt709|bt470|bt2020|smpte)", info)}


def shrink_video(src: Path, duration: float, out_mp4: Path, max_bytes: int, on_progress=None):
    """Re-encodes a large clip at up to 1080p (the ad's own size) so it fits in storage."""
    kbps = int(min(6000, max_bytes * 0.88 * 8 / 1000 / duration - 160))  # leaves room for sound and bursts
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-progress", "pipe:1", "-nostats", *UPLOAD_ONLY, "-i", str(src),
           "-map", "0:v:0", "-map", "0:a:0?", "-vf",
           "scale='if(gt(min(iw,ih),1080),trunc(iw*1080/min(iw,ih)/2)*2,trunc(iw/2)*2)':'if(gt(min(iw,ih),1080),trunc(ih*1080/min(iw,ih)/2)*2,trunc(ih/2)*2)',format=yuv420p",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-maxrate", f"{kbps}k", "-bufsize", f"{kbps * 2}k",
           "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out_mp4)]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    last = ""
    for line in p.stdout:
        t = re.match(r"out_time_us=(\d+)", line)
        if t and on_progress:
            on_progress(min(1.0, int(t.group(1)) / 1e6 / duration))
        elif "=" not in line and line.strip():
            last = line.strip()
    if p.wait() != 0:
        log.error("Shrinking failed: %s", last)
        raise MediaError("This video couldn't be made smaller. Try exporting it again as MP4 (H.264).")
    if out_mp4.stat().st_size > max_bytes:
        raise MediaError("This video is still too large after shrinking. Trim it to a shorter clip and try again.")


CHUNK = 6 * 1024 * 1024  # the piece size Supabase's resumable uploads require


def store_source(local: Path, path: str, on_progress=None):
    """Uploads a video to the private bucket in pieces, so a dropped connection only repeats one piece."""
    base, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SERVICE_KEY"]
    headers = {"Authorization": f"Bearer {key}", "apikey": key, "Tus-Resumable": "1.0.0"}
    size = local.stat().st_size
    meta = ",".join(f"{k} {base64.b64encode(v.encode()).decode()}" for k, v in
                    (("bucketName", SOURCES_BUCKET), ("objectName", path), ("contentType", "video/mp4")))
    url, offset, failures = None, 0, 0
    with open(local, "rb") as f:
        while url is None or offset < size:
            try:
                if url is None:
                    r = requests.post(f"{base}/storage/v1/upload/resumable", timeout=30,
                                      headers={**headers, "Upload-Length": str(size), "Upload-Metadata": meta})
                    r.raise_for_status()
                    url = urljoin(base, r.headers["Location"])
                elif failures:  # ask how much really arrived before continuing
                    r = requests.head(url, headers=headers, timeout=30)
                    r.raise_for_status()
                    offset = int(r.headers["Upload-Offset"])
                if offset < size:
                    f.seek(offset)
                    # A stream is sent in small blocks, so the time limit means "stalled", not "a slow connection".
                    r = requests.patch(url, data=io.BytesIO(f.read(CHUNK)), timeout=(20, 90), headers={
                        **headers, "Upload-Offset": str(offset), "Content-Type": "application/offset+octet-stream"})
                    r.raise_for_status()
                    offset = int(r.headers["Upload-Offset"])
                failures = 0
                if on_progress:
                    on_progress(offset / size)
            except (requests.RequestException, KeyError) as e:
                failures += 1
                log.warning("Upload piece failed (%s), attempt %s", type(e).__name__, failures)
                if failures >= 6:
                    raise MediaError("Couldn't save the video because the connection kept dropping. Check your internet and try again.") from e
                time.sleep(min(15, 2 * failures))


def keep_local_copy(local: Path, path: str):
    """Saves downloading a file the server has just uploaded."""
    cached = _cache_path(path)
    cached.parent.mkdir(parents=True, exist_ok=True)
    local.replace(cached)


# ---------- drawing ----------

MAX_TRIM = 0.12  # the most of a picture that may be cut off to fill the screen


def fills_screen(width: int, height: int) -> bool:
    """True for nearly 9:16 footage: trimming a little looks better than thin blurred strips at the sides."""
    ratio, screen = width / height, OUT_W / OUT_H
    return 1 - min(ratio, screen) / max(ratio, screen) <= MAX_TRIM


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont:
    file, weight = FONT_FILES.get(name, FONT_FILES["Montserrat"])
    font = ImageFont.truetype(str(FONTS_DIR / file), size)
    if weight:
        try:
            font.set_variation_by_axes([weight])
        except Exception:  # noqa: BLE001
            pass
    return font


def unsupported_chars(text: str, font_name: str) -> str:
    """Characters this font can't draw (they would appear as empty boxes in the video)."""
    font = load_font(font_name, 40)

    def glyph(ch):
        mask = font.getmask(ch)
        return mask.size, bytes(mask)

    missing = glyph("\U0010FFFF")  # never assigned, so this is the font's "missing" box
    return "".join(dict.fromkeys(ch for ch in (text or "") if not ch.isspace()
                                 # Indic/Arabic/Hebrew/Thai letters need shaping that this Pillow build lacks
                                 and (0x0590 <= ord(ch) <= 0x109F or glyph(ch) == missing)))


def check_text(items, font_name: str):
    """items: [(label, text)]. Raises MediaError naming the first text that can't be drawn."""
    for label, text in items:
        bad = unsupported_chars(text, font_name)
        if bad:
            raise MediaError(f"{label} contains characters the {font_name} font can't show ({bad[:8]}). "
                             "Remove emojis and use English (Latin) letters, then render again.")


def _hex(color: str, fallback: str) -> tuple:
    c = (color or fallback).lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", c):
        c = fallback.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def _contrast(rgb: tuple) -> tuple:
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    lum = 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])
    return (31, 31, 27) if lum > 0.4 else (255, 255, 255)


def _wrap(draw, text, font, max_w):
    lines = []
    for para in (text or "").split("\n"):
        words = para.split()
        if not words:
            continue
        line = words[0]
        for w in words[1:]:
            if draw.textlength(f"{line} {w}", font=font) <= max_w:
                line = f"{line} {w}"
            else:
                lines.append(line)
                line = w
        lines.append(line)
    return lines


def _text_block(img, text, font, center_y, fill, panel=None, max_w=900, pad=(40, 28), radius=30, line_gap=1.18):
    draw = ImageDraw.Draw(img)
    lines = _wrap(draw, text, font, max_w)
    if not lines:
        return None
    asc, desc = font.getmetrics()
    lh = int((asc + desc) * line_gap)
    widths = [draw.textlength(l, font=font) for l in lines]
    bw, bh = max(widths) + pad[0] * 2, lh * len(lines) + pad[1] * 2 - int((asc + desc) * (line_gap - 1))
    x0, y0 = (img.width - bw) / 2, center_y - bh / 2
    if panel:
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=radius, fill=panel)
        img.alpha_composite(layer)
        draw = ImageDraw.Draw(img)
    for i, (line, w) in enumerate(zip(lines, widths)):
        draw.text(((img.width - w) / 2, y0 + pad[1] + i * lh), line, font=font, fill=fill)
    return (x0, y0, bw, bh)


def fit_font(text: str, name: str, size: int, max_w: int, max_lines: int = 3, min_size: int = 26):
    """The largest font (up to size) where no word or link runs off the screen."""
    probe_img = ImageDraw.Draw(Image.new("L", (8, 8)))
    while True:
        font = load_font(name, size)
        lines = _wrap(probe_img, text, font, max_w)
        if size <= min_size or (len(lines) <= max_lines and all(probe_img.textlength(l, font=font) <= max_w for l in lines)):
            return font
        size -= 4


def _paste_logo(img, logo_path, x, y, max_w, max_h, center=False):
    """Draws the logo inside a max_w x max_h box. Returns its drawn height."""
    if not logo_path:
        return 0
    with Image.open(logo_path) as lg:
        lg = lg.convert("RGBA")
        k = min(max_w / lg.width, max_h / lg.height)
        w, h = max(1, int(lg.width * k)), max(1, int(lg.height * k))
        img.alpha_composite(lg.resize((w, h), Image.LANCZOS), (int(x + (max_w - w) / 2 if center else x), int(y)))
        return h


def logo_overlay(logo_path, out_png: Path):
    """The small logo that stays in the corner for the whole ad."""
    img = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
    _paste_logo(img, logo_path, 56, 64, 190, 150)
    img.save(out_png)


def _ease(p: float) -> float:
    p = max(0.0, min(1.0, p))
    return 1 - (1 - p) ** 3


def caption_frames(caption: str, is_hook: bool, brand: dict, style: str, dur: float, stem: Path):
    """Draws the animated part of a caption as numbered PNGs; the last one is then held.

    words:  words pop in one after another, the newest in the brand accent colour
    slide:  the whole caption slides up and fades in
    static: no movement
    Returns {"pattern", "y"} for ffmpeg, or None when there is no caption.
    """
    if not caption.strip():
        return None
    name = brand.get("font") or "Montserrat"
    accent = _hex(brand.get("secondary_color"), "#D9793F")
    max_w, pad, gap = 900, (40, 28), 1.18
    font = fit_font(caption, name, 84 if is_hook else 62, max_w)
    if is_hook:  # two lines cover less of the picture than three, if the text stays big
        smaller = fit_font(caption, name, 84, max_w, max_lines=2, min_size=68)
        if len(_wrap(ImageDraw.Draw(Image.new("L", (8, 8))), caption, smaller, max_w)) <= 2:
            font = smaller
    panel = accent + (238,) if is_hook else (0, 0, 0, 165)
    text_col = _contrast(accent) if is_hook else (255, 255, 255)
    # The newest word is highlighted only where the accent is readable on the dark panel.
    new_col = text_col if is_hook or _contrast(accent) == (255, 255, 255) and sum(accent) < 300 else accent

    draw = ImageDraw.Draw(Image.new("L", (8, 8)))
    lines = _wrap(draw, caption, font, max_w)
    asc, desc = font.getmetrics()
    lh = int((asc + desc) * gap)
    widths = [draw.textlength(l, font=font) for l in lines]
    bw = int(max(widths) + pad[0] * 2)
    bh = int(lh * len(lines) + pad[1] * 2 - (asc + desc) * (gap - 1))
    margin = 70  # room for movement
    strip_h = bh + margin * 2
    x0 = (OUT_W - bw) // 2
    words = []
    for i, (line, w) in enumerate(zip(lines, widths)):
        x, done = (OUT_W - w) / 2, ""
        for word in line.split(" "):
            words.append((word, x + draw.textlength(done, font=font), margin + pad[1] + i * lh))
            done += word + " "

    def panel_img():
        im = Image.new("RGBA", (OUT_W, strip_h), (0, 0, 0, 0))
        ImageDraw.Draw(im).rounded_rectangle([x0, margin, x0 + bw, margin + bh], radius=30, fill=panel)
        return im

    frames = []
    if style == "words":
        step = min(0.17, min(1.1, dur * 0.4) / len(words))
        base = panel_img()
        for f in range(int((step * (len(words) - 1) + 0.45) * FPS) + 1):
            t, im = f / FPS + 0.08, base.copy()  # the first word is already visible on frame 0
            for i, (word, x, y) in enumerate(words):
                p = _ease((t - i * step) / 0.2)
                if p <= 0:
                    continue
                fresh = _ease((t - (i + 1) * step) / 0.15)  # fades from highlight to the normal colour
                col = tuple(int(n + (c - n) * fresh) for n, c in zip(new_col, text_col))
                layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
                ImageDraw.Draw(layer).text((x, y + (1 - p) * 34), word, font=font, fill=col + (int(255 * p),))
                im.alpha_composite(layer)
            frames.append(im)
    else:
        full = panel_img()
        d = ImageDraw.Draw(full)
        for word, x, y in words:
            d.text((x, y), word, font=font, fill=text_col + (255,))
        if style == "slide":
            for f in range(int(0.4 * FPS) + 1):
                p = _ease((f + 1) / (0.4 * FPS))
                im = Image.new("RGBA", full.size, (0, 0, 0, 0))
                im.paste(full, (0, int((1 - p) * margin)))
                im.putalpha(im.getchannel("A").point(lambda a, p=p: int(a * p)))
                frames.append(im)
        frames.append(full)
    for i, im in enumerate(frames):
        im.save(f"{stem}_{i:03d}.png", compress_level=1)
    return {"pattern": f"{stem}_%03d.png", "y": int(OUT_H * (0.70 if is_hook else 0.66) - strip_h / 2)}  # low, so it stays off faces


def still_composite(src: Path, out_jpg: Path, scale: int = 2):
    """A photo fitted into 9:16 over a blurred copy of itself (no awkward crops). Nearly 9:16 photos fill the screen."""
    W, H = OUT_W * scale, OUT_H * scale
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        if fills_screen(*im.size):
            ImageOps.fit(im, (W, H), Image.LANCZOS).save(out_jpg, quality=92)
            return
        bg = ImageOps.fit(im, (W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(40 * scale))
        bg = Image.blend(bg, Image.new("RGB", bg.size, (0, 0, 0)), 0.15)
        fg = ImageOps.contain(im, (W, H), Image.LANCZOS)
        bg.paste(fg, ((W - fg.width) // 2, (H - fg.height) // 2))
        bg.save(out_jpg, quality=92)


def end_card_png(end_card: dict, brand: dict, logo_path, out_png: Path):
    primary = _hex(brand.get("primary_color"), "#3E5C43")
    accent = _hex(brand.get("secondary_color"), "#D9793F")
    text_col = _contrast(primary)
    font_name = brand.get("font") or "Montserrat"
    img = Image.new("RGBA", (OUT_W, OUT_H), primary + (255,))
    # soft vignette for depth
    glow = Image.new("L", (OUT_W, OUT_H), 0)
    ImageDraw.Draw(glow).ellipse([-200, 300, OUT_W + 200, OUT_H - 300], fill=60)
    glow = glow.filter(ImageFilter.GaussianBlur(160))
    img.alpha_composite(Image.merge("RGBA", (*[Image.new("L", img.size, 255)] * 3, glow)))
    y = 330
    if logo_path:
        y += _paste_logo(img, logo_path, (OUT_W - 420) / 2, y - 100, 420, 260, center=True)
    name = (brand.get("brand_name") or "").strip()
    if name:
        _text_block(img, name, fit_font(name, font_name, 70, 960, 2), y + 40, text_col + (255,), max_w=960, pad=(0, 0))
        y += 150
    cta = (end_card.get("cta") or "Learn more").strip()
    box = _text_block(img, cta, fit_font(cta, font_name, 66, 900, 2), max(y + 120, 900), _contrast(accent) + (255,), panel=accent + (255,), pad=(64, 34), radius=80)
    y = (box[1] + box[3]) if box else 1000
    link = (end_card.get("link_display") or "").strip()
    if link:
        _text_block(img, link, fit_font(link, font_name, 44, 980, 1), y + 70, text_col + (235,), max_w=980, pad=(0, 0))
        y += 120
    if end_card.get("show_qr") and end_card.get("link"):
        qr = segno.make(end_card["link"], error="m")
        qr_png = out_png.with_suffix(".qr.png")
        qr.save(str(qr_png), scale=12, border=2, dark="#111111", light="#FFFFFF")
        with Image.open(qr_png) as q:
            q = q.convert("RGBA").resize((380, 380), Image.NEAREST)
            qy = min(int(y + 70), OUT_H - 380 - 220)
            img.alpha_composite(q, ((OUT_W - 380) // 2, qy))
            _text_block(img, "Scan to open", load_font(font_name, 38), qy + 380 + 50, text_col + (230,), pad=(0, 0))
    img.convert("RGB").save(out_png)


# ---------- rendering ----------

def render_scene(scene: dict, src_local: Path, src_info: dict, caption, logo_png, audio: dict, out_mp4: Path):
    """caption: result of caption_frames() or None. logo_png: full-size overlay or None."""
    dur = round(float(scene["end"]) - float(scene["start"]), 3)
    muted = bool(audio.get("muted"))
    volume = max(0.0, min(2.0, float(audio.get("volume", 1.0))))
    use_audio = src_info["kind"] == "video" and src_info.get("has_audio") and not muted and volume > 0

    if src_info["kind"] == "video":
        inputs = [*UPLOAD_ONLY, "-ss", f"{float(scene['start']):.3f}", "-t", f"{dur:.3f}", "-i", str(src_local)]
        # HD clips without a colour label are bt709 in practice; ffmpeg would otherwise guess bt601.
        label = "setparams=colorspace=bt709," if src_info.get("untagged_hd") else ""
        fill = f"scale={OUT_W}:{OUT_H}:force_original_aspect_ratio=increase,crop={OUT_W}:{OUT_H}"
        vf = (f"[0:v]{label}fps={FPS},{fill},setsar=1[base];" if fills_screen(src_info["width"], src_info["height"]) else
              f"[0:v]{label}fps={FPS},split[s1][s2];"
              f"[s1]{fill},boxblur=28:2,eq=brightness=-0.06[bg];"
              f"[s2]scale={OUT_W}:{OUT_H}:force_original_aspect_ratio=decrease[fg];"
              f"[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[base];")
    else:
        still = out_mp4.with_suffix(".still.jpg")
        still_composite(src_local, still)
        frames = max(1, int(dur * FPS))
        inputs = ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", str(still)]
        vf = (f"[0:v]zoompan=z='1+0.08*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={OUT_W}x{OUT_H}:fps={FPS},setsar=1[base];")

    n, last = 1, "base"  # next ffmpeg input number, last video layer
    if logo_png:
        inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", str(logo_png)]
        vf += f"[{last}][{n}:v]overlay=0:0[withlogo];"
        n, last = n + 1, "withlogo"
    if caption:
        inputs += ["-framerate", str(FPS), "-i", caption["pattern"]]
        vf += (f"[{n}:v]format=rgba,tpad=stop_mode=clone:stop_duration={dur:.3f},"
               f"fade=t=out:st={max(0.0, dur - 0.18):.3f}:d=0.18:alpha=1[cap];[{last}][cap]overlay=0:{caption['y']}:shortest=0[withcap];")
        n, last = n + 1, "withcap"
    vf += f"[{last}]{SAME_FORMAT}[v]"

    if use_audio:
        af = (f";[0:a]aresample=44100,aformat=channel_layouts=stereo,volume={volume:.2f},"
              f"afade=t=in:d=0.02,afade=t=out:st={max(0.0, dur - 0.02):.3f}:d=0.02[a]")  # avoids clicks at cuts
        maps = ["-map", "[v]", "-map", "[a]"]
    else:
        inputs += ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=r=44100:cl=stereo"]
        af = ""
        maps = ["-map", "[v]", "-map", f"{n}:a"]

    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", *inputs, "-filter_complex", vf + af, *maps, "-t", f"{dur:.3f}", *ENCODE, str(out_mp4)]
    _run(cmd, f"Rendering scene {scene.get('index', '?')}")


def render_end_card(png: Path, out_mp4: Path):
    d = END_CARD_SECONDS
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
           "-loop", "1", "-framerate", str(FPS), "-t", f"{d}", "-i", str(png),
           "-f", "lavfi", "-t", f"{d}", "-i", "anullsrc=r=44100:cl=stereo",
           "-filter_complex", f"[0:v]scale={OUT_W}:{OUT_H},setsar=1,fade=in:st=0:d=0.4,{SAME_FORMAT}[v]",
           "-map", "[v]", "-map", "1:a", "-t", f"{d}", *ENCODE, str(out_mp4)]
    _run(cmd, "Rendering the end card")


def concat(segments, total: float, out_mp4: Path):
    lst = out_mp4.with_suffix(".txt")
    lst.write_text("".join(f"file '{Path(s).as_posix()}'\n" for s in segments), encoding="utf-8")
    fade_at = max(0.0, total - 0.8)
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst),
           "-c:v", "copy", "-af", f"afade=t=out:st={fade_at:.2f}:d=0.8", "-c:a", "aac", "-b:a", "128k",
           "-movflags", "+faststart", str(out_mp4)]
    _run(cmd, "Joining the scenes")


def thumbnail(mp4: Path, out_jpg: Path, at: float = 1.0):
    _run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{at:.2f}", "-i", str(mp4), "-frames:v", "1", "-q:v", "3", str(out_jpg)],
         "Making the thumbnail")
