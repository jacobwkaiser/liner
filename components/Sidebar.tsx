'use client';

import { Layers, Library, X } from 'lucide-react';
import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/format';
import { ProfileAvatar } from './ProfileAvatar';
import type { LibraryData } from '@/lib/types';
import type { View } from '@/lib/views';
import { Logo } from './Logo';

type SidebarProps = {
  data: LibraryData;
  view: View;
  folderFilter: string | null;
  open: boolean;
  onNavigate: (view: View) => void;
  onOpenProject: (projectId: string) => void;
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

export const Sidebar = memo(function Sidebar({ data, view, open, onNavigate, onOpenProject, onClose }: SidebarProps) {
  const activeTracks = data.tracks.filter((t) => !t.deletedAt);
  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const user = data.user;

  const go = (next: View) => {
    onNavigate(next);
    onClose();
  };

  return (
    <>
      <div className="sidebar-edge" aria-hidden="true" />
      <aside className={cn('sidebar', open && 'is-open')} aria-label="Navigation">
        <div className="sidebar-top">
          <Logo onClick={() => go('stage')} />
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close menu">
            <X size={19} />
          </button>
        </div>

        <nav className="side-nav" aria-label="Main">
          <SideItem
            icon={<Library size={18} />}
            label="Library"
            count={activeTracks.length}
            active={view === 'library' || view === 'home' || view === 'projects' || view === 'track'}
            onClick={() => go('library')}
          />
        </nav>

        {activeProjects.length > 0 && (
          <div className="side-section">
            <div className="side-label">Projects</div>
            {activeProjects.map((project) => (
              <SideItem
                key={project.id}
                icon={<Layers size={16} />}
                label={project.title}
                active={false}
                onClick={() => {
                  onOpenProject(project.id);
                  onClose();
                }}
              />
            ))}
          </div>
        )}

        <div className="sidebar-spacer" />

        <div className="profile-wrap">
          <div className="profile-btn">
            <ProfileAvatar name={user.name} avatar={user.avatar} flair={user.flair} fx={user.fx} />
            <span className="profile-txt">
              <strong>{user.name}</strong>
            </span>
          </div>
        </div>
      </aside>
    </>
  );
});
