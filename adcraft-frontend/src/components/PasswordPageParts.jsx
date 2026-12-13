import React, { useState } from "react";
import AuthLayout, { SparkleIcon } from "./AuthLayout";

// Layout and form pieces for the "forgot password" and "new password" pages.
export function PasswordPage({ title, intro, children }) {
  return (
    <AuthLayout
      children={{
        headline: (
          <>
            <h1 className="text-[34px] font-semibold leading-[1.15] text-[#2A2A25]">
              Back to your ads
              <br />
              <span className="text-[#3E5C43]">in a minute.</span>
              <SparkleIcon className="ml-1 inline h-5 w-5 -translate-y-3 text-[#D9793F]" />
            </h1>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#6B6B62]">
              Your campaigns, images, videos and Brand Kit stay exactly as you left them.
            </p>
          </>
        ),
        form: (
          <>
            <h2 className="text-[26px] font-semibold text-[#2A2A25]">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#6B6B62]">{intro}</p>
            {children}
          </>
        ),
      }}
    />
  );
}

export function Field({ id, label, type = "text", value, onChange, placeholder, autoComplete }) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
        {label}
      </label>
      <div className="flex items-center gap-2 rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 focus-within:border-[#3E5C43]">
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="w-full bg-transparent text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:outline-none"
        />
        {isPassword && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="text-xs font-medium text-[#3E5C43] hover:underline">
            {show ? "Hide" : "Show"}
          </button>
        )}
      </div>
    </div>
  );
}

export function SubmitButton({ busy, busyText, children }) {
  return (
    <button type="submit" disabled={busy} className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-[#2E4A34] py-3 text-[15px] font-medium text-white transition hover:bg-[#253C2A] disabled:opacity-60">
      {busy ? busyText : children}
    </button>
  );
}
