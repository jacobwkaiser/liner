'use client';

import { ChevronRight, Headphones, History, Link2, StickyNote, Upload } from 'lucide-react';
import { cn, formatRelative } from '@/lib/format';
import type { ActivityItem } from '@/lib/types';

export function activityKindLabel(kind: ActivityItem['kind']) {
  switch (kind) {
    case 'listen':
      return 'Listen';
    case 'version':
      return 'New version';
    case 'upload':
      return 'Upload';
    case 'share':
      return 'Share link';
    case 'note':
      return 'Note';
    default:
      return 'Update';
  }
}

export function ActivityGlyph({ kind, size = 15 }: { kind: ActivityItem['kind']; size?: number }) {
  switch (kind) {
    case 'listen':
      return <Headphones size={size} />;
    case 'version':
      return <History size={size} />;
    case 'share':
      return <Link2 size={size} />;
    case 'upload':
      return <Upload size={size} />;
    case 'note':
      return <StickyNote size={size} />;
    default:
      return <History size={size} />;
  }
}

export function ActivityRow({
  item,
  compact = false,
  onClick,
  showArrow = false,
}: {
  item: ActivityItem;
  compact?: boolean;
  onClick?: () => void;
  showArrow?: boolean;
}) {
  const inner = (
    <>
      <span className={cn('activity-glyph', `kind-${item.kind}`)}>
        <ActivityGlyph kind={item.kind} />
      </span>
      <span className="activity-copy">
        <span className="activity-text">{item.text}</span>
        {item.detail ? <span className="activity-detail">{item.detail}</span> : null}
      </span>
      <span className="activity-side">
        <span className="activity-time">{formatRelative(item.createdAt)}</span>
        {!item.read && <i className="unread-dot" aria-label="Unread" />}
        {showArrow && <ChevronRight size={15} className="activity-arrow" />}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={cn('activity-row', compact && 'is-compact', !item.read && 'is-unread')}
        onClick={onClick}
      >
        {inner}
      </button>
    );
  }
  return (
    <div className={cn('activity-row', compact && 'is-compact', !item.read && 'is-unread')}>{inner}</div>
  );
}
