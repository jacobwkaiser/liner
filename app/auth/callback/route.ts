import { NextResponse } from 'next/server';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Where links in account emails land: confirming an email, or resetting a password. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const supabase = await serverSupabase();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const recovering = (data as { redirectType?: string | null }).redirectType === 'recovery';
      return NextResponse.redirect(new URL(recovering ? '/?account=reset' : '/', url.origin));
    }
    console.error('Email link failed:', error.message);
  }
  return NextResponse.redirect(new URL('/?account=link', url.origin));
}
