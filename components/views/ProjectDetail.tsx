'use client';

import {
  ArrowLeft,
  Clock,
  Disc,
  Headphones,
  Link2,
  Loader2,
  Pencil,
  Pin,
  Play,
  Plus,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { memo, useState } from 'react';
import {
  cn,
  combinedRatingOf,
  formatLongDuration,
  formatNumber,
  formatRelative,
  pluralize,
  projectDiscCount,
  sumDuration,
  trackDisc,
  tracksForProject,
} from '@/lib/format';
import type { Folder, LibraryData, Project, Track } from '@/lib/types';
import { libraryStats } from '@/lib/unlocks';
import { FlairModal } from '../FlairModal';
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
  onUpload: (discNumber?: number) => void;
  onEditProject: () => void;
  onAddDisc: () => Promise<unknown>;
  onDeleteProject: () => void;
  onOpenShareLinks: () => void;
  /** Saves a cover flair for a song or an album ('none' removes it). */
  onSetFlair: (targetType: 'track' | 'project', id: string, flair: string) => void;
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
  onAddDisc,
  onDeleteProject,
  onOpenShareLinks,
  onSetFlair,
}: ProjectDetailProps) {
  const [addingDisc, setAddingDisc] = useState(false);
  // True while the cover flair picker is open.
  const [flairOpen, setFlairOpen] = useState(false);
  const tracks = tracksForProject(data.tracks, project.id);
  const discCount = projectDiscCount(project, tracks);
  const discs = Array.from({ length: discCount }, (_, i) => {
    const disc = i + 1;
    return { disc, list: tracks.filter((t) => trackDisc(t) === disc) };
  });
  const queueIds = tracks.map((t) => t.id);
  const share = data.shares.find((s) => s.targetType === 'project' && s.targetId === project.id && s.active);
  const totalDuration = sumDuration(tracks);
  const plays = tracks.reduce((sum, t) => sum + t.plays, 0);
  const listeners = tracks.reduce((sum, t) => sum + t.listeners, 0);
  const rating = combinedRatingOf(tracks);
  const multiDisc = discCount > 1;
  const canAddDisc = discCount < 12 && !addingDisc;

  // Play from any disc puts the whole album in the queue in disc order.
  const playAlbumTrack = (trackId: string, _queueIds: string[]) => onPlayTrack(trackId, queueIds);

  const addDisc = async () => {
    if (!canAddDisc) return;
    setAddingDisc(true);
    try {
      await onAddDisc();
    } finally {
      setAddingDisc(false);
    }
  };

  const tableProps = {
    projects: data.projects,
    shares: data.shares,
    currentId,
    isPlaying,
    onPlayTrack: playAlbumTrack,
    onTogglePinTrack,
    onOpenTrack,
    onOpenSettings,
    onShareTrack,
    showProject: false,
    showHeader: true,
    className: 'card-table',
  };

  const renderDisc = (disc: number, list: Track[]) => (
    <section key={disc} className={cn('disc-section', list.length === 0 && 'is-empty')}>
      <div className="disc-head">
        <div className="disc-head-copy">
          <h3>Disc {disc}</h3>
          <span className="disc-meta">
            {list.length
              ? `${pluralize(list.length, 'track')} · ${formatLongDuration(sumDuration(list))}`
              : 'Empty disc'}
          </span>
        </div>
        {list.length > 0 ? (
          <div className="disc-head-actions">
            <button
              type="button"
              className="text-link sm"
              onClick={() => list[0] && onPlayTrack(list[0].id, queueIds)}
            >
              <Play size={12} fill="currentColor" /> Play disc
            </button>
            <button type="button" className="text-link sm" onClick={() => onUpload(disc)}>
              <Plus size={13} /> Add tracks
            </button>
          </div>
        ) : null}
      </div>
      {list.length > 0 ? (
        <TrackTable tracks={list} {...tableProps} className="disc-track-table" />
      ) : (
        <div className="disc-empty">
          <p>
            No tracks on Disc {disc} yet. Upload new tracks to this disc, or change a track&apos;s Disc in
            Track settings (the ••• button on the track).
          </p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onUpload(disc)}>
            <Upload size={14} /> Add tracks to Disc {disc}
          </button>
        </div>
      )}
    </section>
  );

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
          {project.flair ? <span className="cover-flair" data-flair={project.flair} aria-hidden="true" /> : null}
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
            {multiDisc ? (
              <>
                <span>{pluralize(discCount, 'disc')}</span>
                <i />
              </>
            ) : null}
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
              className="btn btn-outline btn-lg"
              onClick={() => setFlairOpen(true)}
              title="Pick a cover flair for this album"
            >
              <Sparkles size={16} /> Flair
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
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void addDisc()}
              disabled={!canAddDisc}
              title={discCount >= 12 ? 'A project can have up to 12 discs' : 'Add another disc to this project'}
            >
              {addingDisc ? <Loader2 size={15} className="spin" /> : <Disc size={15} />}
              Add another disc
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onUpload()}>
              <Plus size={15} /> Add tracks
            </button>
          </div>
        </div>

        {multiDisc ? (
          <div className="disc-stack card-table">{discs.map(({ disc, list }) => renderDisc(disc, list))}</div>
        ) : (
          <TrackTable
            tracks={tracks}
            {...tableProps}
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
        )}
      </section>

      {flairOpen ? (
        <FlairModal
          kind="album"
          name={project.title}
          current={project.flair}
          stats={libraryStats(data)}
          onClose={() => setFlairOpen(false)}
          onPick={(flair) => {
            setFlairOpen(false);
            onSetFlair('project', project.id, flair);
          }}
        />
      ) : null}
    </div>
  );
});
