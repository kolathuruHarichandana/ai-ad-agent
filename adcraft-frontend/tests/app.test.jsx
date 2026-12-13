import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./fakeSupabase";

const COPY = { hook: "Cozy nights", body: "Hand-poured candles.", cta: "Shop now" };
const CAMPAIGN = { id: "c1", brief: "Soy candles", platform: "Instagram", copy_variants: [COPY], review: { score: 88 }, approved: true, created_at: "2026-12-01T00:00:00Z" };
let supabase;
let calls;

async function open(path, backend = {}) {
  vi.resetModules();
  supabase = fakeSupabase({ signedIn: true });
  supabase.tables.campaigns = [CAMPAIGN];
  vi.doMock("../src/supabaseClient", () => ({ supabase }));
  vi.stubGlobal("fetch", async (url, options = {}) => {
    const key = `${options.method || "GET"} ${String(url).replace("http://backend.invalid", "")}`;
    calls.push({ key, options });
    const [status, body] = backend[key] || [404, { detail: `no reply for ${key}` }];
    return new Response(typeof body === "string" || body instanceof ReadableStream ? body : JSON.stringify(body), { status });
  });
  const { default: App } = await import("../src/App");
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}
beforeEach(() => {
  calls = [];
});

describe("creating an ad", () => {
  const result = { copy_variants: [COPY], review: { score: 88, feedback: "Good" }, approved: true, revisions_used: 1 };
  async function generate(backend) {
    await open("/create-ad", { "POST /generate-ad/stream": backend });
    await userEvent.type(await screen.findByPlaceholderText(/Organic skincare serum/), "Soy candles");
    await userEvent.click(document.querySelector("form button[type=submit]"));
  }

  it("writes copy with the login token and saves the campaign", async () => {
    await generate([200, `{"step":"understand"}\n${JSON.stringify({ result })}\n`]);
    expect((await screen.findAllByText(/Cozy nights/, {}, { timeout: 8000 })).length).toBeGreaterThan(0);
    expect(calls[0].options.headers.Authorization).toBe("Bearer token-anna");
    expect(supabase.inserted).toEqual([{ name: "campaigns", row: expect.objectContaining({ user_id: "anna", brief: "Soy candles", copy_variants: [COPY] }) }]);
  }, 15000);

  it("follows the real steps, even when a line arrives in two pieces", async () => {
    let backend;
    const send = (text) => backend.enqueue(new TextEncoder().encode(text));
    await generate([200, new ReadableStream({ start: (c) => { backend = c; } })]);
    const progress = (percent) => screen.findByText(`${percent}%`);
    await progress(20);
    send('{"step":"understand"}\n{"step":"rese');
    send('arch"}\n');
    await progress(40);
    send('{"step":"reviewer"}\n');
    await progress(100);
    send('{"step":"copywriter"}\n'); // the reviewer asked for changes
    await progress(80);
    send(`${JSON.stringify({ result })}\n`);
    expect((await screen.findAllByText(/Cozy nights/, {}, { timeout: 8000 })).length).toBeGreaterThan(0);
  }, 15000);

  it.each([
    ["the AI fails", '{"step":"understand"}\n{"error":"The AI is overloaded right now."}\n', /overloaded right now/],
    ["the connection drops", '{"step":"understand"}\n', /connection to the backend was lost/],
  ])("says so and saves nothing when %s", async (_, body, message) => {
    await generate([200, body]);
    expect(await screen.findByText(message)).toBeVisible();
    expect(supabase.inserted).toEqual([]);
  }, 15000);

  it("shows the daily limit and saves nothing", async () => {
    await generate([429, { detail: "You've reached today's limit of 40 text ads." }]);
    expect(await screen.findByText(/today's limit of 40 text ads/, {}, { timeout: 8000 })).toBeVisible();
    expect(supabase.inserted).toEqual([]);
  }, 15000);
});

describe("campaigns", () => {
  it("are deleted only after confirming", async () => {
    await open("/campaigns", { "DELETE /campaigns/c1": [200, { success: true }] });
    await userEvent.click(await screen.findByRole("button", { name: /Delete campaign: Soy candles/ }));
    expect(calls).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Delete campaign" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Delete campaign: Soy candles/ })).toBeNull());
    expect(calls.map((c) => c.key)).toEqual(["DELETE /campaigns/c1"]);
  });

  it("stay in the list when deleting fails", async () => {
    await open("/campaigns", { "DELETE /campaigns/c1": [502, { detail: "Couldn't delete the image file." }] });
    await userEvent.click(await screen.findByRole("button", { name: /Delete campaign: Soy candles/ }));
    await userEvent.click(screen.getByRole("button", { name: "Delete campaign" }));
    expect(await screen.findByText(/Couldn't delete the image file/)).toBeVisible();
    expect(screen.getByRole("button", { name: /Delete campaign: Soy candles/ })).toBeInTheDocument();
  });
});

describe("settings", () => {
  it("shows today's usage", async () => {
    await open("/settings", { "GET /usage": [200, { enabled: true, resets_in: "3 hours", items: [{ kind: "text", label: "text ads", used: 40, limit: 40 }] }] });
    expect(await screen.findByText("40 of 40")).toBeVisible();
    expect(screen.getByText(/Resets in 3 hours/)).toBeVisible();
  });
});

describe("image review", () => {
  const asset = { id: "i1", version: 1, image_url: "https://test.invalid/i.jpg", user_status: "awaiting_user", created_at: "2026-12-01T00:00:00Z" };
  async function show(extra, onStatus = vi.fn(async () => {})) {
    vi.resetModules();
    vi.doMock("../src/supabaseClient", () => ({ supabase: fakeSupabase() }));
    const { default: ImageAdReview } = await import("../src/components/ImageAdReview");
    render(
      <MemoryRouter>
        <ImageAdReview versions={[{ ...asset, ...extra }]} copy={COPY} onImprove={vi.fn()} onStatus={onStatus} onDelete={vi.fn()} />
      </MemoryRouter>
    );
    return onStatus;
  }

  it("says when the AI review failed, instead of showing a score", async () => {
    await show({ ai_status: null, review: { verdict: null, error: "The AI reviewer couldn't be reached.", suggestions: [] } });
    expect(screen.getAllByText("AI Review Failed")[0]).toBeVisible();
    expect(screen.queryByText("AI Approved")).toBeNull();
  });

  it("keeps the AI's approval apart from yours", async () => {
    const onStatus = await show({ ai_status: "ai_approved", review: { verdict: "APPROVED", score: 90 } });
    expect(screen.getAllByText("AI Approved")[0]).toBeVisible();
    expect(screen.getAllByText("Awaiting Your Approval")[0]).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Yes, Approve Image/ }));
    expect(onStatus.mock.calls[0]).toContain("user_approved");
  });
});

describe("video file checks", () => {
  const file = (name, type, size) => Object.defineProperty(new File(["x"], name, { type }), "size", { value: size });
  it.each([
    [file("a.exe", "application/x-msdownload", 10), /Not a supported file/],
    [file("a.mp4", "video/mp4", 0), /empty/],
    [file("a.mp4", "video/mp4", 101 * 1024 * 1024), /100 MB for videos/],
    [file("a.png", "image/png", 51 * 1024 * 1024), /50 MB for photos/],
  ])("refuses bad file %#", async (f, message) => {
    vi.resetModules();
    vi.doMock("../src/supabaseClient", () => ({ supabase: fakeSupabase() }));
    const { inspectFile } = await import("../src/lib/videoAds");
    expect(await inspectFile(f)).toMatchObject({ ok: false, error: expect.stringMatching(message) });
  });
});
