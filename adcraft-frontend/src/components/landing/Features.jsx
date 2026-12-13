import React, { useRef, useState } from "react";
import { Heading, Icon, Reveal } from "./shared";

function Card({ title, text, children, className = "", delay = 0 }) {
  return (
    <Reveal delay={delay} className={className}>
      <div className="lp-card lift flex h-full flex-col overflow-hidden">
        <div className="relative grid h-64 place-items-center overflow-hidden bg-[#F3F1E9]">{children}</div>
        <div className="p-6">
          <h3 className="text-[1.15rem] font-semibold">{title}</h3>
          <p className="mt-2 leading-relaxed text-[#596057]">{text}</p>
        </div>
      </div>
    </Reveal>
  );
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A small working version of the Ad Designer's movable button.
function DragButton() {
  const box = useRef(null);
  const [pos, setPos] = useState({ x: 24, y: 72 });
  const [dragging, setDragging] = useState(false);
  function move(e) {
    if (!dragging) return;
    const b = box.current.getBoundingClientRect();
    setPos({ x: clamp(((e.clientX - b.left) / b.width) * 100, 17, 83), y: clamp(((e.clientY - b.top) / b.height) * 100, 14, 86) });
  }
  function onKey(e) {
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (!d) return;
    e.preventDefault();
    setPos((p) => ({ x: clamp(p.x + d[0], 17, 83), y: clamp(p.y + d[1], 14, 86) }));
  }
  return (
    <div ref={box} className="absolute inset-0">
      <img src="/landing/serum.webp" alt="" loading="lazy" width="760" height="927" className="h-full w-full object-cover object-[50%_52%]" draggable={false} />
      <p className="serif absolute left-5 top-5 text-2xl sm:left-6 sm:top-6 sm:text-3xl">Glow naturally.</p>
      <button
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={move}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={onKey}
        aria-label="Example button. Drag it, or move it with the arrow keys"
        className="absolute min-h-11 -translate-x-1/2 -translate-y-1/2 touch-none select-none whitespace-nowrap rounded-full bg-[#1C211C] px-6 text-sm font-semibold text-white shadow-lg ring-2 ring-white/80"
        style={{ left: `${pos.x}%`, top: `${pos.y}%`, cursor: dragging ? "grabbing" : "grab" }}
      >
        Drag me
      </button>
    </div>
  );
}

const WAVE = [34, 60, 88, 52, 76, 96, 44, 70, 90, 58, 38, 80, 64, 30];

export default function Features() {
  return (
    <section id="features">
      <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8 lg:py-28">
        <Heading title="The fiddly parts, handled">You bring the idea and the footage. AdCraft does the writing, layout and cutting, and leaves every choice open to you.</Heading>
        <div className="mt-12 grid gap-5 md:grid-cols-6">
          <Card className="md:col-span-4" title="Move things where you want them" text="Place your headline, logo and button on the image yourself. Add a link and a QR code, then download it.">
            <DragButton />
          </Card>
          <Card className="md:col-span-2" delay={90} title="Choice, not one guess" text="You get five versions of the copy, so you can pick the one that sounds like you.">
            <div className="lp-fan relative h-32 w-44">
              {["Try one step.", "Two drops. Done.", "Glow naturally."].map((h) => (
                <div key={h} className="absolute inset-0 rounded-xl border border-[#E4DFD2] bg-white p-4 shadow-md">
                  <p className="serif text-xl">{h}</p>
                  <span className="mt-4 block h-1.5 w-full rounded bg-[#E9E5DA]" />
                  <span className="mt-2 block h-1.5 w-2/3 rounded bg-[#E9E5DA]" />
                </div>
              ))}
            </div>
          </Card>
          <Card className="md:col-span-2" title="Your sound stays in" text="The original audio from your clips is kept. Lower it or mute it if you prefer.">
            <div className="lp-wave flex h-24 items-center gap-1.5" aria-hidden>
              {WAVE.map((h, i) => (
                <i key={i} style={{ height: `${h}%`, animationDelay: `${-i * 0.17}s` }} />
              ))}
            </div>
          </Card>
          <Card className="md:col-span-4" delay={90} title="Say what to change, keep what worked" text="Tell the AI what you didn't like and it makes a new version. Earlier versions stay until you delete them.">
            <div className="flex w-full max-w-lg flex-col gap-4 px-6">
              <p className="self-end rounded-2xl rounded-br-md bg-[#1F4A38] px-4 py-2.5 text-[0.95rem] text-white">Start with the group shot, use shorter captions</p>
              <div className="flex items-center gap-2.5 text-sm font-semibold">
                <span className="rounded-full border border-[#E4DFD2] bg-white px-4 py-2 text-[#596057]">v1 kept</span>
                <Icon name="arrow" className="h-4 w-4 text-[#596057]" />
                <span className="flex items-center gap-1.5 rounded-full bg-[#DCE7DA] px-4 py-2 text-[#1F4A38]">
                  <Icon name="check" className="h-4 w-4" /> v2 ready
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
