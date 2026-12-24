'use client';

import { Download, Minus, Pause, Play, Plus, Search, SkipBack, SkipForward, Trash2, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { downloadUrl } from '@/lib/client';
import { artistLine, cn, formatDuration, pluralize } from '@/lib/format';
import { hottestFirst, type Group, type GroupSong } from '@/lib/orbit/layout';
import { createScene, type Look, type Scene } from '@/lib/orbit/scene';
import { orbitRoom } from '@/lib/orbit/arrive';
import type { PlayerController } from '@/lib/useAudioPlayer';
import { Logo } from '../Logo';
import '../../app/styles/orbit.css';

const DAY = 86400000;
const ago = (at: number) => {
  const days = Math.floor((Date.now() - at) / DAY);
  return days < 1 ? 'today' : days === 1 ? 'yesterday' : days < 30 ? `${days} days ago` : days < 60 ? 'a month ago' : `${Math.floor(days / 30)} months ago`;
};
const tint = (song: GroupSong) => (song.hue ? { filter: `hue-rotate(${song.hue}deg)` } : undefined);

type Props = {
  group: Group;
  /** Your member id. */
  me: string;
  player: PlayerController;
  tabs: ReactNode;
  /** Shown under the members, for running the group. */
  tools?: ReactNode;
  /** Shown at the bottom left. */
  corner?: ReactNode;
  /** Fly to this song when it changes. `n` allows asking for the same song again. */
  goTo?: { id: string; n: number } | null;
  /** True while the player bar takes up the bottom of the window. */
  docked?: boolean;
  /** Pressing the logo. Without it, the logo shows the whole system again. */
  onHome?: () => void;
  onAdd: () => void;
  canRemove?: (song: GroupSong) => boolean;
  onRemove?: (song: GroupSong) => void;
  onVisiting?: (visiting: boolean) => void;
  onScene?: (scene: Scene) => void;
  /** Shown instead of the member list. */
  side?: (panel: { only: string | null; setOnly: (id: string | null) => void; close: () => void }) => ReactNode;
  /** More to do with the song you are visiting, under its buttons. */
  actions?: (song: GroupSong) => ReactNode;
  canDownload?: (song: GroupSong) => boolean;
  /** Said while there are no songs. */
  empty?: string;
  /** How songs are drawn. Set once, when the page opens. */
  look?: Look;
};

/** A solar system filling the window: its sun and its songs. Used for the public orbit, and by groups with a member list. */
export function GroupSpace({ group, me, player, tabs, tools, corner, goTo, docked, onHome, onAdd, canRemove, onRemove, onVisiting, onScene, side, actions, canDownload, empty, look = 'discs' }: Props) {
  const back = useRef<HTMLCanvasElement>(null), sun = useRef<HTMLCanvasElement>(null), front = useRef<HTMLCanvasElement>(null), names = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null), scene = useRef<Scene | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const [showPeople, setShowPeople] = useState(false);
  const byId = useMemo(() => new Map(group.songs.map((s) => [s.id, s])), [group]);
  const order = useMemo(() => (group.open ? hottestFirst(group.songs) : [...group.songs].sort((a, b) => b.addedAt - a.addedAt || a.id.localeCompare(b.id))).map((s) => s.id), [group]);
  const open = byId.get(openId ?? '') ?? null, hover = byId.get(hoverId ?? '') ?? null;
  const { currentId, isPlaying, playTrack, togglePlay, getTime, duration } = player;

  const leave = useCallback(() => {
    setOpenId(null);
    scene.current?.goHome();
  }, []);
  const visit = useCallback((id: string) => {
    if (!byId.has(id)) return;
    setOpenId(id);
    setShowPeople(false);
    scene.current?.visit(id);
    if (currentId !== id) playTrack(id, order);
    else if (!isPlaying) togglePlay();
  }, [byId, currentId, isPlaying, order, playTrack, togglePlay]);
  // The scene is made once, so it calls whatever is current.
  const calls = useRef({ visit, leave });
  calls.current = { visit, leave };

  useEffect(() => {
    if (!back.current || !sun.current || !front.current || !names.current) return;
    const made = createScene({ back: back.current, sun: sun.current, front: front.current, names: names.current }, {
      hover(song, x, y, r) {
        setHoverId(song?.id ?? null);
        const el = tip.current;
        if (!el || !song) return;
        const w = el.offsetWidth, right = x + r + 14 + w < innerWidth - 8;
        el.style.transform = `translate(${Math.round(right ? x + r + 14 : x - r - 14 - w)}px, ${Math.round(Math.min(innerHeight - 90, Math.max(8, y - 36)))}px)`;
      },
      open: (song) => calls.current.visit(song.id),
      leave: () => calls.current.leave(),
    }, look);
    scene.current = made;
    onScene?.(made);
    return () => {
      made.dispose();
      scene.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const room = () => scene.current?.setInsets(orbitRoom(!!docked, side ? 254 : 214));
    room();
    addEventListener('resize', room);
    return () => removeEventListener('resize', room);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docked]);

  useEffect(() => { scene.current?.setGroup(group); }, [group]);
  useEffect(() => { scene.current?.showOnly(only); }, [only, group]);
  const playingHere = currentId && byId.has(currentId) ? currentId : null;
  useEffect(() => {
    const song = playingHere ? byId.get(playingHere) : null;
    // Measured against the recording, so the ring still lines up if the saved length is a little off.
    scene.current?.setPlaying(song ? { id: song.id, playing: isPlaying, time: () => (duration ? (getTime() / duration) * song.seconds : 0) } : null);
  }, [playingHere, byId, isPlaying, duration, getTime]);

  // Up close, the camera follows the music from song to song.
  const was = useRef(currentId);
  useEffect(() => {
    const before = was.current;
    was.current = currentId;
    if (!openId || before === currentId) return;
    if (playingHere) {
      setOpenId(playingHere);
      scene.current?.visit(playingHere);
    }
  }, [currentId, playingHere, openId]);
  // The song you were visiting may be taken out.
  useEffect(() => { if (openId && !byId.has(openId)) leave(); }, [openId, byId, leave]);
  useEffect(() => { onVisiting?.(!!openId); }, [openId, onVisiting]);
  useEffect(() => { if (goTo) calls.current.visit(goTo.id); }, [goTo]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector('.modal-overlay, .np-overlay, .track-drawer') || (e.target as HTMLElement).closest?.('input, select, textarea, [role="slider"]')) return;
      if (e.key === 'Escape') leave();
      if (openId && e.key === 'ArrowRight') player.next();
      if (openId && e.key === 'ArrowLeft') player.prev();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, [leave, openId, player]);

  const addedBy = (song: GroupSong) => (song.memberId === me ? 'Added by you' : `Added by ${group.members.find((m) => m.id === song.memberId)?.name ?? 'someone'}`);
  const by = (song: GroupSong) => group.members.find((m) => m.id === song.memberId);
  const here = group.members.filter((m) => !m.left);
  return (
    <main className={cn('orbit-page', open && 'is-close', docked && 'is-docked')}>
      <canvas ref={back} className="orbit-layer" aria-hidden="true" />
      <canvas ref={sun} className="orbit-sun" aria-hidden="true" />
      <canvas ref={front} className="orbit-layer orbit-front" aria-hidden="true" />
      <div className="orbit-lines" />
      {/* The public orbit goes by the logo, so its sun needs no name beside the songs. */}
      {side && <h1 className="sr-only">The orbit</h1>}
      <div ref={names} className="orbit-names">
        {!side && <h1 data-sun="">{group.name}</h1>}
      </div>

      <header className="orbit-head">
        <Logo onClick={onHome ?? leave} label={onHome ? undefined : 'See the whole orbit'} title={onHome ? undefined : 'See the whole orbit'} />
        {tabs}
        <div className="orbit-tools">
          {!(side && open) && <button type="button" className="btn orbit-people-open" onClick={() => setShowPeople(!showPeople)} aria-expanded={showPeople}>{side ? <><Search size={15} /> Songs</> : <><Users size={15} /> {here.length}<span className="sr-only"> members</span></>}</button>}
          <button type="button" className="btn btn-primary" onClick={onAdd}><Plus size={16} /> Add Music</button>
        </div>
      </header>

      {!open && !group.songs.length && <p className="orbit-empty">{empty ?? `Nothing orbits this sun yet. Every song you add becomes a ${look === 'discs' ? 'disc' : 'planet'}.`}</p>}

      {side && <section className={cn('orbit-people is-wide', showPeople && 'is-open')} aria-label="Songs in the orbit" hidden={!!open}>{side({ only, setOnly, close: () => setShowPeople(false) })}</section>}
      {!open && !side && (
        <section className={cn('orbit-people', showPeople && 'is-open')} aria-label="Members">
          <h2>{pluralize(here.length, 'member')}, {pluralize(group.songs.length, 'song')}</h2>
          <ul>
            {group.members.map((m) => (
              <li key={m.id}>
                <button type="button" aria-pressed={only === m.id} onClick={() => setOnly(only === m.id ? null : m.id)} title={m.handle && `@${m.handle}`}>
                  <i style={{ background: m.color }} /> <span>{m.id === me ? 'You' : m.name}</span> {m.left && <em>left</em>} <small>{group.songs.filter((s) => s.memberId === m.id).length}</small>
                </button>
              </li>
            ))}
          </ul>
          {tools && <div className="orbit-people-tools">{tools}</div>}
        </section>
      )}

      <div ref={tip} className="orbit-tip" style={{ visibility: hover ? 'visible' : 'hidden' }}>
        {hover && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hover.thumb ?? hover.art} alt="" style={tint(hover)} />
            <div>
              <b>{hover.title}</b>
              {!!hover.artists?.length && <span className="song-artists">{artistLine(hover.artists)}</span>}
              <span>{addedBy(hover)}</span>
              <span>{ago(hover.addedAt)}{!!hover.plays && `, ${pluralize(hover.plays, 'play')} this week`}</span>
            </div>
          </>
        )}
      </div>

      {open && (
        <section className="orbit-card" aria-label={open.title}>
          <button type="button" className="icon-btn orbit-close" onClick={leave} aria-label={side ? 'Back to the whole orbit' : 'Back to the group'}><X size={16} /></button>
          <div className="orbit-card-top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.art} alt="" style={tint(open)} />
            <div>
              <h2>{open.title}</h2>
              {!!open.artists?.length && <p className="song-artists">{artistLine(open.artists)}</p>}
              <p>
                <i style={{ background: by(open)?.color }} /> {side && open.memberId !== me && by(open)
                  ? <>Added by <button type="button" className="rt-link" title={`Show only ${by(open)?.name}’s songs`} onClick={() => { setOnly(open.memberId); leave(); }}>{by(open)?.name}</button></>
                  : addedBy(open)}, {ago(open.addedAt)}
              </p>
              {side && <p>{open.plays ? `${pluralize(open.plays, 'play')} this week` : 'No plays this week yet'}</p>}
              {open.versions > 1 && !side && <p>Version {open.versions}. {look === 'discs' ? (open.versions === 2 ? 'The little disc is the older one.' : 'The little discs are older ones.') : open.versions === 2 ? 'The moon is the older one.' : 'The moons are older ones.'}</p>}
            </div>
          </div>
          {player.error && <p className="orbit-error" role="alert">{player.error}</p>}
          <div className="orbit-card-row">
            <button type="button" className="np-ctl" onClick={player.prev} aria-label="Previous song"><SkipBack size={16} /></button>
            <button type="button" className="tile-play orbit-ball" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>{isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
            <button type="button" className="np-ctl" onClick={player.next} aria-label="Next song"><SkipForward size={16} /></button>
            <span>{formatDuration(player.currentTime)} / {formatDuration(duration || open.seconds)}</span>
            {onRemove && canRemove?.(open) && <button type="button" className="icon-btn sm" onClick={() => onRemove(open)} aria-label={`Remove ${open.title} from the group`} title="Remove from the group"><Trash2 size={14} /></button>}
            {(!canDownload || canDownload(open)) && <a className="btn btn-sm" href={downloadUrl(open.url, open.title)} download><Download size={14} /> Download</a>}
          </div>
          {actions && <div className="orbit-card-more">{actions(open)}</div>}
        </section>
      )}

      {!open && (
        <footer className="orbit-foot">
          <div>{corner}</div>
          <div>
            <button type="button" className="icon-btn" onClick={() => scene.current?.zoomBy(1.5)} aria-label="Zoom out"><Minus size={16} /></button>
            <button type="button" className="icon-btn" onClick={() => scene.current?.zoomBy(1 / 1.5)} aria-label="Zoom in"><Plus size={16} /></button>
          </div>
        </footer>
      )}
    </main>
  );
}
