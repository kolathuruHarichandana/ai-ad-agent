import { supabase } from "../supabaseClient";
import { aiStatusOf } from "../components/imageStatus";

export const SOURCES_BUCKET = "video-sources";
export const MAX_FILES = 5;
export const MAX_BYTES = 50 * 1024 * 1024; // Supabase's per-file cap for this project
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // larger videos are shrunk by the backend first
export const MAX_VIDEO_SECONDS = 180;
export const END_CARD_SECONDS = 3;
export const VIDEO_TYPES = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
export const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const ACCEPT = [...Object.keys(VIDEO_TYPES), ...Object.keys(IMAGE_TYPES), ".mov"].join(",");

const EXT_TYPES = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function fileType(file) {
  if (VIDEO_TYPES[file.type] || IMAGE_TYPES[file.type]) return file.type;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return EXT_TYPES[ext] || file.type || "";
}

export function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function readVideo(url) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (r) => {
      v.removeAttribute("src");
      v.load();
      resolve(r);
    };
    v.onloadedmetadata = () => done({ ok: true, duration: v.duration, width: v.videoWidth, height: v.videoHeight });
    v.onerror = () => done({ ok: false });
    setTimeout(() => done({ ok: false, timeout: true }), 8000);
    v.src = url;
  });
}

function readImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ ok: true, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ ok: false });
    img.src = url;
  });
}

// Checks a file before upload. Returns { ok, error?, warning?, kind, type, duration?, previewUrl }.
export async function inspectFile(file) {
  const type = fileType(file);
  const kind = VIDEO_TYPES[type] ? "video" : IMAGE_TYPES[type] ? "image" : null;
  if (!kind) return { ok: false, error: "Not a supported file. Use MP4, MOV or WebM videos, or JPG, PNG or WebP photos." };
  if (file.size === 0) return { ok: false, error: "This file is empty." };
  const limit = kind === "video" ? MAX_VIDEO_BYTES : MAX_BYTES;
  if (file.size > limit) return { ok: false, error: `Too large (${formatSize(file.size)}). The limit is ${kind === "video" ? "100 MB for videos" : "50 MB for photos"}.` };
  const shrinkNote = file.size > MAX_BYTES ? "Over 50 MB: it will be shrunk to 1080p before it's saved." : null;
  const previewUrl = URL.createObjectURL(file);
  if (kind === "image") {
    const r = await readImage(previewUrl);
    if (!r.ok) {
      URL.revokeObjectURL(previewUrl);
      return { ok: false, error: "This photo couldn't be opened. It may be damaged." };
    }
    const warning = Math.min(r.width, r.height) < 500 ? "Low resolution: it may look blurry in a 1080×1920 video." : null;
    return { ok: true, kind, type, previewUrl, width: r.width, height: r.height, warning };
  }
  const r = await readVideo(previewUrl);
  if (r.ok) {
    if (!isFinite(r.duration) || r.duration < 1) {
      URL.revokeObjectURL(previewUrl);
      return { ok: false, error: "This video is shorter than 1 second." };
    }
    if (r.duration > MAX_VIDEO_SECONDS) {
      URL.revokeObjectURL(previewUrl);
      return { ok: false, error: `Too long (${Math.round(r.duration)}s). Use clips up to 3 minutes.` };
    }
    return { ok: true, kind, type, previewUrl, duration: r.duration, width: r.width, height: r.height, warning: shrinkNote };
  }
  // Some phone formats (e.g. HEVC .mov) can't play in every browser but can still be processed.
  return { ok: true, kind, type, previewUrl, warning: ["Your browser can't preview this video. It will still be checked on the server.", shrinkNote].filter(Boolean).join(" ") };
}

const STALL_MS = 40000; // no bytes moving for this long means the connection is stuck

// One upload attempt as the signed-in user. Uses XHR because
// supabase-js can't report upload progress or notice a stuck connection.
function sendFile(url, headers, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let timer;
    const fail = (message, retry) => {
      clearTimeout(timer);
      reject(Object.assign(new Error(message), { retry }));
    };
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        fail("The upload got stuck. Check your internet connection and try again.", true);
        xhr.abort();
      }, STALL_MS);
    };
    xhr.open("POST", url);
    Object.entries(headers).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    xhr.upload.onprogress = (e) => {
      alive();
      if (e.lengthComputable) onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onerror = () => fail("The connection dropped during the upload. Check your internet and try again.", true);
    xhr.onload = () => {
      let reply = {};
      try {
        reply = JSON.parse(xhr.responseText) || {};
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        clearTimeout(timer);
        return resolve(reply);
      }
      const message = reply.message || (typeof reply.detail === "string" ? reply.detail : "");
      if (/row-level security/i.test(message)) return fail("You've reached today's upload limit. Please try again tomorrow.", false);
      fail(message || `Upload failed (${xhr.status}).`, xhr.status >= 500);
    };
    alive();
    xhr.send(file);
  });
}

// Uploads a clip or photo to the user's private folder and returns its path.
// onProgress gets a short text such as "Uploading 40%".
export async function uploadSource(userId, file, type, api, onProgress) {
  const large = file.size > MAX_BYTES;
  const ext = VIDEO_TYPES[type] || IMAGE_TYPES[type];
  for (let attempt = 1; ; attempt += 1) {
    const { data } = await supabase.auth.getSession();
    if (!data?.session) throw new Error("You are not signed in. Please sign in again.");
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    try {
      onProgress?.("Uploading 0%");
      const auth = { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": type };
      const report = (p) => onProgress?.(`Uploading ${p}%`);
      if (large) {
        const { job_id } = await sendFile(api.largeUploadUrl, auth, file, report);
        const saved = await waitForJob(api, job_id, (j) => onProgress?.(`${j.stage} ${j.progress}%`));
        return saved.path;
      }
      await sendFile(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${SOURCES_BUCKET}/${path}`, { ...auth, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, "x-upsert": "false" }, file, report);
      return path;
    } catch (err) {
      // the file may have landed even though the reply was lost
      if (!large) supabase.storage.from(SOURCES_BUCKET).remove([path]).catch(() => {});
      if (!err.retry || attempt >= 2) throw err;
    }
  }
}

export async function removeSources(paths) {
  if (!paths?.length) return;
  await supabase.storage.from(SOURCES_BUCKET).remove(paths);
}

export async function signedUrl(path) {
  const { data, error } = await supabase.storage.from(SOURCES_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export function kindOfPath(path) {
  const ext = (path.split(".").pop() || "").toLowerCase();
  return ["mp4", "mov", "webm"].includes(ext) ? "video" : "image";
}

// Polls a backend job until it finishes. Calls onProgress({progress, stage}).
export async function waitForJob(api, jobId, onProgress, { signal } = {}) {
  let failures = 0;
  for (;;) {
    if (signal?.aborted) throw new Error("Cancelled.");
    let j;
    try {
      j = await api.job(jobId);
      failures = 0;
    } catch (err) {
      failures += 1;
      if (failures >= 4) throw err;
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }
    onProgress?.({ progress: j.progress, stage: j.stage });
    if (j.status === "done") return j.result;
    if (j.status === "error") throw new Error(j.error || "Something went wrong.");
    await new Promise((r) => setTimeout(r, 1500));
  }
}

export function sceneSeconds(scenes) {
  return scenes.reduce((t, s) => t + Math.max(0, Number(s.end) - Number(s.start)), 0);
}

export function videoAiStatus(asset) {
  return asset?.ai_status || aiStatusOf(asset);
}

export async function downloadVideo(asset) {
  const res = await fetch(asset.video_url);
  if (!res.ok) throw new Error("Download failed.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `video-ad-v${asset.version || 1}.mp4`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function captionText(asset, copy = {}) {
  const c = asset?.scene_plan?.copy || copy;
  const link = asset?.scene_plan?.end_card?.link;
  return [c.hook, c.body, c.cta, link].filter(Boolean).join("\n\n");
}
