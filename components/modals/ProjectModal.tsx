'use client';

import { AlertCircle, Check, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { cn, COVER_OPTIONS } from '@/lib/format';
import type { LibraryData, Project } from '@/lib/types';
import { Modal } from '../Modal';

export type ProjectFormValues = {
  title: string;
  description: string;
  artwork: string;
  folderId: string | null;
  tags: string[];
  credits: string;
};

type ProjectModalProps = {
  data: LibraryData;
  project?: Project | null;
  defaultFolderId?: string | null;
  onClose: () => void;
  onSave: (values: ProjectFormValues, projectId?: string) => Promise<boolean>;
};

export function ProjectModal({ data, project, defaultFolderId, onClose, onSave }: ProjectModalProps) {
  const [title, setTitle] = useState(project?.title ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [credits, setCredits] = useState(project?.credits ?? '');
  const [tags, setTags] = useState((project?.tags ?? []).join(', '));
  const [folderId, setFolderId] = useState(project?.folderId ?? defaultFolderId ?? '');
  const [artwork, setArtwork] = useState(project?.artwork ?? COVER_OPTIONS[0].src);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Give your project a title.');
      return;
    }
    setSaving(true);
    setError(null);
    const parsedTags = tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 4);
    const ok = await onSave(
      {
        title: title.trim(),
        description: description.trim(),
        credits: credits.trim(),
        tags: parsedTags,
        folderId: folderId || null,
        artwork,
      },
      project?.id,
    );
    if (ok) {
      onClose();
    } else {
      setSaving(false);
      setError('Could not save the project. Try again.');
    }
  };

  return (
    <Modal
      eyebrow={project ? '[ edit project ]' : '[ new project ]'}
      title={project ? 'Edit project' : 'Start a new project'}
      description={
        project
          ? 'Update the details, cover, or folder for this room.'
          : 'A project is a room for songs that belong together. You can change everything later.'
      }
      onClose={onClose}
      size="lg"
      footer={
        <>
          <span className="modal-foot-note">{project ? 'Changes apply immediately' : 'You can add tracks right after'}</span>
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="project-form" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : null}
              {project ? 'Save changes' : 'Create project'}
            </button>
          </div>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit} className="form-stack">
        <label className="field">
          <span className="field-label">Project title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Late Night Tapes"
            maxLength={80}
            autoFocus
            required
          />
        </label>

        <label className="field">
          <span className="field-label">Description</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A line about the sound, the mood, or where these songs came from."
            rows={3}
            maxLength={400}
          />
        </label>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">Folder</span>
            <select value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              <option value="">No folder</option>
              {data.folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Tags</span>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Alt R&B, EP (up to 4)"
              maxLength={120}
            />
            <span className="field-hint">Separate tags with commas.</span>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Credits</span>
          <input
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            placeholder="Maya Chen · prod. Theo Park"
            maxLength={100}
          />
        </label>

        <div className="field">
          <span className="field-label">Cover art</span>
          <div className="cover-picker">
            {COVER_OPTIONS.map((cover) => {
              const selected = artwork === cover.src;
              return (
                <button
                  type="button"
                  key={cover.src}
                  className={cn('cover-choice', selected && 'is-selected')}
                  onClick={() => setArtwork(cover.src)}
                  aria-label={`Use cover ${cover.label}`}
                  aria-pressed={selected}
                >
                  <img src={cover.src} alt="" />
                  <span className="cover-choice-label">{cover.label}</span>
                  {selected && (
                    <span className="cover-choice-check">
                      <Check size={14} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {error ? (
          <div className="form-error" role="alert">
            <AlertCircle size={15} /> {error}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
