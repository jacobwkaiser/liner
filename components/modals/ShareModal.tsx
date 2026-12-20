'use client';

import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Headphones,
  Link2,
  Loader2,
  Lock,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import { apiAction, errorMessage } from '@/lib/client';
import { cn, formatDate, formatDuration, formatLongDuration, pluralize, projectTracks, sumDuration } from '@/lib/format';
import type { LibraryData, SharePublic } from '@/lib/types';
import type { ToastTone } from '@/lib/views';
import { Modal } from '../Modal';

type ShareModalProps = {
  data: LibraryData;
  targetType: 'project' | 'track';
  targetId: string;
  onClose: () => void;
  onDataChange: (next: LibraryData) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
  onDeleteRequest: (share: SharePublic) => void;
};

function Switch({
  checked,
  onToggle,
  disabled,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cn('switch', checked && 'is-on')}
      onClick={onToggle}
      disabled={disabled}
    >
      <span />
    </button>
  );
}

export function ShareModal({
  data,
  targetType,
  targetId,
  onClose,
  onDataChange,
  onNotify,
  onDeleteRequest,
}: ShareModalProps) {
  const project = targetType === 'project' ? data.projects.find((p) => p.id === targetId && !p.deletedAt) ?? null : null;
  const track = targetType === 'track' ? data.tracks.find((t) => t.id === targetId && !t.deletedAt) ?? null : null;
  const parentProject = track?.projectId ? data.projects.find((p) => p.id === track.projectId) ?? null : null;
  const title = project?.title ?? track?.title ?? 'This item';
  const artwork = project?.artwork ?? track?.artwork ?? '/covers/loose.jpg';
  let subtitle = '';
  if (project) {
    const list = projectTracks(data.tracks, project);
    subtitle = `${pluralize(list.length, 'track')} · ${formatLongDuration(sumDuration(list))}`;
  } else if (track) {
    subtitle = `${parentProject ? `From ${parentProject.title}` : 'Single track'} · ${formatDuration(track.duration)}`;
  }

  const share = data.shares.find((s) => s.targetType === targetType && s.targetId === targetId) ?? null;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = share ? `${origin}/s/${share.token}` : '';

  // Creation options
  const [setupPasswordOn, setSetupPasswordOn] = useState(false);
  const [setupPassword, setSetupPassword] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [listed, setListed] = useState(false);
  // Existing-link options
  const [pwMode, setPwMode] = useState<'idle' | 'add' | 'change'>('idle');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const createShare = async () => {
    if (setupPasswordOn && setupPassword.trim().length < 3) {
      setError('Use at least 3 characters for the password.');
      return;
    }
    setBusyKey('create');
    setError(null);
    try {
      const next = await apiAction('createShare', {
        targetType,
        targetId,
        options: {
          password: setupPasswordOn ? setupPassword.trim() : '',
          allowDownload,
          listed: setupPasswordOn ? false : listed,
        },
      });
      onDataChange(next);
      onNotify('Share link created', 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      onNotify(message, 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const patchShare = async (patch: Record<string, unknown>, message?: string, key = 'patch') => {
    if (!share) return false;
    setBusyKey(key);
    setError(null);
    try {
      const next = await apiAction('updateShare', { shareId: share.id, patch });
      onDataChange(next);
      if (message) onNotify(message, 'success');
      return true;
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      onNotify(msg, 'error');
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      onNotify('Share link copied to clipboard', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onNotify('Could not copy automatically. Select and copy the link.', 'error');
    }
  };

  const savePassword = async () => {
    const value = passwordDraft.trim();
    if (value.length < 3) {
      setError('Use at least 3 characters for the password.');
      return;
    }
    const ok = await patchShare(
      { password: value, listed: false },
      pwMode === 'change' ? 'Password updated' : 'Password protection is on',
      'password',
    );
    if (ok) {
      setPwMode('idle');
      setPasswordDraft('');
    }
  };

  const handlePasswordToggle = async () => {
    if (!share) return;
    setError(null);
    if (pwMode !== 'idle') {
      setPwMode('idle');
      setPasswordDraft('');
      return;
    }
    if (share.hasPassword) {
      const ok = await patchShare({ password: '' }, 'Password removed', 'password');
      if (ok) setPwMode('idle');
    } else {
      setPasswordDraft('');
      setPwMode('add');
    }
  };

  const passwordChecked = share ? share.hasPassword || pwMode !== 'idle' : setupPasswordOn;
  const passwordOpen = share ? pwMode !== 'idle' : setupPasswordOn;
  const passwordBusy = busyKey === 'password';
  const showConfiguredPassword = Boolean(share?.hasPassword && pwMode === 'idle');

  return (
    <Modal
      eyebrow="[ share ]"
      title={targetType === 'project' ? 'Share this project' : 'Share this track'}
      description="Send a private listening link. You choose who gets in, and you see every play."
      onClose={onClose}
      size="lg"
      footer={
        share ? (
          <>
            <button
              type="button"
              className="btn btn-ghost btn-danger modal-delete-link"
              onClick={() => onDeleteRequest(share)}
              disabled={busyKey !== null}
            >
              <Trash2 size={15} /> Delete link
            </button>
            <div className="modal-foot-actions">
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="modal-foot-note">You can change these settings anytime</span>
            <div className="modal-foot-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busyKey === 'create'}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={createShare} disabled={busyKey === 'create'}>
                {busyKey === 'create' ? <Loader2 size={16} className="spin" /> : <Link2 size={16} />}
                {busyKey === 'create' ? 'Creating link…' : 'Create share link'}
              </button>
            </div>
          </>
        )
      }
    >
      <div className="share-preview">
        <img src={artwork} alt="" className="share-preview-art" />
        <div className="share-preview-copy">
          <span className="eyebrow">[ {targetType === 'project' ? 'project link' : 'track link'} ]</span>
          <strong>{title}</strong>
          <small>{subtitle}</small>
          <span className="share-byline">
            Shared by {data.user.name} · @{data.user.handle}
          </span>
        </div>
        {share ? (
          <span className={`status-pill ${share.active ? 'is-live' : 'is-off'}`}>
            <i /> {share.active ? 'Live' : 'Paused'}
          </span>
        ) : (
          <span className="status-pill is-draft">
            <i /> Not shared yet
          </span>
        )}
      </div>

      {share ? (
        <>
          <div className={cn('share-link-box', !share.active && 'is-paused')}>
            <span className="share-link-icon">
              <Link2 size={16} />
            </span>
            <span className="share-link-url">{shareUrl}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={copyLink} disabled={!share.active}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          {!share.active && (
            <p className="share-paused-note">
              This link is paused. Nobody can listen until you turn it back on below.
            </p>
          )}

          <div className="share-stat-grid">
            <div>
              <Headphones size={15} />
              <strong>{share.plays.toLocaleString()}</strong>
              <span>Plays</span>
            </div>
            <div>
              <Users size={15} />
              <strong>{share.listeners.toLocaleString()}</strong>
              <span>Listeners</span>
            </div>
            <div>
              <Link2 size={15} />
              <strong>{formatDate(share.createdAt)}</strong>
              <span>Link created</span>
            </div>
          </div>

          <div className="share-settings">
            <div className="share-settings-head">
              <span className="eyebrow">[ link settings ]</span>
              <a href={`/s/${share.token}`} target="_blank" rel="noreferrer" className="text-link sm">
                Open link <ExternalLink size={13} />
              </a>
            </div>

            <div className="share-setting-row">
              <span className="setting-icon">
                <Globe size={16} />
              </span>
              <div className="setting-copy">
                <strong>Link is live</strong>
                <small>Turn off to pause the link. It stays here, ready to resume.</small>
              </div>
              <Switch
                checked={share.active}
                onToggle={() => void patchShare({ active: !share.active }, share.active ? 'Share link paused' : 'Share link is live again', 'active')}
                disabled={busyKey !== null}
                label="Link is live"
              />
            </div>
            <div className="share-setting-row">
              <span className="setting-icon">
                <Download size={16} />
              </span>
              <div className="setting-copy">
                <strong>Allow downloads</strong>
                <small>Let listeners save the audio file to their device.</small>
              </div>
              <Switch
                checked={share.allowDownload}
                onToggle={() => void patchShare({ allowDownload: !share.allowDownload }, share.allowDownload ? 'Downloads turned off' : 'Downloads allowed', 'download')}
                disabled={busyKey !== null}
                label="Allow downloads"
              />
            </div>
            <div className="share-setting-row">
              <span className="setting-icon">
                <Lock size={16} />
              </span>
              <div className="setting-copy">
                <strong>Password protection</strong>
                <small>
                  {showConfiguredPassword
                    ? 'This link asks for a password before anyone can listen.'
                    : 'Require a password before anyone can open this link.'}
                </small>
              </div>
              <div className="setting-side">
                {showConfiguredPassword && (
                  <button
                    type="button"
                    className="text-link sm"
                    onClick={() => {
                      setPwMode('change');
                      setPasswordDraft('');
                      setError(null);
                    }}
                    disabled={busyKey !== null}
                  >
                    Change
                  </button>
                )}
                <Switch
                  checked={passwordChecked}
                  onToggle={() => void handlePasswordToggle()}
                  disabled={busyKey !== null}
                  label="Password protection"
                />
              </div>
            </div>
            {passwordOpen && (
              <div className="share-password-form">
                <label className="field">
                  <span className="field-label">
                    {share.hasPassword ? 'New password' : 'Password'} <em>· at least 3 characters</em>
                  </span>
                  <div className="password-row">
                    <input
                      type="text"
                      value={passwordDraft}
                      onChange={(e) => setPasswordDraft(e.target.value)}
                      placeholder={pwMode === 'change' ? 'Type a new password' : 'e.g. velvet'}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void savePassword();
                        }
                      }}
                      disabled={passwordBusy}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void savePassword()}
                      disabled={passwordBusy}
                    >
                      {passwordBusy ? <Loader2 size={14} className="spin" /> : null}
                      {pwMode === 'change' ? 'Update' : 'Set password'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setPwMode('idle');
                        setPasswordDraft('');
                        setError(null);
                      }}
                      disabled={passwordBusy}
                    >
                      Cancel
                    </button>
                  </div>
                </label>
                <p className="field-hint">Share the password with your listener somewhere private.</p>
              </div>
            )}
            <div className="share-setting-row">
              <span className="setting-icon">
                <Globe size={16} />
              </span>
              <div className="setting-copy">
                <strong>Show on Discover</strong>
                <small>
                  {share.hasPassword || pwMode !== 'idle'
                    ? 'Remove password protection to list this link on Discover.'
                    : 'Let anyone browse this on the public Discover page.'}
                </small>
              </div>
              <Switch
                checked={share.listed && !share.hasPassword && pwMode === 'idle'}
                onToggle={() => void patchShare({ listed: !share.listed }, share.listed ? 'Removed from Discover' : 'Added to Discover', 'listed')}
                disabled={busyKey !== null || share.hasPassword || pwMode !== 'idle' || !share.active}
                label="Show on Discover"
              />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="share-setup-card">
            <div className="share-setting-row">
              <span className="setting-icon">
                <Lock size={16} />
              </span>
              <div className="setting-copy">
                <strong>Password protection</strong>
                <small>Require a password before anyone can listen.</small>
              </div>
              <Switch
                checked={setupPasswordOn}
                onToggle={() => {
                  setSetupPasswordOn((v) => !v);
                  setError(null);
                }}
                label="Password protection"
              />
            </div>
            {setupPasswordOn && (
              <div className="share-password-form">
                <label className="field">
                  <span className="field-label">
                    Password <em>· at least 3 characters</em>
                  </span>
                  <input
                    type="text"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="e.g. velvet"
                    autoFocus
                  />
                </label>
                <p className="field-hint">Your listener will need this password to open the link.</p>
              </div>
            )}
            <div className="share-setting-row">
              <span className="setting-icon">
                <Download size={16} />
              </span>
              <div className="setting-copy">
                <strong>Allow downloads</strong>
                <small>Let listeners save the audio file to their device.</small>
              </div>
              <Switch checked={allowDownload} onToggle={() => setAllowDownload((v) => !v)} label="Allow downloads" />
            </div>
            <div className="share-setting-row">
              <span className="setting-icon">
                <Globe size={16} />
              </span>
              <div className="setting-copy">
                <strong>Show on Discover</strong>
                <small>
                  {setupPasswordOn
                    ? 'Remove password protection to list this link on Discover.'
                    : 'Let anyone browse this on the public Discover page.'}
                </small>
              </div>
              <Switch
                checked={listed && !setupPasswordOn}
                onToggle={() => setListed((v) => !v)}
                disabled={setupPasswordOn}
                label="Show on Discover"
              />
            </div>
          </div>
          <p className="share-setup-note">
            <Lock size={13} /> New links are unlisted by default. Only people with the link can open it.
          </p>
        </>
      )}

      {error && !passwordOpen ? (
        <div className="form-error" role="alert">
          <AlertCircle size={15} /> {error}
        </div>
      ) : null}
      {error && passwordOpen ? (
        <div className="form-error" role="alert">
          <AlertCircle size={15} /> {error}
        </div>
      ) : null}
    </Modal>
  );
}
