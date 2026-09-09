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
  const [lastResult, setLastResult] = useState(null);
  const [lastFormInputs, setLastFormInputs] = useState(null);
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
      await supabase.from("campaigns").insert({
        user_id: user.id,
        brief,
        platform,
        niche,
        focus,
        copy_variants: result.copy_variants,
        review: result.review,
        approved: result.approved,
        revisions_used: result.revisions_used,
      });
    }

    return result;
  }

  async function handleGenerated(result, formInputs) {
    setLastResult(result);
    setLastFormInputs(formInputs);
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