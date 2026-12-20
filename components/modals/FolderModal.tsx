'use client';

import { AlertCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import type { Folder } from '@/lib/types';
import { Modal } from '../Modal';

type FolderModalProps = {
  folder?: Folder | null;
  onClose: () => void;
  onSave: (name: string, folderId?: string) => Promise<boolean>;
};

export function FolderModal({ folder, onClose, onSave }: FolderModalProps) {
  const [name, setName] = useState(folder?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Give your folder a name.');
      return;
    }
    setSaving(true);
    setError(null);
    const ok = await onSave(name.trim(), folder?.id);
    if (ok) onClose();
    else {
      setSaving(false);
      setError('Could not save that folder. Try another name.');
    }
  };

  return (
    <Modal
      eyebrow={folder ? '[ rename folder ]' : '[ new folder ]'}
      title={folder ? 'Rename folder' : 'Make a folder'}
      description="Folders keep projects tidy. Tracks stay inside their projects."
      onClose={onClose}
      size="sm"
      footer={
        <>
          <span className="modal-foot-note">Up to 40 characters</span>
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="folder-form" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : null}
              {folder ? 'Save name' : 'Create folder'}
            </button>
          </div>
        </>
      }
    >
      <form id="folder-form" onSubmit={handleSubmit} className="form-stack">
        <label className="field">
          <span className="field-label">Folder name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. In progress"
            maxLength={40}
            autoFocus
            required
          />
        </label>
        {error ? (
          <div className="form-error" role="alert">
            <AlertCircle size={15} /> {error}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
