import React from "react";
import { Link } from "react-router-dom";
import { Heading, Logo, Reveal, StartButton } from "./shared";

// Add REAL customer quotes here, with the person's permission. Never invent them.
// Example: { quote: "What they said", name: "Their name", role: "What they do" }
// While this list is empty, the page says plainly that there are no reviews yet.
const TESTIMONIALS = [];

export function Reviews() {
  return (
    <section id="reviews" className="bg-[#EEF1E8]">
      <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 lg:py-24">
        {TESTIMONIALS.length > 0 ? (
          <>
            <Heading title="What creators say" />
            <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {TESTIMONIALS.map((t, i) => (
                <Reveal key={t.name} delay={i * 90}>
                  <figure className="lp-card lift flex h-full flex-col justify-between p-7">
                    <blockquote className="serif text-[1.45rem]">“{t.quote}”</blockquote>
                    <figcaption className="mt-6">
                      <b className="block font-semibold">{t.name}</b>
                      <span className="text-[#596057]">{t.role}</span>
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </>
        ) : (
          <Heading title="No reviews yet, and we won't make them up" className="mx-auto text-center">
            AdCraft AI is new. This space is for real words from real creators, shared with their permission. Try it, and the first one could be yours.
          </Heading>
        )}
      </div>
    </section>
  );
}

export function FinalCta({ user }) {
  return (
    <section className="px-5 py-20 sm:px-8 lg:py-28">
      <Reveal className="mx-auto max-w-[1180px]">
        <div className="relative isolate overflow-hidden rounded-[32px] bg-[#F3EEE3] px-6 py-20 text-center sm:py-24">
          <div className="absolute inset-0 -z-10 bg-[url('/landing/ribbon.webp')] bg-cover bg-center" aria-hidden />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(closest-side,rgb(251_249_244/0.95),rgb(251_249_244/0.45))]" aria-hidden />
          <h2 className="serif mx-auto max-w-2xl text-[clamp(2.3rem,5.4vw,4rem)]">Your next ad starts with one sentence</h2>
          <p className="mx-auto mt-5 max-w-md text-[1.08rem] leading-relaxed text-[#454B43]">Make an account, describe your offer and see what comes back.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <StartButton user={user} />
            {!user && (
              <Link to="/login" className="lp-btn lp-ghost">
                Log in
              </Link>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function Footer({ user }) {
  const link = "py-2.5 text-[#454B43] underline-offset-4 hover:underline";
  return (
    <footer className="border-t border-[#E4DFD2]">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 py-12 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <Logo />
        <nav className="flex flex-wrap gap-x-7 text-[0.95rem]" aria-label="Footer">
          <a className={link} href="#formats">Ad formats</a>
          <a className={link} href="#features">Features</a>
          <a className={link} href="#how">How it works</a>
          <a className={link} href="#brand">Brand Kit</a>
          {user ? (
            <Link className={link} to="/dashboard">Dashboard</Link>
          ) : (
            <>
              <Link className={link} to="/login">Log in</Link>
              <Link className={link} to="/signup">Sign up</Link>
            </>
          )}
        </nav>
        <p className="text-sm text-[#596057]">© {new Date().getFullYear()} AdCraft AI</p>
      </div>
    </footer>
  );
}
