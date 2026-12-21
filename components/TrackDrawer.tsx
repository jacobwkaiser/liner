'use client';

import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  FileAudio,
  Link2,
  Loader2,
  Pause,
  Pin,
  Play,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { analyzeAudio } from '@/lib/audio';
import { apiUploadVersion, errorMessage } from '@/lib/client';
import { copyToClipboard } from '@/lib/clipboard';
import {
  ACCEPTED_AUDIO,
  MAX_UPLOAD_BYTES,
  cn,
  formatBytes,
  formatDate,
  formatDuration,
  formatRelative,
  isAudioFile,
  originalFileName,
  projectDiscCount,
  trackDisc,
  tracksForProject,
} from '@/lib/format';
import type { LibraryData, Track, TrackVersion } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import type { ToastTone } from '@/lib/views';
import { StarRating } from './StarRating';
import { StemStudio } from './StemStudio';
import { VarispeedStudio } from './VarispeedStudio';
import { Waveform } from './Waveform';

type TrackDrawerProps = {
  data: LibraryData;
  track: Track;
  player: PlayerController;
  onClose: () => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onShare: (trackId: string) => void;
  onDelete: (trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  runAction: (action: string, payload?: Record<string, unknown>, successMessage?: string) => Promise<LibraryData | null>;
  onDataChange: (next: LibraryData) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
};

export function TrackDrawer({
  data,
  track,
  player,
  onClose,
  onPlayTrack,
  onShare,
  onDelete,
  onOpenProject,
  runAction,
  onDataChange,
  onNotify,
}: TrackDrawerProps) {
  const project = track.projectId ? data.projects.find((p) => p.id === track.projectId && !p.deletedAt) ?? null : null;
  const discCount = project ? projectDiscCount(project, data.tracks) : 1;
  const discValue = Math.min(trackDisc(track), discCount);
  const activeShare = data.shares.find((s) => s.targetType === 'track' && s.targetId === track.id && s.active);

  const [titleDraft, setTitleDraft] = useState(track.title);
  const [bpmDraft, setBpmDraft] = useState(track.bpm ? String(track.bpm) : '');
  const [keyDraft, setKeyDraft] = useState(track.musicalKey);
  const [notesDraft, setNotesDraft] = useState(track.notes);
  const [savingNotes, setSavingNotes] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionNote, setVersionNote] = useState('');
  const [versionBusy, setVersionBusy] = useState(false);
  const [versionPct, setVersionPct] = useState(0);
  const [versionError, setVersionError] = useState<string | null>(null);
  const versionInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleDraft(track.title);
    setBpmDraft(track.bpm ? String(track.bpm) : '');
    setKeyDraft(track.musicalKey);
    setNotesDraft(track.notes);
    setVersionFile(null);
    setVersionNote('');
    setVersionError(null);
    setVersionBusy(false);
    setVersionPct(0);
    // Reset drafts only when a different track is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // A modal opened from the drawer (share, etc.) closes first.
      if (document.querySelector('.modal-overlay, .palette-overlay')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const isCurrent = player.currentId === track.id;
  const isPlayingThis = isCurrent && player.isPlaying;
  const importedFile = originalFileName(track);
  const copyFileName = async () => {
    const ok = await copyToClipboard(importedFile);
    onNotify(ok ? 'Original file name copied' : 'Could not copy. Select the name and copy it.', ok ? 'success' : 'error');
  };
  const notesDirty = notesDraft !== track.notes;
  const nextVersionNumber = Math.max(0, ...track.versions.map((v) => v.number)) + 1;
  const sortedVersions = [...track.versions].sort((a, b) => b.number - a.number);

  const handlePlay = () => {
    let queue: string[];
    if (track.projectId) {
      queue = tracksForProject(data.tracks, track.projectId).map((t) => t.id);
    } else {
      queue = [track.id];
    }
    if (!queue.includes(track.id)) queue = [track.id, ...queue];
    onPlayTrack(track.id, queue);
  };

  const commitTitle = async () => {
    const value = titleDraft.trim();
    if (!value) {
      setTitleDraft(track.title);
      return;
    }
    if (value === track.title) return;
    const next = await runAction('updateTrack', { trackId: track.id, patch: { title: value } });
    if (!next) setTitleDraft(track.title);
  };

  const commitBpm = async () => {
    const raw = bpmDraft.trim();
    if (!raw) {
      if (track.bpm != null) await runAction('updateTrack', { trackId: track.id, patch: { bpm: null } });
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 20 || value > 300) {
      setBpmDraft(track.bpm ? String(track.bpm) : '');
      onNotify('BPM must be a number between 20 and 300.', 'error');
      return;
    }
    const rounded = Math.round(value);
    if (rounded === (track.bpm ?? null)) {
      setBpmDraft(String(rounded));
      return;
    }
    await runAction('updateTrack', { trackId: track.id, patch: { bpm: rounded } });
  };

  const commitKey = async () => {
    const value = keyDraft.trim();
    if (value === track.musicalKey) return;
    await runAction('updateTrack', { trackId: track.id, patch: { musicalKey: value } });
  };

  const saveNotes = async () => {
    if (savingNotes || !notesDirty) {
      if (!notesDirty) onNotify('Note is already saved', 'default');
      return;
    }
    setSavingNotes(true);
    const next = await runAction('updateTrack', { trackId: track.id, patch: { notes: notesDraft } }, 'Studio note saved');
    setSavingNotes(false);
    if (next) {
      const updated = next.tracks.find((t) => t.id === track.id);
      if (updated) setNotesDraft(updated.notes);
    }
  };

  const switchVersion = async (version: TrackVersion) => {
    setSwitchingId(version.id);
    await runAction(
      'setActiveVersion',
      { trackId: track.id, versionId: version.id },
      `Active version switched to v${version.number}`,
    );
    setSwitchingId(null);
  };

  const uploadVersion = async () => {
    if (!versionFile || versionBusy) return;
    setVersionBusy(true);
    setVersionPct(0);
    setVersionError(null);
    try {
      const analysis = await analyzeAudio(versionFile);
      const form = new FormData();
      form.append('file', versionFile, versionFile.name);
      form.append('meta', JSON.stringify({ duration: analysis.duration, peaks: analysis.peaks }));
      form.append('note', versionNote.trim());
      const next = await apiUploadVersion(track.id, form, (pct) => setVersionPct(pct));
      onDataChange(next);
      onNotify(`Version ${nextVersionNumber} is live for “${track.title}”`, 'success');
      setVersionFile(null);
      setVersionNote('');
      setVersionBusy(false);
      setVersionPct(0);
      if (versionInputRef.current) versionInputRef.current.value = '';
    } catch (err) {
      setVersionError(errorMessage(err));
      setVersionBusy(false);
    }
  };

  const pickVersionFile = (file: File) => {
    if (!isAudioFile(file)) {
      setVersionError('Choose an audio file (MP3, WAV, M4A, FLAC, OGG, or WebM).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setVersionError('That file is larger than 150 MB. Use a smaller file.');
      return;
    }
    setVersionError(null);
    setVersionFile(file);
  };

  return (
    <>
      <button type="button" className="drawer-scrim" onClick={onClose} aria-label="Close track details" tabIndex={-1} />
      <aside className="track-drawer" role="dialog" aria-modal="true" aria-label={`Details for ${track.title}`}>
        <div className="drawer-head">
          <button
            type="button"
            className={cn('icon-btn drawer-pin-btn', track.pinned && 'is-fav')}
            onClick={() => void runAction('togglePinTrack', { trackId: track.id }, track.pinned ? 'Unpinned' : 'Pinned to the top')}
            aria-label={track.pinned ? 'Unpin track' : 'Pin track'}
            aria-pressed={!!track.pinned}
            title={track.pinned ? 'Unpin track' : 'Pin to the top of your library'}
          >
            <Pin size={16} fill={track.pinned ? 'currentColor' : 'none'} />
            <span>{track.pinned ? 'Pinned' : 'Pin'}</span>
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-scroll">
          <div className="drawer-hero">
            <img src={track.artwork} alt="" className="drawer-cover" />
            <div className="drawer-hero-copy">
              <h2>{track.title}</h2>
              <div className="drawer-hero-meta">
                {project ? (
                  <button
                    type="button"
                    className="project-chip"
                    onClick={() => {
                      onOpenProject(project.id);
                    }}
                  >
                    {project.title} <ArrowUpRight size={12} />
                  </button>
                ) : (
                  <span className="muted">Single</span>
                )}
                <span className="dot-sep">·</span>
                <span>{formatDate(track.createdAt)}</span>
              </div>
              <div className="drawer-hero-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={handlePlay}>
                  {isPlayingThis ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                  {isPlayingThis ? 'Pause' : isCurrent ? 'Resume' : 'Play'}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onShare(track.id)}>
                  <Link2 size={14} /> Share
                </button>
                <span className="drawer-rate" title="Your rating. Click the same star again to clear it.">
                  <StarRating
                    value={track.rating ?? 0}
                    onChange={(next) =>
                      void runAction(
                        'setRating',
                        { trackId: track.id, rating: next },
                        next > 0 ? `Rated ${next} star${next > 1 ? 's' : ''}` : 'Rating cleared',
                      )
                    }
                    size={15}
                    label={`Rate ${track.title} from 1 to 5 stars`}
                  />
                </span>
                <button
                  type="button"
                  className="icon-btn bordered danger-hover"
                  onClick={() => onDelete(track.id)}
                  aria-label="Move track to Trash"
                  title="Move to Trash"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>

          <div className="drawer-wave-card">
            <Waveform
              peaks={track.peaks}
              bars={72}
              height={46}
              tone="ink"
              progress={isCurrent && player.duration ? Math.min(1, player.currentTime / player.duration) : 0}
            />
            <div className="drawer-wave-meta">
              <span>{formatDuration(track.duration)}</span>
              <i />
              <span>{formatBytes(track.size)}</span>
              <i />
              <span>{track.plays.toLocaleString()} plays</span>
              <i />
              <span>{track.listeners.toLocaleString()} listeners</span>
            </div>
          </div>

          <VarispeedStudio track={track} player={player} onDataChange={onDataChange} onNotify={onNotify} />

          <StemStudio track={track} player={player} onDataChange={onDataChange} onNotify={onNotify} />

          <section className="drawer-section">
            <div className="drawer-section-head">
              <span className="eyebrow">Details</span>
            </div>
            <div className="drawer-form">
              <label className="drawer-field full">
                <span className="field-label">Title</span>
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => void commitTitle()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  maxLength={100}
                />
              </label>
              <label className="drawer-field">
                <span className="field-label">Project</span>
                <select
                  value={track.projectId ?? ''}
                  onChange={(e) =>
                    void runAction(
                      'updateTrack',
                      { trackId: track.id, patch: { projectId: e.target.value || null } },
                      e.target.value ? 'Track moved to project' : 'Track moved to singles',
                    )
                  }
                >
                  <option value="">No project — single</option>
                  {data.projects
                    .filter((p) => !p.deletedAt)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                </select>
              </label>
              {project && discCount > 1 ? (
                <label className="drawer-field">
                  <span className="field-label">Disc</span>
                  <select
                    value={discValue}
                    onChange={(e) =>
                      void runAction(
                        'updateTrack',
                        { trackId: track.id, patch: { discNumber: Number(e.target.value) } },
                        `Moved to Disc ${e.target.value}`,
                      )
                    }
                  >
                    {Array.from({ length: discCount }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        Disc {n}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="drawer-field">
                <span className="field-label">Folder</span>
                <select
                  value={track.folderId ?? ''}
                  onChange={(e) =>
                    void runAction('updateTrack', {
                      trackId: track.id,
                      patch: { folderId: e.target.value || null },
                    })
                  }
                >
                  <option value="">No folder</option>
                  {data.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="drawer-field">
                <span className="field-label">BPM</span>
                <input
                  value={bpmDraft}
                  onChange={(e) => setBpmDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                  onBlur={() => void commitBpm()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="—"
                  inputMode="numeric"
                />
              </label>
              <label className="drawer-field">
                <span className="field-label">Musical key</span>
                <input
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  onBlur={() => void commitKey()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="e.g. F♯ minor"
                  maxLength={30}
                />
              </label>
              <div className="drawer-field full">
                <span className="field-label">Original file</span>
                <div className="drawer-file-box">
                  <FileAudio size={15} />
                  <code title={importedFile}>{importedFile}</code>
                  <button
                    type="button"
                    className="icon-btn xs"
                    onClick={() => void copyFileName()}
                    aria-label="Copy original file name"
                    title="Copy file name"
                  >
                    <Copy size={13} />
                  </button>
                </div>
                <span className="drawer-field-hint">
                  {track.originalFileName
                    ? 'The audio file you imported for this track. Use this name to find it on your computer or in your files.'
                    : 'The stored audio file name. New uploads also save the file name you imported from.'}
                </span>
              </div>
            </div>
          </section>

          <section className="drawer-section">
            <div className="drawer-section-head">
              <div>
                <span className="eyebrow">Studio notes</span>
                <p>Private. Never shown on share links.</p>
              </div>
              {notesDirty && <span className="unsaved-dot">Unsaved</span>}
            </div>
            <textarea
              className="notes-area"
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Ideas for the next pass, mix notes, lyrics, reminders…"
              rows={4}
              maxLength={4000}
            />
            <div className="notes-foot">
              <span>{notesDraft.length} / 4000</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void saveNotes()}
                disabled={savingNotes || !notesDirty}
              >
                {savingNotes ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                {savingNotes ? 'Saving…' : 'Save note'}
              </button>
            </div>
          </section>

          <section className="drawer-section">
            <div className="drawer-section-head">
              <div>
                <span className="eyebrow">Version history</span>
                <p>{track.versions.length === 1 ? 'One version' : `${track.versions.length} versions`}</p>
              </div>
            </div>
            <div className="version-list">
              {sortedVersions.map((version) => {
                const active = version.id === track.currentVersionId;
                return (
                  <div className={cn('version-row', active && 'is-active')} key={version.id}>
                    <span className="version-badge">v{version.number}</span>
                    <div className="version-copy">
                      <strong>{version.note || `Version ${version.number}`}</strong>
                      <small>
                        {formatDuration(version.duration)} · {formatBytes(version.size)} · {formatRelative(version.createdAt)}
                      </small>
                      <small className="version-file" title={originalFileName(version)}>
                        <FileAudio size={11} /> {originalFileName(version)}
                      </small>
                    </div>
                    <div className="version-actions">
                      {active ? (
                        <span className="active-version-pill">Active</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => void switchVersion(version)}
                          disabled={switchingId !== null || versionBusy}
                        >
                          {switchingId === version.id ? <Loader2 size={13} className="spin" /> : null}
                          Use this
                        </button>
                      )}
                      <a
                        className="icon-btn sm"
                        href={version.audioUrl}
                        download
                        title={`Download v${version.number}`}
                        aria-label={`Download version ${version.number}`}
                      >
                        <Download size={15} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {!versionFile ? (
              <button
                type="button"
                className="version-add-btn"
                onClick={() => versionInputRef.current?.click()}
                disabled={versionBusy}
              >
                <Upload size={15} /> Add a new version
              </button>
            ) : (
              <div className="version-upload-box">
                <div className="version-file-row">
                  <span>
                    <FileAudio size={16} /> {versionFile.name}
                  </span>
                  <button
                    type="button"
                    className="icon-btn sm"
                    onClick={() => {
                      setVersionFile(null);
                      setVersionError(null);
                      if (versionInputRef.current) versionInputRef.current.value = '';
                    }}
                    disabled={versionBusy}
                    aria-label="Remove selected version file"
                  >
                    <X size={15} />
                  </button>
                </div>
                <input
                  className="version-note-input"
                  value={versionNote}
                  onChange={(e) => setVersionNote(e.target.value)}
                  placeholder="What changed in this version? (optional)"
                  maxLength={240}
                  disabled={versionBusy}
                />
                {versionBusy && (
                  <div className="upload-progress">
                    <div className="upload-progress-bar">
                      <i style={{ width: `${versionPct}%` }} />
                    </div>
                    <span>{versionPct}%</span>
                  </div>
                )}
                {versionError ? (
                  <div className="form-error" role="alert">
                    <AlertCircle size={15} /> {versionError}
                  </div>
                ) : null}
                <div className="version-upload-actions">
                  <span className="muted">{formatBytes(versionFile.size)} · becomes v{nextVersionNumber}</span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void uploadVersion()} disabled={versionBusy}>
                    {versionBusy ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                    {versionBusy ? 'Uploading…' : `Upload v${nextVersionNumber}`}
                  </button>
                </div>
              </div>
            )}
            <input
              ref={versionInputRef}
              type="file"
              accept={ACCEPTED_AUDIO}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) pickVersionFile(file);
                e.target.value = '';
              }}
            />
          </section>

          <section className="drawer-section">
            <div className="drawer-section-head">
              <span className="eyebrow">Sharing</span>
            </div>
            {activeShare ? (
              <div className="drawer-share-card is-live">
                <span className="live-dot" />
                <div>
                  <strong>Share link is live</strong>
                  <small>
                    {activeShare.plays.toLocaleString()} plays · {activeShare.listeners.toLocaleString()} listeners
                    {activeShare.hasPassword ? ' · Password protected' : ''}
                  </small>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onShare(track.id)}>
                  Manage link
                </button>
              </div>
            ) : (
              <div className="drawer-share-card">
                <div>
                  <strong>Private</strong>
                  <small>Only you can hear this until you share it.</small>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onShare(track.id)}>
                  <Link2 size={14} /> Create link
                </button>
              </div>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}
