'use client';

import { cn, initials } from '@/lib/format';

/**
 * A profile avatar: your imported photo, or your initials when there is no photo.
 * The classes are styled in app/styles/base.css.
 */
export function ProfileAvatar({
  name,
  avatar,
  size,
  className,
}: {
  name: string;
  avatar?: string;
  size?: 'xs' | 'sm' | 'lg';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'avatar',
        'profile-avatar',
        size,
        avatar && 'has-photo',
        className,
      )}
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
