'use client';

import {
  ArrowUpRight,
  AudioLines,
  ChevronUp,
  Link2,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { clamp, cn, formatBytes, formatDuration, formatRelative, pluralize } from '@/lib/format';
import type { Project } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import { isGuestTrack } from '@/lib/socialTracks';
import { PlayerDock } from './PlayerDock';
import { StarRating } from './StarRating';
import { Waveform } from './Waveform';

type PlayerProps = {
  player: PlayerController;
  projects: Project[];
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
  /** Sets your own star rating for a track. 0 clears it. */
  onSetRating: (trackId: string, rating: number) => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onShareTrack: (trackId: string) => void;
};

function SeekWave({
  player,
  bars,
  height,
  tone,
  className,
}: {
  player: PlayerController;
  bars: number;
  height: number;
  tone: 'lime' | 'ink';
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const track = player.currentTrack;
  const duration = player.duration || track?.duration || 0;
  const progress = duration > 0 ? clamp(player.currentTime / duration, 0, 1) : 0;

  if (!track) return null;

  const seekToClientX = (clientX: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || duration <= 0) return;
    player.seek(clamp((clientX - rect.left) / rect.width, 0, 1) * duration);
  };

  return (
    <div
      ref={wrapRef}
      className={cn('seek-wave', className)}
      role="slider"
      tabIndex={0}
      aria-label="Seek in track"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(player.currentTime)}
      onPointerDown={(e) => {
        e.preventDefault();
        seekToClientX(e.clientX);
        const onMove = (ev: PointerEvent) => seekToClientX(ev.clientX);
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          player.seek(player.currentTime + 5);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          player.seek(player.currentTime - 5);
        }
      }}
    >
      <Waveform
        peaks={track.peaks}
        bars={bars}
        progress={progress}
        height={height}
        tone={tone}
        markers={{ a: player.loopA != null && duration ? player.loopA / duration : null, b: player.loopB != null && duration ? player.loopB / duration : null }}
      />
    </div>
  );
}

export function Player({
  player,
  projects,
  expanded,
  onExpandedChange,
  onSetRating,
  onOpenTrack,
  onOpenSettings,
  onOpenProject,
  onShareTrack,
}: PlayerProps) {
  const track = player.currentTrack;
  const duration = player.duration || track?.duration || 0;
  const guest = !!track && isGuestTrack(track.id);
  const project = track?.projectId ? projects.find((p) => p.id === track.projectId) : null;

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onExpandedChange(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [expanded, onExpandedChange]);

  if (!track) return null;

  const queueCount = player.queue.length;
  const canSetB = player.loopA != null && player.currentTime > player.loopA + 0.3;
  const loopLabel =
    player.loopA != null && player.loopB != null
      ? `Looping ${formatDuration(player.loopA)} – ${formatDuration(player.loopB)}`
      : player.loopA != null
        ? `Start at ${formatDuration(player.loopA)}. Now mark an end point.`
        : 'No loop set. Play the track, then mark a start and end.';

  return (
    <>
      <PlayerDock>
        {player.error && (
          <div className="pd-error" role="alert" onClick={player.clearError}>
            {player.error} <span>Dismiss</span>
          </div>
        )}
        <div className="player-dock">
          <div className="pd-left">
            <button
              type="button"
              className="pd-cover"
              onClick={() => onExpandedChange(true)}
              aria-label="Open now playing"
              title="Open now playing"
            >
              <img src={track.artwork} alt="" />
              <span className="pd-cover-veil">
                <ChevronUp size={18} />
              </span>
            </button>
            <div className="pd-meta">
              {guest ? (
                <span className="pd-title" title={track.title}>{track.title}</span>
              ) : (
                <button type="button" className="pd-title" onClick={() => onOpenTrack(track.id)} title={track.title}>
                  {track.title}
                </button>
              )}
              <span className="pd-sub">
                {guest ? `by ${track.artist}` : `${project ? project.title : 'Single'} · v${track.version}`}
              </span>
            </div>
            {!guest && <span className="pd-rate" title={track.rating ? `Your rating: ${track.rating} of 5 stars` : 'Rate this track from 1 to 5 stars'}>
              <StarRating
                value={track.rating ?? 0}
                onChange={(next) => onSetRating(track.id, next)}
                size={14}
                label={`Rate ${track.title} from 1 to 5 stars`}
              />
            </span>}
          </div>

          <div className="pd-center">
            <div className="pd-controls">
              <button
                type="button"
                className={cn('icon-btn pd-btn', player.shuffle && 'is-on')}
                onClick={player.toggleShuffle}
                aria-label="Shuffle queue"
                title={player.shuffle ? 'Shuffle on' : 'Shuffle off'}
              >
                <Shuffle size={15} />
              </button>
              <button type="button" className="icon-btn pd-btn" onClick={player.prev} aria-label="Previous track" title="Previous">
                <SkipBack size={18} fill="currentColor" />
              </button>
              <button
                type="button"
                className="pd-play"
                onClick={player.togglePlay}
                aria-label={player.isPlaying ? 'Pause' : 'Play'}
                title={player.isPlaying ? 'Pause' : 'Play'}
              >
                {player.isLoading ? (
                  <Loader2 size={20} className="spin" />
                ) : player.isPlaying ? (
                  <Pause size={19} fill="currentColor" />
                ) : (
                  <Play size={19} fill="currentColor" className="nudge-right" />
                )}
              </button>
              <button type="button" className="icon-btn pd-btn" onClick={player.next} aria-label="Next track" title="Next">
                <SkipForward size={18} fill="currentColor" />
              </button>
              <button
                type="button"
                className={cn('icon-btn pd-btn', player.repeatMode !== 'off' && 'is-on')}
                onClick={player.cycleRepeat}
                aria-label={`Repeat: ${player.repeatMode}`}
                title={`Repeat: ${player.repeatMode}`}
              >
                {player.repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
              </button>
            </div>
            <div className="pd-progress-row">
              <span className="pd-time">{formatDuration(player.currentTime)}</span>
              <SeekWave player={player} bars={72} height={28} tone="lime" className="pd-wave" />
              <span className="pd-time">{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="pd-right">
            <button
              type="button"
              className={cn('icon-btn pd-btn pd-tune-btn', player.loopA != null && 'is-on')}
              onClick={() => onExpandedChange(true)}
              aria-label="Loop a part of the song"
              title="Loop a part"
            >
              <AudioLines size={17} />
            </button>
            <div className="pd-volume">
              <Volume2 size={16} />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={player.volume}
                onChange={(e) => player.setVolume(Number(e.target.value))}
                aria-label="Volume"
              />
            </div>
            <button
              type="button"
              className="icon-btn pd-btn pd-expand"
              onClick={() => onExpandedChange(true)}
              aria-label="Open now playing"
              title="Now playing"
            >
              <ChevronUp size={19} />
            </button>
          </div>
        </div>
      </PlayerDock>

      {expanded && (
        <div className="np-overlay" role="dialog" aria-modal="true" aria-label="Now playing">
          <button type="button" className="np-backdrop" onClick={() => onExpandedChange(false)} aria-label="Close now playing" />
          <div className="np-sheet">
            <div className="np-top">
              <span className="eyebrow">[ now playing · {pluralize(queueCount, 'track')} in queue ]</span>
              <div className="np-top-actions">
                {!guest && <>
                <button type="button" className="icon-btn bordered" onClick={() => onShareTrack(track.id)} title="Share track">
                  <Link2 size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn bordered"
                  onClick={() => {
                    onExpandedChange(false);
                    onOpenSettings(track.id);
                  }}
                  title="Track settings"
                  aria-label="Track settings"
                >
                  <SlidersHorizontal size={16} />
                </button>
                </>}
                <button type="button" className="icon-btn bordered" onClick={() => onExpandedChange(false)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="np-body">
              <div className="np-left">
                <div className="np-art-frame">
                  <img src={track.artwork} alt="" className="np-art" />
                  <div className="np-art-reflection" style={{ backgroundImage: `url(${track.artwork})` }} />
                </div>
              </div>

              <div className="np-right">
                <span className="eyebrow">[ {project ? `from ${project.title}` : 'single'} · version {track.version} ]</span>
                <h2>{track.title}</h2>
                <div className="np-meta-row">
                  {project ? (
                    <button
                      type="button"
                      className="np-project-link"
                      onClick={() => {
                        onExpandedChange(false);
                        onOpenProject(project.id);
                      }}
                    >
                      {project.title} <ArrowUpRight size={14} />
                    </button>
                  ) : (
                    <span className="muted">Loose track</span>
                  )}
                  <span className="dot-sep">·</span>
                  <span>{track.bpm ? `${track.bpm} BPM` : 'Free tempo'}</span>
                  {track.musicalKey ? (
                    <>
                      <span className="dot-sep">·</span>
                      <span>{track.musicalKey}</span>
                    </>
                  ) : null}
                </div>

                <div className="np-wave-block">
                  <SeekWave player={player} bars={92} height={64} tone="ink" />
                  <div className="np-time-row">
                    <span>{formatDuration(player.currentTime)}</span>
                    <span>/ {formatDuration(duration)}</span>
                  </div>
                </div>

                <div className="np-controls">
                  <button
                    type="button"
                    className={cn('np-ctl', player.shuffle && 'is-on')}
                    onClick={player.toggleShuffle}
                    aria-label="Shuffle queue"
                    title="Shuffle"
                  >
                    <Shuffle size={18} />
                  </button>
                  <button type="button" className="np-ctl" onClick={player.prev} aria-label="Previous track" title="Previous">
                    <SkipBack size={23} fill="currentColor" />
                  </button>
                  <button
                    type="button"
                    className="np-play"
                    onClick={player.togglePlay}
                    aria-label={player.isPlaying ? 'Pause' : 'Play'}
                  >
                    {player.isLoading ? (
                      <Loader2 size={26} className="spin" />
                    ) : player.isPlaying ? (
                      <Pause size={25} fill="currentColor" />
                    ) : (
                      <Play size={25} fill="currentColor" className="nudge-right" />
                    )}
                  </button>
                  <button type="button" className="np-ctl" onClick={player.next} aria-label="Next track" title="Next">
                    <SkipForward size={23} fill="currentColor" />
                  </button>
                  <button
                    type="button"
                    className={cn('np-ctl', player.repeatMode !== 'off' && 'is-on')}
                    onClick={player.cycleRepeat}
                    aria-label={`Repeat: ${player.repeatMode}`}
                    title={`Repeat: ${player.repeatMode}`}
                  >
                    {player.repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
                  </button>
                </div>

                <div className="np-volume-row">
                  <Volume2 size={16} />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={player.volume}
                    onChange={(e) => player.setVolume(Number(e.target.value))}
                    aria-label="Volume"
                  />
                  <span className="np-volume-val">{Math.round(player.volume * 100)}%</span>
                </div>

                <div className="np-tune-grid single">
                  <div className="np-card">
                    <div className="np-card-head">
                      <span className="eyebrow">[ a–b loop ]</span>
                      {player.loopA != null && (
                        <button type="button" className="text-link sm" onClick={player.clearLoop}>
                          Clear
                        </button>
                      )}
                    </div>
                    <p className="np-loop-label">{loopLabel}</p>
                    <div className="np-loop-times">
                      <div>
                        <span>A</span>
                        <strong>{player.loopA != null ? formatDuration(player.loopA) : '—:—'}</strong>
                      </div>
                      <div>
                        <span>B</span>
                        <strong>{player.loopB != null ? formatDuration(player.loopB) : '—:—'}</strong>
                      </div>
                    </div>
                    <div className="np-loop-btns">
                      <button type="button" className="btn btn-outline btn-sm" onClick={player.markLoopA}>
                        Set start (A)
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!canSetB}
                        onClick={() => player.markLoopB()}
                        title={canSetB ? 'Set loop end' : 'Mark a start point, then let the track play forward'}
                      >
                        Set end (B)
                      </button>
                    </div>
                    <p className="np-fineprint">
                      {player.loopA != null && player.loopB == null
                        ? 'Let it play forward, then press “Set end (B)”.'
                        : 'Perfect a chorus or a drum fill without leaving the player.'}
                    </p>
                  </div>
                </div>

                {track.notes ? (
                  <div className="np-note">
                    <span className="eyebrow">[ studio note ]</span>
                    <p>{track.notes}</p>
                  </div>
                ) : null}

                <div className="np-track-meta">
                  <span>{formatBytes(track.size)}</span>
                  <i />
                  <span>Updated {formatRelative(track.updatedAt)}</span>
                  <i />
                  <span>{pluralize(track.plays, 'play')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
