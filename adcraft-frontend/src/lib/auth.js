// Sign-in helpers shared by the login, sign-up and password pages.

const SESSION_ONLY = "adcraft:sessionOnly";
const RECOVERY = "adcraft:passwordRecovery";

// "Remember me": ticked keeps the login in localStorage (survives closing the browser),
// unticked keeps it in sessionStorage (gone when the tab or browser closes).
export function setRememberMe(remember) {
  if (remember) sessionStorage.removeItem(SESSION_ONLY);
  else sessionStorage.setItem(SESSION_ONLY, "1");
}

export const authStorage = {
  getItem: (key) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem: (key, value) => {
    const sessionOnly = sessionStorage.getItem(SESSION_ONLY) === "1";
    (sessionOnly ? localStorage : sessionStorage).removeItem(key); // never leave a second copy behind
    (sessionOnly ? sessionStorage : localStorage).setItem(key, value);
  },
  removeItem: (key) => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};

// What an email link told us. Must be read before the Supabase client starts,
// because the client clears it from the address bar.
function readEmailLink() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const failed = Boolean(hash.get("error_code") || hash.get("error"));
  const recovery = hash.get("type") === "recovery" && !failed;
  if (recovery) sessionStorage.setItem(RECOVERY, "1");
  return { failed, recovery };
}
export const emailLink = readEmailLink();

// A new password may only be set by someone who arrived through the emailed link.
export const isRecovering = () => sessionStorage.getItem(RECOVERY) === "1";
export const endRecovery = () => sessionStorage.removeItem(RECOVERY);

export function passwordChecks(password) {
  return {
    length: password.length >= 8,
    number: /\d/.test(password),
    upper: /[A-Z]/.test(password),
  };
}

// Sends the "confirm your email" link again. Used by the sign-up and login pages.
export function resendConfirmation(supabase, email, options = {}) {
  return supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/login`, ...options } });
}

const MESSAGES = {
  invalid_credentials: "That email or password isn't right. Please try again.",
  email_not_confirmed: "Please confirm your email first. Open the link we sent you, then log in.",
  user_already_exists: "An account with this email already exists. Try logging in instead.",
  email_address_invalid: "That email address isn't valid.",
  email_address_not_authorized: "We can't send email to this address yet. Please contact support.",
  over_email_send_rate_limit: "Too many emails were requested. Please wait a while and try again.",
  over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
  captcha_failed: "The security check didn't work. Please try it again.",
  weak_password: "That password is too easy to guess. Please choose a stronger one.",
  same_password: "Choose a password you haven't used for this account.",
};

export function authMessage(error) {
  if (error?.name === "AuthRetryableFetchError") return "Could not reach the server. Check your connection and try again.";
  return MESSAGES[error?.code] || error?.message || "Something went wrong. Please try again.";
}
