import type { View } from '@/lib/views';
import { Logo } from './Logo';

/** Logo, account links and the page tabs, at the top of every ordinary page. */
export function PortalNav({ current, onNavigate, onEditProfile, onLogOut }: {
  current: 'social' | 'library';
  onNavigate: (view: View) => void;
  onEditProfile: () => void;
  onLogOut: () => void;
}) {
  const tab = (view: View, label: string) => (
    <button type="button" aria-current={current === view ? 'page' : undefined} onClick={() => onNavigate(view)}>{label}</button>
  );
  return (
    <>
      <div className="social-top">
        <Logo onClick={() => onNavigate('stage')} label="Back to your orbit" />
        <nav className="rt-pipes" aria-label="Account">
          <span><button type="button" className="rt-link" onClick={onEditProfile}>My Profile</button></span>
          <span><button type="button" className="rt-link" onClick={onLogOut}>Log Out</button></span>
        </nav>
      </div>
      <nav className="rt-tabs" aria-label="Pages">
        {tab('stage', 'My Orbit')}
        {tab('social', 'Social')}
        {tab('library', 'Library')}
      </nav>
    </>
  );
}
