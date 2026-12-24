'use client';

import { AlertCircle, Copy, Loader2, Search, Upload } from 'lucide-react';
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { errorMessage } from '@/lib/client';
import { artistLine, formatDuration, pluralize, tracksForProject } from '@/lib/format';
import type { GroupPeek, OpenGroup } from '@/lib/groups';
import type { Group } from '@/lib/orbit/layout';
import type { LibraryData } from '@/lib/types';
import { Modal } from '../Modal';

/** Runs one thing at a time and keeps what went wrong. */
function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await task();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}

const Problem = ({ children }: { children: ReactNode }) => (children ? <div className="form-error" role="alert"><AlertCircle size={15} /> {children}</div> : null);

export function NewGroupModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useTask();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && !busy) void run(() => onCreate(name.trim()));
  };
  return (
    <Modal title="New Group" size="sm" onClose={onClose}>
      <form onSubmit={submit} className="group-form">
        <label className="field">
          <span className="field-label">Name</span>
          <input type="text" autoFocus value={name} maxLength={40} placeholder="Basement Club" onChange={(e) => setName(e.target.value)} />
          <span className="field-hint">This is the name of your sun. You can change it later.</span>
        </label>
        <Problem>{error}</Problem>
        <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>{busy && <Loader2 size={16} className="spin" />} Create Group</button>
      </form>
    </Modal>
  );
}

export function JoinGroupModal({ peek, onClose, onJoin }: { peek: GroupPeek; onClose: () => void; onJoin: () => Promise<void> }) {
  const { busy, error, run } = useTask();
  return (
    <Modal title={`Join ${peek.name}?`} size="sm" onClose={onClose}>
      <div className="group-form">
        <p><b>{peek.from}</b> made this group. It has {pluralize(peek.members, 'member')}.</p>
        <p>Members can play and download the songs you add here. The rest of your music stays private.</p>
        <Problem>{error}</Problem>
        <div className="group-row">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(onJoin)}>{busy && <Loader2 size={16} className="spin" />} Join Group</button>
          <button type="button" className="btn" onClick={onClose}>Not Now</button>
        </div>
      </div>
    </Modal>
  );
}

export function LeaveGroupModal({ group, songs, onClose, onLeave }: { group: OpenGroup; songs: number; onClose: () => void; onLeave: (takeSongs: boolean) => Promise<void> }) {
  const { busy, error, run } = useTask();
  return (
    <Modal title={`Leave ${group.name}?`} size="sm" onClose={onClose}>
      <div className="group-form">
        <p>You won’t be able to see the group or play its songs any more.</p>
        {songs > 0 && <p>You added {pluralize(songs, 'song')}. Take {songs === 1 ? 'it' : 'them'} with you, or leave {songs === 1 ? 'it' : 'them'} for the others to play? You can still take {songs === 1 ? 'it' : 'them'} back later.</p>}
        <Problem>{error}</Problem>
        <div className="group-row">
          <button type="button" className="btn" disabled={busy} onClick={() => void run(() => onLeave(true))}>{songs ? 'Leave and Take My Songs' : 'Leave Group'}</button>
          {songs > 0 && <button type="button" className="btn" disabled={busy} onClick={() => void run(() => onLeave(false))}>Leave My Songs Here</button>}
        </div>
      </div>
    </Modal>
  );
}

type ManageProps = {
  group: OpenGroup;
  me: string;
  onClose: () => void;
  onRename: (name: string) => Promise<void>;
  onInvite: (handle: string) => Promise<void>;
  onCopyLink: () => void;
  onNewLink: () => Promise<void>;
  onRemovePerson: (person: { id: string; name: string }, member: boolean) => void;
  onDelete: () => void;
};

/** For the creator: the name, who is in, and how others get in. */
export function ManageGroupModal({ group, me, onClose, onRename, onInvite, onCopyLink, onNewLink, onRemovePerson, onDelete }: ManageProps) {
  const [name, setName] = useState(group.name);
  const [handle, setHandle] = useState('');
  const task = useTask();
  const others = group.members.filter((m) => m.id !== me);
  return (
    <Modal title="Members and settings" size="md" onClose={onClose}>
      <div className="group-form">
        <section>
          <h3>Invite with a link</h3>
          <div className="group-row">
            <input type="text" readOnly aria-label="Invite link" value={`${location.origin}/join/${group.token}`} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn btn-primary" onClick={onCopyLink}><Copy size={14} /> Copy</button>
          </div>
          <p className="field-hint">Anyone with this link can join. <button type="button" className="rt-link" disabled={task.busy} onClick={() => void task.run(onNewLink)}>Make a new link</button> to stop the old one from working.</p>
        </section>
        <section>
          <h3>Invite by username</h3>
          <form
            className="group-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (handle.trim()) void task.run(() => onInvite(handle.trim())).then((ok) => { if (ok) setHandle(''); });
            }}
          >
            <input type="text" aria-label="Username" value={handle} maxLength={25} placeholder="@username" autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setHandle(e.target.value)} />
            <button type="submit" className="btn" disabled={task.busy || !handle.trim()}>Invite</button>
          </form>
          <Problem>{task.error}</Problem>
        </section>
        {(others.length > 0 || !!group.invited?.length) && (
          <section>
            <h3>People</h3>
            <ul className="group-people">
              {others.map((m) => (
                <li key={m.id}>
                  <i style={{ background: m.color }} /> <span>{m.name} <small>@{m.handle}{m.left && ', left'}</small></span>
                  <button type="button" className="btn btn-sm" onClick={() => onRemovePerson(m, true)} aria-label={`Remove ${m.name}`}>Remove</button>
                </li>
              ))}
              {group.invited?.map((p) => (
                <li key={p.id}>
                  <i /> <span>{p.name} <small>@{p.handle}, invited</small></span>
                  <button type="button" className="btn btn-sm" onClick={() => onRemovePerson(p, false)} aria-label={`Cancel the invite for ${p.name}`}>Cancel</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3>Name</h3>
          <form className="group-row" onSubmit={(e) => { e.preventDefault(); void task.run(() => onRename(name.trim())); }}>
            <input type="text" aria-label="Group name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <button type="submit" className="btn" disabled={task.busy || !name.trim() || name.trim() === group.name}>Rename</button>
          </form>
        </section>
        <button type="button" className="btn btn-danger group-delete" onClick={onDelete}>Delete Group</button>
      </div>
    </Modal>
  );
}

/** Picks songs from your own library to put in a group or the public orbit. */
export function AddSongsModal({ data, group, title, note, picked: start, children, onClose, onAdd, onUpload }: {
  data: LibraryData;
  group: Pick<Group, 'name' | 'songs'>;
  title?: string;
  /** What adding a song means for its privacy. */
  note?: ReactNode;
  /** Songs that are ticked to begin with. */
  picked?: string[];
  children?: ReactNode;
  onClose: () => void;
  onAdd: (trackIds: string[]) => Promise<void>;
  onUpload: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set(start));
  const [query, setQuery] = useState('');
  const { busy, error, run } = useTask();
  const there = useMemo(() => new Set(group.songs.map((s) => s.id)), [group]);
  const q = query.trim().toLowerCase();
  const sections = useMemo(() => {
    const free = data.tracks.filter((t) => !t.deletedAt && !there.has(t.id));
    const projects = data.projects.filter((p) => !p.deletedAt);
    const known = new Set(projects.map((p) => p.id));
    const match = (title: string, ...more: string[]) => !q || [title, ...more].some((s) => s.toLowerCase().includes(q));
    return [
      ...projects.map((p) => ({ id: p.id, title: p.title, tracks: tracksForProject(data.tracks, p.id).filter((t) => !there.has(t.id) && match(t.title, p.title, artistLine(t.artists))) })),
      { id: '', title: 'Singles', tracks: free.filter((t) => (!t.projectId || !known.has(t.projectId)) && match(t.title, artistLine(t.artists))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) },
    ].filter((s) => s.tracks.length);
  }, [data, there, q]);
  const toggle = (ids: string[]) => setPicked((was) => {
    const next = new Set(was), all = ids.every((id) => was.has(id));
    ids.forEach((id) => (all ? next.delete(id) : next.add(id)));
    return next;
  });
  return (
    <Modal
      title={title ?? `Add music to ${group.name}`}
      size="md"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn" onClick={onUpload}><Upload size={14} /> Upload New</button>
          <button type="button" className="btn btn-primary" disabled={busy || !picked.size} onClick={() => void run(() => onAdd([...picked]))}>
            {busy && <Loader2 size={16} className="spin" />} {picked.size ? `Add ${pluralize(picked.size, 'Song')}` : 'Add Songs'}
          </button>
        </>
      )}
    >
      <div className="group-form">
        {note ?? <p>Members can play and download what you add. Your notes, older versions and the rest of your music stay private.</p>}
        {(sections.length > 0 || q) && (
          <label className="group-search"><Search size={15} /><span className="sr-only">Search your music</span><input type="search" value={query} placeholder="Search your music" onChange={(e) => setQuery(e.target.value)} /></label>
        )}
        <Problem>{error}</Problem>
        {sections.length ? (
          <div className="group-pick">
            {sections.map((s) => (
              <fieldset key={s.id}>
                <legend>
                  <span>{s.title}</span>
                  {s.tracks.length > 1 && <button type="button" className="rt-link" onClick={() => toggle(s.tracks.map((t) => t.id))}>{s.tracks.every((t) => picked.has(t.id)) ? 'None' : 'All'}</button>}
                </legend>
                {s.tracks.map((t) => (
                  <label key={t.id}>
                    <input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle([t.id])} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.artwork} alt="" loading="lazy" />
                    <span>{t.title}{!!t.artists?.length && <small>{artistLine(t.artists)}</small>}</span>
                    <small>{formatDuration(t.duration)}</small>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        ) : <p>{q ? `Nothing matches “${query.trim()}”.` : 'Everything in your music is already here. Upload something new.'}</p>}
        {children}
      </div>
    </Modal>
  );
}
