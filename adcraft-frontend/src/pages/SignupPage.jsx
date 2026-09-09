import React, { useState } from "react";
import AuthLayout, { SparkleIcon, FeatureRow } from "../components/AuthLayout";
import { supabase } from "../supabaseClient";

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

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

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4">
      <path d="M4 12.5l5 5L20 6" />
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

function LeafIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5 19c8 0 14-6 14-14-8 0-14 6-14 14z" />
      <path d="M5 19c2-4 5-7 9-9" />
    </svg>
  );
}

function passwordChecks(password) {
  return {
    length: password.length >= 8,
    number: /\d/.test(password),
    upper: /[A-Z]/.test(password),
  };
}

export default function SignupPage({ onSignup, onNavigateToLogin }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");

  const checks = passwordChecks(password);
async function handleSubmit(e) {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !password) {
      setError("Fill in your name, email, and password to continue.");
      return;
    }
    if (!checks.length || !checks.number || !checks.upper) {
      setError("Your password doesn't meet the requirements below.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }
    setError("");

    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });

    if (authError) {
      setError(authError.message);
      return;
    }

    onSignup?.(data);
  }
  return (
    <AuthLayout
      children={{
        headline: (
          <>
            <h1 className="text-[34px] font-semibold leading-[1.15] text-[#2A2A25]">
              Create amazing ads,
              <br />
              <span className="text-[#3E5C43]">faster</span> than ever.
              <SparkleIcon className="ml-1 inline h-5 w-5 -translate-y-3 text-[#D9793F]" />
            </h1>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#6B6B62]">
              Join AdCraft AI and turn your content into high-performing image
              and video ads in minutes.
            </p>
          </>
        ),
        features: (
          <>
            <FeatureRow
              icon={<ZapIcon />}
              title="AI-Powered Workflow"
              description="End-to-end advertising automation."
            />
            <FeatureRow
              icon={<ImageIcon />}
              title="Image and video ads"
              description="Professional ads optimized for every platform."
            />
            <FeatureRow
              icon={<LeafIcon />}
              title="Built for creators"
              description="Trusted by content creators and brands worldwide."
            />
          </>
        ),
        form: (
          <>
            <h2 className="text-[26px] font-semibold text-[#2A2A25]">
              Create your <span className="text-[#3E5C43]">account</span>
              <SparkleIcon className="ml-1 inline h-3.5 w-3.5 -translate-y-2 text-[#D9793F]" />
            </h2>
            <p className="mt-1 text-sm text-[#8A897E]">
              Join AdCraft AI and start creating amazing ads.
            </p>

            <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
                  Full name
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 focus-within:border-[#3E5C43]">
                  <span className="text-[#9B9A8E]">
                    <UserIcon />
                  </span>
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full bg-transparent text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:outline-none"
                  />
                </div>
              </div>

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
                    placeholder="Create a password"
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

                <div className="mt-2 flex flex-col gap-1 text-xs">
                  {[
                    { key: "length", label: "At least 8 characters" },
                    { key: "number", label: "Include a number" },
                    { key: "upper", label: "Include an uppercase letter" },
                  ].map((rule) => (
                    <div
                      key={rule.key}
                      className={`flex items-center gap-1.5 ${
                        checks[rule.key] ? "text-[#3E5C43]" : "text-[#B3B0A2]"
                      }`}
                    >
                      <CheckIcon />
                      {rule.label}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-medium text-[#3B3B34]">
                  Confirm password
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-[#DFDACB] bg-white px-3.5 py-2.5 focus-within:border-[#3E5C43]">
                  <span className="text-[#9B9A8E]">
                    <LockIcon />
                  </span>
                  <input
                    id="confirmPassword"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className="w-full bg-transparent text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Hide password" : "Show password"}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="text-[#9B9A8E] hover:text-[#3E5C43]"
                  >
                    <EyeIcon off={showConfirm} />
                  </button>
                </div>
              </div>

              {error && <p className="text-sm text-[#B3462F]">{error}</p>}

              <button
                type="submit"
                className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-[#2E4A34] py-3 text-[15px] font-medium text-white transition hover:bg-[#253C2A]"
              >
                Create account
                <span aria-hidden="true">&rarr;</span>
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-[#B3B0A2]">
              <div className="h-px flex-1 bg-[#E4E0D2]" />
              or sign up with
              <div className="h-px flex-1 bg-[#E4E0D2]" />
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => onSignup?.({ provider: "google" })}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#DFDACB] bg-white py-2.5 text-sm font-medium text-[#3B3B34] hover:bg-[#F6F3E9]"
                >
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => onSignup?.({ provider: "apple" })}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#DFDACB] bg-white py-2.5 text-sm font-medium text-[#3B3B34] hover:bg-[#F6F3E9]"
                >
                  Apple
                </button>
              </div>
              <button
                type="button"
                onClick={() => onSignup?.({ provider: "facebook" })}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#DFDACB] bg-white py-2.5 text-sm font-medium text-[#3B3B34] hover:bg-[#F6F3E9]"
              >
                Continue with Facebook
              </button>
            </div>

            <p className="mt-6 text-center text-sm text-[#8A897E]">
              Already have an account?{" "}
              <button
                type="button"
                onClick={onNavigateToLogin}
                className="font-medium text-[#3E5C43] hover:underline"
              >
                Log in
              </button>
            </p>
          </>
        ),
      }}
    />
  );
}
