import { cn } from '@/lib/format';

/**
 * The orbit logo with white letters, for dark backgrounds. The dark-letter one is for light spots.
 * Rules and files: `brand-kit/`.
 */
export function Logo({
  onClick,
  popoverTarget,
  label = 'orbit home',
  title,
  className,
}: {
  onClick?: () => void;
  popoverTarget?: string;
  label?: string;
  title?: string;
  className?: string;
}) {
  const inner = (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="logo-img" src="/brand/orbit-logo-worn-white-no-reflection-no-tagline.png" alt="" width={1168} height={336} draggable={false} />
  );
  if (onClick || popoverTarget) {
    return (
      <button type="button" onClick={onClick} popoverTarget={popoverTarget} className={cn('logo', className)} aria-label={label} title={title}>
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

/** The logo's glass ball, spinning, for full-page loading. */
export function LogoSpinner() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="logo-spinner spin" src="/brand/orbit-ball.png" alt="" width={36} height={36} draggable={false} />;
}
