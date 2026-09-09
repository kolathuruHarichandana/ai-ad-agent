import React, { useState } from "react";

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

function VariantCard({ variant, index, onRegenerate, isRegenerating, error }) {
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

export default function ResultsPage({ result, formInputs, onBack, onRegenerateVariant, onRegenerateAll }) {
  const [variants, setVariants] = useState(result?.copy_variants || []);
  const [review, setReview] = useState(result?.review || {});
  const [approved, setApproved] = useState(result?.approved);
  const [regeneratingIndex, setRegeneratingIndex] = useState(null);
  const [variantErrors, setVariantErrors] = useState({});
  const [regeneratingAll, setRegeneratingAll] = useState(false);
  const [allError, setAllError] = useState(null);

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
      } else {
        setVariantErrors((prev) => ({ ...prev, [index]: "Couldn't regenerate this variant. Please try again." }));
      }
    } catch (err) {
      setVariantErrors((prev) => ({ ...prev, [index]: "Couldn't regenerate this variant. Please try again." }));
    } finally {
      setRegeneratingIndex(null);
    }
  }

  async function handleRegenerateAll() {
    setRegeneratingAll(true);
    setAllError(null);
    try {
      const response = await onRegenerateAll();
      if (response?.copy_variants) {
        setVariants(response.copy_variants);
        setReview(response.review || {});
        setApproved(response.approved);
      } else {
        setAllError("Couldn't regenerate. Please try again.");
      }
    } catch (err) {
      setAllError("Couldn't regenerate. Please try again.");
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
                />
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#8A897E]">AI Review</h2>
            <div className="rounded-[20px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
              <div className="mb-4 flex items-center gap-2">
                {approved ? <CheckBadge /> : <AlertBadge />}
                <span className="text-sm font-medium text-[#2A2A25]">{approved ? "Approved" : "Needs Revision"}</span>
              </div>
              <div className="mb-4 flex items-center justify-between rounded-xl bg-[#F6F3E9] px-3 py-2.5">
                <span className="text-sm font-medium text-[#3B3B34]">Quality Score</span>
                <span className="text-lg font-semibold text-[#2A2A25]">{review.score ?? "—"}/100</span>
              </div>
              <div className="flex flex-col gap-2.5">
                <ScoreBar label="Hook Strength" value={review.hook_strength ?? 0} />
                <ScoreBar label="Tone Fit" value={review.tone_fit ?? 0} />
                <ScoreBar label="Compliance" value={review.compliance ?? 0} />
                <ScoreBar label="CTA Clarity" value={review.cta_clarity ?? 0} />
              </div>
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