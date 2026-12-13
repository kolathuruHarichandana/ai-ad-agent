import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Field, PasswordPage, SubmitButton } from "../components/PasswordPageParts";
import { CAPTCHA_MISSING, useCaptcha } from "../components/Captcha";
import { supabase } from "../supabaseClient";
import { authMessage } from "../lib/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const captcha = useCaptcha();

  async function handleSubmit(e) {
    e.preventDefault();
    const address = email.trim();
    if (!address) {
      setError("Enter the email address you signed up with.");
      return;
    }
    if (captcha.missing) {
      setError(CAPTCHA_MISSING);
      return;
    }
    setError("");
    setBusy(true);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${window.location.origin}/reset-password`,
      ...captcha.options,
    });
    captcha.reset();
    setBusy(false);
    if (authError) setError(authMessage(authError));
    else setSentTo(address);
  }

  const backToLogin = (
    <p className="mt-6 text-center text-sm text-[#6B6B62]">
      <Link to="/login" className="font-medium text-[#3E5C43] hover:underline">
        Back to log in
      </Link>
    </p>
  );

  if (sentTo) {
    // Same answer whether or not the account exists, so nobody can check who has an account.
    return (
      <PasswordPage title="Check your email" intro={`If ${sentTo} has an account, a link to set a new password is on its way. It can take a few minutes, so check your spam folder too.`}>
        <button type="button" onClick={() => setSentTo("")} className="mt-6 w-full rounded-xl border border-[#DFDACB] bg-white py-2.5 text-sm font-medium text-[#3B3B34] hover:bg-[#F6F3E9]">
          Use a different email
        </button>
        {backToLogin}
      </PasswordPage>
    );
  }

  return (
    <PasswordPage title="Forgot your password?" intro="Enter your email and we'll send you a link to set a new one.">
      <form className="mt-7 flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
        <Field id="email" label="Email address" type="email" value={email} onChange={setEmail} placeholder="Enter your email address" autoComplete="email" />
        {captcha.field}
        {error && <p role="alert" className="text-sm text-[#B3462F]">{error}</p>}
        <SubmitButton busy={busy} busyText="Sending...">Send the link</SubmitButton>
      </form>
      {backToLogin}
    </PasswordPage>
  );
}
