'use client';

import { AlertCircle, Check, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Profile } from '@/lib/profiles';
import { Modal } from '../Modal';
import { ProfileAvatar } from '../ProfileAvatar';

type ProfileValues = { name: string; handle: string; avatar?: string };

type ProfileModalProps = {
  profile: Profile;
  onClose: () => void;
  /** Starts the tutorial again. */
  onTour: () => void;
  /** Saves the profile. Returns an error message, or null when it is saved. */
  onSave: (values: ProfileValues) => Promise<string | null>;
};

const PHOTO_MAX = 192;

/** Edit your profile: photo, name and handle. */
export function ProfileModal({ profile, onClose, onTour, onSave }: ProfileModalProps) {
  const [name, setName] = useState(profile.name);
  const [handle, setHandle] = useState(profile.handle);
  const [busy, setBusy] = useState(false);
  const [avatar, setAvatar] = useState<string | undefined>(profile.avatar);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const cleanHandle = handle.trim().replace(/^@+/, '').toLowerCase();
  const shownName = name.trim() || profile.name;

  // Import a photo and shrink it to a small square-ish image, so it loads quickly.
  const onPickPhoto = (file: File | null) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file (JPG, PNG or WebP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('That photo is larger than 8 MB. Pick a smaller one.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, PHOTO_MAX / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setAvatar(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        setAvatar(canvas.toDataURL('image/png'));
      };
      img.onerror = () => setError('That photo could not be read. Try another image.');
      img.src = String(reader.result);
    };
    reader.onerror = () => setError('That photo could not be read. Try another image.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const problem = await onSave({ name, handle, avatar });
    setBusy(false);
    if (problem) {
      setError(problem);
      return;
    }
    onClose();
  };

  return (
    <Modal
      eyebrow="[ profile ]"
      title="Edit your profile"
      description="Your photo, name and handle show on links you share."
      onClose={onClose}
      size="md"
      footer={
        <>
          <button type="button" className="rt-link" onClick={onTour}>Replay the tutorial</button>
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="profile-form" className="btn btn-primary" disabled={busy}>
              <Check size={16} /> Save profile
            </button>
          </div>
        </>
      }
    >
      <form id="profile-form" onSubmit={handleSubmit} className="form-stack">
        <div className="profile-preview">
          <ProfileAvatar name={shownName} avatar={avatar} size="lg" />
          <span className="profile-preview-copy">
            <strong>{shownName}</strong>
            <small>@{cleanHandle || 'handle'}</small>
          </span>
        </div>
        {error ? (
          <div className="form-error" role="alert">
            <AlertCircle size={15} /> {error}
          </div>
        ) : null}

        <div className="field">
          <span className="field-label">Profile photo</span>
          <div className="profile-photo-row">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Import profile photo"
              onChange={(e) => {
                onPickPhoto(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <button type="button" className="btn btn-outline btn-sm" onClick={() => fileRef.current?.click()}>
              <Upload size={14} /> {avatar ? 'Change photo' : 'Import photo'}
            </button>
            {avatar ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAvatar(undefined)}>
                <Trash2 size={14} /> Remove photo
              </button>
            ) : null}
          </div>
          <span className="field-hint">Pick any image. It is made small before it is saved.</span>
        </div>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={60}
              autoFocus
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Handle</span>
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="yourhandle"
              maxLength={25}
              required
            />
          </label>
        </div>
        <label className="field">
          <span className="field-label">Email</span>
          <input
            type="email"
            value={profile.email}
            readOnly
          />
          <span className="field-hint">You log in with this email. It is never shown to other people.</span>
        </label>

      </form>
    </Modal>
  );
}
