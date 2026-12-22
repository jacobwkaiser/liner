import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

/** Supabase for one request, signed in as whoever sent it. Never share it between requests. */
export async function serverSupabase(headers: Record<string, string> = {}) {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages cannot set cookies. proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** The signed-in person, checked against Supabase's signature. */
export async function currentUser(supabase: Awaited<ReturnType<typeof serverSupabase>>) {
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return claims?.sub ? { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : '' } : null;
}
