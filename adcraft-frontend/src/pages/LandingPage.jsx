import React, { useEffect } from "react";
import "../components/landing/landing.css";
import { Hero, Nav } from "../components/landing/Hero";
import Formats from "../components/landing/Formats";
import Features from "../components/landing/Features";
import Workflow from "../components/landing/Workflow";
import BrandReview from "../components/landing/BrandReview";
import { FinalCta, Footer, Reviews } from "../components/landing/Closing";

// Public home page. `user` is null for visitors; signed-in people get an "Open dashboard" button.
export default function LandingPage({ user }) {
  // This page is long: start the next page at its top, not halfway down.
  useEffect(() => () => window.scrollTo({ top: 0, behavior: "instant" }), []);

  return (
    <div className="lp" id="top">
      <Nav user={user} />
      <main>
        <Hero user={user} />
        <Formats />
        <Features />
        <Workflow />
        <BrandReview />
        <Reviews />
        <FinalCta user={user} />
      </main>
      <Footer user={user} />
    </div>
  );
}
