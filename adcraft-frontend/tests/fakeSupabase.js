import { vi } from "vitest";

export const ANNA = { id: "anna", email: "anna@shop.com", user_metadata: { full_name: "Anna" } };
export const session = { user: ANNA, access_token: "token-anna" };
const ok = (data = {}) => vi.fn(async () => ({ data, error: null }));

// Stands in for src/supabaseClient.js. tables holds what each table returns.
export function fakeSupabase({ signedIn = false } = {}) {
  const inserted = [];
  const query = (name) => {
    let one = false;
    const q = {
      then: (done, fail) => Promise.resolve({ data: one ? (supabase.tables[name] || [])[0] || null : supabase.tables[name] || [], error: supabase.errors[name] || null }).then(done, fail),
      insert: (row) => {
        inserted.push({ name, row });
        return { select: () => ({ single: async () => ({ data: { id: "new-id" }, error: supabase.errors[name] || null }) }) };
      },
      single: () => ((one = true), q),
      maybeSingle: () => ((one = true), q),
    };
    for (const step of ["select", "order", "eq", "limit"]) q[step] = () => q;
    return q;
  };
  const supabase = {
    tables: {},
    errors: {},
    inserted,
    from: query,
    auth: {
      getSession: vi.fn(async () => ({ data: { session: signedIn ? session : null } })),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signUp: ok({ user: ANNA, session: null }),
      signInWithPassword: ok({ user: ANNA, session }),
      signOut: ok(),
      resend: ok(),
      resetPasswordForEmail: ok(),
      updateUser: ok(),
    },
  };
  return supabase;
}

export const authError = (code, message = code) => async () => ({ data: {}, error: { code, message } });
