import React, { useState, useEffect } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "./supabaseClient";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import { emailLink } from "./lib/auth";
import DashboardPage from "./pages/DashboardPage";
import CreateAdPage from "./pages/CreateAdPage";
import ResultsRoute from "./pages/ResultsRoute";
import CampaignsPage from "./pages/CampaignsPage";
import CampaignDetailPage from "./pages/CampaignDetailPage";
import AssetsPage from "./pages/AssetsPage";
import BrandKitPage from "./pages/BrandKitPage";
import SettingsPage from "./pages/SettingsPage";
import AppLayout from "./layouts/AppLayout";
import ProtectedRoute from "./components/ProtectedRoute";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

// Keep the last generated result across a page refresh (per browser tab).
const LAST_RESULT_KEY = "adcraft:lastResult";
function loadLastResult() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(LAST_RESULT_KEY) || "null");
    return saved && saved.result ? saved : { result: null, formInputs: null };
  } catch {
    return { result: null, formInputs: null };
  }
}
function saveLastResult(result, formInputs) {
  try {
    if (result) sessionStorage.setItem(LAST_RESULT_KEY, JSON.stringify({ result, formInputs }));
    else sessionStorage.removeItem(LAST_RESULT_KEY);
  } catch {
    /* storage unavailable: results just won't survive a refresh */
  }
}

// Calls a backend endpoint with the user's Supabase login token, so the
// backend can verify who is asking. Throws an Error with the server's message.
// With onStep, the answer is read line by line and onStep hears each step as it really starts.
async function authedFetch(path, { method = "GET", body, onStep } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("You are not signed in. Please sign in again.");

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Could not reach the backend. Is it running?");
  }

  if (onStep && response.ok) return readSteps(response, onStep);

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* no JSON body */
  }
  if (!response.ok) {
    const detail = payload?.detail;
    // Rejected form fields arrive as a list of { loc, msg }.
    const fieldErrors = Array.isArray(detail) ? detail.map((d) => `${d.loc?.at(-1)}: ${String(d.msg).replace(/^Value error, /, "")}`).join(" ") : "";
    throw new Error(typeof detail === "string" ? detail : fieldErrors || `Backend error: ${response.status}`);
  }
  return payload;
}

async function readSteps(response, onStep) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read().catch(() => ({ done: true }));
    if (done) throw new Error("The connection to the backend was lost. Please try again.");
    text += decoder.decode(value, { stream: true });
    const lines = text.split("\n");
    text = lines.pop(); // may be half a line
    for (const line of lines) {
      const message = JSON.parse(line);
      if (message.error) throw new Error(message.error);
      if (message.result) return message.result;
      onStep(message.step);
    }
  }
}

function buildUserFromSupabase(authedUser) {
  return {
    id: authedUser?.id,
    name: authedUser?.user_metadata?.full_name || authedUser?.email?.split("@")[0] || "there",
    email: authedUser?.email || "",
  };
}

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [lastResult, setLastResult] = useState(() => loadLastResult().result);
  const [lastFormInputs, setLastFormInputs] = useState(() => loadLastResult().formInputs);
  const [campaigns, setCampaigns] = useState([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campaignsError, setCampaignsError] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user) {
        setUser(buildUserFromSupabase(data.session.user));
      }
      setCheckingSession(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(buildUserFromSupabase(session.user));
      } else {
        // Also runs when a session expires, so the next person in this tab can't see this user's work.
        setUser(null);
        forgetUserData();
      }
    });

    return () => listener?.subscription?.unsubscribe();
  }, []);

  // A password link always leads to the "new password" page, even if Supabase sends it to the home page.
  useEffect(() => {
    if (emailLink.recovery) navigate("/reset-password", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (user?.id) fetchCampaigns();
  }, [user?.id]);

  function forgetUserData() {
    setLastResult(null);
    setLastFormInputs(null);
    saveLastResult(null);
    setCampaigns([]);
    setCampaignsLoading(true);
  }

  async function fetchCampaigns() {
    setCampaignsLoading(true);
    setCampaignsError(null);
    const { data, error } = await supabase
      .from("campaigns")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setCampaignsError(error.message);
    } else {
      setCampaigns(data || []);
    }
    setCampaignsLoading(false);
  }

  function handleAuthSuccess(data) {
    if (!data?.session?.user) return; // only a real Supabase session counts as signed in
    setUser(buildUserFromSupabase(data.session.user));
    navigate("/dashboard");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUser(null);
    forgetUserData();
    navigate("/login");
  }

  // Adds the generated copy to the user's campaigns. Returns the row's id, or throws.
  async function saveCampaign(result, { brief, platform, niche, focus }) {
    const { data, error } = await supabase
      .from("campaigns")
      .insert({
        user_id: user.id,
        brief,
        platform,
        niche,
        focus,
        copy_variants: result.copy_variants,
        review: result.review,
        approved: result.approved,
        revisions_used: result.revisions_used,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return data.id;
  }

  async function handleGenerateAd({ brief, platform, niche, focus }, onStep) {
    // Needs the login token: writing copy costs AI quota, so it is for signed-in users only.
    const result = await authedFetch("/generate-ad/stream", { method: "POST", body: { brief, platform, niche, focus }, onStep });

    result.result_key = crypto.randomUUID();
    try {
      result.campaign_id = await saveCampaign(result, { brief, platform, niche, focus });
    } catch (err) {
      console.error("Saving the campaign failed:", err); // the results page offers to save it again
    }
    return result;
  }

  // Saves the copy on the results page when the first attempt failed.
  async function handleSaveLastResult() {
    const campaign_id = await saveCampaign(lastResult, lastFormInputs);
    await handleGenerated({ ...lastResult, campaign_id }, lastFormInputs);
  }

  async function handleGenerated(result, formInputs) {
    setLastResult(result);
    setLastFormInputs(formInputs);
    saveLastResult(result, formInputs);
    await fetchCampaigns();
  }

  async function handleRegenerateVariant({ variantIndex, currentVariant, reviewFeedback, campaignId, brief, platform, niche, focus }) {
    const response = await authedFetch("/regenerate-ad", {
      method: "POST",
      body: {
        brief,
        platform,
        niche,
        focus,
        variant_index: variantIndex,
        current_variant: currentVariant,
        review_feedback: reviewFeedback,
        campaign_id: campaignId != null ? String(campaignId) : null,
      },
    });
    if (response?.success) {
      const variant = { ...response.variant, _score: response.review?.score };
      const replaceIn = (list) => list.map((v, i) => (i === variantIndex ? variant : v));
      if (response.saved) {
        setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? { ...c, copy_variants: replaceIn(c.copy_variants) } : c)));
      }
      setLastResult((prev) => {
        if (!prev || prev.campaign_id !== campaignId) return prev;
        const next = { ...prev, copy_variants: replaceIn(prev.copy_variants) };
        saveLastResult(next, lastFormInputs);
        return next;
      });
    }
    return response;
  }

  // Writes a new set of copy as a new campaign. The old campaign, its images and videos are kept.
  async function handleRegenerateAll(formInputs) {
    const result = await handleGenerateAd(formInputs);
    result.regenerated = true;
    await handleGenerated(result, formInputs);
    return result;
  }

  async function handleDeleteCampaign(campaignId) {
    await authedFetch(`/campaigns/${campaignId}`, { method: "DELETE" });
    setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
    if (lastResult?.campaign_id === campaignId) {
      setLastResult(null);
      setLastFormInputs(null);
      saveLastResult(null);
    }
  }

  // Generates a new image version. With parentId it improves that version
  // (optionally using the user's feedback); the old version is kept.
  async function handleGenerateImageAd({ variant, variantIndex, campaignId, brief, platform, niche, parentId, userFeedback }) {
    return authedFetch("/generate-image-ad", {
      method: "POST",
      body: {
        brief,
        platform,
        niche: niche || "",
        variant,
        variant_index: variantIndex,
        campaign_id: campaignId != null ? String(campaignId) : null,
        parent_id: parentId || null,
        user_feedback: userFeedback || null,
      },
    });
  }

  async function updateImageStatus(assetId, status, feedback) {
    const res = await authedFetch(`/image-assets/${assetId}/status`, {
      method: "PATCH",
      body: { status, feedback: feedback ?? null },
    });
    return res.asset;
  }

  function fetchUsage() {
    return authedFetch("/usage");
  }

  async function deleteImageAsset(assetId) {
    return authedFetch(`/image-assets/${assetId}`, { method: "DELETE" });
  }

  async function fetchImageAssets(campaignId) {
    let query = supabase
      .from("image_assets")
      .select("*")
      .order("created_at", { ascending: false })
      .order("version", { ascending: false });
    if (campaignId != null) query = query.eq("campaign_id", String(campaignId));
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  }

  // ---- Phase 5: video ads (separate backend routes under /video-ads) ----
  const videoApi = {
    largeUploadUrl: `${API_BASE_URL}/video-ads/upload-large`,
    plan: (body) => authedFetch("/video-ads/plan", { method: "POST", body }),
    render: (body) => authedFetch("/video-ads/render", { method: "POST", body }),
    job: (jobId) => authedFetch(`/video-jobs/${jobId}`),
    setStatus: async (assetId, status, feedback) =>
      (await authedFetch(`/video-assets/${assetId}/status`, { method: "PATCH", body: { status, feedback: feedback ?? null } })).asset,
    remove: (assetId) => authedFetch(`/video-assets/${assetId}`, { method: "DELETE" }),
    list: async (campaignId) => {
      let query = supabase.from("video_assets").select("*").order("created_at", { ascending: false }).order("version", { ascending: false });
      if (campaignId != null) query = query.eq("campaign_id", String(campaignId));
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return data || [];
    },
  };

  const outletContext = {
    videoApi,
    user,
    campaigns,
    campaignsLoading,
    campaignsError,
    lastResult,
    lastFormInputs,
    onGenerate: handleGenerateAd,
    onGenerated: handleGenerated,
    onRegenerateVariant: handleRegenerateVariant,
    onRegenerateAll: handleRegenerateAll,
    onSaveLastResult: handleSaveLastResult,
    onDeleteCampaign: handleDeleteCampaign,
    onGenerateImageAd: handleGenerateImageAd,
    fetchImageAssets,
    updateImageStatus,
    deleteImageAsset,
    fetchUsage,
    onLogout: handleLogout,
  };

  return (
    <Routes>
      <Route path="/" element={<LandingPage user={user} />} />
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage onLogin={handleAuthSuccess} onNavigateToSignup={() => navigate("/signup")} />} />
      <Route path="/signup" element={user ? <Navigate to="/dashboard" replace /> : <SignupPage onSignup={handleAuthSuccess} onNavigateToLogin={() => navigate("/login")} />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage user={user} checkingSession={checkingSession} />} />

      <Route element={<ProtectedRoute user={user} checkingSession={checkingSession} />}>
        <Route element={<AppLayout user={user} onLogout={handleLogout} outletContext={outletContext} />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/campaigns" element={<CampaignsPage />} />
          <Route path="/campaigns/:id" element={<CampaignDetailPage />} />
          <Route path="/create-ad" element={<CreateAdPage />} />
          <Route path="/results" element={<ResultsRoute />} />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/brand-kit" element={<BrandKitPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to={user ? "/dashboard" : "/login"} replace />} />
    </Routes>
  );
}