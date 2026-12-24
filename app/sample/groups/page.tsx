import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GroupSample } from './GroupSample';

export const metadata: Metadata = { title: 'Group sample — orbit' };

/** A made-up group for judging the look. It never exists on the live site. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <GroupSample />;
}
