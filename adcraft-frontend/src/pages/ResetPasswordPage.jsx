import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Field, PasswordPage, SubmitButton } from "../components/PasswordPageParts";
import { supabase } from "../supabaseClient";
import { authMessage, endRecovery, isRecovering, passwordChecks } from "../lib/auth";

// Opened from the emailed link, which signs the person in for this one job.
export default function ResetPasswordPage({ user, checkingSession }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const checks = passwordChecks(password);
    if (!checks.length || !checks.number || !checks.upper) {
      setError("Use at least 8 characters, with a number and an uppercase letter.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setError("");
    setBusy(true);
    const { error: authError } = await supabase.auth.updateUser({ password });
    if (authError) {
      setBusy(false);
      setError(authMessage(authError));
      return;
    }
    // Anyone else still signed in with the old password is signed out.
    await supabase.auth.signOut({ scope: "others" });
    endRecovery();
    setBusy(false);
    setDone(true);
  }

  if (done) {
    return (
      <PasswordPage title="Password changed" intro="Use your new password next time you log in. Your other devices have been signed out.">
        <button type="button" onClick={() => navigate("/dashboard")} className="mt-6 w-full rounded-xl bg-[#2E4A34] py-3 text-[15px] font-medium text-white hover:bg-[#253C2A]">
          Go to your dashboard
        </button>
      </PasswordPage>
    );
  }

  if (checkingSession) return <PasswordPage title="Set a new password" intro="Checking your link..." />;

  if (!user || !isRecovering()) {
    return (
      <PasswordPage title="This link doesn't work" intro="It may have expired or already been used. Ask for a new one and open it straight away.">
        <Link to="/forgot-password" className="mt-6 block w-full rounded-xl bg-[#2E4A34] py-3 text-center text-[15px] font-medium text-white hover:bg-[#253C2A]">
          Send a new link
        </Link>
      </PasswordPage>
    );
  }

  return (
    <PasswordPage title="Set a new password" intro={`For ${user.email}. Use at least 8 characters, with a number and an uppercase letter.`}>
      <form className="mt-7 flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
        <Field id="password" label="New password" type="password" value={password} onChange={setPassword} autoComplete="new-password" />
        <Field id="confirm" label="Confirm new password" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        {error && <p role="alert" className="text-sm text-[#B3462F]">{error}</p>}
        <SubmitButton busy={busy} busyText="Saving...">Save new password</SubmitButton>
      </form>
    </PasswordPage>
  );
}
