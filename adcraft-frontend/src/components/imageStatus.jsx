import React from "react";

// AI verdict and human decision are separate: AI approval never means the
// user has approved the image.
export const AI_STATUS = {
  ai_approved: { label: "AI Approved", className: "bg-[#E4E9DD] text-[#3E5C43]" },
  ai_needs_revision: { label: "AI: Needs Revision", className: "bg-[#FBE8CF] text-[#B3712F]" },
  ai_review_failed: { label: "AI Review Failed", className: "bg-[#EFEAE3] text-[#7A6F66]" },
};

export const USER_STATUS = {
  awaiting_user: { label: "Awaiting Your Approval", className: "bg-[#FBE8CF] text-[#9A5F22]" },
  user_approved: { label: "Approved by You", className: "bg-[#3E5C43] text-white" },
  changes_requested: { label: "Changes Requested", className: "bg-[#FBEEE0] text-[#B4532A]" },
  rejected: { label: "Rejected", className: "bg-[#EFEAE3] text-[#7A6F66]" },
};

export function aiStatusOf(asset) {
  if (asset?.review?.error) return "ai_review_failed";
  if (asset?.ai_status) return asset.ai_status;
  return asset?.review?.verdict === "APPROVED" ? "ai_approved" : "ai_needs_revision";
}

export function userStatusOf(asset) {
  return asset?.user_status || "awaiting_user";
}

export function StatusBadge({ kind, status }) {
  const map = kind === "ai" ? AI_STATUS : USER_STATUS;
  const s = map[status];
  if (!s) return null;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.className}`}>
      {s.label}
    </span>
  );
}

export function TrashIcon({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

export function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return "";
  }
}
