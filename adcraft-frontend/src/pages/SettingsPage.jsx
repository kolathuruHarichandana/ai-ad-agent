import React, { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

export default function SettingsPage() {
  const { user, onLogout, fetchUsage } = useOutletContext();
  const [usage, setUsage] = useState(null);
  const [usageError, setUsageError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchUsage()
      .then((data) => !cancelled && setUsage(data))
      .catch((err) => !cancelled && setUsageError(err.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

      {usageError && <p className="mt-6 max-w-md text-sm text-[#9C5A2E]">{usageError}</p>}
      {usage?.enabled && (
        <div className="mt-6 max-w-md rounded-[24px] border border-[#E7E2D3] bg-white/80 p-6 shadow-[0_1px_3px_rgba(60,50,30,0.04)]">
          <h2 className="font-medium text-[#2A2A25]">Today's usage</h2>
          <p className="mt-0.5 text-sm text-[#8A897E]">Resets in {usage.resets_in}. Failed attempts don't count.</p>
          <div className="mt-4 flex flex-col gap-3">
            {usage.items.map(({ kind, label, used, limit }) => (
              <div key={kind}>
                <div className="flex justify-between text-sm text-[#3B3B34]">
                  <span className="first-letter:uppercase">{label}</span>
                  <span className={used >= limit ? "font-medium text-[#B3462F]" : "text-[#8A897E]"}>
                    {used} of {limit}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#EFEAD9]">
                  <div className={`h-full rounded-full ${used >= limit ? "bg-[#B3462F]" : "bg-[#3E5C43]"}`} style={{ width: `${limit ? Math.min(100, (used / limit) * 100) : 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}