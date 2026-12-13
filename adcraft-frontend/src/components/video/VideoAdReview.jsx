import React, { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import ConfirmDialog from "../ConfirmDialog";
import { StatusBadge, TrashIcon, formatDate, userStatusOf } from "../imageStatus";
import { captionText, downloadVideo, videoAiStatus } from "../../lib/videoAds";
import VideoAdStudio from "./VideoAdStudio";

const SCORES = [
  ["hook_strength", "Hook (first 3s)"],
  ["caption_readability", "Caption readability"],
  ["pacing", "Pacing"],
  ["visual_quality", "Visual quality"],
  ["brand_alignment", "Brand alignment"],
  ["cta_clarity", "CTA clarity"],
  ["platform_fit", "Platform fit"],
  ["compliance", "Compliance"],
];

function ScoreBar({ label, value }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const color = v >= 80 ? "bg-[#3E5C43]" : v >= 65 ? "bg-[#C9A24A]" : "bg-[#D9793F]";
  return (
    <div>
      <div className="flex items-end justify-between gap-2 text-xs text-[#6B6B62]">
        <span>{label}</span>
        <span className="font-medium text-[#3B3B34]">{v}/100</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

// All video versions of one copy variant + the review/approval flow for the selected one.
export default function VideoAdReview({ versions, copy, onStatus, onDelete, onImproveStart }) {
  const latest = versions[versions.length - 1];
  const [selectedId, setSelectedId] = useState(latest?.id);
  const [feedback, setFeedback] = useState("");
  const [askingFeedback, setAskingFeedback] = useState(false);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState(null);
  const [copied, setCopied] = useState(false);

  // Jump to the newest version whenever one is added.
  const [seenLatest, setSeenLatest] = useState(latest?.id);
  if (latest?.id !== seenLatest) {
    setSeenLatest(latest?.id);
    setSelectedId(latest?.id);
  }
  const asset = versions.find((v) => v.id === selectedId) || latest;
  // Feedback being typed belongs to one version only.
  const [feedbackFor, setFeedbackFor] = useState(asset?.id);
  if (asset?.id !== feedbackFor) {
    setFeedbackFor(asset?.id);
    setFeedback("");
    setAskingFeedback(false);
    setErr(null);
  }
  if (!asset) return null;
  const review = asset.review || {};
  const ai = videoAiStatus(asset);
  const user = userStatusOf(asset);

  async function setStatus(status, fb) {
    setBusy(status);
    setErr(null);
    try {
      await onStatus(asset, status, fb);
      setAskingFeedback(false);
    } catch (e) {
      setErr(e.message || "Couldn't save your decision.");
    } finally {
      setBusy(null);
    }
  }

  async function doDelete() {
    setDeleting(true);
    setDeleteErr(null);
    try {
      await onDelete(asset);
      setConfirm(false);
    } catch (e) {
      setDeleteErr(e.message || "Delete failed.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="@container mt-5 rounded-[18px] border border-[#E7E2D3] bg-[#FBF9F3] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#8A897E]">Video ad</p>
        {versions.length > 1 && (
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Video versions">
            {versions.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={v.id === asset.id}
                onClick={() => setSelectedId(v.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${v.id === asset.id ? "bg-[#3E5C43] text-white" : "bg-white text-[#6B6B62] ring-1 ring-[#DFDACB]"}`}
              >
                v{v.version || 1}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-4 @lg:flex-row">
        <div className="mx-auto w-full max-w-[260px] shrink-0 @lg:mx-0 @lg:w-[200px]">
          <video key={asset.id} src={asset.video_url} poster={asset.thumbnail_url || undefined} controls playsInline preload="metadata" className="aspect-[9/16] w-full rounded-xl bg-black object-contain" />
          <p className="mt-1 text-[11px] text-[#8A897E]">
            v{asset.version || 1} · {asset.duration ? `${Math.round(asset.duration)}s` : ""} · {formatDate(asset.created_at)}
          </p>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge kind="ai" status={ai} />
            <StatusBadge kind="user" status={user} />
            {review.score != null && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#3B3B34] ring-1 ring-[#DFDACB]">AI score {review.score}/100</span>}
          </div>

          {ai === "ai_review_failed" ? (
            <p className="mt-3 rounded-lg bg-[#EFEAE3] px-3 py-2 text-xs text-[#6B6B62]">
              <b>The AI couldn't review this video</b>, so there are no scores. {review.error ? `Reason: ${review.error}` : ""} Watch it yourself and decide below.
            </p>
          ) : (
            <>
              <div className="mt-3 grid gap-x-4 gap-y-2 @xs:grid-cols-2">
                {SCORES.map(([k, label]) => review[k] != null && <ScoreBar key={k} label={label} value={review[k]} />)}
              </div>
              {review.feedback && <p className="mt-3 text-xs leading-relaxed text-[#3B3B34]">{review.feedback}</p>}
              {review.suggestions?.length > 0 && (
                <ul className="mt-2 list-disc pl-4 text-xs text-[#6B6B62]">
                  {review.suggestions.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              )}
            </>
          )}

          {asset.scene_plan?.notes?.length > 0 && <p className="mt-2 rounded-lg bg-[#FBE8CF] px-3 py-2 text-xs text-[#9A5F22]">{asset.scene_plan.notes.join(" ")}</p>}
          {asset.user_feedback && <p className="mt-2 text-[11px] text-[#8A897E]">Your feedback: “{asset.user_feedback}”</p>}

          <div className="mt-4 rounded-xl border border-[#E7E2D3] bg-white p-3">
            {user === "awaiting_user" ? (
              <>
                <p className="text-sm font-semibold text-[#2A2A25]">Are you happy with this advertisement?</p>
                {!askingFeedback ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button onClick={() => setStatus("user_approved")} disabled={!!busy} className="rounded-lg bg-[#3E5C43] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#344E39] disabled:opacity-60">
                      {busy === "user_approved" ? "Saving..." : "Yes, approve video"}
                    </button>
                    <button onClick={() => setAskingFeedback(true)} disabled={!!busy} className="rounded-lg border border-[#DFDACB] px-3 py-1.5 text-xs font-semibold text-[#3B3B34] hover:bg-[#F6F3E9]">
                      No, improve it
                    </button>
                    <button onClick={() => setStatus("rejected")} disabled={!!busy} className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#7A6F66] hover:bg-[#F6F3E9]">
                      {busy === "rejected" ? "Saving..." : "Reject"}
                    </button>
                  </div>
                ) : (
                  <div className="mt-2">
                    <textarea
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      maxLength={400}
                      rows={2}
                      placeholder="What should change? e.g. faster start, bigger captions, use the jump shot first"
                      className="w-full rounded-lg border border-[#DFDACB] px-2.5 py-1.5 text-xs focus:border-[#3E5C43] focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button onClick={() => onImproveStart(asset, feedback, "improve")} className="rounded-lg bg-[#2E4A34] px-3 py-1.5 text-xs font-semibold text-white">
                        Re-plan with AI
                      </button>
                      <button onClick={() => onImproveStart(asset, feedback, "edit")} className="rounded-lg border border-[#3E5C43] px-3 py-1.5 text-xs font-semibold text-[#3E5C43]">
                        Edit scenes myself
                      </button>
                      <button onClick={() => setAskingFeedback(false)} className="px-2 text-xs text-[#6B6B62]">
                        Cancel
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-[#8A897E]">A new version is created. This one is kept.</p>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#3B3B34]">
                  {user === "user_approved" ? "You approved this video." : user === "rejected" ? "You rejected this video." : "You asked for changes."}
                </span>
                <button onClick={() => setStatus("awaiting_user")} disabled={!!busy} className="font-medium text-[#6B6B62] hover:underline">
                  Change decision
                </button>
              </div>
            )}
            {err && <p className="mt-2 text-[11px] text-[#B4532A]">{err}</p>}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => downloadVideo(asset).catch((e) => setErr(e.message))}
              className="rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3B34] hover:bg-[#F6F3E9]"
            >
              Download MP4
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(captionText(asset, copy));
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3B34] hover:bg-[#F6F3E9]"
            >
              {copied ? "✓ Copied" : "Copy caption"}
            </button>
            <button onClick={() => onImproveStart(asset, null, "edit")} className="rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3B34] hover:bg-[#F6F3E9]">
              Edit scenes
            </button>
            <button
              onClick={() => {
                setDeleteErr(null);
                setConfirm(true);
              }}
              className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[#B4532A] hover:bg-[#FBEEE0]"
            >
              <TrashIcon className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        title={`Delete video version ${asset.version || 1}?`}
        message="This permanently deletes this video, its thumbnail and AI review. Uploaded clips that other versions still use are kept. This can't be undone."
        busy={deleting}
        error={deleteErr}
        onConfirm={doDelete}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}

// Drop-in section for a copy variant: "Create Video Ad" button, versions and review.
// `videos` holds every video of the campaign; the page loads them once for all copy variants.
export function VideoAdsSection({ campaignId, variantIndex, copy, formInputs, autoOpen = false, videos, onVideosChange: setVersions, loadError }) {
  const { videoApi } = useOutletContext();
  const versions = useMemo(
    () => videos.filter((v) => v.variant_index === variantIndex).sort((a, b) => (a.version || 1) - (b.version || 1)),
    [videos, variantIndex],
  );
  const [studio, setStudio] = useState(() => (autoOpen ? { mode: "new", parent: null, feedback: null } : null)); // {mode, parent, feedback}

  async function onStatus(asset, status, fb) {
    const updated = await videoApi.setStatus(asset.id, status, fb);
    setVersions((prev) => prev.map((v) => (v.id === asset.id ? { ...v, ...updated } : v)));
  }

  async function onDelete(asset) {
    await videoApi.remove(asset.id);
    setVersions((prev) => prev.filter((v) => v.id !== asset.id));
  }

  function onCreated(asset) {
    setVersions((prev) => {
      const next = prev.map((v) =>
        asset.parent_id && v.id === asset.parent_id && studio?.feedback != null ? { ...v, user_status: "changes_requested", user_feedback: studio.feedback || null } : v,
      );
      return [...next, asset];
    });
  }

  if (campaignId == null) return null;

  return (
    <div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-[11px] text-[#8A897E]">{versions.length ? `${versions.length} video version${versions.length > 1 ? "s" : ""}` : "Turn your own clips and photos into a short video ad."}</p>
        <button
          onClick={() => setStudio({ mode: "new", parent: null, feedback: null })}
          className="rounded-lg border border-[#3E5C43] bg-white px-2.5 py-1 text-xs font-semibold text-[#3E5C43] hover:bg-[#E4E9DD]"
        >
          {versions.length ? "New Video" : "Create Video Ad"}
        </button>
      </div>
      {loadError && <p className="mt-2 text-[11px] text-[#B4532A]">Couldn't load videos: {loadError}</p>}
      {versions.length > 0 && (
        <VideoAdReview versions={versions} copy={copy} onStatus={onStatus} onDelete={onDelete} onImproveStart={(parent, feedback, mode) => setStudio({ mode, parent, feedback })} />
      )}
      {studio && (
        <VideoAdStudio
          mode={studio.mode}
          parent={studio.parent}
          initialFeedback={studio.feedback}
          copy={copy}
          variantIndex={variantIndex}
          campaignId={campaignId}
          formInputs={formInputs}
          onClose={() => setStudio(null)}
          onCreated={onCreated}
        />
      )}
    </div>
  );
}
