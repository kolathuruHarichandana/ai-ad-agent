import React from "react";
import { useParams, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import ResultsPage from "./ResultsPage";

export default function CampaignDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { campaigns = [], campaignsLoading, campaignsError, onRegenerateVariant, onRegenerateAll, onGenerateImageAd, fetchImageAssets, updateImageStatus, deleteImageAsset } =
    useOutletContext();

  const campaign = campaigns.find((c) => String(c.id) === id);

  if (!campaign && campaignsLoading) return <p className="text-sm text-[#8A897E]">Loading campaign...</p>;
  if (!campaign && campaignsError) return <p className="text-sm text-[#9C5A2E]">Couldn't load this campaign. Please refresh and try again.</p>;
  if (!campaign) {
    return (
      <div className="text-sm text-[#8A897E]">
        Campaign not found.{" "}
        <button onClick={() => navigate("/campaigns")} className="font-medium text-[#3E5C43] hover:underline">
          Back to Campaigns
        </button>
      </div>
    );
  }

  const result = {
    copy_variants: campaign.copy_variants,
    review: campaign.review,
    approved: campaign.approved,
    revisions_used: campaign.revisions_used,
    campaign_id: campaign.id,
    regenerated: !!location.state?.regenerated,
  };
  const formInputs = {
    brief: campaign.brief,
    platform: campaign.platform,
    niche: campaign.niche,
    focus: campaign.focus,
  };

  // The new copy is a new campaign, so open it.
  async function regenerateAll() {
    const next = await onRegenerateAll(formInputs);
    navigate(next.campaign_id != null ? `/campaigns/${next.campaign_id}` : "/results", { state: { regenerated: true } });
  }

  return (
    <ResultsPage
      key={campaign.id}
      result={result}
      formInputs={formInputs}
      onBack={() => navigate("/campaigns")}
      onRegenerateVariant={(args) => onRegenerateVariant({ ...args, ...formInputs, campaignId: campaign.id })}
      onRegenerateAll={regenerateAll}
      onGenerateImageAd={(args) => onGenerateImageAd({ ...args, ...formInputs, campaignId: campaign.id })}
      fetchImageAssets={fetchImageAssets}
      updateImageStatus={updateImageStatus}
      deleteImageAsset={deleteImageAsset}
    />
  );
}