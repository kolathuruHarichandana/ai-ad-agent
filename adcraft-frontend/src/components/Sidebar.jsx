import React from "react";
import { Link, useLocation } from "react-router-dom";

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

function NavIcon({ path }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={path} />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

const ICONS = {
  dashboard: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  campaigns: "M4 6h16M4 12h16M4 18h10",
  create: "M12 5v14M5 12h14",
  assets: "M4 5h16v14H4zM4 9h16",
  brandkit: "M12 2 3 7l9 5 9-5-9-5zM3 17l9 5 9-5M3 12l9 5 9-5",
  settings: "M12 8a4 4 0 100 8 4 4 0 000-8zM19 12a7 7 0 00-.14-1.4l2-1.6-2-3.4-2.4.6a7 7 0 00-2.4-1.4L13.6 3h-3.2l-.4 2.2a7 7 0 00-2.4 1.4l-2.4-.6-2 3.4 2 1.6A7 7 0 005 12a7 7 0 00.14 1.4l-2 1.6 2 3.4 2.4-.6a7 7 0 002.4 1.4l.4 2.2h3.2l.4-2.2a7 7 0 002.4-1.4l2.4.6 2-3.4-2-1.6c.09-.46.14-.93.14-1.4z",
};

const NAV_ITEMS = [
  { section: "Workspace", items: [
    { label: "Dashboard", icon: "dashboard", to: "/dashboard" },
    { label: "Campaigns", icon: "campaigns", to: "/campaigns" },
    { label: "Create Advertisement", icon: "create", to: "/create-ad" },
    { label: "Assets", icon: "assets", to: "/assets" },
  ]},
  { section: "Brand", items: [
    { label: "Brand Kit", icon: "brandkit", to: "/brand-kit" },
  ]},
  { section: "Account", items: [
    { label: "Settings", icon: "settings", to: "/settings" },
  ]},
];

function NavItem({ label, icon, to, active, onClick }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 ${
        active
          ? "bg-[#E4E9DD] text-[#2E4A34] shadow-sm"
          : "text-[#6B6B62] hover:bg-[#EFEAD9] hover:text-[#3E5C43]"
      }`}
    >
      <NavIcon path={ICONS[icon]} />
      {label}
    </Link>
  );
}

function SidebarContent({ user, onLogout, onNavClick }) {
  const location = useLocation();

  function isActive(to) {
    return location.pathname === to || location.pathname.startsWith(to + "/");
  }

  return (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="mb-8 flex items-center gap-2 px-1">
          <SunburstIcon className="h-6 w-6 text-[#D9793F]" />
          <div>
            <p className="text-[15px] font-semibold leading-tight text-[#2A2A25]">
              AdCraft <span className="text-[#3E5C43]">AI</span>
            </p>
            <p className="text-[10px] tracking-wide text-[#8A897E]">
              AI Advertising Agent
            </p>
          </div>
        </div>

        {NAV_ITEMS.map((group) => (
          <div key={group.section}>
            <p className="mb-2 mt-6 px-3 text-[11px] font-semibold uppercase tracking-wide text-[#B3B0A2] first:mt-0">
              {group.section}
            </p>
            <div className="flex flex-col gap-1">
              {group.items.map((item) => (
                <NavItem
                  key={item.to}
                  label={item.label}
                  icon={item.icon}
                  to={item.to}
                  active={isActive(item.to)}
                  onClick={onNavClick}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2.5 rounded-2xl border border-[#E4E0D2] bg-white p-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E4E9DD] text-sm font-semibold text-[#3E5C43]">
          {(user?.name || "U").charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[#2A2A25]">{user?.name || "User"}</p>
          <p className="truncate text-xs text-[#8A897E]">{user?.email || ""}</p>
        </div>
        <button
          onClick={onLogout}
          title="Log out"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#B3B0A2] hover:bg-[#F6F3E9] hover:text-[#B3462F]"
        >
          <LogoutIcon />
        </button>
      </div>
    </div>
  );
}

export default function Sidebar({ user, mobileOpen, onCloseMobile, onLogout }) {
  return (
    <>
      <aside className="hidden h-screen w-64 shrink-0 flex-col border-r border-[#E4E0D2] bg-[#FBF9F3] p-5 lg:flex">
        <SidebarContent user={user} onLogout={onLogout} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30 transition-opacity" onClick={onCloseMobile} />
          <aside className="absolute left-0 top-0 h-full w-72 animate-[slideIn_0.2s_ease-out] bg-[#FBF9F3] p-5 shadow-xl">
            <SidebarContent user={user} onLogout={onLogout} onNavClick={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  );
}