/**
 * A small custom icon for the admin testing menu: a lab flask with a sparkle inside.
 * Drawn by hand so it reads as a testing tool, not a normal app button.
 */
export function AdminIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 3.5h6" />
      <path d="M10.2 3.5v5.4L5.6 17a2.5 2.5 0 0 0 2.2 3.7h8.4a2.5 2.5 0 0 0 2.2-3.7l-4.6-8.1V3.5" />
      <path d="M7.9 14.4h8.2" />
      <path
        d="M12 15.9l.75 1.6 1.6.75-1.6.75-.75 1.6-.75-1.6-1.6-.75 1.6-.75z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
