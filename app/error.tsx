'use client';

import { useEffect } from 'react';
import { Logo } from '@/components/Logo';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="share-page">
      <main className="lock-main">
        <div className="lock-card error-card">
          <Logo />
          <h1>Something went wrong.</h1>
          <p>Your music is safe. Try again, or reload the page.</p>
          <div className="lock-error-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => retry()}>Try again</button>
            <a href="/" className="btn btn-outline btn-lg">Go to orbit</a>
          </div>
        </div>
      </main>
    </div>
  );
}
