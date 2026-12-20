'use client';

import { CornerDownLeft, Folder, Layers, Link2, Mic, Play, Plus, Search, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn, formatDuration } from '@/lib/format';
import type { LibraryData } from '@/lib/types';

type SearchPaletteProps = {
  data: LibraryData;
  onClose: () => void;
  onOpenProject: (projectId: string) => void;
  onOpenTrack: (trackId: string) => void;
  onPlayTrack: (trackId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onUpload: () => void;
  onRecord: () => void;
  onNewProject: () => void;
  onOpenShares: () => void;
};

export function SearchPalette({
  data,
  onClose,
  onOpenProject,
  onOpenTrack,
  onPlayTrack,
  onOpenFolder,
  onUpload,
  onRecord,
  onNewProject,
  onOpenShares,
}: SearchPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const activeTracks = data.tracks.filter((t) => !t.deletedAt);
  const projectsById = useMemo(() => new Map(activeProjects.map((p) => [p.id, p])), [activeProjects]);

  const results = useMemo(() => {
    if (!q) {
      return {
        tracks: activeTracks
          .slice()
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
          .slice(0, 4),
        projects: [] as typeof activeProjects,
        folders: [] as typeof data.folders,
      };
    }
    const tracks = activeTracks
      .filter((t) => {
        const projectTitle = t.projectId ? projectsById.get(t.projectId)?.title ?? '' : 'single';
        return (
          t.title.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          projectTitle.toLowerCase().includes(q) ||
          t.musicalKey.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
    const projects = activeProjects
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
      .slice(0, 4);
    const folders = data.folders.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 4);
    return { tracks, projects, folders };
  }, [activeProjects, activeTracks, data.folders, projectsById, q]);

  const hasResults = results.tracks.length + results.projects.length + results.folders.length > 0;

  const quickActions = [
    { label: 'Upload music', hint: 'Audio files, up to 150 MB', icon: <Upload size={17} />, run: onUpload },
    { label: 'Record an idea', hint: 'Use your microphone', icon: <Mic size={17} />, run: onRecord },
    { label: 'New project', hint: 'A room for new songs', icon: <Plus size={17} />, run: onNewProject },
    { label: 'Share links', hint: 'Manage who can listen', icon: <Link2 size={17} />, run: onOpenShares },
  ];

  return (
    <div className="palette-overlay" role="dialog" aria-modal="true" aria-label="Search your library">
      <button type="button" className="palette-backdrop" onClick={onClose} aria-label="Close search" tabIndex={-1} />
      <div className="palette-panel">
        <div className="palette-search">
          <Search size={19} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracks, projects, folders…"
            aria-label="Search your library"
          />
          {query ? (
            <button type="button" className="icon-btn sm" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={16} />
            </button>
          ) : (
            <kbd>esc</kbd>
          )}
        </div>

        <div className="palette-body">
          {!q && (
            <>
              <div className="palette-section-label">[ quick actions ]</div>
              <div className="palette-quick-grid">
                {quickActions.map((action) => (
                  <button
                    type="button"
                    key={action.label}
                    className="palette-quick"
                    onClick={() => {
                      onClose();
                      action.run();
                    }}
                  >
                    <span className="palette-quick-icon">{action.icon}</span>
                    <span>
                      <strong>{action.label}</strong>
                      <small>{action.hint}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {results.projects.length > 0 && (
            <>
              <div className="palette-section-label">[ projects ]</div>
              {results.projects.map((project) => (
                <button
                  type="button"
                  key={project.id}
                  className="palette-row palette-row-single"
                  onClick={() => {
                    onClose();
                    onOpenProject(project.id);
                  }}
                >
                  <img src={project.artwork} alt="" className="palette-thumb square" />
                  <span className="palette-row-main">
                    <strong>{project.title}</strong>
                    <small>
                      {project.trackIds.length} {project.trackIds.length === 1 ? 'track' : 'tracks'} ·{' '}
                      {project.tags.join(', ') || 'Project'}
                    </small>
                  </span>
                  <CornerDownLeft size={14} className="palette-enter" />
                </button>
              ))}
            </>
          )}

          {results.tracks.length > 0 && (
            <>
              <div className="palette-section-label">[ {q ? 'tracks' : 'recent tracks'} ]</div>
              {results.tracks.map((track) => {
                const project = track.projectId ? projectsById.get(track.projectId) : null;
                return (
                  <div className="palette-row" key={track.id}>
                    <button
                      type="button"
                      className="palette-row-main"
                      onClick={() => {
                        onClose();
                        onOpenTrack(track.id);
                      }}
                    >
                      <img src={track.artwork} alt="" className="palette-thumb" />
                      <span className="palette-row-copy">
                        <strong>{track.title}</strong>
                        <small>
                          {project ? project.title : 'Single'} · v{track.version} · {formatDuration(track.duration)}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="palette-play"
                      onClick={() => {
                        onClose();
                        onPlayTrack(track.id);
                      }}
                      aria-label={`Play ${track.title}`}
                      title="Play now"
                    >
                      <Play size={14} fill="currentColor" />
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {results.folders.length > 0 && (
            <>
              <div className="palette-section-label">[ folders ]</div>
              {results.folders.map((folder) => (
                <button
                  type="button"
                  key={folder.id}
                  className="palette-row palette-row-single"
                  onClick={() => {
                    onClose();
                    onOpenFolder(folder.id);
                  }}
                >
                  <span className="palette-folder-icon">
                    <Folder size={17} />
                  </span>
                  <span className="palette-row-main">
                    <strong>{folder.name}</strong>
                    <small>{activeProjects.filter((p) => p.folderId === folder.id).length} projects</small>
                  </span>
                  <CornerDownLeft size={14} className="palette-enter" />
                </button>
              ))}
            </>
          )}

          {q && !hasResults && (
            <div className="palette-empty">
              <span className="empty-icon">
                <Search size={22} />
              </span>
              <strong>No matches for “{query.trim()}”.</strong>
              <p>Try a track title, a project name, a folder, or a musical key.</p>
            </div>
          )}
        </div>

        <div className="palette-foot">
          <span>
            <Layers size={13} /> {activeTracks.length} tracks · {activeProjects.length} projects
          </span>
          <span>
            <kbd>esc</kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
}
