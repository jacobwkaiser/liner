'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { OrbitSpace } from '@/components/orbit/OrbitSpace';
import { PageTabs } from '@/components/PageTabs';
import { playable } from '@/lib/groups';
import type { Group, GroupSong } from '@/lib/orbit/layout';
import type { Scene } from '@/lib/orbit/scene';
import { rand } from '@/lib/orbit/world';
import { personColor } from '@/lib/publicOrbit';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import { fakeSong } from '../groups/fakeGroup';

const SIZES = [4, 40, 150, 400], DAY = 86400000;
const NAMES = ['You', 'Jules', 'Priya', 'Theo', 'Noor', 'Eli', 'Mara', 'Kit', 'Sam', 'Luz', 'Remy', 'Dev', 'Ada', 'Bo', 'Cleo', 'Finn', 'Gia', 'Hugo', 'Ivy', 'Jax', 'Kai', 'Lena', 'Milo', 'Nia', 'Otis', 'Pia', 'Quinn', 'Rosa', 'Sol', 'Tess'];

/** A few songs get most of the plays, as they would. */
function fakeOrbit(count: number): Group {
  const now = Date.now(), people = Math.min(NAMES.length, 2 + Math.ceil(count / 6));
  const members = NAMES.slice(0, people).map((name, i) => ({ id: `person-${i}`, name, handle: name.toLowerCase(), color: personColor(i) }));
  const songs = Array.from({ length: count }, (_, i) => ({
    ...fakeSong(i, members[Math.floor(rand(i, 41) * people)].id, now - 200 * rand(i, 42) ** 2.1 * DAY),
    plays: rand(i, 43) > 0.55 ? Math.round(240 * rand(i, 44) ** 6) : 0, download: rand(i, 45) > 0.6,
  }));
  return { id: `sample-${count}`, name: 'orbit', open: true, members, songs };
}

export function OrbitSample() {
  const [group, setGroup] = useState<Group | null>(null), [goTo, setGoTo] = useState<{ id: string; n: number } | null>(null);
  const player = useAudioPlayer(useMemo(() => group?.songs.map(playable) ?? [], [group]));
  useEffect(() => {
    const wanted = Number(new URLSearchParams(location.search).get('songs'));
    setGroup(fakeOrbit(Number.isInteger(wanted) && wanted > 0 && wanted <= 400 ? wanted : 40));
  }, []);
  const keep = useCallback((scene: Scene) => { (window as unknown as { orbitSample?: Scene }).orbitSample = scene; }, []);
  const search = useCallback(async (words: string) => {
    const q = words.toLowerCase(), who = new Map(group?.members.map((m) => [m.id, m.name.toLowerCase()]));
    return { songs: (group?.songs ?? []).filter((s) => s.title.toLowerCase().includes(q) || who.get(s.memberId)?.includes(q)).slice(0, 30), people: group?.members ?? [] };
  }, [group]);
  if (!group) return null;
  const change = (id: string, patch: Partial<GroupSong>) => setGroup({ ...group, songs: group.songs.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const heat = () => {
    const cold = [...group.songs].sort((a, b) => (a.plays ?? 0) - (b.plays ?? 0) || a.addedAt - b.addedAt)[0];
    change(cold.id, { plays: Math.max(...group.songs.map((s) => s.plays ?? 0), 10) + 20 });
  };
  return (
    <>
      <OrbitSpace
        key={group.id}
        group={group}
        total={group.songs.length}
        me="person-0"
        player={player}
        goTo={goTo}
        tabs={<PageTabs view="orbit" trashCount={0} inviteCount={0} onNavigate={() => undefined} />}
        onAdd={() => setGroup({ ...group, songs: [...group.songs, fakeSong(1000 + group.songs.length, 'person-0', Date.now())] })}
        onScene={keep}
        onSearch={search}
        onOpen={(song) => setGoTo({ id: song.id, n: Date.now() })}
        onReport={() => undefined}
        onRemove={(song) => setGroup({ ...group, songs: group.songs.filter((s) => s.id !== song.id) })}
        onDownload={(song, download) => change(song.id, { download })}
        corner={(
          <div className="orbit-sample">
            <span>Sample size</span>
            {SIZES.map((n) => (
              <button
                key={n}
                type="button"
                className="btn btn-sm"
                aria-pressed={group.id === `sample-${n}`}
                onClick={() => {
                  setGroup(fakeOrbit(n));
                  history.replaceState(null, '', `?songs=${n}`);
                }}
              >
                {n}
              </button>
            ))}
            <button type="button" className="btn btn-sm" onClick={heat} title="Gives the coldest song a lot of plays">Make One Hot</button>
          </div>
        )}
      />
      <audio ref={player.audioRef} />
    </>
  );
}
