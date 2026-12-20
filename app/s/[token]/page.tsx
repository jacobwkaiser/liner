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
      return { title: 'Link unavailable — liner' };
    }
    if (share.passwordHash) {
      return {
        title: 'Private listening room — liner',
        description: 'This link is protected with a password on liner.',
      };
    }
    const payload = buildSharePayload(db, share, publicOwner(db.user));
    if (!payload) return { title: 'Link unavailable — liner' };
    const title = `${payload.project.title} · shared by ${payload.owner.name} — liner`;
    const description =
      payload.project.description || `Listen to ${payload.project.title} on liner, a quiet home for music.`;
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
    return { title: 'Shared music — liner' };
  }
}

export default async function SharePage({ params }: PageProps) {
  const { token } = await params;
  return <SharePageClient token={token} />;
}
