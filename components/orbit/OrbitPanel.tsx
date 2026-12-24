'use client';

import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { errorMessage } from '@/lib/client';
import { artistLine, pluralize } from '@/lib/format';
import { hottestFirst, type Group, type GroupMember, type GroupSong } from '@/lib/orbit/layout';
import type { OrbitSongs } from '@/lib/publicOrbit';

const TOP = 8;

/** Beside the public orbit: search, and what is hot or new. */
export function OrbitPanel({ group, total, me, only, onOnly, onSearch, onOpen, children }: {
  group: Group;
  total: number;
  /** Your id, or null when looking around without an account. */
  me: string | null;
  /** Whose songs are lit up. */
  only: string | null;
  onOnly: (id: string | null) => void;
  onSearch: (words: string) => Promise<OrbitSongs>;
  /** Flies to a song. `from` is the search it came from, as it may not be in the sky yet. */
  onOpen: (song: GroupSong, from?: OrbitSongs) => void;
  children?: React.ReactNode;
}) {
  const [words, setWords] = useState('');
  const [found, setFound] = useState<{ words: string; result: OrbitSongs; problem?: string } | null>(null);
  const asked = words.trim();
  useEffect(() => {
    if (!asked) return;
    let current = true;
    const timer = setTimeout(() => {
      onSearch(asked)
        .then((result) => { if (current) setFound({ words: asked, result }); })
        .catch((err) => { if (current) setFound({ words: asked, result: { songs: [], people: [] }, problem: errorMessage(err) }); });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, onSearch]);

  const top = useMemo(() => hottestFirst(group.songs), [group]);
  const hot = top.filter((s) => s.plays).slice(0, TOP);
  const fresh = useMemo(() => [...group.songs].sort((a, b) => b.addedAt - a.addedAt).slice(0, TOP), [group]);
  const mine = me ? group.songs.filter((s) => s.memberId === me).length : 0;
  const person = only && only !== me ? group.members.find((m) => m.id === only) : null;

  const list = (songs: GroupSong[], people: GroupMember[], from?: OrbitSongs) => (
    <ul>
      {songs.map((s) => {
        const who = people.find((m) => m.id === s.memberId);
        return (
          <li key={s.id}>
            <button type="button" onClick={() => onOpen(s, from)}>
              <i style={{ background: who?.color }} />
              <span className="orbit-row"><b>{s.title}</b><small>{artistLine(s.artists) || who?.name}</small></span>
              {!!s.plays && <small title={`${pluralize(s.plays, 'play')} this week`}>{s.plays.toLocaleString()}</small>}
            </button>
          </li>
        );
      })}
    </ul>
  );
  const result = asked && found?.words === asked ? found : null;
  return (
    <>
      <h2>{total.toLocaleString()} {total === 1 ? 'song' : 'songs'}</h2>
      <label className="orbit-search">
        <Search size={14} aria-hidden="true" />
        <span className="sr-only">Search the orbit</span>
        <input type="search" value={words} maxLength={80} placeholder="Song, artist, person" autoComplete="off" onChange={(e) => setWords(e.target.value)} />
      </label>
      {person && (
        <button type="button" className="orbit-only" onClick={() => onOnly(null)} aria-label={`Stop showing only ${person.name}’s songs`}>
          <i style={{ background: person.color }} /> <span>Only {person.name}</span> <X size={13} />
        </button>
      )}
      <div aria-live="polite">
        {asked ? (
          !result ? <p><Loader2 size={13} className="spin" /> Searching</p>
            : result.problem ? <p>{result.problem}</p>
              : result.result.songs.length ? list(result.result.songs, result.result.people, result.result)
                : <p>Nothing matches “{asked}”.</p>
        ) : (
          <>
            {hot.length > 0 && <><h3>Hot This Week <small>plays</small></h3>{list(hot, group.members)}</>}
            {!hot.length && fresh.length > 0 && <><h3>Newest</h3>{list(fresh, group.members)}</>}
          </>
        )}
      </div>
      {(mine > 0 || children) && (
        <div className="orbit-people-tools">
          {mine > 0 && <button type="button" className="btn btn-sm" aria-pressed={only === me} onClick={() => onOnly(only === me ? null : me)}>{only === me ? 'Show All' : `Just Mine (${mine})`}</button>}
          {children}
        </div>
      )}
    </>
  );
}
