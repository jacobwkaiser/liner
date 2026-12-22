'use client';

import { ArrowUpRight, Compass, Headphones, Play, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiDiscover, errorMessage } from '@/lib/client';
import { formatDuration, formatLongDuration, formatNumber, initials, pad2, pluralize } from '@/lib/format';
import type { DiscoverItem } from '@/lib/types';
import { PageSky } from './views/SpaceBackdrop';
import { Logo, LogoSpinner } from './Logo';

export default function DiscoverClient() {
  const [items, setItems] = useState<DiscoverItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await apiDiscover();
      setItems(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalTracks = items.reduce((sum, item) => sum + item.trackCount, 0);
  const totalPlays = items.reduce((sum, item) => sum + item.plays, 0);

  return (
    <div className="discover-page">
      <PageSky />
      <nav className="public-nav discover-nav">
        <Logo />
        <div className="public-nav-actions">
          <span className="nav-current">
            <Compass size={15} /> Discover
          </span>
          <a href="/" className="btn btn-primary btn-sm">
            Open your studio <ArrowUpRight size={14} />
          </a>
        </div>
      </nav>

      <main className="discover-main">
        <header className="discover-hero">
          <div className="discover-hero-copy">
            <span className="eyebrow">[ discover ]</span>
            <h1>
              Fresh from the <em>vault.</em>
            </h1>
            <p>
              A small, hand-picked shelf of projects shared by artists on orbit. No endless feed. No noise. Just press
              play.
            </p>
            <div className="discover-hero-notes">
              <span>
                <i className="ink-dot" /> {pluralize(items.length, 'release')}
              </span>
              <span>
                <i className="ink-dot" /> {pluralize(totalTracks, 'track')}
              </span>
              <span>
                <i className="ink-dot" /> {formatNumber(totalPlays)} listens
              </span>
            </div>
          </div>
          <div className="discover-hero-art" aria-hidden="true">
            <div className="disc disc-one" />
            <div className="disc disc-two" />
            <span className="disc-label">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/orbit-logo-worn-reflection-no-tagline.png" alt="" width={150} height={58} />
            </span>
          </div>
        </header>

        {loading && (
          <div className="discover-loading">
            <LogoSpinner />
            <span>Bringing records up from the vault…</span>
          </div>
        )}

        {error && !loading && (
          <div className="empty-panel">
            <span className="empty-icon">
              <Compass size={26} />
            </span>
            <h2>Could not open the shelf.</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={() => void load()}>
              <RefreshCw size={15} /> Try again
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="empty-panel">
            <span className="empty-icon">
              <Compass size={26} />
            </span>
            <h2>Nothing on the shelf yet.</h2>
            <p>When an artist shares a project and lists it on Discover, it will show up right here.</p>
            <a href="/" className="btn btn-primary">
              Open your studio
            </a>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="discover-grid">
            {items.map((item, index) => (
              <a className="discover-card" href={`/s/${item.token}`} key={item.token}>
                <div className="discover-cover">
                  <img src={item.artwork} alt="" loading={index > 1 ? 'lazy' : 'eager'} />
                  <span className="discover-kind">{item.targetType === 'project' ? 'Project' : 'Single'}</span>
                  <span className="discover-play">
                    <Play size={20} fill="currentColor" />
                  </span>
                </div>
                <div className="discover-copy">
                  <div className="discover-title-row">
                    <h2>{item.title}</h2>
                    <ArrowUpRight size={20} className="discover-arrow" />
                  </div>
                  <p className="discover-desc">{item.description || 'A new release shared on orbit.'}</p>
                  <div className="discover-by">
                    <span className="avatar sm">{initials(item.creator.name)}</span>
                    <span>
                      <strong>{item.creator.name}</strong> <small>@{item.creator.handle}</small>
                    </span>
                  </div>
                  {item.previewTracks.length > 0 && (
                    <div className="discover-preview">
                      {item.previewTracks.map((track, i) => (
                        <span key={`${track.title}-${i}`}>
                          <em>{pad2(i + 1)}</em>
                          {track.title}
                          <small>{formatDuration(track.duration)}</small>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="discover-meta">
                    <span>
                      {pluralize(item.trackCount, 'track')} · {formatLongDuration(item.duration)}
                    </span>
                    <span>
                      <Headphones size={13} /> {formatNumber(item.plays)}
                    </span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}

        <section className="share-cta discover-cta">
          <div>
            <span className="eyebrow">[ your turn ]</span>
            <h2>Your next song needs a quiet place to grow.</h2>
            <p>orbit keeps your demos, versions, notes, and listening links together in one calm studio.</p>
          </div>
          <a href="/" className="btn btn-lime btn-lg">
            Open your studio <ArrowUpRight size={16} />
          </a>
        </section>
      </main>

      <footer className="public-footer">
        <div className="public-footer-brand">
          <Logo />
          <p>always in rotation.</p>
        </div>
        <div className="public-footer-links">
          <a href="/discover">Discover</a>
          <a href="/">Open your studio</a>
        </div>
      </footer>
    </div>
  );
}
