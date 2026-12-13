// @vitest-environment node
// Runs every file in supabase/migrations in a real, temporary Postgres and checks who can do what.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const dir = path.resolve(import.meta.dirname, "../../supabase/migrations");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
let db;

// The parts of Supabase the migrations build on, with Supabase's generous default grants.
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls; create role supabase_auth_admin;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, storage, public to anon, authenticated, service_role;
  grant usage on schema auth to supabase_auth_admin; grant select on auth.users to supabase_auth_admin;
  grant all on storage.objects to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  insert into auth.users values ('${A}', 'anna.b@gmail.com'), ('${B}', 'ben@shop.com');`;

async function as(role, uid, sql, params) {
  await db.exec(`select set_config('app.uid', '${uid || ""}', false); set role ${role}`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}
const campaign = (uid, n = 1) => `insert into campaigns (user_id, brief, platform) select '${uid}', 'x', 'TikTok' from generate_series(1, ${n})`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE);
  // An existing project: campaigns made by hand with a dangerously loose policy.
  await db.exec(`create table campaigns (id uuid primary key default gen_random_uuid(), user_id uuid not null, brief text not null, platform text not null,
      niche text, focus text, copy_variants jsonb, review jsonb, approved boolean, revisions_used int, created_at timestamptz default now());
    alter table campaigns enable row level security; create policy "loose" on campaigns using (true);
    insert into campaigns (user_id, brief, platform) values ('${B}', repeat('x', 9000), 'TikTok');`);
  for (const f of files) await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
}, 60000);

describe("migrations", () => {
  it("run on an empty project, and a second time", async () => {
    const fresh = new PGlite();
    await fresh.exec(SUPABASE);
    for (let round = 0; round < 2; round += 1) for (const f of files) await fresh.exec(fs.readFileSync(path.join(dir, f), "utf8"));
    const { rows } = await fresh.query("select tablename from pg_tables where schemaname = 'public' and rowsecurity order by 1");
    expect(rows.map((r) => r.tablename)).toEqual(["brand_kits", "campaigns", "image_assets", "usage_daily", "video_assets"]);
  }, 60000);

  it("keep existing data and leave failed AI reviews unscored when run again", async () => {
    await db.exec(`insert into image_assets (user_id, image_url, storage_path, review) values ('${A}', 'u', 'failed', '{"verdict": null, "error": "x"}')`);
    for (const f of files) await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
    expect((await db.query("select ai_status from image_assets where storage_path = 'failed'")).rows[0].ai_status).toBeNull();
    expect((await db.query(`select count(*)::int n from campaigns where user_id = '${B}'`)).rows[0].n).toBe(1);
  }, 60000);
});

describe("campaigns", () => {
  it("are private, even if a loose policy existed before", async () => {
    await as("authenticated", A, campaign(A));
    expect((await as("authenticated", A, "select user_id from campaigns")).rows).toEqual([{ user_id: A }]);
    await expect(as("authenticated", A, campaign(B))).rejects.toThrow(/row-level security/);
    await expect(as("anon", null, "select * from campaigns")).rejects.toThrow(/permission denied/);
  });
  it("can't be changed or deleted around the backend", async () => {
    await expect(as("authenticated", A, "update campaigns set approved = true")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", A, "delete from campaigns")).rejects.toThrow(/permission denied/);
  });
  it("refuse oversized text and endless inserts", async () => {
    await expect(as("authenticated", A, `insert into campaigns (user_id, brief, platform) values ('${A}', repeat('x', 5001), 'TikTok')`)).rejects.toThrow(/campaigns_size/);
    await as("service_role", null, campaign(A, 100));
    await expect(as("authenticated", A, campaign(A))).rejects.toThrow(/row-level security/);
  });
});

describe("images, videos, brand kits and usage", () => {
  const row = { image_assets: "image_url, storage_path", video_assets: "video_url, storage_path" };
  for (const table of Object.keys(row)) {
    it(`${table}: own rows only, and nobody can approve or add rows from the browser`, async () => {
      await db.exec(`insert into ${table} (user_id, ${row[table]}) values ('${A}', 'u', 'mine'), ('${B}', 'u', 'theirs')`);
      const { rows } = await as("authenticated", A, `select user_id from ${table}`);
      expect(rows.every((r) => r.user_id === A)).toBe(true);
      await expect(as("authenticated", A, `update ${table} set user_status = 'user_approved'`)).rejects.toThrow(/permission denied/);
      await expect(as("authenticated", A, `insert into ${table} (user_id, ${row[table]}) values ('${A}', 'u', 'x')`)).rejects.toThrow(/permission denied/);
      await as("authenticated", A, `delete from ${table} where storage_path = 'theirs'`);
      expect((await db.query(`select 1 from ${table} where storage_path = 'theirs'`)).rows).toHaveLength(1);
    });
  }
  it("brand_kits: only your own, and not oversized", async () => {
    await as("authenticated", A, `insert into brand_kits (user_id, brand_name) values ('${A}', 'Glow')`);
    await expect(as("authenticated", A, `insert into brand_kits (user_id) values ('${B}')`)).rejects.toThrow(/row-level security/);
    await expect(as("authenticated", A, "update brand_kits set description = repeat('x', 20000)")).rejects.toThrow(/brand_kits_size/);
    expect((await as("authenticated", B, "select * from brand_kits")).rows).toHaveLength(0);
  });
  it("usage: counts up to the limit and can't be reset by the user", async () => {
    const take = async () => (await as("service_role", null, `select usage_take('${A}', '2026-01-01', 'image', 2) ok`)).rows[0].ok;
    expect([await take(), await take(), await take()]).toEqual([true, true, false]);
    await expect(as("authenticated", A, "update usage_daily set used = 0")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", A, `select usage_give_back('${A}', '2026-01-01', 'image')`)).rejects.toThrow(/permission denied/);
    await as("service_role", null, `select usage_give_back('${A}', '2026-01-01', 'image')`);
    expect(await take()).toBe(true);
  });
});

describe("uploads", () => {
  const upload = (uid, bucket = "video-sources") => as("authenticated", uid, `insert into storage.objects (bucket_id, name) values ('${bucket}', $1)`, [`${A}/${Math.random()}.mp4`]);
  it("go only to your own folder, up to the daily limit", async () => {
    await upload(A);
    await expect(upload(B)).rejects.toThrow(/row-level security/);
    await expect(upload(A, "ad-videos")).rejects.toThrow(/row-level security/);
    await expect(upload(A, "ad-images")).rejects.toThrow(/row-level security/);
    await db.exec(`insert into storage.objects (bucket_id, name) select 'video-sources', '${A}/f' || n from generate_series(1, 59) n`);
    await expect(upload(A)).rejects.toThrow(/row-level security/);
    await db.exec("update storage.objects set created_at = now() - interval '2 days'");
    await upload(A); // yesterday's files don't count
    expect((await as("authenticated", B, "select * from storage.objects")).rows).toHaveLength(0);
  });
  it("keep source clips private and every bucket limited", async () => {
    const { rows } = await db.query("select id, public, file_size_limit is not null and allowed_mime_types is not null as limited from storage.buckets order by id");
    expect(rows).toEqual([
      { id: "ad-images", public: true, limited: true },
      { id: "ad-videos", public: true, limited: true },
      { id: "brand-assets", public: true, limited: true },
      { id: "video-sources", public: false, limited: true },
    ]);
  });
});

describe("sign-up check", () => {
  const check = async (email) => (await as("supabase_auth_admin", null, "select check_new_user($1) r", [{ user: { email } }])).rows[0].r;
  it.each(["new@gmail.com", "someone@company.in", "ben@shop.com"])("allows %s", async (email) => expect(await check(email)).toEqual({}));
  it.each(["x@mailinator.com", "X@YOPMAIL.com", "annab@gmail.com", "a.n.n.a.b+2@googlemail.com", "ben+free@shop.com"])("refuses %s", async (email) => {
    expect((await check(email)).error).toMatchObject({ http_code: 403 });
  });
  it("can't be called from the browser", async () => {
    await expect(as("authenticated", A, "select check_new_user('{}')")).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, "select canonical_email('a@b.c')")).rejects.toThrow(/permission denied/);
  });
});
