'use client';

import { Loader2, Plus } from 'lucide-react';
import { useState } from 'react';
import type { GroupList } from '@/lib/groups';
import { pluralize } from '@/lib/format';
import { seedOf } from '@/lib/orbit/layout';
import { LittleSun } from './LittleSun';

/** Every group you are in, each as a little sun you click to enter. */
export function GroupsView({ demo, list, problem, onOpen, onNew, onAnswer, onTakeBack, onRetry }: {
  demo: boolean;
  list: GroupList | null;
  problem: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onAnswer: (id: string, join: boolean) => Promise<void>;
  onTakeBack: (id: string, name: string) => void;
  onRetry: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const answer = async (id: string, join: boolean) => {
    setBusy(id);
    await onAnswer(id, join);
    setBusy(null);
  };
  if (demo || (problem && !list)) {
    return (
      <div className="music">
        <div className="empty-panel">
          <h2>{demo ? 'Groups need a real account.' : 'Your groups couldn’t open.'}</h2>
          <p>{demo ? 'This is the testing library. Log in with your own account to make a group.' : problem}</p>
          {!demo && <button type="button" className="btn" onClick={onRetry}>Try Again</button>}
        </div>
      </div>
    );
  }
  if (!list) return <div className="music groups-wait" role="status" aria-label="Loading your groups"><Loader2 className="spin" /></div>;
  return (
    <div className="music groups">
      <div className="music-bar">
        <h1>Groups</h1>
        <button type="button" className="btn btn-primary" onClick={onNew}><Plus size={16} /> New Group</button>
      </div>

      {list.invites.map((invite) => (
        <div className="group-note" key={invite.id}>
          <p><b>{invite.from}</b> (@{invite.handle}) invited you to <b>{invite.name}</b>.</p>
          <button type="button" className="btn" disabled={busy === invite.id} onClick={() => void answer(invite.id, true)}>Join</button>
          <button type="button" className="btn" disabled={busy === invite.id} onClick={() => void answer(invite.id, false)}>No Thanks</button>
        </div>
      ))}

      {list.groups.length ? (
        <ul className="group-suns">
          {list.groups.map((group) => (
            <li key={group.id}>
              <button type="button" onClick={() => onOpen(group.id)}>
                <LittleSun colors={group.colors} songs={group.songs} seed={seedOf(group.id)} />
                <strong>{group.name}</strong>
                <span>{pluralize(group.colors.length, 'member')}, {pluralize(group.songs, 'song')}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-panel">
          <LittleSun colors={[0, 1, 2]} songs={9} seed={4} />
          <h2>No groups yet.</h2>
          <p>A group is a solar system you fill with friends. Every song someone adds becomes a planet, and only members can see or hear it.</p>
          <button type="button" className="btn" onClick={onNew}><Plus size={16} /> New Group</button>
        </div>
      )}

      {list.left.map((group) => (
        <div className="group-note is-quiet" key={group.id}>
          <p>You left <b>{group.name}</b>, and {group.songs === 1 ? 'one of your songs is' : `${group.songs} of your songs are`} still there.</p>
          <button type="button" className="btn" onClick={() => onTakeBack(group.id, group.name)}>{group.songs === 1 ? 'Take It Back' : 'Take Them Back'}</button>
        </div>
      ))}
    </div>
  );
}
