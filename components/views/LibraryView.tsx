'use client';

import { ArrowUpDown, ChevronDown, Mic, Search, Star, Upload, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatLongDuration, pluralize, sumDuration } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import { TrackTable } from '../TrackTable';

type LibraryViewProps = {
  mode: 'library' | 'starred';
  data: LibraryData;
  player: PlayerController;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onToggleFavorite: (trackId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onUpload: () => void;
  onRecord: () => void;
  onGoLibrary: () => void;
};

type SortKey = 'recent' | 'added' | 'title' | 'plays' | 'duration';

export function LibraryView({
  mode,
  data,
  player,
  onPlayTrack,
  onToggleFavorite,
  onOpenTrack,
  onShareTrack,
  onUpload,
  onRecord,
  onGoLibrary,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const baseTracks = useMemo(() => {
    const active = data.tracks.filter((t) => !t.deletedAt);
    return mode === 'starred' ? active.filter((t) => t.favorite) : active;
  }, [data.tracks, mode]);

  const projectsById = useMemo(
    () => new Map(data.projects.filter((p) => !p.deletedAt).map((p) => [p.id, p.title])),
    [data.projects],
  );

  const visibleTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = baseTracks.filter((t) => {
      if (projectFilter === 'none' && t.projectId) return false;
      if (projectFilter !== 'all' && projectFilter !== 'none' && t.projectId !== projectFilter) return false;
      if (!q) return true;
      const projectTitle = t.projectId ? projectsById.get(t.projectId) ?? '' : 'single';
      return (
        t.title.toLowerCase().includes(q) ||
        projectTitle.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.musicalKey.toLowerCase().includes(q)
      );
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sort) {
        case 'added':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'title':
          return a.title.localeCompare(b.title);
        case 'plays':
          return b.plays - a.plays;
        case 'duration':
          return b.duration - a.duration;
        default:
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
    });
    return sorted;
  }, [baseTracks, projectFilter, projectsById, query, sort]);

  const isFiltered = query.trim() !== '' || projectFilter !== 'all' || sort !== 'recent';
  const clearFilters = () => {
    setQuery('');
    setProjectFilter('all');
    setSort('recent');
  };

  return (
    <div className="view library-view">
      <header className="page-head">
        <div>
          <span className="eyebrow">[{mode === 'starred' ? 'favourites' : 'your collection'}]</span>
          {mode === 'starred' ? (
            <h1>
              The ones you <em>keep close.</em>
            </h1>
          ) : (
            <h1>
              Every track, <em>one place.</em>
            </h1>
          )}
          <p className="page-lede">
            {mode === 'starred'
              ? `${pluralize(baseTracks.length, 'track')} you starred for quick access.`
              : `${pluralize(baseTracks.length, 'track')} · ${formatLongDuration(sumDuration(baseTracks))} · Safe and private.`}
          </p>
        </div>
        {mode === 'library' && (
          <div className="page-head-actions">
            <button type="button" className="btn btn-outline" onClick={onRecord}>
              <Mic size={16} /> Record
            </button>
            <button type="button" className="btn btn-primary" onClick={onUpload}>
              <Upload size={16} /> Upload tracks
            </button>
          </div>
        )}
      </header>

      <div className="library-toolbar">
        <label className="filter-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title, project, key, or note"
            aria-label="Filter tracks"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </label>
        <div className="toolbar-right">
          <span className="result-count">
            {visibleTracks.length === baseTracks.length
              ? pluralize(baseTracks.length, 'track')
              : `${visibleTracks.length} of ${baseTracks.length}`}
          </span>
          <label className="select-pill">
            <ArrowUpDown size={14} />
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort tracks">
              <option value="recent">Recently updated</option>
              <option value="added">Recently added</option>
              <option value="title">Title A–Z</option>
              <option value="plays">Most played</option>
              <option value="duration">Longest first</option>
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </div>

      <div className="folder-pills library-filters" role="tablist" aria-label="Filter by project">
        <button
          type="button"
          className={`filter-pill ${projectFilter === 'all' ? 'is-active' : ''}`}
          onClick={() => setProjectFilter('all')}
        >
          All <span>{baseTracks.length}</span>
        </button>
        {data.projects
          .filter((p) => !p.deletedAt)
          .map((p) => {
            const count = baseTracks.filter((t) => t.projectId === p.id).length;
            if (!count) return null;
            return (
              <button
                type="button"
                key={p.id}
                className={`filter-pill ${projectFilter === p.id ? 'is-active' : ''}`}
                onClick={() => setProjectFilter(p.id)}
              >
                {p.title} <span>{count}</span>
              </button>
            );
          })}
        {baseTracks.some((t) => !t.projectId) && (
          <button
            type="button"
            className={`filter-pill ${projectFilter === 'none' ? 'is-active' : ''}`}
            onClick={() => setProjectFilter('none')}
          >
            Singles <span>{baseTracks.filter((t) => !t.projectId).length}</span>
          </button>
        )}
        {isFiltered && (
          <button type="button" className="filter-clear" onClick={clearFilters}>
            Clear filters <X size={13} />
          </button>
        )}
      </div>

      <TrackTable
        tracks={visibleTracks}
        projects={data.projects}
        shares={data.shares}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onPlayTrack={onPlayTrack}
        onToggleFavorite={onToggleFavorite}
        onOpenTrack={onOpenTrack}
        onShareTrack={onShareTrack}
        showProject
        showHeader
        className="card-table"
        empty={
          baseTracks.length === 0 && mode === 'starred' ? (
            <div className="empty-panel">
              <span className="empty-icon">
                <Star size={26} />
              </span>
              <h2>Nothing starred yet.</h2>
              <p>Tap the star beside any track to keep it close at hand.</p>
              <button type="button" className="btn btn-primary" onClick={onGoLibrary}>
                Open your library
              </button>
            </div>
          ) : baseTracks.length === 0 ? (
            <div className="empty-panel">
              <span className="empty-icon">
                <Upload size={26} />
              </span>
              <h2>Your library is quiet.</h2>
              <p>Upload a demo, a finished master, or a voice memo. Every file stays private until you share it.</p>
              <button type="button" className="btn btn-primary" onClick={onUpload}>
                <Upload size={16} /> Upload your first track
              </button>
            </div>
          ) : (
            <div className="empty-panel">
              <span className="empty-icon">
                <Search size={26} />
              </span>
              <h2>No tracks match that.</h2>
              <p>Try a different word or clear the filters to see everything again.</p>
              <button type="button" className="btn btn-outline" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          )
        }
      />
    </div>
  );
}
