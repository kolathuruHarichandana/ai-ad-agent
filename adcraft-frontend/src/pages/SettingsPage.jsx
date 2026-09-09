import React from "react";
import { useOutletContext } from "react-router-dom";

export default function SettingsPage() {
  const { user, onLogout } = useOutletContext();

  return (
    <div>
      <h1 className="text-xl font-semibold text-[#2A2A25] sm:text-2xl">Settings</h1>
      <p className="mt-1 text-sm text-[#8A897E]">Your account information.</p>

      <div className="mt-6 max-w-md rounded-[24px] border border-[#E7E2D3] bg-white/80 p-6 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E4E9DD] text-lg font-semibold text-[#3E5C43]">
            {(user?.name || "U").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-medium text-[#2A2A25]">{user?.name}</p>
            <p className="text-sm text-[#8A897E]">{user?.email}</p>
          </div>
        </div>

        <div className="mt-6 border-t border-[#EDE8D9] pt-6">
          <button
            onClick={onLogout}
            className="w-full rounded-xl border border-[#DFDACB] bg-white py-2.5 text-sm font-medium text-[#B3462F] transition hover:bg-[#FBEEE0]"
          >
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}