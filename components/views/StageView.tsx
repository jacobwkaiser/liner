'use client';

import { LayoutGrid, Link2, Orbit, Pause, Pin, Play, Plus, Search, SlidersHorizontal, ZoomIn, ZoomOut, LocateFixed } from 'lucide-react';
import dynamic from 'next/dynamic';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CUSTOMIZATION,
  isDefaultCustomization,
  readCustomization,
  saveCustomization,
  stageCssVars,
  sunCssVars,
  type Customization,
} from '@/lib/customize';
import { createSunMotion, type SunMotion } from '@/lib/liquidSun';
import { createSoundReader, loadSongSound, type SongSound } from '@/lib/songSound';
import type { SunGlobe } from '@/lib/sunGlobe';
import { cn, combinedRating } from '@/lib/format';
import type { LibraryData, Track } from '@/lib/types';
import { Logo } from '../Logo';
import { ProfileAvatar } from '../ProfileAvatar';
import { RatingBadge } from '../RatingBadge';
import { OrbitTour } from './OrbitTour';
import { StageStats } from './StageStats';
import { SunSphere } from './SunSphere';

const CustomizePanel = dynamic(() => import('./CustomizePanel').then((m) => m.CustomizePanel), { ssr: false });
import { SpaceBackdrop, SpaceGrainOverlay } from './SpaceBackdrop';
import { createTourCamera, type TourStop } from './tourCamera';

type StageViewProps = {
  data: LibraryData;
  arriving: boolean;
  touring: boolean;
  onTourChange: (active: boolean) => void;
  onLogOut: () => void;
  currentId: string | null;
  isPlaying: boolean;
  /** The song in the player, from your library or from Social. */
  playingTrack: Track | null;
  /** The exact playing time in seconds, read every frame. */
  getPlayTime: () => number;
  onAddTrack: () => void;
  onOpenSocial: () => void;
  onOpenTrack: (trackId: string) => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  /** Opens the profile editor. */
  onEditProfile: () => void;
};

const BASE = 144; // every cover is laid out at this size, then scaled
const FLIGHT_MS = 1100;

// Intro timeline, in ms: text shuffles, covers stack up in the middle, then fly out to float.
const ZOOM_MIN = -2.4; // far enough to see every song as a star around your sun
const ZOOM_MAX = 2.4;
const D0 = 14; // camera distance from the sun at rest
const PITCH0 = 0.6; // resting view angle, a little above the orbits
const PITCH_MAX = 1.45;
const CENTRE = { x: 0, y: 0, z: 0 }; // the sun
const SUN = 120;
const STAR_START = 38; // beyond this distance a track is only a star
const STAR_END = 26; // inside this it is a full cover
const smooth = (v: number) => v * v * (3 - 2 * v);
type Orbit = { R: number; inc: number; node: number; lift?: number };
/** A point on a tilted circular orbit around the sun, in world units (y is up). */
function orbitPoint(o: Orbit, th: number, spread = 1, tilt = 1): [number, number, number] {
  const x0 = o.R * spread * Math.cos(th);
  const z0 = o.R * spread * Math.sin(th);
  const y1 = z0 * Math.sin(o.inc * tilt) + (o.lift ?? 0);
  const z1 = z0 * Math.cos(o.inc * tilt);
  return [x0 * Math.cos(o.node) + z1 * Math.sin(o.node), y1, -x0 * Math.sin(o.node) + z1 * Math.cos(o.node)];
}

// The trail behind each CD: how far back along the orbit it reaches, and in how many pieces.
const TRAIL_ARC = 1.05;
const TRAIL_STEPS = 22;

const INTRO = { stackAt: 1100, pop: 280, hold: 320, fly: 1150, spread: 350 };
let introPlayed = false; // play once per page load, not every time you come back home

const SHUFFLE_GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789&%$#@+*';
const randomGlyph = () => SHUFFLE_GLYPHS[Math.floor(Math.random() * SHUFFLE_GLYPHS.length)];

/** The cover as it is printed on a CD: a small picture in the same big pixels as the sky. */
const CD_PIXELS = 72;
function CdArt({ src }: { src: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
    let stale = false;
    image.onload = () => {
      const g = ref.current?.getContext('2d');
      if (stale || !g) return;
      const n = CD_PIXELS;
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      g.clearRect(0, 0, n, n);
      g.imageSmoothingQuality = 'high';
      g.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, n, n);
      // A checker of darker dots, like the sky's shading, and a little of the night's colour.
      g.fillStyle = 'rgb(14 8 40 / 14%)';
      for (let y = 0; y < n; y++) for (let x = y & 1; x < n; x += 2) g.fillRect(x, y, 1, 1);
      g.fillStyle = 'rgb(40 24 92 / 10%)';
      g.fillRect(0, 0, n, n);
      // Cut the circle row by row, so its edge is stepped rather than smooth.
      for (let y = 0; y < n; y++) {
        const half = Math.round(Math.sqrt(Math.max(0, (n / 2) ** 2 - (y + 0.5 - n / 2) ** 2)));
        g.clearRect(0, y, n / 2 - half, 1);
        g.clearRect(n / 2 + half, y, n / 2 - half, 1);
      }
    };
    image.src = src;
    return () => {
      stale = true;
    };
  }, [src]);
  return <canvas ref={ref} className="cd-art" width={CD_PIXELS} height={CD_PIXELS} aria-hidden="true" />;
}

/** Height of the song's waveform at a point along it (0 to 1), from its saved peaks. */
function peakAt(peaks: number[], f: number) {
  if (!peaks.length) return 0.4;
  // Loud songs have nearly flat peaks, so the quiet parts are pushed down to give it some shape.
  const peak = peaks[Math.min(peaks.length - 1, Math.floor(f * peaks.length))];
  return Math.max(0.08, Math.min(1, peak) ** 2.2) * 1.15;
}

/** Small cached sparkle image for distant tracks, drawn on the orbit canvas. */
let starSpriteCache: HTMLCanvasElement | null = null;
function starSprite(): HTMLCanvasElement | null {
  if (starSpriteCache) return starSpriteCache;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 9;
  const g = c.getContext('2d');
  if (!g) return null;
  // A four-pointed pixel sparkle, the same shape as the big stars in the sky.
  g.fillStyle = 'rgba(196,214,255,0.4)';
  g.fillRect(3, 3, 3, 3);
  g.fillStyle = '#fff';
  g.fillRect(4, 4, 1, 1);
  for (let i = 1; i <= 4; i++) {
    g.globalAlpha = 1 - i * 0.2;
    g.fillRect(4 + i, 4, 1, 1);
    g.fillRect(4 - i, 4, 1, 1);
    g.fillRect(4, 4 + i, 1, 1);
    g.fillRect(4, 4 - i, 1, 1);
  }
  starSpriteCache = c;
  return c;
}

/** The name scrambles for a moment, settles letter by letter, then turns into the orbit logo. */
function ShuffleWord({ leaving }: { leaving: boolean }) {
  const final = 'orbit';
  const [text, setText] = useState(() => final.replace(/./g, randomGlyph));
  const [resolved, setResolved] = useState(false);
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
      if (next === final) setResolved(true);
      if (t > INTRO.stackAt - 150) setStacking(true);
      if (next === final && t > 1000) window.clearInterval(id);
    }, 55);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      className={cn('stage-intro-word', resolved && 'is-resolved', stacking && 'is-stacking', leaving && 'is-leaving')}
      aria-hidden="true"
    >
      <span className="stage-intro-text">{text}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="stage-intro-logo" src="/brand/orbit-logo-worn-white-no-reflection-no-tagline.png" alt="" draggable={false} />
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

export const StageView = memo(function StageView({ data, arriving, touring, onTourChange, onLogOut, currentId, isPlaying, playingTrack, getPlayTime, onAddTrack, onOpenSocial, onOpenTrack, onPlayTrack, onEditProfile }: StageViewProps) {
  const [mode, setMode] = useState<'orbit' | 'grid'>('orbit');
  const locked = arriving || touring;
  const [tourIndex, setTourIndex] = useState(0);
  const [readyStop, setReadyStop] = useState<TourStop | null>(null);
  const [introPhase, setIntroPhase] = useState<'play' | 'fly' | 'done'>(() =>
    locked || introPlayed || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      ? 'done'
      : 'play',
  );
  const skipRef = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  // Zoom: 0 = the resting distance from the sun, positive = closer, negative = further out.
  const zoomRef = useRef({ target: 0, cur: 0 });
  // Slow device mode: if frames keep arriving late, stop the heaviest effects so the
  // stage stays smooth. It only turns on, never flips back during a visit.
  const [lite, setLite] = useState(false);
  const liteRef = useRef(false);
  const introPhaseRef = useRef(introPhase);
  introPhaseRef.current = introPhase;
  const searchOpenRef = useRef(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Custom look: null until the saved value loads, so the default never overwrites it.
  const [custom, setCustom] = useState<Customization | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const look = custom ?? DEFAULT_CUSTOMIZATION;
  const customRef = useRef(look);
  customRef.current = look;
  const customOpenRef = useRef(customOpen);
  customOpenRef.current = customOpen;
  // Music stats: opens when you zoom all the way into your own star. `statsArmedRef` turns
  // true again once you pull back out, so closing the sheet does not open it straight away.
  const [statsOpen, setStatsOpen] = useState(false);
  const statsOpenRef = useRef(statsOpen);
  statsOpenRef.current = statsOpen;
  const statsArmedRef = useRef(true);
  const [statsLeaving, setStatsLeaving] = useState(false);
  const statsTimerRef = useRef<number | null>(null);
  // A small nudge appears while you zoom in close, before the stats open.
  const [zoomHint, setZoomHint] = useState(false);
  const zoomHintRef = useRef(false);
  useEffect(() => {
    setCustom(readCustomization());
  }, []);
  useEffect(() => {
    if (custom) saveCustomization(custom);
  }, [custom]);
  useEffect(() => {
    if (touring || arriving) {
      setCustomOpen(false);
      if (statsTimerRef.current !== null) {
        window.clearTimeout(statsTimerRef.current);
        statsTimerRef.current = null;
      }
      setStatsOpen(false);
      setStatsLeaving(false);
    }
  }, [touring, arriving]);
  useEffect(
    () => () => {
      if (statsTimerRef.current !== null) window.clearTimeout(statsTimerRef.current);
    },
    [],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const coverRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  // Each cover is printed on a CD that tilts as it floats. This is the part that tilts.
  const discRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const lightRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  // The CD under the mouse or keyboard focus turns to face you.
  const facingRef = useRef<string | null>(null);
  const playingRef = useRef(currentId);
  playingRef.current = currentId;
  const metaRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const sunWrapRef = useRef<HTMLDivElement>(null);
  const sunGlobe = useRef<SunGlobe | null>(null);
  const sunMotion = useRef<SunMotion | null>(null);
  // The song the liquid sun is moving to: its sound once studied, its saved waveform until then.
  const heardRef = useRef<{ track: Track; sound: SongSound | null } | null>(null);
  const soundUrl = playingTrack?.audioUrl;
  const listening = isPlaying && look.sun.liquid;
  useEffect(() => {
    if (!listening || !playingTrack) {
      heardRef.current = null;
      return;
    }
    const heard = { track: playingTrack, sound: null as SongSound | null };
    heardRef.current = heard;
    const stop = new AbortController();
    // Wait a moment, so skipping through songs does not fetch every one of them.
    const timer = window.setTimeout(() => {
      void loadSongSound(playingTrack.audioUrl, playingTrack.duration, stop.signal).then((sound) => {
        heard.sound = sound;
      });
    }, 500);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
    // Only a different song needs studying, not an edit to its details.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundUrl, listening]);
  // Orbit trails and distant track stars share one canvas behind the covers.
  const ringsRef = useRef<HTMLCanvasElement>(null);
  // Camera orbiting the sun: yaw goes all the way round, pitch tilts up and down. t* are targets.
  const camRef = useRef({ yaw: 0, pitch: PITCH0, ty: 0, tp: PITCH0, vy: 0, vp: 0, dragging: false });
  const modeRef = useRef(mode);
  modeRef.current = mode;
  searchOpenRef.current = searchOpen;

  const tracks = useMemo(() => data.tracks.filter((t) => !t.deletedAt), [data.tracks]);
  const projectNames = useMemo(() => new Map(data.projects.map((p) => [p.id, p.title])), [data.projects]);
  const queueIds = useMemo(() => tracks.map((t) => t.id), [tracks]);
  // Pinned songs come first in the square (grid) view, then tracks from pinned projects in
  // project order, then the rest follow in library order.
  const pinnedProjectIds = useMemo(
    () => new Set(data.projects.filter((p) => p.pinned && !p.deletedAt).map((p) => p.id)),
    [data.projects],
  );
  const gridIndex = useMemo(() => {
    const head: Track[] = [];
    const seen = new Set<string>();
    for (const t of tracks) {
      if (!t.pinned) continue;
      head.push(t);
      seen.add(t.id);
    }
    for (const p of data.projects) {
      if (!p.pinned || p.deletedAt) continue;
      for (const t of tracks) {
        if (t.projectId !== p.id || seen.has(t.id)) continue;
        head.push(t);
        seen.add(t.id);
      }
    }
    const order = [...head, ...tracks.filter((t) => !seen.has(t.id))];
    return new Map(order.map((t, i) => [t.id, i]));
  }, [tracks, data.projects]);
  // Each track orbits the sun on its own tilted ring: inner rings are quicker, outer ones slow.
  const orbits = useMemo(() => {
    const n = Math.max(tracks.length, 1);
    const order = [...tracks].sort((a, b) => seeded(a.id, 3) - seeded(b.id, 3));
    const rank = new Map(order.map((t, i) => [t.id, i]));
    const planeInc = (seeded('me', 5) - 0.5) * 0.9;
    const planeNode = seeded('me', 9) * Math.PI * 2;
    // Rings sit in evenly spaced lanes (with a small nudge inside each lane), so a track
    // always has its own ring and two orbits never share or collide on the same path.
    const spacing = n > 1 ? 4.4 / (n - 1) : 0;
    return tracks.map((track, index) => {
      const depth = 0.15 + 0.85 * seeded(track.id, 1);
      const lane = Math.max(0, Math.min(n - 1, (rank.get(track.id) ?? 0) + (seeded(track.id, 4) - 0.5) * 0.56));
      const R = 3.1 + spacing * lane;
      return {
        id: track.id,
        track,
        gi: gridIndex.get(track.id) ?? index, // slot in the grid: pinned songs and pinned projects first
        depth,
        R,
        // Each orbit gets its own tilt, turn and lift, so the rings sit at different
        // heights instead of one flat disc.
        inc: planeInc + (seeded(track.id, 6) - 0.5) * 1.1,
        node: planeNode + (seeded(track.id, 8) - 0.5) * 2.2,
        lift: (seeded(track.id, 7) - 0.5) * 2.6,
        theta0: (index / n) * Math.PI * 2 + seeded(track.id, 2) * 0.5,
        omega: 0.22 / Math.pow(R, 1.5),
        size: 38 + 116 * depth * depth,
        delay: (index / n) * 0.3,
      };
    });
  }, [tracks, gridIndex]);

  // Follow two real covers, prioritising larger artwork. An empty library can
  // still tour the sun and the flight home.
  const examples = useMemo(() => {
    const [play, share] = [...orbits].sort((a, b) => b.size - a.size);
    return { play, share: share ?? play };
  }, [orbits]);
  const stops: TourStop[] = examples.play
    ? ['sun', 'play', 'share', 'home']
    : ['sun', 'home'];
  const stop = touring ? stops[tourIndex] : null;
  const stopRef = useRef(stop);
  stopRef.current = stop;

  // One animation loop moves every cover between its orbit position and its grid cell.
  useEffect(() => {
    const scroller = scrollRef.current;
    const canvas = canvasRef.current;
    if (!scroller || !canvas) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motion = (sunMotion.current ??= createSunMotion(reduce));
    const reader = createSoundReader();
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let progress = modeRef.current === 'grid' ? 1 : 0; // 0 = orbit, 1 = grid
    let last = performance.now();
    const start = last;
    const tourCamera = createTourCamera(D0);
    let shown: TourStop | null = null;
    let canvasH = 0;
    let raf = 0;
    let frameNo = 0;
    let lastZoom = '';
    let lastPanx = '';
    let lastPany = '';
    let lastOff = '';
    let lastRingOpacity = '';
    let slowStreak = 0;

    // Cache element styles so the loop only touches the DOM when a value really changes.
    const styleCache = new WeakMap<HTMLElement | SVGElement, Record<string, string>>();
    const setCss = (el: HTMLElement | SVGElement, key: string, value: string) => {
      let cache = styleCache.get(el);
      if (!cache) {
        cache = {};
        styleCache.set(el, cache);
      }
      if (cache[key] === value) return;
      cache[key] = value;
      if (key.charCodeAt(0) === 45) el.style.setProperty(key, value);
      else if (key === 'transform') el.style.transform = value;
      else if (key === 'opacity') el.style.opacity = value;
      else if (key === 'visibility') el.style.visibility = value;
      else if (key === 'width') el.style.width = value;
      else if (key === 'height') el.style.height = value;
      else if (key === 'filter') el.style.filter = value;
      else if (key === 'pointerEvents') el.style.pointerEvents = value;
      else if (key === 'zIndex') el.style.zIndex = value;
    };
    // Read the stage size on resize only, not every frame.
    let w = scroller.clientWidth;
    let h = scroller.clientHeight;
    const resizeObserver = new ResizeObserver(() => {
      w = scroller.clientWidth;
      h = scroller.clientHeight;
    });
    resizeObserver.observe(scroller);
    // The orbit canvas only redraws when the camera or the look changes.
    let ringCam = '';
    // Distant track stars wait here until the orbit canvas paints them (x, y, size, alpha).
    const starQueue: number[] = [];
    // How far each CD has turned to face you, and how tall each orbit's waveform has grown (0 to 1).
    const facing = new Map<string, number>();
    // How bright the trails behind the CDs are right now (0 to 1).
    let trail = 0;
    const waves = new Map<string, number>();
    // The sky's zoom and pan variables are written straight onto the two layers that use
    // them, so changing them does not restyle the whole sky.
    let skyHost: HTMLElement | null = null;
    let skyNebula: HTMLElement | null = null;
    let skyStarsEl: HTMLElement | null = null;

    const n = orbits.length;
    const per = Math.min(100, 900 / Math.max(n, 1));
    const flyAt = INTRO.stackAt + Math.max(n - 1, 0) * per + INTRO.pop + INTRO.hold;
    const endAt = flyAt + INTRO.fly + INTRO.spread;
    // The first visit's logo-to-sun reveal already starts in the 'done' phase.
    let introOn = !reduce && introPhaseRef.current !== 'done' && n > 0;
    let introStart = performance.now();
    let flyStarted = false;
    if (!introOn) {
      introPlayed = true;
      setIntroPhase('done');
    }

    const frame = (now: number) => {
      const dt = now - last;
      last = now;
      frameNo++;
      // A frame is late when the next callback comes late (dt) or when the browser
      // reaches this callback late (lag). Several late frames in a row mean the device
      // is struggling, so switch to the lighter effects. Ignore very long gaps from
      // tab switches and give the first half second of the page some slack.
      const lag = performance.now() - now;
      const camNow = camRef.current;
      // Do not change the effects while the camera is moving. Flipping to the lighter
      // look in the middle of a zoom looks like a glitch or a flicker.
      const zoomNow = zoomRef.current;
      const inGesture =
        camNow.dragging ||
        Math.abs(zoomNow.target - zoomNow.cur) > 0.01 ||
        Math.abs(camNow.ty - camNow.yaw) > 0.004 ||
        Math.abs(camNow.tp - camNow.pitch) > 0.004;
      if (!reduce && !liteRef.current && !inGesture && now - start > 500) {
        const slow = (dt > 34 && dt < 500) || (lag > 45 && lag < 500);
        if (slow) slowStreak++;
        else if (dt <= 34 && lag <= 45) slowStreak = Math.max(0, slowStreak - 2);
        if (slowStreak >= 10 || (slow && slowStreak >= 3 && (dt > 120 || lag > 100))) {
          liteRef.current = true;
          setLite(true);
        }
      }
      const target = modeRef.current === 'grid' ? 1 : 0;
      if (reduce) progress = target;
      else progress = target > progress ? Math.min(target, progress + dt / FLIGHT_MS) : Math.max(target, progress - dt / FLIGHT_MS);
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const time = reduce ? 0 : (now - start) / 1000;
      const set = customRef.current;

      const zoom = zoomRef.current;
      if (modeRef.current === 'grid' || introOn) zoom.target = 0;
      zoom.cur = reduce ? zoom.target : zoom.cur + (zoom.target - zoom.cur) * (1 - Math.exp(-dt / 130));
      // Zooming all the way into your star opens the stats sheet. It re-arms only after you
      // zoom out a fair way, so closing the sheet does not open it straight away.
      const statsReady =
        !stopRef.current &&
        !introOn &&
        modeRef.current !== 'grid' &&
        !searchOpenRef.current &&
        !customOpenRef.current &&
        !statsOpenRef.current;
      if (statsReady) {
        if (zoom.cur < ZOOM_MAX - 0.75) statsArmedRef.current = true;
        const near = zoom.cur > 1.15 && zoom.cur < ZOOM_MAX - 0.02;
        if (near !== zoomHintRef.current) {
          zoomHintRef.current = near;
          setZoomHint(near);
        }
        if (statsArmedRef.current && zoom.target >= ZOOM_MAX - 0.02 && zoom.cur >= ZOOM_MAX - 0.07) {
          statsArmedRef.current = false;
          zoomHintRef.current = false;
          statsOpenRef.current = true;
          setZoomHint(false);
          setSearchOpen(false);
          setCustomOpen(false);
          setStatsLeaving(false);
          setStatsOpen(true);
        }
      } else if (zoomHintRef.current) {
        zoomHintRef.current = false;
        setZoomHint(false);
      }
      const cam = camRef.current;
      // True while the camera or zoom is moving. Used to skip costly work mid-gesture.
      const moving =
        introOn ||
        !!stopRef.current ||
        Math.abs(zoom.target - zoom.cur) > 0.01 ||
        Math.abs(cam.ty - cam.yaw) > 0.004 ||
        Math.abs(cam.tp - cam.pitch) > 0.004;
      if (set.motion.autoOrbit && !reduce && !cam.dragging && !stopRef.current && !introOn && modeRef.current !== 'grid') {
        // dt is in milliseconds; a full slow circle takes a few minutes at 1x. Cap a long
        // pause (tab switch) so the camera never leaps forward when the tab wakes up.
        cam.ty += (Math.min(dt, 100) / 1000) * 0.055 * set.motion.autoSpeed;
      }
      if (!cam.dragging && (Math.abs(cam.vy) > 1e-6 || Math.abs(cam.vp) > 1e-6)) {
        cam.ty += cam.vy * dt;
        cam.tp += cam.vp * dt;
        const k = Math.exp(-dt / 420);
        cam.vy *= k;
        cam.vp *= k;
      }
      cam.tp = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, cam.tp));
      const ca = reduce ? 1 : 1 - Math.exp(-dt / 90);
      cam.yaw += (cam.ty - cam.yaw) * ca;
      cam.pitch += (cam.tp - cam.pitch) * ca;
      const vs = Math.min(1.3, Math.max(0.42, Math.min(w / 1280, h / 760)));
      const distance = D0 * Math.exp(-0.55 * zoom.cur);
      const destination = stopRef.current;
      const subject = destination === 'play' || destination === 'share' ? examples[destination] : null;
      const shot = tourCamera(
        destination, now, { x: 0, y: 0, z: 0, yaw: cam.yaw, pitch: cam.pitch, distance, framing: 0 },
        reduce, w, h, vs,
        (lead) =>
          subject
            ? {
                position: orbitPoint(
                  subject,
                  subject.theta0 + time * subject.omega * set.orbits.speed - lead * 1.3,
                  set.orbits.spread,
                  set.orbits.tilt,
                ),
                size: subject.size * set.orbits.planetSize,
              }
            : { position: [0, 0, 0], size: SUN * set.sun.size },
      );
      const attention = shot?.attention;
      const highlighted = attention === 'play' || attention === 'share' ? examples[attention] : null;
      const ready = shot?.ready ? destination : null;
      if (ready !== shown) {
        shown = ready;
        setReadyStop(ready);
      }
      const foc = shot ?? CENTRE;
      const { yaw, pitch } = shot ?? cam;
      const D = shot?.distance ?? distance;
      // The star is a real sphere: the stage turns it with the camera so every angle
      // shows a new face, with features that wrap round the limb.
      const spinTime = reduce || liteRef.current ? 0 : time;
      const stageEl = scroller.parentElement;
      const skyZoom = shot ? Math.log(D0 / D) / 0.55 : zoom.cur;
      // Only touch the sky variables when they really move, so the page is not restyled every frame.
      const zoomStr = Math.min(3, Math.max(-1, skyZoom)).toFixed(2);
      const panxStr = String(Math.round(Math.sin(yaw) * 600));
      const panyStr = String(Math.round((pitch - PITCH0) * 500));
      if (stageEl) {
        if (!skyHost || !skyHost.isConnected) {
          // The sky is replaced when the look changes, so find its pieces again.
          skyHost = stageEl.querySelector<HTMLElement>('.stage-sky');
          skyNebula = skyHost?.querySelector<HTMLElement>('.space-nebula') ?? null;
          skyStarsEl = skyHost?.querySelector<HTMLElement>('.space-stars') ?? null;
          lastZoom = '';
          lastPanx = '';
          lastPany = '';
        }
        // The nebula is a heavy layer, so while moving it only repositions every other frame.
        // The last value is always written once the camera settles.
        if (!moving || (frameNo & 1) === 0) {
          if (zoomStr !== lastZoom) {
            lastZoom = zoomStr;
            skyNebula?.style.setProperty('--zoom', zoomStr);
            skyStarsEl?.style.setProperty('--zoom', zoomStr);
          }
          if (panxStr !== lastPanx) {
            lastPanx = panxStr;
            skyNebula?.style.setProperty('--panx', panxStr);
            skyStarsEl?.style.setProperty('--panx', panxStr);
          }
          if (panyStr !== lastPany) {
            lastPany = panyStr;
            skyNebula?.style.setProperty('--pany', panyStr);
            skyStarsEl?.style.setProperty('--pany', panyStr);
          }
        }
        const off = Math.abs(zoom.target) > 0.05 || Math.abs(Math.sin(cam.ty / 2)) > 0.01 || Math.abs(cam.tp - PITCH0) > 0.02;
        const offStr = off ? '1' : '0';
        if (offStr !== lastOff) {
          lastOff = offStr;
          stageEl.dataset.off = offStr;
        }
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

      const grid = gridLayout(w, n);
      const wantH = progress > 0 || modeRef.current === 'grid' ? Math.max(h, grid.height) : h;
      if (wantH !== canvasH) {
        canvasH = wantH;
        canvas.style.height = `${wantH}px`;
        if (wantH === h && scroller.scrollTop !== 0) scroller.scrollTop = 0;
      }

      const cx = w / 2 + (shot?.offsetX ?? 0);
      const cy = h / 2 + (shot?.offsetY ?? 0);
      const gs = grid.size / BASE;

      // Camera: orbit around the sun (the origin), looking at it from distance D.
      const F = 80 * D0 * vs;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const sinP = Math.sin(pitch);
      const cosP = Math.cos(pitch);
      const view = (px: number, py: number, pz: number): [number, number, number] => {
        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        return [x1, py * cosP + z1 * sinP, -py * sinP + z1 * cosP];
      };
      const stack: { zc: number; z: number; els: (HTMLElement | null)[] }[] = [];
      starQueue.length = 0;

      // While the camera is moving, the cover depth blur stays off: changing blur filters on
      // many covers every frame is very costly and made zooming stutter.
      // Where the sun is on screen, so the CDs are lit from the right side.
      const [sunX, sunY, sunZ] = view(-foc.x, -foc.y, -foc.z);
      const sunDepth = D + sunZ;
      const sunScale = F / Math.max(sunDepth, 0.9);
      const sunSx = cx + sunX * sunScale;
      const sunSy = cy - sunY * sunScale;
      const ol = set.orbits;
      orbits.forEach((o) => {
        const cover = coverRefs.current.get(o.id);
        const meta = metaRefs.current.get(o.id);
        if (!cover || !meta) return;
        const e = ease(clamp01((progress - o.delay) / 0.7));
        const [px0, py0, pz0] = orbitPoint(o, o.theta0 + time * o.omega * ol.speed, ol.spread, ol.tilt);
        const [vx, vy, vz] = view(px0 - foc.x, py0 - foc.y, pz0 - foc.z);
        const zc = D + vz;
        const fz = F / Math.max(zc, 0.9);
        const ox = cx + vx * fz;
        const oy = cy - vy * fz;
        // The playing CD grows, so you can always spot it.
        const size = lerp(o.size, Math.max(o.size, 116), waves.get(o.id) ?? 0);
        const os = ((size * ol.planetSize) / BASE) * (fz / 80);

        // Far away a track is just a star; as it approaches it swells and turns into the cover.
        const m = smooth(clamp01((STAR_START - zc) / (STAR_START - STAR_END)));
        const nearFade = clamp01((zc - 0.9) / 1.3);
        const starA = 1 - smooth(clamp01((m - 0.15) / 0.6));
        const zs = os * (0.12 + 0.88 * m);

        const gx = grid.left + (o.gi % grid.cols) * grid.colPitch + grid.size / 2;
        const gy = grid.top + Math.floor(o.gi / grid.cols) * grid.rowPitch + grid.size / 2;

        let x = lerp(ox, gx, e);
        let y = lerp(oy, gy, e);
        let s = lerp(zs, gs, e);
        const air = 0.55 + 0.45 * clamp01(1 - (zc - D) / 18);
        const baseOpacity = lerp(air, 1, e) * lerp(nearFade * m, 1, e);
        const baseBlur = lerp((1 - o.depth) * 2.4 * set.motion.depthBlur * clamp01((zc - D + 2) / 8), 0, e);
        let opacity = baseOpacity;
        let blur = baseBlur;
        let rot = 0;
        let introZ = 0;
        if (shot) {
          if (o === highlighted) {
            blur *= 1 - shot.emphasis;
            if (shot.emphasis > 0.5) introZ = 500;
          } else {
            opacity *= 1 - shot.emphasis * (attention === 'home' ? 0.12 : 0.62);
            opacity *= lerp(1, smooth(clamp01((zc - 2) / 4)), shot.framing);
          }
        }
        let hideMeta = (nearFade < 0.3 || m < 0.85) && e < 0.5;
        setCss(
          cover,
          'pointerEvents',
          (nearFade < 0.3 || m < 0.6) && e < 0.5 ? 'none' : '',
        );

        if (introOn) {
          const i = o.gi;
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
          if (f < 0.02) introZ = 100 + i;
          hideMeta = hideMeta || f < 0.9;
        }
        // Distant tracks are just small sparkles. They go on the orbit canvas, so they
        // never need DOM writes or their own page layers.
        const showStar = !introOn && e < 0.02 ? starA : 0;
        if (showStar > 0.001) starQueue.push(x, y, 5 + 12 * m, showStar);

        // A cover that is fully faded out (a faraway track) needs no
        // movement, blur or stacking work at all.
        if (baseOpacity < 0.004 && e < 0.02 && !shot) {
          setCss(cover, 'opacity', '0');
          setCss(cover, 'pointerEvents', 'none');
          setCss(meta, 'visibility', 'hidden');
          return;
        }
        const px = s * BASE;

        // The CD's tilt: a slow drift while it floats, flat when you point at it and in the grid.
        const disc = discRefs.current.get(o.id);
        if (disc) {
          const wantFace = facingRef.current === o.id ? 1 : 0;
          const wasFace = facing.get(o.id) ?? 0;
          const face = reduce ? wantFace : wasFace + (wantFace - wasFace) * (1 - Math.exp(-dt / 90));
          facing.set(o.id, face);
          const flown = introOn ? ease(clamp01((t - flyAt - (n - 1 - o.gi) * (INTRO.spread / n)) / INTRO.fly)) : 1;
          const lean = (1 - e) * (1 - face) * flown * (o === highlighted ? 1 - (shot?.emphasis ?? 0) : 1);
          const ph = seeded(o.id, 21) * Math.PI * 2;
          const tiltY = lean * 40 * Math.sin(ph + time * 0.35);
          const tiltX = lean * (16 + 14 * Math.sin(ph * 1.7 + time * 0.27));
          const light = lightRefs.current.get(o.id);
          if (light) setCss(light, 'transform', `rotate(${Math.round((Math.atan2(sunSy - oy, sunSx - ox) * 180) / Math.PI)}deg)`);
          setCss(disc, 'transform', lean < 0.004 ? 'none' : `perspective(520px) rotateX(${tiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(1)}deg)`);
        }

        setCss(cover, 'transform', `translate3d(${x - BASE / 2}px, ${y - BASE / 2}px, 0) rotate(${rot.toFixed(2)}deg) scale(${s})`);
        setCss(cover, 'opacity', opacity.toFixed(3));
        // Round the blur so the cover is not re-blurred every single frame.
        const qBlur = liteRef.current || moving || blur < 0.3 ? 0 : Math.round(blur * 4) / 4;
        setCss(cover, 'filter', qBlur === 0 ? 'none' : `blur(${qBlur.toFixed(2)}px)`);
        setCss(cover, '--b', e.toFixed(3));

        if (hideMeta) {
          // A hidden name needs no layout or movement work at all.
          setCss(meta, 'visibility', 'hidden');
        } else {
          const metaWidth = o === subject ? px : Math.max(px, 132);
          setCss(meta, 'transform', `translate3d(${x - px / 2}px, ${y + px / 2 + 12}px, 0)`);
          setCss(meta, 'width', `${Math.round(metaWidth)}px`);
          setCss(meta, 'visibility', '');
          setCss(meta, '--b', e.toFixed(3));
        }
        stack.push({ zc, z: introZ, els: [cover, meta] });
      });

      const sunEl = sunWrapRef.current;
      if (sunEl) {
        const ssBase = Math.min(8, Math.max(0.34, sunScale / 80));
        const ss = ssBase * set.sun.size;
        const passing = clamp01((sunDepth - 0.3) / 0.9);
        const hero = !highlighted;
        const fade = shot ? lerp(1, smooth(clamp01((sunDepth - 2) / 4)), shot.framing) : 1;
        // The glow's dots keep about the same size on screen however far away the star is.
        setCss(sunEl, '--dot', `${2 ** Math.ceil(Math.log2(4 / ss))}px`);
        const visible = passing * fade * (hero ? 1 : 1 - (shot?.emphasis ?? 0) * 0.68);
        // Pass the on-screen size so the globe never has to read layout in the frame loop.
        // At rest the slow surface spin only needs every other frame. While the camera
        // moves, every frame draws so dragging and zooming stay perfectly smooth.
        const heard = heardRef.current;
        const playedTo = heard ? getPlayTime() : 0;
        if (set.sun.liquid) {
          motion.coarse = liteRef.current;
          motion.hear(dt, !heard ? null : heard.sound ? reader.at(heard.sound, playedTo) : reader.rough(heard.track.peaks, playedTo, heard.track.duration));
        }
        const lively = heard !== null && !liteRef.current;
        if (sunGlobe.current && visible > 0.02 && ss * SUN >= 34 && (moving || lively || (frameNo & 1) === 0)) {
          sunGlobe.current.update(yaw, pitch, spinTime, SUN * ss, !moving, motion);
        }
        setCss(sunEl, 'transform', `translate3d(${sunSx - SUN / 2}px, ${sunSy - SUN / 2}px, 0) scale(${ss.toFixed(3)})`);
        setCss(sunEl, '--vis', visible.toFixed(3));
        // keep the name readable however small the sun gets
        // Snap the label scale and gap to small steps: changing them every tiny bit of zoom
        // makes the text re-rasterise and flicker on some screens.
        setCss(sunEl, '--inv', (Math.round(Math.min(4, 1 / ss) * 20) / 20).toFixed(2));
        // The name moves down to make room when the metal swells.
        const swell = set.sun.liquid ? (motion.grow - 1) * 165 : 0;
        setCss(sunEl, '--gap', String(Math.round(4 + 14 / ss + swell)));
        setCss(sunEl, 'pointerEvents', visible < 0.4 ? 'none' : '');
        const labelOn = shot?.ready && destination ? hero : (ssBase > 0.55 && ssBase < 1.7) || ssBase <= 0.4;
        const labStr = labelOn ? '1' : '0';
        setCss(sunEl, '--lab', labStr);
        if (sunEl.dataset.lab !== labStr) sunEl.dataset.lab = labStr;
        stack.push({ zc: sunDepth, z: hero && shot?.ready ? 500 : 0, els: [sunEl] });
      }

      // The trails behind the CDs, the playing song's waveform and distant track stars are
      // painted on one canvas. This is much faster than updating SVG paths on every frame.
      const rings = ringsRef.current;
      if (rings) {
        const ringOp = introOn ? '0' : String(1 - progress);
        if (ringOp !== lastRingOpacity) {
          lastRingOpacity = ringOp;
          rings.style.opacity = ringOp;
        }
        // Trails show at the usual distance and fade out when you zoom in close or pull far
        // back. They are quiet at rest and brighten while you drag to look around.
        const wantTrail = smooth(clamp01((D - 7) / 4)) * (1 - smooth(clamp01((D - 20) / 14))) * (cam.dragging ? 1 : 0.5);
        trail = reduce ? wantTrail : trail + (wantTrail - trail) * (1 - Math.exp(-dt / (wantTrail > trail ? 260 : 600)));
        if (introOn) trail = 0;
        const trailOn = trail > 0.01;
        const camKey = `${w.toFixed(0)}x${h.toFixed(0)}|${yaw.toFixed(4)}|${pitch.toFixed(4)}|${D.toFixed(3)}|${foc.x.toFixed(2)},${foc.y.toFixed(2)},${foc.z.toFixed(2)}|${F.toFixed(2)}|${cx.toFixed(1)},${cy.toFixed(1)}|${set.orbits.spread.toFixed(3)},${set.orbits.tilt.toFixed(3)}|${set.orbits.pathTint},${set.orbits.pathStyle},${set.orbits.pathOpacity},${set.orbits.pathWidth}|${ringOp === '0' ? 0 : 1}|${trailOn ? 1 : 0}|${orbits.length}`;
        // With the liquid sun off, the song you are playing draws its orbit as a waveform.
        let waving = false;
        for (const o of orbits) {
          const want = o.id === playingRef.current && !set.sun.liquid ? 1 : 0;
          const was = waves.get(o.id) ?? 0;
          if (was === want && !want) continue;
          const grown = was + (want - was) * (reduce ? 1 : 1 - Math.exp(-dt / 350));
          waves.set(o.id, !want && grown < 0.01 ? 0 : grown);
          waving = true;
        }
        if (camKey !== ringCam || starQueue.length > 0 || (ringOp !== '0' && (waving || (trailOn && (frameNo & 1) === 0)))) {
          ringCam = camKey;
          const cw = Math.max(1, Math.round(w));
          const ch = Math.max(1, Math.round(h));
          // Half size, then stretched, so the lines are made of the same big pixels as the sky.
          const rdpr = 0.5;
          const bw = Math.round(cw * rdpr);
          const bh = Math.round(ch * rdpr);
          if (rings.width !== bw || rings.height !== bh) {
            rings.width = bw;
            rings.height = bh;
          }
          const g2 = rings.getContext('2d');
          if (g2) {
            g2.setTransform(rdpr, 0, 0, rdpr, 0, 0);
            g2.clearRect(0, 0, cw, ch);
            g2.imageSmoothingEnabled = false;
            if (ringOp !== '0') {
              g2.lineCap = 'butt';
              g2.lineJoin = 'round';
              if (trailOn) {
                g2.strokeStyle = ol.pathTint;
                const dash = ol.pathStyle === 'dashed' ? [5, 9] : ol.pathStyle === 'dotted' ? [2, 8] : [];
                const base = Math.min(1, Math.max(0, ol.pathOpacity) * 5) * trail;
                for (const o of orbits) {
                  // The playing song has its waveform instead.
                  const own = base * (1 - (waves.get(o.id) ?? 0));
                  if (own < 0.01) continue;
                  const at = o.theta0 + time * o.omega * ol.speed;
                  let lastX = NaN;
                  let lastY = NaN;
                  let run = 0;
                  // From the CD backwards, each piece fainter and thinner than the one before.
                  for (let k = 0; k <= TRAIL_STEPS; k++) {
                    const back = k / TRAIL_STEPS;
                    const [qx, qy, qz] = orbitPoint(o, at - back * TRAIL_ARC, ol.spread, ol.tilt);
                    const [rx, ry, rz] = view(qx - foc.x, qy - foc.y, qz - foc.z);
                    const zr = D + rz;
                    if (zr < 1) {
                      lastX = NaN;
                      continue;
                    }
                    const fr = F / zr;
                    const bx = cx + rx * fr;
                    const by = cy - ry * fr;
                    if (!Number.isNaN(lastX)) {
                      g2.setLineDash(dash);
                      g2.lineDashOffset = run;
                      g2.globalAlpha = own * (1 - back) ** 2;
                      g2.lineWidth = Math.max(2, ol.pathWidth * 4 * (1 - back) * Math.min(1.4, fr / 80));
                      g2.beginPath();
                      g2.moveTo(lastX, lastY);
                      g2.lineTo(bx, by);
                      g2.stroke();
                      run += Math.hypot(bx - lastX, by - lastY);
                    }
                    lastX = bx;
                    lastY = by;
                  }
                }
                g2.setLineDash([]);
                g2.lineDashOffset = 0;
              }
              // The CD is the needle: what has played trails behind it, lit up, and the rest waits ahead.
              for (const o of orbits) {
                const grown = waves.get(o.id) ?? 0;
                if (grown < 0.015) continue;
                const length = o.track.duration || 1;
                const heard = clamp01(getPlayTime() / length);
                const at = o.theta0 + time * o.omega * ol.speed;
                const bars = Math.round(o.R * ol.spread * 30);
                const lit = set.sun.glow;
                let lastX = NaN;
                let lastY = NaN;
                for (let k = -1; k < bars; k++) {
                  const f = (k + 0.5) / bars;
                  const [qx, qy, qz] = orbitPoint(o, at + (f - heard) * Math.PI * 2, ol.spread, ol.tilt);
                  const [rx, ry, rz] = view(qx - foc.x, qy - foc.y, qz - foc.z);
                  const zr = D + rz;
                  if (zr < 1) {
                    lastX = NaN;
                    continue;
                  }
                  const fr = F / zr;
                  const bx = cx + rx * fr;
                  const by = cy - ry * fr;
                  const gap = Math.hypot(bx - lastX, by - lastY);
                  // Bars cross the orbit line. Where the orbit turns away from you they bunch up, so they thin out there.
                  if (k >= 0 && gap > 0.5) {
                    const tall = 0.24 * peakAt(o.track.peaks, f) * grown * fr;
                    const ux = (-(by - lastY) / gap) * tall;
                    const uy = ((bx - lastX) / gap) * tall;
                    g2.strokeStyle = f <= heard ? lit : ol.pathTint;
                    g2.globalAlpha = Math.min(1, (f <= heard ? 1 : 0.34) * grown * clamp01(gap / 7));
                    g2.lineWidth = Math.min(6, Math.max(2, gap * 0.42));
                    g2.beginPath();
                    g2.moveTo(bx - ux, by - uy);
                    g2.lineTo(bx + ux, by + uy);
                    g2.stroke();
                  }
                  lastX = bx;
                  lastY = by;
                }
              }
              g2.globalAlpha = 1;
            }
            if (starQueue.length) {
              const spr = starSprite();
              if (spr) {
                for (let i = 0; i < starQueue.length; i += 4) {
                  const sx = starQueue[i];
                  const sy = starQueue[i + 1];
                  const d = starQueue[i + 2] * 2.6;
                  g2.globalAlpha = Math.max(0, Math.min(1, starQueue[i + 3]));
                  g2.drawImage(spr, sx - d / 2, sy - d / 2, d, d);
                }
                g2.globalAlpha = 1;
              }
            }
          }
        }
      }

      // Nearer things are drawn on top.
      stack.sort((a, b) => b.zc - a.zc);
      stack.forEach((it, rank) => {
        const z = it.z || rank * 2 + 2;
        it.els.forEach((el) => {
          if (el) setCss(el, 'zIndex', String(z));
        });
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
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onMove);
    };
  }, [orbits, examples, getPlayTime]);

  // Keyboard: Cmd/Ctrl+K opens search, Escape closes search first, then the panel, then the grid.
  useEffect(() => {
    if (locked) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (statsOpen) setStatsOpen(false);
        setCustomOpen(false);
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (statsOpen) closeStats();
        else if (searchOpen) setSearchOpen(false);
        else if (customOpen) setCustomOpen(false);
        else if (modeRef.current === 'grid') setMode('orbit');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, locked, customOpen, statsOpen]);

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };

  // Close the stats sheet with a short fade and pull the camera back to your orbit.
  const closeStats = () => {
    zoomRef.current.target = 0;
    setStatsLeaving(true);
    if (statsTimerRef.current !== null) window.clearTimeout(statsTimerRef.current);
    statsTimerRef.current = window.setTimeout(() => {
      statsTimerRef.current = null;
      setStatsOpen(false);
      setStatsLeaving(false);
    }, 240);
  };

  // A track picked in the stats sheet opens its own page, with no closing fade needed.
  const openFromStats = (trackId: string) => {
    if (statsTimerRef.current !== null) {
      window.clearTimeout(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    zoomRef.current.target = 0;
    statsArmedRef.current = false;
    zoomHintRef.current = false;
    setZoomHint(false);
    setStatsLeaving(false);
    setStatsOpen(false);
    onOpenTrack(trackId);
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

  // Your sun adds a track, once you're close enough. From far out it brings you back first.
  const onSun = () => {
    if (zoomRef.current.cur < -1.2) zoomRef.current.target = 0;
    else onAddTrack();
  };

  const recenter = () => {
    zoomRef.current.target = 0;
    const cam = camRef.current;
    cam.vy = cam.vp = 0;
    cam.ty = Math.round(cam.ty / (Math.PI * 2)) * Math.PI * 2; // the short way round
    cam.tp = PITCH0;
  };

  const nudgeZoom = (d: number) => {
    if (modeRef.current === 'grid' || introPhaseRef.current !== 'done') return;
    const z = zoomRef.current;
    z.target = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z.target + d));
  };

  // Scroll wheel, trackpad pinch, two-finger touch pinch and the +/- keys all move the camera.
  useEffect(() => {
    if (locked) return;
    const el = stageRef.current;
    if (!el) return;
    const canZoom = () =>
      modeRef.current !== 'grid' &&
      introPhaseRef.current === 'done' &&
      !searchOpenRef.current &&
      !customOpenRef.current &&
      !statsOpenRef.current;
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
    let drag: { id: number; sx: number; sy: number; x: number; y: number; at: number; moved: boolean } | null = null;
    let swallowClick = false;
    const onDown = (e: PointerEvent) => {
      swallowClick = false;
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          if (drag || camRef.current.dragging) {
            camRef.current.vy = camRef.current.vp = 0;
            camRef.current.dragging = false;
            drag = null;
            el.dataset.drag = '0';
          }
          pinchStart = spread();
          zoomStart = zoomRef.current.target;
          return;
        }
      }
      if ((e.button !== 0 && e.button !== 2) || !canZoom() || touches.size > 1) return;
      if ((e.target as HTMLElement).closest('.stage-top, .stage-zoom, .stage-center, .stage-search-layer, .stage-stats-layer, .customize-layer, .customize-panel, .orbit-tour')) return;
      const cam = camRef.current;
      cam.vy = cam.vp = 0;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, at: performance.now(), moved: false };
    };
    const onMoveTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2 && pinchStart > 0 && canZoom()) {
          const next = zoomStart + Math.log2(spread() / pinchStart) * 1.6;
          zoomRef.current.target = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
          if (e.cancelable) e.preventDefault();
        }
      }
      if (drag && drag.id === e.pointerId) {
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
        drag.moved = true;
        if (e.cancelable) e.preventDefault();
        el.dataset.drag = '1';
        const cam = camRef.current;
        cam.dragging = true;
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        const dtm = Math.max(1, performance.now() - drag.at);
        drag.x = e.clientX;
        drag.y = e.clientY;
        drag.at = performance.now();
        // dragging right swings the view right: the camera goes round the other way
        cam.ty -= dx * 0.0065;
        cam.tp += dy * 0.0055;
        cam.vy = lerp(cam.vy, (-dx * 0.0065) / dtm, 0.5);
        cam.vp = lerp(cam.vp, (dy * 0.0055) / dtm, 0.5);
      }
    };
    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      pinchStart = 0;
      if (drag && drag.id === e.pointerId) {
        swallowClick = drag.moved && (e.pointerType !== 'mouse' || e.button !== 2);
        // let go mid-swing and it keeps drifting; stop first and it stays put
        if (performance.now() - drag.at > 90) camRef.current.vy = camRef.current.vp = 0;
        camRef.current.dragging = false;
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
      else if (e.key === '0') recenter();
    };
    // Some mobile browsers still claim a touch for page scrolling or page pinch zoom.
    // Block that over the stage so one finger turns the camera and two fingers zoom it.
    // Taps still work, and panels and the tour card stay scrollable.
    const onTouchMove = (e: TouchEvent) => {
      if (!canZoom() || e.touches.length === 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.stage-top, .stage-zoom, .stage-center, .stage-search-layer, .stage-stats-layer, .customize-layer, .customize-panel, .orbit-tour')) return;
      if (e.cancelable) e.preventDefault();
    };
    const onGesture = (e: Event) => {
      if (canZoom()) e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('click', onClickCapture, true);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('gesturestart', onGesture);
    el.addEventListener('gesturechange', onGesture);
    window.addEventListener('pointermove', onMoveTouch);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('click', onClickCapture, true);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('gesturestart', onGesture);
      el.removeEventListener('gesturechange', onGesture);
      window.removeEventListener('pointermove', onMoveTouch);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [locked]);

  const featured = stop === 'play' || stop === 'share' ? examples[stop] : null;
  const hasDock = !!currentId && tracks.some((t) => t.id === currentId);
  const lookIsDefault = isDefaultCustomization(look);
  return (
    <div
      ref={stageRef}
      inert={arriving}
      style={stageCssVars(look) as React.CSSProperties}
      data-sky="me"
      className={cn('stage', arriving && 'is-arriving', touring && 'is-touring', isGrid && 'is-grid', introPhase !== 'done' && 'is-intro', introPhase === 'play' && 'is-intro-play', lite && 'is-lite')}
      onPointerDown={() => {
        if (introPhase === 'play') skipRef.current = true;
      }}
      onContextMenu={(e) => {
        // right-drag steers the camera, so keep the browser's menu out of the way
        if (!isGrid && !searchOpen) e.preventDefault();
      }}
    >
      <div className="stage-sky">
        <SpaceBackdrop sky={look.sky} parallax={look.motion.parallax} lite={lite} />
      </div>
      {introPhase !== 'done' && <ShuffleWord leaving={introPhase === 'fly'} />}

      <div className="stage-scroll" ref={scrollRef} inert={touring}>
        <div className="stage-canvas" ref={canvasRef}>
          <canvas className="stage-rings" ref={ringsRef} aria-hidden="true" />
          <div className="stage-sun-wrap" ref={sunWrapRef} inert={isGrid}>
            <button
              type="button"
              className="stage-sun"
              style={sunCssVars(look.sun) as React.CSSProperties}
              data-churn={look.sun.churn > 0 ? '1' : '0'}
              data-pulse={look.sun.pulse > 0 ? '1' : '0'}
              data-listening={listening || undefined}
              onClick={onSun}
              aria-label="Add track"
            >
              <SunSphere sun={look.sun} globeRef={sunGlobe} />
              <Plus size={44} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className="stage-sun-label"
              aria-label="Open your profile"
              title="Open your profile"
              onClick={onEditProfile}
            >
              <ProfileAvatar name={data.user.name} avatar={data.user.avatar} size="xs" className="stage-sun-avatar" />
              {data.user.name}
            </button>
          </div>
          {orbits.map((o) => {
            const track = o.track;
            const live = currentId === track.id && isPlaying;
            // Combined star rating, shown under each cover in the square (grid) view.
            const rate = combinedRating(track);
            return (
              <div key={o.id}>
                <div
                  className={cn('stage-item', live && 'is-live')}
                  data-shape={look.orbits.shape}
                  data-halo={look.orbits.halo ? '1' : '0'}
                  ref={(el) => {
                    if (el) coverRefs.current.set(o.id, el);
                    else coverRefs.current.delete(o.id);
                  }}
                  onPointerEnter={() => {
                    facingRef.current = o.id;
                  }}
                  onPointerLeave={() => {
                    if (facingRef.current === o.id) facingRef.current = null;
                  }}
                  onFocus={(e) => {
                    if (e.target.matches(':focus-visible')) facingRef.current = o.id;
                  }}
                  onBlur={() => {
                    if (facingRef.current === o.id) facingRef.current = null;
                  }}
                  style={{ zIndex: Math.round(o.depth * 10), '--halo-color': look.sun.glow } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className="stage-cover"
                    ref={(el) => {
                      if (el) discRefs.current.set(o.id, el);
                      else discRefs.current.delete(o.id);
                    }}
                    onClick={() => onOpenTrack(track.id)}
                    aria-label={`Open ${track.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={track.artwork} alt="" draggable={false} decoding="async" />
                    <CdArt src={track.artwork} />
                    <span
                      className="cd-light"
                      aria-hidden="true"
                      ref={(el) => {
                        if (el) lightRefs.current.set(o.id, el);
                        else lightRefs.current.delete(o.id);
                      }}
                    />
                  </button>
                  {live && (
                    <span className="stage-live" aria-hidden="true">
                      <span className="stage-live-ring" />
                      <span className="stage-live-ring is-late" />
                      <span className="stage-live-eq">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    </span>
                  )}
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
                  className={cn('stage-meta', o === featured && stop === readyStop && 'tour-featured', live && 'is-live')}
                  ref={(el) => {
                    if (el) metaRefs.current.set(o.id, el);
                    else metaRefs.current.delete(o.id);
                  }}
                >
                  {o === featured && (
                    <div className="tour-cue">
                      {stop === 'play' ? <Play size={18} fill="currentColor" /> : <Link2 size={19} />}
                    </div>
                  )}
                  <strong>{track.title}</strong>
                  <span>
                    {(track.pinned || (track.projectId && pinnedProjectIds.has(track.projectId))) ? (
                      <Pin size={11} fill="currentColor" className="stage-meta-pin" aria-hidden="true" />
                    ) : null}
                    {track.projectId ? projectNames.get(track.projectId) ?? 'Single' : 'Single'}
                  </span>
                  {isGrid && rate.count > 0 ? (
                    <RatingBadge avg={rate.avg} count={rate.count} size={11} className="stage-meta-rating" />
                  ) : null}
                  {live && (
                    <span className="stage-live-now">
                      <i aria-hidden="true" />
                      Playing now
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="stage-fade" aria-hidden="true" />
      <SpaceGrainOverlay />

      <header className="stage-top" inert={touring}>
        <Logo label="Orbit profile" popoverTarget="stage-profile" />
        <div id="stage-profile" popover="auto" className="stage-profile">
          <button
            type="button"
            className="stage-profile-id"
            onClick={(e) => {
              e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
              onEditProfile();
            }}
            aria-label={`Open your profile (${data.user.name})`}
            title="Edit your profile"
          >
            <ProfileAvatar
              name={data.user.name}
              avatar={data.user.avatar}
              size="sm"
            />
            <span className="stage-profile-id-copy">
              <strong>{data.user.name}</strong>
              <span>@{data.user.handle}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={introPhase !== 'done'}
            onClick={(e) => {
              e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
              if (scrollRef.current) scrollRef.current.scrollTop = 0;
              setMode('orbit');
              recenter();
              onTourChange(true);
            }}
          >
            Replay tour
          </button>
          <button type="button" onClick={onLogOut}>Log out</button>
        </div>
        <div className="stage-tools">
          <button type="button" className="glass stage-social" onClick={onOpenSocial}>Social</button>
          {isGrid && (
            <button
              type="button"
              className="glass glass-round stage-edit-profile"
              onClick={onEditProfile}
              aria-label={`Edit profile (${data.user.name})`}
              title="Edit profile"
            >
              <ProfileAvatar
                name={data.user.name}
                avatar={data.user.avatar}
                size="sm"
              />
            </button>
          )}
          <button
            type="button"
            className={cn('glass glass-round stage-customize', customOpen && 'is-active', !lookIsDefault && 'has-dot')}
            onClick={() => {
              if (isGrid) setMode('orbit');
              setCustomOpen((v) => !v);
            }}
            aria-label="Customize your system"
            aria-pressed={customOpen}
            title="Customize"
          >
            <SlidersHorizontal size={17} />
          </button>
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

      <div className="stage-zoom" inert={touring}>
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

      <div className="stage-center" inert={!isGrid}>
        <button type="button" className="glass glass-round stage-add" onClick={onAddTrack} aria-label="Add track">
          <Plus size={18} strokeWidth={2} />
          <span className="stage-add-text">Add</span>
        </button>
      </div>

      {touring && (
        <OrbitTour
          stops={stops}
          index={tourIndex}
          ready={stop === readyStop}
          onStep={setTourIndex}
          onFinish={() => {
            setTourIndex(0);
            setReadyStop(null);
            onTourChange(false);
          }}
        />
      )}

      {customOpen && custom && (
        <CustomizePanel
          value={custom}
          onChange={setCustom}
          onClose={() => setCustomOpen(false)}
        />
      )}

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

      {statsOpen && (
        <StageStats
          data={data}
          currentId={currentId}
          isPlaying={isPlaying}
          leaving={statsLeaving}
          onClose={closeStats}
          onOpenTrack={openFromStats}
          onPlayTrack={onPlayTrack}
        />
      )}

      {zoomHint && !statsOpen && (
        <div className={cn('stage-zoom-hint glass', hasDock && 'has-dock')} role="status">
          <ZoomIn size={15} /> Keep zooming to open your music stats
        </div>
      )}
    </div>
  );
});
