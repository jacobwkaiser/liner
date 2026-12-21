'use client';

import { Gift } from 'lucide-react';
import { formatNumber } from '@/lib/format';
import type { Track } from '@/lib/types';
import { Modal } from './Modal';
import { ProfileAvatar } from './ProfileAvatar';

/**
 * A friend's profile card, opened by clicking the avatar or name under their star.
 * Shows who they are and what their orbit is doing, with a shortcut to send a gift.
 */
export function FriendProfileModal({
  name,
  handle,
  flair,
  fx,
  tracks,
  onClose,
  onGift,
}: {
  name: string;
  handle: string;
  flair?: string | null;
  fx?: string | null;
  tracks: Track[];
  onClose: () => void;
  onGift?: () => void;
}) {
  const live = tracks.filter((t) => !t.deletedAt);
  const plays = live.reduce((s, t) => s + t.plays, 0);
  const listeners = live.reduce((s, t) => s + t.listeners, 0);
  const ratingsCount = live.reduce((s, t) => s + (t.ratingsCount ?? 0), 0);
  const ratingsSum = live.reduce((s, t) => s + (t.ratingsSum ?? 0), 0);
  const avg = ratingsCount ? ratingsSum / ratingsCount : 0;
  const top = [...live].sort((a, b) => b.plays - a.plays).slice(0, 3);

  return (
    <Modal
      eyebrow="[ friend ]"
      title={`${name}’s profile`}
      description={`What ${name} is sharing in their orbit.`}
      onClose={onClose}
      size="md"
      footer={
        <>
          <span />
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
            {onGift ? (
              <button type="button" className="btn btn-primary" onClick={onGift}>
                <Gift size={16} /> Send gift
              </button>
            ) : null}
          </div>
        </>
      }
    >
      <div className="friend-profile">
        <div className="profile-preview">
          <ProfileAvatar name={name} flair={flair} fx={fx} size="lg" />
          <span className="profile-preview-copy">
            <strong>{name}</strong>
            <small>@{handle}</small>
          </span>
        </div>

        <div className="friend-profile-stats">
          <div className="friend-profile-stat">
            <strong>{formatNumber(live.length)}</strong>
            <span>tracks</span>
          </div>
          <div className="friend-profile-stat">
            <strong>{formatNumber(plays)}</strong>
            <span>plays</span>
          </div>
          <div className="friend-profile-stat">
            <strong>{formatNumber(listeners)}</strong>
            <span>listeners</span>
          </div>
          <div className="friend-profile-stat">
            <strong>{ratingsCount ? avg.toFixed(1) : '—'}</strong>
            <span>avg rating{ratingsCount ? ` · ${formatNumber(ratingsCount)} ratings` : ''}</span>
          </div>
        </div>

        {top.length ? (
          <div className="friend-profile-top">
            <span className="field-label">Most played</span>
            <ul>
              {top.map((t) => (
                <li key={t.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.artwork} alt="" />
                  <span>
                    <strong>{t.title}</strong>
                    <small>{formatNumber(t.plays)} plays</small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
