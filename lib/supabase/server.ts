import { createServerClient } from '@supabase/ssr';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { inTime, SUPABASE_KEY, SUPABASE_URL } from './config';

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

/** Supabase could not be reached, so nobody knows yet whether this person is signed in. */
export class SignInUnknown extends Error {}

/** The signed-in person, checked against Supabase's signature. */
export async function currentUser(supabase: Awaited<ReturnType<typeof serverSupabase>>) {
  const answer = await inTime(supabase.auth.getClaims());
  if (!answer) throw new SignInUnknown('Supabase took too long.');
  const { data, error } = answer;
  if (error && (isAuthRetryableFetchError(error) || error.status === 429 || (error.status ?? 0) >= 500)) throw new SignInUnknown(error.message);
  const claims = data?.claims;
  return claims?.sub ? { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : '' } : null;
}
