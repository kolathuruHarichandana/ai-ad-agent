import React from "react";
import { useOutletContext } from "react-router-dom";
import CreateAdForm from "../components/CreateAdForm";

function SparkleIcon({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3 L13.5 10.5 L21 12 L13.5 13.5 L12 21 L10.5 13.5 L3 12 L10.5 10.5 Z" fill="currentColor" />
    </svg>
  );
}

export default function CreateAdPage() {
  const { onGenerate, onGenerated } = useOutletContext();

  return (
    <div>
      <h1 className="mb-1 flex items-center gap-2 text-xl font-semibold text-[#2A2A25] sm:text-2xl">
        Create Advertisement
        <SparkleIcon className="h-4 w-4 text-[#D9793F]" />
      </h1>
      <p className="mb-6 text-sm text-[#8A897E]">
        Describe your product and let AI generate ready-to-use ad copy.
      </p>
      <CreateAdForm onGenerate={onGenerate} onGenerated={onGenerated} />
    </div>
  );
}