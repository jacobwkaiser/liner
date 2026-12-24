'use client';

import { Flag, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Group, GroupSong } from '@/lib/orbit/layout';
import type { Scene } from '@/lib/orbit/scene';
import type { OrbitSongs } from '@/lib/publicOrbit';
import type { PlayerController } from '@/lib/useAudioPlayer';
import { GroupSpace } from '../groups/GroupSpace';
import { OrbitPanel } from './OrbitPanel';

type Props = {
  group: Group;
  /** Every song in the orbit, including older ones only found by searching. */
  total: number;
  me: string | null;
  /** May take down anyone's song. */
  admin?: boolean;
  reports?: number;
  player: PlayerController;
  tabs: ReactNode;
  corner?: ReactNode;
  goTo?: { id: string; n: number } | null;
  docked?: boolean;
  onHome?: () => void;
  onAdd: () => void;
  onVisiting?: (visiting: boolean) => void;
  onScene?: (scene: Scene) => void;
  onSearch: (words: string) => Promise<OrbitSongs>;
  onOpen: (song: GroupSong, from?: OrbitSongs) => void;
  onReport: (song: GroupSong) => void;
  onRemove: (song: GroupSong) => void;
  onDownload: (song: GroupSong, allowed: boolean) => void;
  onReports?: () => void;
};

/** The public orbit: everyone's songs around one sun. Played songs drift in and warm up. */
export function OrbitSpace({ group, total, me, admin, reports, onSearch, onOpen, onReport, onRemove, onDownload, onReports, ...rest }: Props) {
  return (
    <GroupSpace
      {...rest}
      group={group}
      me={me ?? ''}
      look="discs"
      empty="Nothing orbits this sun yet. Add a song and it becomes the first disc."
      canDownload={(song) => !!song.download || song.memberId === me}
      side={({ only, setOnly, close }) => (
        <OrbitPanel
          group={group}
          total={total}
          me={me}
          only={only}
          onOnly={setOnly}
          onSearch={onSearch}
          onOpen={(song, from) => {
            close();
            onOpen(song, from);
          }}
        >
          {admin && <button type="button" className="btn btn-sm" onClick={onReports}>{reports ? `Reports (${reports})` : 'Reports'}</button>}
        </OrbitPanel>
      )}
      actions={(song) => (song.memberId === me ? (
        <>
          <label><input type="checkbox" checked={!!song.download} onChange={(e) => onDownload(song, e.target.checked)} /> Let people download it</label>
          <button type="button" className="btn btn-sm" onClick={() => onRemove(song)}><Trash2 size={13} /> Take It Out</button>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-sm" onClick={() => onReport(song)}><Flag size={13} /> Report</button>
          {admin && <button type="button" className="btn btn-sm" onClick={() => onRemove(song)}><Trash2 size={13} /> Take It Down</button>}
        </>
      ))}
    />
  );
}
