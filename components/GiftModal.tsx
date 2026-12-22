'use client';

import { AlertCircle, Coins, Gift } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/format';
import { PROFILE_FLAIRS, PROFILE_FX, giftCost } from '@/lib/profileFlair';
import type { LibraryStats } from '@/lib/unlocks';
import { Modal } from './Modal';
import { ProfileAvatar } from './ProfileAvatar';

type GiftModalProps = {
  friend: { id: string; name: string };
  /** Library numbers, for your star point balance. */
  stats: LibraryStats;
  /** Flair and reward you already sent to this friend, if any. */
  currentFlair?: string | null;
  currentFx?: string | null;
  onClose: () => void;
  /** Sends the gift. `flair` and `fx` are item ids, or null for none. */
  onSend: (gift: { flair?: string; fx?: string }) => void;
};

/**
 * Send a friend a flair (avatar frame) or a reward (avatar effect) using star points.
 * Star points come from the stars listeners give your songs.
 */
export function GiftModal({ friend, stats, currentFlair, currentFx, onClose, onSend }: GiftModalProps) {
  const [flair, setFlair] = useState<string>(currentFlair || 'none');
  const [fx, setFx] = useState<string>(currentFx || 'none');
  const [error, setError] = useState<string | null>(null);
  const cost = giftCost(flair === 'none' ? null : flair, fx === 'none' ? null : fx);
  const points = stats.starPoints;
  const short = cost > points;

  const send = () => {
    if (cost <= 0) {
      setError('Pick a flair or a reward to send.');
      return;
    }
    if (short) {
      setError(`You need ${cost - points} more star points.`);
      return;
    }
    onSend({
      ...(flair !== 'none' ? { flair } : {}),
      ...(fx !== 'none' ? { fx } : {}),
    });
  };

  const shownName = friend.name.split(' ')[0];

  return (
    <Modal
      eyebrow="[ gift ]"
      title={`Send a gift to ${friend.name}`}
      description="Pick a flair (frame) and/or a reward (effect) for their avatar. Paid with star points from the stars listeners give your songs."
      onClose={onClose}
      size="md"
      footer={
        <>
          <span className="gift-balance">
            <Coins size={14} /> {points.toLocaleString()} star points
          </span>
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={send} disabled={cost <= 0 || short}>
              <Gift size={16} /> Send gift{cost > 0 ? ` · ${cost} ★` : ''}
            </button>
          </div>
        </>
      }
    >
      <div className="profile-preview">
        <ProfileAvatar name={friend.name} flair={flair} fx={fx} size="lg" />
        <span className="profile-preview-copy">
          <strong>{friend.name}</strong>
          <small>
            {flair === 'none' && fx === 'none'
              ? 'Pick a flair or a reward'
              : [PROFILE_FLAIRS.find((f) => f.id === flair)?.name, PROFILE_FX.find((f) => f.id === fx)?.name]
                  .filter((n) => n && n !== 'None')
                  .join(' + ')}
          </small>
        </span>
      </div>
      {error || short ? (
        <div className="form-error" role="alert">
          <AlertCircle size={15} /> {error ?? `You need ${cost - points} more star points for this gift.`}
        </div>
      ) : null}

      <div className="field">
        <span className="field-label">Flair (avatar frame)</span>
        <div className="profile-pick-grid gift-pick-grid" role="group" aria-label="Gift flair">
          {PROFILE_FLAIRS.map((f) => {
            const c = f.id === 'none' ? 0 : f.cost;
            return (
              <button
                key={f.id}
                type="button"
                className={cn('profile-pick', flair === f.id && 'is-active')}
                onClick={() => {
                  setFlair(f.id);
                  setError(null);
                }}
                aria-pressed={flair === f.id}
                title={f.hint}
              >
                <ProfileAvatar name={friend.name} flair={f.id} size="sm" />
                <span className="profile-pick-copy">
                  <span className="profile-pick-name">{f.name}</span>
                  <small>{c === 0 ? f.hint : `+${c} ★`}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Reward (avatar effect)</span>
        <div className="profile-pick-grid gift-pick-grid" role="group" aria-label="Gift reward">
          {PROFILE_FX.map((f) => {
            const c = f.id === 'none' ? 0 : f.cost;
            return (
              <button
                key={f.id}
                type="button"
                className={cn('profile-pick', fx === f.id && 'is-active')}
                onClick={() => {
                  setFx(f.id);
                  setError(null);
                }}
                aria-pressed={fx === f.id}
                title={f.hint}
              >
                <ProfileAvatar name={friend.name} fx={f.id} size="sm" />
                <span className="profile-pick-copy">
                  <span className="profile-pick-name">{f.name}</span>
                  <small>{c === 0 ? f.hint : `+${c} ★`}</small>
                </span>
              </button>
            );
          })}
        </div>
        <span className="field-hint">
          {shownName} wears the new flair on their sun in your galaxy. Your gift stays on their profile.
        </span>
      </div>

      {cost > 0 ? (
        <div className="gift-total">
          <span>
            Gift total: <strong>{cost} ★</strong>
          </span>
          <span className={cn(short && 'is-short')}>After this gift: {Math.max(0, points - cost).toLocaleString()} star points</span>
        </div>
      ) : null}
    </Modal>
  );
}
