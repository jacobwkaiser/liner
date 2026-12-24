'use client';

import { LayoutGrid, List, Pause, Pin, Play, Plus, Upload } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { artistLine, cn, formatDuration, pluralize, sumDuration, tracksForProject } from '@/lib/format';
import type { LibraryData, Project, Track } from '@/lib/types';
import { TrackTable } from '../TrackTable';

type MusicViewProps = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onTogglePinTrack: (trackId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onAddMusic: () => void;
  onNewProject: () => void;
};

const SORTS = {
  recent: 'Recently updated',
  added: 'Recently added',
  title: 'Title A–Z',
  plays: 'Most played',
  duration: 'Longest first',
};
type SortKey = keyof typeof SORTS;
type Layout = 'grid' | 'list';

/** One square in the grid: a whole project, or a single track. */
type Tile = {
  id: string;
  title: string;
  artwork: string;
  caption: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  plays: number;
  duration: number;
  project: Project | null;
  /** What the play button plays, in order. */
  tracks: Track[];
};

const LAYOUT_KEY = 'orbit.music.layout';
const SORT_KEY = 'orbit.music.sort';

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be off; the choice still holds for this visit.
  }
}

type Sortable = Pick<Tile, 'title' | 'createdAt' | 'updatedAt' | 'plays' | 'duration'> & { pinned?: boolean };

/** Pinned things come first, whatever the order. */
function compare(sort: SortKey) {
  return (a: Sortable, b: Sortable) => {
    const pin = Number(!!b.pinned) - Number(!!a.pinned);
    if (pin) return pin;
    switch (sort) {
      case 'added': return b.createdAt.localeCompare(a.createdAt);
      case 'title': return a.title.localeCompare(b.title);
      case 'plays': return b.plays - a.plays;
      case 'duration': return b.duration - a.duration;
      default: return b.updatedAt.localeCompare(a.updatedAt);
    }
  };
}

/**
 * Home: all of your music as a grid of covers. Each project is one square and so is each track that
 * is not in a project. Searching looks inside projects too. The list shows every track as a row.
 */
export const MusicView = memo(function MusicView({
  data,
  currentId,
  isPlaying,
  onPlayTrack,
  onTogglePinTrack,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  onOpenProject,
  onAddMusic,
  onNewProject,
}: MusicViewProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('recent');
  const [layout, setLayout] = useState<Layout>('grid');

  useEffect(() => {
    try {
      if (localStorage.getItem(LAYOUT_KEY) === 'list') setLayout('list');
      const saved = localStorage.getItem(SORT_KEY);
      if (saved && Object.hasOwn(SORTS, saved)) setSort(saved as SortKey);
    } catch {
      // Storage may be off; start with the grid.
    }
  }, []);

  const q = query.trim().toLowerCase();
  const tracks = useMemo(() => data.tracks.filter((t) => !t.deletedAt), [data.tracks]);
  const projects = useMemo(() => data.projects.filter((p) => !p.deletedAt), [data.projects]);
  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.title])), [projects]);

  const tiles = useMemo(() => {
    const has = (...parts: string[]) => parts.some((part) => part.toLowerCase().includes(q));
    const list: Tile[] = [];
    for (const project of projects) {
      if (q && !has(project.title, project.description, ...project.tags)) continue;
      const inside = tracksForProject(data.tracks, project.id);
      list.push({
        id: project.id,
        title: project.title,
        artwork: project.artwork,
        caption: pluralize(inside.length, 'track'),
        pinned: !!project.pinned,
        createdAt: project.createdAt,
        // Working on a track inside counts as working on the project.
        updatedAt: inside.reduce((latest, t) => (t.updatedAt > latest ? t.updatedAt : latest), project.updatedAt),
        plays: inside.reduce((sum, t) => sum + t.plays, 0),
        duration: sumDuration(inside),
        project,
        tracks: inside,
      });
    }
    for (const track of tracks) {
      const projectName = track.projectId ? projectNames.get(track.projectId) : undefined;
      if (q ? !has(track.title, track.notes, track.musicalKey, artistLine(track.artists)) : projectName) continue;
      list.push({
        id: track.id,
        title: track.title,
        artwork: track.artwork,
        caption: [artistLine(track.artists), projectName, formatDuration(track.duration)].filter(Boolean).join(' · '),
        pinned: !!track.pinned,
        createdAt: track.createdAt,
        updatedAt: track.updatedAt,
        plays: track.plays,
        duration: track.duration,
        project: null,
        tracks: [track],
      });
    }
    return list.sort(compare(sort));
  }, [data.tracks, projects, projectNames, tracks, q, sort]);

  const rows = useMemo(
    () => tracks
      .filter((t) => !q || [t.title, t.notes, t.musicalKey, artistLine(t.artists), projectNames.get(t.projectId ?? '') ?? '']
        .some((part) => part.toLowerCase().includes(q)))
      .sort(compare(sort)),
    [tracks, projectNames, q, sort],
  );

  const playTile = (tile: Tile) => {
    if (tile.project) {
      // Pressing pause on a project pauses whichever of its tracks is playing.
      const current = tile.tracks.find((t) => t.id === currentId) ?? tile.tracks[0];
      if (current) onPlayTrack(current.id, tile.tracks.map((t) => t.id));
      return;
    }
    // A single track carries on into the other single tracks, in the order shown.
    onPlayTrack(tile.id, tiles.filter((t) => !t.project).map((t) => t.id));
  };

  const empty = !tracks.length && !projects.length;
  const nothingFound = !!q && !(layout === 'grid' ? tiles : rows).length;

  return (
    <div className="music">
      <h1 className="sr-only">My Music</h1>
      <div className="music-bar" role="search">
        <input
          id="music-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your music"
          aria-label="Search your music"
        />
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as SortKey);
            remember(SORT_KEY, e.target.value);
          }}
          aria-label="Sort"
        >
          {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <div className="music-layout" role="group" aria-label="Show as">
          {([['grid', 'Grid', LayoutGrid], ['list', 'List', List]] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              className="icon-btn"
              aria-pressed={layout === key}
              aria-label={label}
              title={label}
              onClick={() => {
                setLayout(key);
                remember(LAYOUT_KEY, key);
              }}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
        <div className="music-add">
          <button type="button" className="btn" onClick={onNewProject}>New Project</button>
          <button type="button" className="btn btn-primary" onClick={onAddMusic}><Plus size={16} /> Add Music</button>
        </div>
      </div>

      {empty ? (
        <div className="empty-panel">
          <span className="empty-icon"><Upload size={26} /></span>
          <h2>No music yet.</h2>
          <p>Add a demo, a rough mix or a voice memo. Everything stays private until you share it.</p>
          <button type="button" className="btn btn-primary" onClick={onAddMusic}><Plus size={16} /> Add Music</button>
        </div>
      ) : nothingFound ? (
        <div className="empty-panel">
          <h2>Nothing matches “{query.trim()}”.</h2>
          <p>Try a title, an artist, a project, a musical key or a word from your notes.</p>
          <button type="button" className="btn" onClick={() => setQuery('')}>Clear Search</button>
        </div>
      ) : layout === 'grid' ? (
        <ul className="music-grid">
          {tiles.map((tile) => {
            const current = tile.tracks.some((t) => t.id === currentId);
            const live = current && isPlaying;
            return (
              <li key={tile.id} className={cn('tile', tile.project && 'is-project', current && 'is-current')}>
                <button
                  type="button"
                  className="tile-open"
                  onClick={() => (tile.project ? onOpenProject(tile.id) : onOpenTrack(tile.id))}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tile.artwork} alt="" loading="lazy" draggable={false} />
                  <strong>{tile.title}</strong>
                  <span>
                    {tile.pinned && <Pin size={11} fill="currentColor" role="img" aria-label="Pinned" />}
                    {live ? 'Playing now' : tile.caption}
                  </span>
                </button>
                {tile.tracks.length > 0 && (
                  <button
                    type="button"
                    className="tile-play"
                    onClick={() => playTile(tile)}
                    aria-label={`${live ? 'Pause' : 'Play'} ${tile.title}`}
                  >
                    {live ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </button>
                )}
              </li>
            );
          })}
          {!q && (
            <li className="tile">
              <button type="button" className="tile-open tile-add" onClick={onAddMusic}>
                <span className="tile-blank"><Plus size={34} strokeWidth={1.5} /></span>
                <strong>Add Music</strong>
              </button>
            </li>
          )}
        </ul>
      ) : (
        <TrackTable
          tracks={rows}
          projects={projects}
          shares={data.shares}
          currentId={currentId}
          isPlaying={isPlaying}
          onPlayTrack={onPlayTrack}
          onTogglePinTrack={onTogglePinTrack}
          onOpenTrack={onOpenTrack}
          onOpenSettings={onOpenSettings}
          onShareTrack={onShareTrack}
          showProject
          showHeader
          className="card-table"
          empty={<div className="empty-panel"><h2>No tracks yet.</h2><p>Your projects are in the grid. Tracks you add show up here.</p></div>}
        />
      )}
    </div>
  );
});
