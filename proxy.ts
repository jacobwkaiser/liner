import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SUPABASE_KEY, SUPABASE_URL } from './lib/supabase/config';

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
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ['/', '/discover', '/s/:path*', '/api/((?!media/|cover/).*)'],
};
