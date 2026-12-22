'use client';

import { AlertCircle, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiAction, apiLibrary, errorMessage } from '@/lib/client';
import { copyToClipboard } from '@/lib/clipboard';
import { FRIENDS, FRIEND_TRACKS } from '@/lib/friends';
import { cn, projectDiscCount, tracksForProject } from '@/lib/format';
import { readProfiles, saveProfiles, type Profile, type Profiles } from '@/lib/profiles';
import { libraryStats } from '@/lib/unlocks';
import type { Folder, LibraryData, SharePublic, Track } from '@/lib/types';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import type { ToastTone, View } from '@/lib/views';
import { Modal } from './Modal';
import { Onboarding } from './Onboarding';
import { Player } from './Player';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import type { ProjectFormValues } from './modals/ProjectModal';
import { ActivityView } from './views/ActivityView';
import { HomeView } from './views/HomeView';
import { StageView } from './views/StageView';
import { LibraryView } from './views/LibraryView';
import { ProjectDetail } from './views/ProjectDetail';
import { TrackDetail } from './views/TrackDetail';
import { SharesView } from './views/SharesView';
import { TrashView } from './views/TrashView';

// Panels and dialogs load only when they are needed, so the first screen starts faster.
const TrackDrawer = dynamic(() => import('./TrackDrawer').then((m) => m.TrackDrawer), { ssr: false });
const FolderModal = dynamic(() => import('./modals/FolderModal').then((m) => m.FolderModal), { ssr: false });
const ProjectModal = dynamic(() => import('./modals/ProjectModal').then((m) => m.ProjectModal), { ssr: false });
const RecordModal = dynamic(() => import('./modals/RecordModal').then((m) => m.RecordModal), { ssr: false });
const ProfileModal = dynamic(() => import('./modals/ProfileModal').then((m) => m.ProfileModal), { ssr: false });
const SearchPalette = dynamic(() => import('./modals/SearchPalette').then((m) => m.SearchPalette), { ssr: false });
const ShareModal = dynamic(() => import('./modals/ShareModal').then((m) => m.ShareModal), { ssr: false });
const UploadModal = dynamic(() => import('./modals/UploadModal').then((m) => m.UploadModal), { ssr: false });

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
  const [trackId, setTrackId] = useState<string | null>(null);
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

  // Warm the chunks for the panels and dialogs in the background after the first screen is up,
  // so they still open right away the first time you use them.
  useEffect(() => {
    if (!inStudio) return;
    const id = window.setTimeout(() => {
      void import('./TrackDrawer');
      void import('./modals/UploadModal');
      void import('./modals/RecordModal');
      void import('./modals/ProjectModal');
      void import('./modals/FolderModal');
      void import('./modals/ProfileModal');
      void import('./modals/ShareModal');
      void import('./modals/SearchPalette');
      void import('./views/CustomizePanel');
    }, 1500);
    return () => window.clearTimeout(id);
  }, [inStudio]);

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
    setTrackId(null);
    setFolderFilter(null);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openFolder = useCallback((folderId: string) => {
    setView('projects');
    setProjectId(null);
    setTrackId(null);
    setFolderFilter(folderId);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openProject = useCallback((id: string) => {
    setView('project');
    setProjectId(id);
    setTrackId(null);
    setFolderFilter(null);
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
    setFolderFilter(null);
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
    (values: { name: string; handle: string; email: string; avatar?: string; flair?: string; fx?: string }): string | null => {
      if (!profiles || !profile) return 'Could not save your profile.';
      const name = values.name.trim();
      const email = values.email.trim();
      const handle = values.handle.trim().replace(/^@+/, '').toLowerCase();
      if (!name) return 'Add your name.';
      if (!/^[a-z0-9._-]{2,24}$/.test(handle)) {
        return 'Use 2 to 24 letters, numbers, dots, dashes or underscores for your handle.';
      }
      if (!email || !email.includes('@')) return 'Add a valid email.';
      if (profiles.saved.some((p) => p.handle !== profile.handle && p.handle === handle)) {
        return 'That handle is already used in this browser.';
      }
      const saved: Profile = { name, handle, email };
      if (values.avatar && values.avatar.startsWith('data:image/')) saved.avatar = values.avatar;
      if (values.flair && values.flair !== 'none') saved.flair = values.flair;
      if (values.fx && values.fx !== 'none') saved.fx = values.fx;
      const next: Profiles = {
        saved: profiles.saved.map((p) => (p.handle === profile.handle ? saved : p)),
        active: handle,
      };
      if (!saveProfiles(next)) return 'Could not save your profile in this browser.';
      setProfiles(next);
      notify('Profile saved', 'success');
      return null;
    },
    [profiles, profile, notify],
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

  // Spend star points to unlock a locked look early.
  const buyUnlock = useCallback(
    (milestoneId: string) => {
      void runAction('buyUnlock', { milestoneId }, 'Unlocked with star points');
    },
    [runAction],
  );

  // Spend star points on a star shop effect.
  const buyStarItem = useCallback(
    (itemId: string) => {
      void runAction('buyStarItem', { itemId }, 'Unlocked from the star shop');
    },
    [runAction],
  );

  // Save a cover flair for one song or one album.
  const setFlair = useCallback(
    (targetType: 'track' | 'project', id: string, flair: string) => {
      void runAction('setFlair', { targetType, id, flair }, flair === 'none' ? 'Flair removed' : 'Flair updated');
    },
    [runAction],
  );

  // Send a friend a flair and/or reward with star points.
  const giftFriend = useCallback(
    (friendId: string, gift: { flair?: string; fx?: string }) => {
      const friend = FRIENDS.find((f) => f.id === friendId);
      void runAction('giftFlair', { friendId, ...gift }, friend ? `Gift sent to ${friend.name}` : 'Gift sent');
    },
    [runAction],
  );

  // Admin menu: testing goodies that fill in stats or unlock looks.
  const adminAction = useCallback(
    (mode: string) => {
      const notes: Record<string, string> = {
        points: 'Added 1,000 star points',
        plays: 'Plays and listeners added',
        max: 'Every song maxed out',
        unlock: 'Every look unlocked',
      };
      void runAction('admin', { mode }, notes[mode] ?? 'Done');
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
        setTrackId(null);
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

  // Stable callbacks for the views. The player ticks a few times a second while music plays;
  // these keep the memoized views from re-rendering when nothing on screen changed.
  const onTourChange = useCallback((active: boolean) => setEntry(active ? 'tour' : 'ready'), []);
  const onLogOut = useCallback(() => {
    if (!profiles) return;
    if (!saveProfiles({ ...profiles, active: null }) && readProfiles().active) {
      notify('Could not save your logout in this browser.', 'error');
      return;
    }
    window.location.reload();
  }, [profiles, notify]);
  const addTrackFromStage = useCallback(() => setUploadModal({ key: Date.now() }), []);
  const openRecordModal = useCallback(() => setRecordModal({}), []);
  const openNewProject = useCallback((defaultFolderId?: string | null) => {
    setProjectModal({ defaultFolderId: defaultFolderId && defaultFolderId !== 'none' ? defaultFolderId : null });
  }, []);
  const newProjectFromHome = useCallback(() => openNewProject(null), [openNewProject]);
  const editProject = useCallback((pid: string) => setProjectModal({ projectId: pid }), []);
  const goLibrary = useCallback(() => navigate('library'), [navigate]);
  const openShareLinks = useCallback(() => navigate('shares'), [navigate]);
  const openNewFolder = useCallback(() => setFolderModal({}), []);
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
    setView('projects');
  }, []);
  const uploadToProject = useCallback(
    (discNumber?: number) => {
      if (!projectId || !data) return;
      const project = data.projects.find((p) => p.id === projectId && !p.deletedAt);
      setUploadModal({ key: Date.now(), projectId, folderId: project?.folderId ?? null, discNumber });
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
  const addDiscToActiveProject = useCallback(async () => {
    if (!projectId || !data) return null;
    const project = data.projects.find((p) => p.id === projectId && !p.deletedAt);
    const nextDisc = project ? projectDiscCount(project, data.tracks) + 1 : 1;
    return runAction('addDisc', { projectId }, `Disc ${nextDisc} added`);
  }, [data, projectId, runAction]);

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
  const activeTrack = trackId ? data.tracks.find((t) => t.id === trackId && !t.deletedAt) ?? null : null;
  const activeTrackProject = activeTrack?.projectId
    ? activeProjects.find((p) => p.id === activeTrack.projectId) ?? null
    : null;
  const activeFolder = folderFilter && folderFilter !== 'none' ? data.folders.find((f) => f.id === folderFilter) ?? null : null;
  // The track page is a full screen on the night sky, like the home screen: no sidebar or top bar.
  const isTrackPage = view === 'track' && !!activeTrack;
  // Where the track page's back button leads, and what it says.
  let trackBackLabel = 'Your orbit';
  if (trackFrom.view === 'project') trackBackLabel = activeTrackProject?.title ?? 'Library';
  else if (trackFrom.view === 'library' || trackFrom.view === 'starred' || trackFrom.view === 'projects') trackBackLabel = 'Library';
  else if (trackFrom.view === 'home') trackBackLabel = 'Home';
  else if (trackFrom.view === 'activity') trackBackLabel = 'Activity';
  else if (trackFrom.view === 'shares') trackBackLabel = 'Shared';
  else if (trackFrom.view === 'trash') trackBackLabel = 'Trash';
  const drawerTrack = drawerTrackId ? data.tracks.find((t) => t.id === drawerTrackId && !t.deletedAt) ?? null : null;
  const unreadCount = data.activity.filter((a) => !a.read).length;

  let sectionLabel = 'Home';
  if (view === 'library') sectionLabel = 'Library';
  else if (view === 'projects') sectionLabel = 'Library';
  else if (view === 'project') sectionLabel = activeProject?.title ?? 'Project';
  else if (view === 'track') sectionLabel = activeTrack?.title ?? 'Track';
  else if (view === 'activity') sectionLabel = 'Activity';
  else if (view === 'starred') sectionLabel = 'Starred';
  else if (view === 'shares') sectionLabel = 'Shared';
  else if (view === 'trash') sectionLabel = 'Trash';

  const libraryNode = (
    <LibraryView
        mode={view === 'starred' ? 'starred' : 'library'}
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
        onRecord={openRecordModal}
        onGoLibrary={goLibrary}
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
        onAddTrack={addTrackFromStage}
        onOpenTrack={openTrack}
        onPlayTrack={handlePlayTrack}
        onEditProfile={openProfile}
        onGift={giftFriend}
        onBuyUnlock={buyUnlock}
        onBuyStar={buyStarItem}
        onAdmin={adminAction}
        onResetDemo={requestResetDemo}
      />
    );
  } else if (view === 'home') {
    viewNode = (
      <HomeView
        data={data}
        currentId={player.currentId}
        isPlaying={player.isPlaying}
        onPlayTrack={handlePlayTrack}
        onTogglePinTrack={togglePinTrack}
        onTogglePinProject={togglePinProject}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onShareTrack={shareTrack}
        onShareProject={shareProject}
        onOpenProject={openProject}
        onNavigate={navigate}
        onUpload={uploadForProject}
        onCreateProject={newProjectFromHome}
        onRecord={openRecordModal}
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
        onAddDisc={addDiscToActiveProject}
        onEditProject={editActiveProject}
        onDeleteProject={deleteActiveProject}
        onOpenShareLinks={openShareLinks}
        onSetFlair={setFlair}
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
        onSetFlair={setFlair}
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
    <div className={cn('app-shell', (view === 'stage' || isTrackPage) && 'has-stage')}>
      {(!profile || entry === 'reveal') && (
        <Onboarding
          saved={profiles.saved}
          demo={library.user}
          arriving={entry === 'reveal'}
          onEnter={enter}
          onFinish={() => setEntry('tour')}
        />
      )}
      {view !== 'stage' && !isTrackPage && <Sidebar
        data={data}
        view={view}
        folderFilter={folderFilter}
        open={mobileNavOpen}
        onNavigate={navigate}
        onOpenProject={openProject}
        onOpenFolder={openFolder}
        onNewFolder={openNewFolder}
        onUpload={uploadForCurrentView}
        onOpenShareLinks={openShareLinks}
        onResetDemo={requestResetDemo}
        onClose={closeMobileNav}
      />}
      {mobileNavOpen && view !== 'stage' && !isTrackPage && (
        <button
          type="button"
          className="sidebar-scrim"
          onClick={closeMobileNav}
          aria-label="Close navigation"
        />
      )}

      {view === 'stage' && profile && viewNode}
      {isTrackPage && profile && viewNode}

      {view !== 'stage' && !isTrackPage && <div className="app-main">
        <Topbar
          sectionLabel={sectionLabel}
          unreadCount={unreadCount}
          onMenu={openMobileNav}
          onOpenSearch={openSearchPalette}
          onUpload={uploadForCurrentView}
          onRecord={recordForCurrentView}
          onOpenActivity={() => navigate('activity')}
        />
        <main className="app-content">
          <div
            className="view-stage"
            key={
              view === 'project'
                ? `project-${activeProject?.id ?? 'none'}`
                : view === 'track'
                  ? `track-${activeTrack?.id ?? 'none'}`
                  : view === 'projects'
                    ? `projects-${folderFilter ?? 'all'}`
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

      {profileOpen && profile && (
        <ProfileModal
          profile={profile}
          stats={libraryStats(data)}
          onClose={() => setProfileOpen(false)}
          onSave={saveProfile}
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
