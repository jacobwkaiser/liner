'use client';

import { AlertCircle, Check, Lock, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/lib/format';
import { PROFILE_FLAIRS, PROFILE_FX, type ProfileFlairId, type ProfileFxId } from '@/lib/profileFlair';
import type { Profile } from '@/lib/profiles';
import { featureLock, lockNote, type FeatureId, type LibraryStats } from '@/lib/unlocks';
import { Modal } from '../Modal';
import { ProfileAvatar } from '../ProfileAvatar';

type ProfileValues = { name: string; handle: string; email: string; avatar?: string; flair?: string; fx?: string };

type ProfileModalProps = {
  profile: Profile;
  /** Library numbers, used to decide which flair and fx are unlocked. */
  stats: LibraryStats;
  onClose: () => void;
  /** Saves the profile. Returns an error message, or null when it is saved. */
  onSave: (values: ProfileValues) => string | null;
};

const PHOTO_MAX = 192;

/** Edit your demo profile: photo, name, handle, email, avatar flair and fx. Saved in this browser. */
export function ProfileModal({ profile, stats, onClose, onSave }: ProfileModalProps) {
  const [name, setName] = useState(profile.name);
  const [handle, setHandle] = useState(profile.handle);
  const [email, setEmail] = useState(profile.email);
  const [avatar, setAvatar] = useState<string | undefined>(profile.avatar);
  const [flair, setFlair] = useState<ProfileFlairId>((profile.flair as ProfileFlairId) || 'none');
  const [fx, setFx] = useState<ProfileFxId>((profile.fx as ProfileFxId) || 'none');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const cleanHandle = handle.trim().replace(/^@+/, '').toLowerCase();
  const shownName = name.trim() || profile.name;

  const lockOf = (id: FeatureId): string => {
    const lock = featureLock(id, stats);
    return lock.locked ? lockNote(lock) : '';
  };

  // Import a photo and shrink it to a small square-ish image, so it fits in browser storage.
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = onSave({ name, handle, email, avatar, flair, fx });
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
      description="Your photo, name and handle show on your orbit and on links you share. This profile is saved in this browser."
      onClose={onClose}
      size="md"
      footer={
        <>
          <span />
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="profile-form" className="btn btn-primary">
              <Check size={16} /> Save profile
            </button>
          </div>
        </>
      }
    >
      <form id="profile-form" onSubmit={handleSubmit} className="form-stack">
        <div className="profile-preview">
          <ProfileAvatar name={shownName} avatar={avatar} flair={flair} fx={fx} size="lg" />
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
          <span className="field-hint">Pick any image. It is made small and saved in this browser.</span>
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            maxLength={120}
            required
          />
          <span className="field-hint">Letters, numbers, dots, dashes and underscores for the handle. Shown with @.</span>
        </label>

        <div className="field">
          <span className="field-label">Avatar flair</span>
          <div className="profile-pick-grid" role="group" aria-label="Avatar flair">
            {PROFILE_FLAIRS.map((f) => {
              const lock = f.id === 'none' ? '' : lockOf(`flair:${f.id}` as FeatureId);
              return (
                <button
                  key={f.id}
                  type="button"
                  className={cn('profile-pick', flair === f.id && 'is-active', lock && 'is-locked')}
                  disabled={!!lock}
                  onClick={() => setFlair(f.id)}
                  aria-pressed={flair === f.id}
                  title={lock ? `${f.name} — Locked: ${lock}` : f.hint}
                >
                  <ProfileAvatar name={shownName} avatar={avatar} flair={f.id} size="sm" />
                  <span className="profile-pick-copy">
                    <span className="profile-pick-name">{f.name}</span>
                    {lock ? (
                      <small className="profile-pick-lock">
                        <Lock size={11} /> {lock}
                      </small>
                    ) : (
                      <small>{f.hint}</small>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Avatar fx</span>
          <div className="profile-pick-grid" role="group" aria-label="Avatar fx">
            {PROFILE_FX.map((f) => {
              const lock = f.id === 'none' ? '' : lockOf(`fx:${f.id}` as FeatureId);
              return (
                <button
                  key={f.id}
                  type="button"
                  className={cn('profile-pick', fx === f.id && 'is-active', lock && 'is-locked')}
                  disabled={!!lock}
                  onClick={() => setFx(f.id)}
                  aria-pressed={fx === f.id}
                  title={lock ? `${f.name} — Locked: ${lock}` : f.hint}
                >
                  <ProfileAvatar name={shownName} avatar={avatar} fx={f.id} size="sm" />
                  <span className="profile-pick-copy">
                    <span className="profile-pick-name">{f.name}</span>
                    {lock ? (
                      <small className="profile-pick-lock">
                        <Lock size={11} /> {lock}
                      </small>
                    ) : (
                      <small>{f.hint}</small>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="field-hint">Flair and fx unlock as your library grows. They show on your avatar everywhere.</span>
        </div>
      </form>
    </Modal>
  );
}
