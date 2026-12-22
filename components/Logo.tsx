import { cn } from '@/lib/format';

/**
 * The orbit wordmark. `light` is for dark surfaces (always the cream logo); otherwise the
 * logo follows the system theme: obsidian ink on porcelain, cream on obsidian.
 */
export function Logo({
  onClick,
  popoverTarget,
  label = 'orbit home',
  className,
  light = false,
}: {
  onClick?: () => void;
  popoverTarget?: string;
  label?: string;
  className?: string;
  light?: boolean;
}) {
  const inner = light ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="logo-img" src="/orbit-logo.png" alt="" draggable={false} />
  ) : (
    <picture>
      <source media="(prefers-color-scheme: light)" srcSet="/orbit-logo-dark.png" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="logo-img" src="/orbit-logo.png" alt="" draggable={false} />
    </picture>
  );
  if (onClick || popoverTarget) {
    return (
      <button type="button" onClick={onClick} popoverTarget={popoverTarget} className={cn('logo', className)} aria-label={label}>
        {inner}
      </button>
    );
  }
  return (
    <a href="/" className={cn('logo', className)} aria-label={label}>
      {inner}
    </a>
  );
}
