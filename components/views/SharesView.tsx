'use client';

import {
  Copy,
  Check,
  ExternalLink,
  Link2,
  Lock,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { formatRelative, pluralize } from '@/lib/format';
import type { LibraryData, SharePublic } from '@/lib/types';

type SharesViewProps = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onToggleFavorite: (trackId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onCopy: (text: string, message?: string) => void;
  onOpenSettings: (targetType: 'project' | 'track', targetId: string) => void;
  onUpdateShare: (share: SharePublic, patch: Record<string, unknown>, message?: string) => void;
  onDeleteShare: (share: SharePublic) => void;
  onGoProjects: () => void;
};

export function SharesView({
  data,
  currentId,
  isPlaying,
  onPlayTrack,
  onToggleFavorite,
  onOpenTrack,
  onCopy,
  onOpenSettings,
  onUpdateShare,
  onDeleteShare,
  onGoProjects,
}: SharesViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const projectsById = new Map(data.projects.map((p) => [p.id, p]));
  const tracksById = new Map(data.tracks.map((t) => [t.id, t]));

  const copy = (share: SharePublic, url: string) => {
    onCopy(url, 'Share link copied to clipboard');
    setCopiedId(share.id);
    window.setTimeout(() => setCopiedId((id) => (id === share.id ? null : id)), 1800);
  };

  const activeShares = data.shares.filter((s) => s.active);
  const totalPlays = data.shares.reduce((sum, s) => sum + s.plays, 0);
  const totalListeners = data.shares.reduce((sum, s) => sum + s.listeners, 0);

  return (
    <div className="view shares-view">
      <header className="page-head">
        <div>
          <span className="eyebrow">[ share links ]</span>
          <h1>
            Your music, <em>on your terms.</em>
          </h1>
          <p className="page-lede">
            Send a private link to a friend or collaborator. Add a password, see who listens, and pause a link whenever you
            want.
          </p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-primary" onClick={onGoProjects}>
            <Link2 size={16} /> Share a project
          </button>
        </div>
      </header>

      <div className="share-summary-strip">
        <div>
          <strong>{activeShares.length}</strong>
          <span>Live links</span>
        </div>
        <i />
        <div>
          <strong>{totalPlays.toLocaleString()}</strong>
          <span>Total plays</span>
        </div>
        <i />
        <div>
          <strong>{totalListeners.toLocaleString()}</strong>
          <span>Total listeners</span>
        </div>
        <p>
          <Lock size={13} /> Links are unlisted by default. Turn on Discover in a link&apos;s settings to feature it publicly.
        </p>
      </div>

      {data.shares.length > 0 ? (
        <div className="share-grid">
          {data.shares.map((share) => {
            const url = `${origin}/s/${share.token}`;
            let title = 'Untitled';
            let subtitle = '';
            let artwork = '/covers/aurora.jpg';
            let kindLabel = 'Project link';
            let exists = true;

            if (share.targetType === 'project') {
              const project = projectsById.get(share.targetId);
              exists = Boolean(project && !project.deletedAt);
              if (project) {
                title = project.title;
                artwork = project.artwork;
                const count = project.trackIds.filter((id) => {
                  const t = tracksById.get(id);
                  return t && !t.deletedAt;
                }).length;
                subtitle = `${pluralize(count, 'track')} · Created ${formatRelative(share.createdAt)}`;
              }
            } else {
              const track = tracksById.get(share.targetId);
              exists = Boolean(track && !track.deletedAt);
              if (track) {
                title = track.title;
                artwork = track.artwork;
                const project = track.projectId ? projectsById.get(track.projectId) : null;
                subtitle = `${project ? `From ${project.title}` : 'Single track'} · Created ${formatRelative(share.createdAt)}`;
                kindLabel = 'Track link';
              }
            }

            return (
              <article className={`share-card ${!share.active ? 'is-paused' : ''}`} key={share.id}>
                <div className="share-card-top">
                  <img src={artwork} alt="" className="share-thumb" />
                  <div className="share-title-wrap">
                    <span className="eyebrow">[ {kindLabel.toLowerCase()} ]</span>
                    <h3>{title}</h3>
                    <small>{exists ? subtitle : 'The shared item was removed from your library'}</small>
                  </div>
                  <span className={`status-pill ${share.active ? 'is-live' : 'is-off'}`}>
                    <i /> {share.active ? 'Live' : 'Paused'}
                  </span>
                </div>

                <div className="share-url-box">
                  <Link2 size={14} />
                  <span className="share-url-text">{url}</span>
                  <button type="button" onClick={() => copy(share, url)} aria-label="Copy share link">
                    {copiedId === share.id ? <Check size={14} /> : <Copy size={14} />}
                    {copiedId === share.id ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className="share-stats">
                  <div>
                    <strong>{share.plays.toLocaleString()}</strong>
                    <span>Plays</span>
                  </div>
                  <div>
                    <strong>{share.listeners.toLocaleString()}</strong>
                    <span>Listeners</span>
                  </div>
                  <div>
                    <strong>{share.hasPassword ? 'On' : 'Off'}</strong>
                    <span>Password</span>
                  </div>
                  <div>
                    <strong>{share.listed ? 'Listed' : 'Unlisted'}</strong>
                    <span>Discover</span>
                  </div>
                </div>

                <div className="share-card-actions">
                  <a className="btn btn-outline btn-sm" href={`/s/${share.token}`} target="_blank" rel="noreferrer">
                    <ExternalLink size={14} /> Open link
                  </a>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => onOpenSettings(share.targetType, share.targetId)}
                  >
                    <SlidersHorizontal size={14} /> Settings
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      onUpdateShare(
                        share,
                        { active: !share.active },
                        share.active ? 'Share link paused' : 'Share link is live again',
                      )
                    }
                  >
                    {share.active ? <Pause size={14} /> : <Play size={14} />}
                    {share.active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn sm danger-hover share-delete"
                    onClick={() => onDeleteShare(share)}
                    aria-label={`Delete share link for ${title}`}
                    title="Delete link"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-panel">
          <span className="empty-icon">
            <Link2 size={26} />
          </span>
          <h2>No share links yet.</h2>
          <p>Open a project or track and press Share. You can protect it with a password before sending it out.</p>
          <button type="button" className="btn btn-primary" onClick={onGoProjects}>
            Go to projects
          </button>
        </div>
      )}
    </div>
  );
}
