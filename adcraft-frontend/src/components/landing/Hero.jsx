import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { SparkleIcon, SunburstIcon } from "../AuthLayout";
import { Icon, Logo, ScoreRing, StartButton } from "./shared";

const LINKS = [
  ["Ad formats", "#formats"],
  ["Features", "#features"],
  ["How it works", "#how"],
  ["Brand Kit", "#brand"],
  ["Reviews", "#reviews"],
];

export function Nav({ user }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <header className={`sticky top-0 z-50 transition-[background,box-shadow] duration-300 ${scrolled || open ? "bg-[#FBF9F4]/90 shadow-[0_1px_0_#E4DFD2] backdrop-blur-lg" : ""}`}>
      <div className="mx-auto flex h-[76px] max-w-[1240px] items-center justify-between gap-6 px-5 sm:px-8">
        <a href="#top" aria-label="AdCraft AI, back to top">
          <Logo />
        </a>
        <nav className="hidden items-center gap-8 lg:flex" aria-label="Main">
          {LINKS.map(([label, href]) => (
            <a key={href} href={href} className="lp-navlink">
              {label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          {!user && (
            <Link to="/login" className="lp-btn lp-ghost">
              Log in
            </Link>
          )}
          <StartButton user={user}>Get started</StartButton>
        </div>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="lp-menu" aria-label={open ? "Close menu" : "Open menu"} className="grid h-11 w-11 place-items-center rounded-xl border border-[#E4DFD2] bg-white/80 lg:hidden">
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>
      {open && (
        <nav id="lp-menu" className="lp-pop absolute inset-x-0 top-full border-b border-[#E4DFD2] bg-[#FBF9F4] px-5 pb-6 pt-2 shadow-xl sm:px-8 lg:hidden" aria-label="Mobile">
          {LINKS.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="block border-b border-[#EEEADF] py-3.5 text-[1.05rem] font-medium">
              {label}
            </a>
          ))}
          <div className="mt-5 grid gap-3">
            {!user && (
              <Link to="/login" className="lp-btn lp-ghost">
                Log in
              </Link>
            )}
            <StartButton user={user}>Get started</StartButton>
          </div>
        </nav>
      )}
    </header>
  );
}

const STEPS = [
  ["Your offer", "Describe it in a sentence"],
  ["Ad copy", "Five versions to pick from"],
  ["Image or video", "Made for your copy"],
  ["AI review", "Scored and checked"],
  ["Your approval", "You have the last word"],
];

function Scene() {
  return (
    <div className="lp-stage" role="img" aria-label="Example of an ad made in AdCraft AI, with its AI review score and the steps that created it">
      <div className="lp-scene" aria-hidden>
        <div className="lp-podium" />
        <div className="lp-float lp-cube">
          <SunburstIcon className="h-[58%] w-[58%]" />
        </div>
        <div className="lp-float lp-glass lp-ad">
          <p className="mb-[0.8em] font-semibold">Example ad</p>
          <div className="relative">
            <img src="/landing/serum.webp" alt="" width="760" height="927" />
            <div className="absolute left-[6%] top-[8%]">
              <p className="serif text-[1.8em]">
                GLOW
                <br />
                NATURALLY.
              </p>
              <p className="mt-[0.8em] leading-snug">
                Nourish. Hydrate.
                <br />
                Shine every day.
              </p>
              <span className="mt-[1em] inline-block rounded-full bg-[#1C211C] px-[1.2em] py-[0.5em] text-[0.85em] font-semibold text-white">Shop now</span>
            </div>
          </div>
        </div>
        <div className="lp-float lp-glass lp-steps">
          {STEPS.map(([title, text], i) => (
            <div key={title} className="flex gap-[0.8em] pb-[1.15em]">
              <span className="grid h-[2em] w-[2em] shrink-0 place-items-center rounded-full bg-[#E3EBE0] font-semibold text-[#1F4A38]">{i + 1}</span>
              <span className="leading-tight">
                <b className="block font-semibold">{title}</b>
                <span className="text-[0.84em] text-[#596057]">{text}</span>
              </span>
            </div>
          ))}
          <div className="flex items-center gap-[0.8em]">
            <span className="grid h-[2em] w-[2em] place-items-center rounded-full bg-[#1F4A38] text-white">
              <Icon name="check" className="h-[1.2em] w-[1.2em]" />
            </span>
            <b className="font-semibold">Ready to post</b>
          </div>
        </div>
        <div className="lp-float lp-glass lp-score">
          <p className="mb-[0.7em] font-semibold">AI quality score</p>
          <div className="flex items-center gap-[1em]">
            <ScoreRing value={88} className="h-[4.2em] w-[4.2em]" textClass="text-[1.25em]" />
            <span className="leading-snug">
              <b className="block text-[1.1em] font-semibold">AI Approved</b>
              <span className="text-[0.88em] text-[#596057]">Waiting for your approval</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Hero({ user }) {
  const ref = useRef(null);
  function tilt(e) {
    if (e.pointerType !== "mouse") return;
    const b = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--rx", ((e.clientX - b.left) / b.width - 0.5) * 2);
    ref.current.style.setProperty("--ry", ((e.clientY - b.top) / b.height - 0.5) * 2);
  }
  return (
    <section ref={ref} onPointerMove={tilt} className="lp-hero -mt-[76px] pt-[76px]">
      <div className="lp-ribbon" aria-hidden />
      <span className="lp-bubble left-[51%] top-[19%] hidden h-5 w-5 lg:block" aria-hidden />
      <span className="lp-bubble right-[3%] top-[36%] h-9 w-9 [animation-delay:-4s]" aria-hidden />
      <span className="lp-bubble left-[46%] top-[62%] hidden h-3 w-3 [animation-delay:-6s] lg:block" aria-hidden />
      <div className="mx-auto grid max-w-[1240px] items-center gap-10 px-5 pb-12 pt-10 sm:px-8 lg:grid-cols-[0.82fr_1fr] lg:gap-4 lg:pb-12 lg:pt-4">
        <div className="lp-intro">
          <h1 className="serif text-[clamp(2.6rem,4.9vw,4.1rem)]">
            Turn your content into powerful ads with{" "}
            <span className="whitespace-nowrap text-[#2F6A50]">
              AI
              <SparkleIcon className="ml-1 inline h-7 w-7 -translate-y-5 text-[#C98236]" />
            </span>
          </h1>
          <p className="mt-6 max-w-[30rem] text-[1.08rem] leading-relaxed text-[#596057]">AdCraft AI writes, designs and reviews professional image ads and 20–30 second video ads, using your own clips, photos and brand.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <StartButton user={user} />
            <a href="#how" className="lp-btn lp-ghost">
              <Icon name="play" className="h-4 w-4 text-[#2F6A50]" />
              See how it works
            </a>
          </div>
          <p className="mt-8 flex items-center gap-2.5 text-[0.95rem] text-[#454B43]">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#E3EBE0] text-[#1F4A38]">
              <Icon name="check" className="h-3.5 w-3.5" />
            </span>
            The AI reviews it. You decide what's approved.
          </p>
        </div>
        <Scene />
      </div>
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-baseline justify-center gap-x-10 gap-y-3 px-5 pb-14 text-center">
        <p className="w-full text-[0.95rem] text-[#596057] sm:w-auto">Made for the places you post</p>
        {["Instagram", "TikTok", "YouTube"].map((p) => (
          <span key={p} className="text-xl font-semibold tracking-tight text-[#454B43]">
            {p}
          </span>
        ))}
      </div>
    </section>
  );
}
