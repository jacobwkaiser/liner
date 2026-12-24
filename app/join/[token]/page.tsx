import { redirect } from 'next/navigation';

/** An invite link to a group. The app asks before joining, after logging in if needed. */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  redirect(`/?join=${encodeURIComponent((await params).token)}`);
}
