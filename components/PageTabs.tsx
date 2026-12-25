import { Link2, Music, Trash2, Users, type LucideIcon } from 'lucide-react';
import { GROUPS_ON } from '@/lib/groups';
import type { View } from '@/lib/views';

/** The page buttons, drawn as glass balls, shared by the normal page header and the orbit. The logo leads to the orbit, so it has no tab. */
export function PageTabs({ view, trashCount, inviteCount, onNavigate }: {
  view: View;
  trashCount: number;
  inviteCount: number;
  onNavigate: (view: View) => void;
}) {
  // Projects and tracks belong to My Music, and a group to Groups.
  const current = view === 'group' ? 'groups' : view === 'project' || view === 'track' ? 'music' : view;
  const tab = (to: View, label: string, Icon: LucideIcon) => (
    <button type="button" aria-current={current === to ? 'page' : undefined} onClick={() => onNavigate(to)} data-tour={to}><i><Icon size={19} strokeWidth={2.4} /></i>{label}</button>
  );
  return (
    <nav className="rt-orbs" aria-label="Pages">
      {tab('music', 'My Music', Music)}
      {GROUPS_ON && tab('groups', inviteCount ? `Groups (${inviteCount})` : 'Groups', Users)}
      {tab('shares', 'Shared Links', Link2)}
      {tab('trash', trashCount ? `Trash (${trashCount})` : 'Trash', Trash2)}
    </nav>
  );
}
