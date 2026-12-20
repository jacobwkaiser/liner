'use client';

import {
  Activity,
  ChevronDown,
  Compass,
  Folder,
  HardDrive,
  House,
  Layers,
  Library,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { STORAGE_LIMIT_BYTES, cn, formatBytes, initials, pluralize, sumSize } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import { FOLDER_COLORS, type View } from '@/lib/views';
import { Logo } from './Logo';

type SidebarProps = {
  data: LibraryData;
  view: View;
  folderFilter: string | null;
  open: boolean;
  onNavigate: (view: View) => void;
  onOpenFolder: (folderId: string) => void;
  onNewFolder: () => void;
  onUpload: () => void;
  onOpenShareLinks: () => void;
  onResetDemo: () => void;
  onClose: () => void;
};

function SideItem({
  icon,
  label,
  count,
  active,
  badge,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button type="button" className={cn('side-item', active && 'is-active')} onClick={onClick}>
      <span className="side-icon">{icon}</span>
      <span className="side-text">{label}</span>
      {badge ? <span className="side-badge">{badge > 9 ? '9+' : badge}</span> : null}
      {typeof count === 'number' && !badge ? <span className="side-count">{count}</span> : null}
    </button>
  );
}

export function Sidebar({
  data,
  view,
  folderFilter,
  open,
  onNavigate,
  onOpenFolder,
  onNewFolder,
  onUpload,
  onOpenShareLinks,
  onResetDemo,
  onClose,
}: SidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeTracks = data.tracks.filter((t) => !t.deletedAt);
  const trashCount = data.tracks.filter((t) => t.deletedAt).length;
  const favCount = activeTracks.filter((t) => t.favorite).length;
  const unread = data.activity.filter((a) => !a.read).length;
  const activeShares = data.shares.filter((s) => s.active).length;
  const used = sumSize(activeTracks);
  const percent = Math.min(100, (used / STORAGE_LIMIT_BYTES) * 100);
  const user = data.user;

  const go = (next: View) => {
    onNavigate(next);
    onClose();
  };

  return (
    <aside className={cn('sidebar', open && 'is-open')} aria-label="Studio navigation">
      <div className="sidebar-top">
        <Logo onClick={() => go('home')} />
        <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close menu">
          <X size={19} />
        </button>
      </div>

      <div className="workspace-switch">
        <span className="avatar sm">{initials(user.name)}</span>
        <span className="workspace-txt">
          <strong>{user.studioName}</strong>
          <small>Personal workspace</small>
        </span>
        <ChevronDown size={14} className="workspace-chev" />
      </div>

      <button type="button" className="btn btn-primary sidebar-upload" onClick={onUpload}>
        <Plus size={17} />
        Upload music
      </button>

      <nav className="side-nav" aria-label="Main">
        <SideItem icon={<House size={17} />} label="Home" active={view === 'home'} onClick={() => go('home')} />
        <SideItem
          icon={<Library size={17} />}
          label="Library"
          count={activeTracks.length}
          active={view === 'library'}
          onClick={() => go('library')}
        />
        <SideItem
          icon={<Layers size={17} />}
          label="Projects"
          count={data.projects.length}
          active={view === 'projects' && !folderFilter}
          onClick={() => go('projects')}
        />
        <SideItem
          icon={<Activity size={17} />}
          label="Activity"
          badge={unread}
          active={view === 'activity'}
          onClick={() => go('activity')}
        />
      </nav>

      <div className="side-section">
        <div className="side-label">Your space</div>
        <SideItem
          icon={<Star size={17} />}
          label="Starred"
          count={favCount}
          active={view === 'starred'}
          onClick={() => go('starred')}
        />
        <SideItem
          icon={<Link2 size={17} />}
          label="Share links"
          count={activeShares}
          active={view === 'shares'}
          onClick={onOpenShareLinks}
        />
        <SideItem
          icon={<Trash2 size={17} />}
          label="Trash"
          count={trashCount}
          active={view === 'trash'}
          onClick={() => go('trash')}
        />
      </div>

      <div className="side-section folders-section">
        <div className="side-label-row">
          <span className="side-label">Folders</span>
          <button type="button" className="icon-btn xs" onClick={onNewFolder} aria-label="New folder" title="New folder">
            <Plus size={14} />
          </button>
        </div>
        {data.folders.map((folder, index) => {
          const count = data.projects.filter((p) => p.folderId === folder.id && !p.deletedAt).length;
          const active = view === 'projects' && folderFilter === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              className={cn('side-item folder-item', active && 'is-active')}
              onClick={() => {
                onOpenFolder(folder.id);
                onClose();
              }}
            >
              <span className="folder-dot" style={{ background: FOLDER_COLORS[index % FOLDER_COLORS.length] }} />
              <span className="side-text">{folder.name}</span>
              <span className="side-count">{count}</span>
            </button>
          );
        })}
        {data.folders.length === 0 && (
          <button type="button" className="side-empty" onClick={onNewFolder}>
            <Folder size={14} /> Make your first folder
          </button>
        )}
      </div>

      <div className="sidebar-spacer" />

      <div className="storage-card">
        <div className="storage-head">
          <span>
            <HardDrive size={14} /> Storage
          </span>
          <span>{percent < 1 ? '<1' : Math.round(percent)}%</span>
        </div>
        <div className="storage-bar">
          <i style={{ width: `${Math.max(2.5, percent)}%` }} />
        </div>
        <div className="storage-meta">
          <span>{formatBytes(used)} of 2 GB</span>
          <span className="private-note">
            <Lock size={11} /> Private
          </span>
        </div>
      </div>

      <div className="profile-wrap">
        <button type="button" className="profile-btn" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
          <span className="avatar">{initials(user.name)}</span>
          <span className="profile-txt">
            <strong>{user.name}</strong>
            <small>@{user.handle}</small>
          </span>
          <ChevronDown size={15} className={cn('profile-chev', menuOpen && 'is-open')} />
        </button>
        {menuOpen && (
          <>
            <button type="button" className="profile-menu-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
            <div className="profile-menu">
              <div className="profile-menu-head">
                <strong>{user.studioName}</strong>
                <small>{pluralize(activeTracks.length, 'track')} · {pluralize(data.projects.length, 'project')}</small>
              </div>
              <a href="/discover" className="menu-item" target="_blank" rel="noreferrer">
                <Compass size={15} /> Open Discover
              </a>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onResetDemo();
                }}
              >
                <RotateCcw size={15} /> Reset demo library
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
