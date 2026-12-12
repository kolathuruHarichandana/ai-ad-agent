import React, { useEffect } from "react";

// Themed confirmation dialog. Stays open while `busy`, and shows `error`
// inside the dialog so a failed action can be retried or cancelled.
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape" && !busy) onCancel?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A2A25]/40 px-4"
      onClick={() => !busy && onCancel?.()}
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md rounded-[20px] border border-[#E7E2D3] bg-[#FCFAF4] p-6 shadow-[0_12px_40px_rgba(60,50,30,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-title" className="text-base font-semibold text-[#2A2A25]">
          {title}
        </h2>
        <div className="mt-2 text-sm leading-relaxed text-[#6B6B62]">{message}</div>

        {error && (
          <p className="mt-3 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-xs text-[#9C5A2E]">{error}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-[#DFDACB] bg-white px-3.5 py-2 text-sm font-medium text-[#3B3B34] transition hover:bg-[#F6F3E9] disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            autoFocus
            className="rounded-lg bg-[#B4532A] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#9C4622] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Deleting..." : error ? "Try Again" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
