'use client';

import { AlertCircle, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiAction, apiDemo, apiLibrary, apiProfile, errorMessage } from '@/lib/client';
import { copyToClipboard } from '@/lib/clipboard';
import { cn } from '@/lib/format';
import { saveTour } from '@/lib/tour';
import { browserSupabase } from '@/lib/supabase/browser';
import * as groupsApi from '@/lib/groups';
import * as orbitApi from '@/lib/publicOrbit';
import type { GroupSong } from '@/lib/orbit/layout';
import type { Account, LibraryData, SharePublic, Track } from '@/lib/types';
import { useAudioPlayer } from '@/lib/useAudioPlayer';
import type { ToastTone, View } from '@/lib/views';
import { Modal } from './Modal';
import { Onboarding, type AccountNotice } from './Onboarding';
import { Player } from './Player';
import { GroupsView } from './groups/GroupsView';
import { useGroups } from './groups/useGroups';
import { useOrbit, usePlayCount } from './orbit/useOrbit';
import { PageTabs } from './PageTabs';
import type { ProjectFormValues } from './modals/ProjectModal';
import { Logo, LogoSpinner } from './Logo';
import { PortalNav } from './PortalNav';
import { arrive } from '@/lib/orbit/arrive';
import type { Scene } from '@/lib/orbit/scene';
import { PageSky } from './views/SpaceBackdrop';
import { MusicView } from './views/MusicView';
import { ProjectDetail } from './views/ProjectDetail';
import { TrackDetail } from './views/TrackDetail';
import { SharesView } from './views/SharesView';
import { TrashView } from './views/TrashView';

// Panels and dialogs load only when they are needed, so the first screen starts faster.
const GroupSpace = dynamic(() => import('./groups/GroupSpace').then((m) => m.GroupSpace), { ssr: false });
const OrbitSpace = dynamic(() => import('./orbit/OrbitSpace').then((m) => m.OrbitSpace), { ssr: false });
const ReportSongModal = dynamic(() => import('./orbit/OrbitModals').then((m) => m.ReportSongModal), { ssr: false });
const ReportsModal = dynamic(() => import('./orbit/OrbitModals').then((m) => m.ReportsModal), { ssr: false });
const GroupModals = {
  New: dynamic(() => import('./groups/GroupModals').then((m) => m.NewGroupModal), { ssr: false }),
  Join: dynamic(() => import('./groups/GroupModals').then((m) => m.JoinGroupModal), { ssr: false }),
  Leave: dynamic(() => import('./groups/GroupModals').then((m) => m.LeaveGroupModal), { ssr: false }),
  Manage: dynamic(() => import('./groups/GroupModals').then((m) => m.ManageGroupModal), { ssr: false }),
  Add: dynamic(() => import('./groups/GroupModals').then((m) => m.AddSongsModal), { ssr: false }),
};
const Tour = dynamic(() => import('./Tour').then((m) => m.Tour), { ssr: false });
const TrackDrawer = dynamic(() => import('./TrackDrawer').then((m) => m.TrackDrawer), { ssr: false });
const ProjectModal = dynamic(() => import('./modals/ProjectModal').then((m) => m.ProjectModal), { ssr: false });
const ProfileModal = dynamic(() => import('./modals/ProfileModal').then((m) => m.ProfileModal), { ssr: false });
const ShareModal = dynamic(() => import('./modals/ShareModal').then((m) => m.ShareModal), { ssr: false });
const UploadModal = dynamic(() => import('./modals/UploadModal').then((m) => m.UploadModal), { ssr: false });

/** An invite link waits here while someone signs up or logs in. */
const JOIN_KEY = 'orbit.join';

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

export default function Workspace({ start = 'music' }: { start?: View }) {
  const [data, setData] = useState<LibraryData | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  // Set when someone arrives from an account email: to pick a new password, or with a bad link.
  const [notice, setNotice] = useState<AccountNotice>(null);
  const inStudio = !!data && !signedOut && notice !== 'reset';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>(start);
  /** On the way to the orbit after pressing the logo. */
  const [arriving, setArriving] = useState(false);
  const scene = useRef<Scene | null>(null);
  // Set when a visitor in the orbit chooses to sign up or log in.
  const [entry, setEntry] = useState<'signup' | 'login' | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [drawerTrackId, setDrawerTrackId] = useState<string | null>(null);
  const [uploadModal, setUploadModal] = useState<{
    key: number;
    files?: File[];
    projectId?: string | null;
    folderId?: string | null;
    /** Puts the new songs in this group too. */
    groupId?: string;
    /** Offers the new songs to the public orbit afterwards. */
    forOrbit?: boolean;
  } | null>(null);
  const [projectModal, setProjectModal] = useState<{ projectId?: string | null; defaultFolderId?: string | null } | null>(null);
  const [shareModal, setShareModal] = useState<{ targetType: 'project' | 'track'; targetId: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dragOverlay, setDragOverlay] = useState(false);
  const [groupDialog, setGroupDialog] = useState<'new' | 'manage' | 'leave' | 'add' | null>(null);
  const [joinToken, setJoinToken] = useState<string | null>(null);
  const [joinPeek, setJoinPeek] = useState<groupsApi.GroupPeek | null>(null);
  const [orbitAdd, setOrbitAdd] = useState<{ picked: string[] } | null>(null);
  const [orbitDownload, setOrbitDownload] = useState(false);
  const [reporting, setReporting] = useState<GroupSong | null>(null);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [visiting, setVisiting] = useState(false);
  const [tourRun, setTourRun] = useState(0);
  const [goTo, setGoTo] = useState<{ id: string; n: number } | null>(null);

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
    const search = new URLSearchParams(window.location.search);
    const arrived = search.get('account'), join = search.get('join');
    if (arrived === 'reset' || arrived === 'link') setNotice(arrived);
    if (arrived || (join && groupsApi.GROUPS_ON)) window.history.replaceState(null, '', '/');
    if (groupsApi.GROUPS_ON) try {
      if (join) localStorage.setItem(JOIN_KEY, join);
      setJoinToken(join ?? localStorage.getItem(JOIN_KEY));
    } catch {
      setJoinToken(join);
    }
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

  const me = account?.id ?? '';
  const demo = !!account?.demo;
  const groups = useGroups(groupsApi.GROUPS_ON && inStudio && !demo, me, () => {
    notify('That group is gone, or you’re no longer in it.', 'error');
    setView('groups');
    setGroupDialog(null);
    groups.close();
    void groups.refreshList();
  });
  const inOrbit = view === 'orbit' && !loading && (inStudio || (signedOut && !entry && !notice));
  const orbit = useOrbit(inOrbit);
  // The player also knows the songs of the orbit and of any group you opened, so they keep playing wherever you go.
  const tracks = useMemo(() => {
    const own = data?.tracks ?? [], ids = new Set(own.map((t) => t.id));
    return [...own, ...[...orbit.tracks, ...groups.tracks].filter((t) => !ids.has(t.id) && ids.add(t.id))];
  }, [data, orbit.tracks, groups.tracks]);
  const player = useAudioPlayer(tracks);
  usePlayCount(player, orbit);
  // The orbit has its own address, for sharing and reloading. Nothing else does.
  useEffect(() => {
    if (loading) return;
    const wanted = view === 'orbit' ? '/orbit' : '/';
    if (window.location.pathname !== wanted) window.history.replaceState(null, '', wanted);
  }, [view, loading]);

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

  const { refreshList, close: closeGroup, open: openGroupById, refresh: refreshGroup } = groups;
  const navigate = useCallback((next: View) => {
    setView(next);
    setVisiting(false);
    setGoTo(null);
    closeGroup();
    if (next === 'groups') void refreshList();
    setProjectId(null);
    setTrackId(null);
    window.scrollTo({ top: 0 });
  }, [closeGroup, refreshList]);

  const openProject = useCallback((id: string) => {
    closeGroup();
    setView('project');
    setProjectId(id);
    setTrackId(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    window.scrollTo({ top: 0 });
  }, [closeGroup]);

  // Clicking a track opens its own page (the track menu). Track settings stay one click away
  // behind the three-dot button. Remember where it was opened from, so Back returns there.
  const navRef = useRef({ view, projectId });
  navRef.current = { view, projectId };
  const [trackFrom, setTrackFrom] = useState<{ view: View; projectId: string | null }>({ view: 'music', projectId: null });
  const openTrack = useCallback((id: string) => {
    const from = navRef.current;
    if (from.view !== 'track') setTrackFrom({ view: from.view === 'group' ? 'groups' : from.view, projectId: from.projectId });
    closeGroup();
    setView('track');
    setTrackId(id);
    setProjectId(null);
    setDrawerTrackId(null);
    setPlayerOpen(false);
    window.scrollTo({ top: 0 });
  }, [closeGroup]);

  // Back from a track: return to where it was opened (a project, your music, shared links).
  const backFromTrack = useCallback(() => {
    if (trackFrom.view === 'project' && trackFrom.projectId) openProject(trackFrom.projectId);
    else navigate(trackFrom.view);
  }, [trackFrom, navigate, openProject]);

  const enterGroup = useCallback((id: string, songId?: string) => {
    setView('group');
    setProjectId(null);
    setTrackId(null);
    setGoTo(songId ? { id: songId, n: Date.now() } : null);
    openGroupById(id).catch((err) => {
      notify(errorMessage(err), 'error');
      navigate('groups');
    });
  }, [openGroupById, navigate, notify]);

  // Someone followed an invite link. Ask before joining.
  const dropInvite = useCallback(() => {
    setJoinToken(null);
    setJoinPeek(null);
    try {
      localStorage.removeItem(JOIN_KEY);
    } catch {
      // Storage may be off.
    }
  }, []);
  useEffect(() => {
    if (!inStudio || demo || !joinToken) return;
    groupsApi.peekLink(joinToken).then((peek) => {
      if (peek && !peek.joined) return setJoinPeek(peek);
      dropInvite();
      if (peek) enterGroup(peek.id);
      else notify('That invite link no longer works. Ask for a new one.', 'error');
    }).catch((err) => notify(errorMessage(err), 'error'));
  }, [inStudio, demo, joinToken, dropInvite, enterGroup, notify]);

  const addToGroup = useCallback(async (groupId: string, trackIds: string[]) => {
    const added = await groupsApi.addGroupSongs(groupId, trackIds);
    await refreshGroup(groupId);
    notify(added === 1 ? 'A new disc joined the group' : `${added} new discs joined the group`, 'success');
  }, [refreshGroup, notify]);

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
        groupId: groups.openId ?? undefined,
        forOrbit: view === 'orbit',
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
  }, [view, projectId, inStudio, groups.openId]);

  const { drop: dropFromOrbit, refresh: refreshOrbit, add: showInOrbit } = orbit;
  const removeFromOrbit = (song: GroupSong) => {
    const own = song.memberId === me;
    setConfirm({
      title: own ? `Take “${song.title}” out of the orbit?` : `Take down “${song.title}”?`,
      message: own ? 'Nobody else can play it there any more. It stays in your music, and you can add it again later.' : 'It leaves the orbit for everyone and can’t be added again. You can put it back from Reports.',
      confirmLabel: own ? 'Take it out' : 'Take it down',
      tone: 'danger',
      action: async () => {
        await orbitApi.removeSong(song.id);
        dropFromOrbit(song.id);
        await refreshOrbit();
      },
    });
  };
  const goToOrbit = () => {
    if (view === 'orbit') return;
    if (!orbit.group) void refreshOrbit();
    void arrive({
      docked: !!player.currentTrack,
      swap: () => {
        scene.current = null;
        setArriving(true);
        navigate('orbit');
      },
      scene: () => scene.current,
      done: () => setArriving(false),
    });
  };
  /** The orbit fills the window, with or without an account. */
  const orbitNode = inOrbit && orbit.group && (
    <OrbitSpace
      group={orbit.group}
      total={orbit.total}
      me={me || null}
      admin={orbit.admin}
      reports={orbit.reports}
      player={player}
      goTo={goTo}
      docked={!visiting && !!player.currentTrack}
      onVisiting={setVisiting}
      onScene={(made) => { scene.current = made; }}
      onSearch={orbitApi.searchOrbit}
      onOpen={(song, from) => {
        if (from) showInOrbit({ songs: [song], people: from.people });
        setGoTo({ id: song.id, n: Date.now() });
      }}
      onAdd={() => {
        if (!inStudio) setEntry('signup');
        else if (demo) notify('Log in to a real account to add songs.');
        else {
          setOrbitDownload(false);
          setOrbitAdd({ picked: [] });
        }
      }}
      onReport={setReporting}
      onReports={() => setReportsOpen(true)}
      onRemove={removeFromOrbit}
      onDownload={(song, allowed) => {
        orbitApi.setDownload(song.id, allowed).then(refreshOrbit).catch((err) => notify(errorMessage(err), 'error'));
      }}
      tabs={inStudio ? <PageTabs view={view} trashCount={data.tracks.filter((t) => t.deletedAt).length} inviteCount={groups.list?.invites.length ?? 0} onNavigate={navigate} /> : (
        <nav className="orbit-account" aria-label="Account">
          <button type="button" className="btn" onClick={() => setEntry('signup')}>Sign Up</button>
          <button type="button" className="btn" onClick={() => setEntry('login')}>Log In</button>
        </nav>
      )}
    />
  );
  const reportModal = reporting && (
    <ReportSongModal
      song={reporting}
      onClose={() => setReporting(null)}
      onSent={() => {
        setReporting(null);
        notify('Thanks. We’ll take a look.', 'success');
      }}
    />
  );
  const audioNode = <audio ref={player.audioRef} preload="metadata" className="app-audio" />;
  const orbitWait = (
    <div className="orbit-wait" role="status">
      {orbit.problem ? <><p>{orbit.problem}</p><button type="button" className="btn" onClick={() => void refreshOrbit()}><RefreshCw size={14} /> Try Again</button></> : <LogoSpinner />}
    </div>
  );
  const toastNode = (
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
  );

  if (loading) {
    return (
      <div className="entry-loading" role="status" aria-label="Opening orbit">
        <LogoSpinner />
      </div>
    );
  }

  // Looking around without an account.
  if (signedOut && inOrbit) {
    return (
      <div className="app-shell">
        {orbitNode || <><PageSky /><div className="orbit-visitor"><Logo onClick={() => navigate('music')} label="Back to the start" />{orbitWait}</div></>}
        {orbitNode && !visiting && (
          <Player
            player={player}
            projects={[]}
            expanded={false}
            onExpandedChange={() => undefined}
            onOpenTrack={() => undefined}
            onOpenSettings={() => undefined}
            onOpenProject={() => undefined}
            onShareTrack={() => undefined}
            onOpenDisc={() => player.currentId && setGoTo({ id: player.currentId, n: Date.now() })}
          />
        )}
        {audioNode}
        {reportModal}
        {toastNode}
      </div>
    );
  }

  if (signedOut || (data && notice === 'reset')) {
    return (
      <Onboarding
        notice={notice}
        invited={!!joinToken}
        start={entry ?? undefined}
        onLook={() => {
          setEntry(null);
          navigate('orbit');
        }}
        onEnter={async () => {
          setNotice(null);
          await load();
          setEntry(null);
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
  const backLabels: Partial<Record<View, string>> = { shares: 'Shared Links', trash: 'Trash', orbit: 'Orbit', project: activeTrackProject?.title, groups: 'Groups' };
  const trackBackLabel = backLabels[trackFrom.view] ?? 'My Music';
  const drawerTrack = drawerTrackId ? data.tracks.find((t) => t.id === drawerTrackId && !t.deletedAt) ?? null : null;

  const trashCount = data.tracks.filter((t) => t.deletedAt).length;
  const inviteCount = groups.list?.invites.length ?? 0;
  const group = view === 'group' ? groups.group : null;
  // A song that is only in a group has no page of its own, so opening it goes to its planet.
  const playingId = player.currentId;
  const ownsPlaying = data.tracks.some((t) => t.id === playingId);
  const playingIn = group?.songs.some((s) => s.id === playingId) ? group.id
    : ownsPlaying ? null
      : Object.values(groups.seen).find((g) => g.songs.some((s) => s.id === playingId))?.id ?? null;
  const showDock = !((group || orbitNode) && visiting);
  const inSky = !ownsPlaying && !playingIn && !!orbit.group?.songs.some((s) => s.id === playingId);
  const toDisc = inSky || (orbitNode && orbit.group?.songs.some((s) => s.id === playingId));

  const removeSong = (song: GroupSong) => {
    if (!group) return;
    setConfirm({
      title: `Remove “${song.title}” from ${group.name}?`,
      message: song.memberId === me ? 'Its disc leaves the group. The song stays in your music.' : 'Its disc leaves the group. The song stays in the library of whoever added it.',
      confirmLabel: 'Remove song',
      tone: 'danger',
      action: async () => {
        await groupsApi.removeGroupSong(group.id, song.id);
        await groups.refresh(group.id);
      },
    });
  };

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
  } else if (view === 'groups' || view === 'group') {
    viewNode = view === 'group' ? null : (
      <GroupsView
        demo={demo}
        list={groups.list}
        problem={groups.problem}
        onOpen={enterGroup}
        onNew={() => setGroupDialog('new')}
        onRetry={() => void groups.refreshList()}
        onAnswer={async (id, join) => {
          try {
            await groupsApi.answerInvite(id, join);
            await groups.refreshList();
            if (join) enterGroup(id);
          } catch (err) {
            notify(errorMessage(err), 'error');
          }
        }}
        onTakeBack={(id, name) => {
          groupsApi.leaveGroup(id, true).then(() => {
            notify(`Your songs are out of ${name}`, 'success');
            return groups.refreshList();
          }).catch((err) => notify(errorMessage(err), 'error'));
        }}
      />
    );
  } else if (view === 'orbit') {
    viewNode = orbitWait;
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
      {orbitNode}
      {!group && (!orbitNode || arriving) && <PageSky />}
      {group && (
        <GroupSpace
          key={group.id}
          group={group}
          me={me}
          player={player}
          goTo={goTo}
          docked={!visiting && !!player.currentTrack}
          onVisiting={setVisiting}
          onHome={() => navigate('music')}
          onAdd={() => setGroupDialog('add')}
          canRemove={(song) => group.mine || song.memberId === me}
          onRemove={removeSong}
          tabs={<PageTabs view={view} trashCount={trashCount} inviteCount={inviteCount} onNavigate={navigate} />}
          tools={group.mine
            ? <button type="button" className="btn btn-sm" onClick={() => setGroupDialog('manage')}>Invite and Manage</button>
            : <button type="button" className="btn btn-sm" onClick={() => setGroupDialog('leave')}>Leave Group</button>}
        />
      )}
      {!group && !orbitNode && <div className="app-main">
        <PortalNav
          view={view}
          trashCount={trashCount}
          inviteCount={inviteCount}
          onNavigate={navigate}
          onOrbit={goToOrbit}
          onEditProfile={openProfile}
          onLogOut={onLogOut}
        />
        <main className="app-content">
          <div className="view-stage" key={`${view}-${projectId ?? trackId ?? ''}`}>{viewNode ?? <div className="groups-wait" role="status" aria-label="Opening the group"><LogoSpinner /></div>}</div>
        </main>
      </div>}

      {inStudio && showDock && <Player
        player={player}
        projects={activeProjects}
        expanded={playerOpen}
        onExpandedChange={setPlayerOpen}
        onOpenTrack={openTrack}
        onOpenSettings={openTrackSettings}
        onOpenProject={openProject}
        onShareTrack={shareTrack}
        onOpenDisc={toDisc && playingId ? () => {
          if (!orbitNode) navigate('orbit');
          setGoTo({ id: playingId, n: Date.now() });
        } : playingIn && playingId ? () => (group?.id === playingIn ? setGoTo({ id: playingId, n: Date.now() }) : enterGroup(playingIn, playingId)) : undefined}
      />}
      {audioNode}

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
            const known = new Set(data.tracks.map((t) => t.id));
            const { groupId, forOrbit } = uploadModal;
            const added = next.tracks.filter((t) => !known.has(t.id)).map((t) => t.id);
            setData(next);
            setUploadModal(null);
            if (!groupId) {
              notify(message, 'success');
              // Being public is its own choice, so ask before the new songs join the orbit.
              if (forOrbit && added.length) setOrbitAdd({ picked: added });
              return;
            }
            addToGroup(groupId, added).catch((err) => notify(errorMessage(err), 'error'));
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
          onTour={() => {
            setProfileOpen(false);
            saveTour(me, 'welcome');
            setTourRun(tourRun + 1);
          }}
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

      {orbitAdd && orbit.group && (
        <GroupModals.Add
          key={orbitAdd.picked.join()}
          data={data}
          group={orbit.group}
          picked={orbitAdd.picked}
          title="Add music to the orbit"
          note={<p><b>This makes the songs you pick public.</b> Anyone can find and play them, even without an account. If you add a new version later, the orbit plays that one. Your notes, older versions and the rest of your music stay private, and you can take a song out anytime.</p>}
          onClose={() => setOrbitAdd(null)}
          onAdd={async (ids) => {
            const added = await orbitApi.addOrbitSongs(data.tracks.filter((t) => ids.includes(t.id)), orbitDownload);
            await refreshOrbit();
            setOrbitAdd(null);
            notify(added === 1 ? 'Your song is in the orbit' : `${added} songs are in the orbit`, 'success');
          }}
          onUpload={() => {
            setOrbitAdd(null);
            setUploadModal({ key: Date.now(), forOrbit: true });
          }}
        >
          <label className="orbit-allow"><input type="checkbox" checked={orbitDownload} onChange={(e) => setOrbitDownload(e.target.checked)} /> Let people download these songs</label>
        </GroupModals.Add>
      )}
      {reportModal}
      {reportsOpen && orbit.admin && (
        <ReportsModal
          onClose={() => setReportsOpen(false)}
          onChanged={() => void refreshOrbit()}
          onOpen={(id) => {
            setReportsOpen(false);
            setGoTo({ id, n: Date.now() });
          }}
        />
      )}

      {groupDialog === 'new' && (
        <GroupModals.New
          onClose={() => setGroupDialog(null)}
          onCreate={async (name) => {
            const id = await groupsApi.createGroup(name);
            setGroupDialog(null);
            void groups.refreshList();
            enterGroup(id);
          }}
        />
      )}
      {joinPeek && joinToken && (
        <GroupModals.Join
          peek={joinPeek}
          onClose={dropInvite}
          onJoin={async () => {
            const id = await groupsApi.joinByLink(joinToken);
            dropInvite();
            void groups.refreshList();
            enterGroup(id);
          }}
        />
      )}
      {group && groupDialog === 'add' && (
        <GroupModals.Add
          data={data}
          group={group}
          onClose={() => setGroupDialog(null)}
          onAdd={async (ids) => {
            await addToGroup(group.id, ids);
            setGroupDialog(null);
          }}
          onUpload={() => {
            setGroupDialog(null);
            setUploadModal({ key: Date.now(), groupId: group.id });
          }}
        />
      )}
      {group && groupDialog === 'leave' && (
        <GroupModals.Leave
          group={group}
          songs={group.songs.filter((s) => s.memberId === me).length}
          onClose={() => setGroupDialog(null)}
          onLeave={async (takeSongs) => {
            await groupsApi.leaveGroup(group.id, takeSongs);
            setGroupDialog(null);
            navigate('groups');
            groups.forget(group.id);
            notify(`You left ${group.name}`, 'success');
          }}
        />
      )}
      {group?.mine && groupDialog === 'manage' && (
        <GroupModals.Manage
          group={group}
          me={me}
          onClose={() => setGroupDialog(null)}
          onRename={async (name) => {
            await groupsApi.renameGroup(group.id, name);
            await groups.refresh(group.id);
          }}
          onInvite={async (handle) => {
            await groupsApi.inviteToGroup(group.id, handle);
            await groups.refresh(group.id);
            notify('Invited. They’ll see it in their Groups tab.', 'success');
          }}
          onCopyLink={() => void copyText(`${window.location.origin}/join/${group.token}`, 'Invite link copied')}
          onNewLink={async () => {
            await groupsApi.resetLink(group.id);
            await groups.refresh(group.id);
            notify('The old link no longer works', 'success');
          }}
          onRemovePerson={(person, member) => setConfirm({
            title: member ? `Remove ${person.name}?` : `Cancel the invite for ${person.name}?`,
            message: member ? 'They won’t see the group any more, and their songs leave with them. The invite link changes too, so they can’t use the old one.' : 'They won’t be able to join from it.',
            confirmLabel: member ? 'Remove' : 'Cancel invite',
            tone: 'danger',
            action: async () => {
              await groupsApi.removeMember(group.id, person.id);
              await groups.refresh(group.id);
            },
          })}
          onDelete={() => setConfirm({
            title: `Delete ${group.name}?`,
            message: 'The group is gone for everyone and can’t be brought back. Everyone keeps their own songs.',
            confirmLabel: 'Delete group',
            tone: 'danger',
            action: async () => {
              await groupsApi.deleteGroup(group.id);
              setGroupDialog(null);
              navigate('groups');
              groups.forget(group.id);
            },
          })}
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

      <Tour
        key={`${me}-${tourRun}`}
        userId={me}
        name={data.user.name}
        facts={{
          songs: data.tracks.filter((t) => !t.deletedAt).length,
          playing: player.isPlaying,
          inOrbit: !!orbitNode && !arriving,
          orbitSongs: orbit.group?.songs.length ?? 0,
          visiting,
          adding: !!orbitAdd || !!uploadModal,
        }}
      />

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

      {toastNode}
    </div>
  );
}
