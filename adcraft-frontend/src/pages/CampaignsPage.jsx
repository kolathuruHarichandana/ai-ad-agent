import React, { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import ConfirmDialog from "../components/ConfirmDialog";
import { TrashIcon } from "../components/imageStatus";

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z" fill="currentColor" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" />
    </svg>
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

const PLATFORMS = ["All", "Instagram", "TikTok", "YouTube"];
const STATUSES = ["All", "Completed", "Draft"];

export default function CampaignsPage() {
  const navigate = useNavigate();
  const { campaigns = [], campaignsLoading, campaignsError, onDeleteCampaign } = useOutletContext();
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteCampaign(confirmDelete.id);
      setConfirmDelete(null);
    } catch (err) {
      setDeleteError(err.message || "Couldn't delete this campaign. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = campaigns.filter((c) => {
    const matchesSearch =
      !search.trim() ||
      c.brief?.toLowerCase().includes(search.toLowerCase()) ||
      c.niche?.toLowerCase().includes(search.toLowerCase());
    const matchesPlatform = platformFilter === "All" || c.platform === platformFilter;
    const matchesStatus = statusFilter === "All" || (statusFilter === "Completed" ? c.approved : !c.approved);
    return matchesSearch && matchesPlatform && matchesStatus;
  });

  return (
    <div>
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-[#2A2A25] sm:text-2xl">
          Campaigns
          <SparkleIcon className="h-4 w-4 text-[#D9793F]" />
        </h1>
        <p className="mt-1 text-sm text-[#8A897E]">Every ad you've generated, all in one place.</p>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5">
          <span className="text-[#9B9A8E]"><SearchIcon /></span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product or niche..."
            className="w-full bg-transparent text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:outline-none"
          />
        </div>
        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
          className="rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] focus:border-[#3E5C43] focus:outline-none"
        >
          {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] focus:border-[#3E5C43] focus:outline-none"
        >
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="rounded-[24px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)] sm:p-6">
        {campaignsLoading ? (
          <p className="py-10 text-center text-sm text-[#8A897E]">Loading campaigns...</p>
        ) : campaignsError ? (
          <p className="py-10 text-center text-sm text-[#9C5A2E]">
            Couldn't load campaigns. Please refresh and try again.
          </p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#8A897E]">
            {campaigns.length === 0
              ? "No campaigns yet — generate your first ad from the dashboard."
              : "No campaigns match your filters."}
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-[#EDE8D9]">
            {filtered.map((c) => (
              <div key={c.id} className="flex items-center gap-1">
              <button
                onClick={() => navigate(`/campaigns/${c.id}`)}
                className="flex min-w-0 flex-1 flex-col gap-2 py-3.5 text-left transition-colors hover:bg-[#FAF8F1] sm:flex-row sm:items-center sm:justify-between sm:rounded-lg sm:px-2"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E4E9DD] text-sm font-semibold text-[#3E5C43]">
                    {(c.niche || c.platform || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#2A2A25]">
                      {c.brief?.slice(0, 60)}{c.brief?.length > 60 ? "…" : ""}
                    </p>
                    <p className="truncate text-xs text-[#8A897E]">
                      {c.platform} · {c.niche || "General"} · {c.copy_variants?.length || 0} variants
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4 pl-[52px] sm:pl-0">
                  {c.review?.score !== undefined && (
                    <span className="text-xs font-medium text-[#3B3B34]">{c.review.score}/100</span>
                  )}
                  <StatusBadge status={c.approved ? "Completed" : "Draft"} />
                  <span className="whitespace-nowrap text-xs text-[#B3B0A2]">{timeAgo(c.created_at)}</span>
                </div>
              </button>
              <button
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(c);
                }}
                aria-label={`Delete campaign: ${c.brief?.slice(0, 60)}`}
                title="Delete campaign"
                className="shrink-0 rounded-lg p-2 text-[#B4532A] transition hover:bg-[#FBEEE0]"
              >
                <TrashIcon />
              </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete this campaign?"
        message={`This permanently deletes "${(confirmDelete?.brief || "").slice(0, 60)}" with all of its ad copy, image ads and video ads. This can't be undone.`}
        confirmLabel="Delete campaign"
        busy={deleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}