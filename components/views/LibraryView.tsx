'use client';

import { ArrowUpDown, ChevronDown, Pin, Plus, Search, Star, Upload, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { formatLongDuration, pluralize, sumDuration, tracksForProject } from '@/lib/format';
import type { LibraryData, Track } from '@/lib/types';
import { ProjectCard } from '../ProjectCard';
import { TrackTable } from '../TrackTable';

type LibraryViewProps = {
  mode: 'library' | 'starred';
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onTogglePinTrack: (trackId: string) => void;
  onTogglePinProject: (projectId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onUpload: () => void;
  onRecord: () => void;
  onGoLibrary: () => void;
  onOpenProject: (projectId: string) => void;
  onPlayProject: (projectId: string, tracks: Track[]) => void;
  onShareProject: (projectId: string) => void;
  onEditProject: (projectId: string) => void;
  onNewProject: () => void;
};

type SortKey = 'recent' | 'added' | 'title' | 'plays' | 'duration';

export const LibraryView = memo(function LibraryView({
  mode,
  data,
  currentId,
  isPlaying,
  onPlayTrack,
  onTogglePinTrack,
  onTogglePinProject,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  onUpload,
  onGoLibrary,
  onOpenProject,
  onPlayProject,
  onShareProject,
  onEditProject,
  onNewProject,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const baseTracks = useMemo(() => {
    const active = data.tracks.filter((t) => !t.deletedAt);
    // The Rated view holds the tracks you gave your own stars to.
    return mode === 'starred' ? active.filter((t) => (t.rating ?? 0) > 0) : active;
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
      // Pinned tracks sit above the rest, whatever the sort order.
      const pin = Number(!!b.pinned) - Number(!!a.pinned);
      if (pin !== 0) return pin;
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
  const activeProjects = useMemo(
    () =>
      data.projects
        .filter((p) => !p.deletedAt)
        .sort((a, b) => {
          const pin = Number(!!b.pinned) - Number(!!a.pinned);
          if (pin !== 0) return pin;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }),
    [data.projects],
  );
  // A quick shelf for pinned items, shown only on the full library with no filters on.
  const pinnedTracks = useMemo(() => data.tracks.filter((t) => !t.deletedAt && t.pinned), [data.tracks]);
  const pinnedProjects = activeProjects.filter((p) => p.pinned);
  const showPinned = query.trim() === '' && projectFilter === 'all';

  const clearFilters = () => {
    setQuery('');
    setProjectFilter('all');
    setSort('recent');
  };

  return (
    <div className="view library-view">
      <header className="page-head">
        <div>
          <h1>{mode === 'starred' ? 'Rated' : 'Library'}</h1>
          <p className="page-lede">
            {pluralize(baseTracks.length, 'track')} · {formatLongDuration(sumDuration(baseTracks))}
          </p>
        </div>
      </header>

      {mode === 'library' && showPinned && (pinnedTracks.length > 0 || pinnedProjects.length > 0) && (
        <section className="library-section library-pinned" aria-label="Pinned">
          <div className="section-head">
            <h2 className="library-pinned-title">
              <Pin size={15} fill="currentColor" /> Pinned
            </h2>
          </div>
          {pinnedProjects.length > 0 && (
            <div className="project-grid">
              {pinnedProjects.map((project) => {
                const tracks = tracksForProject(data.tracks, project.id);
                return (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    tracks={tracks}
                    folderName={null}
                    onOpen={() => onOpenProject(project.id)}
                    onPlayAll={() => onPlayProject(project.id, tracks)}
                    onShare={() => onShareProject(project.id)}
                    onEdit={() => onEditProject(project.id)}
                    onTogglePin={() => onTogglePinProject(project.id)}
                  />
                );
              })}
            </div>
          )}
          {pinnedTracks.length > 0 && (
            <TrackTable
              tracks={pinnedTracks}
              projects={data.projects}
              shares={data.shares}
              currentId={currentId}
              isPlaying={isPlaying}
              onPlayTrack={onPlayTrack}
              onTogglePinTrack={onTogglePinTrack}
              onOpenTrack={onOpenTrack}
              onOpenSettings={onOpenSettings}
              onShareTrack={onShareTrack}
              showProject
              showHeader={false}
              className="card-table pinned-track-table"
            />
          )}
        </section>
      )}

      {mode === 'library' && (
        <section className="library-section" aria-label="Projects">
          <div className="section-head">
            <h2>Projects</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onNewProject}>
              <Plus size={15} /> New project
            </button>
          </div>
          {activeProjects.length > 0 ? (
            <div className="project-grid">
              {activeProjects.map((project) => {
                const tracks = tracksForProject(data.tracks, project.id);
                return (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    tracks={tracks}
                    folderName={null}
                    onOpen={() => onOpenProject(project.id)}
                    onPlayAll={() => onPlayProject(project.id, tracks)}
                    onShare={() => onShareProject(project.id)}
                    onEdit={() => onEditProject(project.id)}
                    onTogglePin={() => onTogglePinProject(project.id)}
                  />
                );
              })}
            </div>
          ) : (
            <p className="muted">No projects yet. Group tracks into one when you are ready.</p>
          )}
          <div className="section-head library-tracks-head">
            <h2>Tracks</h2>
          </div>
        </section>
      )}

      <div className="library-toolbar">
        <label className="filter-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter"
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

      <TrackTable
        tracks={visibleTracks}
        projects={data.projects}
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
        empty={
          baseTracks.length === 0 && mode === 'starred' ? (
            <div className="empty-panel">
              <span className="empty-icon">
                <Star size={26} />
              </span>
              <h2>Nothing rated yet.</h2>
              <p>Give a track 1 to 5 stars on its page or in the player to keep it here.</p>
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
});
