import React, { useState } from "react";

function Field({ label, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-[#3B3B34]">{label}</label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] transition-colors focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10";

export default function BrandKitPage() {
  const [brandName, setBrandName] = useState("");
  const [description, setDescription] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#3E5C43");
  const [secondaryColor, setSecondaryColor] = useState("#D9793F");
  const [tone, setTone] = useState("");
  const [audience, setAudience] = useState("");
  const [website, setWebsite] = useState("");

  // Note: this page is a shell — fields are held in local state only and
  // are not yet saved anywhere. Persisting them requires a `brand_kits`
  // Supabase table (one row per user) plus save/load calls here.

  return (
    <div>
      <h1 className="text-xl font-semibold text-[#2A2A25] sm:text-2xl">Brand Kit</h1>
      <p className="mt-1 text-sm text-[#8A897E]">
        Set up your brand details to personalize future ad generations. (Not yet saved — coming soon.)
      </p>

      <div className="mt-6 max-w-xl rounded-[24px] border border-[#E7E2D3] bg-white/80 p-6 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
        <div className="flex flex-col gap-4">
          <Field label="Brand Name">
            <input className={inputClass} value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="e.g. AdCraft AI" />
          </Field>

          <Field label="Brand Description">
            <textarea className={inputClass} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does your brand do, and who is it for?" />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Primary Color">
              <div className="flex items-center gap-2">
                <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-10 w-10 rounded-lg border border-[#DFDACB]" />
                <input className={inputClass} value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
              </div>
            </Field>
            <Field label="Secondary Color">
              <div className="flex items-center gap-2">
                <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-10 w-10 rounded-lg border border-[#DFDACB]" />
                <input className={inputClass} value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} />
              </div>
            </Field>
          </div>

          <Field label="Brand Tone">
            <input className={inputClass} value={tone} onChange={(e) => setTone(e.target.value)} placeholder="e.g. Playful, premium, minimal" />
          </Field>

          <Field label="Target Audience">
            <input className={inputClass} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. Gen Z skincare enthusiasts" />
          </Field>

          <Field label="Website">
            <input className={inputClass} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." />
          </Field>

          <Field label="Logo">
            <div className="flex items-center justify-center rounded-xl border border-dashed border-[#DFDACB] bg-[#FAF8F1] py-6 text-sm text-[#B3B0A2]">
              Logo upload coming soon
            </div>
          </Field>

          <button
            disabled
            title="Saving isn't wired up yet"
            className="mt-1 cursor-not-allowed rounded-xl bg-[#2E4A34]/40 py-3 text-[15px] font-medium text-white"
          >
            Save Brand Kit (coming soon)
          </button>
        </div>
      </div>
    </div>
  );
}