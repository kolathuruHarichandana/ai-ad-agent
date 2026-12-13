import React, { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import ConfirmDialog from "../ConfirmDialog";
import { StatusBadge, TrashIcon, userStatusOf } from "../imageStatus";
import { downloadVideo, videoAiStatus } from "../../lib/videoAds";

// Video assets for the Assets page. `heading` adds a section title (used on the "All" tab).
export default function VideoAssetsGrid({ heading = false }) {
  const { videoApi } = useOutletContext();
  const navigate = useNavigate();
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [rowError, setRowError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    videoApi
      .list()
      .then((rows) => !cancelled && setVideos(rows))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setStatus(v, status) {
    setBusy(v.id);
    setRowError(null);
    try {
      const updated = await videoApi.setStatus(v.id, status);
      setVideos((prev) => prev.map((x) => (x.id === v.id ? { ...x, ...updated } : x)));
    } catch (e) {
      setRowError({ id: v.id, message: e.message || "Couldn't save your decision." });
    } finally {
      setBusy(null);
    }
  }

  async function doDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await videoApi.remove(confirm.id);
      setVideos((prev) => prev.filter((x) => x.id !== confirm.id));
      setConfirm(null);
    } catch (e) {
      setDeleteError(e.message || "Couldn't delete this video.");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return heading ? null : <p className="mt-6 text-sm text-[#8A897E]">Loading videos...</p>;
  if (error) return <p className="mt-6 text-sm text-[#9C5A2E]">Couldn't load videos: {error}</p>;
  if (!videos.length) {
    if (heading) return null;
    return (
      <div className="mt-6 flex flex-col items-center justify-center rounded-[24px] border border-dashed border-[#E7E2D3] bg-white/50 py-16 text-center">
        <p className="text-sm font-medium text-[#3B3B34]">No videos yet</p>
        <p className="mt-1 max-w-xs text-sm text-[#8A897E]">Open a campaign and click Create Video Ad on a copy variant to turn your own clips and photos into a video.</p>
      </div>
    );
  }

  return (
    <div className={heading ? "mt-10" : ""}>
      {heading && <h2 className="text-base font-semibold text-[#2A2A25]">Videos</h2>}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {videos.map((v) => (
          <div key={v.id} className="overflow-hidden rounded-[16px] border border-[#E7E2D3] bg-white/80">
            <video src={v.video_url} poster={v.thumbnail_url || undefined} controls playsInline preload="none" className="aspect-[9/16] w-full bg-black object-contain" />
            <div className="p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#3B3B34]">
                  {v.platform} <span className="font-normal text-[#8A897E]">· v{v.version || 1} · {Math.round(v.duration || 0)}s</span>
                </span>
                <span className="rounded-full bg-[#F6F3E9] px-2 py-0.5 text-[#8A897E]">{v.review?.score ?? "-"}/100</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <StatusBadge kind="ai" status={videoAiStatus(v)} />
                <StatusBadge kind="user" status={userStatusOf(v)} />
              </div>
              {userStatusOf(v) === "awaiting_user" ? (
                <button onClick={() => setStatus(v, "user_approved")} disabled={busy === v.id} className="mt-3 w-full rounded-lg bg-[#3E5C43] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#344E39] disabled:opacity-60">
                  {busy === v.id ? "Saving..." : "Yes, Approve Video"}
                </button>
              ) : (
                <button onClick={() => setStatus(v, "awaiting_user")} disabled={busy === v.id} className="mt-2 text-[11px] font-medium text-[#6B6B62] hover:underline disabled:opacity-60">
                  {busy === v.id ? "Saving..." : "Change decision"}
                </button>
              )}
              <button
                onClick={() => downloadVideo(v).catch((e) => setRowError({ id: v.id, message: e.message }))}
                className="mt-2 w-full rounded-lg border border-[#3E5C43] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E5C43] hover:bg-[#E4E9DD]"
              >
                Download MP4
              </button>
              {rowError?.id === v.id && <p className="mt-1 text-[11px] text-[#B4532A]">{rowError.message}</p>}
              <p className="mt-2 text-[11px] text-[#8A897E]">
                {v.niche || "General"} · {new Date(v.created_at).toLocaleDateString()}
              </p>
              <div className="mt-2 flex items-center justify-between">
                {v.campaign_id ? (
                  <button onClick={() => navigate(`/campaigns/${v.campaign_id}`)} className="text-[11px] font-medium text-[#3E5C43] hover:underline">
                    Review in campaign
                  </button>
                ) : (
                  <span />
                )}
                <button
                  onClick={() => {
                    setDeleteError(null);
                    setConfirm(v);
                  }}
                  className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[#B4532A] hover:bg-[#FBEEE0]"
                  aria-label={`Delete video version ${v.version || 1}`}
                >
                  <TrashIcon className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={!!confirm}
        title={`Delete video version ${confirm?.version || 1}?`}
        message="This permanently deletes this video, its thumbnail and AI review. Uploaded clips that other versions still use are kept. This can't be undone."
        busy={deleting}
        error={deleteError}
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
