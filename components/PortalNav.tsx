import type { View } from '@/lib/views';
import { Logo } from './Logo';

/** Logo, account links and the page tabs, at the top of every page. */
export function PortalNav({ view, trashCount, onNavigate, onEditProfile, onLogOut }: {
  view: View;
  trashCount: number;
  onNavigate: (view: View) => void;
  onEditProfile: () => void;
  onLogOut: () => void;
}) {
  // Projects and tracks belong to My Music.
  const current = view === 'shares' || view === 'trash' ? view : 'music';
  const tab = (to: View, label: string) => (
    <button type="button" aria-current={current === to ? 'page' : undefined} onClick={() => onNavigate(to)}>{label}</button>
  );
  return (
    <header className="portal-head">
      <div className="portal-top">
        <Logo onClick={() => onNavigate('music')} label="Back to your music" />
        <nav className="rt-pipes" aria-label="Account">
          <span><button type="button" className="rt-link" onClick={onEditProfile}>My Profile</button></span>
          <span><button type="button" className="rt-link" onClick={onLogOut}>Log Out</button></span>
        </nav>
      </div>
      <nav className="rt-tabs" aria-label="Pages">
        {tab('music', 'My Music')}
        {tab('shares', 'Shared Links')}
        {tab('trash', trashCount ? `Trash (${trashCount})` : 'Trash')}
      </nav>
    </header>
  );
}
