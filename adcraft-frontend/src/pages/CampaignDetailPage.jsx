import React from "react";
import { useParams, useNavigate, useOutletContext } from "react-router-dom";
import ResultsPage from "./ResultsPage";

export default function CampaignDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { campaigns = [], onRegenerateVariant, onRegenerateAll, onGenerateImageAd, fetchImageAssets, updateImageStatus, deleteImageAsset } =
    useOutletContext();

  const campaign = campaigns.find((c) => String(c.id) === id);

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
  };
  const formInputs = {
    brief: campaign.brief,
    platform: campaign.platform,
    niche: campaign.niche,
    focus: campaign.focus,
  };

  return (
    <ResultsPage
      result={result}
      formInputs={formInputs}
      onBack={() => navigate("/campaigns")}
      onRegenerateVariant={(args) => onRegenerateVariant({ ...args, ...formInputs })}
      onRegenerateAll={() => onRegenerateAll(formInputs)}
      onGenerateImageAd={(args) => onGenerateImageAd({ ...args, ...formInputs, campaignId: campaign.id })}
      fetchImageAssets={fetchImageAssets}
      updateImageStatus={updateImageStatus}
      deleteImageAsset={deleteImageAsset}
    />
  );
}