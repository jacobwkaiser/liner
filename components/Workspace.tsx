'use client';

import { AlertCircle, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiAction, apiDemo, apiLibrary, apiProfile, errorMessage } from '@/lib/client';
import { copyToClipboard } from '@/lib/clipboard';
import { cn, tracksForProject } from '@/lib/format';
import { openLooks } from '@/lib/customize';
import { browserSupabase } from '@/lib/supabase/browser';
import type { Account, LibraryData, SharePublic, Track } from '@/lib/types';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import type { ToastTone, View } from '@/lib/views';
import { Modal } from './Modal';
import { Onboarding, type AccountNotice } from './Onboarding';
import { Player } from './Player';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import type { ProjectFormValues } from './modals/ProjectModal';
import { SocialView } from './views/SocialView';
import { LogoSpinner } from './Logo';
import { PortalNav } from './PortalNav';
import { PageSky } from './views/SpaceBackdrop';
import { StageView } from './views/StageView';
import { LibraryView } from './views/LibraryView';
import { ProjectDetail } from './views/ProjectDetail';
import { TrackDetail } from './views/TrackDetail';
import { SharesView } from './views/SharesView';
import { TrashView } from './views/TrashView';

// Panels and dialogs load only when they are needed, so the first screen starts faster.
const TrackDrawer = dynamic(() => import('./TrackDrawer').then((m) => m.TrackDrawer), { ssr: false });
const ProjectModal = dynamic(() => import('./modals/ProjectModal').then((m) => m.ProjectModal), { ssr: false });
const RecordModal = dynamic(() => import('./modals/RecordModal').then((m) => m.RecordModal), { ssr: false });
const ProfileModal = dynamic(() => import('./modals/ProfileModal').then((m) => m.ProfileModal), { ssr: false });
const SearchPalette = dynamic(() => import('./modals/SearchPalette').then((m) => m.SearchPalette), { ssr: false });
const ShareModal = dynamic(() => import('./modals/ShareModal').then((m) => m.ShareModal), { ssr: false });
const UploadModal = dynamic(() => import('./modals/UploadModal').then((m) => m.UploadModal), { ssr: false });

export type ConfirmState = {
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
  const [entry, setEntry] = useState<'reveal' | 'tour' | 'ready'>('ready');
  const inStudio = !!data && !signedOut && notice !== 'reset' && entry === 'ready';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>('stage');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [drawerTrackId, setDrawerTrackId] = useState<string | null>(null);
  const [uploadModal, setUploadModal] = useState<{
    key: number;
    files?: File[];
    projectId?: string | null;
    folderId?: string | null;
  } | null>(null);
  const [recordModal, setRecordModal] = useState<{ projectId?: string | null } | null>(null);
  const [projectModal, setProjectModal] = useState<{ projectId?: string | null; defaultFolderId?: string | null } | null>(null);
  const [shareModal, setShareModal] = useState<{ targetType: 'project' | 'track'; targetId: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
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

  // Saves the look a moment after the last change, or right away when the page closes.
  const lookRef = useRef<{ patch: Record<string, unknown>; timer: number } | null>(null);
  const flushLook = useCallback((closing: boolean) => {
    const pending = lookRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    lookRef.current = null;
    void apiProfile(pending.patch, closing).catch(() => {
      if (!closing) notify('Your look could not be saved online. It is still saved in this browser.', 'error');
    });
  }, [notify]);
  useEffect(() => {
    const onHide = () => flushLook(true);
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [flushLook]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await apiLibrary();
      setSignedOut(!next);
      if (!next) return;
      openLooks(
        next.account.demo ? null : next.account.id,
        next.account.look,
        next.account.demo ? null : (patch) => {
          if (lookRef.current) window.clearTimeout(lookRef.current.timer);
          lookRef.current = {
            patch: { ...lookRef.current?.patch, ...patch },
            timer: window.setTimeout(() => flushLook(false), 1200),
          };
        },
      );
      if (!next.account.onboarded) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setEntry(reduce ? 'tour' : 'reveal');
      }
      setAccount(next.account);
      setData(next.library);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [flushLook]);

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
      void import('./modals/RecordModal');
      void import('./modals/ProjectModal');
      void import('./modals/ProfileModal');
      void import('./modals/ShareModal');
      void import('./modals/SearchPalette');
      void import('./views/CustomizePanel');
    }, 1500);
    return () => window.clearTimeout(id);
  }, [inStudio]);

  // Other people's songs from the social page. Kept here so they play on after you leave it.
  const [socialTracks, setSocialTracks] = useState<Track[]>([]);
  const tracks = useMemo(() => [...(data?.tracks ?? []), ...socialTracks], [data, socialTracks]);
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
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openProject = useCallback((id: string) => {
    setView('project');
    setProjectId(id);
    setTrackId(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Clicking a track opens its own page (the track menu). Track settings stay one click away
  // behind the three-dot button. Remember where it was opened from, so Back returns there.
  const navRef = useRef({ view, projectId });
  navRef.current = { view, projectId };
  const [trackFrom, setTrackFrom] = useState<{ view: View; projectId: string | null }>({ view: 'stage', projectId: null });
  const openTrack = useCallback((id: string) => {
    const from = navRef.current;
    if (from.view !== 'track') setTrackFrom({ view: from.view, projectId: from.projectId });
    setView('track');
    setTrackId(id);
    setProjectId(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Back from a track: return to where it was opened (your orbit, an album, the library...).
  const backFromTrack = useCallback(() => {
    if (trackFrom.view === 'project' && trackFrom.projectId) {
      openProject(trackFrom.projectId);
      return;
    }
    if (trackFrom.view === 'stage' || trackFrom.view === 'track' || trackFrom.view === 'project') {
      navigate(trackFrom.view === 'stage' ? 'stage' : 'library');
      return;
    }
    navigate(trackFrom.view);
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

  // Your own star rating for a track, from 1 to 5. 0 clears it.
  const setRating = useCallback(
    (trackId: string, rating: number) => {
      const message = rating > 0 ? `Rated ${rating} star${rating > 1 ? 's' : ''}` : 'Rating cleared';
      void runAction('setRating', { trackId, rating }, message);
    },
    [runAction],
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
            setView('library');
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
  const onTourChange = useCallback((active: boolean) => {
    setEntry(active ? 'tour' : 'ready');
    // Remember that the welcome tour was seen, so it never plays again on another device.
    if (!active && account && !account.onboarded) {
      setAccount({ ...account, onboarded: true });
      void apiProfile({ onboarded: true }).catch(() => undefined);
    }
  }, [account]);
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
  const addTrackFromStage = useCallback(() => setUploadModal({ key: Date.now() }), []);
  const openNewProject = useCallback((defaultFolderId?: string | null) => {
    setProjectModal({ defaultFolderId: defaultFolderId && defaultFolderId !== 'none' ? defaultFolderId : null });
  }, []);
  const newProjectFromHome = useCallback(() => openNewProject(null), [openNewProject]);
  const editProject = useCallback((pid: string) => setProjectModal({ projectId: pid }), []);
  const goSocial = useCallback(() => navigate('social'), [navigate]);
  const openTrash = useCallback(() => navigate('trash'), [navigate]);
  const openShareLinks = useCallback(() => navigate('shares'), [navigate]);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const openMobileNav = useCallback(() => setMobileNavOpen(true), []);
  const openSearchPalette = useCallback(() => setSearchOpen(true), []);
  const uploadForProject = useCallback(
    (pid?: string | null) => setUploadModal({ key: Date.now(), projectId: pid ?? null }),
    [],
  );
  const uploadForCurrentView = useCallback(
    () => setUploadModal({ key: Date.now(), projectId: view === 'project' ? projectId : null }),
    [view, projectId],
  );
  const recordForCurrentView = useCallback(
    () => setRecordModal({ projectId: view === 'project' ? projectId : null }),
    [view, projectId],
  );
  const playProject = useCallback(
    (pid: string, list?: Track[]) => {
      if (!data) return;
      const project = data.projects.find((p) => p.id === pid && !p.deletedAt);
      const projectTracks = list ?? (project ? tracksForProject(data.tracks, project.id) : []);
      if (projectTracks[0]) playTrack(projectTracks[0].id, projectTracks.map((t) => t.id));
    },
    [data, playTrack],
  );
  const backToProjects = useCallback(() => {
    setProjectId(null);
    setView('library');
  }, []);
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
      <div className="stage entry-loading" role="status" aria-label="Opening orbit">
        <LogoSpinner />
      </div>
    );
  }

  if (signedOut || (data && notice === 'reset')) {
    return (
      <Onboarding
        arriving={false}
        notice={notice}
        onEnter={async () => {
          setNotice(null);
          await load();
        }}
        onFinish={() => undefined}
      />
    );
  }

  if (!data) {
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
  const activeTrack = trackId ? data.tracks.find((t) => t.id === trackId && !t.deletedAt) ?? null : null;
  const activeTrackProject = activeTrack?.projectId
    ? activeProjects.find((p) => p.id === activeTrack.projectId) ?? null
    : null;
  // The track page is a full screen on the night sky, like the home screen: no sidebar or top bar.
  const isTrackPage = view === 'track' && !!activeTrack;
  const isNightPage = view === 'stage' || view === 'social' || isTrackPage;
  // Where the track page's back button leads, and what it says.
  let trackBackLabel = 'Your orbit';
  if (trackFrom.view === 'project') trackBackLabel = activeTrackProject?.title ?? 'Library';
  else if (trackFrom.view === 'library') trackBackLabel = 'Library';
  else if (trackFrom.view === 'social') trackBackLabel = 'Social';
  else if (trackFrom.view === 'shares') trackBackLabel = 'Shared';
  else if (trackFrom.view === 'trash') trackBackLabel = 'Trash';
  const drawerTrack = drawerTrackId ? data.tracks.find((t) => t.id === drawerTrackId && !t.deletedAt) ?? null : null;

  let sectionLabel = 'Library';
  if (view === 'project') sectionLabel = activeProject?.title ?? 'Project';
  else if (view === 'track') sectionLabel = activeTrack?.title ?? 'Track';
  else if (view === 'shares') sectionLabel = 'Shared';
  else if (view === 'trash') sectionLabel = 'Trash';

  const libraryNode = (
    <LibraryView
        data={data}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onPlayTrack={handlePlayTrack}
        onTogglePinTrack={togglePinTrack}
        onTogglePinProject={togglePinProject}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onShareTrack={shareTrack}
        onUpload={addTrackFromStage}
        onOpenTrash={openTrash}
        onOpenProject={openProject}
        onPlayProject={playProject}
        onShareProject={shareProject}
        onEditProject={editProject}
        onNewProject={newProjectFromHome}
      />
  );

  let viewNode: React.ReactNode;
  if (view === 'stage') {
    viewNode = (
      <StageView
        data={data}
        arriving={entry === 'reveal'}
        touring={entry === 'tour'}
        onTourChange={onTourChange}
        onLogOut={onLogOut}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        playingTrack={player.currentTrack}
        getPlayTime={player.getTime}
        onAddTrack={addTrackFromStage}
        onOpenSocial={goSocial}
        onOpenTrack={openTrack}
        onPlayTrack={handlePlayTrack}
        onEditProfile={openProfile}
      />
    );
  } else if (view === 'social') {
    viewNode = (
      <SocialView
        data={data}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onPlayTrack={handlePlayTrack}
        onTracks={setSocialTracks}
        onLibraryChange={setData}
        onNavigate={navigate}
        onOpenTrack={openTrack}
        onAddTrack={addTrackFromStage}
        onEditProfile={openProfile}
        onLogOut={onLogOut}
        onConfirm={setConfirm}
        onNotify={notify}
      />
    );
  } else if (view === 'project' && activeProject) {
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
        onSetRating={setRating}
        onTogglePin={togglePinTrack}
        onEditProfile={openProfile}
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
        onGoProjects={() => navigate('library')}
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
    <div className={cn('app-shell', isNightPage && 'has-stage')}>
      {entry === 'reveal' && (
        <Onboarding arriving notice={null} onEnter={load} onFinish={() => setEntry('tour')} />
      )}
      {!isNightPage && <PageSky />}
      {!isNightPage && <Sidebar
        data={data}
        view={view}
        open={mobileNavOpen}
        onNavigate={navigate}
        onOpenProject={openProject}
        onClose={closeMobileNav}
      />}
      {mobileNavOpen && !isNightPage && (
        <button
          type="button"
          className="sidebar-scrim"
          onClick={closeMobileNav}
          aria-label="Close navigation"
        />
      )}

      {isNightPage && viewNode}

      {!isNightPage && <div className="app-main">
        <div className="portal-head">
          <PortalNav current="library" onNavigate={navigate} onEditProfile={openProfile} onLogOut={onLogOut} />
        </div>
        <Topbar
          sectionLabel={sectionLabel}
          onMenu={openMobileNav}
          onOpenSearch={openSearchPalette}
          onUpload={uploadForCurrentView}
          onRecord={recordForCurrentView}
        />
        <main className="app-content">
          <div
            className="view-stage"
            key={
              view === 'project'
                ? `project-${activeProject?.id ?? 'none'}`
                : view === 'track'
                  ? `track-${activeTrack?.id ?? 'none'}`
                  : view
            }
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
        onSetRating={setRating}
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

      {searchOpen && (
        <SearchPalette
          data={data}
          onClose={() => setSearchOpen(false)}
          onOpenProject={openProject}
          onOpenTrack={openTrack}
          onPlayTrack={(id) => player.playTrack(id, [id])}
          onOpenFolder={() => navigate('library')}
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
