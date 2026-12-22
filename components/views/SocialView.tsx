'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { apiRecordPlay, apiSocial, apiSocialChange, errorMessage } from '@/lib/client';
import { DEFAULT_CUSTOMIZATION, readCustomization, stageCssVars } from '@/lib/customize';
import { formatDuration, formatNumber, formatRelative } from '@/lib/format';
import { guestTracks, playId } from '@/lib/socialTracks';
import type { LibraryData, SocialPage, SocialPost, SocialSong, Track } from '@/lib/types';
import type { ToastTone, View } from '@/lib/views';
import { PortalNav } from '../PortalNav';
import type { ConfirmState } from '../Workspace';
import { SpaceBackdrop } from './SpaceBackdrop';

type Props = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  onTracks: (tracks: Track[]) => void;
  onLibraryChange: (data: LibraryData) => void;
  onNavigate: (view: View) => void;
  onOpenTrack: (id: string) => void;
  onAddTrack: () => void;
  onEditProfile: () => void;
  onLogOut: () => void;
  onConfirm: (confirm: ConfirmState) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
};

const DAY = 86_400_000;
const LONG_POST = 420;

const songSeconds = (song: SocialSong) => song.tracks.reduce((sum, t) => sum + t.duration, 0);

export function SocialView(props: Props) {
  const { data, currentId, isPlaying, onPlayTrack, onTracks, onLibraryChange, onNavigate, onOpenTrack, onConfirm, onNotify } = props;
  const [page, setPage] = useState<SocialPage | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState(DEFAULT_CUSTOMIZATION);
  const [writing, setWriting] = useState(false);
  const [blog, setBlog] = useState({ title: '', body: '' });
  const [opened, setOpened] = useState<string[]>([]);
  const blogTitle = useRef<HTMLInputElement>(null);

  const show = useCallback((next: SocialPage) => {
    setPage(next);
    onTracks(guestTracks(next.songs));
  }, [onTracks]);
  const load = useCallback(async () => {
    setError('');
    try {
      show(await apiSocial());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [show]);

  useEffect(() => {
    setLook(readCustomization());
    void load();
  }, [load]);
  useEffect(() => {
    if (writing) blogTitle.current?.focus();
  }, [writing]);

  /** Sends one change and shows the updated page. Returns whether it worked. */
  const change = async (what: Parameters<typeof apiSocialChange>[0], done: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      const next = await apiSocialChange(what);
      show(next.page);
      onLibraryChange(next.library);
      onNotify(done, 'success');
      return true;
    } catch (err) {
      onNotify(errorMessage(err), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  // ---------- Post a song ----------
  const mySongs = useMemo(
    () => data.tracks.filter((t) => !t.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.tracks],
  );
  const [picked, setPicked] = useState('');
  const [note, setNote] = useState('');
  const pick = mySongs.find((t) => t.id === picked) ?? mySongs[0];

  const postSong = async (event: FormEvent) => {
    event.preventDefault();
    if (pick && await change({ kind: 'song', trackId: pick.id, note }, `“${pick.title}” is on the page`)) setNote('');
  };
  const postBlog = async (event: FormEvent) => {
    event.preventDefault();
    if (await change({ kind: 'blog', ...blog }, 'Your post is up')) {
      setBlog({ title: '', body: '' });
      setWriting(false);
    }
  };
  const removeSong = (song: SocialSong) => onConfirm({
    title: `Take down “${song.title}”?`,
    message: 'It leaves the social page. The song stays in your library, and anyone who already has its link can still open it.',
    confirmLabel: 'Take down',
    tone: 'danger',
    action: async () => { await change({ kind: 'remove-song', token: song.token }, 'Taken down'); },
  });
  const removeBlog = (post: SocialPost) => onConfirm({
    title: `Delete “${post.title}”?`,
    message: 'This deletes the post for everyone. It cannot be undone.',
    confirmLabel: 'Delete post',
    tone: 'danger',
    action: async () => { await change({ kind: 'remove-blog', id: post.id }, 'Post deleted'); },
  });

  const report = (title: string, what: Parameters<typeof apiSocialChange>[0]) => onConfirm({
    title: `Report “${title}”?`,
    message: 'Use this for stolen music, spam or anything hateful or harmful. You won’t see the post again. If more people report it, it comes off the page for everyone.',
    confirmLabel: 'Report',
    tone: 'danger',
    action: async () => { await change(what, 'Reported. Thanks for telling us.'); },
  });

  // ---------- What to show ----------
  const words = query.trim().toLowerCase();
  const hit = (...parts: string[]) => !words || parts.join(' ').toLowerCase().includes(words);
  const songs = (page?.songs ?? []).filter((s) => hit(s.title, s.note, s.author.name, s.author.handle, ...s.tags));
  const posts = (page?.posts ?? []).filter((p) => hit(p.title, p.body, p.author.name, p.author.handle));
  const now = Date.now();
  const today = songs.filter((s) => now - Date.parse(s.postedAt) < DAY);
  const earlier = songs.filter((s) => now - Date.parse(s.postedAt) >= DAY);
  const quiet = [...(page?.songs ?? [])].filter((s) => !s.mine).sort((a, b) => a.plays - b.plays).slice(0, 3);
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    page?.songs.forEach((s) => s.tags.forEach((t) => counts.set(t.toLowerCase(), (counts.get(t.toLowerCase()) ?? 0) + 1)));
    return [...counts].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 24);
  }, [page]);

  const isLive = (song: SocialSong) => isPlaying && song.tracks.some((t) => playId(song, t.id) === currentId);
  const play = (song: SocialSong) => {
    const live = song.tracks.find((t) => playId(song, t.id) === currentId);
    const first = live ?? song.tracks[0];
    const queue = songs.includes(song) ? songs : [song];
    onPlayTrack(playId(song, first.id), queue.flatMap((s) => s.tracks.map((t) => playId(s, t.id))));
    if (!live && !song.mine && song.token) void apiRecordPlay(song.token, first.id).catch(() => undefined);
  };
  const surprise = () => {
    const others = (page?.songs ?? []).filter((s) => !s.tracks.some((t) => playId(s, t.id) === currentId));
    if (others.length) play(others[Math.floor(Math.random() * others.length)]);
  };

  const songRow = (song: SocialSong) => {
    const live = isLive(song);
    return (
      <article key={song.token || song.tracks[0].id} className="rt-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="rt-thumb" src={song.artwork} alt="" />
        <div className="social-song">
          <h3>
            {song.mine && song.trackCount === 1
              ? <button type="button" className="rt-link rt-title-link" onClick={() => onOpenTrack(song.tracks[0].id)}>{song.title}</button>
              : <button type="button" className="rt-link rt-title-link" onClick={() => play(song)}>{song.title}</button>}
          </h3>
          {song.note && <p>{song.note}</p>}
          {song.tags.length > 0 && (
            <p>
              Tags // {song.tags.map((t, i) => (
                <span key={t}>{i > 0 && ' : '}<button type="button" className="rt-link" onClick={() => setQuery(t)}>{t.toLowerCase()}</button></span>
              ))}
            </p>
          )}
          <p className="rt-meta">
            Added: {formatRelative(song.postedAt)} by{' '}
            <button type="button" className="rt-link" onClick={() => setQuery(song.author.handle)}>{song.author.handle}</button>
          </p>
          <p className="rt-meta">
            Runtime: {formatDuration(songSeconds(song))} | Plays: {formatNumber(song.plays)}
            {song.trackCount > 1 && ` | Album: ${song.trackCount} songs`}
          </p>
          <div className="social-actions">
            <button type="button" className="btn btn-sm" onClick={() => play(song)} aria-label={`${live ? 'Pause' : 'Play'} ${song.title}`}>
              {live ? 'Pause' : 'Play'}
            </button>
            {song.mine
              ? <button type="button" className="btn btn-sm" onClick={() => removeSong(song)}>Take Down</button>
              : <button type="button" className="rt-link" onClick={() => report(song.title, { kind: 'report-song', token: song.token })}>Report</button>}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="stage social" style={stageCssVars(look) as CSSProperties} data-sky="me">
      <div className="stage-sky"><SpaceBackdrop sky={look.sky} parallax={look.motion.parallax} /></div>
      <div className="social-scroll">
        <div className="social-page">
          <header>
            <PortalNav current="social" onNavigate={onNavigate} onEditProfile={props.onEditProfile} onLogOut={props.onLogOut} />
            <form className="social-search" role="search" onSubmit={(e) => e.preventDefault()}>
              <input type="search" aria-label="Search songs, people and posts" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button type="button" className="btn" onClick={surprise} disabled={!page?.songs.length}>Surprise Me</button>
            </form>
          </header>

          {words && (
            <p className="rt-note social-filter">
              Showing results for <strong>{query.trim()}</strong>.{' '}
              <button type="button" className="rt-link" onClick={() => setQuery('')}>Show everything</button>
            </p>
          )}

          <section className="rt-box" aria-labelledby="social-post">
            <h2 id="social-post" className="rt-bar">Post a Song</h2>
            {pick ? (
              <form className="social-post" onSubmit={postSong}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="rt-thumb" src={pick.artwork} alt="" />
                <div className="social-post-fields">
                  <label className="field">
                    <span className="field-label">Your song</span>
                    <select value={pick.id} onChange={(e) => setPicked(e.target.value)}>
                      {mySongs.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">What should people listen for?</span>
                    <input type="text" value={note} maxLength={280} placeholder="Is the bass too loud?" onChange={(e) => setNote(e.target.value)} />
                  </label>
                  <div className="social-post-foot">
                    <button type="submit" className="btn btn-primary" disabled={busy}>Post It</button>
                    <span className="rt-meta">Anyone can play it, even without an account. You can take it down anytime.</span>
                  </div>
                </div>
              </form>
            ) : (
              <div className="social-empty">
                <p>Add a song to your orbit first, then you can post it here.</p>
                <button type="button" className="btn btn-primary" onClick={props.onAddTrack}>Add Track</button>
              </div>
            )}
          </section>

          <div className="social-cols">
            <div className="social-songs">
              <section className="rt-box is-orange" aria-labelledby="social-today">
                <h2 id="social-today" className="rt-bar is-orange">Today&rsquo;s Songs</h2>
                {error ? (
                  <div className="social-empty">
                    <p className="rt-error">{error}</p>
                    <button type="button" className="btn" onClick={() => void load()}>Try Again</button>
                  </div>
                ) : !page ? <p className="social-empty">Loading&hellip;</p>
                  : today.length ? today.map(songRow)
                    : <p className="social-empty">{words ? 'No songs from today match that.' : 'Nothing posted today yet. Yours could be first.'}</p>}
              </section>
              {earlier.length > 0 && (
                <section className="rt-box" aria-labelledby="social-earlier">
                  <h2 id="social-earlier" className="rt-bar">Earlier</h2>
                  {earlier.map(songRow)}
                </section>
              )}
            </div>

            <aside className="social-side">
              {quiet.length > 0 && (
                <section className="rt-promo">
                  <h3>Needs more ears</h3>
                  <p>The fewest plays on the page. Give one a listen.</p>
                  <ul className="rt-bullets">
                    {quiet.map((s) => (
                      <li key={s.token || s.tracks[0].id}><button type="button" className="rt-link" onClick={() => play(s)}>{s.title}</button> by {s.author.name}</li>
                    ))}
                  </ul>
                </section>
              )}
              {tags.length > 0 && (
                <section className="rt-box">
                  <h2 className="rt-bar">Tags</h2>
                  <div className="social-tags">
                    {tags.map(([t, n]) => (
                      <button key={t} type="button" className="rt-link" style={{ fontSize: Math.min(22, 12 + n * 2) }} onClick={() => setQuery(t)}>{t}</button>
                    ))}
                  </div>
                </section>
              )}
            </aside>
          </div>

          <section className="rt-box" aria-labelledby="social-blog">
            <div className="rt-bar">
              <h2 id="social-blog">Blog</h2>
              {!writing && <button type="button" className="rt-link" onClick={() => setWriting(true)}>Write a Post</button>}
            </div>
            {writing && (
              <form className="social-write" onSubmit={postBlog}>
                <label className="field">
                  <span className="field-label">Title</span>
                  <input ref={blogTitle} type="text" required maxLength={120} value={blog.title} onChange={(e) => setBlog({ ...blog, title: e.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">Your post</span>
                  <textarea required rows={7} maxLength={5000} value={blog.body} onChange={(e) => setBlog({ ...blog, body: e.target.value })} />
                </label>
                <div className="social-post-foot">
                  <button type="submit" className="btn btn-primary" disabled={busy}>Post It</button>
                  <button type="button" className="btn" onClick={() => setWriting(false)}>Cancel</button>
                  <span className="rt-meta">Everyone on orbit can read this.</span>
                </div>
              </form>
            )}
            {page && !posts.length && !writing && (
              <p className="social-empty">{words ? 'No posts match that.' : 'No posts yet. Write the first one.'}</p>
            )}
            {posts.map((post) => {
              const long = post.body.length > LONG_POST && !opened.includes(post.id);
              return (
                <article key={post.id} className="social-entry">
                  <h3>{post.title}</h3>
                  <p className="rt-meta">
                    Posted: {formatRelative(post.createdAt)} by{' '}
                    <button type="button" className="rt-link" onClick={() => setQuery(post.author.handle)}>{post.author.handle}</button>
                    {' | '}
                    {post.mine
                      ? <button type="button" className="rt-link" onClick={() => removeBlog(post)}>Delete</button>
                      : <button type="button" className="rt-link" onClick={() => report(post.title, { kind: 'report-blog', id: post.id })}>Report</button>}
                  </p>
                  <p className="social-body">{long ? `${post.body.slice(0, LONG_POST).trimEnd()}… ` : post.body}
                    {long && <button type="button" className="rt-link" onClick={() => setOpened([...opened, post.id])}>Read the rest</button>}
                  </p>
                </article>
              );
            })}
          </section>
        </div>
      </div>
    </div>
  );
}
