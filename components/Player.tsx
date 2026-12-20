'use client';

import {
  ArrowUpRight,
  ChevronUp,
  Link2,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  clamp,
  cn,
  formatBytes,
  formatDuration,
  formatPitch,
  formatRelative,
  pluralize,
} from '@/lib/format';
import type { Project } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import { Waveform } from './Waveform';

type PlayerProps = {
  player: PlayerController;
  projects: Project[];
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
  onToggleFavorite: (trackId: string) => void;
  onOpenTrack: (trackId: string) => void;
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
  onToggleFavorite,
  onOpenTrack,
  onShareTrack,
}: PlayerProps) {
  const track = player.currentTrack;
  const duration = player.duration || track?.duration || 0;
  const progress = duration > 0 ? clamp(player.currentTime / duration, 0, 1) : 0;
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
  const tuningActive = player.speed !== 1 || player.pitch !== 0 || player.loopA != null;
  const canSetB = player.loopA != null && player.currentTime > player.loopA + 0.3;
  const loopLabel =
    player.loopA != null && player.loopB != null
      ? `Looping ${formatDuration(player.loopA)} – ${formatDuration(player.loopB)}`
      : player.loopA != null
        ? `Start at ${formatDuration(player.loopA)}. Now mark an end point.`
        : 'No loop set. Play the track, then mark a start and end.';

  return (
    <>
      <div className="player-dock-wrap">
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
              <button type="button" className="pd-title" onClick={() => onOpenTrack(track.id)} title={track.title}>
                {track.title}
              </button>
              <span className="pd-sub">
                {project ? project.title : 'Single'} · v{track.version}
              </span>
            </div>
            <button
              type="button"
              className={cn('icon-btn pd-btn pd-star', track.favorite && 'is-fav')}
              onClick={() => onToggleFavorite(track.id)}
              aria-label={track.favorite ? 'Unstar track' : 'Star track'}
              title={track.favorite ? 'Remove from Starred' : 'Add to Starred'}
            >
              <Star size={16} fill={track.favorite ? 'currentColor' : 'none'} />
            </button>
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
              className={cn('icon-btn pd-btn pd-tune-btn', tuningActive && 'is-on')}
              onClick={() => onExpandedChange(true)}
              aria-label="Speed, pitch and loop controls"
              title="Speed, pitch & loop"
            >
              <SlidersHorizontal size={17} />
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
      </div>

      {expanded && (
        <div className="np-overlay" role="dialog" aria-modal="true" aria-label="Now playing">
          <button type="button" className="np-backdrop" onClick={() => onExpandedChange(false)} aria-label="Close now playing" />
          <div className="np-sheet">
            <div className="np-top">
              <span className="eyebrow">[ now playing · {pluralize(queueCount, 'track')} in queue ]</span>
              <div className="np-top-actions">
                <button type="button" className="icon-btn bordered" onClick={() => onShareTrack(track.id)} title="Share track">
                  <Link2 size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn bordered"
                  onClick={() => {
                    onExpandedChange(false);
                    onOpenTrack(track.id);
                  }}
                  title="Track details"
                >
                  <SlidersHorizontal size={16} />
                </button>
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
                        onOpenTrack(track.id);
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

                <div className="np-tune-grid">
                  <div className="np-card">
                    <div className="np-card-head">
                      <span className="eyebrow">[ tape control ]</span>
                      {(player.speed !== 1 || player.pitch !== 0) && (
                        <button type="button" className="text-link sm" onClick={player.resetSpeed}>
                          <RotateCcw size={12} /> Reset
                        </button>
                      )}
                    </div>
                    <div className="np-slider-row">
                      <div className="np-slider-label">
                        <span>Speed</span>
                        <strong>{player.speed.toFixed(2)}×</strong>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.5}
                        step={0.01}
                        value={player.speed}
                        onChange={(e) => player.setSpeed(Number(e.target.value))}
                        aria-label="Playback speed"
                      />
                      <div className="np-slider-scale">
                        <span>0.5×</span>
                        <span>1×</span>
                        <span>1.5×</span>
                      </div>
                    </div>
                    <div className="np-slider-row">
                      <div className="np-slider-label">
                        <span>Pitch</span>
                        <strong>{formatPitch(player.pitch)}</strong>
                      </div>
                      <input
                        type="range"
                        min={-6}
                        max={6}
                        step={1}
                        value={player.pitch}
                        onChange={(e) => player.setPitch(Number(e.target.value))}
                        aria-label="Pitch shift in semitones"
                      />
                      <div className="np-slider-scale">
                        <span>−6 st</span>
                        <span>Original</span>
                        <span>+6 st</span>
                      </div>
                    </div>
                    <p className="np-fineprint">Tape-style: shifting the pitch also moves the speed.</p>
                  </div>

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
