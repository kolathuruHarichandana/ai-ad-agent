import React, { useState, useEffect } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "./supabaseClient";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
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

const API_BASE_URL = "http://localhost:8000";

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
async function authedFetch(path, { method = "GET", body } = {}) {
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

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* no JSON body */
  }
  if (!response.ok) {
    const detail = payload?.detail;
    throw new Error(typeof detail === "string" ? detail : `Backend error: ${response.status}`);
  }
  return payload;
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
  const [campaignsLoading, setCampaignsLoading] = useState(false);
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
        setUser(null);
      }
    });

    return () => listener?.subscription?.unsubscribe();
  }, []);

  useEffect(() => {
    if (user?.id) fetchCampaigns();
  }, [user?.id]);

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
    const authedUser = data?.user || data;
    setUser(buildUserFromSupabase(authedUser));
    navigate("/dashboard");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUser(null);
    setLastResult(null);
    setLastFormInputs(null);
    saveLastResult(null);
    setCampaigns([]);
    navigate("/login");
  }

  async function handleGenerateAd({ brief, platform, niche, focus }) {
    let response;
    try {
      response = await fetch(`${API_BASE_URL}/generate-ad`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, platform, niche, focus }),
      });
    } catch (networkErr) {
      throw new Error("Could not reach the backend. Is it running?");
    }

    if (!response.ok) {
      throw new Error(`Backend error: ${response.status}`);
    }

    const result = await response.json();

    if (user?.id) {
      const { data: saved } = await supabase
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
      if (saved?.id) result.campaign_id = saved.id;
    }

    return result;
  }

  async function handleGenerated(result, formInputs) {
    setLastResult(result);
    setLastFormInputs(formInputs);
    saveLastResult(result, formInputs);
    await fetchCampaigns();
  }

  async function handleRegenerateVariant({ variantIndex, currentVariant, reviewFeedback, brief, platform, niche, focus }) {
    const response = await fetch(`${API_BASE_URL}/regenerate-ad`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief,
        platform,
        niche,
        focus,
        variant_index: variantIndex,
        current_variant: currentVariant,
        review_feedback: reviewFeedback,
      }),
    });

    if (!response.ok) {
      throw new Error(`Backend error: ${response.status}`);
    }

    return await response.json();
  }

  async function handleRegenerateAll(formInputs) {
    return handleGenerateAd(formInputs);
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

  const outletContext = {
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
    onGenerateImageAd: handleGenerateImageAd,
    fetchImageAssets,
    updateImageStatus,
    deleteImageAsset,
    onLogout: handleLogout,
  };

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage onLogin={handleAuthSuccess} onNavigateToSignup={() => navigate("/signup")} />} />
      <Route path="/signup" element={user ? <Navigate to="/dashboard" replace /> : <SignupPage onSignup={handleAuthSuccess} onNavigateToLogin={() => navigate("/login")} />} />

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