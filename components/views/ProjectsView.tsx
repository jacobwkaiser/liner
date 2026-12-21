'use client';

import { FolderPlus, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { pluralize, tracksForProject } from '@/lib/format';
import type { Folder, LibraryData, Track } from '@/lib/types';
import { ProjectCard } from '../ProjectCard';

type ProjectsViewProps = {
  data: LibraryData;
  folderFilter: string | null;
  folder: Folder | null;
  onSelectFolder: (folderId: string | null) => void;
  onOpenProject: (projectId: string) => void;
  onPlayProject: (projectId: string, tracks: Track[]) => void;
  onShareProject: (projectId: string) => void;
  onEditProject: (projectId: string) => void;
  onTogglePinProject: (projectId: string) => void;
  onNewProject: (folderId?: string | null) => void;
  onNewFolder: () => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
};

export function ProjectsView({
  data,
  folderFilter,
  folder,
  onSelectFolder,
  onOpenProject,
  onPlayProject,
  onShareProject,
  onEditProject,
  onTogglePinProject,
  onNewProject,
  onNewFolder,
  onEditFolder,
  onDeleteFolder,
}: ProjectsViewProps) {
  const foldersById = new Map(data.folders.map((f) => [f.id, f]));
  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const visible = activeProjects
    .filter((p) => (folderFilter ? p.folderId === folderFilter : true))
    .sort((a, b) => {
      const pin = Number(!!b.pinned) - Number(!!a.pinned);
      if (pin !== 0) return pin;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  return (
    <div className="view projects-view">
      <header className="page-head">
        <div>
          <span className="eyebrow">[{folder ? 'folder' : 'projects'}]</span>
          <h1>
            {folder ? (
              <>
                {folder.name}
                <em>.</em>
              </>
            ) : (
              <>
                Rooms for every <em>idea.</em>
              </>
            )}
          </h1>
          <p className="page-lede">
            {folder
              ? `${pluralize(visible.length, 'project')} filed in this folder.`
              : 'Group tracks into projects. Keep versions, notes, and share links together.'}
          </p>
        </div>
        <div className="page-head-actions">
          {folder && (
            <>
              <button type="button" className="btn btn-outline" onClick={() => onEditFolder(folder)}>
                <Pencil size={15} /> Rename
              </button>
              <button type="button" className="btn btn-outline btn-danger-outline" onClick={() => onDeleteFolder(folder)}>
                <Trash2 size={15} /> Delete folder
              </button>
            </>
          )}
          <button type="button" className="btn btn-outline" onClick={onNewFolder}>
            <FolderPlus size={16} /> New folder
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNewProject(folderFilter)}>
            <Plus size={17} /> New project
          </button>
        </div>
      </header>

      <div className="folder-pills" role="tablist" aria-label="Filter projects by folder">
        <button
          type="button"
          className={`filter-pill ${folderFilter === null ? 'is-active' : ''}`}
          onClick={() => onSelectFolder(null)}
        >
          All projects <span>{activeProjects.length}</span>
        </button>
        {data.folders.map((f) => {
          const count = activeProjects.filter((p) => p.folderId === f.id).length;
          return (
            <button
              type="button"
              key={f.id}
              className={`filter-pill ${folderFilter === f.id ? 'is-active' : ''}`}
              onClick={() => onSelectFolder(f.id)}
            >
              {f.name} <span>{count}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`filter-pill ${folderFilter === 'none' ? 'is-active' : ''}`}
          onClick={() => onSelectFolder('none')}
        >
          Unfiled <span>{activeProjects.filter((p) => !p.folderId).length}</span>
        </button>
      </div>

      {visible.length > 0 ? (
        <div className="project-grid">
          {visible.map((project) => {
            const tracks = tracksForProject(data.tracks, project.id);
            return (
              <ProjectCard
                key={project.id}
                project={project}
                tracks={tracks}
                folderName={project.folderId ? foldersById.get(project.folderId)?.name ?? null : null}
                onOpen={() => onOpenProject(project.id)}
                onPlayAll={() => onPlayProject(project.id, tracks)}
                onShare={() => onShareProject(project.id)}
                onEdit={() => onEditProject(project.id)}
                onTogglePin={() => onTogglePinProject(project.id)}
              />
            );
          })}
        </div>
      ) : (
        <div className="empty-panel">
          <span className="empty-icon">
            <Layers size={26} />
          </span>
          <span className="eyebrow">[ blank canvas ]</span>
          <h2>{folder ? 'This folder is waiting for music.' : 'Start with a project.'}</h2>
          <p>
            {folder
              ? 'Create a project here, or move an existing one into this folder from its details.'
              : 'Projects hold your tracks, versions, notes, and share links in one tidy place.'}
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onNewProject(folderFilter)}>
            <Plus size={16} /> New project
          </button>
        </div>
      )}
    </div>
  );
}
