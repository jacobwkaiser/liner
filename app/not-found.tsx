import type { Metadata } from 'next';
import { Logo } from '@/components/Logo';

export const metadata: Metadata = { title: 'Page not found — orbit' };

export default function NotFound() {
  return (
    <div className="share-page">
      <main className="lock-main">
        <div className="lock-card error-card">
          <Logo />
          <h1>Nothing out here.</h1>
          <p>This page doesn&rsquo;t exist, or it moved.</p>
          <div className="lock-error-actions">
            <a href="/" className="btn btn-primary btn-lg">Go to orbit</a>
          </div>
        </div>
      </main>
    </div>
  );
}
