import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z" fill="currentColor" />
    </svg>
  );
}
function BriefIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="#3E5C43" strokeWidth="1.8">
      <path d="M7 3h7l4 4v14H7z" /><path d="M9 12h6M9 16h6" />
    </svg>
  );
}
function AudienceIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="#3E5C43" strokeWidth="1.8">
      <circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0112 0" />
      <circle cx="17" cy="9" r="2.3" /><path d="M15.5 20a5 5 0 016.5-4.7" />
    </svg>
  );
}
function TargetIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="#3E5C43" strokeWidth="1.8">
      <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.5" fill="#3E5C43" />
    </svg>
  );
}
function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="#D9793F" strokeWidth="1.8">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  );
}
function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="#9B9A8E" strokeWidth="1.8">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
    </svg>
  );
}
function CheckCircle() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
      <circle cx="12" cy="12" r="10" fill="#E4E9DD" />
      <path d="M8 12.5l2.5 2.5L16 9.5" stroke="#3E5C43" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function SpinnerCircle() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 animate-spin">
      <circle cx="12" cy="12" r="9" stroke="#EFE6D8" strokeWidth="3" fill="none" />
      <path d="M21 12a9 9 0 00-9-9" stroke="#D9793F" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
function WaitingCircle() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="#DAD5C4" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

const WORKFLOW_STEPS = [
  { key: "understand", label: "Understanding your content", sub: "Extracting key points and core message", Icon: BriefIcon },
  { key: "research", label: "Researching your audience", sub: "Analyzing audience insights and market trends", Icon: AudienceIcon },
  { key: "strategy", label: "Developing ad strategy", sub: "Crafting the best strategy for your goals", Icon: TargetIcon },
  { key: "copy", label: "Writing ad copy", sub: "Generating high-converting copy variants", Icon: PencilIcon },
  { key: "review", label: "Reviewing for compliance", sub: "AI compliance and brand safety check", Icon: ShieldIcon },
];

const FORMATS = [
  { key: "text", label: "Text Ad Copy" },
  { key: "video", label: "Video Ad" },
];

export default function CreateAdForm({ onGenerate, onGenerated }) {
  const navigate = useNavigate();
  const [brief, setBrief] = useState("");
  const [platform, setPlatform] = useState("Instagram");
  const [niche, setNiche] = useState("");
  const [focus, setFocus] = useState("");
  const [format, setFormat] = useState("text");
  const [isGenerating, setIsGenerating] = useState(false);
  const [stepIndex, setStepIndex] = useState(-1);
  const [generationError, setGenerationError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!brief.trim()) return;

    setIsGenerating(true);
    setStepIndex(0);
    setGenerationError(null);

    const stepAnimation = (async () => {
      for (let i = 0; i < WORKFLOW_STEPS.length - 1; i++) {
        setStepIndex(i);
        await new Promise((r) => setTimeout(r, 900));
      }
    })();

    let result = null;
    let failed = false;
    try {
      result = await onGenerate?.({ brief, platform, niche, focus });
      setStepIndex(WORKFLOW_STEPS.length - 1);
    } catch (err) {
      console.error("Generation failed:", err);
      failed = true;
      setGenerationError(
        err?.message || "Something went wrong generating your ad. Check that the backend is running and try again."
      );
    }

    await stepAnimation;
    setStepIndex(failed ? -1 : WORKFLOW_STEPS.length);
    setIsGenerating(false);

    if (result) {
      onGenerated?.(result, { brief, platform, niche, focus });
      navigate("/results", { state: { openVideo: format === "video" } });
    }
  }

  const overallProgress = isGenerating
    ? Math.round((Math.min(stepIndex + 1, WORKFLOW_STEPS.length) / WORKFLOW_STEPS.length) * 100)
    : 0;

  return (
    <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2">
      <div className="rounded-[24px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)] sm:p-6">
        <h2 className="flex items-center gap-1.5 text-lg font-semibold text-[#2A2A25]">
          Create a New Advertisement
          <SparkleIcon className="h-3.5 w-3.5 text-[#D9793F]" />
        </h2>
        <p className="mt-1 text-sm text-[#8A897E]">
          Describe your product or offer and let AI generate high-converting ad copy.
        </p>

        <form className="mt-5 flex flex-col gap-4" onSubmit={handleSubmit}>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
              Product / Offer Description
            </label>
            <textarea
              value={brief}
              onChange={(e) => setBrief(e.target.value.slice(0, 500))}
              placeholder="Example: Organic skincare serum that hydrates, brightens and reduces fine lines..."
              rows={3}
              className="w-full resize-none rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] transition-colors focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10"
            />
            <p className="mt-1 text-right text-xs text-[#B3B0A2]">{brief.length}/500</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3B3B34]">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] transition-colors focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10"
              >
                <option>Instagram</option>
                <option>TikTok</option>
                <option>YouTube</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3B3B34]">Niche (Optional)</label>
              <input
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="e.g. Skincare"
                className="w-full rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] transition-colors focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
              What should the ad focus on? (e.g. benefits, discount, new launch)
            </label>
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value.slice(0, 100))}
              placeholder="Example: Hydration benefits, limited-time offer..."
              className="w-full rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] transition-colors focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10"
            />
            <p className="mt-1 text-right text-xs text-[#B3B0A2]">{focus.length}/100</p>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-[#3B3B34]">Output Format</p>
            <div className="flex flex-wrap gap-2">
              {FORMATS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={format === f.key}
                  disabled={isGenerating}
                  onClick={() => setFormat(f.key)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed ${
                    format === f.key ? "border-[#3E5C43] bg-[#E4E9DD] text-[#3E5C43]" : "border-[#DFDACB] bg-white text-[#6B6B62] hover:bg-[#F6F3E9]"
                  }`}
                >
                  {f.label}
                  {format === f.key && <span className="h-1.5 w-1.5 rounded-full bg-[#3E5C43]" />}
                </button>
              ))}
              <span className="flex items-center gap-1.5 rounded-lg border border-[#EAE5D6] bg-[#F6F3E9]/60 px-3 py-1.5 text-xs font-medium text-[#B3B0A2] opacity-70">
                Multi-format <span className="text-[10px]">Coming soon</span>
              </span>
            </div>
            {format === "video" && (
              <p className="mt-2 text-xs text-[#6B6B62]">AI writes your ad copy first, then you add your own clips and photos to make the video.</p>
            )}
          </div>

          {generationError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F0C9A8] bg-[#FBEEE0] px-3.5 py-2.5 text-sm text-[#9C5A2E]">
              <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              {generationError}
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating || !brief.trim()}
            className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-[#2E4A34] py-3 text-[15px] font-medium text-white transition-all duration-150 hover:bg-[#253C2A] hover:shadow-md active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none"
          >
            {isGenerating ? (
              <>
                <SpinnerCircle />
                Generating...
              </>
            ) : (
              <>
                <SparkleIcon className="h-4 w-4" />
                {format === "video" ? "Write Copy & Create Video" : "Generate Ad Copy"}
              </>
            )}
          </button>
          {!brief.trim() && <p className="-mt-2 text-center text-xs text-[#8A897E]">Describe your product or offer above to start.</p>}
        </form>
      </div>

      <div className="rounded-[24px] border border-[#E7E2D3] bg-white/80 p-5 shadow-[0_1px_3px_rgba(60,50,30,0.04)] sm:p-6">
        <h2 className="flex items-center gap-1.5 text-lg font-semibold text-[#2A2A25]">
          Your AI Advertising Workflow
          <SparkleIcon className="h-3.5 w-3.5 text-[#D9793F]" />
        </h2>
        <p className="mt-1 text-sm text-[#8A897E]">
          AI handles the research, strategy and copy so you can focus on growth.
        </p>

        <div className="relative mt-5 flex flex-col gap-5">
          <div className="absolute bottom-4 left-[19px] top-4 w-px bg-[#E7E2D3]" />
          {WORKFLOW_STEPS.map((step, i) => {
            const isDone = isGenerating ? i < stepIndex : false;
            const isActive = isGenerating && i === stepIndex;
            const StepIcon = step.Icon;
            return (
              <div key={step.key} className="relative flex items-center gap-3">
                <div className="z-10 flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-full border border-[#E7E2D3] bg-white">
                  <StepIcon />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#2A2A25]">
                    {i + 1}. {step.label}
                  </p>
                  <p className="text-xs text-[#8A897E]">{step.sub}</p>
                </div>
                {isDone ? <CheckCircle /> : isActive ? <SpinnerCircle /> : <WaitingCircle />}
              </div>
            );
          })}
        </div>

        <div className="mt-5">
          <div className="mb-1 flex items-center justify-between text-xs text-[#8A897E]">
            <span>Overall Progress</span>
            <span>{overallProgress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
            <div
              className="h-full rounded-full bg-[#3E5C43] transition-all duration-500"
              style={{ width: `${overallProgress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}