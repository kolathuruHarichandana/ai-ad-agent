import React, { useState } from "react";
import { Heading, Reveal, ScoreRing, useSeen } from "./shared";

const BRANDS = [
  { name: "Lumi Skin", font: "Playfair Display", main: "#1F4A38", accent: "#E2A64D", line: "Glow naturally." },
  { name: "PEAK STUDIO", font: "Bebas Neue", main: "#232A5C", accent: "#FF7A59", line: "Show up stronger" },
  { name: "Petal & Co", font: "Poppins", main: "#7A2E4D", accent: "#F7B7C5", line: "Flowers, just because" },
];

// [label, version 1, version 2]
const SCORES = [
  ["Hook", 70, 86],
  ["Caption readability", 78, 90],
  ["Pacing", 74, 85],
  ["Brand match", 81, 90],
  ["Clear next step", 85, 92],
];

function Review() {
  const [ref, seen] = useSeen(0.4);
  const [v, setV] = useState(1);
  const score = v === 1 ? 75 : 86;
  return (
    <div ref={ref} className="lp-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <ScoreRing value={seen ? score : 0} className="h-16 w-16" textClass="text-lg" />
          <p>
            <b className="block font-semibold">{v === 1 ? "Needs revision" : "AI Approved"}</b>
            <span className="whitespace-nowrap text-sm text-[#596057]">Example review</span>
          </p>
        </div>
        <div className="flex rounded-full bg-[#F3F1E9] p-1" role="group" aria-label="Ad version">
          {[1, 2].map((n) => (
            <button key={n} onClick={() => setV(n)} aria-pressed={v === n} className={`min-h-11 min-w-12 rounded-full px-3 text-sm font-semibold transition-colors ${v === n ? "bg-[#1F4A38] text-white" : "text-[#454B43]"}`}>
              v{n}
            </button>
          ))}
        </div>
      </div>
      <dl className="mt-7 grid gap-4">
        {SCORES.map(([label, first, second]) => {
          const value = v === 1 ? first : second;
          return (
            <div key={label}>
              <div className="flex justify-between text-[0.95rem]">
                <dt>{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
              <dd className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#EEEADF]" aria-hidden>
                <div className={`h-full origin-left rounded-full transition-transform duration-1000 ${value >= 80 ? "bg-[#2F6A50]" : "bg-[#D59B45]"}`} style={{ transform: `scaleX(${seen ? value / 100 : 0})` }} />
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-6 min-h-[4.8rem] border-t border-[#E4DFD2] pt-5 leading-relaxed text-[#596057]" aria-live="polite">
        {v === 1 ? "“The opening is slow. Start with the close-up and shorten the first caption.”" : "“The close-up grabs attention right away, and the button is easy to spot.”"}
      </p>
    </div>
  );
}

export default function BrandReview() {
  const [b, setB] = useState(BRANDS[0]);
  return (
    <section id="brand">
      <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 lg:py-28">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
          <div>
            <Heading title="Set your brand once">Save your logo, colours and font in your Brand Kit. Your image designs and videos pick them up from there. Switch between these made-up brands to see it.</Heading>
            <Reveal>
              <div className="mt-8 grid gap-3">
                {BRANDS.map((x) => (
                  <button key={x.name} onClick={() => setB(x)} aria-pressed={b === x} className={`lp-card flex min-h-16 items-center gap-4 px-5 text-left ${b === x ? "chosen" : ""}`}>
                    <span className="flex shrink-0 -space-x-2">
                      <span className="h-7 w-7 rounded-full ring-2 ring-white" style={{ background: x.main }} />
                      <span className="h-7 w-7 rounded-full ring-2 ring-white" style={{ background: x.accent }} />
                    </span>
                    <span className="grow text-lg" style={{ fontFamily: x.font }}>
                      {x.name}
                    </span>
                    <span className="text-right text-sm text-[#596057]">{x.font}</span>
                  </button>
                ))}
              </div>
            </Reveal>
          </div>
          <Reveal delay={120}>
            <div className="mx-auto flex aspect-[4/5] w-full max-w-[420px] flex-col items-center justify-between rounded-[28px] p-8 text-center text-white transition-colors duration-500 sm:p-10" style={{ background: b.main, fontFamily: b.font }}>
              <p className="text-lg">{b.name}</p>
              <p key={b.name} className="lp-pop text-[clamp(2.4rem,8vw,3.5rem)] font-bold leading-[1.1]">
                {b.line}
              </p>
              <span className="rounded-full px-8 py-3.5 text-lg font-bold text-[#1C211C] transition-colors duration-500" style={{ background: b.accent }}>
                Shop now
              </span>
            </div>
          </Reveal>
        </div>

        <div className="mt-24 grid items-center gap-10 lg:mt-32 lg:grid-cols-2 lg:gap-20">
          <Heading className="lg:order-2" title="An honest second opinion">
            Every image and video gets an AI review. Weak ads are marked for revision, with specific suggestions. If a review can't be completed, the app says so instead of showing a made-up score.
          </Heading>
          <Reveal>
            <Review />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
