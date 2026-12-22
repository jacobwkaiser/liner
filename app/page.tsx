import { redirect } from 'next/navigation';
import Workspace from '@/components/Workspace';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  // Supabase falls back to the home page when it does not know the callback address yet.
  const { code, error_code } = await searchParams;
  if (typeof code === 'string') redirect(`/auth/callback?code=${encodeURIComponent(code)}`);
  if (error_code) redirect('/auth/callback');
  return <Workspace />;
}
