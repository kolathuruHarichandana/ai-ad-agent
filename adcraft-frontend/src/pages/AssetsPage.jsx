import React, { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import ConfirmDialog from "../components/ConfirmDialog";
import AdDesigner from "../components/AdDesigner";
import VideoAssetsGrid from "../components/video/VideoAssetsGrid";
import { StatusBadge, TrashIcon, aiStatusOf, userStatusOf } from "../components/imageStatus";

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

function EmptyState({ title, text }) {
  return (
    <div className="mt-6 flex flex-col items-center justify-center rounded-[24px] border border-dashed border-[#E7E2D3] bg-white/50 py-16 text-center">
      <ImageIcon />
      <p className="mt-4 text-sm font-medium text-[#3B3B34]">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-[#8A897E]">{text}</p>
    </div>
  );
}

export default function AssetsPage() {
  const navigate = useNavigate();
  const { fetchImageAssets, deleteImageAsset, updateImageStatus, campaigns = [] } = useOutletContext();
  const [designing, setDesigning] = useState(null);

  // The ad copy (hook + CTA) for an image comes from its campaign's variant.
  function copyFor(asset) {
    const campaign = campaigns.find((c) => String(c.id) === String(asset.campaign_id));
    return campaign?.copy_variants?.[asset.variant_index] || {};
  }
  const [tab, setTab] = useState("All");
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [statusBusy, setStatusBusy] = useState(null);
  const [statusError, setStatusError] = useState(null);

  async function setStatus(asset, status) {
    setStatusBusy(asset.id);
    setStatusError(null);
    try {
      const updated = await updateImageStatus(asset.id, status);
      setAssets((prev) =>
        prev.map((a) => (a.id === asset.id ? { ...a, ...(updated || { user_status: status }) } : a)),
      );
    } catch (err) {
      setStatusError({ id: asset.id, message: err.message || "Couldn't save your decision. Please try again." });
    } finally {
      setStatusBusy(null);
    }
  }

  async function doDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteImageAsset(confirmDelete.id);
      setAssets((prev) => prev.filter((a) => a.id !== confirmDelete.id));
      setConfirmDelete(null);
    } catch (err) {
      setDeleteError(err.message || "Couldn't delete this image. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchImageAssets()
      .then((data) => !cancelled && setAssets(data))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = tab === "Videos" ? [] : assets;

  return (
    <div>
      <h1 className="text-xl font-semibold text-[#2A2A25] sm:text-2xl">Assets</h1>
      <p className="mt-1 text-sm text-[#8A897E]">Your generated creative assets.</p>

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

      {loading ? (
        <p className="mt-6 text-sm text-[#8A897E]">Loading assets...</p>
      ) : error ? (
        <p className="mt-6 text-sm text-[#9C5A2E]">Couldn't load assets: {error}</p>
      ) : tab === "Videos" ? (
        <VideoAssetsGrid />
      ) : shown.length === 0 ? (
        <EmptyState
          title="No images yet"
          text="Open a campaign and click Generate Image on a copy variant. Your images will show up here."
        />
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((a) => (
            <div key={a.id} className="overflow-hidden rounded-[16px] border border-[#E7E2D3] bg-white/80">
              <a href={a.image_url} target="_blank" rel="noreferrer">
                <img src={a.image_url} alt={a.prompt || "Generated ad"} className="aspect-[9/16] w-full object-cover" loading="lazy" />
              </a>
              <div className="p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#3B3B34]">
                    {a.platform} <span className="font-normal text-[#8A897E]">· v{a.version || 1}</span>
                  </span>
                  <span className="rounded-full bg-[#F6F3E9] px-2 py-0.5 text-[#8A897E]">{a.review?.score ?? "-"}/100</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  <StatusBadge kind="ai" status={aiStatusOf(a)} />
                  <StatusBadge kind="user" status={userStatusOf(a)} />
                </div>
                {userStatusOf(a) === "awaiting_user" ? (
                  <button
                    onClick={() => setStatus(a, "user_approved")}
                    disabled={statusBusy === a.id}
                    className="mt-3 w-full rounded-lg bg-[#3E5C43] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#344E39] disabled:opacity-60"
                  >
                    {statusBusy === a.id ? "Saving..." : "Yes, Approve Image"}
                  </button>
                ) : (
                  <button
                    onClick={() => setStatus(a, "awaiting_user")}
                    disabled={statusBusy === a.id}
                    className="mt-2 text-[11px] font-medium text-[#6B6B62] hover:underline disabled:opacity-60"
                  >
                    {statusBusy === a.id ? "Saving..." : "Change decision"}
                  </button>
                )}
                <button
                  onClick={() => setDesigning(a)}
                  className="mt-2 w-full rounded-lg border border-[#3E5C43] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E5C43] transition hover:bg-[#E4E9DD]"
                >
                  Design Ad
                </button>
                {statusError?.id === a.id && (
                  <p className="mt-1 text-[11px] text-[#B4532A]">{statusError.message}</p>
                )}
                <p className="mt-2 text-[11px] text-[#8A897E]">
                  {a.niche || "General"} · {new Date(a.created_at).toLocaleDateString()}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  {a.campaign_id ? (
                    <button
                      onClick={() => navigate(`/campaigns/${a.campaign_id}`)}
                      className="text-[11px] font-medium text-[#3E5C43] hover:underline"
                    >
                      Review in campaign
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDelete(a);
                    }}
                    className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[#B4532A] transition hover:bg-[#FBEEE0]"
                    aria-label={`Delete image version ${a.version || 1}`}
                  >
                    <TrashIcon className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === "All" && !loading && <VideoAssetsGrid heading />}
      <ConfirmDialog
        open={!!confirmDelete}
        title={`Delete image version ${confirmDelete?.version || 1}?`}
        message="This permanently deletes this image file and its AI review. The campaign, ad copy and other image versions are not affected. This can't be undone."
        busy={deleting}
        error={deleteError}
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(null)}
      />
      {designing && <AdDesigner asset={designing} copy={copyFor(designing)} onClose={() => setDesigning(null)} />}
    </div>
  );
}
