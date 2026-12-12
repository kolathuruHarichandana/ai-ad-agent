import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BRAND_FONTS, DEFAULT_BRAND_KIT, fetchBrandKit } from "../lib/brandKit";
import { LAYOUTS, LOGO_PRESETS, defaultDesign, drawAd, ensureFont, exportPng, loadCorsImage, logoRect } from "../lib/adCanvas";

// ---------- undo / redo ----------
function useHistory() {
  const [h, setH] = useState({ past: [], present: null, future: [] });
  const last = useRef({ key: null, t: 0 });

  // `key` groups rapid changes to the same control (typing, dragging a slider)
  // into a single undo step.
  const set = useCallback((patch, key) => {
    const now = Date.now();
    const coalesce = !!key && last.current.key === key && now - last.current.t < 800;
    last.current = { key, t: now };
    setH((prev) => {
      if (!prev.present) return prev;
      const next = { ...prev.present, ...patch };
      if (JSON.stringify(next) === JSON.stringify(prev.present)) return prev;
      if (coalesce) return { ...prev, present: next, future: [] };
      return { past: [...prev.past.slice(-99), prev.present], present: next, future: [] };
    });
  }, []);

  const init = useCallback((design) => setH({ past: [], present: design, future: [] }), []);
  const replace = useCallback((design) => {
    last.current = { key: null, t: 0 };
    setH((prev) => (prev.present ? { past: [...prev.past.slice(-99), prev.present], present: design, future: [] } : prev));
  }, []);
  const undo = useCallback(() => {
    last.current = { key: null, t: 0 };
    setH((prev) => (prev.past.length ? { past: prev.past.slice(0, -1), present: prev.past[prev.past.length - 1], future: [prev.present, ...prev.future] } : prev));
  }, []);
  const redo = useCallback(() => {
    last.current = { key: null, t: 0 };
    setH((prev) => (prev.future.length ? { past: [...prev.past, prev.present], present: prev.future[0], future: prev.future.slice(1) } : prev));
  }, []);

  return { design: h.present, set, init, replace, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

// ---------- small UI pieces ----------
function Section({ title, children }) {
  return (
    <section className="border-b border-[#ECE7DA] py-4 first:pt-0 last:border-0">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#8A897E]">{title}</h3>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Slider({ label, value, min, max, step, onChange, suffix = "" }) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between text-xs text-[#3B3B34]">
        <span>{label}</span>
        <span className="tabular-nums text-[#8A897E]">
          {Number(value).toFixed(step < 1 ? 1 : 0)}
          {suffix}
        </span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#3E5C43]" />
    </label>
  );
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-[#DFDACB] bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          title={o.hint || o.label}
          onClick={() => onChange(o.id)}
          className={`flex-1 rounded-[10px] px-2 py-1.5 text-xs font-medium transition ${
            value === o.id ? "bg-[#E4E9DD] text-[#3E5C43]" : "text-[#6B6B62] hover:bg-[#F6F3E9]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ColorInput({ label, value, onChange }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-[#3B3B34]">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-[11px] text-[#8A897E]">{value}</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-8 cursor-pointer rounded-md border border-[#DFDACB]" />
      </span>
    </label>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-xs text-[#3B3B34]">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#3E5C43]" />
    </label>
  );
}

const ALIGN_OPTIONS = [
  { id: "left", label: "Left" },
  { id: "center", label: "Centre" },
  { id: "right", label: "Right" },
];

const inputClass =
  "w-full rounded-xl border border-[#DFDACB] bg-white px-3 py-2 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10";

function isTyping(el) {
  return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

// ---------- editor ----------
export default function AdDesigner({ asset, copy, onClose }) {
  const { user } = useOutletContext();
  const { design, set, init, replace, undo, redo, canUndo, canRedo } = useHistory();
  const [kit, setKit] = useState(null);
  const [kitNotice, setKitNotice] = useState(null);
  const [image, setImage] = useState(null);
  const [logo, setLogo] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [fontTick, setFontTick] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [hoverLogo, setHoverLogo] = useState(false);
  const canvasRef = useRef(null);
  const drag = useRef(null);

  // Load the Brand Kit, the original image and the logo.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let brand = { ...DEFAULT_BRAND_KIT };
      try {
        if (user?.id) brand = await fetchBrandKit(user.id);
      } catch {
        if (!cancelled) setKitNotice("Couldn't load your Brand Kit, so default colours are used.");
      }
      try {
        const img = await loadCorsImage(asset.image_url);
        let logoImg = null;
        if (brand.logo_url) {
          try {
            logoImg = await loadCorsImage(brand.logo_url);
          } catch {
            if (!cancelled) setKitNotice("Couldn't load your logo. You can still design without it.");
          }
        }
        await ensureFont(brand.font);
        if (cancelled) return;
        setKit(brand);
        setImage(img);
        setLogo(logoImg);
        init(defaultDesign(copy, logoImg ? brand : { ...brand, logo_url: null }));
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.id]);

  // Make sure a newly picked font is loaded before drawing with it.
  const font = design?.font;
  useEffect(() => {
    if (!font) return;
    let cancelled = false;
    ensureFont(font).then(() => !cancelled && setFontTick((t) => t + 1));
    return () => {
      cancelled = true;
    };
  }, [font]);

  // Live preview: redraw at the original resolution whenever anything changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image || !design) return;
    if (canvas.width !== image.naturalWidth) canvas.width = image.naturalWidth;
    if (canvas.height !== image.naturalHeight) canvas.height = image.naturalHeight;
    drawAd(canvas.getContext("2d"), { image, logo, design });
  }, [image, logo, design, fontTick]);

  // Keyboard: Escape closes, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo.
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") return onClose();
      if (!(e.ctrlKey || e.metaKey) || isTyping(document.activeElement)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, undo, redo]);

  // ---- drag the logo on the preview ----
  function toCanvas(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) * canvas.width) / rect.width, y: ((e.clientY - rect.top) * canvas.height) / rect.height };
  }
  function hitLogo(p) {
    const r = image && design ? logoRect(design, logo, image.naturalWidth, image.naturalHeight) : null;
    return r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h ? r : null;
  }
  function onPointerDown(e) {
    const p = toCanvas(e);
    const r = hitLogo(p);
    if (!r) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { start: p, logoX: design.logoX, logoY: design.logoY, spanX: image.naturalWidth - r.pad * 2 - r.w, spanY: image.naturalHeight - r.pad * 2 - r.h };
    setDragging(true);
  }
  function onPointerMove(e) {
    const p = toCanvas(e);
    if (!drag.current) {
      setHoverLogo(!!hitLogo(p));
      return;
    }
    const d = drag.current;
    const clamp = (v) => Math.min(1, Math.max(0, v));
    set(
      {
        logoX: d.spanX > 0 ? clamp(d.logoX + (p.x - d.start.x) / d.spanX) : 0,
        logoY: d.spanY > 0 ? clamp(d.logoY + (p.y - d.start.y) / d.spanY) : 0,
      },
      "logo-drag",
    );
  }
  function onPointerUp() {
    drag.current = null;
    setDragging(false);
  }

  async function handleDownload() {
    setExporting(true);
    setExportMsg(null);
    try {
      await ensureFont(design.font);
      const blob = await exportPng({ image, logo, design });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const platform = (asset.platform || "ad").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      a.href = url;
      a.download = `${platform}-v${asset.version || 1}-ad.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setExportMsg({ type: "ok", text: `Downloaded ${a.download} (${image.naturalWidth} × ${image.naturalHeight} px).` });
    } catch (err) {
      setExportMsg({ type: "error", text: err.message || "Couldn't create the PNG. Please try again." });
    } finally {
      setExporting(false);
    }
  }

  const presetActive = (p) => design && Math.abs(design.logoX - p.x) < 0.01 && Math.abs(design.logoY - p.y) < 0.01;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#2A2A25]/50 sm:p-4" role="dialog" aria-modal="true" aria-label="Design ad">
      <div className="flex h-full w-full max-w-6xl flex-col overflow-hidden bg-[#FBF9F3] shadow-2xl sm:rounded-[24px]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE7DA] px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-[#2A2A25]">Design Ad</h2>
            <p className="text-xs text-[#8A897E]">
              {asset.platform} · Version {asset.version || 1} · the original image is not changed
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" className="rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3B34] hover:bg-[#F6F3E9] disabled:opacity-40">
              ↶ Undo
            </button>
            <button onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" className="rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3B34] hover:bg-[#F6F3E9] disabled:opacity-40">
              ↷ Redo
            </button>
            <button onClick={onClose} aria-label="Close editor" className="ml-1 rounded-lg px-2.5 py-1.5 text-lg leading-none text-[#6B6B62] hover:bg-[#F6F3E9]">
              ×
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {/* Preview */}
          <div className="flex shrink-0 items-center justify-center bg-[#EFEAD9] p-4 lg:min-w-0 lg:flex-1">
            {loadError ? (
              <p className="max-w-xs text-center text-sm text-[#9C5A2E]">{loadError} Check your connection and try again.</p>
            ) : !design ? (
              <p className="text-sm text-[#8A897E]">Loading editor...</p>
            ) : (
              <canvas
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onPointerLeave={() => !drag.current && setHoverLogo(false)}
                className="max-h-[58vh] max-w-full rounded-xl shadow-lg lg:max-h-[calc(100vh-190px)]"
                style={{ cursor: dragging ? "grabbing" : hoverLogo ? "grab" : "default", touchAction: hoverLogo || dragging ? "none" : "auto" }}
                aria-label="Live preview of the designed ad"
              />
            )}
          </div>

          {/* Controls */}
          {design && (
            <div className="w-full p-4 sm:p-5 lg:w-[360px] lg:shrink-0 lg:overflow-y-auto">
              {kitNotice && <p className="mb-3 rounded-lg bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]">{kitNotice}</p>}

              <Section title="Layout">
                <Segmented label="Layout" options={LAYOUTS} value={design.layout} onChange={(v) => set({ layout: v })} />
              </Section>

              <Section title="Text">
                {design.layout !== "minimal" && (
                  <>
                    <label className="block text-xs text-[#3B3B34]">
                      Headline
                      <textarea rows={2} className={`${inputClass} mt-1`} value={design.headline} onChange={(e) => set({ headline: e.target.value }, "headline")} placeholder="Your headline" />
                    </label>
                    <Slider label="Headline size" value={design.headlineSize} min={4} max={12} step={0.2} onChange={(v) => set({ headlineSize: v }, "headlineSize")} />
                  </>
                )}
                <label className="block text-xs text-[#3B3B34]">
                  Button text (CTA)
                  <input className={`${inputClass} mt-1`} value={design.cta} onChange={(e) => set({ cta: e.target.value }, "cta")} placeholder="e.g. Shop Now" maxLength={40} />
                </label>
                <Slider label="Button text size" value={design.ctaSize} min={2.4} max={6} step={0.1} onChange={(v) => set({ ctaSize: v }, "ctaSize")} />
                <div>
                  <p className="mb-1 text-xs text-[#3B3B34]">Alignment</p>
                  <Segmented label="Text alignment" options={ALIGN_OPTIONS} value={design.align} onChange={(v) => set({ align: v })} />
                </div>
                <label className="block text-xs text-[#3B3B34]">
                  Font
                  <select className={`${inputClass} mt-1`} value={design.font} onChange={(e) => set({ font: e.target.value })} style={{ fontFamily: `"${design.font}", sans-serif` }}>
                    {BRAND_FONTS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
              </Section>

              <Section title="Colours">
                {design.layout === "classic" && <ColorInput label="Headline colour" value={design.textColor} onChange={(v) => set({ textColor: v }, "textColor")} />}
                <ColorInput label="Button colour" value={design.accentColor} onChange={(v) => set({ accentColor: v }, "accentColor")} />
                {design.layout === "band" && <ColorInput label="Band colour" value={design.bandColor} onChange={(v) => set({ bandColor: v }, "bandColor")} />}
                {design.layout !== "band" && <Toggle label="Soft shade behind text (readability)" checked={design.shade} onChange={(v) => set({ shade: v })} />}
              </Section>

              <Section title="Logo">
                {logo ? (
                  <>
                    <Toggle label="Show logo" checked={design.showLogo} onChange={(v) => set({ showLogo: v })} />
                    {design.showLogo && (
                      <>
                        <Slider label="Logo size" value={design.logoSize} min={6} max={45} step={1} suffix="%" onChange={(v) => set({ logoSize: v }, "logoSize")} />
                        <div>
                          <p className="mb-1 text-xs text-[#3B3B34]">Position</p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {LOGO_PRESETS.map((p) => (
                              <button
                                key={p.id}
                                onClick={() => set({ logoX: p.x, logoY: p.y })}
                                className={`rounded-lg border px-1 py-1.5 text-[11px] font-medium transition ${
                                  presetActive(p) ? "border-[#3E5C43] bg-[#E4E9DD] text-[#3E5C43]" : "border-[#DFDACB] bg-white text-[#6B6B62] hover:bg-[#F6F3E9]"
                                }`}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#8A897E]">Or drag the logo on the preview.</p>
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#8A897E]">
                    No logo yet.{" "}
                    <Link to="/brand-kit" className="font-medium text-[#3E5C43] hover:underline">
                      Add one in Brand Kit
                    </Link>
                    .
                  </p>
                )}
              </Section>

              <button
                onClick={() => replace(defaultDesign(copy, logo ? kit : { ...kit, logo_url: null }))}
                className="mt-1 text-xs font-medium text-[#6B6B62] hover:underline"
              >
                Reset to Brand Kit defaults
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-2 border-t border-[#ECE7DA] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className={`text-xs ${exportMsg?.type === "error" ? "text-[#B4532A]" : "text-[#8A897E]"}`} role="status">
            {exportMsg ? exportMsg.text : image ? `PNG at original size: ${image.naturalWidth} × ${image.naturalHeight} px` : " "}
          </p>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-xl border border-[#DFDACB] bg-white px-4 py-2 text-sm font-medium text-[#3B3B34] hover:bg-[#F6F3E9]">
              Close
            </button>
            <button
              onClick={handleDownload}
              disabled={!design || exporting}
              className="rounded-xl bg-[#2E4A34] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#263E2B] disabled:opacity-50"
            >
              {exporting ? "Preparing PNG..." : "Download PNG"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
