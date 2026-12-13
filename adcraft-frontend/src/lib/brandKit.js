import { supabase } from "../supabaseClient";

export const LOGO_BUCKET = "brand-assets";
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

// Fonts offered in the Brand Kit and the ad editor (loaded from Google Fonts in index.html).
export const BRAND_FONTS = ["Montserrat", "Poppins", "Playfair Display", "Bebas Neue", "Lora"];

export const DEFAULT_BRAND_KIT = {
  brand_name: "",
  description: "",
  primary_color: "#3E5C43",
  secondary_color: "#D9793F",
  tone: "",
  audience: "",
  website: "",
  font: "Montserrat",
  logo_path: null,
  logo_url: null,
};

const EDITABLE = Object.keys(DEFAULT_BRAND_KIT);

export function isHexColor(value) {
  return /^#[0-9A-Fa-f]{6}$/.test(value || "");
}

// Returns the signed-in user's Brand Kit, or the defaults if they haven't saved one yet.
export async function fetchBrandKit(userId) {
  const { data, error } = await supabase.from("brand_kits").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...DEFAULT_BRAND_KIT, ...data } : { ...DEFAULT_BRAND_KIT };
}

export async function saveBrandKit(userId, kit) {
  const row = { user_id: userId, updated_at: new Date().toISOString() };
  for (const key of EDITABLE) {
    const value = kit[key];
    row[key] = typeof value === "string" ? value.trim() || null : value ?? null;
  }
  row.primary_color = row.primary_color || DEFAULT_BRAND_KIT.primary_color;
  row.secondary_color = row.secondary_color || DEFAULT_BRAND_KIT.secondary_color;
  row.font = row.font || DEFAULT_BRAND_KIT.font;

  const { data, error } = await supabase.from("brand_kits").upsert(row, { onConflict: "user_id" }).select("*").single();
  if (error) throw new Error(error.message);
  return { ...DEFAULT_BRAND_KIT, ...data };
}

export function validateLogo(file) {
  if (!file) return "Choose an image file.";
  if (!LOGO_TYPES.includes(file.type)) return "Logo must be a PNG, JPG or WebP image.";
  if (file.size > LOGO_MAX_BYTES) return "Logo must be 2 MB or smaller.";
  return null;
}

// Uploads a new logo into the user's own folder. Returns { path, url }.
export async function uploadLogo(userId, file) {
  const problem = validateLogo(file);
  if (problem) throw new Error(problem);
  const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type];
  const path = `${userId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(LOGO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (/row-level security/i.test(error?.message || "")) throw new Error("You've changed your logo too many times today. Please try again tomorrow.");
  if (error) throw new Error(`Logo upload failed: ${error.message}`);
  const { data } = supabase.storage.from(LOGO_BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl };
}

// Best-effort cleanup of a logo file the Brand Kit no longer points to.
export async function removeLogoFile(path) {
  if (!path) return;
  await supabase.storage.from(LOGO_BUCKET).remove([path]);
}
