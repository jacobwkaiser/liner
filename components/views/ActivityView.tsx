'use client';

import { CheckCheck, Radio } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pluralize } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import { ActivityRow } from '../ActivityRow';

type ActivityViewProps = {
  data: LibraryData;
  onMarkAllRead: () => void;
  onOpenTrack: (trackId: string) => void;
  onOpenProject: (projectId: string) => void;
  onGoShareLinks: () => void;
};

type Filter = 'all' | 'listen' | 'updates';

export function ActivityView({
  data,
  onMarkAllRead,
  onOpenTrack,
  onOpenProject,
  onGoShareLinks,
}: ActivityViewProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const unread = data.activity.filter((a) => !a.read).length;
  const listens = data.activity.filter((a) => a.kind === 'listen').length;

  const items = useMemo(() => {
    if (filter === 'all') return data.activity;
    if (filter === 'listen') return data.activity.filter((a) => a.kind === 'listen');
    return data.activity.filter((a) => a.kind !== 'listen');
  }, [data.activity, filter]);

  const targetFor = (item: (typeof items)[number]) => {
    if (item.trackId && data.tracks.some((t) => t.id === item.trackId && !t.deletedAt)) {
      return { kind: 'track' as const, id: item.trackId };
    }
    if (item.projectId && data.projects.some((p) => p.id === item.projectId && !p.deletedAt)) {
      return { kind: 'project' as const, id: item.projectId };
    }
    return null;
  };

  return (
    <div className="view activity-view">
      <header className="page-head">
        <div>
          <span className="eyebrow">[ studio pulse ]</span>
          <h1>
            Who&apos;s <em>listening.</em>
          </h1>
          <p className="page-lede">Every play, new version, and share link in one quiet feed.</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-outline" onClick={onGoShareLinks}>
            <Radio size={15} /> Share links
          </button>
          <button type="button" className="btn btn-primary" onClick={onMarkAllRead} disabled={unread === 0}>
            <CheckCheck size={16} /> Mark all as read
          </button>
        </div>
      </header>

      <div className="folder-pills" role="tablist" aria-label="Filter activity">
        <button type="button" className={`filter-pill ${filter === 'all' ? 'is-active' : ''}`} onClick={() => setFilter('all')}>
          All activity <span>{data.activity.length}</span>
        </button>
        <button type="button" className={`filter-pill ${filter === 'listen' ? 'is-active' : ''}`} onClick={() => setFilter('listen')}>
          Listens <span>{listens}</span>
        </button>
        <button
          type="button"
          className={`filter-pill ${filter === 'updates' ? 'is-active' : ''}`}
          onClick={() => setFilter('updates')}
        >
          Studio updates <span>{data.activity.length - listens}</span>
        </button>
      </div>

      {items.length > 0 ? (
        <div className="activity-panel">
          <div className="activity-panel-head">
            <span className="eyebrow">[ {filter === 'all' ? 'everything' : filter === 'listen' ? 'listens' : 'studio updates'} ]</span>
            <span className="muted">
              {unread > 0 ? `${pluralize(unread, 'unread update')}` : 'You are all caught up'}
            </span>
          </div>
          <div className="activity-panel-list">
            {items.map((item) => {
              const target = targetFor(item);
              return (
                <ActivityRow
                  key={item.id}
                  item={item}
                  showArrow={Boolean(target)}
                  onClick={
                    target
                      ? () => {
                          if (target.kind === 'track') onOpenTrack(target.id);
                          else onOpenProject(target.id);
                        }
                      : undefined
                  }
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="empty-panel">
          <span className="empty-icon">
            <Radio size={26} />
          </span>
          <h2>Quiet in here for now.</h2>
          <p>Share a project link. When someone presses play, you&apos;ll see it right here.</p>
          <button type="button" className="btn btn-primary" onClick={onGoShareLinks}>
            View share links
          </button>
        </div>
      )}
    </div>
  );
}
