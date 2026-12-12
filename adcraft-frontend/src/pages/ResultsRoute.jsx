import React from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import ResultsPage from "./ResultsPage";

export default function ResultsRoute() {
  const navigate = useNavigate();
  const {
    lastResult,
    lastFormInputs,
    onRegenerateVariant,
    onRegenerateAll,
    onGenerateImageAd,
    fetchImageAssets,
    updateImageStatus,
    deleteImageAsset,
  } = useOutletContext();

  return (
    <ResultsPage
      result={lastResult}
      formInputs={lastFormInputs}
      onBack={() => navigate("/dashboard")}
      onRegenerateVariant={(args) => onRegenerateVariant({ ...args, ...lastFormInputs })}
      onRegenerateAll={() => onRegenerateAll(lastFormInputs)}
      onGenerateImageAd={(args) =>
        onGenerateImageAd({ ...args, ...lastFormInputs, campaignId: lastResult?.campaign_id })
      }
      fetchImageAssets={fetchImageAssets}
      updateImageStatus={updateImageStatus}
      deleteImageAsset={deleteImageAsset}
    />
  );
}
