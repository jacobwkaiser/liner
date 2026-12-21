'use client';

import { ArrowUpDown, ChevronDown, Plus, Search, Star, Upload, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatLongDuration, pluralize, sumDuration, tracksForProject } from '@/lib/format';
import type { LibraryData, Track } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import { ProjectCard } from '../ProjectCard';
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
  onOpenProject: (projectId: string) => void;
  onPlayProject: (projectId: string, tracks: Track[]) => void;
  onShareProject: (projectId: string) => void;
  onEditProject: (projectId: string) => void;
  onNewProject: () => void;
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
  const activeProjects = useMemo(
    () =>
      data.projects
        .filter((p) => !p.deletedAt)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [data.projects],
  );

  const clearFilters = () => {
    setQuery('');
    setProjectFilter('all');
    setSort('recent');
  };

  return (
    <div className="view library-view">
      <header className="page-head">
        <div>
          <h1>{mode === 'starred' ? 'Starred' : 'Library'}</h1>
          <p className="page-lede">
            {pluralize(baseTracks.length, 'track')} · {formatLongDuration(sumDuration(baseTracks))}
          </p>
        </div>
      </header>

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
