import React from "react";
import { Link } from "react-router-dom";

function SunburstIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M12 2 L13.2 9.5 L20 6 L14.8 11.2 L22 12 L14.8 12.8 L20 18 L13.2 14.5 L12 22 L10.8 14.5 L4 18 L9.2 12.8 L2 12 L9.2 11.2 L4 6 L10.8 9.5 Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z"
        fill="currentColor"
      />
    </svg>
  );
}

function FeatureRow({ icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E4E9DD] text-[#3E5C43]">
        {icon}
      </div>
      <div>
        <p className="text-[15px] font-medium text-[#2A2A25]">{title}</p>
        <p className="text-sm text-[#6B6B62]">{description}</p>
      </div>
    </div>
  );
}

export default function AuthLayout({ children }) {
  return (
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#F3EEE3] bg-cover bg-center p-6"
      style={{ backgroundImage: "url('/login_background.png')" }}
    >
      {/* Soft overlay so text/cards stay readable over the photo */}
      <div className="pointer-events-none absolute inset-0 bg-[#F3EEE3]/40" />

      {/* Ambient background shapes */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[-10%] h-[480px] w-[480px] rounded-full bg-[#E7E1D0] opacity-60 blur-3xl" />
        <div className="absolute right-[-10%] top-1/3 h-[420px] w-[420px] rounded-full bg-[#EDEAD8] opacity-70 blur-3xl" />
        <div className="absolute bottom-[-15%] left-1/3 h-[380px] w-[380px] rounded-full bg-[#E2E5D4] opacity-50 blur-3xl" />
      </div>

      <div className="relative z-10 grid w-full max-w-[1120px] grid-cols-1 overflow-hidden rounded-[28px] lg:grid-cols-2">
        {/* Left brand panel */}
        <div className="relative hidden flex-col justify-between p-12 lg:flex">
          <div>
            <Link to="/" className="mb-10 flex items-center gap-2" aria-label="AdCraft AI home page">
              <SunburstIcon className="h-6 w-6 text-[#D9793F]" />
              <div>
                <p className="text-[19px] font-semibold leading-tight text-[#2A2A25]">
                  AdCraft <span className="text-[#3E5C43]">AI</span>
                </p>
                <p className="text-[11px] tracking-wide text-[#8A897E]">
                  AI Advertising Agent
                </p>
              </div>
            </Link>

            {children.headline}

            <div className="mt-10 flex flex-col gap-5">{children.features}</div>
          </div>

          <div className="relative mt-10 flex h-40 items-end">
            <div className="absolute bottom-0 left-8 h-6 w-40 rounded-full bg-[#E4DCC8]" />
            <div className="absolute bottom-3 left-10 flex h-16 w-16 -rotate-6 items-center justify-center rounded-xl border border-[#D8CFB4] bg-white/40 backdrop-blur-sm">
              <SunburstIcon className="h-6 w-6 text-[#D9793F]" />
            </div>
            <div className="absolute bottom-2 left-28 flex h-16 w-16 rotate-6 items-center justify-center rounded-xl border border-[#D8CFB4] bg-white/40 backdrop-blur-sm">
              <span className="text-lg font-semibold text-[#3E5C43]">AI</span>
            </div>
            <SparkleIcon className="absolute right-6 top-2 h-4 w-4 text-[#D9793F]" />
          </div>
        </div>

        {/* Right form panel */}
        <div className="flex items-center justify-center bg-[#FBF9F3]/90 p-8 backdrop-blur-md lg:rounded-l-[28px] lg:p-14">
          <div className="w-full max-w-[380px]">
            <Link
              to="/"
              className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E4DFD0] bg-white px-4 text-sm font-medium text-[#3E5C43] transition-colors hover:bg-[#F1F3EA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E5C43]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6" />
              </svg>
              Go to home
            </Link>
            {children.form}
          </div>
        </div>
      </div>
    </div>
  );
}

export { SunburstIcon, SparkleIcon, FeatureRow };