'use client';

import { Check, Lock, Sparkles } from 'lucide-react';
import { cn } from '@/lib/format';
import { flairDef, flairFeature, flairsFor, type FlairKind } from '@/lib/flair';
import { featureLock, lockNote, type LibraryStats } from '@/lib/unlocks';
import { Modal } from './Modal';

type FlairModalProps = {
  kind: FlairKind;
  /** Name of the song or album the flair is for. */
  name: string;
  /** Flair id on the item now, or missing for none. */
  current?: string;
  /** Library numbers, so each flair shows whether it is unlocked. */
  stats: LibraryStats;
  onClose: () => void;
  /** Saves a flair id, or 'none' to remove it. */
  onPick: (flair: string) => void;
};

/**
 * Pick a cover flair for one song or one album.
 * Flairs unlock when listeners rate your songs, give 5 stars and open share links.
 */
export function FlairModal({ kind, name, current, stats, onClose, onPick }: FlairModalProps) {
  const options = flairsFor(kind);
  const currentDef = current ? flairDef(kind, current) : undefined;
  const noun = kind === 'track' ? 'song' : 'album';

  return (
    <Modal
      eyebrow="[ flair ]"
      title={`Pick a flair for “${name}”`}
      description={
        kind === 'track'
          ? 'Song flairs decorate this song’s cover in your lists, on its page and in your galaxy. They unlock when listeners rate and share your music.'
          : 'Album flairs decorate this album’s cover in your library, on its page and in your galaxy. They unlock when listeners rate and share your music.'
      }
      onClose={onClose}
      size="md"
      footer={
        <>
          <span className="gift-balance">
            <Sparkles size={14} /> {currentDef ? `Now wearing: ${currentDef.name}` : 'No flair yet'}
          </span>
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      }
    >
      <div className="flair-pick-grid" role="group" aria-label={`${noun} flairs`}>
        <button
          type="button"
          className={cn('flair-option', !current && 'is-current')}
          onClick={() => onPick('none')}
          aria-pressed={!current}
        >
          <span className="flair-preview is-plain" aria-hidden="true">
            {!current ? <Check size={16} /> : null}
          </span>
          <span className="flair-pick-copy">
            <span className="flair-pick-name">No flair</span>
            <small>Keep the cover plain</small>
          </span>
        </button>
        {options.map((f) => {
          const lock = featureLock(flairFeature(kind, f.id), stats);
          const active = current === f.id;
          return (
            <button
              key={f.id}
              type="button"
              className={cn('flair-option', active && 'is-current', lock.locked && 'is-locked')}
              onClick={() => onPick(f.id)}
              disabled={lock.locked}
              aria-pressed={active}
              title={lock.locked ? `Locked. ${lockNote(lock)}` : f.hint}
            >
              <span className="flair-preview" aria-hidden="true">
                <span className="cover-flair" data-flair={f.id} />
                {active ? (
                  <span className="flair-check">
                    <Check size={11} />
                  </span>
                ) : null}
                {lock.locked ? (
                  <span className="flair-lock">
                    <Lock size={13} />
                  </span>
                ) : null}
              </span>
              <span className="flair-pick-copy">
                <span className="flair-pick-name">{f.name}</span>
                <small>{lock.locked ? lockNote(lock) : f.hint}</small>
              </span>
            </button>
          );
        })}
      </div>
      <p className="flair-note">
        New flairs unlock from your milestone list as listeners interact with your songs and albums. You can also unlock
        them early with star points.
      </p>
    </Modal>
  );
}
