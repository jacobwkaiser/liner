'use client';

import {
  ArrowLeft,
  Clock,
  Headphones,
  Link2,
  Pencil,
  Pin,
  Play,
  Plus,
  Share2,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { memo } from 'react';
import {
  cn,
  combinedRatingOf,
  formatLongDuration,
  formatNumber,
  formatRelative,
  pluralize,
  sumDuration,
  tracksForProject,
} from '@/lib/format';
import type { Folder, LibraryData, Project } from '@/lib/types';
import { TrackTable } from '../TrackTable';

type ProjectDetailProps = {
  data: LibraryData;
  project: Project;
  folder: Folder | null;
  currentId: string | null;
  isPlaying: boolean;
  onBack: () => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onTogglePinTrack: (trackId: string) => void;
  onTogglePinProject: () => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onShareProject: () => void;
  onUpload: () => void;
  onEditProject: () => void;
  onDeleteProject: () => void;
  onOpenShareLinks: () => void;
};

export const ProjectDetail = memo(function ProjectDetail({
  data,
  project,
  folder,
  currentId,
  isPlaying,
  onBack,
  onPlayTrack,
  onTogglePinTrack,
  onTogglePinProject,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  onShareProject,
  onUpload,
  onEditProject,
  onDeleteProject,
  onOpenShareLinks,
}: ProjectDetailProps) {
  const tracks = tracksForProject(data.tracks, project.id);
  const queueIds = tracks.map((t) => t.id);
  const share = data.shares.find((s) => s.targetType === 'project' && s.targetId === project.id && s.active);
  const totalDuration = sumDuration(tracks);
  const plays = tracks.reduce((sum, t) => sum + t.plays, 0);
  const listeners = tracks.reduce((sum, t) => sum + t.listeners, 0);
  const rating = combinedRatingOf(tracks);
  return (
    <div className="view project-detail-view">
      <div className="detail-topline">
        <button type="button" className="back-link" onClick={onBack}>
          <ArrowLeft size={16} /> {folder ? folder.name : 'All projects'}
        </button>
        <span className="eyebrow">[ project ]</span>
      </div>

      <header className="project-hero">
        <div className="project-hero-cover">
          <img src={project.artwork} alt="" />
        </div>
        <div className="project-hero-copy">
          <div className="focus-tags">
            {project.pinned ? (
              <span className="tag-pill">
                <Pin size={11} fill="currentColor" /> Pinned
              </span>
            ) : null}
            {project.tags.map((tag) => (
              <span className="tag-pill" key={tag}>
                {tag}
              </span>
            ))}
            {folder ? <span className="tag-pill tag-ghost">{folder.name}</span> : null}
          </div>
          <h1>{project.title}</h1>
          <p className="project-hero-desc">{project.description || 'No description yet. Edit the project to add one.'}</p>
          {project.credits ? <p className="project-hero-credits">{project.credits}</p> : null}

          <div className="project-hero-meta">
            <span>{pluralize(tracks.length, 'track')}</span>
            <i />
            <span>{formatLongDuration(totalDuration)}</span>
            <i />
            <span className="inline-icon">
              <Clock size={13} /> Updated {formatRelative(project.updatedAt)}
            </span>
            <i />
            <span className="inline-icon">
              <Headphones size={13} /> {formatNumber(plays)} plays
            </span>
            <i />
            <span className="inline-icon">
              <Users size={13} /> {formatNumber(listeners)} listeners
            </span>
            {rating.count > 0 ? (
              <>
                <i />
                <span className="inline-icon" title="Every star from every track in this project">
                  <Star size={13} /> {rating.avg.toFixed(1)} · {pluralize(rating.count, 'rating')}
                </span>
              </>
            ) : null}
          </div>

          <div className="project-hero-actions">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={!tracks.length}
              onClick={() => tracks[0] && onPlayTrack(tracks[0].id, queueIds)}
            >
              <Play size={16} fill="currentColor" /> Play all
            </button>
            <button type="button" className="btn btn-outline btn-lg" onClick={() => onUpload()}>
              <Upload size={16} /> Add tracks
            </button>
            <button type="button" className="btn btn-outline btn-lg" onClick={onShareProject}>
              <Share2 size={16} /> Share
            </button>
            <button
              type="button"
              className={cn('icon-btn lg bordered', project.pinned && 'is-fav')}
              onClick={onTogglePinProject}
              aria-label={project.pinned ? 'Unpin project' : 'Pin project'}
              aria-pressed={!!project.pinned}
              title={project.pinned ? 'Unpin project' : 'Pin to the top of your library'}
            >
              <Pin size={16} fill={project.pinned ? 'currentColor' : 'none'} />
            </button>
            <button type="button" className="icon-btn lg bordered" onClick={onEditProject} aria-label="Edit project" title="Edit project">
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="icon-btn lg bordered danger-hover"
              onClick={onDeleteProject}
              aria-label="Delete project"
              title="Delete project"
            >
              <Trash2 size={16} />
            </button>
          </div>

          {share ? (
            <button type="button" className="project-share-strip" onClick={onOpenShareLinks}>
              <span className="live-dot" />
              <span className="project-share-txt">
                <strong>Share link is live</strong>
                <small>
                  {share.plays.toLocaleString()} plays · {share.listeners.toLocaleString()} listeners
                  {share.hasPassword ? ' · Password protected' : ''}
                  {share.listed ? ' · On Discover' : ''}
                </small>
              </span>
              <span className="project-share-link">
                <Link2 size={14} /> Manage link
              </span>
            </button>
          ) : (
            <button type="button" className="project-share-strip is-off" onClick={onShareProject}>
              <span className="project-share-txt">
                <strong>Private by default</strong>
                <small>Create a link when you&apos;re ready to let someone hear it.</small>
              </span>
              <span className="project-share-link">
                <Link2 size={14} /> Create link
              </span>
            </button>
          )}
        </div>
      </header>

      <section className="detail-tracklist">
        <div className="section-head">
          <div>
            <span className="eyebrow">[ tracklist ]</span>
            <h2>{pluralize(tracks.length, 'track')} in this room</h2>
          </div>
          <div className="section-head-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onUpload()}>
              <Plus size={15} /> Add tracks
            </button>
          </div>
        </div>

        <TrackTable
          tracks={tracks}
          projects={data.projects}
          shares={data.shares}
          currentId={currentId}
          isPlaying={isPlaying}
          onPlayTrack={(trackId) => onPlayTrack(trackId, queueIds)}
          onTogglePinTrack={onTogglePinTrack}
          onOpenTrack={onOpenTrack}
          onOpenSettings={onOpenSettings}
          onShareTrack={onShareTrack}
          showProject={false}
          showHeader
          className="card-table"
          empty={
            <div className="empty-panel small">
              <span className="empty-icon">
                <Upload size={22} />
              </span>
              <h2>No tracks here yet.</h2>
              <p>Upload an audio file, or record an idea straight into this project.</p>
              <button type="button" className="btn btn-primary" onClick={() => onUpload()}>
                <Upload size={16} /> Add first track
              </button>
            </div>
          }
        />
      </section>
    </div>
  );
});
