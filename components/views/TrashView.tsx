'use client';

import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import { formatBytes, formatRelative, pluralize } from '@/lib/format';
import type { LibraryData, Track } from '@/lib/types';

type TrashViewProps = {
  data: LibraryData;
  onRestore: (trackId: string) => void;
  onPurge: (track: Track) => void;
  onGoLibrary: () => void;
};

export function TrashView({ data, onRestore, onPurge, onGoLibrary }: TrashViewProps) {
  const deleted = data.tracks
    .filter((t) => t.deletedAt)
    .sort((a, b) => new Date(b.deletedAt ?? 0).getTime() - new Date(a.deletedAt ?? 0).getTime());
  const projectsById = new Map(data.projects.map((p) => [p.id, p]));

  return (
    <div className="view trash-view">
      <div className="detail-topline">
        <button type="button" className="back-link" onClick={onGoLibrary}>
          <ArrowLeft size={16} /> Library
        </button>
      </div>
      <header className="page-head">
        <div>
          <span className="eyebrow">[ recently deleted ]</span>
          <h1>
            A little <em>undo.</em>
          </h1>
          <p className="page-lede">
            Tracks in Trash stay out of your library and share links. Restore them, or delete them for good.
          </p>
        </div>
      </header>

      {deleted.length > 0 ? (
        <div className="trash-panel">
          <div className="trash-panel-head">
            <span className="eyebrow">[ {pluralize(deleted.length, 'track')} in trash ]</span>
            <span className="muted">Deleting for good cannot be undone.</span>
          </div>
          <div className="trash-list">
            {deleted.map((track) => {
              const project = track.projectId ? projectsById.get(track.projectId) : null;
              return (
                <div className="trash-row" key={track.id}>
                  <img src={track.artwork} alt="" className="track-cover" />
                  <div className="trash-main">
                    <strong>{track.title}</strong>
                    <small>
                      {project ? project.title : 'Single'} · Deleted {formatRelative(track.deletedAt ?? '')} ·{' '}
                      {formatBytes(track.size)}
                    </small>
                  </div>
                  <div className="trash-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => onRestore(track.id)}>
                      <RotateCcw size={14} /> Restore
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => onPurge(track)}>
                      <Trash2 size={14} /> Delete forever
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="empty-panel">
          <span className="empty-icon">
            <Trash2 size={26} />
          </span>
          <h2>Trash is empty.</h2>
          <p>Nothing to undo. Everything you uploaded is right where you left it.</p>
          <button type="button" className="btn btn-primary" onClick={onGoLibrary}>
            Back to library
          </button>
        </div>
      )}
    </div>
  );
}
