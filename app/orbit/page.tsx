import type { Metadata } from 'next';
import Workspace from '@/components/Workspace';

export const metadata: Metadata = { title: 'The orbit — orbit', description: 'Everyone’s songs around one sun. Look around and listen, no account needed.' };

/** The public orbit has its own address, so it can be shared and reloaded. */
export default function Page() {
  return <Workspace start="orbit" />;
}
