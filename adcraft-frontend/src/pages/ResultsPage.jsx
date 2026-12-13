import React, { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import ImageAdReview from "../components/ImageAdReview";
import { VideoAdsSection } from "../components/video/VideoAdReview";

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z" fill="currentColor" />
    </svg>
  );
}
function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}
function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="9" y="9" width="11" height="11" rx="1.5" /><path d="M5 15V5a1.5 1.5 0 011.5-1.5H15" />
    </svg>
  );
}
function RefreshIcon({ spinning }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-4 w-4 ${spinning ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M21 12a9 9 0 10-2.7 6.4M21 12v-5M21 12h-5" />
    </svg>
  );
}
function CheckBadge() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
      <circle cx="12" cy="12" r="10" fill="#E4E9DD" />
      <path d="M8 12.5l2.5 2.5L16 9.5" stroke="#3E5C43" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function AlertBadge() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
      <circle cx="12" cy="12" r="10" fill="#FBE8CF" />
      <path d="M12 8v5M12 16h.01" stroke="#B3712F" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function ImageIcon({ spinning }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-4 w-4 ${spinning ? "animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  );
}

function FirstImagePlaceholder() {
  return (
    <div className="mt-5 flex items-center gap-4 rounded-[18px] border border-dashed border-[#DFDACB] bg-[#FBF9F3] p-4">
      <div className="flex aspect-[9/16] w-24 shrink-0 items-center justify-center rounded-xl bg-[#EFEAD9] text-[#8A897E]">
        <ImageIcon spinning />
      </div>
      <div className="text-sm text-[#6B6B62]">
        <p className="font-medium text-[#3B3B34]">Creating your image ad...</p>
        <p className="mt-0.5 text-xs">The AI art director, image model and reviewer are working. This usually takes 30-90 seconds.</p>
      </div>
    </div>
  );
}

function VariantCard({
  variant,
  index,
  onRegenerate,
  isRegenerating,
  error,
  imageVersions = [],
  onGenerateImage,
  isGeneratingImage,
  imageError,
  canGenerateImage,
  onImproveImage,
  onImageStatus,
  onDeleteImage,
  campaignId,
  formInputs,
  openVideo,
  videos,
  onVideosChange,
  videosError,
}) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    const text = `${variant.hook}\n\n${variant.body}\n\n${variant.cta}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-[20px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E4E9DD] text-xs font-semibold text-[#3E5C43]">
            {String(index + 1).padStart(2, "0")}
          </span>
          {variant._score !== undefined && (
            <span className="rounded-full bg-[#F6F3E9] px-2 py-0.5 text-[11px] font-medium text-[#8A897E]">
              {variant._score}/100
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleCopy} className="flex items-center gap-1.5 rounded-lg border border-[#DFDACB] bg-white px-2.5 py-1 text-xs font-medium text-[#3B3B34] transition hover:bg-[#F6F3E9]">
            <CopyIcon />
            {copied ? "✓ Copied" : "Copy"}
          </button>
          <button
            onClick={() => onRegenerate(index)}
            disabled={isRegenerating}
            className="flex items-center gap-1.5 rounded-lg border border-[#DFDACB] bg-white px-2.5 py-1 text-xs font-medium text-[#6B6B62] transition hover:bg-[#F6F3E9] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshIcon spinning={isRegenerating} />
            {isRegenerating ? "Regenerating..." : "Regenerate"}
          </button>
          {canGenerateImage && (
            <button
              onClick={() => onGenerateImage(index)}
              disabled={isGeneratingImage}
              title={imageVersions.length ? "Create a fresh image version (previous versions are kept)" : "Generate an image ad for this copy"}
              className="flex items-center gap-1.5 rounded-lg bg-[#3E5C43] px-2.5 py-1 text-xs font-medium text-white transition hover:bg-[#344E38] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ImageIcon spinning={isGeneratingImage} />
              {isGeneratingImage ? "Generating..." : imageVersions.length ? "New Version" : "Generate Image"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]">
          <span>{error}</span>
          <button onClick={() => onRegenerate(index)} className="shrink-0 font-medium underline">Try Again</button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">Hook</p>
          <p className="mt-0.5 text-sm font-semibold text-[#2A2A25]">{variant.hook}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">Body</p>
          <p className="mt-0.5 text-sm text-[#6B6B62]">{variant.body}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">CTA</p>
          <p className="mt-0.5 inline-block rounded-lg bg-[#E4E9DD] px-2.5 py-1 text-xs font-medium text-[#3E5C43]">{variant.cta}</p>
        </div>
      </div>

      {imageVersions.length > 0 ? (
        <ImageAdReview
          versions={imageVersions}
          copy={variant}
          isGenerating={isGeneratingImage}
          generateError={imageError}
          onImprove={(asset, feedback) => onImproveImage(index, asset, feedback)}
          onStatus={onImageStatus}
          onDelete={(asset) => onDeleteImage(index, asset)}
        />
      ) : isGeneratingImage ? (
        <FirstImagePlaceholder />
      ) : imageError ? (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]">
          <span>{imageError}</span>
          <button onClick={() => onGenerateImage(index)} className="shrink-0 font-medium underline">Try Again</button>
        </div>
      ) : null}

      <VideoAdsSection campaignId={campaignId} variantIndex={index} copy={variant} formInputs={formInputs} autoOpen={openVideo} videos={videos} onVideosChange={onVideosChange} loadError={videosError} />
    </div>
  );
}

function ScoreBar({ label, value }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-[#6B6B62]">
        <span>{label}</span>
        <span>{value}/100</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
        <div className="h-full rounded-full bg-[#3E5C43] transition-all duration-700" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

// Sort image versions oldest -> newest and group them by copy variant.
function groupByVariant(assets) {
  const grouped = {};
  for (const a of assets) {
    if (a.variant_index == null) continue;
    (grouped[a.variant_index] ||= []).push(a);
  }
  for (const k of Object.keys(grouped)) {
    grouped[k].sort((x, y) => (x.version || 1) - (y.version || 1) || new Date(x.created_at) - new Date(y.created_at));
  }
  return grouped;
}

export default function ResultsPage({
  result,
  formInputs,
  onBack,
  onRegenerateVariant,
  onRegenerateAll,
  onSave,
  onGenerateImageAd,
  fetchImageAssets,
  updateImageStatus,
  deleteImageAsset,
  openVideo = false,
}) {
  const { videoApi } = useOutletContext();
  const [variants, setVariants] = useState(result?.copy_variants || []);
  const review = result?.review || {};
  const approved = result?.approved;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [videos, setVideos] = useState([]); // every video version of this campaign
  const [videosError, setVideosError] = useState(null);
  const [pendingLists, setPendingLists] = useState(result?.campaign_id == null ? 0 : 2); // images + videos still loading
  const [regeneratingIndex, setRegeneratingIndex] = useState(null);
  const [variantErrors, setVariantErrors] = useState({});
  const [regeneratingAll, setRegeneratingAll] = useState(false);
  const [allError, setAllError] = useState(null);
  const [images, setImages] = useState({});
  const [generatingImages, setGeneratingImages] = useState({});
  const [imageErrors, setImageErrors] = useState({});
  const campaignId = result?.campaign_id;

  // Load every image version already generated for this campaign.
  useEffect(() => {
    if (campaignId == null || !fetchImageAssets) return;
    let cancelled = false;
    setPendingLists(2);
    const finished = () => !cancelled && setPendingLists((n) => n - 1);
    fetchImageAssets(campaignId)
      .then((assets) => !cancelled && setImages(groupByVariant(assets)))
      .catch(() => !cancelled && setLoadError("Couldn't load this campaign's images. Refresh the page to try again."))
      .finally(finished);
    videoApi
      .list(campaignId)
      .then((rows) => !cancelled && setVideos(rows))
      .catch((e) => !cancelled && setVideosError(e.message))
      .finally(finished);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      await onSave();
    } catch (err) {
      setSaveError(err.message || "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function replaceAsset(index, updated) {
    setImages((prev) => ({
      ...prev,
      [index]: (prev[index] || []).map((a) => (a.id === updated.id ? { ...a, ...updated } : a)),
    }));
  }

  // Creates a new image version. parent + feedback = "improve this version";
  // the previous version is always kept.
  async function generateImageVersion(index, parent = null, userFeedback = null) {
    setGeneratingImages((prev) => ({ ...prev, [index]: true }));
    setImageErrors((prev) => ({ ...prev, [index]: null }));
    if (parent) {
      // Show the request immediately; the backend records the same thing.
      replaceAsset(index, { id: parent.id, user_status: "changes_requested", user_feedback: userFeedback, user_decided_at: new Date().toISOString() });
    }
    try {
      const response = await onGenerateImageAd({
        variant: variants[index],
        variantIndex: index,
        parentId: parent?.id,
        userFeedback,
      });
      if (response?.success && response.asset) {
        setImages((prev) => groupByVariant([...Object.values(prev).flat(), response.asset]));
      } else {
        setImageErrors((prev) => ({ ...prev, [index]: response?.error || "Couldn't generate an image. Please try again." }));
      }
    } catch (err) {
      setImageErrors((prev) => ({ ...prev, [index]: err.message || "Couldn't generate an image. Please try again." }));
    } finally {
      setGeneratingImages((prev) => ({ ...prev, [index]: false }));
    }
  }

  async function handleImageStatus(asset, status, feedback) {
    const updated = await updateImageStatus(asset.id, status, feedback);
    replaceAsset(asset.variant_index, updated || { id: asset.id, user_status: status });
  }

  async function handleDeleteImage(index, asset) {
    await deleteImageAsset(asset.id); // throws on failure; the dialog shows the error
    setImages((prev) => ({
      ...prev,
      [index]: (prev[index] || []).filter((a) => a.id !== asset.id).map((a) => (a.parent_id === asset.id ? { ...a, parent_id: null } : a)),
    }));
  }

  async function handleRegenerateVariant(index) {
    setRegeneratingIndex(index);
    setVariantErrors((prev) => ({ ...prev, [index]: null }));
    try {
      const response = await onRegenerateVariant({
        variantIndex: index,
        currentVariant: variants[index],
        reviewFeedback: review?.feedback,
      });
      if (response?.success) {
        setVariants((prev) => {
          const next = [...prev];
          next[index] = { ...response.variant, _score: response.review?.score };
          return next;
        });
        if (campaignId != null && !response.saved) {
          setVariantErrors((prev) => ({ ...prev, [index]: "This new copy couldn't be saved to your campaign, so it will be lost if you leave this page." }));
        }
      } else {
        setVariantErrors((prev) => ({ ...prev, [index]: response?.error || "Couldn't regenerate this variant. Please try again." }));
      }
    } catch (err) {
      setVariantErrors((prev) => ({ ...prev, [index]: err.message || "Couldn't regenerate this variant. Please try again." }));
    } finally {
      setRegeneratingIndex(null);
    }
  }

  async function handleRegenerateAll() {
    setRegeneratingAll(true);
    setAllError(null);
    try {
      await onRegenerateAll(); // opens the new campaign
    } catch (err) {
      setAllError(err.message || "Couldn't regenerate. Please try again.");
    } finally {
      setRegeneratingAll(false);
    }
  }

  return (
    <div>
      <button onClick={onBack} className="mb-4 flex items-center gap-1.5 text-sm font-medium text-[#6B6B62] hover:text-[#3E5C43]">
        <BackIcon />
        Back
      </button>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="flex items-center gap-2 text-xl font-semibold text-[#2A2A25] sm:text-2xl">
              Your Generated Ad Copy
              <SparkleIcon className="h-4 w-4 text-[#D9793F]" />
            </h1>
            <button
              onClick={handleRegenerateAll}
              disabled={regeneratingAll}
              title="Writes a new set as a new campaign. This one is kept."
              className="flex items-center gap-1.5 rounded-lg border border-[#DFDACB] bg-white px-3 py-1.5 text-xs font-medium text-[#3B3B34] transition hover:bg-[#F6F3E9] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshIcon spinning={regeneratingAll} />
              {regeneratingAll ? "Regenerating All..." : "Regenerate All"}
            </button>
          </div>
          <p className="mt-1 text-sm text-[#8A897E]">{formInputs?.platform} · {formInputs?.niche || "General"}</p>
          {allError && <p className="mt-1 text-xs text-[#9C5A2E]">{allError}</p>}
        </div>

        <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${approved ? "bg-[#E4E9DD] text-[#3E5C43]" : "bg-[#FBE8CF] text-[#B3712F]"}`}>
          {approved ? <CheckBadge /> : <AlertBadge />}
          {approved ? "Approved by AI Reviewer" : "Needs Review"}
        </span>
      </div>

      {result?.regenerated && (
        <p className="mb-4 rounded-lg bg-[#E4E9DD] px-3 py-2 text-xs text-[#3E5C43]">This is a new campaign. Your previous copy, images and videos are still in Campaigns.</p>
      )}
      {onSave && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]" role="alert">
          <span>This copy couldn't be saved to your campaigns, so images and videos can't be attached to it yet. {saveError}</span>
          <button onClick={handleSave} disabled={saving} className="shrink-0 font-medium underline disabled:opacity-60">
            {saving ? "Saving..." : "Save again"}
          </button>
        </div>
      )}
      {loadError && <p className="mb-4 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]">{loadError}</p>}

      {pendingLists > 0 && <p className="mb-4 text-xs text-[#8A897E]" role="status">Loading your images and videos...</p>}

      {!result ? (
        <div className="rounded-[24px] border border-[#E7E2D3] bg-white/80 p-8 text-center text-sm text-[#8A897E]">
          No results yet — generate an ad from the dashboard first.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#8A897E]">Copy Variants</h2>
            <div className="flex flex-col gap-4">
              {variants.map((v, i) => (
                <VariantCard
                  key={i}
                  variant={v}
                  index={i}
                  onRegenerate={handleRegenerateVariant}
                  isRegenerating={regeneratingIndex === i}
                  error={variantErrors[i]}
                  imageVersions={images[i] || []}
                  onGenerateImage={(idx) => generateImageVersion(idx)}
                  onImproveImage={generateImageVersion}
                  onImageStatus={handleImageStatus}
                  onDeleteImage={handleDeleteImage}
                  isGeneratingImage={!!generatingImages[i]}
                  imageError={imageErrors[i]}
                  canGenerateImage={!!onGenerateImageAd && campaignId != null}
                  campaignId={campaignId}
                  formInputs={formInputs}
                  openVideo={openVideo && i === 0}
                  videos={videos}
                  onVideosChange={setVideos}
                  videosError={videosError}
                />
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#8A897E]">AI Review</h2>
            <div className="rounded-[20px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
              <div className="mb-4 flex items-center gap-2">
                {approved ? <CheckBadge /> : <AlertBadge />}
                <span className="text-sm font-medium text-[#2A2A25]">{approved ? "Approved" : review.error ? "AI Review Failed" : "Needs Revision"}</span>
              </div>
              <div className="mb-4 flex items-center justify-between rounded-xl bg-[#F6F3E9] px-3 py-2.5">
                <span className="text-sm font-medium text-[#3B3B34]">Quality Score</span>
                <span className="text-lg font-semibold text-[#2A2A25]">{review.score ?? "—"}/100</span>
              </div>
              {review.error ? (
                <p className="rounded-lg bg-[#EFEAE3] px-3 py-2 text-xs text-[#6B6B62]">
                  <b>The AI couldn't review this copy</b>, so there are no scores. Reason: {review.error}
                </p>
              ) : (
              <div className="flex flex-col gap-2.5">
                <ScoreBar label="Hook Strength" value={review.hook_strength ?? 0} />
                <ScoreBar label="Tone Fit" value={review.tone_fit ?? 0} />
                <ScoreBar label="Compliance" value={review.compliance ?? 0} />
                <ScoreBar label="CTA Clarity" value={review.cta_clarity ?? 0} />
              </div>
              )}
              <div className="mt-4 border-t border-[#EDE8D9] pt-4">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2]">Reviewer Feedback</p>
                <p className="text-sm leading-relaxed text-[#3B3B34]">{review.feedback}</p>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-[#8A897E]">
                <span>Revisions used</span>
                <span className="font-medium text-[#3B3B34]">{result.revisions_used ?? 0}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}