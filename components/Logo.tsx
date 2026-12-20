import { cn } from '@/lib/format';

export function Logo({
  onClick,
  className,
  light = false,
}: {
  onClick?: () => void;
  className?: string;
  light?: boolean;
}) {
  const inner = (
    <>
      <span className="logo-mark" aria-hidden="true">
        <i style={{ height: '38%' }} />
        <i style={{ height: '72%' }} />
        <i style={{ height: '52%' }} />
        <i style={{ height: '88%' }} />
        <b />
      </span>
      <span className="logo-word">liner</span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn('logo', light && 'logo-light', className)} aria-label="liner home">
        {inner}
      </button>
    );
  }
  return (
    <a href="/" className={cn('logo', light && 'logo-light', className)} aria-label="liner home">
      {inner}
    </a>
  );
}
