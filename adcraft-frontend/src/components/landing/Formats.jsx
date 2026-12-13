import React, { useEffect, useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { Heading, Icon, Reveal, prefersLessMotion, useOnScreen } from "./shared";

const TABS = [
  { id: "text", label: "Text ads", icon: "text", title: "Five versions of your copy", points: ["A hook, body and button text in every version", "Scored for hook strength, tone and compliance", "Regenerate one version or all of them"] },
  { id: "image", label: "Image ads", icon: "image", title: "A designed ad, not just a picture", points: ["The AI makes an image to match your copy", "Add your headline, logo, button and QR code", "Every version is kept until you delete it"] },
  { id: "video", label: "Video ads", icon: "video", title: "Your own clips, cut into an ad", points: ["Up to 5 of your clips and photos", "Animated captions over your original sound", "A closing card with your button and QR code"] },
];

const COPY = [
  { hook: "Your skin called. It wants water.", body: "A light daily serum that soaks in fast and leaves skin soft, not sticky.", cta: "Shop the serum" },
  { hook: "Ten steps? Try one.", body: "One serum, morning and night. Hydration without the crowded bathroom shelf.", cta: "Start simple" },
  { hook: "Made for busy mornings.", body: "Two drops, ten seconds, done. Then get on with your day.", cta: "Get yours" },
];

const pill = (on) => `min-h-11 rounded-full px-4 text-sm font-semibold transition-colors sm:px-5 ${on ? "bg-[#1F4A38] text-white" : "text-[#454B43] hover:bg-[#E3EBE0]"}`;

function TextPreview() {
  const [i, setI] = useState(0);
  const c = COPY[i];
  return (
    <div className="mx-auto flex h-full w-full max-w-md flex-col justify-center">
      <div className="flex self-start rounded-full bg-white p-1" role="group" aria-label="Copy versions">
        {COPY.map((x, j) => (
          <button key={x.cta} onClick={() => setI(j)} aria-pressed={i === j} className={pill(i === j)}>
            Version {j + 1}
          </button>
        ))}
      </div>
      <div key={i} className="lp-card mt-4 min-h-[290px] p-6 shadow-[0_24px_44px_-30px_rgb(52_70_56/0.5)]" aria-live="polite">
        <p className="serif lp-pop text-[2rem]">{c.hook}</p>
        <p className="lp-pop mt-4 text-[1.02rem] leading-relaxed text-[#596057]" style={{ "--d": "110ms" }}>
          {c.body}
        </p>
        <span className="lp-pop mt-6 inline-block rounded-xl bg-[#1F4A38] px-5 py-2.5 text-sm font-semibold text-white" style={{ "--d": "220ms" }}>
          {c.cta}
        </span>
      </div>
    </div>
  );
}

function ImagePreview() {
  const [designed, setDesigned] = useState(true);
  return (
    <div className="mx-auto flex h-full flex-col items-center justify-center">
      <div className="relative aspect-[4/5] w-full max-w-[350px] overflow-hidden rounded-2xl shadow-[0_30px_50px_-30px_rgb(52_70_56/0.6)]">
        <img src="/landing/serum.webp" alt="Green glass serum bottle in warm sunlight" loading="lazy" width="760" height="927" className="h-full w-full object-cover" />
        {designed && (
          <div className="absolute inset-0 flex flex-col p-6">
            <p className="serif lp-pop text-[2.2rem]">Glow naturally.</p>
            <p className="lp-pop mt-2 text-sm" style={{ "--d": "90ms" }}>
              Nourish. Hydrate.
              <br />
              Shine every day.
            </p>
            <span className="lp-pop mt-auto self-start rounded-full bg-[#1C211C] px-5 py-2.5 text-sm font-semibold text-white" style={{ "--d": "180ms" }}>
              Shop now
            </span>
          </div>
        )}
      </div>
      <div className="mt-5 flex rounded-full bg-white p-1" role="group" aria-label="Image view">
        <button onClick={() => setDesigned(false)} aria-pressed={!designed} className={pill(!designed)}>
          AI image
        </button>
        <button onClick={() => setDesigned(true)} aria-pressed={designed} className={pill(designed)}>
          Designed ad
        </button>
      </div>
    </div>
  );
}

const SCENES = [
  { img: "/landing/coffee.webp", caption: "Slow mornings start here", hook: true },
  { img: "/landing/beans.webp", caption: "Fresh beans, roasted weekly" },
  { img: "/landing/cafe.webp", caption: "Come and stay a while" },
  { end: true },
];
const SCENE_MS = 3200;

function VideoPreview() {
  const [ref, onScreen] = useOnScreen();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(prefersLessMotion);
  const running = onScreen && !paused;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setI((n) => (n + 1) % SCENES.length), SCENE_MS);
    return () => clearTimeout(t);
  }, [i, running]);
  const qr = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData("https://example.com");
    q.make();
    return q.createDataURL(5, 10);
  }, []);
  const s = SCENES[i];
  return (
    <div ref={ref} className="flex h-full flex-col items-center justify-center">
      <div className={`relative aspect-[9/16] w-full max-w-[270px] overflow-hidden rounded-[26px] border-[6px] border-[#1C211C] bg-[#1F4A38] text-white shadow-[0_30px_50px_-26px_rgb(52_70_56/0.7)] ${running ? "" : "lp-paused"}`}>
        {s.end ? (
          <div className="lp-pop flex h-full flex-col items-center justify-center gap-5 p-5 text-center">
            <p className="serif text-3xl">Corner Café</p>
            <span className="rounded-full bg-[#E2A64D] px-5 py-2.5 text-sm font-bold text-[#1C211C]">Find your table</span>
            <img src={qr} alt="Example QR code" className="w-28 rounded-lg" />
          </div>
        ) : (
          <React.Fragment key={i}>
            <img src={s.img} alt="" width="640" height="1120" className="lp-zoom h-full w-full object-cover" />
            <div className={`absolute inset-x-4 flex justify-center ${s.hook ? "top-[15%]" : "top-[66%]"}`}>
              <p className={`rounded-xl px-3.5 py-2 text-center text-[1.05rem] font-bold leading-snug ${s.hook ? "bg-[#E2A64D] text-[#1C211C]" : "bg-black/60"}`}>
                {s.caption.split(" ").map((w, n) => (
                  <React.Fragment key={n}>
                    <span className="lp-pop inline-block" style={{ "--d": `${n * 130}ms` }}>
                      {w}
                    </span>{" "}
                  </React.Fragment>
                ))}
              </p>
            </div>
          </React.Fragment>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play example" : "Pause example"} className="grid h-11 w-11 place-items-center rounded-full bg-[#1F4A38] text-white">
          <Icon name={paused ? "play" : "pause"} className="h-4 w-4" />
        </button>
        {SCENES.map((x, n) => (
          <button key={n} onClick={() => setI(n)} aria-label={x.end ? "End card" : `Scene ${n + 1}`} aria-current={n === i} className="flex h-11 w-9 items-center">
            <span className={`h-1.5 w-full rounded-full transition-colors ${n === i ? "bg-[#1F4A38]" : "bg-[#A9B9A8]"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

const PREVIEWS = { text: TextPreview, image: ImagePreview, video: VideoPreview };

export default function Formats() {
  const [tab, setTab] = useState("image");
  const t = TABS.find((x) => x.id === tab);
  const Preview = PREVIEWS[tab];
  function onKey(e) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(t) + step + TABS.length) % TABS.length].id;
    setTab(next);
    document.getElementById(`lp-tab-${next}`)?.focus();
  }
  return (
    <section id="formats" className="bg-[#EEF1E8]">
      <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 lg:py-28">
        <Heading title="One idea, three kinds of ad">Try the previews. These are examples for made-up brands, showing what you can build.</Heading>
        <div className="mt-12 grid items-center gap-10 lg:grid-cols-[0.8fr_1fr] lg:gap-16">
          <Reveal>
            <div role="tablist" aria-label="Ad formats" onKeyDown={onKey} className="flex gap-1 border-b border-[#CFD8CB]">
              {TABS.map((x) => (
                <button key={x.id} id={`lp-tab-${x.id}`} role="tab" aria-selected={x.id === tab} aria-controls="lp-format" tabIndex={x.id === tab ? 0 : -1} onClick={() => setTab(x.id)} className={`-mb-px flex min-h-12 items-center gap-2 whitespace-nowrap border-b-2 px-2.5 text-[0.95rem] font-semibold transition-colors sm:px-4 ${x.id === tab ? "border-[#1F4A38] text-[#1F4A38]" : "border-transparent text-[#596057] hover:text-[#1C211C]"}`}>
                  <Icon name={x.icon} className="hidden h-4.5 w-4.5 sm:block" />
                  {x.label}
                </button>
              ))}
            </div>
            <div key={tab} className="lp-pop pt-8 lg:min-h-[260px]">
              <h3 className="serif text-[1.9rem]">{t.title}</h3>
              <ul className="mt-5 grid gap-3.5">
                {t.points.map((p) => (
                  <li key={p} className="flex gap-3 text-[1.02rem] text-[#454B43]">
                    <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-[#2F6A50]" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <div id="lp-format" role="tabpanel" aria-labelledby={`lp-tab-${tab}`} className="rounded-[28px] bg-[linear-gradient(150deg,#DFE8DB,#F6EFE1)] p-5 sm:p-8 lg:h-[630px]">
              <Preview />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
