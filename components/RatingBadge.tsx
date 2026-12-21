'use client';

import { cn, pluralize } from '@/lib/format';
import { StarRating } from './StarRating';

/**
 * Combined star rating for a song or a project: all your stars and all listener stars
 * together. Shows the average and how many ratings went into it.
 */
export function RatingBadge({
  avg,
  count,
  size = 12.5,
  showCount = true,
  className,
}: {
  avg: number;
  count: number;
  size?: number;
  showCount?: boolean;
  className?: string;
}) {
  if (count <= 0) return null;
  const text = `${avg.toFixed(1)} out of 5 from ${pluralize(count, 'rating')}`;
  return (
    <span className={cn('rating-badge', className)} title={text} aria-label={text}>
      <StarRating value={Math.round(avg * 2) / 2} readOnly size={size} label={`Average ${avg.toFixed(1)} out of 5 stars`} />
      <strong>{avg.toFixed(1)}</strong>
      {showCount ? <small>({count})</small> : null}
    </span>
  );
}
