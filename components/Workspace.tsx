'use client';

import { AlertCircle, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiAction, apiLibrary, errorMessage } from '@/lib/client';
import { copyToClipboard } from '@/lib/clipboard';
import { FRIEND_TRACKS } from '@/lib/friends';
import { cn, projectDiscCount, tracksForProject } from '@/lib/format';
import { readProfiles, saveProfiles, type Profile, type Profiles } from '@/lib/profiles';
import type { Folder, LibraryData, SharePublic, Track } from '@/lib/types';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import type { ToastTone, View } from '@/lib/views';
import { Modal } from './Modal';
import { Onboarding } from './Onboarding';
import { Player } from './Player';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { TrackDrawer } from './TrackDrawer';
import { FolderModal } from './modals/FolderModal';
import { ProjectModal, type ProjectFormValues } from './modals/ProjectModal';
import { RecordModal } from './modals/RecordModal';
import { SearchPalette } from './modals/SearchPalette';
import { ShareModal } from './modals/ShareModal';
import { UploadModal } from './modals/UploadModal';
import { ActivityView } from './views/ActivityView';
import { HomeView } from './views/HomeView';
import { StageView } from './views/StageView';
import { LibraryView } from './views/LibraryView';
import { ProjectDetail } from './views/ProjectDetail';
import { SharesView } from './views/SharesView';
import { TrashView } from './views/TrashView';

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'default';
  action: () => Promise<void> | void;
};

type ToastItem = { id: string; message: string; tone: ToastTone };

export default function Workspace() {
  const [library, setData] = useState<LibraryData | null>(null);
  const [profiles, setProfiles] = useState<Profiles | null>(null);
  const [entry, setEntry] = useState<'reveal' | 'tour' | 'ready'>('ready');
  const profile = profiles?.saved.find((p) => p.handle === profiles.active);
  const data = useMemo(() => library && profile
    ? { ...library, user: { ...library.user, ...profile } }
    : library, [library, profile]);
  const inStudio = !!profile && entry === 'ready';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>('stage');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [drawerTrackId, setDrawerTrackId] = useState<string | null>(null);
  const [uploadModal, setUploadModal] = useState<{
    key: number;
    files?: File[];
    projectId?: string | null;
    folderId?: string | null;
    discNumber?: number;
  } | null>(null);
  const [recordModal, setRecordModal] = useState<{ projectId?: string | null } | null>(null);
  const [projectModal, setProjectModal] = useState<{ projectId?: string | null; defaultFolderId?: string | null } | null>(null);
  const [folderModal, setFolderModal] = useState<{ folderId?: string | null } | null>(null);
  const [shareModal, setShareModal] = useState<{ targetType: 'project' | 'track'; targetId: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dragOverlay, setDragOverlay] = useState(false);

  const notify = useCallback((message: string, tone: ToastTone = 'default') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await apiLibrary();
      setData(next);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setProfiles(readProfiles());
    void load();
  }, [load]);

  const enter = ({ name, handle, email }: Profile, signingUp: boolean) => {
    if (!profiles) return;
    const saved = profiles.saved.filter((p) => p.handle !== handle);
    const next = { saved: [...saved, { name, handle, email }], active: handle };
    if (!saveProfiles(next)) notify('Storage is off. This profile will only last until you reload.', 'error');
    setProfiles(next);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setEntry(signingUp ? (reduce ? 'tour' : 'reveal') : 'ready');
  };

  // friends' demo tracks are playable too, so tapping one in the galaxy just plays it
  const tracks = useMemo(() => [...(data?.tracks ?? []), ...FRIEND_TRACKS], [data]);
  const player = useAudioPlayer(tracks);

  const runAction = useCallback(
    async (action: string, payload: Record<string, unknown> = {}, successMessage?: string): Promise<LibraryData | null> => {
      try {
        const next = await apiAction(action, payload);
        setData(next);
        if (successMessage) notify(successMessage, 'success');
        return next;
      } catch (err) {
        notify(errorMessage(err), 'error');
        return null;
      }
    },
    [notify],
  );

  const navigate = useCallback((next: View) => {
    setView(next);
    setProjectId(null);
    setFolderFilter(null);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openFolder = useCallback((folderId: string) => {
    setView('projects');
    setProjectId(null);
    setFolderFilter(folderId);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openProject = useCallback((id: string) => {
    setView('project');
    setProjectId(id);
    setFolderFilter(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openTrack = useCallback((id: string) => {
    setDrawerTrackId(id);
  }, []);

  const handlePlayTrack = useCallback(
    (trackId: string, queueIds: string[]) => {
      player.playTrack(trackId, queueIds);
    },
    [player],
  );

  const toggleFavorite = useCallback(
    (trackId: string) => {
      void runAction('toggleFavorite', { trackId });
    },
    [runAction],
  );

  const shareTrack = useCallback((trackId: string) => {
    setShareModal({ targetType: 'track', targetId: trackId });
  }, []);

  const shareProject = useCallback((id: string) => {
    setShareModal({ targetType: 'project', targetId: id });
  }, []);

  const copyText = useCallback(
    async (text: string, message?: string) => {
      const ok = await copyToClipboard(text);
      notify(ok ? message ?? 'Copied to clipboard' : 'Could not copy. Select and copy it manually.', ok ? 'success' : 'error');
    },
    [notify],
  );

  const requestDeleteShare = useCallback(
    (share: SharePublic) => {
      setConfirm({
        title: 'Delete this share link?',
        message: 'Anyone who opens the link will see that it is no longer available. The music stays safe in your library.',
        confirmLabel: 'Delete link',
        tone: 'danger',
        action: async () => {
          await runAction('deleteShare', { shareId: share.id }, 'Share link deleted');
        },
      });
    },
    [runAction],
  );

  const requestDeleteTrack = useCallback(
    (trackId: string) => {
      if (!data) return;
      const track = data.tracks.find((t) => t.id === trackId && !t.deletedAt);
      if (!track) return;
      setConfirm({
        title: `Move “${track.title}” to Trash?`,
        message: 'It will leave your library and any share links. You can restore it from Trash whenever you like.',
        confirmLabel: 'Move to Trash',
        tone: 'danger',
        action: async () => {
          const next = await runAction('deleteTrack', { trackId }, 'Track moved to Trash');
          if (next) setDrawerTrackId((current) => (current === trackId ? null : current));
        },
      });
    },
    [data, runAction],
  );

  const requestPurgeTrack = useCallback(
    (track: Track) => {
      setConfirm({
        title: `Delete “${track.title}” forever?`,
        message: 'This removes the track and every saved version for good. It cannot be undone.',
        confirmLabel: 'Delete forever',
        tone: 'danger',
        action: async () => {
          await runAction('purgeTrack', { trackId: track.id }, 'Track deleted forever');
        },
      });
    },
    [runAction],
  );

  const requestDeleteProject = useCallback(
    (id: string) => {
      if (!data) return;
      const project = data.projects.find((p) => p.id === id && !p.deletedAt);
      if (!project) return;
      setConfirm({
        title: `Delete “${project.title}”?`,
        message: 'The project is removed for good. Its tracks stay in your library as singles, and its share link stops working.',
        confirmLabel: 'Delete project',
        tone: 'danger',
        action: async () => {
          const next = await runAction('deleteProject', { projectId: id }, 'Project deleted');
          if (next) {
            setProjectId(null);
            setView('projects');
          }
        },
      });
    },
    [data, runAction],
  );

  const requestDeleteFolder = useCallback(
    (folder: Folder) => {
      setConfirm({
        title: `Delete folder “${folder.name}”?`,
        message: 'Projects inside will stay in your library, just without a folder.',
        confirmLabel: 'Delete folder',
        tone: 'danger',
        action: async () => {
          const next = await runAction('deleteFolder', { folderId: folder.id }, 'Folder deleted');
          if (next) setFolderFilter(null);
        },
      });
    },
    [runAction],
  );

  const requestResetDemo = useCallback(() => {
    setConfirm({
      title: 'Reset the demo library?',
      message: 'This restores the original demo tracks, projects, notes, and share links. Anything you added or changed will be removed.',
      confirmLabel: 'Reset library',
      tone: 'danger',
      action: async () => {
        const next = await apiAction('resetDemo');
        setData(next);
        setView('home');
        setProjectId(null);
        setFolderFilter(null);
        setDrawerTrackId(null);
        setPlayerOpen(false);
        notify('Demo library restored', 'success');
      },
    });
  }, [notify]);

  const handleSaveProject = useCallback(
    async (values: ProjectFormValues, existingId?: string): Promise<boolean> => {
      try {
        const next = existingId
          ? await apiAction('updateProject', { projectId: existingId, patch: values })
          : await apiAction('createProject', values);
        setData(next);
        notify(existingId ? 'Project updated' : `“${values.title}” is ready for music`, 'success');
        return true;
      } catch (err) {
        notify(errorMessage(err), 'error');
        return false;
      }
    },
    [notify],
  );

  const handleSaveFolder = useCallback(
    async (name: string, folderId?: string): Promise<boolean> => {
      try {
        const next = folderId
          ? await apiAction('updateFolder', { folderId, name })
          : await apiAction('createFolder', { name });
        setData(next);
        notify(folderId ? 'Folder renamed' : `Folder “${name}” created`, 'success');
        return true;
      } catch (err) {
        notify(errorMessage(err), 'error');
        return false;
      }
    },
    [notify],
  );

  const executeConfirm = async () => {
    if (!confirm || confirmBusy) return;
    setConfirmBusy(true);
    try {
      await confirm.action();
      setConfirm(null);
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setConfirmBusy(false);
    }
  };

  // Keyboard shortcuts: ⌘K / Ctrl+K opens search, space toggles playback when nothing is focused.
  useEffect(() => {
    if (!inStudio) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        // The home screen has its own small search; don't open the old palette on top of it.
        if (document.querySelector('.stage')) return;
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, a, [role="button"], [role="slider"], [contenteditable="true"]')) {
        return;
      }
      if (document.querySelector('.modal-overlay, .palette-overlay, .np-overlay, .track-drawer')) return;
      if (!player.currentTrack) return;
      e.preventDefault();
      player.togglePlay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player, inStudio]);

  // Drop audio files anywhere in the app to open the upload preview.
  useEffect(() => {
    if (!inStudio) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const overlayOpen = () =>
      Boolean(document.querySelector('.modal-overlay, .palette-overlay, .np-overlay, .track-drawer'));

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e) || overlayOpen()) return;
      e.preventDefault();
      depth += 1;
      setDragOverlay(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e) || overlayOpen()) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0 || e.relatedTarget === null) setDragOverlay(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e) || e.defaultPrevented) return;
      depth = 0;
      setDragOverlay(false);
      if (overlayOpen()) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (!files.length) return;
      setUploadModal({
        key: Date.now(),
        files,
        projectId: view === 'project' ? projectId : null,
        folderId: view === 'projects' && folderFilter !== 'none' ? folderFilter : null,
      });
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [view, projectId, folderFilter, inStudio]);

  if (loading || !profiles) {
    return (
      <div className="stage entry-loading" role="status" aria-label="Opening orbit">
        <Loader2 size={20} className="spin" />
      </div>
    );
  }

  if (!data || !library) {
    return (
      <div className="boot-screen">
        <span className="boot-error-icon">
          <AlertCircle size={26} />
        </span>
        <h1>Could not open your studio.</h1>
        <p>{loadError || 'The library could not be loaded. Try again.'}</p>
        <button type="button" className="btn btn-primary" onClick={() => void load()}>
          <RefreshCw size={16} /> Try again
        </button>
      </div>
    );
  }

  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const activeProject = projectId ? activeProjects.find((p) => p.id === projectId) ?? null : null;
  const activeFolder = folderFilter && folderFilter !== 'none' ? data.folders.find((f) => f.id === folderFilter) ?? null : null;
  const drawerTrack = drawerTrackId ? data.tracks.find((t) => t.id === drawerTrackId && !t.deletedAt) ?? null : null;
  const unreadCount = data.activity.filter((a) => !a.read).length;

  let sectionLabel = 'Home';
  if (view === 'library') sectionLabel = 'Library';
  else if (view === 'projects') sectionLabel = 'Library';
  else if (view === 'project') sectionLabel = activeProject?.title ?? 'Project';
  else if (view === 'activity') sectionLabel = 'Activity';
  else if (view === 'starred') sectionLabel = 'Starred';
  else if (view === 'shares') sectionLabel = 'Shared';
  else if (view === 'trash') sectionLabel = 'Trash';

  const openNewProject = (defaultFolderId?: string | null) => {
    setProjectModal({ defaultFolderId: defaultFolderId && defaultFolderId !== 'none' ? defaultFolderId : null });
  };

  const playProject = (pid: string, list?: Track[]) => {
    const project = activeProjects.find((p) => p.id === pid);
    const projectTracks = list ?? (project ? tracksForProject(data.tracks, project.id) : []);
    if (projectTracks[0]) player.playTrack(projectTracks[0].id, projectTracks.map((t) => t.id));
  };

  const libraryNode = (
    <LibraryView
        mode={view === 'starred' ? 'starred' : 'library'}
        data={data}
        player={player}
        onPlayTrack={handlePlayTrack}
        onToggleFavorite={toggleFavorite}
        onOpenTrack={openTrack}
        onShareTrack={shareTrack}
        onUpload={() => setUploadModal({ key: Date.now() })}
        onRecord={() => setRecordModal({})}
        onGoLibrary={() => navigate('library')}
        onOpenProject={openProject}
        onPlayProject={(pid, list) => playProject(pid, list)}
        onShareProject={shareProject}
        onEditProject={(pid) => setProjectModal({ projectId: pid })}
        onNewProject={() => openNewProject(null)}
      />
  );

  let viewNode: React.ReactNode;
  if (view === 'stage') {
    viewNode = (
      <StageView
        data={data}
        arriving={entry === 'reveal'}
        touring={entry === 'tour'}
        onTourChange={(active) => setEntry(active ? 'tour' : 'ready')}
        onLogOut={() => {
          if (!saveProfiles({ ...profiles, active: null }) && readProfiles().active) {
            notify('Could not save your logout in this browser.', 'error');
            return;
          }
          window.location.reload();
        }}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onAddTrack={() => setUploadModal({ key: Date.now() })}
        onOpenTrack={openTrack}
        onPlayTrack={handlePlayTrack}
      />
    );
  } else if (view === 'home') {
    viewNode = (
      <HomeView
        data={data}
        player={player}
        onPlayTrack={handlePlayTrack}
        onToggleFavorite={toggleFavorite}
        onOpenTrack={openTrack}
        onShareTrack={shareTrack}
        onShareProject={shareProject}
        onOpenProject={openProject}
        onNavigate={navigate}
        onUpload={(pid) => setUploadModal({ key: Date.now(), projectId: pid ?? null })}
        onCreateProject={() => openNewProject(null)}
        onRecord={() => setRecordModal({})}
      />
    );
  } else if (view === 'library' || view === 'starred' || view === 'projects') {
    viewNode = libraryNode;
  } else if (view === 'project' && activeProject) {
    viewNode = (
      <ProjectDetail
        data={data}
        project={activeProject}
        folder={activeProject.folderId ? data.folders.find((f) => f.id === activeProject.folderId) ?? null : null}
        player={player}
        onBack={() => {
          setProjectId(null);
          setView('projects');
        }}
        onPlayTrack={handlePlayTrack}
        onToggleFavorite={toggleFavorite}
        onOpenTrack={openTrack}
        onShareTrack={shareTrack}
        onShareProject={() => shareProject(activeProject.id)}
        onUpload={(discNumber) =>
          setUploadModal({
            key: Date.now(),
            projectId: activeProject.id,
            folderId: activeProject.folderId,
            discNumber,
          })
        }
        onAddDisc={async () => {
          const nextDisc = projectDiscCount(activeProject, data.tracks) + 1;
          return runAction('addDisc', { projectId: activeProject.id }, `Disc ${nextDisc} added`);
        }}
        onEditProject={() => setProjectModal({ projectId: activeProject.id })}
        onDeleteProject={() => requestDeleteProject(activeProject.id)}
        onOpenShareLinks={() => navigate('shares')}
      />
    );
  } else if (view === 'activity') {
    viewNode = (
      <ActivityView
        data={data}
        onMarkAllRead={() => void runAction('markActivityRead', {}, 'All caught up')}
        onOpenTrack={openTrack}
        onOpenProject={openProject}
        onGoShareLinks={() => navigate('shares')}
      />
    );
  } else if (view === 'shares') {
    viewNode = (
      <SharesView
        data={data}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onPlayTrack={handlePlayTrack}
        onToggleFavorite={toggleFavorite}
        onOpenTrack={openTrack}
        onCopy={(text, message) => void copyText(text, message)}
        onOpenSettings={(targetType, targetId) => setShareModal({ targetType, targetId })}
        onUpdateShare={(share, patch, message) => {
          void runAction('updateShare', { shareId: share.id, patch }, message);
        }}
        onDeleteShare={requestDeleteShare}
        onGoProjects={() => navigate('projects')}
      />
    );
  } else if (view === 'trash') {
    viewNode = (
      <TrashView
        data={data}
        onRestore={(id) => void runAction('restoreTrack', { trackId: id }, 'Track restored to your library')}
        onPurge={requestPurgeTrack}
        onGoLibrary={() => navigate('library')}
      />
    );
  } else {
    viewNode = libraryNode;
  }

  return (
    <div className="app-shell">
      {(!profile || entry === 'reveal') && (
        <Onboarding
          saved={profiles.saved}
          demo={library.user}
          arriving={entry === 'reveal'}
          onEnter={enter}
          onFinish={() => setEntry('tour')}
        />
      )}
      {view !== 'stage' && <Sidebar
        data={data}
        view={view}
        folderFilter={folderFilter}
        open={mobileNavOpen}
        onNavigate={navigate}
        onOpenProject={openProject}
        onOpenFolder={openFolder}
        onNewFolder={() => setFolderModal({})}
        onUpload={() => setUploadModal({ key: Date.now(), projectId: view === 'project' ? projectId : null })}
        onOpenShareLinks={() => navigate('shares')}
        onResetDemo={requestResetDemo}
        onClose={() => setMobileNavOpen(false)}
      />}
      {mobileNavOpen && view !== 'stage' && (
        <button
          type="button"
          className="sidebar-scrim"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
        />
      )}

      {view === 'stage' && profile && viewNode}

      {view !== 'stage' && <div className="app-main">
        <Topbar
          sectionLabel={sectionLabel}
          unreadCount={unreadCount}
          onMenu={() => setMobileNavOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onUpload={() => setUploadModal({ key: Date.now(), projectId: view === 'project' ? projectId : null })}
          onRecord={() => setRecordModal({ projectId: view === 'project' ? projectId : null })}
          onOpenActivity={() => navigate('activity')}
        />
        <main className="app-content">
          <div
            className="view-stage"
            key={view === 'project' ? `project-${activeProject?.id ?? 'none'}` : view === 'projects' ? `projects-${folderFilter ?? 'all'}` : view}
          >
            {viewNode}
          </div>
        </main>
      </div>}

      {inStudio && <Player
        player={player}
        projects={activeProjects}
        expanded={playerOpen}
        onExpandedChange={setPlayerOpen}
        onToggleFavorite={toggleFavorite}
        onOpenTrack={openTrack}
        onShareTrack={shareTrack}
      />}
      <audio ref={player.audioRef} preload="metadata" className="app-audio" />

      {drawerTrack && (
        <TrackDrawer
          data={data}
          track={drawerTrack}
          player={player}
          onClose={() => setDrawerTrackId(null)}
          onPlayTrack={handlePlayTrack}
          onShare={shareTrack}
          onDelete={requestDeleteTrack}
          onOpenProject={(pid) => {
            openProject(pid);
          }}
          runAction={runAction}
          onDataChange={setData}
          onNotify={notify}
        />
      )}

      {uploadModal && (
        <UploadModal
          key={uploadModal.key}
          data={data}
          initialFiles={uploadModal.files}
          projectId={uploadModal.projectId}
          folderId={uploadModal.folderId}
          discNumber={uploadModal.discNumber}
          onClose={() => setUploadModal(null)}
          onComplete={(next, message) => {
            setData(next);
            notify(message, 'success');
            setUploadModal(null);
          }}
        />
      )}

      {recordModal && (
        <RecordModal
          data={data}
          initialProjectId={recordModal.projectId}
          onClose={() => setRecordModal(null)}
          onComplete={(next, message) => {
            setData(next);
            notify(message, 'success');
            setRecordModal(null);
          }}
        />
      )}

      {projectModal && (
        <ProjectModal
          data={data}
          project={projectModal.projectId ? activeProjects.find((p) => p.id === projectModal.projectId) ?? null : null}
          defaultFolderId={projectModal.defaultFolderId ?? null}
          onClose={() => setProjectModal(null)}
          onSave={handleSaveProject}
        />
      )}

      {folderModal && (
        <FolderModal
          folder={folderModal.folderId ? data.folders.find((f) => f.id === folderModal.folderId) ?? null : null}
          onClose={() => setFolderModal(null)}
          onSave={handleSaveFolder}
        />
      )}

      {shareModal && (
        <ShareModal
          data={data}
          targetType={shareModal.targetType}
          targetId={shareModal.targetId}
          onClose={() => setShareModal(null)}
          onDataChange={setData}
          onNotify={notify}
          onDeleteRequest={(share) => {
            setShareModal(null);
            requestDeleteShare(share);
          }}
        />
      )}

      {searchOpen && (
        <SearchPalette
          data={data}
          onClose={() => setSearchOpen(false)}
          onOpenProject={openProject}
          onOpenTrack={openTrack}
          onPlayTrack={(id) => player.playTrack(id, [id])}
          onOpenFolder={openFolder}
          onUpload={() => setUploadModal({ key: Date.now() })}
          onRecord={() => setRecordModal({})}
          onNewProject={() => openNewProject(null)}
          onOpenShares={() => navigate('shares')}
        />
      )}

      {confirm && (
        <Modal
          title={confirm.title}
          onClose={() => {
            if (!confirmBusy) setConfirm(null);
          }}
          size="sm"
          footer={
            <>
              <span />
              <div className="modal-foot-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)} disabled={confirmBusy}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={cn('btn', confirm.tone === 'danger' ? 'btn-danger-solid' : 'btn-primary')}
                  onClick={() => void executeConfirm()}
                  disabled={confirmBusy}
                >
                  {confirmBusy ? <Loader2 size={16} className="spin" /> : null}
                  {confirm.confirmLabel}
                </button>
              </div>
            </>
          }
        >
          <div className="confirm-body">
            <span className={cn('confirm-icon', confirm.tone === 'danger' && 'is-danger')}>
              <AlertCircle size={21} />
            </span>
            <p className="confirm-message">{confirm.message}</p>
          </div>
        </Modal>
      )}

      {dragOverlay && (
        <div className="drop-veil" aria-hidden="true">
          <div className="drop-veil-card">
            <span className="drop-veil-icon">
              <Upload size={26} />
            </span>
            <strong>Drop to add music</strong>
            <p>We&apos;ll read the waveform and show a preview before anything uploads.</p>
          </div>
        </div>
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={cn('toast', `toast-${toast.tone}`)}>
            <i className="toast-dot" />
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
