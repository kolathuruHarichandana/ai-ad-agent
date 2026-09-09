import React, { useState } from "react";

function ImageIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-10 w-10 text-[#B3B0A2]" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  );
}

const TABS = ["All", "Images", "Videos"];

export default function AssetsPage() {
  const [tab, setTab] = useState("All");

  return (
    <div>
      <h1 className="text-xl font-semibold text-[#2A2A25] sm:text-2xl">Assets</h1>
      <p className="mt-1 text-sm text-[#8A897E]">
        Your generated creative assets will appear here.
      </p>

      <div className="mt-5 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              tab === t ? "bg-[#E4E9DD] text-[#3E5C43]" : "text-[#6B6B62] hover:bg-[#F6F3E9]"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-col items-center justify-center rounded-[24px] border border-dashed border-[#E7E2D3] bg-white/50 py-16 text-center">
        <ImageIcon />
        <p className="mt-4 text-sm font-medium text-[#3B3B34]">No assets yet</p>
        <p className="mt-1 max-w-xs text-sm text-[#8A897E]">
          Image and video ad generation is coming soon. Generated creatives will show up here.
        </p>
      </div>
    </div>
  );
}