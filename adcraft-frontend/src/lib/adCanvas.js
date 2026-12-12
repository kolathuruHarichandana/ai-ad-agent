// Draws a designed ad (original image + headline + CTA + logo) onto a canvas.
// The same function renders the live preview and the exported PNG, so what
// you see is exactly what you download. The original image is never changed.

export const LAYOUTS = [
  { id: "classic", label: "Headline + CTA", hint: "Headline on top, button at the bottom" },
  { id: "band", label: "Bottom band", hint: "Text on a solid brand-colour band" },
  { id: "minimal", label: "Minimal", hint: "Just the button and logo" },
];

export const LOGO_PRESETS = [
  { id: "top-left", label: "Top left", x: 0, y: 0 },
  { id: "top-center", label: "Top centre", x: 0.5, y: 0 },
  { id: "top-right", label: "Top right", x: 1, y: 0 },
  { id: "bottom-left", label: "Bottom left", x: 0, y: 1 },
  { id: "bottom-center", label: "Bottom centre", x: 0.5, y: 1 },
  { id: "bottom-right", label: "Bottom right", x: 1, y: 1 },
];

// Weights that are actually loaded for each font (see index.html).
const FONT_WEIGHTS = {
  "Bebas Neue": { headline: 400, cta: 400 },
  Lora: { headline: 700, cta: 700 },
  "Playfair Display": { headline: 800, cta: 600 },
};
export function fontWeights(font) {
  return FONT_WEIGHTS[font] || { headline: 800, cta: 700 };
}
function fontSpec(font, weight, px) {
  return `${weight} ${Math.round(px)}px "${font}", "Helvetica Neue", Arial, sans-serif`;
}

export function defaultDesign(copy = {}, kit = {}) {
  return {
    layout: "classic",
    headline: (copy.hook || "").trim(),
    cta: (copy.cta || "").trim() || "Shop Now",
    font: kit.font || "Montserrat",
    headlineSize: 7, // % of image width
    ctaSize: 3.6, // % of image width
    align: "center",
    textColor: "#FFFFFF",
    accentColor: kit.secondary_color || "#D9793F",
    bandColor: kit.primary_color || "#3E5C43",
    shade: true,
    showLogo: !!kit.logo_url,
    logoSize: 18, // % of image width
    logoX: 0, // 0 = left, 1 = right (inside the safe margin)
    logoY: 0, // 0 = top, 1 = bottom
  };
}

// Picks dark or white text, whichever reads better on the given background.
export function contrastText(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#FFFFFF";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? "#1F1F1B" : "#FFFFFF";
}

function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  for (const para of (text || "").split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = words[0];
    for (const word of words.slice(1)) {
      const test = `${line} ${word}`;
      if (ctx.measureText(test).width <= maxWidth) line = test;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function gradient(ctx, W, y0, y1, darkAtTop, alpha) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(darkAtTop ? 0 : 1, `rgba(0,0,0,${alpha})`);
  g.addColorStop(darkAtTop ? 1 : 0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, W, y1 - y0);
}

function alignX(align, W, pad) {
  return align === "left" ? pad : align === "right" ? W - pad : W / 2;
}

function measureHeadline(ctx, d, W, pad) {
  const size = (W * d.headlineSize) / 100;
  ctx.font = fontSpec(d.font, fontWeights(d.font).headline, size);
  const lines = wrapLines(ctx, d.headline, W - pad * 2);
  const lineH = size * 1.14;
  return { size, lines, lineH, height: lines.length ? lines.length * lineH : 0 };
}

function measureCta(ctx, d, W) {
  if (!d.cta.trim()) return null;
  const size = (W * d.ctaSize) / 100;
  ctx.font = fontSpec(d.font, fontWeights(d.font).cta, size);
  const textW = ctx.measureText(d.cta).width;
  return { size, w: textW + size * 2.4, h: size * 2.5 };
}

function drawHeadline(ctx, d, m, W, pad, top, color, withShadow) {
  if (!m.lines.length) return;
  ctx.save();
  ctx.font = fontSpec(d.font, fontWeights(d.font).headline, m.size);
  ctx.textAlign = d.align;
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  if (withShadow) {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = m.size * 0.35;
    ctx.shadowOffsetY = m.size * 0.05;
  }
  const x = alignX(d.align, W, pad);
  m.lines.forEach((line, i) => ctx.fillText(line, x, top + i * m.lineH));
  ctx.restore();
}

function ctaX(d, c, W, pad) {
  return d.align === "left" ? pad : d.align === "right" ? W - pad - c.w : (W - c.w) / 2;
}

// Bottom button position, lifted above the logo if the two would overlap.
function bottomCtaTop(d, c, W, H, pad, logoBox) {
  const top = H - pad * 1.2 - c.h;
  if (!logoBox) return top;
  const x = ctaX(d, c, W, pad);
  const overlaps = x < logoBox.x + logoBox.w && x + c.w > logoBox.x && top < logoBox.y + logoBox.h && top + c.h > logoBox.y;
  return overlaps ? Math.max(pad, logoBox.y - W * 0.03 - c.h) : top;
}

function drawCta(ctx, d, c, W, pad, top) {
  if (!c) return;
  const x = ctaX(d, c, W, pad);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = c.size * 0.6;
  ctx.shadowOffsetY = c.size * 0.15;
  roundRect(ctx, x, top, c.w, c.h, c.h / 2);
  ctx.fillStyle = d.accentColor;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.font = fontSpec(d.font, fontWeights(d.font).cta, c.size);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = contrastText(d.accentColor);
  ctx.fillText(d.cta, x + c.w / 2, top + c.h / 2 + c.size * 0.04);
  ctx.restore();
}

// Where the logo sits, in canvas pixels. Exposed so the editor can drag it.
export function logoRect(d, logo, W, H) {
  if (!d.showLogo || !logo) return null;
  const pad = W * 0.06;
  const w = (W * d.logoSize) / 100;
  const h = (w * logo.naturalHeight) / logo.naturalWidth;
  const x = pad + d.logoX * Math.max(0, W - pad * 2 - w);
  const y = pad + d.logoY * Math.max(0, H - pad * 2 - h);
  return { x, y, w, h, pad };
}

export function drawAd(ctx, { image, logo, design: d }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const pad = W * 0.07;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(image, 0, 0, W, H);

  const head = measureHeadline(ctx, d, W, pad);
  const cta = measureCta(ctx, d, W);
  const gap = W * 0.04;
  const logoBox = logoRect(d, logo, W, H);
  // Keep a top headline clear of a logo sitting above it (e.g. the top presets).
  // A logo dragged further down is left where the user put it.
  const defaultTop = pad * 1.6;
  const headTop = logoBox && logoBox.y < defaultTop + head.height * 0.5 ? Math.max(defaultTop, logoBox.y + logoBox.h + gap * 0.7) : defaultTop;

  if (d.layout === "band") {
    const inner = (d.headline.trim() ? head.height : 0) + (cta ? (head.lines.length ? gap : 0) + cta.h : 0);
    const bandH = inner + pad * 1.6;
    ctx.fillStyle = d.bandColor;
    ctx.fillRect(0, H - bandH, W, bandH);
    let y = H - bandH + pad * 0.8;
    drawHeadline(ctx, d, head, W, pad, y, contrastText(d.bandColor), false);
    if (head.lines.length) y += head.height + gap;
    drawCta(ctx, d, cta, W, pad, y);
  } else if (d.layout === "minimal") {
    if (d.shade) gradient(ctx, W, H * 0.72, H, false, 0.5);
    if (cta) drawCta(ctx, d, cta, W, pad, bottomCtaTop(d, cta, W, H, pad, logoBox));
  } else {
    if (d.shade) {
      if (head.lines.length) gradient(ctx, W, 0, Math.min(H * 0.6, headTop + head.height + H * 0.1), true, 0.55);
      if (cta) gradient(ctx, W, H * 0.7, H, false, 0.5);
    }
    drawHeadline(ctx, d, head, W, pad, headTop, d.textColor, true);
    if (cta) drawCta(ctx, d, cta, W, pad, bottomCtaTop(d, cta, W, H, pad, logoBox));
  }

  if (logoBox) ctx.drawImage(logo, logoBox.x, logoBox.y, logoBox.w, logoBox.h);
}

// Loads an image so it can be drawn and exported (needs CORS from Storage).
// A query flag stops the browser reusing a cached copy fetched without CORS.
export function loadCorsImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't load the image for editing."));
    img.src = url.startsWith("blob:") ? url : `${url}${url.includes("?") ? "&" : "?"}cors=1`;
  });
}

export async function ensureFont(font) {
  if (!document.fonts?.load) return;
  const w = fontWeights(font);
  try {
    await Promise.all([document.fonts.load(fontSpec(font, w.headline, 40)), document.fonts.load(fontSpec(font, w.cta, 40))]);
  } catch {
    /* fall back to a system font */
  }
}

// Renders the design at the original image resolution and returns a PNG Blob.
export function exportPng({ image, logo, design }) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  drawAd(canvas.getContext("2d"), { image, logo, design });
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't create the PNG."))), "image/png");
    } catch {
      reject(new Error("The browser blocked exporting this image. Please reload and try again."));
    }
  });
}
