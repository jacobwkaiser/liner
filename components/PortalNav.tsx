import type { View } from '@/lib/views';
import { Logo } from './Logo';
import { PageTabs } from './PageTabs';

/** Logo, account links and the page tabs, at the top of every page. */
export function PortalNav({ view, trashCount, inviteCount, onNavigate, onOrbit, onEditProfile, onLogOut }: {
  view: View;
  trashCount: number;
  inviteCount: number;
  onNavigate: (view: View) => void;
  onOrbit: () => void;
  onEditProfile: () => void;
  onLogOut: () => void;
}) {
  return (
    <header className="portal-head">
      <div className="portal-top">
        <Logo onClick={onOrbit} label="Go to the orbit" title="Go to the orbit" />
        <nav className="rt-pipes" aria-label="Account">
          <span><button type="button" className="rt-link" onClick={onEditProfile}>My Profile</button></span>
          <span><button type="button" className="rt-link" onClick={onLogOut}>Log Out</button></span>
        </nav>
      </div>
      <PageTabs view={view} trashCount={trashCount} inviteCount={inviteCount} onNavigate={onNavigate} />
    </header>
  );
}
