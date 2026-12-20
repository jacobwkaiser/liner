'use client';

import { ArrowUpRight, Headphones, Link2, Pencil, Play, Users } from 'lucide-react';
import { formatLongDuration, formatNumber, pluralize, sumDuration } from '@/lib/format';
import type { Project, Track } from '@/lib/types';

type ProjectCardProps = {
  project: Project;
  tracks: Track[];
  folderName?: string | null;
  onOpen: () => void;
  onPlayAll: () => void;
  onShare: () => void;
  onEdit?: () => void;
};

export function ProjectCard({ project, tracks, folderName, onOpen, onPlayAll, onShare, onEdit }: ProjectCardProps) {
  const totalDuration = sumDuration(tracks);
  const plays = tracks.reduce((sum, t) => sum + t.plays, 0);
  const listeners = tracks.reduce((sum, t) => sum + t.listeners, 0);

  return (
    <article className="project-card">
      <div className="project-cover-wrap">
        <button type="button" className="project-cover-btn" onClick={onOpen} aria-label={`Open ${project.title}`}>
          <img src={project.artwork} alt="" loading="lazy" />
        </button>
        <span className="project-tag">{folderName || 'Project'}</span>
        <button
          type="button"
          className="project-play"
          onClick={onPlayAll}
          disabled={!tracks.length}
          aria-label={`Play ${project.title}`}
          title={tracks.length ? `Play ${project.title}` : 'Add a track first'}
        >
          <Play size={18} fill="currentColor" />
        </button>
      </div>

      <div className="project-card-body">
        <button type="button" className="project-card-title-btn" onClick={onOpen}>
          <h3>{project.title}</h3>
        </button>
        <p className="project-desc">{project.description || 'No description yet. Add a note about this project.'}</p>

        <div className="project-meta">
          <span>{pluralize(tracks.length, 'track')}</span>
          <i />
          <span>{formatLongDuration(totalDuration)}</span>
          {plays > 0 && (
            <>
              <i />
              <span className="meta-icon">
                <Headphones size={12} /> {formatNumber(plays)}
              </span>
            </>
          )}
          {listeners > 0 && (
            <span className="meta-icon meta-listeners">
              <Users size={12} /> {formatNumber(listeners)}
            </span>
          )}
        </div>

        <div className="project-card-foot">
          <button type="button" className="text-link sm" onClick={onOpen}>
            Open project <ArrowUpRight size={14} />
          </button>
          <div className="project-card-tools">
            <button type="button" className="icon-btn sm" onClick={onShare} aria-label={`Share ${project.title}`} title="Share project">
              <Link2 size={15} />
            </button>
            {onEdit && (
              <button type="button" className="icon-btn sm" onClick={onEdit} aria-label={`Edit ${project.title}`} title="Edit project">
                <Pencil size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
