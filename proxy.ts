import { createServerClient, DEFAULT_COOKIE_OPTIONS } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { inTime, SUPABASE_KEY, SUPABASE_URL } from './lib/supabase/config';

// The app asks for one of these on every visit and after every sign-in.
const KEEP = ['/api/library', '/api/session'];
const SIGN_IN = /^sb-.+-auth-token(\.\d+)?$/;

/** Keeps people signed in by refreshing their session before it runs out. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const signedIn = request.cookies.getAll().some((c) => c.name.startsWith('sb-'));
  if (!SUPABASE_URL || !signedIn) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });
  const claims = (await inTime(supabase.auth.getClaims()))?.data?.claims;
  // Safari forgets a sign-in saved by the page itself after 7 days away. One saved by the server lasts.
  if (claims && KEEP.includes(request.nextUrl.pathname)) {
    for (const { name, value } of request.cookies.getAll()) {
      if (SIGN_IN.test(name) && value && !response.cookies.get(name)) response.cookies.set(name, value, DEFAULT_COOKIE_OPTIONS);
    }
  }
  return response;
}

export const config = {
  matcher: ['/', '/orbit', '/s/:path*', '/api/((?!media/|cover/).*)'],
};
