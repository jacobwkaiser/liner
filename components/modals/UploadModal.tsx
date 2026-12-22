'use client';

import { AlertCircle, Check, ImagePlus, Loader2, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeAudio } from '@/lib/audio';
import { apiAction, apiUpload, errorMessage } from '@/lib/client';
import {
  ACCEPTED_AUDIO,
  MAX_UPLOAD_BYTES,
  cn,
  formatBytes,
  formatDuration,
  isAudioFile,
  projectDiscCount,
  titleFromFilename,
} from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import { Modal } from '../Modal';

type UploadItem = {
  id: string;
  file: File;
  title: string;
  status: 'analyzing' | 'ready' | 'error';
  duration: number;
  peaks: number[];
  error?: string;
  cover?: File;
  coverUrl?: string;
};

const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const NEW_PROJECT = '__new_project__';
const NEW_FOLDER = '__new_folder__';

type UploadModalProps = {
  data: LibraryData;
  initialFiles?: File[];
  projectId?: string | null;
  folderId?: string | null;
  discNumber?: number;
  onClose: () => void;
  onComplete: (next: LibraryData, message: string) => void;
};

export function UploadModal({
  data,
  initialFiles,
  projectId: initialProjectId,
  folderId: initialFolderId,
  discNumber: initialDiscNumber,
  onClose,
  onComplete,
}: UploadModalProps) {
  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const initialProject = activeProjects.find((p) => p.id === initialProjectId) ?? null;
  const [projectId, setProjectId] = useState(initialProject ? initialProject.id : '');
  const [folderId, setFolderId] = useState(initialFolderId ?? initialProject?.folderId ?? '');
  const [newProjectName, setNewProjectName] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [discNumber, setDiscNumber] = useState(
    initialProject && initialDiscNumber && initialDiscNumber >= 1 ? Math.round(initialDiscNumber) : 1,
  );
  const [items, setItems] = useState<UploadItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const coverTargetRef = useRef<string | null>(null);
  const itemsRef = useRef<UploadItem[]>([]);
  itemsRef.current = items;
  const counterRef = useRef(0);

  const addFiles = useCallback((incoming: File[]) => {
    const rejected: string[] = [];
    const accepted: UploadItem[] = [];
    incoming.forEach((file) => {
      if (!isAudioFile(file)) {
        rejected.push(file.name);
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        rejected.push(`${file.name} (over 150 MB)`);
        return;
      }
      counterRef.current += 1;
      accepted.push({
        id: `u_${Date.now()}_${counterRef.current}`,
        file,
        title: titleFromFilename(file.name),
        status: 'analyzing',
        duration: 0,
        peaks: [],
      });
    });
    if (rejected.length) {
      setNotice(`Skipped ${rejected.join(', ')}. Use an audio file up to 150 MB.`);
    } else {
      setNotice(null);
    }
    if (!accepted.length) return;
    setItems((prev) => [...prev, ...accepted]);
    accepted.forEach((item) => {
      analyzeAudio(item.file)
        .then((analysis) => {
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id
                ? { ...x, status: 'ready' as const, duration: analysis.duration, peaks: analysis.peaks, error: undefined }
                : x,
            ),
          );
        })
        .catch((err) => {
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id ? { ...x, status: 'error' as const, error: errorMessage(err) } : x,
            ),
          );
        });
    });
  }, []);

  useEffect(() => {
    if (initialFiles && initialFiles.length) addFiles(initialFiles);
    // Only process initial dropped files on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length) addFiles(dropped);
  };

  const removeItem = (id: string) =>
    setItems((prev) => {
      const gone = prev.find((x) => x.id === id);
      if (gone?.coverUrl) URL.revokeObjectURL(gone.coverUrl);
      return prev.filter((x) => x.id !== id);
    });

  // Free any cover previews when the dialog closes.
  useEffect(
    () => () => {
      itemsRef.current.forEach((x) => {
        if (x.coverUrl) URL.revokeObjectURL(x.coverUrl);
      });
    },
    [],
  );

  const chooseCover = (itemId: string) => {
    coverTargetRef.current = itemId;
    coverInputRef.current?.click();
  };

  const setCover = (file: File | undefined) => {
    const target = coverTargetRef.current;
    coverTargetRef.current = null;
    if (!file || !target) return;
    if (!COVER_TYPES.includes(file.type)) {
      setNotice('Cover art must be a JPG, PNG, WebP or GIF image.');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setNotice('Cover art must be 8 MB or smaller.');
      return;
    }
    setNotice(null);
    const url = URL.createObjectURL(file);
    setItems((prev) =>
      prev.map((x) => {
        if (x.id !== target) return x;
        if (x.coverUrl) URL.revokeObjectURL(x.coverUrl);
        return { ...x, cover: file, coverUrl: url };
      }),
    );
  };

  const clearCover = (itemId: string) =>
    setItems((prev) =>
      prev.map((x) => {
        if (x.id !== itemId) return x;
        if (x.coverUrl) URL.revokeObjectURL(x.coverUrl);
        return { ...x, cover: undefined, coverUrl: undefined };
      }),
    );

  const analyzing = items.some((i) => i.status === 'analyzing');
  const allReady = items.length > 0 && items.every((i) => i.status === 'ready');
  const totalBytes = items.reduce((sum, i) => sum + i.file.size, 0);
  const canUpload = allReady && !uploading;

  const handleProjectChange = (value: string) => {
    setProjectId(value);
    setDiscNumber(1);
    if (value === NEW_PROJECT) return;
    const project = activeProjects.find((p) => p.id === value);
    if (project) setFolderId(project.folderId ?? '');
  };

  const selectedProject = activeProjects.find((p) => p.id === projectId) ?? null;
  const discCount = selectedProject ? projectDiscCount(selectedProject, data.tracks) : 1;
  const discMax = selectedProject ? Math.max(discCount, discNumber) : 1;

  const handleUpload = async () => {
    if (!canUpload) return;
    const makingProject = projectId === NEW_PROJECT;
    const makingFolder = folderId === NEW_FOLDER;
    const projectTitle = makingProject ? newProjectName.trim() : '';
    const folderName = makingFolder ? newFolderName.trim() : '';
    if (makingProject && !projectTitle) {
      setError('Type a name for the new project.');
      return;
    }
    if (makingFolder && !folderName) {
      setError('Type a name for the new folder.');
      return;
    }
    setUploading(true);
    setProgress(0);
    setError(null);
    try {
      let targetProjectId = projectId;
      let targetFolderId = folderId;
      let targetDisc = discNumber;
      if (makingFolder) {
        const known = new Set(data.folders.map((f) => f.id));
        const afterFolder = await apiAction('createFolder', { name: folderName });
        const createdFolder = afterFolder.folders.find((f) => !known.has(f.id));
        if (!createdFolder) throw new Error('Could not create the folder. Try again.');
        targetFolderId = createdFolder.id;
      }
      if (makingProject) {
        const known = new Set(data.projects.map((p) => p.id));
        const afterProject = await apiAction('createProject', {
          title: projectTitle,
          folderId: targetFolderId || null,
        });
        const createdProject = afterProject.projects.find((p) => !known.has(p.id));
        if (!createdProject) throw new Error('Could not create the project. Try again.');
        targetProjectId = createdProject.id;
        targetDisc = 1;
      }
      const form = new FormData();
      items.forEach((item) => form.append('files', item.file, item.file.name));
      items.forEach((item, index) => {
        if (item.cover) form.append(`cover_${index}`, item.cover, item.cover.name);
      });
      form.append(
        'meta',
        JSON.stringify(
          items.map((item) => ({
            title: item.title.trim() || titleFromFilename(item.file.name),
            duration: item.duration,
            peaks: item.peaks,
          })),
        ),
      );
      form.append('projectId', targetProjectId);
      form.append('folderId', targetFolderId === NEW_FOLDER ? '' : targetFolderId);
      form.append('discNumber', String(targetProjectId ? targetDisc : 1));
      const next = await apiUpload(form, (pct) => setProgress(pct));
      const targetTitle = makingProject
        ? projectTitle
        : activeProjects.find((p) => p.id === targetProjectId)?.title;
      const firstTitle = items[0].title.trim() || titleFromFilename(items[0].file.name);
      const message =
        items.length === 1
          ? `“${firstTitle}” was added to ${targetTitle || 'your library'}`
          : `${items.length} tracks were added to ${targetTitle || 'your library'}`;
      onComplete(next, message);
    } catch (err) {
      setError(errorMessage(err));
      setUploading(false);
    }
  };

  return (
    <Modal
      title="Add tracks"
      onClose={onClose}
      size="lg"
      footer={
        <>
          <span className="modal-foot-note">
            {items.length > 0
              ? `${items.length} ${items.length === 1 ? 'file' : 'files'} · ${formatBytes(totalBytes)}`
              : 'Up to 150 MB each'}
          </span>
          <div className="modal-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={uploading}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={handleUpload} disabled={!canUpload}>
              {uploading ? (
                <>
                  <Loader2 size={16} className="spin" /> Uploading {progress}%
                </>
              ) : items.length > 1 ? (
                <>
                  <Upload size={16} /> Upload {items.length} tracks
                </>
              ) : (
                <>
                  <Upload size={16} /> Upload track
                </>
              )}
            </button>
          </div>
        </>
      }
    >
      <div
        className={cn('upload-dropzone', dragOver && 'is-dragover')}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Add audio files"
      >
        <span className="upload-drop-icon">
          <Upload size={22} />
        </span>
        <strong>Drop audio here</strong>
        <span>
          or <u>browse files</u>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_AUDIO}
          multiple
          className="sr-only"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            if (picked.length) addFiles(picked);
            e.target.value = '';
          }}
        />
      </div>

      <input
        ref={coverInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          setCover(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {notice ? (
        <div className="inline-notice">
          <AlertCircle size={15} />
          <span>{notice}</span>
        </div>
      ) : null}

      {items.length > 0 && (
        <div className="upload-list">
          <div className="upload-list-head">
            <span className="eyebrow">Ready</span>
            {analyzing ? <span className="muted">Reading…</span> : null}
          </div>
          {items.map((item) => (
            <div className="upload-item" key={item.id}>
              <div className="upload-cover">
                <button
                  type="button"
                  className="upload-cover-btn"
                  onClick={() => chooseCover(item.id)}
                  disabled={uploading}
                  aria-label={item.coverUrl ? `Change cover art for ${item.title}` : `Add cover art for ${item.title}`}
                  title={item.coverUrl ? 'Change cover art' : 'Add cover art'}
                >
                  {item.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.coverUrl} alt="" />
                  ) : (
                    <ImagePlus size={20} />
                  )}
                </button>
                {item.coverUrl && !uploading && (
                  <button type="button" className="upload-cover-clear" onClick={() => clearCover(item.id)} aria-label="Remove cover art">
                    <X size={11} />
                  </button>
                )}
              </div>
              <div className="upload-item-main">
                <input
                  className="upload-title-input"
                  value={item.title}
                  onChange={(e) => setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, title: e.target.value } : x)))}
                  aria-label="Track title"
                  disabled={uploading}
                />
                <div className="upload-item-meta">
                  {item.status === 'analyzing' && (
                    <span>
                      <Loader2 size={12} className="spin" /> Reading audio…
                    </span>
                  )}
                  {item.status === 'ready' && (
                    <span className="upload-ready">
                      <Check size={12} /> {formatDuration(item.duration)} · {formatBytes(item.file.size)}
                    </span>
                  )}
                  {item.status === 'error' && <span className="upload-failed">{item.error || 'Could not read file'}</span>}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn sm"
                onClick={() => removeItem(item.id)}
                disabled={uploading}
                aria-label={`Remove ${item.title}`}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {uploading && (
        <div className="upload-progress" aria-label={`Upload ${progress}% complete`}>
          <div className="upload-progress-bar">
            <i style={{ width: `${progress}%` }} />
          </div>
          <span>{progress}%</span>
        </div>
      )}

      {error ? (
        <div className="form-error" role="alert">
          <AlertCircle size={15} /> {error}
        </div>
      ) : null}

      <div className="form-grid two">
        <label className="field">
          <span className="field-label">Project</span>
          <select value={projectId} onChange={(e) => handleProjectChange(e.target.value)} disabled={uploading}>
            <option value="">None</option>
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
            <option value={NEW_PROJECT}>+ New project…</option>
          </select>
          {projectId === NEW_PROJECT && (
            <input
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="New project name"
              aria-label="New project name"
              maxLength={80}
              disabled={uploading}
            />
          )}
        </label>
        <label className="field">
          <span className="field-label">Folder</span>
          <select value={folderId} onChange={(e) => setFolderId(e.target.value)} disabled={uploading}>
            <option value="">None</option>
            {data.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value={NEW_FOLDER}>+ New folder…</option>
          </select>
          {folderId === NEW_FOLDER && (
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name"
              aria-label="New folder name"
              maxLength={40}
              disabled={uploading}
            />
          )}
        </label>
        {selectedProject && discCount > 1 ? (
          <label className="field">
            <span className="field-label">Disc</span>
            <select
              value={discNumber}
              onChange={(e) => setDiscNumber(Number(e.target.value))}
              disabled={uploading}
            >
              {Array.from({ length: discMax }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Disc {n}
                </option>
              ))}
            </select>
            <span className="field-hint">Add another disc on the project page.</span>
          </label>
        ) : null}
      </div>

    </Modal>
  );
}
