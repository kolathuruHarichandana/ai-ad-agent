import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import ResultsPage from "./ResultsPage";

export default function ResultsRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  // Set when "Video Ad" was chosen on the create form. Cleared so a refresh doesn't reopen the studio.
  const [openVideo] = useState(() => !!location.state?.openVideo);
  useEffect(() => {
    if (location.state?.openVideo) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const {
    lastResult,
    lastFormInputs,
    onRegenerateVariant,
    onRegenerateAll,
    onSaveLastResult,
    onGenerateImageAd,
    fetchImageAssets,
    updateImageStatus,
    deleteImageAsset,
  } = useOutletContext();

  return (
    <ResultsPage
      key={lastResult?.result_key}
      result={lastResult}
      formInputs={lastFormInputs}
      openVideo={openVideo}
      onSave={lastResult && lastResult.campaign_id == null ? onSaveLastResult : undefined}
      onBack={() => navigate("/dashboard")}
      onRegenerateVariant={(args) => onRegenerateVariant({ ...args, ...lastFormInputs, campaignId: lastResult?.campaign_id })}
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
