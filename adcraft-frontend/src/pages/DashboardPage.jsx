import React from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import CreateAdForm from "../components/CreateAdForm";

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z" fill="currentColor" />
    </svg>
  );
}
function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 8a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z" />
      <path d="M10 21a2 2 0 004 0" />
    </svg>
  );
}
function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 1.5-2.5 3.5" />
      <path d="M12 17h.01" />
    </svg>
  );
}
function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function LayersIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#3E5C43" strokeWidth="1.8">
      <path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" />
    </svg>
  );
}
function DocIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#3E5C43" strokeWidth="1.8">
      <path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M9 12h6M9 16h6" />
    </svg>
  );
}
function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#3E5C43" strokeWidth="1.8">
      <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
    </svg>
  );
}
function BoltIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="#D9793F" stroke="none">
      <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
    </svg>
  );
}

function StatCard({ icon, label, value, sub }) {
  return (
    <div className="rounded-[22px] border border-[#E7E2D3] bg-white/80 p-4 shadow-[0_1px_3px_rgba(60,50,30,0.04)] transition-shadow hover:shadow-[0_4px_14px_rgba(60,50,30,0.07)]">
      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#E4E9DD]">
        {icon}
      </div>
      <p className="text-2xl font-semibold text-[#2A2A25]">{value}</p>
      <p className="text-sm font-medium text-[#3B3B34]">{label}</p>
      <p className="text-xs text-[#8A897E]">{sub}</p>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    Completed: "bg-[#E4E9DD] text-[#3E5C43]",
    Draft: "bg-[#E9E5F2] text-[#6B5C9E]",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${styles[status] || "bg-gray-100 text-gray-600"}`}>
      {status}
    </span>
  );
}

function timeAgo(dateString) {
  const seconds = Math.floor((new Date() - new Date(dateString)) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min${minutes > 1 ? "s" : ""} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, campaigns = [], campaignsLoading, onGenerate, onGenerated } = useOutletContext();
  const lastCampaign = campaigns[0];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#2A2A25] sm:text-2xl">
            Good afternoon, {user?.name || "there"} <span>👋</span>
          </h1>
          <p className="mt-1 text-sm text-[#8A897E]">
            Turn your content into professional advertisements with AI.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E0D2] bg-white/70 text-[#6B6B62] transition hover:bg-white">
            <BellIcon />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#D9793F]" />
          </button>
          <button className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E0D2] bg-white/70 text-[#6B6B62] transition hover:bg-white">
            <HelpIcon />
          </button>
          <button
            onClick={() => navigate("/create-ad")}
            className="flex items-center gap-2 rounded-xl bg-[#2E4A34] px-4 py-2.5 text-sm font-medium text-white transition-all duration-150 hover:bg-[#253C2A] hover:shadow-md active:scale-[0.98]"
          >
            <PlusIcon />
            Create Advertisement
          </button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={<LayersIcon />} label="Campaigns" value={campaigns.length} sub="Total campaigns created" />
        <StatCard
          icon={<DocIcon />}
          label="Advertisements"
          value={campaigns.reduce((sum, c) => sum + (c.copy_variants?.length || 0), 0)}
          sub="Total creatives generated"
        />
        <StatCard icon={<UploadIcon />} label="Approved" value={campaigns.filter((c) => c.approved).length} sub="Passed AI review" />
        <StatCard
          icon={<BoltIcon />}
          label="Avg. Score"
          value={
            campaigns.length
              ? Math.round(campaigns.reduce((sum, c) => sum + (c.review?.score || 0), 0) / campaigns.length)
              : "—"
          }
          sub="Average AI review score"
        />
      </div>

      <CreateAdForm onGenerate={onGenerate} onGenerated={onGenerated} />

      {lastCampaign && (
        <div className="mt-5 rounded-[24px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)] sm:mt-6 sm:p-6">
          <h2 className="flex items-center gap-1.5 text-lg font-semibold text-[#2A2A25]">
            Last Generation
            <SparkleIcon className="h-3.5 w-3.5 text-[#D9793F]" />
          </h2>
          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-[7px] border-[#E4E9DD]">
              <div className="text-center">
                <span className="block text-xl font-semibold text-[#2A2A25]">{lastCampaign.review?.score ?? "—"}</span>
                <span className="text-[10px] text-[#8A897E]">/100</span>
              </div>
              <SparkleIcon className="absolute -bottom-1 -right-1 h-4 w-4 text-[#D9793F]" />
            </div>
            <div className="w-full flex-1 space-y-2.5">
              {[
                { label: "Hook Strength", value: lastCampaign.review?.hook_strength ?? 0 },
                { label: "Tone Fit", value: lastCampaign.review?.tone_fit ?? 0 },
                { label: "Compliance", value: lastCampaign.review?.compliance ?? 0 },
                { label: "CTA Clarity", value: lastCampaign.review?.cta_clarity ?? 0 },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex items-center justify-between text-xs text-[#6B6B62]">
                    <span>{row.label}</span>
                    <span>{row.value}/100</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
                    <div className="h-full rounded-full bg-[#3E5C43]" style={{ width: `${row.value}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="mt-5 rounded-[24px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)] sm:mt-6 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#2A2A25]">Recent Campaigns</h2>
          {campaigns.length > 0 && (
            <button onClick={() => navigate("/campaigns")} className="flex items-center gap-1 text-sm font-medium text-[#3E5C43] hover:underline">
              View all →
            </button>
          )}
        </div>

        {campaignsLoading ? (
          <p className="py-6 text-center text-sm text-[#8A897E]">Loading campaigns...</p>
        ) : campaigns.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#8A897E]">No campaigns yet — your generated ads will show up here.</p>
        ) : (
          <div className="flex flex-col divide-y divide-[#EDE8D9]">
            {campaigns.slice(0, 6).map((c) => (
              <div
                key={c.id}
                onClick={() => navigate(`/campaigns/${c.id}`)}
                className="flex cursor-pointer flex-col gap-2 py-3 transition-colors hover:bg-[#FAF8F1] sm:flex-row sm:items-center sm:justify-between sm:rounded-lg sm:px-2"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E4E9DD] text-sm font-semibold text-[#3E5C43]">
                    {(c.niche || c.platform || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#2A2A25]">
                      {c.brief?.slice(0, 50)}{c.brief?.length > 50 ? "…" : ""}
                    </p>
                    <p className="truncate text-xs text-[#8A897E]">{c.platform} · {c.niche || "General"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 pl-[52px] sm:pl-0">
                  <StatusBadge status={c.approved ? "Completed" : "Draft"} />
                  <span className="text-xs text-[#B3B0A2]">{timeAgo(c.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}