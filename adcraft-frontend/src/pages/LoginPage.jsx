import React, { useState } from "react";
import AuthLayout, { SparkleIcon, FeatureRow } from "../components/AuthLayout";
import { Link } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { CAPTCHA_MISSING, useCaptcha } from "../components/Captcha";
import { authMessage, emailLink, setRememberMe, resendConfirmation } from "../lib/auth";

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function EyeIcon({ off }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
      {off ? (
        <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 4.2A9.7 9.7 0 0 1 12 4c5 0 9 4 10 8-.4 1.3-1.1 2.6-2.1 3.7M6.5 6.5C4.6 7.8 3.2 9.7 2 12c1 4 5 8 10 8 1.4 0 2.7-.3 3.9-.8" />
      ) : (
        <>
          <path d="M2 12s4-8 10-8 10 8 10 8-4 8-10 8-10-8-10-8z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

function ZapIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  );
}

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M20.8 8.6c0 4.6-8.8 10.4-8.8 10.4S3.2 13.2 3.2 8.6a4.6 4.6 0 0 1 8.8-2 4.6 4.6 0 0 1 8.8 2z" />
    </svg>
  );
}

export default function LoginPage({ onLogin, onNavigateToSignup }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(""); // the address that still has to be confirmed
  const [resent, setResent] = useState(false);
  const captcha = useCaptcha();
  const [error, setError] = useState(
    emailLink.failed ? "That email link has expired or was already used. Log in, or ask for a new link." : ""
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password to log in.");
      return;
    }
    if (captcha.missing) {
      setError(CAPTCHA_MISSING);
      return;
    }
    setError("");
    setUnconfirmed("");
    setBusy(true);
    setRememberMe(remember);

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
      options: captcha.options,
    });
    captcha.reset();
    setBusy(false);

    if (authError) {
      if (authError.code === "email_not_confirmed") {
        setUnconfirmed(email.trim());
        setResent(false);
      }
      setError(authMessage(authError));
      return;
    }

    onLogin?.(data);
  }

  async function handleResend() {
    if (captcha.missing) {
      setError(CAPTCHA_MISSING);
      return;
    }
    setError("");
    setBusy(true);
    const { error: authError } = await resendConfirmation(supabase, unconfirmed, captcha.options);
    captcha.reset();
    setBusy(false);
    if (authError) setError(authMessage(authError));
    else setResent(true);
  }

  return (
    <AuthLayout
      children={{
        headline: (
          <>
            <h1 className="text-[34px] font-semibold leading-[1.15] text-[#2A2A25]">
              AI that turns
              <br />
              your content into
              <br />
              <span className="text-[#3E5C43]">powerful ads.</span>
              <SparkleIcon className="ml-1 inline h-5 w-5 -translate-y-3 text-[#D9793F]" />
            </h1>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#6B6B62]">
              Research. Strategize. Create. Review. All in one intelligent
              advertising platform built for creators.
            </p>
          </>
        ),
        features: (
          <>
            <FeatureRow
              icon={<ZapIcon />}
              title="AI-Powered Workflow"
              description="End-to-end automation from content to high-performing ads."
            />
            <FeatureRow
              icon={<ImageIcon />}
              title="Image and video ads"
              description="Professional image ads and 20-30s video ads that convert."
            />
            <FeatureRow
              icon={<HeartIcon />}
              title="Trusted by creators"
              description="Loved by content creators, brands, and entrepreneurs worldwide."
            />
          </>
        ),
        form: (
          <>
            <h2 className="text-[26px] font-semibold text-[#2A2A25]">
              Welcome back
              <SparkleIcon className="ml-1 inline h-3.5 w-3.5 -translate-y-2 text-[#D9793F]" />
            </h2>
            <p className="mt-1 text-sm text-[#8A897E]">
              Log in to your AdCraft AI account
            </p>

            <form className="mt-7 flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
                  Email address
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 focus-within:border-[#3E5C43]">
                  <span className="text-[#9B9A8E]">
                    <MailIcon />
                  </span>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full bg-transparent text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
                  Password
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 focus-within:border-[#3E5C43]">
                  <span className="text-[#9B9A8E]">
                    <LockIcon />
                  </span>
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-transparent text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[#9B9A8E] hover:text-[#3E5C43]"
                  >
                    <EyeIcon off={showPassword} />
                  </button>
                </div>
              </div>

              {captcha.field}
              {error && <p role="alert" className="text-sm text-[#B3462F]">{error}</p>}
              {unconfirmed &&
                (resent ? (
                  <p role="status" className="text-sm text-[#3E5C43]">
                    We sent a new link to {unconfirmed}. Check your spam folder too.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={busy}
                    className="self-start text-sm font-medium text-[#3E5C43] hover:underline disabled:opacity-60"
                  >
                    Send the confirmation email again
                  </button>
                ))}

              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 text-[#6B6B62]">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-[#DFDACB] accent-[#3E5C43]"
                  />
                  Remember me
                </label>
                <Link to="/forgot-password" className="font-medium text-[#3E5C43] hover:underline">
                  Forgot password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-[#2E4A34] py-3 text-[15px] font-medium text-white transition hover:bg-[#253C2A] disabled:opacity-60"
              >
                {busy ? "Logging in..." : "Log in"}
                <span aria-hidden="true">&rarr;</span>
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-[#8A897E]">
              Don't have an account?{" "}
              <button
                type="button"
                onClick={onNavigateToSignup}
                className="font-medium text-[#3E5C43] hover:underline"
              >
                Sign up
              </button>
            </p>
          </>
        ),
      }}
    />
  );
}
