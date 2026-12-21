'use client';

import { BadgeCheck, Clock, Coins, Disc3, Headphones, Link2, Music2, Pause, Pin, Play, Sparkles, Star, TrendingUp, Users, X } from 'lucide-react';
import { memo, useMemo, type ReactNode } from 'react';
import { cn, combinedRating, formatLongDuration, formatNumber, pluralize } from '@/lib/format';
import { LOVED_AVG } from '@/lib/showcase';
import type { LibraryData, Track } from '@/lib/types';
import { libraryStats, milestoneStates } from '@/lib/unlocks';
import { RatingBadge } from '../RatingBadge';

/** Another star on the stage whose stats are open: the verified Orbit system, or a friend. */
export type StatsSubject = {
  kind: 'orbit' | 'friend';
  name: string;
  verified?: boolean;
  tracks: Track[];
  /** True when these tracks are in your library, so a row opens the track page. */
  openable: boolean;
};

type StageStatsProps = {
  data: LibraryData;
  /** Null or missing means your own library. */
  subject?: StatsSubject | null;
  currentId: string | null;
  isPlaying: boolean;
  /** True while the panel fades away. */
  leaving: boolean;
  onClose: () => void;
  onOpenTrack: (trackId: string) => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
};

/**
 * Music stats: what zooms into view when you pull all the way into a star.
 * Your own star shows your whole library. Other stars show their own tracks and ratings.
 * It sits over the stage as a frosted sheet, so the galaxy stays behind it.
 */
export const StageStats = memo(function StageStats({
  data,
  subject,
  currentId,
  isPlaying,
  leaving,
  onClose,
  onOpenTrack,
  onPlayTrack,
}: StageStatsProps) {
  const ownMode = !subject;
  const subjectName = subject?.name ?? '';
  const subjectKind = subject?.kind;
  const openable = ownMode || !!subject?.openable;

  const stats = useMemo(() => {
    const tracks = subject ? subject.tracks.filter((t) => !t.deletedAt) : data.tracks.filter((t) => !t.deletedAt);
    const albums = subject
      ? subject.kind === 'orbit'
        ? data.projects.filter((p) => !p.deletedAt && tracks.some((t) => t.projectId === p.id))
        : []
      : data.projects.filter((p) => !p.deletedAt);
    const totalSeconds = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
    const plays = tracks.reduce((sum, t) => sum + (t.plays || 0), 0);
    const listeners = tracks.reduce((sum, t) => sum + (t.listeners || 0), 0);
    const liveLinks = subject ? 0 : data.shares.filter((s) => s.active).length;
    const rated = tracks.filter((t) => (t.rating ?? 0) > 0).length;
    // Every star rating stat: your stars, listener stars, and both together.
    let ratingSum = 0;
    let ratingCount = 0;
    let lovedAll = 0;
    let fiveStar = 0;
    for (const t of tracks) {
      const r = combinedRating(t);
      ratingSum += r.avg * r.count;
      ratingCount += r.count;
      if (r.count > 0 && r.avg >= LOVED_AVG) lovedAll += 1;
      if (r.count > 0 && r.avg >= 4.995) fiveStar += 1;
    }
    const avgRating = ratingCount > 0 ? ratingSum / ratingCount : 0;
    const ownRated = tracks.filter((t) => (t.rating ?? 0) > 0);
    const ownCount = ownRated.length;
    const ownSum = ownRated.reduce((sum, t) => sum + (t.rating ?? 0), 0);
    const ownAvg = ownCount > 0 ? ownSum / ownCount : 0;
    const listenerTracks = tracks.filter((t) => (t.ratingsCount ?? 0) > 0);
    const listenerStars = tracks.reduce((sum, t) => sum + (t.ratingsSum ?? 0), 0);
    const listenerAvgAll = listenerStars / Math.max(1, ratingCount - ownCount);
    const fiveStars = tracks.reduce((sum, t) => sum + (t.ratingsFive ?? 0), 0);
    const lovedListener = tracks.filter((t) => {
      const c = t.ratingsCount ?? 0;
      return c > 0 && (t.ratingsSum ?? 0) / c >= LOVED_AVG;
    }).length;
    const pinnedTracks = tracks.filter((t) => t.pinned);
    const pinned = pinnedTracks.length + albums.filter((p) => p.pinned).length;
    const projectNames = new Map(albums.map((p) => [p.id, p.title]));
    const top = [...tracks]
      .sort((a, b) => b.plays - a.plays || b.listeners - a.listeners || +new Date(b.createdAt) - +new Date(a.createdAt))
      .slice(0, 5)
      .map((t) => ({
        track: t,
        album: t.projectId ? projectNames.get(t.projectId) ?? null : null,
      }));
    const topRated = tracks
      .filter((t) => combinedRating(t).count > 0)
      .sort((a, b) => {
        const ra = combinedRating(a);
        const rb = combinedRating(b);
        return rb.avg - ra.avg || rb.count - ra.count || b.plays - a.plays;
      })
      .slice(0, 5)
      .map((t) => ({
        track: t,
        album: t.projectId ? projectNames.get(t.projectId) ?? null : null,
        rating: combinedRating(t),
      }));
    return {
      tracks: tracks.length,
      albums: albums.length,
      totalSeconds,
      plays,
      listeners,
      liveLinks,
      rated,
      ratings: ratingCount,
      avgRating,
      lovedAll,
      fiveStar,
      ownCount,
      ownAvg,
      listenerCount: ratingCount - ownCount,
      listenerTracks: listenerTracks.length,
      listenerStars,
      listenerAvg: listenerAvgAll,
      fiveStars,
      lovedListener,
      pinned,
      top,
      topRated,
      queueIds: tracks.map((t) => t.id),
    };
  }, [data, subject]);

  // Library numbers (star points, milestones) and the next few customization unlocks. Own star only.
  const lib = useMemo(() => libraryStats(data), [data]);
  const unlocks = useMemo(() => {
    const states = milestoneStates(lib);
    return {
      done: states.filter((m) => m.done).length,
      total: states.length,
      next: states.filter((m) => !m.done).slice(0, 3),
    };
  }, [lib]);

  const avgRatingTile = {
    key: 'avg-rating',
    icon: <Star size={16} />,
    value: stats.ratings > 0 ? stats.avgRating.toFixed(1) : '—',
    label: stats.ratings === 1 ? 'avg rating · 1 rating' : `avg rating · ${formatNumber(stats.ratings)} ratings`,
  };

  const tiles = ownMode
    ? [
        { key: 'tracks', icon: <Music2 size={16} />, value: formatNumber(stats.tracks), label: stats.tracks === 1 ? 'track' : 'tracks' },
        { key: 'albums', icon: <Disc3 size={16} />, value: formatNumber(stats.albums), label: stats.albums === 1 ? 'album' : 'albums' },
        { key: 'time', icon: <Clock size={16} />, value: formatLongDuration(stats.totalSeconds), label: 'of music' },
        { key: 'plays', icon: <Headphones size={16} />, value: formatNumber(stats.plays), label: 'plays' },
        { key: 'listeners', icon: <Users size={16} />, value: formatNumber(stats.listeners), label: 'listeners' },
        { key: 'links', icon: <Link2 size={16} />, value: formatNumber(stats.liveLinks), label: stats.liveLinks === 1 ? 'live share link' : 'live share links' },
        avgRatingTile,
        { key: 'rated', icon: <Sparkles size={16} />, value: formatNumber(lib.loved), label: lib.loved === 1 ? 'song loved by listeners' : 'songs loved by listeners (4.5+)' },
        { key: 'pinned', icon: <Pin size={16} />, value: formatNumber(stats.pinned), label: stats.pinned === 1 ? 'pinned pick' : 'pinned picks' },
        { key: 'points', icon: <Coins size={16} />, value: formatNumber(lib.starPoints), label: 'star points to spend' },
      ]
    : [
        { key: 'tracks', icon: <Music2 size={16} />, value: formatNumber(stats.tracks), label: stats.tracks === 1 ? 'track' : 'tracks' },
        ...(stats.albums > 0
          ? [{ key: 'albums', icon: <Disc3 size={16} />, value: formatNumber(stats.albums), label: stats.albums === 1 ? 'album' : 'albums' }]
          : []),
        { key: 'time', icon: <Clock size={16} />, value: formatLongDuration(stats.totalSeconds), label: 'of music' },
        { key: 'plays', icon: <Headphones size={16} />, value: formatNumber(stats.plays), label: 'plays' },
        { key: 'listeners', icon: <Users size={16} />, value: formatNumber(stats.listeners), label: 'listeners' },
        avgRatingTile,
        {
          key: 'rated',
          icon: <Sparkles size={16} />,
          value: formatNumber(stats.lovedListener),
          label: stats.lovedListener === 1 ? 'song loved by listeners' : 'songs loved by listeners (4.5+)',
        },
      ];

  // Every star rating stat on one board.
  const ratingStats = ownMode
    ? [
        { key: 'own', label: 'Your ratings', value: `${formatNumber(stats.ownCount)} ${stats.ownCount === 1 ? 'song' : 'songs'}`, sub: stats.ownCount > 0 ? `avg ${stats.ownAvg.toFixed(1)} stars` : 'Nothing rated yet' },
        { key: 'listener', label: 'Listener ratings', value: `${formatNumber(stats.listenerCount)} ${stats.listenerCount === 1 ? 'rating' : 'ratings'}`, sub: stats.listenerCount > 0 ? `avg ${stats.listenerAvg.toFixed(1)} stars` : 'No listener ratings yet' },
        { key: 'all', label: 'All ratings', value: `${formatNumber(stats.ratings)} ${stats.ratings === 1 ? 'rating' : 'ratings'}`, sub: stats.ratings > 0 ? `avg ${stats.avgRating.toFixed(1)} stars` : 'No ratings yet' },
        { key: 'stars', label: 'Listener stars', value: `${formatNumber(stats.listenerStars)} ★`, sub: `${formatNumber(lib.pointsEarned)} star points earned` },
        { key: 'fivestars', label: 'Five-star ratings', value: formatNumber(lib.fiveStars), sub: 'from listeners' },
        { key: 'five', label: 'Five-star songs', value: formatNumber(stats.fiveStar), sub: 'all stars together' },
        { key: 'loved', label: 'Loved by listeners', value: formatNumber(stats.lovedListener), sub: '4.5 stars or higher' },
        { key: 'loved-all', label: 'Rated 4.5+ (all stars)', value: formatNumber(stats.lovedAll), sub: 'your stars and listener stars' },
        { key: 'listener-tracks', label: 'Songs listeners rated', value: formatNumber(stats.listenerTracks), sub: 'at least one listener rating' },
      ]
    : [
        { key: 'listener', label: 'Listener ratings', value: `${formatNumber(stats.listenerCount)} ${stats.listenerCount === 1 ? 'rating' : 'ratings'}`, sub: stats.listenerCount > 0 ? `avg ${stats.listenerAvg.toFixed(1)} stars` : 'No listener ratings yet' },
        { key: 'all', label: 'All ratings', value: `${formatNumber(stats.ratings)} ${stats.ratings === 1 ? 'rating' : 'ratings'}`, sub: stats.ratings > 0 ? `avg ${stats.avgRating.toFixed(1)} stars` : 'No ratings yet' },
        { key: 'stars', label: 'Listener stars', value: `${formatNumber(stats.listenerStars)} ★`, sub: 'from listeners' },
        { key: 'fivestars', label: 'Five-star ratings', value: formatNumber(stats.fiveStars), sub: 'from listeners' },
        { key: 'five', label: 'Five-star songs', value: formatNumber(stats.fiveStar), sub: 'all stars together' },
        { key: 'loved', label: 'Loved by listeners', value: formatNumber(stats.lovedListener), sub: '4.5 stars or higher' },
        { key: 'listener-tracks', label: 'Songs listeners rated', value: formatNumber(stats.listenerTracks), sub: 'at least one listener rating' },
      ];

  // Song row title: a button when the track has a page to open, plain text for a friend's track.
  const renderMain = (track: Track, album: string | null, rank: number): ReactNode => {
    const inner = (
      <>
        <span className="stage-stat-rank">{String(rank + 1).padStart(2, '0')}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="stage-stat-cover" src={track.artwork} alt="" />
        <span className="stage-stat-copy">
          <strong>{track.title}</strong>
          <small>{album ?? 'Single'}</small>
        </span>
      </>
    );
    return openable ? (
      <button type="button" className="stage-stat-main" onClick={() => onOpenTrack(track.id)} title={`Open ${track.title}`}>
        {inner}
      </button>
    ) : (
      <div className="stage-stat-main is-static">{inner}</div>
    );
  };

  const heading: { eyebrow: string; title: ReactNode; sub: string } = ownMode
    ? { eyebrow: '[ your orbit ]', title: 'Music stats', sub: 'Everything you have made, at a glance.' }
    : subjectKind === 'orbit'
      ? {
          eyebrow: '[ verified orbit ]',
          title: (
            <>
              Orbit
              <BadgeCheck size={22} className="stage-stats-verified" aria-label="Verified" />
            </>
          ),
          sub: 'Your picks in the verified Orbit system: pinned songs first, then the best rated.',
        }
      : {
          eyebrow: '[ friend ]',
          title: `${subjectName}’s music`,
          sub: `What ${subjectName} is sharing in their orbit, at a glance.`,
        };

  const noteText = ownMode
    ? 'Your own ratings show here, but milestones and star points only count listener ratings.'
    : subjectKind === 'orbit'
      ? 'These picks come from your library: pinned songs first, then the songs rated highest.'
      : `Stats show ${subjectName}’s plays, listeners and ratings from listeners.`;

  return (
    <div className={cn('stage-stats-layer', leaving && 'is-leaving')} onMouseDown={onClose}>
      <div
        className="stage-stats glass"
        role="dialog"
        aria-modal="true"
        aria-label={ownMode ? 'Music stats' : `${subjectName} stats`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="stage-stats-head">
          <div>
            <span className="eyebrow">{heading.eyebrow}</span>
            <h2>{heading.title}</h2>
            <p>{heading.sub}</p>
          </div>
          <button type="button" className="glass glass-round stage-stats-close" onClick={onClose} aria-label="Close music stats" title="Close">
            <X size={17} />
          </button>
        </header>

        <dl className="stage-stats-grid">
          {tiles.map((tile) => (
            <div key={tile.key} className="stage-stat">
              <dt>
                <span className="stage-stat-icon">{tile.icon}</span>
                {tile.label}
              </dt>
              <dd>{tile.value}</dd>
            </div>
          ))}
        </dl>

        <section className="stage-stats-ratings">
          <div className="stage-stats-subhead">
            <span className="eyebrow">[ star ratings ]</span>
            <span className="stage-stats-note">
              <Star size={13} /> Every star, counted
            </span>
          </div>
          <div className="stage-rating-grid">
            {ratingStats.map((r) => (
              <div key={r.key} className="stage-rating-cell">
                <span>{r.label}</span>
                <strong>{r.value}</strong>
                <small>{r.sub}</small>
              </div>
            ))}
            {ownMode ? (
              <div className="stage-rating-cell is-points">
                <span>Star points</span>
                <strong>{formatNumber(lib.starPoints)} to spend</strong>
                <small>
                  {formatNumber(lib.pointsSpent)} spent of {formatNumber(lib.pointsEarned)} earned
                </small>
              </div>
            ) : null}
          </div>
          <p className="stage-rating-note">{noteText}</p>
        </section>

        <section className="stage-stats-top">
          <div className="stage-stats-subhead">
            <span className="eyebrow">[ top tracks ]</span>
            <span className="stage-stats-note">
              <TrendingUp size={13} /> By plays
            </span>
          </div>
          {stats.top.length > 0 ? (
            <ol className="stage-stats-list">
              {stats.top.map(({ track, album }, i) => {
                const isCurrent = currentId === track.id;
                const isPlayingThis = isCurrent && isPlaying;
                return (
                  <li key={track.id} className={cn('stage-stat-row', isCurrent && 'is-current')}>
                    {renderMain(track, album, i)}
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
            <p className="stage-stats-empty">{ownMode ? 'No tracks yet. Add your first track, then come back to see your stats.' : 'No tracks yet.'}</p>
          )}
        </section>

        <section className="stage-stats-top">
          <div className="stage-stats-subhead">
            <span className="eyebrow">[ top rated ]</span>
            <span className="stage-stats-note">
              <Star size={13} /> {ownMode ? 'Your stars and listener stars' : 'Listener ratings'}
            </span>
          </div>
          {stats.topRated.length > 0 ? (
            <ol className="stage-stats-list">
              {stats.topRated.map(({ track, album, rating }, i) => {
                const isCurrent = currentId === track.id;
                const isPlayingThis = isCurrent && isPlaying;
                return (
                  <li key={track.id} className={cn('stage-stat-row', isCurrent && 'is-current')}>
                    {renderMain(track, album, i)}
                    <span className="stage-stat-nums">
                      <span>
                        <RatingBadge avg={rating.avg} count={rating.count} size={12} />
                      </span>
                      <span>
                        <strong>{formatNumber(track.plays)}</strong> plays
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
              {ownMode ? 'No ratings yet. Rate your songs, or share a link so listeners can rate them.' : 'No ratings yet.'}
            </p>
          )}
        </section>

        {ownMode ? (
          <section className="stage-stats-unlocks">
            <div className="stage-stats-subhead">
              <span className="eyebrow">[ unlocks ]</span>
              <span className="stage-stats-note">
                {unlocks.done} of {unlocks.total} unlocked
              </span>
            </div>
            {unlocks.next.length > 0 ? (
              <ul className="stage-unlock-list">
                {unlocks.next.map((m) => (
                  <li key={m.id} className="stage-unlock-row">
                    <div className="stage-unlock-copy">
                      <strong>{m.reward}</strong>
                      <small>
                        {m.goal} · {Math.min(m.current, m.target).toLocaleString()} / {m.target.toLocaleString()} {m.unit}
                      </small>
                    </div>
                    <span className="stage-unlock-bar" aria-hidden="true">
                      <i style={{ width: `${Math.round(m.pct * 100)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="stage-stats-empty">Every look is unlocked. Enjoy your system.</p>
            )}
          </section>
        ) : null}

        <footer className="stage-stats-foot">
          {ownMode ? (
            <>
              <span>
                {stats.rated > 0
                  ? `${pluralize(stats.rated, 'rated track')} · ${pluralize(stats.ratings, 'rating')} in all`
                  : 'Nothing rated yet'}
                {stats.pinned > 0 ? ` · ${pluralize(stats.pinned, 'pinned pick')}` : ''} · {formatNumber(lib.starPoints)} star points
              </span>
              <span>Your verified Orbit star shows your pinned picks and top-rated songs.</span>
            </>
          ) : (
            <>
              <span>
                {pluralize(stats.tracks, 'track')} · {formatNumber(stats.plays)} plays · {pluralize(stats.ratings, 'rating')} in all
              </span>
              <span>
                {subjectKind === 'orbit'
                  ? 'The verified Orbit star shows your pinned picks and top-rated songs.'
                  : `Stats for ${subjectName}’s orbit.`}
              </span>
            </>
          )}
        </footer>
      </div>
    </div>
  );
});
