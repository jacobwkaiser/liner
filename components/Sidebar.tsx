'use client';

import { Layers, Library, Link2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn, initials } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import type { View } from '@/lib/views';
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

export function Sidebar({ data, view, folderFilter, open, onNavigate, onUpload, onOpenShareLinks, onClose }: SidebarProps) {
  const activeTracks = data.tracks.filter((t) => !t.deletedAt);
  const activeShares = data.shares.filter((s) => s.active).length;
  const user = data.user;

  const go = (next: View) => {
    onNavigate(next);
    onClose();
  };

  return (
    <aside className={cn('sidebar', open && 'is-open')} aria-label="Navigation">
      <div className="sidebar-top">
        <Logo onClick={() => go('library')} />
        <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close menu">
          <X size={19} />
        </button>
      </div>

      <nav className="side-nav" aria-label="Main">
        <SideItem
          icon={<Library size={18} />}
          label="Library"
          count={activeTracks.length}
          active={view === 'library' || view === 'home'}
          onClick={() => go('library')}
        />
        <SideItem
          icon={<Layers size={18} />}
          label="Projects"
          count={data.projects.filter((p) => !p.deletedAt).length}
          active={view === 'projects' || view === 'project'}
          onClick={() => go('projects')}
        />
        <SideItem
          icon={<Link2 size={18} />}
          label="Shared"
          count={activeShares}
          active={view === 'shares'}
          onClick={onOpenShareLinks}
        />
      </nav>

      <div className="sidebar-spacer" />

      <div className="profile-wrap">
        <div className="profile-btn">
          <span className="avatar">{initials(user.name)}</span>
          <span className="profile-txt">
            <strong>{user.name}</strong>
          </span>
        </div>
      </div>
    </aside>
  );
}
