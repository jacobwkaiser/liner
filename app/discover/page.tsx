import type { Metadata } from 'next';
import DiscoverClient from '@/components/DiscoverClient';

export const metadata: Metadata = {
  title: 'Discover — orbit',
  description: 'A small, hand-picked shelf of projects shared by artists on orbit. No feed. No noise. Just press play.',
};

export default function DiscoverPage() {
  return <DiscoverClient />;
}
