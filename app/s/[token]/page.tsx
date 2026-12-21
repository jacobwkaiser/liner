import type { Metadata } from 'next';
import { SharePageClient } from '@/components/SharePageClient';
import { publicOwner, buildSharePayload } from '@/lib/share';
import { findShare, readDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  try {
    const db = await readDb();
    const share = findShare(db, token);
    if (!share || !share.active) {
      return { title: 'Link unavailable — orbit' };
    }
    if (share.passwordHash) {
      return {
        title: 'Private listening room — orbit',
        description: 'This link is protected with a password on orbit.',
      };
    }
    const payload = buildSharePayload(db, share, publicOwner(db.user));
    if (!payload) return { title: 'Link unavailable — orbit' };
    const title = `${payload.project.title} · shared by ${payload.owner.name} — orbit`;
    const description =
      payload.project.description || `Listen to ${payload.project.title} on orbit, a quiet home for music.`;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: [{ url: payload.project.artwork }],
      },
      twitter: { card: 'summary_large_image', title, description },
    };
  } catch {
    return { title: 'Shared music — orbit' };
  }
}

export default async function SharePage({ params }: PageProps) {
  const { token } = await params;
  return <SharePageClient token={token} />;
}
