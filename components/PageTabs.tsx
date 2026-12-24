import { GROUPS_ON } from '@/lib/groups';
import type { View } from '@/lib/views';

/** The page tabs, shared by the normal page header and the orbit. The logo leads to the orbit, so it has no tab. */
export function PageTabs({ view, trashCount, inviteCount, onNavigate }: {
  view: View;
  trashCount: number;
  inviteCount: number;
  onNavigate: (view: View) => void;
}) {
  // Projects and tracks belong to My Music, and a group to Groups.
  const current = view === 'group' ? 'groups' : view === 'project' || view === 'track' ? 'music' : view;
  const tab = (to: View, label: string) => (
    <button type="button" aria-current={current === to ? 'page' : undefined} onClick={() => onNavigate(to)}>{label}</button>
  );
  return (
    <nav className="rt-tabs" aria-label="Pages">
      {tab('music', 'My Music')}
      {GROUPS_ON && tab('groups', inviteCount ? `Groups (${inviteCount})` : 'Groups')}
      {tab('shares', 'Shared Links')}
      {tab('trash', trashCount ? `Trash (${trashCount})` : 'Trash')}
    </nav>
  );
}
