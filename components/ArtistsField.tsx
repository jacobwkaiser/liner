'use client';

import { Loader2, X } from 'lucide-react';
import { useId, useState } from 'react';
import type { Artist } from '@/lib/types';

const same = (a: Artist, b: Artist) => (a.handle || b.handle ? a.handle === b.handle : a.name.toLowerCase() === b.name.toLowerCase());

/** Tags artists on a song: type a name and press Enter, or @username for someone on orbit. */
export function ArtistsField({ artists, known, onSave }: {
  artists: Artist[];
  /** Artists tagged elsewhere, offered while typing. */
  known: Artist[];
  onSave: (artists: Artist[]) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useId();
  const offers = Array.from(new Set(known.map((a) => (a.handle ? `@${a.handle}` : a.name)))).sort();

  const save = async (next: Artist[]) => {
    setBusy(true);
    const ok = await onSave(next);
    setBusy(false);
    return ok;
  };
  const add = async () => {
    if (busy) return;
    const next = [...artists];
    for (const part of draft.split(',').map((p) => p.trim()).filter(Boolean)) {
      const artist = part.startsWith('@') ? { name: part, handle: part.slice(1).toLowerCase() } : { name: part };
      if (!next.some((a) => same(a, artist))) next.push(artist);
    }
    if (next.length === artists.length || await save(next)) setDraft('');
  };

  return (
    <div className="drawer-field full artists-field">
      <label className="field-label" htmlFor={`${list}-in`}>Artists</label>
      {artists.length > 0 && (
        <ul>
          {artists.map((a) => (
            <li key={a.handle ?? a.name}>
              {a.name}{a.handle && a.name !== `@${a.handle}` && <small>@{a.handle}</small>}
              <button type="button" disabled={busy} onClick={() => void save(artists.filter((x) => x !== a))} aria-label={`Remove ${a.name}`}><X size={12} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="artists-add">
        <input
          id={`${list}-in`}
          type="text"
          value={draft}
          list={list}
          maxLength={120}
          placeholder="Name or @username"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            void add();
          }}
        />
        <button type="button" className="btn" disabled={busy || !draft.trim()} onClick={() => void add()}>{busy ? <Loader2 size={14} className="spin" /> : null} Add</button>
      </div>
      <datalist id={list}>{offers.map((name) => <option key={name} value={name} />)}</datalist>
      <span className="drawer-field-hint">Tagging someone doesn’t let them hear the song.</span>
    </div>
  );
}
