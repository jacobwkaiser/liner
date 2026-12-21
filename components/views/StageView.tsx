'use client';

import { LayoutGrid, Orbit, Pause, Play, Plus, Search, ZoomIn, ZoomOut, LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import { Logo } from '../Logo';
import { SpaceBackdrop, SpaceGrainOverlay } from './SpaceBackdrop';

type StageViewProps = {
  data: LibraryData;
  currentId: string | null;
  isPlaying: boolean;
  onAddTrack: () => void;
  onOpenTrack: (trackId: string) => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
};

const BASE = 144; // every cover is laid out at this size, then scaled
const FLIGHT_MS = 1100;

// Intro timeline, in ms: text shuffles, covers stack up in the middle, then fly out to float.
const ZOOM_MIN = -2;
const ZOOM_MAX = 40;
const NEAR = 0.22;
const STAR_START = 4.2;
const STAR_END = 3.25;
const smooth = (v: number) => v * v * (3 - 2 * v);
const DEPTH_SPAN = 4;
const INTRO = { stackAt: 1100, pop: 280, hold: 320, fly: 1150, spread: 350 };
let introPlayed = false; // play once per page load, not every time you come back home

const SHUFFLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&%$#@+*';
const randomGlyph = () => SHUFFLE_GLYPHS[Math.floor(Math.random() * SHUFFLE_GLYPHS.length)];

/** The name scrambles for a moment, then settles letter by letter. */
function ShuffleWord({ leaving }: { leaving: boolean }) {
  const final = 'LINER';
  const [text, setText] = useState(() => final.replace(/./g, randomGlyph));
  const [stacking, setStacking] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => {
      const t = performance.now() - start;
      const next = final
        .split('')
        .map((ch, i) => (t > 380 + i * 110 ? ch : randomGlyph()))
        .join('');
      setText(next);
      if (t > INTRO.stackAt - 150) setStacking(true);
      if (next === final && t > 1000) window.clearInterval(id);
    }, 55);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className={cn('stage-intro-word', stacking && 'is-stacking', leaving && 'is-leaving')} aria-hidden="true">
      {text}
    </div>
  );
}

/** Stable 0..1 pseudo-random numbers from a string, so each cover keeps its own orbit. */
function seeded(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Where each cover lands in grid view: four columns on desktop, fewer on smaller screens. */
function gridLayout(width: number, count: number) {
  const cols = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const gap = width >= 600 ? 48 : 20;
  const pad = width >= 600 ? 48 : 24;
  const size = Math.min(BASE, (width - pad * 2 - gap * (cols - 1)) / cols);
  const gridWidth = cols * size + (cols - 1) * gap;
  const rowPitch = size + 104;
  const rows = Math.max(1, Math.ceil(count / cols));
  const top = 128;
  return {
    cols,
    size,
    left: (width - gridWidth) / 2,
    colPitch: size + gap,
    rowPitch,
    top,
    height: top + rows * rowPitch + 110,
  };
}

export function StageView({ data, currentId, isPlaying, onAddTrack, onOpenTrack, onPlayTrack }: StageViewProps) {
  const [mode, setMode] = useState<'orbit' | 'grid'>('orbit');
  const [introPhase, setIntroPhase] = useState<'play' | 'fly' | 'done'>(() =>
    introPlayed || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      ? 'done'
      : 'play',
  );
  const skipRef = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  // Camera position along the way in: 0 = the resting view, up to ZOOM_MAX = deep into the back.
  const zoomRef = useRef({ target: 0, cur: 0 });
  const introPhaseRef = useRef(introPhase);
  introPhaseRef.current = introPhase;
  const searchOpenRef = useRef(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const coverRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const metaRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const starRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  // Drag offset in px (target eases into cur); only meaningful while zoomed in.
  const panRef = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  const modeRef = useRef(mode);
  modeRef.current = mode;
  searchOpenRef.current = searchOpen;

  const tracks = useMemo(() => data.tracks.filter((t) => !t.deletedAt), [data.tracks]);
  const projectNames = useMemo(() => new Map(data.projects.map((p) => [p.id, p.title])), [data.projects]);
  const queueIds = useMemo(() => tracks.map((t) => t.id), [tracks]);

  // Each track gets its own depth and orbit. Far = small, soft and faint; near = larger and sharper.
  const orbits = useMemo(
    () =>
      tracks.map((track, index) => {
        const depth = 0.15 + 0.85 * seeded(track.id, 1);
        return {
          id: track.id,
          depth,
          angle0: ((index + seeded(track.id, 2) * 0.6) / Math.max(tracks.length, 1)) * Math.PI * 2,
          rx: 0.2 + 0.3 * seeded(track.id, 3),
          ry: 0.18 + 0.3 * seeded(track.id, 4),
          speed: (0.018 + 0.03 * seeded(track.id, 5)) * (seeded(track.id, 6) > 0.5 ? 1 : -1),
          bob: 6 + 10 * seeded(track.id, 7),
          phase: seeded(track.id, 8) * Math.PI * 2,
          size: 38 + 116 * depth * depth,
          delay: (index / Math.max(tracks.length, 1)) * 0.3,
        };
      }),
    [tracks],
  );

  // One animation loop moves every cover between its orbit position and its grid cell.
  useEffect(() => {
    const scroller = scrollRef.current;
    const canvas = canvasRef.current;
    if (!scroller || !canvas) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let progress = modeRef.current === 'grid' ? 1 : 0; // 0 = orbit, 1 = grid
    let last = performance.now();
    const start = last;
    let canvasH = 0;
    let raf = 0;

    const n = orbits.length;
    const per = Math.min(100, 900 / Math.max(n, 1));
    const flyAt = INTRO.stackAt + Math.max(n - 1, 0) * per + INTRO.pop + INTRO.hold;
    const endAt = flyAt + INTRO.fly + INTRO.spread;
    let introOn = !reduce && !introPlayed && n > 0;
    let introStart = performance.now();
    let flyStarted = false;
    if (!introOn) setIntroPhase('done');

    const frame = (now: number) => {
      const dt = now - last;
      last = now;
      const target = modeRef.current === 'grid' ? 1 : 0;
      if (reduce) progress = target;
      else progress = target > progress ? Math.min(target, progress + dt / FLIGHT_MS) : Math.max(target, progress - dt / FLIGHT_MS);
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const time = reduce ? 0 : (now - start) / 1000;

      const zoom = zoomRef.current;
      if (modeRef.current === 'grid' || introOn) zoom.target = 0;
      zoom.cur = reduce ? zoom.target : zoom.cur + (zoom.target - zoom.cur) * (1 - Math.exp(-dt / 130));
      const stageEl = scroller.parentElement;
      stageEl?.style.setProperty('--zoom', zoom.cur.toFixed(3));
      const pan = panRef.current;
      const lim = Math.min(scroller.clientWidth, scroller.clientHeight) * 0.9 * clamp01(zoom.cur / 2);
      const plen = Math.hypot(pan.tx, pan.ty);
      if (plen > lim) {
        pan.tx *= lim / plen;
        pan.ty *= lim / plen;
      }
      pan.x = reduce ? pan.tx : pan.x + (pan.tx - pan.x) * (1 - Math.exp(-dt / 110));
      pan.y = reduce ? pan.ty : pan.y + (pan.ty - pan.y) * (1 - Math.exp(-dt / 110));
      stageEl?.style.setProperty('--panx', pan.x.toFixed(1));
      stageEl?.style.setProperty('--pany', pan.y.toFixed(1));
      if (stageEl) {
        stageEl.dataset.zoomed = zoom.cur > 0.3 ? '1' : '0';
        stageEl.dataset.off = Math.abs(zoom.target) > 0.05 || plen > 2 ? '1' : '0';
      }

      let t = 0;
      if (introOn) {
        if (skipRef.current) {
          skipRef.current = false;
          if (now - introStart < flyAt) introStart = now - flyAt;
        }
        t = now - introStart;
        if (!flyStarted && t >= flyAt) {
          flyStarted = true;
          setIntroPhase('fly');
        }
        if (t >= endAt) {
          introOn = false;
          introPlayed = true;
          setIntroPhase('done');
        }
      }

      const w = scroller.clientWidth;
      const h = scroller.clientHeight;
      const grid = gridLayout(w, orbits.length);
      const wantH = progress > 0 || modeRef.current === 'grid' ? Math.max(h, grid.height) : h;
      if (wantH !== canvasH) {
        canvasH = wantH;
        canvas.style.height = `${wantH}px`;
      }
      if (progress === 0 && scroller.scrollTop !== 0) scroller.scrollTop = 0;

      const cx = w / 2;
      const cy = h / 2;
      const gs = grid.size / BASE;

      orbits.forEach((o, i) => {
        const cover = coverRefs.current.get(o.id);
        const meta = metaRefs.current.get(o.id);
        if (!cover || !meta) return;
        const e = ease(clamp01((progress - o.delay) / 0.7));

        const a = o.angle0 + time * o.speed;
        const par = 8 + 36 * o.depth;
        const ox = cx + Math.cos(a) * o.rx * w + pointer.x * par;
        const oy = cy + Math.sin(a) * o.ry * h + Math.sin(time * 0.35 + o.phase) * o.bob + pointer.y * par;
        const os = o.size / BASE;

        // Dolly toward the scene: far covers grow slowly, near ones rush past and fade out.
        const dist = 1 + (1 - o.depth) * 2.2;
        const zEff = zoom.cur * (1 - e);
        // Endless tunnel: a cover that passes the camera fades out and returns far in the back.
        const r = ((((dist - zEff - NEAR) % DEPTH_SPAN) + DEPTH_SPAN) % DEPTH_SPAN) + NEAR;
        const persp = Math.min(12, dist / r);
        // Size grows fully with the approach, but spacing only a little, so the back tracks
        // swell into view instead of sliding off the edges.
        const spread = 1 + (persp - 1) * 0.4;
        const panK = Math.min(2.4, 0.5 + 0.5 * persp);
        const zx = cx + (ox - cx) * spread + pan.x * panK;
        const zy = cy + (oy - cy) * spread + pan.y * panK;
        // Far away a track is just a star; as it approaches it swells and turns into the cover.
        const m = smooth(clamp01((STAR_START - r) / (STAR_START - STAR_END)));
        const nearFade = clamp01((r - NEAR) / 0.4);
        const starA = clamp01((DEPTH_SPAN + NEAR - r) / 0.3) * (1 - smooth(clamp01((m - 0.15) / 0.6)));
        const zs = os * persp * (0.12 + 0.88 * m);
        const farBlur = Math.min(1.4, r / 4);

        const gx = grid.left + (i % grid.cols) * grid.colPitch + grid.size / 2;
        const gy = grid.top + Math.floor(i / grid.cols) * grid.rowPitch + grid.size / 2;

        let x = lerp(zx, gx, e);
        let y = lerp(zy, gy, e);
        let s = lerp(zs, gs, e);
        const baseOpacity = lerp(0.5 + 0.5 * o.depth, 1, e) * lerp(nearFade * m, 1, e);
        const baseBlur = lerp((1 - o.depth) * 3 * farBlur, 0, e);
        let opacity = baseOpacity;
        let blur = baseBlur;
        let rot = 0;
        let z = Math.round(o.depth * 10);
        let hideMeta = (nearFade < 0.3 || m < 0.85) && e < 0.5;
        cover.style.pointerEvents = (nearFade < 0.3 || m < 0.6) && e < 0.5 ? 'none' : '';

        if (introOn) {
          // Stacked in the middle, each cover landing a beat after the last, then released
          // from the top of the pile into its own spot in the floating layout.
          const appear = clamp01((t - (INTRO.stackAt + i * per)) / INTRO.pop);
          const f = ease(clamp01((t - flyAt - (n - 1 - i) * (INTRO.spread / n)) / INTRO.fly));
          const stackSize = Math.min(176, w * 0.42) / BASE;
          const sx = cx + (seeded(o.id, 11) - 0.5) * 28;
          const sy = cy + (seeded(o.id, 12) - 0.5) * 24;
          const pop = 1 - Math.pow(1 - appear, 3);
          const ss = stackSize * lerp(0.8, 1, pop);
          x = lerp(sx, x, f);
          y = lerp(sy, y, f);
          s = lerp(ss, s, f);
          rot = (seeded(o.id, 13) - 0.5) * 8 * (1 - f);
          opacity = lerp(appear, baseOpacity, f);
          blur = lerp(0, baseBlur, f);
          if (f < 0.02) z = 100 + i;
          hideMeta = hideMeta || f < 0.9;
        }
        const px = s * BASE;

        cover.style.transform = `translate3d(${x - BASE / 2}px, ${y - BASE / 2}px, 0) rotate(${rot.toFixed(2)}deg) scale(${s})`;
        cover.style.opacity = String(opacity);
        cover.style.filter = blur < 0.05 ? 'none' : `blur(${blur.toFixed(2)}px)`;
        cover.style.zIndex = String(z);
        cover.style.setProperty('--b', e.toFixed(3));

        meta.style.transform = `translate3d(${x - px / 2}px, ${y + px / 2 + 12}px, 0)`;
        meta.style.width = `${Math.max(px, 132)}px`;
        meta.style.visibility = hideMeta ? 'hidden' : '';
        meta.style.setProperty('--b', e.toFixed(3));

        const star = starRefs.current.get(o.id);
        if (star) {
          const showStar = !introOn && e < 0.02 ? starA : 0;
          const sp = 5 + 12 * m;
          star.style.opacity = showStar.toFixed(3);
          star.style.width = star.style.height = `${sp.toFixed(1)}px`;
          star.style.transform = `translate3d(${(x - sp / 2).toFixed(1)}px, ${(y - sp / 2).toFixed(1)}px, 0)`;
        }
      });

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * -2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * -2;
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [orbits]);

  // Keyboard: Cmd/Ctrl+K opens search, Escape closes search first, then leaves the grid.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (modeRef.current === 'grid') setMode('orbit');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks.slice(0, 6);
    return tracks
      .filter((t) => `${t.title} ${projectNames.get(t.projectId ?? '') ?? ''}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [query, tracks, projectNames]);

  const openFromSearch = (trackId: string) => {
    closeSearch();
    onOpenTrack(trackId);
  };

  const isGrid = mode === 'grid';

  const recenter = () => {
    zoomRef.current.target = 0;
    panRef.current.tx = 0;
    panRef.current.ty = 0;
  };

  const nudgeZoom = (d: number) => {
    if (modeRef.current === 'grid' || introPhaseRef.current !== 'done') return;
    const z = zoomRef.current;
    z.target = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z.target + d));
  };

  // Scroll wheel, trackpad pinch, two-finger touch pinch and the +/- keys all move the camera.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const canZoom = () => modeRef.current !== 'grid' && introPhaseRef.current === 'done' && !searchOpenRef.current;
    const move = (d: number) => {
      const z = zoomRef.current;
      z.target = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z.target + d));
    };
    const onWheel = (e: WheelEvent) => {
      if (!canZoom()) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : 1;
      // a trackpad pinch arrives as ctrl+wheel with small deltas, so it gets a stronger gain
      move((-e.deltaY * unit * (e.ctrlKey ? 0.012 : 0.0028)));
    };
    const touches = new Map<number, { x: number; y: number }>();
    let pinchStart = 0;
    let zoomStart = 0;
    const spread = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    // Click-and-drag (or one-finger drag) pans the camera around while zoomed in.
    let drag: { id: number; sx: number; sy: number; tx: number; ty: number; moved: boolean } | null = null;
    let swallowClick = false;
    const onDown = (e: PointerEvent) => {
      swallowClick = false;
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          drag = null;
          pinchStart = spread();
          zoomStart = zoomRef.current.target;
          return;
        }
      }
      if (e.button !== 0 || !canZoom() || touches.size > 1) return;
      if ((e.target as HTMLElement).closest('.stage-top, .stage-zoom, .stage-center, .stage-search-layer')) return;
      const pan = panRef.current;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, tx: pan.tx, ty: pan.ty, moved: false };
    };
    const onMoveTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2 && pinchStart > 0 && canZoom()) {
          const next = zoomStart + Math.log2(spread() / pinchStart) * 1.6;
          zoomRef.current.target = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
        }
      }
      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        el.dataset.drag = '1';
        panRef.current.tx = drag.tx + dx;
        panRef.current.ty = drag.ty + dy;
      }
    };
    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      pinchStart = 0;
      if (drag && drag.id === e.pointerId) {
        swallowClick = drag.moved;
        drag = null;
        el.dataset.drag = '0';
      }
    };
    const onClickCapture = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!canZoom() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (e.key === '+' || e.key === '=') move(0.6);
      else if (e.key === '-' || e.key === '_') move(-0.6);
      else if (e.key === '0') {
        zoomRef.current.target = 0;
        panRef.current.tx = panRef.current.ty = 0;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('click', onClickCapture, true);
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMoveTouch);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('click', onClickCapture, true);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMoveTouch);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className={cn('stage', isGrid && 'is-grid', introPhase !== 'done' && 'is-intro', introPhase === 'play' && 'is-intro-play')}
      onPointerDown={() => {
        if (introPhase === 'play') skipRef.current = true;
      }}
    >
      <SpaceBackdrop />
      {introPhase !== 'done' && <ShuffleWord leaving={introPhase === 'fly'} />}

      <div className="stage-scroll" ref={scrollRef}>
        <div className="stage-canvas" ref={canvasRef}>
          {orbits.map((o) => {
            const track = tracks.find((t) => t.id === o.id);
            if (!track) return null;
            const live = currentId === track.id && isPlaying;
            return (
              <div key={o.id}>
                <div
                  className="stage-star"
                  aria-hidden="true"
                  ref={(el) => {
                    if (el) starRefs.current.set(o.id, el);
                    else starRefs.current.delete(o.id);
                  }}
                />
                <div
                  className={cn('stage-item', live && 'is-live')}
                  ref={(el) => {
                    if (el) coverRefs.current.set(o.id, el);
                    else coverRefs.current.delete(o.id);
                  }}
                  style={{ zIndex: Math.round(o.depth * 10) }}
                >
                  <button type="button" className="stage-cover" onClick={() => onOpenTrack(track.id)} aria-label={`Open ${track.title}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={track.artwork} alt="" draggable={false} />
                  </button>
                  <button
                    type="button"
                    className="stage-play"
                    tabIndex={isGrid ? 0 : -1}
                    onClick={() => onPlayTrack(track.id, queueIds)}
                    aria-label={`${live ? 'Pause' : 'Play'} ${track.title}`}
                  >
                    {live ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </button>
                </div>
                <div
                  className="stage-meta"
                  ref={(el) => {
                    if (el) metaRefs.current.set(o.id, el);
                    else metaRefs.current.delete(o.id);
                  }}
                >
                  <strong>{track.title}</strong>
                  <span>{track.projectId ? projectNames.get(track.projectId) ?? 'Single' : 'Single'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="stage-fade" aria-hidden="true" />
      <SpaceGrainOverlay />

      <header className="stage-top">
        <Logo />
        <div className="stage-tools">
          <button type="button" className="glass glass-round" onClick={() => setSearchOpen(true)} aria-label="Search tracks" title="Search">
            <Search size={17} />
          </button>
          <button
            type="button"
            className="glass glass-round"
            onClick={() => setMode(isGrid ? 'orbit' : 'grid')}
            aria-label={isGrid ? 'Show floating view' : 'Show all tracks as a grid'}
            aria-pressed={isGrid}
            title={isGrid ? 'Floating view' : 'Grid'}
          >
            {isGrid ? <Orbit size={17} /> : <LayoutGrid size={17} />}
          </button>
        </div>
      </header>

      <div className="stage-zoom">
        <button type="button" className="glass glass-round stage-recenter" onClick={recenter} aria-label="Back to centre" title="Back to centre">
          <LocateFixed size={17} />
        </button>
        <button type="button" className="glass glass-round" onClick={() => nudgeZoom(0.8)} aria-label="Zoom in" title="Zoom in">
          <ZoomIn size={17} />
        </button>
        <button type="button" className="glass glass-round" onClick={() => nudgeZoom(-0.8)} aria-label="Zoom out" title="Zoom out">
          <ZoomOut size={17} />
        </button>
      </div>

      <div className="stage-center">
        <button type="button" className="glass glass-round stage-add" onClick={onAddTrack} aria-label="Add track">
          <Plus size={isGrid ? 18 : 34} strokeWidth={isGrid ? 2 : 1.6} />
          <span className="stage-add-text">Add</span>
        </button>
        <span className="stage-add-label">Add track</span>
      </div>

      {searchOpen && (
        <div className="stage-search-layer" onMouseDown={closeSearch}>
          <div
            className="stage-search glass"
            role="dialog"
            aria-label="Search tracks"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <label className="stage-search-field">
              <Search size={18} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches[0]) openFromSearch(matches[0].id);
                }}
                placeholder="Search tracks"
                aria-label="Search tracks"
              />
            </label>
            <ul className="stage-search-results">
              {matches.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => openFromSearch(t.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.artwork} alt="" />
                    <span>
                      <strong>{t.title}</strong>
                      <small>{t.projectId ? projectNames.get(t.projectId) ?? 'Single' : 'Single'}</small>
                    </span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && <li className="stage-search-empty">No tracks match that.</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
