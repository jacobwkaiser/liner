'use client';

import { Headphones, RotateCcw, Sparkles, Star, Unlock } from 'lucide-react';
import type { ReactNode } from 'react';
import { Modal } from './Modal';

const GOODIES: {
  mode: string;
  title: string;
  hint: string;
  icon: ReactNode;
  danger?: boolean;
}[] = [
  {
    mode: 'points',
    title: 'Add 1,000 star points',
    hint: 'Adds 5-star listener ratings to your songs, so you get 1,000 star points to spend.',
    icon: <Star size={17} />,
  },
  {
    mode: 'max',
    title: 'Max out every song',
    hint: 'Gives every song 5-star listener ratings, so they all show 5.0 and count as loved.',
    icon: <Sparkles size={17} />,
  },
  {
    mode: 'plays',
    title: 'Fill plays and listeners',
    hint: 'Adds plays and listeners to your songs so your stats look busy.',
    icon: <Headphones size={17} />,
  },
  {
    mode: 'unlock',
    title: 'Unlock every look',
    hint: 'Opens all milestones, cover flairs, profile flair and fx, and star shop looks.',
    icon: <Unlock size={17} />,
  },
  {
    mode: 'reset',
    title: 'Reset demo library',
    hint: 'Restores the original demo songs, albums, notes and share links.',
    icon: <RotateCcw size={17} />,
    danger: true,
  },
];

/** Admin menu: quick testing goodies that change the demo library. */
export function AdminPanel({
  onAction,
  onReset,
  onClose,
}: {
  onAction: (mode: string) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      eyebrow="[ admin ]"
      title="Admin goodies"
      description="Testing tools for your demo library. Each one changes your songs or unlocks. Your real data is not touched."
      onClose={onClose}
      size="md"
      footer={
        <>
          <span />
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      }
    >
      <div className="admin-goodies">
        {GOODIES.map((g) => (
          <button
            key={g.mode}
            type="button"
            className={`admin-goodie${g.danger ? ' is-danger' : ''}`}
            onClick={() => {
              if (g.mode === 'reset') onReset();
              else onAction(g.mode);
            }}
          >
            <span className="admin-goodie-icon" aria-hidden="true">
              {g.icon}
            </span>
            <span className="admin-goodie-copy">
              <strong>{g.title}</strong>
              <small>{g.hint}</small>
            </span>
          </button>
        ))}
      </div>
      <p className="admin-hint">Unlocking every look spends your star points on the star shop items. Use “Add 1,000 star points” to top up.</p>
    </Modal>
  );
}
