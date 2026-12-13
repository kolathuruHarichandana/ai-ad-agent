import React, { useEffect, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import AdDesigner from "./AdDesigner";
import { StatusBadge, TrashIcon, aiStatusOf, userStatusOf, formatDate } from "./imageStatus";

const CRITERIA = [
  ["visual_quality", "Visual Quality"],
  ["readability", "Readability"],
  ["brand_alignment", "Brand Alignment"],
  ["copy_match", "Copy Match"],
  ["platform_fit", "Platform Fit"],
  ["compliance", "Compliance"],
];

function ScoreBar({ label, value }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const color = v >= 80 ? "bg-[#3E5C43]" : v >= 65 ? "bg-[#C9A24A]" : "bg-[#D9793F]";
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-[#6B6B62]">
        <span>{label}</span>
        <span className="font-medium text-[#3B3B34]">{v}/100</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
        <div className={`h-full rounded-full ${color} transition-all duration-700`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

function Lightbox({ asset, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1D19]/80 p-4" onClick={onClose} role="presentation">
      <img
        src={asset.image_url}
        alt={`Ad image version ${asset.version || 1}`}
        className="max-h-[92vh] max-w-full rounded-xl object-contain shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
      <button onClick={onClose} className="absolute right-5 top-5 rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-[#2A2A25]">
        Close
      </button>
    </div>
  );
}

// Shows every image version of one copy variant, the AI review of the selected
// version, and the human approval step. Old versions are kept until deleted.
export default function ImageAdReview({ versions, copy, isGenerating, generateError, onImprove, onStatus, onDelete }) {
  const [selectedId, setSelectedId] = useState(versions[versions.length - 1]?.id);
  const [designing, setDesigning] = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [busyAction, setBusyAction] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const prevIds = useRef(versions.map((v) => v.id));

  // When a new version arrives select it; if the selected one was deleted,
  // fall back to the latest remaining version.
  useEffect(() => {
    const ids = versions.map((v) => v.id);
    const added = ids.filter((id) => !prevIds.current.includes(id));
    if (added.length) setSelectedId(added[added.length - 1]);
    else if (!ids.includes(selectedId)) setSelectedId(ids[ids.length - 1]);
    prevIds.current = ids;
  }, [versions]); // eslint-disable-line react-hooks/exhaustive-deps

  const asset = versions.find((v) => v.id === selectedId) || versions[versions.length - 1];
  if (!asset) return null;

  const review = asset.review || {};
  const aiStatus = aiStatusOf(asset);
  const userStatus = userStatusOf(asset);
  const suggestions = Array.isArray(review.suggestions) ? review.suggestions : [];
  const child = versions.find((v) => v.parent_id === asset.id);
  const latestVersion = versions[versions.length - 1];
  const locked = isGenerating || !!busyAction;

  async function setStatus(status, fb) {
    setBusyAction(status);
    setActionError(null);
    try {
      await onStatus(asset, status, fb);
    } catch (err) {
      setActionError(err.message || "Couldn't save your decision. Please try again.");
    } finally {
      setBusyAction(null);
    }
  }

  function improve(withFeedback) {
    setActionError(null);
    const text = withFeedback ? feedback.trim() : null;
    if (withFeedback && !text) {
      setActionError("Please describe what you'd like to change.");
      return;
    }
    setShowFeedback(false);
    setFeedback("");
    onImprove(asset, text);
  }

  async function doDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(confirmDelete);
      setConfirmDelete(null);
    } catch (err) {
      setDeleteError(err.message || "Couldn't delete this image. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mt-5 rounded-[18px] border border-[#E7E2D3] bg-[#FBF9F3] p-4 sm:p-5">
      {/* Version switcher */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">Image versions</span>
        {versions.map((v) => {
          const us = userStatusOf(v);
          const dot =
            us === "user_approved" ? "bg-[#3E5C43]" : us === "rejected" ? "bg-[#B3A99F]" : us === "changes_requested" ? "bg-[#D9793F]" : "bg-[#E2B45C]";
          return (
            <button
              key={v.id}
              onClick={() => setSelectedId(v.id)}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                v.id === asset.id ? "border-[#3E5C43] bg-[#E4E9DD] text-[#3E5C43]" : "border-[#DFDACB] bg-white text-[#6B6B62] hover:bg-[#F6F3E9]"
              }`}
              title={`Version ${v.version || 1}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />v{v.version || 1}
              {v.id === latestVersion.id && <span className="text-[10px] text-[#8A897E]">· latest</span>}
            </button>
          );
        })}
        {isGenerating && (
          <span className="flex items-center gap-1.5 rounded-full border border-dashed border-[#C9C3B0] px-2.5 py-1 text-xs text-[#8A897E]">
            <Spinner /> creating v{(latestVersion.version || versions.length) + 1}...
          </span>
        )}
      </div>

      <div className="@container">
      <div className="flex flex-col gap-5 @lg:flex-row">
        {/* Image preview */}
        <div className="mx-auto w-full max-w-[300px] shrink-0 @lg:mx-0 @lg:w-[220px] @2xl:w-[300px]">
          <button onClick={() => setLightbox(asset)} className="group relative block w-full overflow-hidden rounded-2xl border border-[#E7E2D3] bg-[#EFEAD9]">
            <img src={asset.image_url} alt={`Ad image version ${asset.version || 1}`} className="aspect-[9/16] w-full object-cover transition group-hover:scale-[1.01]" />
            <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#3B3B34] opacity-0 transition group-hover:opacity-100">
              View full size
            </span>
          </button>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#8A897E]">
            <span>
              Version {asset.version || 1} · {formatDate(asset.created_at)}
            </span>
            <button
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(asset);
              }}
              disabled={locked}
              className="flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-[#B4532A] transition hover:bg-[#FBEEE0] disabled:opacity-50"
            >
              <TrashIcon className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
          <button
            onClick={() => setDesigning(asset)}
            className="mt-2 w-full rounded-xl border border-[#3E5C43] bg-white px-3 py-2 text-xs font-semibold text-[#3E5C43] transition hover:bg-[#E4E9DD]"
          >
            Design Ad: add text &amp; logo
          </button>
        </div>

        {/* AI review of THIS version */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="ai" status={aiStatus} />
            <StatusBadge kind="user" status={userStatus} />
          </div>

          {aiStatus === "ai_review_failed" && (
            <p className="mt-3 rounded-lg bg-[#EFEAE3] px-3 py-2 text-xs text-[#6B6B62]">
              <b>The AI couldn't review this image</b>, so there are no scores. Look at it yourself and decide below.
            </p>
          )}
          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F3EFE3] px-3.5 py-2.5">
            <span className="text-sm font-medium text-[#3B3B34]">AI Quality Score</span>
            <span className="text-xl font-semibold text-[#2A2A25]">
              {review.score ?? "—"}
              <span className="text-sm font-normal text-[#8A897E]">/100</span>
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-x-5 gap-y-2.5 @xs:grid-cols-2 @lg:grid-cols-1 @xl:grid-cols-2">
            {CRITERIA.filter(([key]) => review[key] != null).map(([key, label]) => (
              <ScoreBar key={key} label={label} value={review[key]} />
            ))}
          </div>

          {review.feedback && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">AI Feedback</p>
              <p className="mt-1 text-sm leading-relaxed text-[#3B3B34]">{review.feedback}</p>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">How it could improve</p>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {suggestions.map((s, i) => (
                  <li key={i} className="flex gap-2 text-sm leading-relaxed text-[#3B3B34]">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D9793F]" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {asset.user_feedback && (
            <div className="mt-4 rounded-xl border-l-2 border-[#D9793F] bg-[#FBF3EA] px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B4532A]">Your feedback</p>
              <p className="mt-0.5 text-sm text-[#3B3B34]">{asset.user_feedback}</p>
            </div>
          )}
        </div>
      </div>

      </div>

      {/* Human approval */}
      <div className="mt-5 border-t border-[#EDE8D9] pt-4">
        {userStatus === "awaiting_user" ? (
          <div>
            <p className="text-sm font-semibold text-[#2A2A25]">Are you happy with this advertisement?</p>
            <p className="mt-0.5 text-xs text-[#8A897E]">
              {aiStatus === "ai_approved" ? "The AI reviewer approved it, but the final decision is yours." : aiStatus === "ai_review_failed" ? "The final decision is yours." : "The AI reviewer suggests revising it. The final decision is yours."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => setStatus("user_approved")}
                disabled={locked}
                className="flex items-center gap-1.5 rounded-lg bg-[#3E5C43] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#344E38] disabled:opacity-60"
              >
                {busyAction === "user_approved" && <Spinner />} Yes, Approve Image
              </button>
              <button
                onClick={() => improve(false)}
                disabled={locked}
                className="rounded-lg border border-[#D9793F] bg-white px-3.5 py-2 text-sm font-medium text-[#B4532A] transition hover:bg-[#FBEEE0] disabled:opacity-60"
              >
                No, Improve Image
              </button>
              <button
                onClick={() => setShowFeedback((v) => !v)}
                disabled={locked}
                className="rounded-lg border border-[#DFDACB] bg-white px-3.5 py-2 text-sm font-medium text-[#3B3B34] transition hover:bg-[#F6F3E9] disabled:opacity-60"
              >
                Give Feedback
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[#3B3B34]">
              {userStatus === "user_approved" && "You approved this image."}
              {userStatus === "changes_requested" &&
                (child ? `You asked for changes. Improved version: v${child.version || ""}.` : isGenerating ? "You asked for changes. Creating an improved version..." : "You asked for changes.")}
              {userStatus === "rejected" && "You rejected this image."}
              {asset.user_decided_at && <span className="ml-1 text-xs text-[#8A897E]">({formatDate(asset.user_decided_at)})</span>}
            </p>
            <div className="flex gap-3">
              {userStatus === "changes_requested" && !child && !isGenerating && (
                <button onClick={() => improve(false)} disabled={locked} className="text-xs font-medium text-[#B4532A] hover:underline disabled:opacity-60">
                  Retry improvement
                </button>
              )}
              <button
                onClick={() => setStatus("awaiting_user")}
                disabled={locked}
                className="text-xs font-medium text-[#3E5C43] hover:underline disabled:opacity-60"
              >
                Change decision
              </button>
            </div>
          </div>
        )}

        {showFeedback && userStatus === "awaiting_user" && (
          <div className="mt-3">
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="What should change? e.g. 'Show a kid and a teenager, warmer lighting, more colourful studio'"
              className="w-full rounded-xl border border-[#DFDACB] bg-white px-3 py-2 text-sm text-[#2A2A25] outline-none placeholder:text-[#B3B0A2] focus:border-[#3E5C43]"
            />
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => improve(true)}
                disabled={locked}
                className="rounded-lg bg-[#3E5C43] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#344E38] disabled:opacity-60"
              >
                Send Feedback & Improve
              </button>
              <button
                onClick={() => {
                  setShowFeedback(false);
                  setFeedback("");
                }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#6B6B62] hover:bg-[#F6F3E9]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {userStatus === "awaiting_user" && !showFeedback && (
          <button
            onClick={() => setStatus("rejected")}
            disabled={locked}
            className="mt-3 text-xs font-medium text-[#8A897E] hover:text-[#B4532A] hover:underline disabled:opacity-60"
          >
            Reject this version without improving
          </button>
        )}

        {(actionError || generateError) && (
          <p className="mt-3 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]">{actionError || generateError}</p>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title={`Delete image version ${confirmDelete?.version || 1}?`}
        message={
          <>
            This permanently deletes this image file and its AI review. Your campaign, ad copy and other image versions are not affected. This
            can't be undone.
          </>
        }
        busy={deleting}
        error={deleteError}
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(null)}
      />
      {lightbox && <Lightbox asset={lightbox} onClose={() => setLightbox(null)} />}
      {designing && <AdDesigner asset={designing} copy={copy} onClose={() => setDesigning(null)} />}
    </div>
  );
}
