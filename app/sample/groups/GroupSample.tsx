'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { GroupSpace } from '@/components/groups/GroupSpace';
import { PageTabs } from '@/components/PageTabs';
import { playable } from '@/lib/groups';
import type { Group } from '@/lib/orbit/layout';
import type { Look, Scene } from '@/lib/orbit/scene';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import { fakeGroup, fakeSong } from './fakeGroup';

const SIZES = [3, 30, 100, 300];

/**
 * The real group page with made-up people and songs, for judging the look at different sizes. Songs are
 * discs here; add `?look=planets` to compare with the planets the app shows. `?songs=` takes any number up to 300.
 */
export function GroupSample() {
  const [group, setGroup] = useState<Group | null>(null);
  const [look, setLook] = useState<Look>('discs');
  const player = useAudioPlayer(useMemo(() => group?.songs.map(playable) ?? [], [group]));
  useEffect(() => {
    const asked = new URLSearchParams(location.search), wanted = Number(asked.get('songs'));
    setLook(asked.get('look') === 'planets' ? 'planets' : 'discs');
    setGroup(fakeGroup(Number.isInteger(wanted) && wanted > 0 && wanted <= 300 ? wanted : 30));
  }, []);
  const keep = useCallback((scene: Scene) => { (window as unknown as { orbitSample?: Scene }).orbitSample = scene; }, []);
  if (!group) return null;
  return (
    <>
      <GroupSpace
        key={`${group.id} ${look}`}
        look={look}
        group={group}
        me="member-0"
        player={player}
        tabs={<PageTabs view="group" trashCount={0} inviteCount={0} onNavigate={() => undefined} />}
        onAdd={() => setGroup({ ...group, songs: [...group.songs, fakeSong(1000 + group.songs.length, 'member-0', Date.now())] })}
        onScene={keep}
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
                  setGroup(fakeGroup(n));
                  history.replaceState(null, '', look === 'planets' ? `?songs=${n}&look=planets` : `?songs=${n}`);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        )}
      />
      <audio ref={player.audioRef} />
    </>
  );
}
