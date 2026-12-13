import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { SunburstIcon } from "../AuthLayout";

const PATHS = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  play: "M8 5.5v13l10.5-6.5z",
  pause: "M8 5v14M16 5v14",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  text: "M5 6h14M5 12h14M5 18h8",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  video: "M4 6h11v12H4zM15 10.5l5-3v9l-5-3",
};

export function Icon({ name, className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={name === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <SunburstIcon className="h-8 w-8 text-[#C98236]" />
      <span className="leading-tight">
        <span className="block whitespace-nowrap text-[1.15rem] font-semibold">
          AdCraft <span className="text-[#2F6A50]">AI</span>
        </span>
        <span className="block whitespace-nowrap text-[0.72rem] text-[#596057]">AI Advertising Agent</span>
      </span>
    </span>
  );
}

// Primary call to action: sign up, or straight to the app when already signed in.
export function StartButton({ user, children = "Create your first ad" }) {
  return (
    <Link to={user ? "/dashboard" : "/signup"} className="lp-btn lp-primary">
      {user ? "Open dashboard" : children}
      <Icon name="arrow" className="arrow h-4 w-4" />
    </Link>
  );
}

const noObserver = () => typeof IntersectionObserver === "undefined";

// True once the element has scrolled into view.
export function useSeen(threshold = 0.2) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(noObserver);
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen];
}

// Whether the element is on screen right now (used to pause things nobody can see).
export function useOnScreen() {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!ref.current || noObserver()) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.3 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, on];
}

export const prefersLessMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export function Reveal({ children, delay = 0, className = "" }) {
  const [ref, seen] = useSeen(0.1);
  return (
    <div ref={ref} className={`lp-reveal ${seen ? "in" : ""} ${className}`} style={{ "--d": `${delay}ms` }}>
      {children}
    </div>
  );
}

export function Heading({ title, children, className = "", textClass = "text-[#596057]" }) {
  return (
    <Reveal className={`max-w-2xl ${className}`}>
      <h2 className="serif text-[clamp(2rem,4.4vw,3.2rem)]">{title}</h2>
      {children && <p className={`mt-4 text-[1.05rem] leading-relaxed ${textClass}`}>{children}</p>}
    </Reveal>
  );
}

export function ScoreRing({ value, className = "h-14 w-14", textClass = "text-base" }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <span className={`relative grid shrink-0 place-items-center ${className}`}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r={r} fill="none" stroke="#E3EBE0" strokeWidth="4.5" />
        <circle cx="24" cy="24" r={r} fill="none" stroke="#2F6A50" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: "stroke-dashoffset 1.1s ease" }} />
      </svg>
      <span className={`font-semibold tabular-nums ${textClass}`}>{value}</span>
    </span>
  );
}
