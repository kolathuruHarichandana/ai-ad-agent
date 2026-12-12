import React, { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  BRAND_FONTS,
  DEFAULT_BRAND_KIT,
  LOGO_TYPES,
  fetchBrandKit,
  isHexColor,
  removeLogoFile,
  saveBrandKit,
  uploadLogo,
  validateLogo,
} from "../lib/brandKit";

function Field({ label, hint, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-[#3B3B34]">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-[#8A897E]">{hint}</p>}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] transition-colors focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10";

function ColorField({ label, value, onChange }) {
  const valid = isHexColor(value);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={valid ? value : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[#DFDACB]"
          aria-label={`${label} picker`}
        />
        <input className={`${inputClass} ${valid ? "" : "border-[#D98A5F]"}`} value={value} onChange={(e) => onChange(e.target.value)} maxLength={7} />
      </div>
      {!valid && <p className="mt-1 text-xs text-[#B4532A]">Use a hex colour like #3E5C43.</p>}
    </Field>
  );
}

function BrandPreview({ kit, logoSrc }) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-[#E7E2D3] bg-white/80">
      <div className="flex h-24 items-center justify-center" style={{ background: isHexColor(kit.primary_color) ? kit.primary_color : "#3E5C43" }}>
        {logoSrc ? (
          <img src={logoSrc} alt="Brand logo" className="max-h-16 max-w-[70%] object-contain" />
        ) : (
          <span className="text-xs text-white/70">Your logo appears here</span>
        )}
      </div>
      <div className="p-4">
        <p className="text-lg font-bold text-[#2A2A25]" style={{ fontFamily: `"${kit.font}", sans-serif` }}>
          {kit.brand_name || "Your Brand"}
        </p>
        <p className="mt-1 line-clamp-2 text-xs text-[#8A897E]">{kit.description || "Your brand description."}</p>
        <span
          className="mt-3 inline-block rounded-full px-3 py-1 text-xs font-semibold text-white"
          style={{ background: isHexColor(kit.secondary_color) ? kit.secondary_color : "#D9793F", fontFamily: `"${kit.font}", sans-serif` }}
        >
          Shop Now
        </span>
      </div>
    </div>
  );
}

export default function BrandKitPage() {
  const { user } = useOutletContext();
  const [kit, setKit] = useState(DEFAULT_BRAND_KIT);
  const [saved, setSaved] = useState(DEFAULT_BRAND_KIT);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: "ok" | "error", text }
  const [pendingLogo, setPendingLogo] = useState(null); // { file, preview }
  const [removeLogo, setRemoveLogo] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    fetchBrandKit(user.id)
      .then((data) => {
        if (cancelled) return;
        setKit(data);
        setSaved(data);
      })
      .catch((err) => !cancelled && setLoadError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => () => pendingLogo && URL.revokeObjectURL(pendingLogo.preview), [pendingLogo]);

  const set = (key) => (value) => {
    setMessage(null);
    setKit((prev) => ({ ...prev, [key]: value }));
  };

  function chooseLogo(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = validateLogo(file);
    if (problem) {
      setMessage({ type: "error", text: problem });
      return;
    }
    setMessage(null);
    setRemoveLogo(false);
    setPendingLogo({ file, preview: URL.createObjectURL(file) });
  }

  const logoSrc = pendingLogo ? pendingLogo.preview : removeLogo ? null : kit.logo_url;
  const colorsValid = isHexColor(kit.primary_color) && isHexColor(kit.secondary_color);
  const dirty = pendingLogo || removeLogo || JSON.stringify(kit) !== JSON.stringify(saved);

  async function handleSave() {
    if (!colorsValid) {
      setMessage({ type: "error", text: "Fix the colour values before saving." });
      return;
    }
    setSaving(true);
    setMessage(null);
    const oldPath = saved.logo_path;
    let uploaded = null;
    try {
      const next = { ...kit };
      if (pendingLogo) {
        uploaded = await uploadLogo(user.id, pendingLogo.file);
        next.logo_path = uploaded.path;
        next.logo_url = uploaded.url;
      } else if (removeLogo) {
        next.logo_path = null;
        next.logo_url = null;
      }
      const result = await saveBrandKit(user.id, next);
      // The old logo file is only removed once the new Brand Kit is safely saved.
      if (oldPath && oldPath !== result.logo_path) await removeLogoFile(oldPath).catch(() => {});
      setKit(result);
      setSaved(result);
      setPendingLogo(null);
      setRemoveLogo(false);
      setMessage({ type: "ok", text: "Brand Kit saved." });
    } catch (err) {
      // Don't leave an orphaned upload behind if saving the record failed.
      if (uploaded) await removeLogoFile(uploaded.path).catch(() => {});
      setMessage({ type: "error", text: err.message || "Couldn't save your Brand Kit. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-[#8A897E]">Loading your Brand Kit...</p>;

  return (
    <div>
      <h1 className="text-xl font-semibold text-[#2A2A25] sm:text-2xl">Brand Kit</h1>
      <p className="mt-1 text-sm text-[#8A897E]">Your logo, colours and font are used when you design image ads.</p>

      {loadError && (
        <p className="mt-4 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-sm text-[#9C5A2E]">
          Couldn't load your saved Brand Kit: {loadError}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="w-full max-w-xl rounded-[24px] border border-[#E7E2D3] bg-white/80 p-6 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
          <div className="flex flex-col gap-4">
            <Field label="Brand Name">
              <input className={inputClass} value={kit.brand_name || ""} onChange={(e) => set("brand_name")(e.target.value)} placeholder="e.g. AdCraft AI" />
            </Field>

            <Field label="Brand Description">
              <textarea className={inputClass} rows={3} value={kit.description || ""} onChange={(e) => set("description")(e.target.value)} placeholder="What does your brand do, and who is it for?" />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ColorField label="Primary Color" value={kit.primary_color} onChange={set("primary_color")} />
              <ColorField label="Secondary Color" value={kit.secondary_color} onChange={set("secondary_color")} />
            </div>

            <Field label="Brand Font" hint="Used for headlines and buttons on your designed ads.">
              <select className={inputClass} value={kit.font} onChange={(e) => set("font")(e.target.value)} style={{ fontFamily: `"${kit.font}", sans-serif` }}>
                {BRAND_FONTS.map((f) => (
                  <option key={f} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                    {f}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Brand Tone">
              <input className={inputClass} value={kit.tone || ""} onChange={(e) => set("tone")(e.target.value)} placeholder="e.g. Playful, premium, minimal" />
            </Field>

            <Field label="Target Audience">
              <input className={inputClass} value={kit.audience || ""} onChange={(e) => set("audience")(e.target.value)} placeholder="e.g. Gen Z skincare enthusiasts" />
            </Field>

            <Field label="Website">
              <input className={inputClass} value={kit.website || ""} onChange={(e) => set("website")(e.target.value)} placeholder="https://..." />
            </Field>

            <Field label="Logo" hint="PNG, JPG or WebP, up to 2 MB. A transparent PNG looks best on ads.">
              <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#DFDACB] bg-[#FAF8F1] p-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
                  {logoSrc ? <img src={logoSrc} alt="Logo preview" className="max-h-14 max-w-14 object-contain" /> : <span className="text-[10px] text-[#B3B0A2]">No logo</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    className="rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3E5C43] hover:bg-[#F6F3E9]"
                  >
                    {logoSrc ? "Replace logo" : "Upload logo"}
                  </button>
                  {logoSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingLogo(null);
                        setRemoveLogo(!!saved.logo_path);
                        setMessage(null);
                      }}
                      className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#B4532A] hover:bg-[#FBEEE0]"
                    >
                      Remove
                    </button>
                  )}
                  {(pendingLogo || removeLogo) && <span className="self-center text-[11px] text-[#8A897E]">Not saved yet</span>}
                </div>
                <input ref={fileInput} type="file" accept={LOGO_TYPES.join(",")} className="hidden" onChange={chooseLogo} />
              </div>
            </Field>

            {message && (
              <p
                className={`rounded-lg px-3 py-2 text-sm ${
                  message.type === "ok" ? "bg-[#E4E9DD] text-[#3E5C43]" : "border border-[#F0C9A8] bg-[#FBEEE0] text-[#9C5A2E]"
                }`}
                role="status"
              >
                {message.text}
              </p>
            )}

            <button
              onClick={handleSave}
              disabled={saving || !dirty || !colorsValid}
              className="mt-1 rounded-xl bg-[#2E4A34] py-3 text-[15px] font-medium text-white transition hover:bg-[#263E2B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : dirty ? "Save Brand Kit" : "Saved"}
            </button>
          </div>
        </div>

        <div className="w-full max-w-xs lg:sticky lg:top-6">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#8A897E]">Preview</p>
          <BrandPreview kit={kit} logoSrc={logoSrc} />
        </div>
      </div>
    </div>
  );
}
