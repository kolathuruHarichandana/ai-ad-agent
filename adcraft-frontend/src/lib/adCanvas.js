import qrcode from "qrcode-generator";

// Draws a designed ad (original image + headline + CTA + logo + QR) onto a canvas.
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
    ctaX: null, // null = placed by the layout; otherwise 0..1 like the logo
    ctaY: null,
    link: kit.website || "", // where the button should send people
    showQr: false,
    qrSize: 16, // % of image width
    qrX: 1,
    qrY: 1,
    showLinkText: false, // print the short link under the button
  };
}

// ---------- links ----------
// Returns a full https URL, or null if the text isn't a usable web address.
export function normalizeLink(raw) {
  const text = (raw || "").trim();
  if (!text) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || /\s/.test(text)) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Short, readable form for printing on the ad: "fitfam.in/book".
export function displayLink(href) {
  return (href || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

const qrCache = new Map();
function qrMatrix(href) {
  if (!qrCache.has(href)) {
    const q = qrcode(0, "M");
    q.addData(href);
    q.make();
    const n = q.getModuleCount();
    const rows = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) row.push(q.isDark(r, c));
      rows.push(row);
    }
    qrCache.set(href, rows);
  }
  return qrCache.get(href);
}

// Where the QR code sits (canvas px). Exposed so the editor can drag it.
export function qrRect(d, W, H) {
  const href = normalizeLink(d.link);
  if (!d.showQr || !href) return null;
  const pad = W * 0.06;
  const size = (W * d.qrSize) / 100;
  return { x: pad + d.qrX * Math.max(0, W - pad * 2 - size), y: pad + d.qrY * Math.max(0, H - pad * 2 - size), w: size, h: size, pad, href };
}

function drawQr(ctx, r) {
  const m = qrMatrix(r.href);
  const n = m.length;
  const quiet = 2; // white border (in modules) that scanners need
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = r.w * 0.06;
  roundRect(ctx, r.x, r.y, r.w, r.h, r.w * 0.06);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();
  const cell = r.w / (n + quiet * 2);
  const x0 = r.x + cell * quiet;
  const y0 = r.y + cell * quiet;
  ctx.fillStyle = "#111111";
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (!m[row][col]) continue;
      // Snap to whole pixels so the code stays crisp and scannable.
      const x = Math.round(x0 + col * cell);
      const y = Math.round(y0 + row * cell);
      ctx.fillRect(x, y, Math.round(x0 + (col + 1) * cell) - x, Math.round(y0 + (row + 1) * cell) - y);
    }
  }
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
  const h = size * 2.5;
  const href = normalizeLink(d.link);
  const linkText = d.showLinkText && href ? displayLink(href) : "";
  const linkSize = size * 0.78;
  const linkH = linkText ? linkSize * 1.7 : 0;
  return { size, w: textW + size * 2.4, h, linkText, linkSize, blockH: h + linkH };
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

// Bottom button position, lifted above the logo / QR code if they would overlap.
function bottomCtaTop(d, c, W, H, pad, obstacles) {
  let top = H - pad * 1.2 - c.blockH;
  const x = ctaX(d, c, W, pad);
  for (const b of obstacles) {
    if (!b) continue;
    const overlaps = x < b.x + b.w && x + c.w > b.x && top < b.y + b.h && top + c.blockH > b.y;
    if (overlaps) top = Math.max(pad, b.y - W * 0.03 - c.blockH);
  }
  return top;
}

// Margin used to keep a moved button inside the image.
const CTA_SAFE = 0.04;

export function hasCustomCta(d) {
  return d.ctaX != null && d.ctaY != null;
}

// Converts a button's top-left corner (canvas px) to the 0..1 position stored in the design.
export function ctaPositionFromRect(x, y, w, h, W, H) {
  const m = W * CTA_SAFE;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  return {
    ctaX: W - m * 2 - w > 0 ? clamp((x - m) / (W - m * 2 - w)) : 0,
    ctaY: H - m * 2 - h > 0 ? clamp((y - m) / (H - m * 2 - h)) : 0,
  };
}

function customCtaRect(d, c, W, H) {
  const m = W * CTA_SAFE;
  return { x: m + d.ctaX * Math.max(0, W - m * 2 - c.w), y: m + d.ctaY * Math.max(0, H - m * 2 - c.blockH) };
}

function drawCta(ctx, d, c, W, pad, top, xOverride, onBand = false) {
  if (!c) return null;
  const x = xOverride ?? ctaX(d, c, W, pad);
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
  if (c.linkText) {
    ctx.save();
    ctx.font = fontSpec(d.font, fontWeights(d.font).cta, c.linkSize);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    if (onBand) ctx.fillStyle = contrastText(d.bandColor);
    else {
      ctx.fillStyle = d.textColor;
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = c.linkSize * 0.4;
    }
    ctx.fillText(c.linkText, x + c.w / 2, top + c.h + c.linkSize * 0.45);
    ctx.restore();
  }
  // The whole block (button + link line) can be grabbed and moved.
  return { x, y: top, w: c.w, h: c.blockH };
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

  const qrBox = qrRect(d, W, H);
  const movedCta = cta && hasCustomCta(d);
  const inLayoutCta = movedCta ? null : cta;
  let ctaBox = null;

  if (d.layout === "band") {
    const inner = (d.headline.trim() ? head.height : 0) + (inLayoutCta ? (head.lines.length ? gap : 0) + inLayoutCta.blockH : 0);
    const bandH = inner + pad * 1.6;
    ctx.fillStyle = d.bandColor;
    ctx.fillRect(0, H - bandH, W, bandH);
    let y = H - bandH + pad * 0.8;
    drawHeadline(ctx, d, head, W, pad, y, contrastText(d.bandColor), false);
    if (head.lines.length) y += head.height + gap;
    ctaBox = drawCta(ctx, d, inLayoutCta, W, pad, y, undefined, true);
  } else if (d.layout === "minimal") {
    if (d.shade) gradient(ctx, W, H * 0.72, H, false, 0.5);
    if (inLayoutCta) ctaBox = drawCta(ctx, d, inLayoutCta, W, pad, bottomCtaTop(d, inLayoutCta, W, H, pad, [logoBox, qrBox]));
  } else {
    if (d.shade) {
      if (head.lines.length) gradient(ctx, W, 0, Math.min(H * 0.6, headTop + head.height + H * 0.1), true, 0.55);
      if (inLayoutCta) gradient(ctx, W, H * 0.7, H, false, 0.5);
    }
    drawHeadline(ctx, d, head, W, pad, headTop, d.textColor, true);
    if (inLayoutCta) ctaBox = drawCta(ctx, d, inLayoutCta, W, pad, bottomCtaTop(d, inLayoutCta, W, H, pad, [logoBox, qrBox]));
  }

  // A button the user moved is drawn exactly where they put it.
  if (movedCta) {
    const r = customCtaRect(d, cta, W, H);
    ctaBox = drawCta(ctx, d, cta, W, pad, r.y, r.x);
  }

  if (qrBox) drawQr(ctx, qrBox);
  if (logoBox) ctx.drawImage(logo, logoBox.x, logoBox.y, logoBox.w, logoBox.h);
  // Positions of the draggable pieces, for the editor's hit-testing.
  return { cta: ctaBox, logo: logoBox, qr: qrBox };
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
