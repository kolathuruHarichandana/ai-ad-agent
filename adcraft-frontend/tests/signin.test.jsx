import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authError, fakeSupabase } from "./fakeSupabase";

let supabase;

// Loads the app fresh, because some settings are read once when it starts.
async function open(path, { signedIn = false, captchaKey = "", recovering = false } = {}) {
  vi.resetModules();
  vi.stubEnv("VITE_TURNSTILE_SITE_KEY", captchaKey);
  if (recovering) sessionStorage.setItem("adcraft:passwordRecovery", "1");
  supabase = fakeSupabase({ signedIn });
  vi.doMock("../src/supabaseClient", () => ({ supabase }));
  const { default: App } = await import("../src/App");
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}
const type = async (label, text) => {
  const box = await screen.findByLabelText(label);
  await userEvent.clear(box);
  await userEvent.type(box, text);
};
const press = (name) => userEvent.click(screen.getByRole("button", { name }));
async function fillSignup(password = "Candles123", again = password) {
  await type("Full name", "Anna");
  await type("Email address", "anna@shop.com");
  await type("Password", password);
  await type("Confirm password", again);
  await press(/create account/i);
}

beforeEach(() => vi.unstubAllEnvs());

describe("sign up", () => {
  it("asks for email confirmation and doesn't let the person in yet", async () => {
    await open("/signup");
    await fillSignup();
    expect(await screen.findByText("Check your email")).toBeVisible();
    expect(supabase.auth.signUp.mock.calls[0][0]).toMatchObject({ email: "anna@shop.com", options: { data: { full_name: "Anna" }, emailRedirectTo: "http://localhost:5173/login" } });
    await press("Send it again");
    expect(await screen.findByRole("button", { name: "Sent again" })).toBeDisabled();
    expect(supabase.auth.resend.mock.calls[0][0]).toMatchObject({ type: "signup", email: "anna@shop.com" });
  });

  it.each([["short1A", "short1A", /requirements/], ["alllowercase1", "alllowercase1", /requirements/], ["Candles123", "Candles124", /don't match/]])("refuses %s / %s", async (a, b, message) => {
    await open("/signup");
    await fillSignup(a, b);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(supabase.auth.signUp).not.toHaveBeenCalled();
  });

  it("shows why the sign-up check refused an address", async () => {
    await open("/signup");
    supabase.auth.signUp = vi.fn(authError(undefined, "Temporary email addresses can't be used."));
    await fillSignup();
    expect(await screen.findByRole("alert")).toHaveTextContent("Temporary email addresses can't be used.");
  });
});

describe("log in", () => {
  async function logIn() {
    await type("Email address", "anna@shop.com");
    await type("Password", "Candles123");
    await press(/log in/i);
  }

  it("opens the dashboard", async () => {
    await open("/login");
    await logIn();
    expect((await screen.findAllByText(/Anna/)).length).toBeGreaterThan(0);
    expect(screen.queryByText("Welcome back", { selector: "h2" })).toBeNull();
  });

  it("offers a new link when the email isn't confirmed", async () => {
    await open("/login");
    supabase.auth.signInWithPassword = vi.fn(authError("email_not_confirmed"));
    await logIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("confirm your email first");
    await press("Send the confirmation email again");
    expect(await screen.findByRole("status")).toHaveTextContent("We sent a new link to anna@shop.com");
    expect(supabase.auth.resend).toHaveBeenCalledOnce();
  });

  it("doesn't offer a link for a wrong password", async () => {
    await open("/login");
    supabase.auth.signInWithPassword = vi.fn(authError("invalid_credentials"));
    await logIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't right");
    expect(screen.queryByRole("button", { name: /confirmation email/ })).toBeNull();
  });
});

describe("security check (CAPTCHA)", () => {
  it("is off without a site key", async () => {
    await open("/signup");
    await fillSignup();
    expect(supabase.auth.signUp.mock.calls[0][0].options).not.toHaveProperty("captchaToken");
    expect(document.querySelector('script[src*="turnstile"]')).toBeNull();
  });

  it("has to be answered, is sent to Supabase, and is used only once", async () => {
    await open("/signup", { captchaKey: "site-key" });
    let answer;
    window.turnstile = { render: vi.fn((_, o) => ((answer = o.callback), "w1")), reset: vi.fn(), remove: vi.fn() };
    const script = await waitFor(() => document.querySelector('script[src*="turnstile"]') ?? Promise.reject(new Error("no script")));
    script.onload();
    await waitFor(() => expect(window.turnstile.render).toHaveBeenCalledOnce());

    await fillSignup();
    expect(await screen.findByRole("alert")).toHaveTextContent("Complete the security check first.");
    expect(supabase.auth.signUp).not.toHaveBeenCalled();

    answer("captcha-answer");
    await waitFor(async () => {
      await press(/create account/i);
      expect(supabase.auth.signUp).toHaveBeenCalled();
    });
    expect(supabase.auth.signUp.mock.calls[0][0].options.captchaToken).toBe("captcha-answer");
    await screen.findByText("Check your email");
    await press("Send it again"); // the first answer is used up
    expect(await screen.findByRole("alert")).toHaveTextContent("Complete the security check first.");
    expect(supabase.auth.resend).not.toHaveBeenCalled();
  });
});

describe("passwords and protected pages", () => {
  it("answers the same whether or not the account exists", async () => {
    await open("/forgot-password");
    await type("Email address", "nobody@shop.com");
    await press("Send the link");
    expect(await screen.findByText(/If nobody@shop.com has an account/)).toBeVisible();
  });

  it("sets a new password only after the emailed link", async () => {
    await open("/reset-password", { signedIn: true });
    expect(await screen.findByText("This link doesn't work")).toBeVisible();
  });

  it("changes the password and signs out other devices", async () => {
    await open("/reset-password", { signedIn: true, recovering: true });
    await type("New password", "Candles456");
    await type("Confirm new password", "Candles456");
    await press("Save new password");
    expect(await screen.findByText("Password changed")).toBeVisible();
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: "Candles456" });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "others" });
  });

  it.each(["/dashboard", "/campaigns", "/create-ad", "/assets", "/brand-kit", "/settings"])("sends signed-out visitors from %s to log in", async (path) => {
    await open(path);
    expect(await screen.findByLabelText("Password")).toBeVisible();
  });

  it("Remember me decides where the login is kept", async () => {
    vi.resetModules();
    const { authStorage, setRememberMe } = await import("../src/lib/auth");
    setRememberMe(true);
    authStorage.setItem("k", "1");
    expect([localStorage.getItem("k"), sessionStorage.getItem("k")]).toEqual(["1", null]);
    setRememberMe(false);
    authStorage.setItem("k", "2");
    expect([localStorage.getItem("k"), sessionStorage.getItem("k")]).toEqual([null, "2"]);
    authStorage.removeItem("k");
    expect(authStorage.getItem("k")).toBeNull();
  });
});

