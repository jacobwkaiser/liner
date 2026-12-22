'use client';

import { Headphones, Pause, Play, Users, X } from 'lucide-react';
import { memo, useMemo } from 'react';
import { cn, formatNumber } from '@/lib/format';
import type { LibraryData } from '@/lib/types';

type StageStatsProps = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  /** True while the panel fades away. */
  leaving: boolean;
  onClose: () => void;
  onOpenTrack: (trackId: string) => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
};

/**
 * Music stats: what comes into view when you zoom all the way into your star.
 * Just plays, listeners and the top songs.
 */
export const StageStats = memo(function StageStats({
  data,
  currentId,
  isPlaying,
  leaving,
  onClose,
  onOpenTrack,
  onPlayTrack,
}: StageStatsProps) {
  const stats = useMemo(() => {
    const tracks = data.tracks.filter((t) => !t.deletedAt);
    return {
      plays: tracks.reduce((sum, t) => sum + (t.plays || 0), 0),
      listeners: tracks.reduce((sum, t) => sum + (t.listeners || 0), 0),
      top: [...tracks].sort((a, b) => b.plays - a.plays || b.listeners - a.listeners).slice(0, 5),
      queueIds: tracks.map((t) => t.id),
    };
  }, [data.tracks]);
  const albums = useMemo(() => new Map(data.projects.map((p) => [p.id, p.title])), [data.projects]);

  return (
    <div className={cn('stage-stats-layer', leaving && 'is-leaving')} onMouseDown={onClose}>
      <div
        className="stage-stats glass"
        role="dialog"
        aria-modal="true"
        aria-label="Music stats"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="stage-stats-head">
          <div>
            <h2>Music stats</h2>
          </div>
          <button type="button" className="glass glass-round stage-stats-close" onClick={onClose} aria-label="Close music stats" title="Close">
            <X size={17} />
          </button>
        </header>

        <dl className="stage-stats-grid">
          <div className="stage-stat">
            <dt>
              <span className="stage-stat-icon"><Headphones size={16} /></span>
              plays
            </dt>
            <dd>{formatNumber(stats.plays)}</dd>
          </div>
          <div className="stage-stat">
            <dt>
              <span className="stage-stat-icon"><Users size={16} /></span>
              listeners
            </dt>
            <dd>{formatNumber(stats.listeners)}</dd>
          </div>
        </dl>

        <section className="stage-stats-top">
          <div className="stage-stats-subhead">
            <h3>Top songs</h3>
          </div>
          {stats.top.length > 0 ? (
            <ol className="stage-stats-list">
              {stats.top.map((track, i) => {
                const isCurrent = currentId === track.id;
                const isPlayingThis = isCurrent && isPlaying;
                const main = (
                  <>
                    <span className="stage-stat-rank">{String(i + 1).padStart(2, '0')}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="stage-stat-cover" src={track.artwork} alt="" />
                    <span className="stage-stat-copy">
                      <strong>{track.title}</strong>
                      <small>{(track.projectId && albums.get(track.projectId)) || 'Single'}</small>
                    </span>
                  </>
                );
                return (
                  <li key={track.id} className={cn('stage-stat-row', isCurrent && 'is-current')}>
                    <button type="button" className="stage-stat-main" onClick={() => onOpenTrack(track.id)} title={`Open ${track.title}`}>
                      {main}
                    </button>
                    <span className="stage-stat-nums">
                      <span>
                        <strong>{formatNumber(track.plays)}</strong> plays
                      </span>
                      <span>
                        <strong>{formatNumber(track.listeners)}</strong> listeners
                      </span>
                    </span>
                    <button
                      type="button"
                      className="glass glass-round stage-stat-play"
                      onClick={() => onPlayTrack(track.id, stats.queueIds)}
                      aria-label={isPlayingThis ? `Pause ${track.title}` : `Play ${track.title}`}
                      title={isPlayingThis ? 'Pause' : 'Play'}
                    >
                      {isPlayingThis ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="stage-stats-empty">
              No songs yet. Add your first one, then come back to see your stats.
            </p>
          )}
        </section>
      </div>
    </div>
  );
});
