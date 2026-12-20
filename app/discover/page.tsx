import type { Metadata } from 'next';
import DiscoverClient from '@/components/DiscoverClient';

export const metadata: Metadata = {
  title: 'Discover — liner',
  description: 'A small, hand-picked shelf of projects shared by artists on liner. No feed. No noise. Just press play.',
};

export default function DiscoverPage() {
  return <DiscoverClient />;
}
