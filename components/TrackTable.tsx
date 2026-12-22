'use client';

import { Link2, MoreHorizontal, Pause, Pin, Play, StickyNote } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn, combinedRating, formatDuration, formatRelative, pad2 } from '@/lib/format';
import type { Project, SharePublic, Track } from '@/lib/types';
import { RatingBadge } from './RatingBadge';
import { Equalizer } from './Waveform';

export type TrackTableProps = {
  tracks: Track[];
  projects: Project[];
  shares?: SharePublic[];
  currentId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  /** Shows a pin button on each row when set. */
  onTogglePinTrack?: (trackId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  showProject?: boolean;
  showHeader?: boolean;
  empty?: ReactNode;
  className?: string;
};

export function TrackTable({
  tracks,
  projects,
  shares = [],
  currentId,
  isPlaying,
  onPlayTrack,
  onTogglePinTrack,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  showProject = true,
  showHeader = true,
  empty,
  className,
}: TrackTableProps) {
  const visible = tracks.filter((t) => !t.deletedAt);
  const queueIds = visible.map((t) => t.id);
  const projectsById = new Map(projects.map((p) => [p.id, p]));
  const sharedTrackIds = new Set(
    shares.filter((s) => s.active && s.targetType === 'track').map((s) => s.targetId),
  );

  if (!visible.length) {
    return <>{empty ?? null}</>;
  }

  return (
    <div className={cn('track-table', !showProject && 'no-project', className)}>
      {showHeader && (
        <div className="track-head" aria-hidden="true">
          <span />
          <span />
          <span>Track</span>
          {showProject && <span>Project</span>}
          <span className="col-duration">Time</span>
          <span />
        </div>
      )}
      <div className="track-body">
        {visible.map((track, index) => {
          const isCurrent = currentId === track.id;
          const playingThis = isCurrent && isPlaying;
          const project = track.projectId ? projectsById.get(track.projectId) : null;
          const hasShare = sharedTrackIds.has(track.id);
          const rating = combinedRating(track);
          return (
            <div
              key={track.id}
              className={cn('track-row', isCurrent && 'is-current', playingThis && 'is-playing')}
              onClick={() => onOpenTrack(track.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target === e.currentTarget) onOpenTrack(track.id);
              }}
              role="button"
              tabIndex={0}
              aria-label={`Open ${track.title}`}
            >
              <button
                type="button"
                className="track-play"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayTrack(track.id, queueIds);
                }}
                aria-label={playingThis ? `Pause ${track.title}` : `Play ${track.title}`}
              >
                <span className="track-num">
                  {playingThis ? <Equalizer /> : pad2(index + 1)}
                </span>
                <span className="track-play-icon">
                  {playingThis ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                </span>
              </button>

              <span className="track-cover-wrap">
                <img className="track-cover" src={track.artwork} alt="" loading="lazy" />
                {track.flair ? <span className="cover-flair" data-flair={track.flair} aria-hidden="true" /> : null}
              </span>

              <div className="track-main">
                <div className="track-title-line">
                  <span className="track-title">{track.title}</span>
                  {track.pinned ? (
                    <span className="track-flag is-pinned" title="Pinned">
                      <Pin size={12.5} fill="currentColor" />
                    </span>
                  ) : null}
                  {track.notes ? (
                    <span className="track-flag" title="Has notes">
                      <StickyNote size={12.5} />
                    </span>
                  ) : null}
                  {hasShare ? (
                    <span className="track-flag" title="Has a share link">
                      <Link2 size={13} />
                    </span>
                  ) : null}
                  {track.version > 1 && <span className="version-pill">v{track.version}</span>}
                  {rating.count > 0 && <RatingBadge avg={rating.avg} count={rating.count} size={12} />}
                </div>
                <div className="track-sub">
                  {showProject ? (
                    <>
                      <span className="track-sub-project">{project ? project.title : 'Single'}</span>
                      <span className="dot-sep">·</span>
                      <span>Updated {formatRelative(track.updatedAt)}</span>
                    </>
                  ) : (
                    <>
                      <span>v{track.version}</span>
                      <span className="dot-sep">·</span>
                      <span>Updated {formatRelative(track.updatedAt)}</span>
                      {track.bpm ? (
                        <>
                          <span className="dot-sep">·</span>
                          <span>{track.bpm} BPM</span>
                        </>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              {showProject && (
                <div className="track-project">
                  {project ? (
                    <span className="project-chip">{project.title}</span>
                  ) : (
                    <span className="muted">Loose track</span>
                  )}
                </div>
              )}

              <div className="track-duration col-duration">{formatDuration(track.duration)}</div>

              <div className="track-actions">
                {onTogglePinTrack ? (
                  <button
                    type="button"
                    className={cn('icon-btn sm pin-btn', track.pinned && 'is-pinned')}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePinTrack(track.id);
                    }}
                    aria-label={track.pinned ? `Unpin ${track.title}` : `Pin ${track.title}`}
                    aria-pressed={!!track.pinned}
                    title={track.pinned ? 'Unpin' : 'Pin to the top'}
                  >
                    <Pin size={15} fill={track.pinned ? 'currentColor' : 'none'} />
                  </button>
                ) : null}
                <button
                  type="button"
                  className="icon-btn sm row-share-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onShareTrack(track.id);
                  }}
                  aria-label={`Share ${track.title}`}
                  title="Share track"
                >
                  <Link2 size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSettings(track.id);
                  }}
                  aria-label={`Track settings for ${track.title}`}
                  title="Track settings"
                >
                  <MoreHorizontal size={18} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
