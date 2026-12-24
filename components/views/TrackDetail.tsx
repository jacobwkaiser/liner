'use client';

import {
  ArrowLeft,
  Clock,
  FileAudio,
  Headphones,
  Link2,
  MoreHorizontal,
  Pause,
  Pin,
  Play,
  Plus,
  Share2,
  Users,
} from 'lucide-react';
import { memo } from 'react';
import {
  artistLine,
  cn,
  formatBytes,
  formatDate,
  formatDuration,
  formatLongDuration,
  formatNumber,
  formatRelative,
  originalFileName,
  pluralize,
  tracksForProject,
} from '@/lib/format';
import type { LibraryData, Project, Track } from '@/lib/types';
import { TrackTable } from '../TrackTable';
import { Waveform } from '../Waveform';

type TrackDetailProps = {
  data: LibraryData;
  track: Track;
  project: Project | null;
  currentId: string | null;
  isPlaying: boolean;
  /** Name of the place the back button returns to, e.g. "My Music" or a project. */
  backLabel: string;
  onBack: () => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onTogglePin: (trackId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onAddTracks: (projectId?: string | null) => void;
};

/** One track: its cover, notes, share link, waveform and the rest of its project. */
export const TrackDetail = memo(function TrackDetail({
  data,
  track,
  project,
  currentId,
  isPlaying,
  backLabel,
  onBack,
  onPlayTrack,
  onTogglePin,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  onOpenProject,
  onAddTracks,
}: TrackDetailProps) {
  const isCurrent = currentId === track.id;
  const isPlayingThis = isCurrent && isPlaying;
  const albumTracks = project ? tracksForProject(data.tracks, project.id) : [];
  const queueIds = albumTracks.length ? albumTracks.map((t) => t.id) : [track.id];
  const share = data.shares.find((s) => s.targetType === 'track' && s.targetId === track.id && s.active);

  return (
    <div className="view project-detail-view">
      <div className="detail-topline">
        <button type="button" className="back-link" onClick={onBack}>
          <ArrowLeft size={16} /> {backLabel}
        </button>
      </div>
      <header className="project-hero">
        <div className="project-hero-cover">
          <img src={track.artwork} alt="" />
        </div>
        <div className="project-hero-copy">
          <div className="focus-tags">
            {project ? (
              <button
                type="button"
                className="tag-pill tag-link"
                onClick={() => onOpenProject(project.id)}
                title={`Open ${project.title}`}
              >
                {project.title}
              </button>
            ) : (
              <span className="tag-pill tag-ghost">Single</span>
            )}
            <span className="tag-pill tag-ghost">v{track.version}</span>
            {track.pinned ? (
              <span className="tag-pill">
                <Pin size={11} fill="currentColor" /> Pinned
              </span>
            ) : null}
          </div>
          <h1>{track.title}</h1>
          {track.artists?.length ? <p className="song-artists">{artistLine(track.artists)}</p> : null}
          <p className="project-hero-desc">
            {track.notes ? track.notes : 'No studio note yet. Add one in Track settings.'}
          </p>
          <p className="project-hero-credits">
            Added {formatDate(track.createdAt)}
            {track.bpm ? ` · ${track.bpm} BPM` : ''}
            {track.musicalKey ? ` · ${track.musicalKey}` : ''}
          </p>

          <div className="project-hero-meta">
            <span>{pluralize(track.versions.length, 'version')}</span>
            <i />
            <span>{formatLongDuration(track.duration)}</span>
            <i />
            <span className="inline-icon">
              <Clock size={13} /> Updated {formatRelative(track.updatedAt)}
            </span>
            <i />
            <span className="inline-icon">
              <Headphones size={13} /> {formatNumber(track.plays)} plays
            </span>
            <i />
            <span className="inline-icon">
              <Users size={13} /> {formatNumber(track.listeners)} listeners
            </span>
          </div>

          <div className="project-hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => onPlayTrack(track.id, queueIds)}>
              {isPlayingThis ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
              {isPlayingThis ? 'Pause' : isCurrent ? 'Resume' : 'Play'}
            </button>
            <button type="button" className="btn btn-outline btn-lg" onClick={() => onAddTracks(project?.id ?? null)}>
              <Plus size={16} /> Add tracks
            </button>
            <button type="button" className="btn btn-outline btn-lg" onClick={() => onShareTrack(track.id)}>
              <Share2 size={16} /> Share
            </button>
            <button
              type="button"
              className={cn('icon-btn lg bordered', track.pinned && 'is-fav')}
              onClick={() => onTogglePin(track.id)}
              aria-label={track.pinned ? 'Unpin track' : 'Pin track'}
              aria-pressed={!!track.pinned}
              title={track.pinned ? 'Unpin track' : 'Pin to the top of your music'}
            >
              <Pin size={16} fill={track.pinned ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="icon-btn lg bordered"
              onClick={() => onOpenSettings(track.id)}
              aria-label="Track settings"
              title="Track settings"
            >
              <MoreHorizontal size={19} />
            </button>
          </div>

          {share ? (
            <button type="button" className="project-share-strip" onClick={() => onShareTrack(track.id)}>
              <span className="live-dot" />
              <span className="project-share-txt">
                <strong>Share link is live</strong>
                <small>
                  {share.plays.toLocaleString()} plays · {share.listeners.toLocaleString()} listeners
                  {share.hasPassword ? ' · Password protected' : ''}
                </small>
              </span>
              <span className="project-share-link">
                <Link2 size={14} /> Manage link
              </span>
            </button>
          ) : (
            <button type="button" className="project-share-strip is-off" onClick={() => onShareTrack(track.id)}>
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

      <section className="detail-tracklist track-wave-section">
        <div className="track-wave-card">
          <Waveform peaks={track.peaks} bars={96} height={58} tone="ink" />
          <div className="track-wave-meta">
            <span>{formatDuration(track.duration)}</span>
            <i />
            <span>{formatBytes(track.size)}</span>
            <i />
            <span>{track.plays.toLocaleString()} plays</span>
            <i />
            <span>{track.listeners.toLocaleString()} listeners</span>
            <i />
            <span>Version {track.version}</span>
            <i />
            <span className="inline-icon track-file-name" title={`Original file: ${originalFileName(track)}`}>
              <FileAudio size={13} /> <span>{originalFileName(track)}</span>
            </span>
          </div>
        </div>
      </section>

      {project && albumTracks.length > 0 ? (
        <section className="detail-tracklist">
          <div className="section-head">
            <div>
              <span className="eyebrow">[ album ]</span>
              <h2>
                {albumTracks.length === 1
                  ? `1 track in ${project.title}`
                  : `${albumTracks.length} tracks in ${project.title}`}
              </h2>
            </div>
            <div className="section-head-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onAddTracks(project.id)}>
                <Plus size={15} /> Add tracks
              </button>
            </div>
          </div>
          <TrackTable
            tracks={albumTracks}
            projects={data.projects}
            shares={data.shares}
            currentId={currentId}
            isPlaying={isPlaying}
            onPlayTrack={onPlayTrack}
            onTogglePinTrack={onTogglePin}
            onOpenTrack={onOpenTrack}
            onOpenSettings={onOpenSettings}
            onShareTrack={onShareTrack}
            showProject={false}
            showHeader
            className="card-table"
          />
        </section>
      ) : (
        <section className="detail-tracklist">
          <div className="section-head">
            <div>
              <span className="eyebrow">[ single ]</span>
              <h2>More tracks</h2>
            </div>
            <div className="section-head-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onAddTracks(null)}>
                <Plus size={15} /> Add tracks
              </button>
            </div>
          </div>
          <p className="track-single-note">
            This track is not in a project yet. Add more tracks, or put it in a project from Track
            settings (the ••• button).
          </p>
        </section>
      )}
    </div>
  );
});
