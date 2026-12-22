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
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_CUSTOMIZATION, readCustomization, stageCssVars, type Customization } from '@/lib/customize';
import {
  cn,
  combinedRating,
  formatBytes,
  formatDate,
  formatDuration,
  formatLongDuration,
  formatNumber,
  formatRelative,
  originalFileName,
  pluralize,
  projectDiscCount,
  trackDisc,
  tracksForProject,
} from '@/lib/format';
import type { LibraryData, Project, Track } from '@/lib/types';
import { libraryStats } from '@/lib/unlocks';
import { FlairModal } from '../FlairModal';
import { ProfileAvatar } from '../ProfileAvatar';
import { StarRating } from '../StarRating';
import { TrackTable } from '../TrackTable';
import { Waveform } from '../Waveform';
import { SpaceBackdrop, SpaceGrainOverlay } from './SpaceBackdrop';

type TrackDetailProps = {
  data: LibraryData;
  track: Track;
  project: Project | null;
  currentId: string | null;
  isPlaying: boolean;
  /** Name of the place the back button returns to, e.g. "Your orbit" or an album. */
  backLabel: string;
  onBack: () => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  /** Sets your own star rating for a track. 0 clears it. */
  onSetRating: (trackId: string, rating: number) => void;
  onTogglePin: (trackId: string) => void;
  /** Opens the profile editor. */
  onEditProfile: () => void;
  onOpenTrack: (trackId: string) => void;
  onOpenSettings: (trackId: string) => void;
  onShareTrack: (trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onAddTracks: (projectId?: string | null) => void;
  /** Saves a cover flair for a song or an album ('none' removes it). */
  onSetFlair: (targetType: 'track' | 'project', id: string, flair: string) => void;
};

/** How long the page takes to fade away before it closes. Keep in step with `.track-stage.is-leaving`. */
const LEAVE_MS = 240;

/**
 * The track page. It lives on the same night sky as the home screen: the user's own sky,
 * grain, frosted glass cards and the same fonts, so moving between a star and a track
 * feels like one place.
 */
export const TrackDetail = memo(function TrackDetail({
  data,
  track,
  project,
  currentId,
  isPlaying,
  backLabel,
  onBack,
  onPlayTrack,
  onSetRating,
  onTogglePin,
  onEditProfile,
  onOpenTrack,
  onOpenSettings,
  onShareTrack,
  onOpenProject,
  onAddTracks,
  onSetFlair,
}: TrackDetailProps) {
  // True while the cover flair picker is open.
  const [flairOpen, setFlairOpen] = useState(false);
  // Custom look: null until the saved value loads, so the first paint uses the default sky.
  const [custom, setCustom] = useState<Customization | null>(null);
  useEffect(() => {
    setCustom(readCustomization());
  }, []);
  const look = custom ?? DEFAULT_CUSTOMIZATION;
  const stageVars = useMemo(() => stageCssVars(look) as CSSProperties, [look]);

  // Closing fades the page out first, then goes back. The timer is cleared if the page
  // closes another way (for example the player opens a different track).
  const [leaving, setLeaving] = useState(false);
  const timerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
  // Every way out fades the page away first, then moves on.
  const leaveThen = (go: () => void) => {
    if (leaving) return;
    setLeaving(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      go();
    }, LEAVE_MS);
  };
  const goBack = () => leaveThen(onBack);

  const isCurrent = currentId === track.id;
  const isPlayingThis = isCurrent && isPlaying;
  // Combined rating: your own stars and the listener stars together.
  const rating = combinedRating(track);
  const albumTracks = project ? tracksForProject(data.tracks, project.id) : [];
  const queueIds = albumTracks.length ? albumTracks.map((t) => t.id) : [track.id];
  const share = data.shares.find((s) => s.targetType === 'track' && s.targetId === track.id && s.active);
  const discCount = project ? projectDiscCount(project, data.tracks) : 1;
  const discValue = Math.min(trackDisc(track), discCount);
  const coverGlow = look.sun.glow;
  const stageStyle = { ...stageVars, '--track-glow': coverGlow } as CSSProperties;

  return (
    <div className={cn('stage track-stage', leaving && 'is-leaving')} style={stageStyle} data-sky="me">
      <div className="stage-sky">
        <SpaceBackdrop sky={look.sky} parallax={look.motion.parallax} />
      </div>
      <div className="track-stage-scrim" aria-hidden="true" />
      <div className="track-stage-topfade" aria-hidden="true" />
      <SpaceGrainOverlay />

      <header className="stage-top track-stage-top">
        <button
          type="button"
          className="glass track-back"
          onClick={goBack}
          aria-label={`Back to ${backLabel}`}
          title={`Back to ${backLabel}`}
        >
          <ArrowLeft size={16} />
          <span>{backLabel}</span>
        </button>
        <div className="track-stage-tools">
          <button
            type="button"
            className="glass track-profile-btn"
            onClick={onEditProfile}
            aria-label={`Edit profile (${data.user.name})`}
            title="Edit profile"
          >
            <ProfileAvatar
              name={data.user.name}
              avatar={data.user.avatar}
              flair={data.user.flair}
              fx={data.user.fx}
              size="sm"
            />
          </button>
        </div>
      </header>

      <div className="track-stage-scroll">
        <div className="track-stage-inner">
          <header className="project-hero">
            <div className="project-hero-cover">
              <img src={track.artwork} alt="" />
              {track.flair ? <span className="cover-flair" data-flair={track.flair} aria-hidden="true" /> : null}
            </div>
            <div className="project-hero-copy">
              <div className="focus-tags">
                {project ? (
                  <button
                    type="button"
                    className="tag-pill tag-link"
                    onClick={() => leaveThen(() => onOpenProject(project.id))}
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
                {project && discCount > 1 ? <span className="tag-pill tag-ghost">Disc {discValue}</span> : null}
                {track.rating ? <span className="tag-pill tag-ghost">{track.rating} / 5 stars</span> : null}
              </div>
              <h1>{track.title}</h1>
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
                {rating.count > 0 ? (
                  <>
                    <i />
                    <span className="inline-icon" title="Your stars and listener stars together">
                      <Star size={13} /> {rating.avg.toFixed(1)} · {pluralize(rating.count, 'rating')}
                    </span>
                  </>
                ) : null}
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
                <span className="track-rate-control" title="Your rating. Click the same star again to clear it.">
                  <StarRating
                    value={track.rating ?? 0}
                    onChange={(next) => onSetRating(track.id, next)}
                    size={17}
                    label={`Rate ${track.title} from 1 to 5 stars`}
                  />
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-lg"
                  onClick={() => setFlairOpen(true)}
                  title="Pick a cover flair for this song"
                >
                  <Sparkles size={16} /> Flair
                </button>
                <button
                  type="button"
                  className={cn('icon-btn lg bordered', track.pinned && 'is-fav')}
                  onClick={() => onTogglePin(track.id)}
                  aria-label={track.pinned ? 'Unpin track' : 'Pin track'}
                  aria-pressed={!!track.pinned}
                  title={track.pinned ? 'Unpin track' : 'Pin to the top of your library'}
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
                This track is not in an album yet. Add more tracks to your library, or put it in an album from Track
                settings (the ••• button).
              </p>
            </section>
          )}
        </div>
      </div>

      {flairOpen ? (
        <FlairModal
          kind="track"
          name={track.title}
          current={track.flair}
          stats={libraryStats(data)}
          onClose={() => setFlairOpen(false)}
          onPick={(flair) => {
            setFlairOpen(false);
            onSetFlair('track', track.id, flair);
          }}
        />
      ) : null}
    </div>
  );
});
