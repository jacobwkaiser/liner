'use client';

import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Headphones,
  Layers,
  Library,
  Mic,
  Play,
  Plus,
  Share2,
  Upload,
  Users,
} from 'lucide-react';
import { memo } from 'react';
import {
  formatDuration,
  formatLongDate,
  formatLongDuration,
  formatNumber,
  formatRelative,
  greet,
  pluralize,
  projectTracks,
  sumDuration,
  tracksForProject,
} from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import type { View } from '@/lib/views';
import { ActivityRow } from '../ActivityRow';
import { ProjectCard } from '../ProjectCard';
import { TrackTable } from '../TrackTable';
import { Equalizer } from '../Waveform';

type HomeViewProps = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onTogglePinTrack: (trackId: string) => void;
  onTogglePinProject: (projectId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onShareProject: (projectId: string) => void;
  onOpenProject: (projectId: string) => void;
  onNavigate: (view: View) => void;
  onUpload: (projectId?: string | null) => void;
  onCreateProject: () => void;
  onRecord: () => void;
};

export const HomeView = memo(function HomeView({
  data,
  currentId,
  isPlaying,
  onPlayTrack,
  onTogglePinTrack,
  onTogglePinProject,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  onShareProject,
  onOpenProject,
  onNavigate,
  onUpload,
  onCreateProject,
  onRecord,
}: HomeViewProps) {
  const now = new Date();
  const firstName = data.user.name.split(' ')[0] || data.user.name;
  const activeTracks = data.tracks.filter((t) => !t.deletedAt);
  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const sortedProjects = [...activeProjects].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const latestProject = sortedProjects[0] ?? null;
  const latestTracks = latestProject ? projectTracks(data.tracks, latestProject) : [];
  const otherProjects = sortedProjects.filter((p) => p.id !== latestProject?.id);
  const rowProjects = otherProjects.length ? otherProjects : sortedProjects.slice(0, 3);
  const recentTracks = [...activeTracks].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const listeners = data.shares.reduce((sum, s) => sum + s.listeners, 0);
  const plays = data.shares.reduce((sum, s) => sum + s.plays, 0);
  const foldersById = new Map(data.folders.map((f) => [f.id, f]));

  const stats = [
    {
      icon: <Library size={17} />,
      label: 'Tracks',
      value: formatNumber(activeTracks.length),
      note: 'Safe and private',
    },
    {
      icon: <Layers size={17} />,
      label: 'Projects',
      value: formatNumber(activeProjects.length),
      note: `${pluralize(data.folders.length, 'folder')}`,
    },
    {
      icon: <Users size={17} />,
      label: 'Listeners',
      value: formatNumber(listeners),
      note: 'Through share links',
    },
    {
      icon: <Headphones size={17} />,
      label: 'Plays',
      value: formatNumber(plays),
      note: `${data.shares.filter((s) => s.active).length} live links`,
    },
  ];

  return (
    <div className="view home-view">
      <header className="home-hero">
        <div className="home-hero-copy">
          <div className="eyebrow-row">
            <span className="eyebrow">[{formatLongDate(now)}]</span>
            <span className="status-chip">
              <i /> Studio synced
            </span>
          </div>
          <h1>
            {greet(now)}, <em>{firstName}.</em>
          </h1>
          <p className="home-lede">Everything you&apos;re working on, safe in one quiet place.</p>
        </div>
        <div className="home-hero-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => onUpload()}>
            <Upload size={17} /> Upload a track
          </button>
          <button type="button" className="btn btn-outline btn-lg" onClick={onRecord}>
            <Mic size={17} /> Record idea
          </button>
        </div>
      </header>

      <div className="stat-strip" aria-label="Studio overview">
        {stats.map((stat) => (
          <div className="stat-cell" key={stat.label}>
            <span className="stat-icon">{stat.icon}</span>
            <div>
              <span className="stat-label">{stat.label}</span>
              <strong className="stat-value">{stat.value}</strong>
              <span className="stat-note">{stat.note}</span>
            </div>
          </div>
        ))}
      </div>

      <section className="home-focus-grid">
        {latestProject ? (
          <div className="focus-card">
            <div className="section-heading-row">
              <div>
                <span className="eyebrow">[ pick up where you left off ]</span>
                <h2>Latest project</h2>
              </div>
              <button type="button" className="text-link" onClick={() => onOpenProject(latestProject.id)}>
                Open project <ArrowUpRight size={15} />
              </button>
            </div>

            <div className="focus-body">
              <button
                type="button"
                className="focus-cover"
                onClick={() => latestTracks[0] && onPlayTrack(latestTracks[0].id, latestTracks.map((t) => t.id))}
                aria-label={`Play ${latestProject.title}`}
              >
                <img src={latestProject.artwork} alt="" />
                <span className="cover-play-btn">
                  <Play size={24} fill="currentColor" />
                </span>
              </button>

              <div className="focus-info">
                <div className="focus-tags">
                  {latestProject.tags.length > 0 ? (
                    latestProject.tags.map((tag) => (
                      <span className="tag-pill" key={tag}>
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="tag-pill">Project</span>
                  )}
                </div>
                <h3>{latestProject.title}</h3>
                <p className="focus-desc">{latestProject.description || 'A new home for your next songs.'}</p>
                {latestProject.credits ? <p className="focus-credits">{latestProject.credits}</p> : null}
                <div className="focus-meta">
                  <span>{pluralize(latestTracks.length, 'track')}</span>
                  <i />
                  <span>{formatLongDuration(sumDuration(latestTracks))}</span>
                  <i />
                  <span className="inline-icon">
                    <Clock size={13} /> Updated {formatRelative(latestProject.updatedAt)}
                  </span>
                </div>
                <div className="focus-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!latestTracks.length}
                    onClick={() => latestTracks[0] && onPlayTrack(latestTracks[0].id, latestTracks.map((t) => t.id))}
                  >
                    <Play size={15} fill="currentColor" /> Play project
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => onShareProject(latestProject.id)}>
                    <Share2 size={15} /> Share
                  </button>
                </div>
              </div>
            </div>

            {latestTracks.length > 0 && (
              <div className="focus-mini-tracks">
                {latestTracks.slice(0, 3).map((track) => {
                  const isCurrent = currentId === track.id;
                  return (
                    <button
                      type="button"
                      key={track.id}
                      className={`mini-track ${isCurrent ? 'is-current' : ''}`}
                      onClick={() => onPlayTrack(track.id, latestTracks.map((t) => t.id))}
                    >
                      <span className="mini-track-play">
                        {isCurrent && isPlaying ? <Equalizer /> : <Play size={12} fill="currentColor" />}
                      </span>
                      <span className="mini-track-title">{track.title}</span>
                      <span className="mini-track-ver">v{track.version}</span>
                      <span className="mini-track-time">{formatDuration(track.duration)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="focus-card focus-empty">
            <span className="eyebrow">[ your first project ]</span>
            <h2>Give your songs a room.</h2>
            <p>Create a project to group tracks, versions, notes, and share links.</p>
            <button type="button" className="btn btn-primary" onClick={onCreateProject}>
              <Plus size={16} /> New project
            </button>
          </div>
        )}

        <div className="home-side">
          <button type="button" className="new-project-tile" onClick={onCreateProject}>
            <span className="plus-circle">
              <Plus size={19} />
            </span>
            <span className="new-project-txt">
              <strong>Start a new project</strong>
              <small>Group tracks, versions and notes</small>
            </span>
            <ArrowRight size={17} />
          </button>

          <div className="pulse-card">
            <div className="pulse-head">
              <div>
                <span className="eyebrow">[ studio pulse ]</span>
                <h3>Listening activity</h3>
              </div>
              <button type="button" className="text-link sm" onClick={() => onNavigate('activity')}>
                All activity <ArrowRight size={13} />
              </button>
            </div>
            <div className="pulse-list">
              {data.activity.slice(0, 4).map((item) => (
                <ActivityRow key={item.id} item={item} compact />
              ))}
              {data.activity.length === 0 && (
                <p className="muted-card-copy">Share a link. When someone listens, you&apos;ll see it here.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {rowProjects.length > 0 && (
        <section className="home-section">
          <div className="section-head">
            <div>
              <span className="eyebrow">[ your projects ]</span>
              <h2>Rooms in progress</h2>
            </div>
            <button type="button" className="text-link" onClick={() => onNavigate('projects')}>
              View all {activeProjects.length} <ArrowRight size={15} />
            </button>
          </div>
          <div className="project-grid home-projects">
            {rowProjects.map((project) => {
              const tracks = tracksForProject(data.tracks, project.id);
              return (
                <ProjectCard
                  key={project.id}
                  project={project}
                  tracks={tracks}
                  folderName={project.folderId ? foldersById.get(project.folderId)?.name ?? null : null}
                  onOpen={() => onOpenProject(project.id)}
                  onPlayAll={() => tracks[0] && onPlayTrack(tracks[0].id, tracks.map((t) => t.id))}
                  onShare={() => onShareProject(project.id)}
                  onTogglePin={() => onTogglePinProject(project.id)}
                />
              );
            })}
          </div>
        </section>
      )}

      <section className="home-section">
        <div className="section-head">
          <div>
            <span className="eyebrow">[ recent tracks ]</span>
            <h2>Fresh from the studio</h2>
          </div>
          <button type="button" className="text-link" onClick={() => onNavigate('library')}>
            Open library <ArrowRight size={15} />
          </button>
        </div>
        <TrackTable
          tracks={recentTracks.slice(0, 5)}
          projects={activeProjects}
          shares={data.shares}
          currentId={currentId}
          isPlaying={isPlaying}
          onPlayTrack={onPlayTrack}
          onTogglePinTrack={onTogglePinTrack}
          onOpenTrack={onOpenTrack}
          onOpenSettings={onOpenSettings}
          onShareTrack={onShareTrack}
          className="card-table"
        />
      </section>
    </div>
  );
});
