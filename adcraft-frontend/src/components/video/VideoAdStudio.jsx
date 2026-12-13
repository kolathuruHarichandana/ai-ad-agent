import React, { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { fetchBrandKit } from "../../lib/brandKit";
import {
  ACCEPT,
  END_CARD_SECONDS,
  MAX_FILES,
  formatSize,
  inspectFile,
  kindOfPath,
  removeSources,
  sceneSeconds,
  signedUrl,
  uploadSource,
  waitForJob,
} from "../../lib/videoAds";

const CAPTION_STYLES = [
  ["words", "Word by word"],
  ["slide", "Slide up"],
  ["static", "No animation"],
];

const inputClass =
  "w-full rounded-xl border border-[#DFDACB] bg-white px-3 py-2 text-sm text-[#2A2A25] placeholder:text-[#B3B0A2] focus:border-[#3E5C43] focus:outline-none focus:ring-2 focus:ring-[#3E5C43]/10";

function Spinner({ className = "h-4 w-4" }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

function ProgressPanel({ title, progress, stage, note }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <Spinner className="h-8 w-8 text-[#3E5C43]" />
      <h3 className="mt-4 text-base font-semibold text-[#2A2A25]">{title}</h3>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
        <div className="h-full rounded-full bg-[#3E5C43] transition-all duration-500" style={{ width: `${Math.max(3, progress)}%` }} />
      </div>
      <p className="mt-2 text-sm text-[#6B6B62]" role="status">
        {progress}% · {stage}
      </p>
      {note && <p className="mt-4 text-xs text-[#8A897E]">{note}</p>}
    </div>
  );
}

function fmt(sec) {
  return `${Number(sec).toFixed(1)}s`;
}

// Plays one scene (start -> end) of a clip, or shows a photo.
function ScenePreview({ src, url, scene, audio }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const seek = () => {
      try {
        v.currentTime = Number(scene.start) + 0.05;
      } catch {
        /* not ready yet */
      }
    };
    if (v.readyState >= 1) seek();
    else v.addEventListener("loadedmetadata", seek, { once: true });
  }, [scene.start, url]);
  useEffect(() => {
    if (ref.current) {
      ref.current.muted = !!audio.muted;
      ref.current.volume = Math.min(1, Math.max(0, audio.volume));
    }
  }, [audio]);
  if (!url) return <div className="flex h-full w-full items-center justify-center bg-[#EFEAD9] text-[10px] text-[#8A897E]">Loading...</div>;
  if (src.kind === "image") return <img src={url} alt="" className="h-full w-full object-cover" />;
  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (playing) {
      v.pause();
      return;
    }
    v.currentTime = Number(scene.start);
    v.play().catch(() => setPlaying(false));
  }
  return (
    <div className="relative h-full w-full bg-black">
      <video
        ref={ref}
        src={url}
        preload="metadata"
        playsInline
        className="h-full w-full object-cover"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          if (e.currentTarget.currentTime >= Number(scene.end)) {
            e.currentTarget.pause();
            e.currentTarget.currentTime = Number(scene.start);
          }
        }}
      />
      <button onClick={toggle} className="absolute inset-0 flex items-center justify-center bg-black/10 text-white opacity-90 hover:bg-black/25" aria-label={playing ? "Pause scene" : "Play scene"}>
        <span className="rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold">{playing ? "❚❚" : "▶ Play"}</span>
      </button>
    </div>
  );
}

export default function VideoAdStudio({ mode = "new", copy = {}, variantIndex, campaignId, formInputs = {}, parent = null, initialFeedback = null, onClose, onCreated }) {
  const { user, videoApi } = useOutletContext();
  const [step, setStep] = useState(mode === "new" ? "upload" : mode === "improve" ? "planning" : "edit");
  const [files, setFiles] = useState([]); // upload step
  const [duration, setDuration] = useState(() => parent?.scene_plan?.target || (parent?.duration >= 25 ? 30 : 20));
  const [captionStyle, setCaptionStyle] = useState(parent?.scene_plan?.caption_style || "words");
  const [brand, setBrand] = useState({ state: "loading" });
  const [adding, setAdding] = useState(null); // name of the file being added in the edit step
  const [notes, setNotes] = useState(initialFeedback || "");
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState({ progress: 0, stage: "" });
  const [sources, setSources] = useState(() => (parent?.sources || []).map((s) => ({ ...s, kind: s.kind || kindOfPath(s.path) })));
  const [urls, setUrls] = useState({});
  const [scenes, setScenes] = useState(() => (parent?.scene_plan?.scenes || []).map((s) => ({ ...s, key: crypto.randomUUID() })));
  const [planner, setPlanner] = useState({ planner: parent?.scene_plan?.planner || null, note: "" });
  const [audio, setAudio] = useState(() => ({ muted: false, volume: 1, ...(parent?.audio || {}) }));
  const [endCard, setEndCard] = useState(() => ({
    cta: parent?.scene_plan?.end_card?.cta || copy.cta || "Learn more",
    link: parent?.scene_plan?.end_card?.link || "",
    show_qr: parent?.scene_plan?.end_card?.show_qr ?? true,
  }));
  const [dragIndex, setDragIndex] = useState(null);
  const uploadedThisSession = useRef([]);
  const busy = step === "planning" || step === "rendering" || files.some((f) => f.status === "uploading") || !!adding;
  const savedRef = useRef(false);

  // Show which Brand Kit will be used, and default the button link to its website.
  useEffect(() => {
    if (!user?.id) return;
    fetchBrandKit(user.id)
      .then((kit) => {
        setBrand({ state: "ready", kit });
        if (kit.website && !parent) setEndCard((e) => (e.link ? e : { ...e, link: kit.website }));
      })
      .catch(() => setBrand({ state: "error" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Preview URLs: local blobs for new uploads, signed (private) URLs otherwise.
  useEffect(() => {
    let cancelled = false;
    sources.forEach((s) => {
      if (urls[s.path]) return;
      const local = files.find((f) => f.path === s.path)?.previewUrl;
      if (local) setUrls((u) => ({ ...u, [s.path]: local }));
      else
        signedUrl(s.path)
          .then((u) => !cancelled && setUrls((prev) => ({ ...prev, [s.path]: u })))
          .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources]);

  // Improve: start re-planning straight away from the parent's files.
  const autoPlanned = useRef(false); // StrictMode runs effects twice in development
  useEffect(() => {
    if (mode !== "improve" || autoPlanned.current) return;
    autoPlanned.current = true;
    runPlan(sources, initialFeedback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close: tidy up uploads that never became a saved video.
  async function close() {
    if (busy && !window.confirm("Stop watching? Work already running on the server will continue, but you won't see the result here until you refresh.")) return;
    if (!savedRef.current && uploadedThisSession.current.length && step !== "rendering") {
      await removeSources(uploadedThisSession.current).catch(() => {});
    }
    files.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
    onClose();
  }

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  });

  // ---------- upload ----------
  async function addFiles(list) {
    setError(null);
    const incoming = Array.from(list || []);
    const room = MAX_FILES - files.length;
    if (incoming.length > room) setError(`You can add up to ${MAX_FILES} files. ${incoming.length - Math.max(0, room)} not added.`);
    const take = incoming.slice(0, Math.max(0, room));
    const entries = take.map((file) => ({ id: crypto.randomUUID(), file, name: file.name, size: file.size, status: "checking" }));
    setFiles((prev) => [...prev, ...entries]);
    for (const entry of entries) {
      const r = await inspectFile(entry.file);
      setFiles((prev) => prev.map((f) => (f.id === entry.id ? { ...f, ...r, status: r.ok ? "ready" : "invalid" } : f)));
    }
  }

  function removeFile(id) {
    setFiles((prev) => {
      const f = prev.find((x) => x.id === id);
      if (f?.previewUrl) URL.revokeObjectURL(f.previewUrl);
      if (f?.path) {
        removeSources([f.path]).catch(() => {});
        uploadedThisSession.current = uploadedThisSession.current.filter((p) => p !== f.path);
      }
      return prev.filter((x) => x.id !== id);
    });
  }

  // Add more files from the edit step. Existing scenes keep their files.
  async function addClips(list) {
    setError(null);
    const room = MAX_FILES - sources.length;
    const incoming = Array.from(list || []);
    const problems = incoming.length > room ? [`You can use up to ${MAX_FILES} files. ${incoming.length - room} not added.`] : [];
    for (const file of incoming.slice(0, room)) {
      setAdding(`Checking ${file.name}`);
      try {
        const r = await inspectFile(file);
        if (!r.ok) throw new Error(r.error);
        const path = await uploadSource(user.id, file, r.type, videoApi, (text) => setAdding(`${text}: ${file.name}`));
        uploadedThisSession.current.push(path);
        setUrls((u) => ({ ...u, [path]: r.previewUrl }));
        setSources((prev) => [...prev, { path, name: file.name, kind: r.kind, duration: r.duration }]);
      } catch (err) {
        problems.push(`${file.name}: ${err.message}`);
      }
    }
    setAdding(null);
    if (problems.length) setError(problems.join(" "));
  }

  async function uploadAndPlan() {
    setError(null);
    const ready = files.filter((f) => f.status === "ready" || f.status === "uploaded" || f.status === "failed");
    if (!ready.length) return setError("Add at least one valid clip or photo.");
    const done = [];
    for (const f of ready) {
      if (f.path) {
        done.push({ path: f.path, name: f.name });
        continue;
      }
      setFiles((prev) => prev.map((x) => (x.id === f.id ? { ...x, status: "uploading", error: null } : x)));
      try {
        const path = await uploadSource(user.id, f.file, f.type, videoApi, (text) => setFiles((prev) => prev.map((x) => (x.id === f.id ? { ...x, progressText: text } : x))));
        uploadedThisSession.current.push(path);
        done.push({ path, name: f.name });
        setFiles((prev) => prev.map((x) => (x.id === f.id ? { ...x, status: "uploaded", path } : x)));
      } catch (err) {
        setFiles((prev) => prev.map((x) => (x.id === f.id ? { ...x, status: "failed", error: err.message } : x)));
        return setError(`Couldn't upload ${f.name}: ${err.message}`);
      }
    }
    runPlan(done, notes);
  }

  // ---------- plan ----------
  async function runPlan(srcList, feedback) {
    setError(null);
    setStep("planning");
    setProgress({ progress: 1, stage: "Sending your files to the planner" });
    try {
      const { job_id } = await videoApi.plan({
        sources: srcList.map((s) => ({ path: s.path, name: s.name || "" })),
        copy: { hook: copy.hook || "", body: copy.body || "", cta: copy.cta || "" },
        brief: formInputs.brief || "",
        platform: formInputs.platform || "Instagram",
        niche: formInputs.niche || "",
        duration,
        feedback: (feedback || "").trim() || null,
        parent_id: mode === "improve" ? parent?.id : null,
      });
      const result = await waitForJob(videoApi, job_id, setProgress);
      setSources(result.sources);
      setScenes(result.scenes.map((s) => ({ ...s, key: crypto.randomUUID() })));
      setPlanner({ planner: result.planner, note: result.planner_note });
      setStep("edit");
    } catch (err) {
      setError(err.message || "Planning failed.");
      setStep(mode === "new" && !sources.length ? "upload" : "edit");
    }
  }

  // ---------- edit helpers ----------
  const updateScene = (i, patch) => setScenes((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const moveScene = (from, to) =>
    setScenes((prev) => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  const total = sceneSeconds(scenes) + END_CARD_SECONDS;
  const anyAudio = sources.some((s) => s.kind === "video" && s.has_audio !== false);
  const sceneProblems = useMemo(
    () =>
      scenes.map((s) => {
        const src = sources[s.source];
        if (!src) return "Choose a file.";
        const len = Number(s.end) - Number(s.start);
        if (!(len >= 1)) return "A scene must be at least 1 second.";
        if (len > 10) return "Keep scenes under 10 seconds.";
        if (src.kind === "video" && src.duration && Number(s.end) > src.duration + 0.05) return `This clip is only ${fmt(src.duration)} long.`;
        if (Number(s.start) < 0) return "Start can't be negative.";
        return null;
      }),
    [scenes, sources],
  );
  const canRender = !adding && scenes.length > 0 && scenes.length <= 10 && sceneProblems.every((p) => !p) && total <= 60;

  function addScene() {
    // Start with a file that no scene uses yet, if there is one.
    const unused = sources.findIndex((_, i) => !scenes.some((s) => Number(s.source) === i));
    const index = Math.max(0, unused);
    const src = sources[index];
    if (!src) return;
    setScenes((prev) => [...prev, { key: crypto.randomUUID(), source: index, start: 0, end: src.kind === "video" ? Math.min(3, src.duration || 3) : 3, caption: "" }]);
  }

  // ---------- render ----------
  async function render() {
    setError(null);
    setStep("rendering");
    setProgress({ progress: 1, stage: "Starting" });
    try {
      const { job_id } = await videoApi.render({
        sources: sources.map((s) => ({ path: s.path, name: s.name || "" })),
        scenes: scenes.map((s) => ({ source: Number(s.source), start: Number(s.start), end: Number(s.end), caption: s.caption || "" })),
        audio: { muted: !!audio.muted, volume: Number(audio.volume) },
        end_card: { cta: endCard.cta, link: endCard.link || null, show_qr: !!endCard.show_qr },
        copy: { hook: copy.hook || "", body: copy.body || "", cta: copy.cta || "" },
        brief: formInputs.brief || "",
        platform: formInputs.platform || "Instagram",
        niche: formInputs.niche || "",
        campaign_id: campaignId != null ? String(campaignId) : null,
        variant_index: variantIndex ?? null,
        parent_id: parent?.id || null,
        user_feedback: initialFeedback != null ? notes || "" : null,
        analysis: sources.map((s) => ({ path: s.path, analysis: s.analysis || null })),
        planner: planner.planner,
        caption_style: captionStyle,
      });
      const result = await waitForJob(videoApi, job_id, setProgress);
      savedRef.current = true;
      onCreated?.(result.asset);
      onClose();
    } catch (err) {
      setError(err.message || "Rendering failed.");
      setStep("edit");
    }
  }

  // ---------- UI ----------
  const title = mode === "improve" ? `Improve video v${parent?.version || 1}` : mode === "edit" ? `Edit scenes of v${parent?.version || 1}` : "Create Video Ad";

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#2A2A25]/50 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden bg-[#FBF9F3] shadow-2xl sm:rounded-[24px]">
        <div className="flex items-center justify-between gap-2 border-b border-[#ECE7DA] px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-base font-semibold text-[#2A2A25]">{title}</h2>
            <p className="text-xs text-[#8A897E]">
              {step === "upload" && "Step 1 of 3 · Add your own clips and photos"}
              {step === "planning" && "Step 2 of 3 · AI scene plan"}
              {step === "edit" && "Step 2 of 3 · Check and edit the scenes"}
              {step === "rendering" && "Step 3 of 3 · Rendering"}
            </p>
          </div>
          <button onClick={close} aria-label="Close" className="rounded-lg px-2.5 py-1.5 text-lg leading-none text-[#6B6B62] hover:bg-[#F6F3E9]">
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {error && (
            <div className="mb-4 rounded-lg border border-[#F0C9A8] bg-[#FBEEE0] px-3 py-2 text-sm text-[#9C5A2E]" role="alert">
              {error}
            </div>
          )}

          {step === "upload" && (
            <div className="mx-auto max-w-2xl">
              {copy.hook && (
                <p className="mb-3 rounded-xl bg-[#E4E9DD] px-3 py-2 text-xs text-[#3E5C43]">
                  Using copy {String((variantIndex ?? 0) + 1).padStart(2, "0")}: “{copy.hook}”. To use another one, cancel and click Create Video Ad on that copy.
                </p>
              )}
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(e.dataTransfer.files);
                }}
                className="flex cursor-pointer flex-col items-center rounded-[20px] border-2 border-dashed border-[#DFDACB] bg-white/70 px-4 py-8 text-center hover:border-[#3E5C43]"
              >
                <span className="text-sm font-semibold text-[#3E5C43]">Choose files or drag them here</span>
                <span className="mt-1 text-xs text-[#8A897E]">Up to {MAX_FILES} of your own videos (MP4, MOV, WebM, up to 100 MB and 3 minutes) or photos (JPG, PNG, WebP, up to 50 MB).</span>
                <input type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} disabled={files.length >= MAX_FILES} />
              </label>

              {files.length > 0 && (
                <ul className="mt-4 flex flex-col gap-2">
                  {files.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 rounded-xl border border-[#E7E2D3] bg-white px-3 py-2">
                      <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-[#EFEAD9]">
                        {f.previewUrl && (f.kind === "image" ? <img src={f.previewUrl} alt="" className="h-full w-full object-cover" /> : <video src={f.previewUrl} muted preload="metadata" className="h-full w-full object-cover" />)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#2A2A25]">{f.name}</p>
                        <p className="text-[11px] text-[#8A897E]">
                          {formatSize(f.size)}
                          {f.kind === "video" && f.duration ? ` · ${fmt(f.duration)}` : ""}
                          {f.kind ? ` · ${f.kind}` : ""}
                        </p>
                        {f.error && <p className="text-[11px] text-[#B4532A]">{f.error}</p>}
                        {!f.error && f.warning && <p className="text-[11px] text-[#9A5F22]">{f.warning}</p>}
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-[#6B6B62]">
                        {f.status === "checking" && "Checking..."}
                        {f.status === "ready" && "Ready"}
                        {f.status === "uploading" && (
                          <span className="flex items-center gap-1">
                            <Spinner className="h-3 w-3" /> {f.progressText || "Uploading"}
                          </span>
                        )}
                        {f.status === "uploaded" && "Uploaded ✓"}
                        {f.status === "invalid" && <span className="text-[#B4532A]">Not usable</span>}
                        {f.status === "failed" && <span className="text-[#B4532A]">Upload failed</span>}
                      </span>
                      <button onClick={() => removeFile(f.id)} disabled={f.status === "uploading"} className="shrink-0 rounded-md px-2 py-1 text-xs text-[#B4532A] hover:bg-[#FBEEE0] disabled:opacity-40">
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-xs font-medium text-[#3B3B34]">Video length</p>
                  <div className="flex rounded-xl border border-[#DFDACB] bg-white p-0.5">
                    {[20, 30].map((d) => (
                      <button key={d} onClick={() => setDuration(d)} className={`flex-1 rounded-[10px] py-1.5 text-xs font-medium ${duration === d ? "bg-[#E4E9DD] text-[#3E5C43]" : "text-[#6B6B62]"}`}>
                        {d} seconds
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block text-xs font-medium text-[#3B3B34]">
                  Notes for the AI (optional)
                  <input className={`${inputClass} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Start with the jump, end on the group shot" maxLength={300} />
                </label>
              </div>
              <p className="mt-4 text-xs text-[#8A897E]">Only upload content you own or have permission to use. Files are private to your account.</p>
            </div>
          )}

          {step === "planning" && <ProgressPanel title="Planning your video" {...progress} note="Gemini watches each clip and looks at each photo, then writes the scenes. This usually takes 1–3 minutes, longer with more files. Keep your computer awake." />}
          {step === "rendering" && <ProgressPanel title="Rendering your video" {...progress} note="Cutting scenes, adding captions and the end card, then the AI review. This usually takes 2–4 minutes. Keep your computer awake." />}

          {step === "edit" && (
            <div className="flex flex-col gap-5 lg:flex-row">
              <div className="min-w-0 flex-1">
                {planner.planner === "fallback" && (
                  <p className="mb-3 rounded-lg bg-[#FBE8CF] px-3 py-2 text-xs text-[#9A5F22]">
                    <b>AI planning didn't run.</b> {planner.note} Check the scenes below before rendering.
                  </p>
                )}
                {planner.planner === "gemini" && planner.note && <p className="mb-3 rounded-lg bg-[#FBE8CF] px-3 py-2 text-xs text-[#9A5F22]">{planner.note}</p>}

                <div className="mb-3 flex flex-wrap gap-2">
                  {sources.map((s, i) => {
                    const a = s.analysis;
                    return (
                      <div key={s.path} className="max-w-[240px] rounded-lg border border-[#E7E2D3] bg-white px-2.5 py-1.5 text-[11px]">
                        <p className="truncate font-semibold text-[#3B3B34]">
                          File {i + 1}: {s.name || s.kind} {s.kind === "video" && s.duration ? `· ${fmt(s.duration)}` : ""}
                        </p>
                        {a?.status === "analyzed" ? (
                          <p className="line-clamp-2 text-[#3E5C43]" title={a.summary}>
                            Analysed by Gemini: {a.summary}
                          </p>
                        ) : a?.status === "failed" ? (
                          <p className="line-clamp-2 text-[#B4532A]" title={a.error}>
                            Not analysed: {a.error}
                          </p>
                        ) : (
                          <p className="text-[#8A897E]">No AI analysis for this edit.</p>
                        )}
                        {s.kind === "video" && s.has_audio === false && <p className="text-[#8A897E]">No sound in this clip</p>}
                      </div>
                    );
                  })}
                  {sources.length < MAX_FILES && (
                    <label className={`flex items-center rounded-lg border border-dashed border-[#C9C3B0] px-3 py-1.5 text-[11px] font-medium text-[#3E5C43] ${adding ? "opacity-60" : "cursor-pointer hover:bg-white"}`}>
                      {adding ? `${adding}...` : `+ Add clips or photos (${sources.length} of ${MAX_FILES})`}
                      <input type="file" multiple accept={ACCEPT} className="hidden" disabled={!!adding} onChange={(e) => (addClips(e.target.files), (e.target.value = ""))} />
                    </label>
                  )}
                </div>

                <ol className="flex flex-col gap-2.5">
                  {scenes.map((s, i) => {
                    const src = sources[s.source] || {};
                    const problem = sceneProblems[i];
                    return (
                      <li
                        key={s.key}
                        draggable
                        onDragStart={() => setDragIndex(i)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex != null) moveScene(dragIndex, i);
                          setDragIndex(null);
                        }}
                        className={`flex gap-3 rounded-2xl border bg-white p-2.5 ${problem ? "border-[#E8B48F]" : "border-[#E7E2D3]"} ${dragIndex === i ? "opacity-50" : ""}`}
                      >
                        <div className="flex flex-col items-center gap-1 pt-1">
                          <span className="cursor-grab select-none text-[#B3B0A2]" title="Drag to reorder" aria-hidden>
                            ⋮⋮
                          </span>
                          <button onClick={() => moveScene(i, i - 1)} disabled={i === 0} className="rounded px-1 text-xs text-[#6B6B62] hover:bg-[#F6F3E9] disabled:opacity-30" aria-label="Move scene up">
                            ▲
                          </button>
                          <span className="text-xs font-semibold text-[#3B3B34]">{i + 1}</span>
                          <button onClick={() => moveScene(i, i + 1)} disabled={i === scenes.length - 1} className="rounded px-1 text-xs text-[#6B6B62] hover:bg-[#F6F3E9] disabled:opacity-30" aria-label="Move scene down">
                            ▼
                          </button>
                        </div>
                        <div className="h-32 w-[72px] shrink-0 overflow-hidden rounded-lg">
                          <ScenePreview src={src} url={urls[src.path]} scene={s} audio={audio} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <select value={s.source} onChange={(e) => updateScene(i, { source: Number(e.target.value), start: 0, end: Math.min(3, sources[Number(e.target.value)]?.duration || 3) })} className="rounded-lg border border-[#DFDACB] bg-white px-2 py-1 text-xs" aria-label="File for this scene">
                              {sources.map((x, j) => (
                                <option key={x.path} value={j}>
                                  File {j + 1}: {x.name || x.kind}
                                </option>
                              ))}
                            </select>
                            {i === 0 && <span className="rounded-full bg-[#FBE8CF] px-2 py-0.5 text-[10px] font-semibold text-[#9A5F22]">Hook scene</span>}
                            <button onClick={() => setScenes((prev) => prev.filter((_, j) => j !== i))} className="ml-auto text-[11px] font-medium text-[#B4532A] hover:underline">
                              Remove
                            </button>
                          </div>
                          <label className="mt-2 block text-[11px] text-[#6B6B62]">
                            Caption
                            <input className={`${inputClass} mt-0.5 py-1.5`} value={s.caption || ""} maxLength={70} onChange={(e) => updateScene(i, { caption: e.target.value })} placeholder="Short on-screen text" />
                          </label>
                          <div className="mt-2 flex flex-wrap items-end gap-2 text-[11px] text-[#6B6B62]">
                            {src.kind === "video" ? (
                              <>
                                <label>
                                  Start (s)
                                  <input type="number" step="0.1" min="0" max={src.duration || undefined} value={s.start} onChange={(e) => updateScene(i, { start: e.target.value })} className={`${inputClass} mt-0.5 w-20 py-1`} />
                                </label>
                                <label>
                                  End (s)
                                  <input type="number" step="0.1" min="0" max={src.duration || undefined} value={s.end} onChange={(e) => updateScene(i, { end: e.target.value })} className={`${inputClass} mt-0.5 w-20 py-1`} />
                                </label>
                                <span className="pb-1.5">of {src.duration ? fmt(src.duration) : "?"}</span>
                              </>
                            ) : (
                              <label>
                                Show photo for (s)
                                <input type="number" step="0.5" min="1" max="10" value={Number(s.end) - Number(s.start)} onChange={(e) => updateScene(i, { start: 0, end: e.target.value })} className={`${inputClass} mt-0.5 w-20 py-1`} />
                              </label>
                            )}
                            <span className="pb-1.5 font-medium text-[#3B3B34]">= {fmt(Math.max(0, Number(s.end) - Number(s.start)))}</span>
                          </div>
                          {problem && <p className="mt-1 text-[11px] text-[#B4532A]">{problem}</p>}
                          {s.reason && <p className="mt-1 line-clamp-1 text-[10px] text-[#8A897E]" title={s.reason}>{planner.planner === "gemini" ? "AI: " : ""}{s.reason}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <button onClick={addScene} disabled={scenes.length >= 10} className="mt-3 rounded-xl border border-dashed border-[#C9C3B0] px-3 py-2 text-xs font-medium text-[#3E5C43] hover:bg-white disabled:opacity-40">
                  + Add scene
                </button>
              </div>

              <aside className="w-full shrink-0 lg:w-[290px]">
                <div className="rounded-2xl border border-[#E7E2D3] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A897E]">Length</p>
                  <p className={`mt-1 text-2xl font-semibold ${total > 60 ? "text-[#B4532A]" : "text-[#2A2A25]"}`}>{fmt(total)}</p>
                  <p className="text-[11px] text-[#8A897E]">
                    {scenes.length} scene{scenes.length === 1 ? "" : "s"} ({fmt(sceneSeconds(scenes))}) + {END_CARD_SECONDS}s end card
                  </p>
                  {total > 60 && <p className="mt-1 text-[11px] text-[#B4532A]">Keep it under 60 seconds.</p>}
                  {total < 10 && <p className="mt-1 text-[11px] text-[#9A5F22]">Very short. 15–30 seconds works best.</p>}
                </div>

                <div className="mt-3 rounded-2xl border border-[#E7E2D3] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A897E]">Captions and brand</p>
                  <label className="mt-2 block text-xs text-[#3B3B34]">
                    Caption animation
                    <select className={`${inputClass} mt-0.5 py-1.5`} value={captionStyle} onChange={(e) => setCaptionStyle(e.target.value)}>
                      {CAPTION_STYLES.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {brand.state === "ready" && (
                    <div className="mt-3 flex items-center gap-2 text-[11px] text-[#6B6B62]">
                      <span className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: brand.kit.primary_color }} title="End card colour" />
                      <span className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: brand.kit.secondary_color }} title="Hook and button colour" />
                      {brand.kit.user_id ? (
                        <span>
                          {brand.kit.brand_name || "Your Brand Kit"} · {brand.kit.font} · {brand.kit.logo_url ? "with logo" : "no logo"}
                        </span>
                      ) : (
                        <span>No Brand Kit saved, so default colours and font are used. Set one up on the Brand Kit page.</span>
                      )}
                    </div>
                  )}
                  {brand.state === "error" && <p className="mt-2 text-[11px] text-[#9A5F22]">Couldn't load your Brand Kit to show it here.</p>}
                </div>

                <div className="mt-3 rounded-2xl border border-[#E7E2D3] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A897E]">Original audio</p>
                  {!anyAudio && <p className="mt-1 text-[11px] text-[#8A897E]">None of the clips have sound. Photos are silent.</p>}
                  <label className="mt-2 flex cursor-pointer items-center justify-between text-xs text-[#3B3B34]">
                    <span>Mute original audio</span>
                    <input type="checkbox" checked={!!audio.muted} onChange={(e) => setAudio((a) => ({ ...a, muted: e.target.checked }))} className="h-4 w-4 accent-[#3E5C43]" />
                  </label>
                  <label className={`mt-3 block text-xs text-[#3B3B34] ${audio.muted ? "opacity-40" : ""}`}>
                    <span className="flex justify-between">
                      <span>Volume</span>
                      <span className="text-[#8A897E]">{Math.round(audio.volume * 100)}%</span>
                    </span>
                    <input type="range" min="0" max="2" step="0.05" value={audio.volume} disabled={audio.muted} onChange={(e) => setAudio((a) => ({ ...a, volume: Number(e.target.value) }))} className="w-full accent-[#3E5C43]" />
                  </label>
                </div>

                <div className="mt-3 rounded-2xl border border-[#E7E2D3] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8A897E]">End card (last 3s)</p>
                  <label className="mt-2 block text-xs text-[#3B3B34]">
                    Button text
                    <input className={`${inputClass} mt-0.5 py-1.5`} value={endCard.cta} maxLength={40} onChange={(e) => setEndCard((c) => ({ ...c, cta: e.target.value }))} />
                  </label>
                  <label className="mt-2 block text-xs text-[#3B3B34]">
                    Link
                    <input className={`${inputClass} mt-0.5 py-1.5`} value={endCard.link} onChange={(e) => setEndCard((c) => ({ ...c, link: e.target.value }))} placeholder="e.g. fitfam.in/book" />
                  </label>
                  <label className="mt-2 flex cursor-pointer items-center justify-between text-xs text-[#3B3B34]">
                    <span>Show QR code</span>
                    <input type="checkbox" checked={!!endCard.show_qr} onChange={(e) => setEndCard((c) => ({ ...c, show_qr: e.target.checked }))} className="h-4 w-4 accent-[#3E5C43]" />
                  </label>
                </div>

                {mode !== "edit" && (
                  <div className="mt-3 rounded-2xl border border-[#E7E2D3] bg-white p-4">
                    <label className="block text-xs text-[#3B3B34]">
                      Ask the AI for a new plan
                      <input className={`${inputClass} mt-1 py-1.5`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. faster cuts, end on the group" />
                    </label>
                    <label className="mt-2 block text-xs text-[#3B3B34]">
                      Video length
                      <select className={`${inputClass} mt-0.5 py-1.5`} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                        <option value={20}>20 seconds</option>
                        <option value={30}>30 seconds</option>
                      </select>
                    </label>
                    <button onClick={() => runPlan(sources, notes)} disabled={!!adding} className="mt-2 w-full rounded-xl border border-[#3E5C43] py-1.5 text-xs font-semibold text-[#3E5C43] hover:bg-[#E4E9DD]">
                      Re-plan with AI
                    </button>
                    <p className="mt-1 text-[10px] text-[#8A897E]">Replaces the scenes above.</p>
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE7DA] px-4 py-3 sm:px-5">
          <p className="text-xs text-[#8A897E]">{step === "edit" ? "Your previous versions are kept. This creates a new version." : ""}</p>
          <div className="flex gap-2">
            <button onClick={close} className="rounded-xl border border-[#DFDACB] bg-white px-4 py-2 text-sm font-medium text-[#3B3B34] hover:bg-[#F6F3E9]">
              {busy ? "Close" : "Cancel"}
            </button>
            {step === "upload" && (
              <button
                onClick={uploadAndPlan}
                disabled={busy || !files.some((f) => ["ready", "uploaded", "failed"].includes(f.status)) || files.some((f) => f.status === "checking")}
                className="rounded-xl bg-[#2E4A34] px-5 py-2 text-sm font-semibold text-white hover:bg-[#263E2B] disabled:opacity-50"
              >
                Upload &amp; plan with AI
              </button>
            )}
            {step === "edit" && (
              <button onClick={render} disabled={!canRender} className="rounded-xl bg-[#2E4A34] px-5 py-2 text-sm font-semibold text-white hover:bg-[#263E2B] disabled:opacity-50">
                Render video
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
