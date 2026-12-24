'use client';

import { AlertCircle, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiAction, apiDemo, apiLibrary, apiProfile, errorMessage } from '@/lib/client';
import { copyToClipboard } from '@/lib/clipboard';
import { cn } from '@/lib/format';
import { browserSupabase } from '@/lib/supabase/browser';
import type { Account, LibraryData, SharePublic, Track } from '@/lib/types';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import type { ToastTone, View } from '@/lib/views';
import { Modal } from './Modal';
import { Onboarding, type AccountNotice } from './Onboarding';
import { Player } from './Player';
import type { ProjectFormValues } from './modals/ProjectModal';
import { LogoSpinner } from './Logo';
import { PortalNav } from './PortalNav';
import { PageSky } from './views/SpaceBackdrop';
import { MusicView } from './views/MusicView';
import { ProjectDetail } from './views/ProjectDetail';
import { TrackDetail } from './views/TrackDetail';
import { SharesView } from './views/SharesView';
import { TrashView } from './views/TrashView';

// Panels and dialogs load only when they are needed, so the first screen starts faster.
const TrackDrawer = dynamic(() => import('./TrackDrawer').then((m) => m.TrackDrawer), { ssr: false });
const ProjectModal = dynamic(() => import('./modals/ProjectModal').then((m) => m.ProjectModal), { ssr: false });
const ProfileModal = dynamic(() => import('./modals/ProfileModal').then((m) => m.ProfileModal), { ssr: false });
const ShareModal = dynamic(() => import('./modals/ShareModal').then((m) => m.ShareModal), { ssr: false });
const UploadModal = dynamic(() => import('./modals/UploadModal').then((m) => m.UploadModal), { ssr: false });

/** Anything open on top of the page. Shortcuts and dropped files wait until it closes. */
const OVERLAYS = '.modal-overlay, .np-overlay, .track-drawer';

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'default';
  action: () => Promise<void> | void;
};

type ToastItem = { id: string; message: string; tone: ToastTone };

export default function Workspace() {
  const [data, setData] = useState<LibraryData | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  // Set when someone arrives from an account email: to pick a new password, or with a bad link.
  const [notice, setNotice] = useState<AccountNotice>(null);
  const inStudio = !!data && !signedOut && notice !== 'reset';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>('music');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [drawerTrackId, setDrawerTrackId] = useState<string | null>(null);
  const [uploadModal, setUploadModal] = useState<{
    key: number;
    files?: File[];
    projectId?: string | null;
    folderId?: string | null;
  } | null>(null);
  const [projectModal, setProjectModal] = useState<{ projectId?: string | null; defaultFolderId?: string | null } | null>(null);
  const [shareModal, setShareModal] = useState<{ targetType: 'project' | 'track'; targetId: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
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
    setLoadError(null);
    try {
      const next = await apiLibrary();
      setSignedOut(!next);
      if (!next) return;
      setAccount(next.account);
      setData(next.library);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const arrived = new URLSearchParams(window.location.search).get('account');
    if (arrived === 'reset' || arrived === 'link') setNotice(arrived);
    if (arrived) window.history.replaceState(null, '', '/');
    void load();
  }, [load]);

  // Warm the chunks for the panels and dialogs in the background after the first screen is up,
  // so they still open right away the first time you use them.
  useEffect(() => {
    if (!inStudio) return;
    const id = window.setTimeout(() => {
      void import('./TrackDrawer');
      void import('./modals/UploadModal');
      void import('./modals/ProjectModal');
      void import('./modals/ProfileModal');
      void import('./modals/ShareModal');
    }, 1500);
    return () => window.clearTimeout(id);
  }, [inStudio]);

  const tracks = useMemo(() => data?.tracks ?? [], [data]);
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
    setTrackId(null);
    window.scrollTo({ top: 0 });
  }, []);

  const openProject = useCallback((id: string) => {
    setView('project');
    setProjectId(id);
    setTrackId(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  // Clicking a track opens its own page (the track menu). Track settings stay one click away
  // behind the three-dot button. Remember where it was opened from, so Back returns there.
  const navRef = useRef({ view, projectId });
  navRef.current = { view, projectId };
  const [trackFrom, setTrackFrom] = useState<{ view: View; projectId: string | null }>({ view: 'music', projectId: null });
  const openTrack = useCallback((id: string) => {
    const from = navRef.current;
    if (from.view !== 'track') setTrackFrom({ view: from.view, projectId: from.projectId });
    setView('track');
    setTrackId(id);
    setProjectId(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  // Back from a track: return to where it was opened (a project, your music, shared links).
  const backFromTrack = useCallback(() => {
    if (trackFrom.view === 'project' && trackFrom.projectId) openProject(trackFrom.projectId);
    else navigate(trackFrom.view);
  }, [trackFrom, navigate, openProject]);

  const openTrackSettings = useCallback((id: string) => {
    setDrawerTrackId(id);
  }, []);

  const openProfile = useCallback(() => setProfileOpen(true), []);

  const playTrack = player.playTrack;
  const handlePlayTrack = useCallback(
    (trackId: string, queueIds: string[]) => {
      playTrack(trackId, queueIds);
    },
    [playTrack],
  );

  // Save an edited profile. Returns an error message, or null when it is saved.
  const saveProfile = useCallback(
    async (values: { name: string; handle: string; avatar?: string }): Promise<string | null> => {
      try {
        setData(await apiProfile({ ...values, avatar: values.avatar ?? null }));
        notify('Profile saved', 'success');
        return null;
      } catch (err) {
        return errorMessage(err);
      }
    },
    [notify],
  );

  // Pinning keeps a track or project at the top of lists. It never changes the item itself.
  const togglePinTrack = useCallback(
    (trackId: string) => {
      if (!data) return;
      const track = data.tracks.find((t) => t.id === trackId);
      void runAction('togglePinTrack', { trackId }, track?.pinned ? 'Unpinned' : 'Pinned to the top');
    },
    [data, runAction],
  );

  const togglePinProject = useCallback(
    (projectId: string) => {
      if (!data) return;
      const project = data.projects.find((p) => p.id === projectId);
      void runAction('togglePinProject', { projectId }, project?.pinned ? 'Unpinned' : 'Pinned to the top');
    },
    [data, runAction],
  );

  const shareTrack = useCallback((trackId: string) => {
    setShareModal({ targetType: 'track', targetId: trackId });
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
        message: 'Anyone who opens the link will see that it is no longer available. Your music stays safe.',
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
        message: 'It will leave your music and any share links. You can restore it from Trash whenever you like.',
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
        message: 'The project is removed for good. Its tracks stay in your music as singles, and its share link stops working.',
        confirmLabel: 'Delete project',
        tone: 'danger',
        action: async () => {
          const next = await runAction('deleteProject', { projectId: id }, 'Project deleted');
          if (next) {
            setProjectId(null);
            setView('music');
          }
        },
      });
    },
    [data, runAction],
  );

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

  // Stable callbacks for the views. The player ticks a few times a second while music plays;
  // these keep the memoized views from re-rendering when nothing on screen changed.
  const onLogOut = useCallback(async () => {
    try {
      if (account && !account.demo) {
        const { error } = await browserSupabase().auth.signOut({ scope: 'local' });
        if (error) throw error;
      }
      await apiDemo(false);
      window.location.assign('/');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  }, [account, notify]);
  const addMusic = useCallback(() => setUploadModal({ key: Date.now() }), []);
  const newProject = useCallback(() => setProjectModal({}), []);
  const openShareLinks = useCallback(() => navigate('shares'), [navigate]);
  const uploadForProject = useCallback(
    (pid?: string | null) => setUploadModal({ key: Date.now(), projectId: pid ?? null }),
    [],
  );
  const backToProjects = useCallback(() => {
    navigate('music');
  }, [navigate]);
  const uploadToProject = useCallback(
    () => {
      if (!projectId || !data) return;
      const project = data.projects.find((p) => p.id === projectId && !p.deletedAt);
      setUploadModal({ key: Date.now(), projectId, folderId: project?.folderId ?? null });
    },
    [data, projectId],
  );
  const shareActiveProject = useCallback(() => {
    if (projectId) setShareModal({ targetType: 'project', targetId: projectId });
  }, [projectId]);
  const editActiveProject = useCallback(() => {
    if (projectId) setProjectModal({ projectId });
  }, [projectId]);
  const deleteActiveProject = useCallback(() => {
    if (projectId) requestDeleteProject(projectId);
  }, [projectId, requestDeleteProject]);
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

  // Keyboard shortcuts: ⌘K / Ctrl+K goes to search, space toggles playback when nothing is focused.
  useEffect(() => {
    if (!inStudio) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (document.querySelector(OVERLAYS)) return;
        navigate('music');
        requestAnimationFrame(() => document.getElementById('music-search')?.focus());
        return;
      }
      if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, a, [role="button"], [role="slider"], [contenteditable="true"]')) {
        return;
      }
      if (document.querySelector(OVERLAYS)) return;
      if (!player.currentTrack) return;
      e.preventDefault();
      player.togglePlay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player, inStudio, navigate]);

  // Drop audio files anywhere in the app to open the upload preview.
  useEffect(() => {
    if (!inStudio) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const overlayOpen = () => Boolean(document.querySelector(OVERLAYS));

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
  }, [view, projectId, inStudio]);

  if (loading) {
    return (
      <div className="entry-loading" role="status" aria-label="Opening orbit">
        <LogoSpinner />
      </div>
    );
  }

  if (signedOut || (data && notice === 'reset')) {
    return (
      <Onboarding
        notice={notice}
        onEnter={async () => {
          setNotice(null);
          await load();
        }}
      />
    );
  }

  if (!data) {
    return (
      <div className="boot-screen">
        <span className="boot-error-icon">
          <AlertCircle size={26} />
        </span>
        <h1>Could not open your music.</h1>
        <p>{loadError || 'Your music could not be loaded. Try again.'}</p>
        <button type="button" className="btn btn-primary" onClick={() => void load()}>
          <RefreshCw size={16} /> Try again
        </button>
      </div>
    );
  }

  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const activeProject = projectId ? activeProjects.find((p) => p.id === projectId) ?? null : null;
  const activeTrack = trackId ? data.tracks.find((t) => t.id === trackId && !t.deletedAt) ?? null : null;
  const activeTrackProject = activeTrack?.projectId
    ? activeProjects.find((p) => p.id === activeTrack.projectId) ?? null
    : null;
  // Where the track page's back button leads, and what it says.
  const backLabels: Partial<Record<View, string>> = { shares: 'Shared Links', trash: 'Trash', project: activeTrackProject?.title };
  const trackBackLabel = backLabels[trackFrom.view] ?? 'My Music';
  const drawerTrack = drawerTrackId ? data.tracks.find((t) => t.id === drawerTrackId && !t.deletedAt) ?? null : null;

  let viewNode: React.ReactNode;
  if (view === 'project' && activeProject) {
    viewNode = (
      <ProjectDetail
        data={data}
        project={activeProject}
        folder={activeProject.folderId ? data.folders.find((f) => f.id === activeProject.folderId) ?? null : null}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onBack={backToProjects}
        onPlayTrack={handlePlayTrack}
        onTogglePinTrack={togglePinTrack}
        onTogglePinProject={() => togglePinProject(activeProject.id)}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onShareTrack={shareTrack}
        onShareProject={shareActiveProject}
        onUpload={uploadToProject}
        onEditProject={editActiveProject}
        onDeleteProject={deleteActiveProject}
        onOpenShareLinks={openShareLinks}
      />
    );
  } else if (view === 'track' && activeTrack) {
    viewNode = (
      <TrackDetail
        data={data}
        track={activeTrack}
        project={activeTrackProject}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        backLabel={trackBackLabel}
        onBack={backFromTrack}
        onPlayTrack={handlePlayTrack}
        onTogglePin={togglePinTrack}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onShareTrack={shareTrack}
        onOpenProject={openProject}
        onAddTracks={uploadForProject}
      />
    );
  } else if (view === 'shares') {
    viewNode = (
      <SharesView
        data={data}
        onCopy={(text, message) => void copyText(text, message)}
        onOpenSettings={(targetType, targetId) => setShareModal({ targetType, targetId })}
        onUpdateShare={(share, patch, message) => {
          void runAction('updateShare', { shareId: share.id, patch }, message);
        }}
        onDeleteShare={requestDeleteShare}
        onGoProjects={() => navigate('music')}
      />
    );
  } else if (view === 'trash') {
    viewNode = (
      <TrashView
        data={data}
        onRestore={(id) => void runAction('restoreTrack', { trackId: id }, 'Track restored')}
        onPurge={requestPurgeTrack}
        onGoMusic={() => navigate('music')}
      />
    );
  } else {
    viewNode = (
      <MusicView
        data={data}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onPlayTrack={handlePlayTrack}
        onTogglePinTrack={togglePinTrack}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onShareTrack={shareTrack}
        onOpenProject={openProject}
        onAddMusic={addMusic}
        onNewProject={newProject}
      />
    );
  }

  return (
    <div className="app-shell">
      <PageSky look={account?.look} />
      <div className="app-main">
        <PortalNav
          view={view}
          trashCount={data.tracks.filter((t) => t.deletedAt).length}
          onNavigate={navigate}
          onEditProfile={openProfile}
          onLogOut={onLogOut}
        />
        <main className="app-content">
          <div className="view-stage" key={`${view}-${projectId ?? trackId ?? ''}`}>{viewNode}</div>
        </main>
      </div>

      {inStudio && <Player
        player={player}
        projects={activeProjects}
        expanded={playerOpen}
        onExpandedChange={setPlayerOpen}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onOpenProject={openProject}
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
          onClose={() => setUploadModal(null)}
          onComplete={(next, message) => {
            setData(next);
            notify(message, 'success');
            setUploadModal(null);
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

      {profileOpen && (
        <ProfileModal
          profile={data.user}
          onClose={() => setProfileOpen(false)}
          onSave={saveProfile}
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
