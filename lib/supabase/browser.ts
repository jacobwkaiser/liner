'use client';

import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

/** Supabase for the browser. The library keeps one shared copy. */
export function browserSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Accounts are not set up here yet. Copy .env.example to .env.local and restart.');
  }
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}
