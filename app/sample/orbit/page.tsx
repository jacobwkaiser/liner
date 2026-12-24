import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OrbitSample } from './OrbitSample';

export const metadata: Metadata = { title: 'Orbit sample — orbit' };

/** The public orbit with made-up people and songs, for judging the look. It never exists on the live site. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <OrbitSample />;
}
