'use client';

import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

let watching = false;

/** Supabase for the browser. The library keeps one shared copy. */
export function browserSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Accounts are not set up here yet. Copy .env.example to .env.local and restart.');
  }
  const client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  if (!watching && typeof window !== 'undefined') {
    watching = true;
    client.auth.onAuthStateChange((event) => {
      // The page just renewed the sign-in. Let the server save it, so it lasts (see proxy.ts).
      if (event === 'TOKEN_REFRESHED') void fetch('/api/session', { method: 'POST' }).catch(() => undefined);
    });
  }
  return client;
}
