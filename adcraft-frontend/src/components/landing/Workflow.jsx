import React, { useEffect, useState } from "react";
import { Heading, Icon, ScoreRing, prefersLessMotion, useOnScreen } from "./shared";

const STEPS = [
  {
    title: "Describe your offer",
    text: "A sentence or two about what you sell, who it's for and where you'll post it.",
    view: (
      <div className="lp-card w-full p-5">
        <p className="text-sm font-semibold">What are you advertising?</p>
        <p className="mt-3 min-h-24 rounded-xl border border-[#E4DFD2] bg-[#FBF9F4] p-3.5 text-[#454B43]">A light daily serum for dry skin. Launching with 10% off.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="rounded-lg bg-[#DCE7DA] px-3 py-1.5 font-semibold text-[#1F4A38]">Instagram</span>
          <span className="rounded-lg bg-[#F3F1E9] px-3 py-1.5">TikTok</span>
          <span className="rounded-lg bg-[#F3F1E9] px-3 py-1.5">YouTube</span>
        </div>
      </div>
    ),
  },
  {
    title: "Pick your copy",
    text: "The AI writes five versions. Use the one you like, or regenerate any you don't.",
    view: (
      <div className="grid w-full gap-3">
        {["Your skin called. It wants water.", "Ten steps? Try one.", "Made for busy mornings."].map((h, i) => (
          <div key={h} className={`lp-card lp-pop flex items-center gap-4 p-4 ${i === 1 ? "chosen" : ""}`} style={{ "--d": `${i * 110}ms` }}>
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${i === 1 ? "bg-[#1F4A38] text-white" : "border border-[#D5D0C2]"}`}>{i === 1 && <Icon name="check" className="h-3.5 w-3.5" />}</span>
            <span className="grow">
              <b className="serif mb-2.5 block text-xl">{h}</b>
              <span className="block h-2 w-4/5 rounded bg-[#E9E5DA]" />
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Make the image or video",
    text: "Generate an image to match, or upload your clips and let the AI plan the scenes. You can reorder and edit every one.",
    view: (
      <div className="lp-card w-full p-5">
        <div className="grid grid-cols-3 gap-2.5">
          {["coffee", "beans", "cafe"].map((n, i) => (
            <img key={n} src={`/landing/${n}.webp`} alt="" width="640" height="1120" className="lp-pop aspect-[9/14] w-full rounded-xl object-cover" style={{ "--d": `${i * 120}ms` }} />
          ))}
        </div>
        <div className="mt-4 flex h-3 gap-1">
          <span className="w-[26%] rounded bg-[#2F6A50]" />
          <span className="w-[34%] rounded bg-[#8FB39D]" />
          <span className="w-[25%] rounded bg-[#C3D6C6]" />
          <span className="grow rounded bg-[#E2A64D]" />
        </div>
        <p className="mt-2 text-sm text-[#596057]">Three scenes and an end card</p>
      </div>
    ),
  },
  {
    title: "Get an AI review",
    text: "The AI checks the finished ad, scores it and suggests what to fix. It gives its reasons, not just a number.",
    view: (
      <div className="lp-card w-full p-5">
        <div className="flex items-center gap-4">
          <ScoreRing value={82} className="h-16 w-16" textClass="text-lg" />
          <p className="text-lg font-semibold">AI Approved</p>
        </div>
        <p className="mt-4 rounded-xl bg-[#F3F1E9] p-3.5 leading-relaxed text-[#454B43]">“Strong opening shot and easy captions. The second scene could be a little shorter.”</p>
      </div>
    ),
  },
  {
    title: "Approve and download",
    text: "Approve it, ask for changes or reject it. Every version is saved in your Assets, ready to download.",
    view: (
      <div className="lp-card w-full p-5">
        <p className="text-lg font-semibold">Are you happy with this advertisement?</p>
        <div className="mt-4 flex flex-wrap gap-2.5 text-sm font-semibold">
          <span className="rounded-xl bg-[#1F4A38] px-4 py-2.5 text-white">Yes, approve</span>
          <span className="rounded-xl border border-[#D5D0C2] px-4 py-2.5">No, improve it</span>
        </div>
      </div>
    ),
  },
];

export default function Workflow() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(() => !prefersLessMotion()); // stops as soon as the visitor picks a step
  const [ref, onScreen] = useOnScreen();
  useEffect(() => {
    if (!auto || !onScreen) return;
    const t = setTimeout(() => setI((n) => (n + 1) % STEPS.length), 4200);
    return () => clearTimeout(t);
  }, [i, auto, onScreen]);
  const pick = (n) => {
    setAuto(false);
    setI(n);
  };
  return (
    <section id="how" className="bg-[#173B2C] text-white">
      <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 lg:py-28">
        <Heading title="From a sentence to a finished ad" />
        <div ref={ref} className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-16">
          <ol className="lg:min-h-[500px]">
            {STEPS.map((s, n) => (
              <li key={s.title} className="border-t border-white/15 last:border-b">
                <button onClick={() => pick(n)} aria-expanded={n === i} className="flex min-h-16 w-full items-center gap-5 py-4 text-left">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold transition-colors ${n === i ? "bg-[#E2A64D] text-[#1C211C]" : "bg-white/10"}`}>{n + 1}</span>
                  <span className={`serif text-[1.55rem] transition-opacity ${n === i ? "" : "opacity-75"}`}>{s.title}</span>
                </button>
                <div className={`grid transition-[grid-template-rows] duration-300 ${n === i ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                  <div className="overflow-hidden pl-14 leading-relaxed text-[#CFDDD3]" aria-hidden={n !== i}>
                    <p className="pb-5">{s.text}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <div className="grid min-h-[440px] place-items-center rounded-[28px] bg-[linear-gradient(150deg,#DFE8DB,#F6EFE1)] p-5 text-[#1C211C] sm:p-10">
            <div key={i} className="lp-pop grid w-full max-w-md place-items-center">
              {STEPS[i].view}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
