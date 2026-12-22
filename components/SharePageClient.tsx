'use client';

import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Download,
  Headphones,
  Loader2,
  Lock,
  Pause,
  Play,
  Shuffle,
  SkipBack,
  SkipForward,
  Users,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiRateShare, apiRecordPlay, apiShare, downloadUrl, errorMessage } from '@/lib/client';
import { clamp, cn, formatDuration, formatLongDuration, formatNumber, initials, pluralize } from '@/lib/format';
import type { LockedSharePayload, PublicOwner, SharePayload } from '@/lib/types';
import { PageSky } from './views/SpaceBackdrop';
import { Logo, LogoSpinner } from './Logo';
import { PlayerDock } from './PlayerDock';
import { StarRating } from './StarRating';
import { Equalizer, Waveform } from './Waveform';

type PageState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'locked'; invalid: boolean; owner: PublicOwner }
  | { kind: 'ready'; payload: SharePayload };

function ShareSeek({
  peaks,
  progress,
  duration,
  onSeek,
  bars = 72,
  height = 28,
}: {
  peaks: number[];
  progress: number;
  duration: number;
  onSeek: (time: number) => void;
  bars?: number;
  height?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const seekTo = (clientX: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || duration <= 0) return;
    onSeek(clamp((clientX - rect.left) / rect.width, 0, 1) * duration);
  };
  return (
    <div
      ref={wrapRef}
      className="seek-wave pd-wave"
      role="slider"
      tabIndex={0}
      aria-label="Seek in track"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(progress * duration)}
      onPointerDown={(e) => {
        e.preventDefault();
        seekTo(e.clientX);
        const onMove = (ev: PointerEvent) => seekTo(ev.clientX);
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
          onSeek(progress * duration + 5);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onSeek(progress * duration - 5);
        }
      }}
    >
      <Waveform peaks={peaks} bars={bars} height={height} tone="lime" progress={progress} />
    </div>
  );
}

function PublicNav() {
  return (
    <nav className="public-nav">
      <Logo />
      <div className="public-nav-actions">
        <a href="/discover" className="btn btn-ghost btn-sm">
          Discover
        </a>
        <a href="/" className="btn btn-primary btn-sm">
          Open your studio <ArrowUpRight size={14} />
        </a>
      </div>
    </nav>
  );
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-footer-brand">
        <Logo />
        <p>always in rotation.</p>
      </div>
      <div className="public-footer-links">
        <a href="/discover">Discover</a>
        <a href="/">Open your studio</a>
      </div>
    </footer>
  );
}

export function SharePageClient({ token }: { token: string }) {
  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [passwordInput, setPasswordInput] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [unlockPassword, setUnlockPassword] = useState<string | undefined>(undefined);

  // Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [error, setError] = useState<string | null>(null);
  const [countedIds, setCountedIds] = useState<Set<string>>(new Set());
  // Star ratings this listener gave, kept in this browser.
  const [myRatings, setMyRatings] = useState<Record<string, number>>({});
  const [ratingBusy, setRatingBusy] = useState<string | null>(null);
  const [rateNote, setRateNote] = useState<string | null>(null);

  const tokenRef = useRef(token);
  tokenRef.current = token;
  const passwordRef = useRef<string | undefined>(unlockPassword);
  passwordRef.current = unlockPassword;
  const pendingPlayRef = useRef(false);
  const recordedRef = useRef<Set<string>>(new Set());
  const orderRef = useRef<string[]>(order);
  orderRef.current = order;
  const currentIdRef = useRef<string | null>(currentId);
  currentIdRef.current = currentId;

  const payload = state.kind === 'ready' ? state.payload : null;
  const tracks = payload?.tracks ?? [];
  const currentTrack = tracks.find((t) => t.id === currentId) ?? null;
  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;

  // Send a 1 to 5 star rating for one track. One rating per track per browser.
  const rateTrack = async (trackId: string, stars: number) => {
    if (myRatings[trackId] || ratingBusy) return;
    setRatingBusy(trackId);
    setRateNote(null);
    try {
      const res = await apiRateShare(token, trackId, stars, passwordRef.current);
      setState((prev) =>
        prev.kind === 'ready'
          ? {
              ...prev,
              payload: {
                ...prev.payload,
                tracks: prev.payload.tracks.map((t) =>
                  t.id === trackId ? { ...t, ratingsSum: res.ratingsSum, ratingsCount: res.ratingsCount } : t,
                ),
              },
            }
          : prev,
      );
      const next = { ...myRatings, [trackId]: stars };
      setMyRatings(next);
      try {
        localStorage.setItem(`orbit.ratings.${token}`, JSON.stringify(next));
      } catch {
        /* storage may be off; the rating still counts for this visit */
      }
      setRateNote('Thanks. Your rating was sent.');
    } catch (err) {
      setRateNote(errorMessage(err));
    } finally {
      setRatingBusy(null);
    }
  };

  // Initial fetch.
  useEffect(() => {
    let active = true;
    setState({ kind: 'loading' });
    setCurrentId(null);
    setOrder([]);
    setIsPlaying(false);
    recordedRef.current = new Set();
    setCountedIds(new Set());
    setUnlockPassword(undefined);
    setRateNote(null);
    try {
      const raw = localStorage.getItem(`orbit.ratings.${token}`);
      const saved = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      setMyRatings(saved && typeof saved === 'object' ? saved : {});
    } catch {
      setMyRatings({});
    }
    apiShare(token)
      .then((res) => {
        if (!active) return;
        if (res.data && res.data.locked) {
          setState({ kind: 'locked', invalid: Boolean(res.data.invalid), owner: res.data.owner });
        } else if (res.data && !res.data.locked) {
          setState({ kind: 'ready', payload: res.data });
        } else {
          setState({ kind: 'error', message: res.error || 'This link is no longer available.' });
        }
      })
      .catch((err) => {
        if (active) setState({ kind: 'error', message: errorMessage(err) });
      });
    return () => {
      active = false;
    };
  }, [token]);

  // Load a newly selected track and play it when requested.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    const same = audio.dataset.trackId === currentTrack.id && audio.dataset.audioUrl === currentTrack.audioUrl;
    if (!same) {
      audio.pause();
      audio.src = currentTrack.audioUrl;
      audio.dataset.trackId = currentTrack.id;
      audio.dataset.audioUrl = currentTrack.audioUrl;
      audio.load();
      setCurrentTime(0);
      setDuration(currentTrack.duration || 0);
    }
    if (pendingPlayRef.current) {
      pendingPlayRef.current = false;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setError('Playback could not start. Tap play once more.');
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, currentTrack?.audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume]);

  // Audio element events.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => {
      setIsPlaying(true);
      setError(null);
      const t = currentTrackRef.current;
      if (!t || recordedRef.current.has(t.id)) return;
      recordedRef.current.add(t.id);
      setCountedIds(new Set(recordedRef.current));
      apiRecordPlay(tokenRef.current, t.id, passwordRef.current)
        .then((res) => {
          setState((prev) =>
            prev.kind === 'ready'
              ? {
                  ...prev,
                  payload: {
                    ...prev.payload,
                    share: { ...prev.payload.share, plays: res.plays, listeners: res.listeners },
                  },
                }
              : prev,
          );
        })
        .catch(() => undefined);
    };
    const onPause = () => setIsPlaying(false);
    const onTime = () => {
      setCurrentTime(audio.currentTime);
      const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : currentTrackRef.current?.duration ?? 0;
      if (d > 0) setDuration(d);
    };
    const onMeta = () => {
      const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : currentTrackRef.current?.duration ?? 0;
      if (d > 0) setDuration(d);
    };
    const onEnded = () => {
      const ids = orderRef.current;
      const cur = currentIdRef.current;
      const idx = cur ? ids.indexOf(cur) : -1;
      const nextId = idx >= 0 ? ids[idx + 1] : undefined;
      if (nextId) {
        pendingPlayRef.current = true;
        setError(null);
        setCurrentId(nextId);
      } else {
        setIsPlaying(false);
        setCurrentTime(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : currentTrackRef.current?.duration ?? 0);
      }
    };
    const onError = () => {
      if (!audio.dataset.trackId) return;
      setIsPlaying(false);
      setError('This track could not be loaded. Try again in a moment.');
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, []);

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setPwError('Enter the password to continue.');
      return;
    }
    setPwBusy(true);
    setPwError(null);
    try {
      const res = await apiShare(token, passwordInput);
      if (res.data && !res.data.locked) {
        setUnlockPassword(passwordInput);
        setState({ kind: 'ready', payload: res.data });
        recordedRef.current = new Set();
        setCountedIds(new Set());
        setPasswordInput('');
      } else {
        const locked = res.data as LockedSharePayload | null;
        setPwError(
          locked?.invalid || res.httpStatus === 401
            ? 'That password is not right. Try again.'
            : res.error || 'That password is not right. Try again.',
        );
      }
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setPwBusy(false);
    }
  };

  const playTrack = (trackId: string, newOrder: string[]) => {
    const audio = audioRef.current;
    if (!audio) return;
    orderRef.current = newOrder;
    setOrder(newOrder);
    if (currentIdRef.current === trackId) {
      if (audio.paused) {
        audio.play().catch(() => setError('Playback could not start. Tap play once more.'));
      } else {
        audio.pause();
      }
      return;
    }
    pendingPlayRef.current = true;
    setError(null);
    setCurrentId(trackId);
  };

  const handlePlayAll = () => {
    if (!tracks.length) return;
    const first = tracks[0];
    playTrack(first.id, tracks.map((t) => t.id));
  };

  const handleShuffle = () => {
    if (!tracks.length) return;
    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
    const first = shuffled[0];
    playTrack(first.id, shuffled.map((t) => t.id));
  };

  const toggleCurrent = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) audio.play().catch(() => setError('Playback could not start. Tap play once more.'));
    else audio.pause();
  };

  const step = (dir: 1 | -1) => {
    if (!currentId) return;
    const idx = order.indexOf(currentId);
    const nextId = idx >= 0 ? order[idx + dir] : undefined;
    if (!nextId) return;
    pendingPlayRef.current = true;
    setError(null);
    setCurrentId(nextId);
  };

  const seek = (time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const d = duration || currentTrack?.duration || 0;
    const next = clamp(time, 0, Math.max(0, d - 0.05));
    try {
      audio.currentTime = next;
      setCurrentTime(next);
    } catch {
      /* not ready yet */
    }
  };

  const idx = currentId ? order.indexOf(currentId) : -1;
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < order.length - 1;
  const progress = duration > 0 ? clamp(currentTime / duration, 0, 1) : 0;

  return (
    <div className="share-root">
      <PageSky />
      <audio ref={audioRef} preload="metadata" className="app-audio" />

      {state.kind === 'loading' && (
        <div className="share-page">
          <PublicNav />
          <div className="boot-screen inline-boot">
            <LogoSpinner />
            <p className="eyebrow">[ opening the listening room ]</p>
          </div>
        </div>
      )}

      {state.kind === 'error' && (
        <div className="share-page">
          <PublicNav />
          <main className="lock-main">
            <div className="lock-card error-card">
              <span className="boot-error-icon">
                <AlertCircle size={26} />
              </span>
              <span className="eyebrow">[ link unavailable ]</span>
              <h1>
                This link has left <em>the room.</em>
              </h1>
              <p>{state.message}</p>
              <div className="lock-error-actions">
                <a href="/discover" className="btn btn-primary btn-lg">
                  Browse Discover
                </a>
                <a href="/" className="btn btn-outline btn-lg">
                  Open your studio
                </a>
              </div>
            </div>
          </main>
          <PublicFooter />
        </div>
      )}

      {state.kind === 'locked' && (
        <div className="share-page">
          <PublicNav />
          <main className="lock-main">
            <div className="lock-card">
              <div className="lock-art" aria-hidden="true">
                <span className="lock-art-disc" />
                <span className="lock-art-lock">
                  <Lock size={26} />
                </span>
              </div>
              <span className="eyebrow">[ private listening room ]</span>
              <h1>
                This one is <em>just for you.</em>
              </h1>
              <p>{state.owner.name} protected this link with a password. Enter it below to listen.</p>
              <form className="lock-form" onSubmit={submitPassword}>
                <label className="field">
                  <span className="field-label">Password</span>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (pwError) setPwError(null);
                    }}
                    placeholder="Enter the password"
                    autoFocus
                    autoComplete="off"
                    disabled={pwBusy}
                  />
                </label>
                {pwError ? (
                  <div className="form-error" role="alert">
                    <AlertCircle size={15} /> {pwError}
                  </div>
                ) : null}
                <button type="submit" className="btn btn-primary btn-lg lock-submit" disabled={pwBusy}>
                  {pwBusy ? <Loader2 size={17} className="spin" /> : <Lock size={16} />}
                  {pwBusy ? 'Checking…' : 'Unlock & listen'}
                </button>
              </form>
              <span className="lock-owner">
                <span className="avatar sm">{initials(state.owner.name)}</span>
                Shared by {state.owner.name} · @{state.owner.handle}
              </span>
            </div>
          </main>
          <PublicFooter />
        </div>
      )}

      {state.kind === 'ready' && payload && (
        <div className="share-page">
          <PublicNav />
          <main className="share-main">
            <section className="share-hero">
              <div className="share-hero-art-wrap">
                <img src={payload.project.artwork} alt="" className="share-hero-art" />
                <span className="share-art-badge">
                  <span className="live-dot" /> {unlockPassword ? 'Password unlocked' : 'Private link'}
                </span>
              </div>
              <div className="share-hero-copy">
                <div className="eyebrow-row">
                  <span className="eyebrow">
                    [ {payload.share.targetType === 'project' ? 'project link' : 'track link'} · shared by @{payload.owner.handle} ]
                  </span>
                </div>
                <h1>{payload.project.title}</h1>
                <p className="share-desc">{payload.project.description}</p>

                <div className="share-byline-row">
                  <span className="share-owner">
                    <span className="avatar sm">{initials(payload.owner.name)}</span>
                    <span>
                      <strong>{payload.owner.name}</strong>
                      <small>@{payload.owner.handle}</small>
                    </span>
                  </span>
                  <span className="dot-sep">·</span>
                  <span>{pluralize(tracks.length, 'track')}</span>
                  <span className="dot-sep">·</span>
                  <span>{formatLongDuration(tracks.reduce((sum, t) => sum + t.duration, 0))}</span>
                </div>

                <div className="share-hero-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-xl"
                    onClick={handlePlayAll}
                    disabled={!tracks.length}
                  >
                    {currentId === tracks[0]?.id && isPlaying ? (
                      <Pause size={18} fill="currentColor" />
                    ) : (
                      <Play size={18} fill="currentColor" />
                    )}
                    {currentId === tracks[0]?.id && isPlaying
                      ? 'Pause'
                      : tracks.length > 1
                        ? 'Play all'
                        : 'Play track'}
                  </button>
                  {tracks.length > 1 && (
                    <button type="button" className="btn btn-outline btn-xl" onClick={handleShuffle}>
                      <Shuffle size={17} /> Shuffle
                    </button>
                  )}
                </div>

                <div className="share-stats-row">
                  <span>
                    <Headphones size={14} /> {formatNumber(payload.share.plays)} plays
                  </span>
                  <span>
                    <Users size={14} /> {formatNumber(payload.share.listeners)} listeners
                  </span>
                  {payload.share.allowDownload ? (
                    <span>
                      <Download size={14} /> Downloads on
                    </span>
                  ) : (
                    <span>
                      <Lock size={14} /> Streaming only
                    </span>
                  )}
                </div>
              </div>
            </section>

            <section className="share-tracklist">
              <div className="section-head">
                <div>
                  <span className="eyebrow">[ tracklist ]</span>
                  <h2>{tracks.length > 1 ? 'Listen in order.' : 'Press play.'}</h2>
                </div>
                <span className="muted">Streaming privately on orbit</span>
              </div>

              <div className="share-tracks">
                {tracks.map((t) => {
                  const isCurrent = currentId === t.id;
                  const playingThis = isCurrent && isPlaying;
                  const rowProgress = isCurrent && duration > 0 ? clamp(currentTime / duration, 0, 1) : 0;
                  return (
                    <div className={cn('share-track-row', isCurrent && 'is-current')} key={t.id}>
                      <button
                        type="button"
                        className="share-track-main"
                        onClick={() => playTrack(t.id, tracks.map((x) => x.id))}
                        aria-label={playingThis ? `Pause ${t.title}` : `Play ${t.title}`}
                      >
                        <span className="share-track-play">
                          {playingThis ? <Equalizer /> : <Play size={15} fill="currentColor" />}
                        </span>
                        <span className="share-track-copy">
                          <strong>{t.title}</strong>
                          <small>
                            {isCurrent && playingThis
                              ? `Playing · ${formatDuration(currentTime)} / ${formatDuration(duration)}`
                              : [t.version > 1 ? `Version ${t.version}` : null, t.bpm ? `${t.bpm} BPM` : null, t.musicalKey]
                                  .filter(Boolean)
                                  .join(' · ') || 'Shared track'}
                          </small>
                        </span>
                        <Waveform
                          peaks={t.peaks}
                          bars={44}
                          height={28}
                          tone="ink"
                          progress={rowProgress}
                          className="share-track-wave"
                        />
                        <span className="share-track-time">{formatDuration(t.duration)}</span>
                      </button>
                      {payload.share.allowDownload ? (
                        <a
                          href={downloadUrl(t.audioUrl, t.title)}
                          download
                          className="icon-btn bordered share-dl"
                          aria-label={`Download ${t.title}`}
                          title="Download track"
                        >
                          <Download size={16} />
                        </a>
                      ) : null}
                      <div className="share-track-rate">
                        <span className={cn('share-rate-avg', t.ratingsCount === 0 && 'is-empty')}>
                          {t.ratingsCount > 0 ? (
                            <>
                              <StarRating
                                value={Math.round((t.ratingsSum / t.ratingsCount) * 2) / 2}
                                readOnly
                                size={13}
                                label={`Average ${(t.ratingsSum / t.ratingsCount).toFixed(1)} out of 5 stars`}
                              />
                              <strong>{(t.ratingsSum / t.ratingsCount).toFixed(1)}</strong>
                              <small>from {pluralize(t.ratingsCount, 'rating')}</small>
                            </>
                          ) : (
                            'Not rated yet'
                          )}
                        </span>
                        {myRatings[t.id] ? (
                          <span className="share-rate-mine">
                            <Check size={13} /> You rated {myRatings[t.id]} star{myRatings[t.id] > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="share-rate-pick">
                            <span>Rate this song</span>
                            <StarRating
                              value={0}
                              onChange={(stars) => void rateTrack(t.id, stars)}
                              size={17}
                              label={`Rate ${t.title} from 1 to 5 stars`}
                            />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {rateNote && (
                <p className="share-counted-note" role="status">
                  <Check size={13} /> {rateNote}
                </p>
              )}
              {countedIds.size > 0 && (
                <p className="share-counted-note">
                  <Check size={13} /> Your listen was counted. {payload.owner.name} can see that someone tuned in.
                </p>
              )}
            </section>

            <section className="share-cta">
              <div>
                <span className="eyebrow">[ your turn ]</span>
                <h2>Your unfinished music deserves a quiet home.</h2>
                <p>Keep every version, capture ideas, and share private links without the noise.</p>
              </div>
              <a href="/" className="btn btn-lime btn-lg">
                Open your studio <ArrowUpRight size={16} />
              </a>
            </section>
          </main>

          <PublicFooter />

          {currentTrack && (
            <PlayerDock className="share-player-wrap">
              {error ? (
                <div className="pd-error" role="alert" onClick={() => setError(null)}>
                  {error} <span>Dismiss</span>
                </div>
              ) : null}
              <div className="player-dock share-dock">
                <div className="pd-left">
                  <div className="pd-cover is-static">
                    <img src={currentTrack.artwork} alt="" />
                  </div>
                  <div className="pd-meta">
                    <span className="pd-title">{currentTrack.title}</span>
                    <span className="pd-sub">
                      {payload.project.title} · {payload.owner.name}
                    </span>
                  </div>
                </div>
                <div className="pd-center">
                  <div className="pd-controls">
                    <button
                      type="button"
                      className="icon-btn pd-btn"
                      onClick={() => step(-1)}
                      disabled={!hasPrev}
                      aria-label="Previous track"
                    >
                      <SkipBack size={17} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      className="pd-play"
                      onClick={toggleCurrent}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
                    </button>
                    <button
                      type="button"
                      className="icon-btn pd-btn"
                      onClick={() => step(1)}
                      disabled={!hasNext}
                      aria-label="Next track"
                    >
                      <SkipForward size={17} fill="currentColor" />
                    </button>
                  </div>
                  <div className="pd-progress-row">
                    <span className="pd-time">{formatDuration(currentTime)}</span>
                    <ShareSeek
                      peaks={currentTrack.peaks}
                      progress={progress}
                      duration={duration || currentTrack.duration}
                      onSeek={seek}
                    />
                    <span className="pd-time">{formatDuration(duration || currentTrack.duration)}</span>
                  </div>
                </div>
                <div className="pd-right">
                  <div className="pd-volume">
                    <Volume2 size={16} />
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      aria-label="Volume"
                    />
                  </div>
                </div>
              </div>
            </PlayerDock>
          )}
        </div>
      )}
    </div>
  );
}
