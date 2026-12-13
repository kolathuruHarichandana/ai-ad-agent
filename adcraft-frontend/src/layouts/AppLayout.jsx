import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "../components/Sidebar";

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z" fill="currentColor" />
    </svg>
  );
}

function OrganicBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#F3EEE3]">
      <div className="absolute -left-32 -top-24 h-[420px] w-[420px] rounded-full bg-white opacity-40 blur-3xl" />
      <div className="absolute right-[-8%] top-[10%] h-[380px] w-[380px] rounded-full bg-[#EDEAD8] opacity-50 blur-3xl" />
      <div className="absolute bottom-[-15%] left-[20%] h-[360px] w-[360px] rounded-full bg-[#E2E5D4] opacity-40 blur-3xl" />
      <div className="absolute bottom-[5%] right-[5%] h-[300px] w-[300px] rounded-full bg-white opacity-30 blur-3xl" />
      <SparkleIcon className="absolute right-[22%] top-[4%] h-3 w-3 text-[#D9793F]/40" />
      <SparkleIcon className="absolute right-[8%] top-[9%] h-2 w-2 text-[#D9793F]/30" />
    </div>
  );
}

export default function AppLayout({ user, onLogout, outletContext }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="relative flex h-screen w-full overflow-hidden">
      <OrganicBackground />

      <Sidebar
        user={user}
        onLogout={onLogout}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <button
        onClick={() => setMobileNavOpen(true)}
        aria-label="Open menu"
        className="fixed left-4 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E0D2] bg-white/80 text-[#3B3B34] shadow-sm lg:hidden"
      >
        <MenuIcon />
      </button>

      <main className="h-screen min-w-0 flex-1 overflow-y-auto p-5 pt-16 sm:p-8 sm:pt-16 lg:pt-8">
        <Outlet context={outletContext} />
      </main>
    </div>
  );
}