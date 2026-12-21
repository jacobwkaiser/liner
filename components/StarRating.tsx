'use client';

import { Star } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/format';

/**
 * Five stars for a 1 to 5 rating. Click a star to set the rating. Click the same star
 * again to clear it. With `readOnly`, it just shows the stars.
 */
export function StarRating({
  value,
  onChange,
  size = 16,
  readOnly = false,
  className,
  label,
}: {
  /** 0 means not rated. */
  value: number;
  onChange?: (next: number) => void;
  size?: number;
  readOnly?: boolean;
  className?: string;
  label?: string;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const stars = [1, 2, 3, 4, 5];

  if (readOnly || !onChange) {
    return (
      <span
        className={cn('star-rating is-readonly', className)}
        role="img"
        aria-label={label ?? `${value} out of 5 stars`}
      >
        {stars.map((n) => (
          <span key={n} className={cn('star', n <= value && 'is-on')} aria-hidden="true">
            <Star size={size} fill={n <= value ? 'currentColor' : 'none'} />
          </span>
        ))}
      </span>
    );
  }

  return (
    <span
      className={cn('star-rating', className)}
      role="group"
      aria-label={label ?? 'Rate from 1 to 5 stars'}
      onMouseLeave={() => setHover(0)}
    >
      {stars.map((n) => (
        <button
          key={n}
          type="button"
          className={cn('star', n <= shown && 'is-on')}
          onClick={(e) => {
            e.stopPropagation();
            onChange(n === value ? 0 : n);
          }}
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(0)}
          aria-label={n === value ? `Clear rating (${n} star${n > 1 ? 's' : ''})` : `Rate ${n} star${n > 1 ? 's' : ''}`}
          aria-pressed={n === value}
          title={n === value ? 'Click again to clear' : `${n} star${n > 1 ? 's' : ''}`}
        >
          <Star size={size} fill={n <= shown ? 'currentColor' : 'none'} />
        </button>
      ))}
    </span>
  );
}
