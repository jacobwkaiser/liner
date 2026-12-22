'use client';

import { cn, initials } from '@/lib/format';

/**
 * A profile avatar: your imported photo, or your initials when there is no photo.
 * `flair` adds a frame (ring, crown) and `fx` adds an effect (glow, sparkle, pulse).
 * The classes are styled in app/styles/base.css.
 */
export function ProfileAvatar({
  name,
  avatar,
  flair,
  fx,
  size,
  className,
}: {
  name: string;
  avatar?: string;
  flair?: string | null;
  fx?: string | null;
  size?: 'xs' | 'sm' | 'lg';
  className?: string;
}) {
  const frame = flair && flair !== 'none' ? flair : null;
  const effect = fx && fx !== 'none' ? fx : null;
  return (
    <span
      className={cn(
        'avatar',
        'profile-avatar',
        size,
        frame && `flair-${frame}`,
        effect && `fx-${effect}`,
        avatar && 'has-photo',
        className,
      )}
      data-flair={frame ?? 'none'}
      data-fx={effect ?? 'none'}
    >
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
