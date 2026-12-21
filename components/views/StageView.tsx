'use client';

import { BadgeCheck, LayoutGrid, Link2, Orbit, Pause, Pin, Play, Plus, Search, SlidersHorizontal, ZoomIn, ZoomOut, LocateFixed } from 'lucide-react';
import dynamic from 'next/dynamic';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CUSTOMIZATION,
  isDefaultCustomization,
  pathDash,
  readCustomization,
  saveCustomization,
  stageCssVars,
  sunCssVars,
  type Customization,
} from '@/lib/customize';
import type { SunGlobe } from '@/lib/sunGlobe';
import { cn, initials } from '@/lib/format';
import { FRIENDS } from '@/lib/friends';
import { combinedRating } from '@/lib/format';
import { SHOWCASE_LOOK, showcaseTracks } from '@/lib/showcase';
import type { LibraryData, Track } from '@/lib/types';
import { libraryStats } from '@/lib/unlocks';
import { AdminIcon } from '../AdminIcon';
import { AdminPanel } from '../AdminPanel';
import { FriendProfileModal } from '../FriendProfileModal';
import { GiftModal } from '../GiftModal';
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
  onAddTrack: () => void;
  onOpenTrack: (trackId: string) => void;
  onPlayTrack: (trackId: string, queueIds: string[]) => void;
  /** Opens the profile editor. */
  onEditProfile: () => void;
  /** Sends a friend a flair and/or reward, paid with star points. */
  onGift: (friendId: string, gift: { flair?: string; fx?: string }) => void;
  /** Unlocks a milestone early with star points. */
  onBuyUnlock: (milestoneId: string) => void;
  /** Buys a star shop effect with star points. */
  onBuyStar: (itemId: string) => void;
  /** Runs an admin testing goodie. */
  onAdmin: (mode: string) => void;
  /** Opens the reset demo confirmation. */
  onResetDemo: () => void;
};

const BASE = 144; // every cover is laid out at this size, then scaled
const FLIGHT_MS = 1100;

// Intro timeline, in ms: text shuffles, covers stack up in the middle, then fly out to float.
const ZOOM_MIN = -7.2;
const ZOOM_MAX = 2.4;
const D0 = 14; // camera distance from the sun at rest
const PITCH0 = 0.6; // resting view angle, a little above the orbits
const PITCH_MAX = 1.45;
const SUN = 120;
const STAR_START = 38; // beyond this distance a track is only a star
const STAR_END = 26; // inside this it is a full cover
const smooth = (v: number) => v * v * (3 - 2 * v);
type Orbit = { R: number; inc: number; node: number; lift?: number; baseInc?: number; baseNode?: number };
/** `flat` (0..1) pulls every orbit in a system onto one shared flat plane. */
function flatOrbit(o: Orbit, flat = 0): Orbit {
  if (flat <= 0) return o;
  const f = 1 - Math.min(1, flat);
  const baseInc = o.baseInc ?? o.inc;
  const baseNode = o.baseNode ?? o.node;
  return {
    R: o.R,
    inc: baseInc + (o.inc - baseInc) * f,
    node: baseNode + (o.node - baseNode) * f,
    lift: (o.lift ?? 0) * f,
  };
}
/** A point on a tilted circular orbit around the sun, in world units (y is up). */
function orbitPoint(o: Orbit, th: number, spread = 1, tilt = 1, height = 0): [number, number, number] {
  const x0 = o.R * spread * Math.cos(th);
  const z0 = o.R * spread * Math.sin(th);
  const y1 = z0 * Math.sin(o.inc * tilt) + (o.lift ?? 0) + height;
  const z1 = z0 * Math.cos(o.inc * tilt);
  return [x0 * Math.cos(o.node) + z1 * Math.sin(o.node), y1, -x0 * Math.sin(o.node) + z1 * Math.cos(o.node)];
}

// Halo rings around a star: radius (in star radii), base tilt, and drift speed.
const RING_SPECS: [number, number][] = [
  [1.88, -0.36],
  [1.68, -0.3],
  [1.42, 0.4],
  [1.2, 0.46],
];
const INTRO = { stackAt: 1100, pop: 280, hold: 320, fly: 1150, spread: 350 };
let introPlayed = false; // play once per page load, not every time you come back home

const SHUFFLE_GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789&%$#@+*';
const randomGlyph = () => SHUFFLE_GLYPHS[Math.floor(Math.random() * SHUFFLE_GLYPHS.length)];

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
      <img className="stage-intro-logo" src="/orbit-logo.png" alt="" draggable={false} />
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

export const StageView = memo(function StageView({ data, arriving, touring, onTourChange, onLogOut, currentId, isPlaying, onAddTrack, onOpenTrack, onPlayTrack, onEditProfile, onGift, onBuyUnlock, onBuyStar, onAdmin, onResetDemo }: StageViewProps) {
  const [mode, setMode] = useState<'orbit' | 'grid'>('orbit');
  // Friend id for the open gift dialog, or null when it is closed.
  const [giftFriend, setGiftFriend] = useState<string | null>(null);
  // Friend id for the open profile card, or null when it is closed.
  const [friendProfile, setFriendProfile] = useState<string | null>(null);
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
  const zoomRef = useRef({ target: 0, cur: 0, tau: 130 });
  // Which solar system the camera is centred on (0 = yours) and where that is in the galaxy.
  const focusRef = useRef({ sys: 0, x: 0, y: 0, z: 0, flyUntil: 0 });
  const [focusId, setFocusId] = useState('me');
  // True once you pull far enough back to see the whole galaxy. There only your star keeps
  // your look; the sky, orbits and labels return to the default look.
  const [galaxy, setGalaxy] = useState(false);
  const galaxyRef = useRef(false);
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
  const [adminOpen, setAdminOpen] = useState(false);
  const look = custom ?? DEFAULT_CUSTOMIZATION;
  const customRef = useRef(look);
  customRef.current = look;
  const customOpenRef = useRef(customOpen);
  customOpenRef.current = customOpen;
  const adminOpenRef = useRef(adminOpen);
  adminOpenRef.current = adminOpen;
  // Music stats: opens when you zoom all the way into your own star. `statsArmedRef` turns
  // true again once you pull back out, so closing the sheet does not open it straight away.
  const [statsOpen, setStatsOpen] = useState(false);
  // Which system's stats the sheet shows: 0 is yours, then Orbit, then the friends.
  const [statsSys, setStatsSys] = useState(0);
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
  const metaRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const starRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const sunRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sunGlobes = useRef<Array<SunGlobe | null>>([]);
  // Each sun's halo ring drawing, redrawn from 3D every frame so the rings follow the camera.
  const sunRingRefs = useRef<Array<SVGSVGElement | null>>([]);
  const ringsRef = useRef<SVGSVGElement>(null);
  const ringRefs = useRef<(SVGPathElement | null)[]>([]);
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
  // The Orbit system (formerly Showcase): pinned picks first, then the best-rated songs.
  const showcase = useMemo(() => showcaseTracks(tracks), [tracks]);
  // Flair and reward you sent to each friend with star points (latest gift wins).
  const giftLook = useMemo(() => {
    const map = new Map<string, { flair: string | null; fx: string | null }>();
    for (const g of data.stars?.gifts ?? []) {
      const cur = map.get(g.friendId) ?? { flair: null, fx: null };
      if (g.flair) cur.flair = g.flair;
      if (g.fx) cur.fx = g.fx;
      map.set(g.friendId, cur);
    }
    return map;
  }, [data.stars?.gifts]);

  // Your system sits at the middle of the galaxy; each friend's is out in the dark around it.
  // Friends carry their own chosen look; only your system follows your customization.
  const systems = useMemo(
    () => [
      {
        id: 'me',
        name: data.user.name,
        own: true,
        showcase: false,
        verified: false,
        pos: [0, 0, 0] as [number, number, number],
        look: null as Customization | null,
        tracks,
        nowPlayingId: null as string | null,
        flair: null as string | null,
        fx: null as string | null,
      },
      {
        id: 'showcase',
        name: 'Orbit',
        own: false,
        showcase: true,
        verified: true,
        pos: [-30, 9, 34] as [number, number, number],
        look: SHOWCASE_LOOK as Customization | null,
        tracks: showcase,
        nowPlayingId: null as string | null,
        flair: null as string | null,
        fx: null as string | null,
      },
      ...FRIENDS.map((f) => ({
        id: f.id,
        name: f.name,
        own: false,
        showcase: false,
        verified: false,
        pos: f.pos,
        look: f.look as Customization | null,
        tracks: f.tracks,
        nowPlayingId: f.nowPlayingId as string | null,
        flair: giftLook.get(f.id)?.flair ?? (null as string | null),
        fx: giftLook.get(f.id)?.fx ?? (null as string | null),
      })),
    ],
    [tracks, showcase, data.user.name, giftLook],
  );
  const systemsRef = useRef(systems);
  systemsRef.current = systems;

  // Each track orbits its sun on its own tilted ring: inner rings are quicker, outer ones slow.
  const orbits = useMemo(
    () =>
      systems.flatMap((sys, si) => {
        const list = sys.tracks;
        const n = Math.max(list.length, 1);
        const order = [...list].sort((a, b) => seeded(a.id, 3) - seeded(b.id, 3));
        const rank = new Map(order.map((t, i) => [t.id, i]));
        const queue = list.map((t) => t.id);
        // Every ring in one system lies in the same flat plane, tilted only as a whole system.
        // Nested rings on one plane can never cross each other, in space or on screen.
        const planeInc = (seeded(sys.id, 5) - 0.5) * 0.9;
        const planeNode = seeded(sys.id, 9) * Math.PI * 2;
        return list.map((track, index) => {
          const depth = 0.15 + 0.85 * seeded(track.id, 1);
          // Rings sit in evenly spaced lanes (with a small nudge inside each lane), so a track
          // always has its own ring and two orbits never share or collide on the same path.
          const spacing = n > 1 ? 4.4 / (n - 1) : 0;
          const lane = Math.max(0, Math.min(n - 1, (rank.get(track.id) ?? 0) + (seeded(track.id, 4) - 0.5) * 0.56));
          const R = (3.1 + spacing * lane) * (sys.own ? 1 : 0.8);
          return {
            // Unique per system: a Showcase song is also one of your own orbits.
            id: `${sys.id}:${track.id}`,
            track,
            queue,
            sys: si,
            own: sys.own,
            // Showcase songs behave like your own: tap to open them, and they get a play button.
            mine: sys.own || sys.showcase,
            sysName: sys.name,
            gi: sys.own ? gridIndex.get(track.id) ?? index : -1, // slot in the grid: pinned songs and pinned projects first
            depth,
            R,
            // Each orbit gets its own tilt, turn and lift, so the rings sit at different
            // heights instead of one flat disc.
            baseInc: planeInc,
            baseNode: planeNode,
            inc: planeInc + (seeded(track.id, 6) - 0.5) * 1.1,
            node: planeNode + (seeded(track.id, 8) - 0.5) * 2.2,
            lift: (seeded(track.id, 7) - 0.5) * 2.6,
            theta0: (index / n) * Math.PI * 2 + seeded(track.id, 2) * 0.5,
            omega: 0.22 / Math.pow(R, 1.5),
            size: 38 + 116 * depth * depth,
            delay: sys.own ? (index / n) * 0.3 : 0,
          };
        });
      }),
    [systems, gridIndex],
  );

  // Follow two real covers, prioritising larger artwork. An empty library can
  // still tour the sun, friends and the flight home.
  const examples = useMemo(() => {
    const [play, share] = orbits.filter((o) => o.own).sort((a, b) => b.size - a.size);
    return { play, share: share ?? play };
  }, [orbits]);
  const stops: TourStop[] = examples.play
    ? ['sun', 'play', 'share', 'friends', 'home']
    : ['sun', 'friends', 'home'];
  const stop = touring ? stops[tourIndex] : null;
  const stopRef = useRef(stop);
  stopRef.current = stop;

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
    // Ring shapes only change when the camera or the look changes, so remember what was drawn.
    const ringKeys: string[] = [];

    const n = orbits.filter((o) => o.own).length;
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
      // A frame is late when the next callback comes late (dt) or when the browser
      // reaches this callback late (lag). Several late frames in a row mean the device
      // is struggling, so switch to the lighter effects. Ignore very long gaps from
      // tab switches and give the first half second of the page some slack.
      const lag = performance.now() - now;
      if (!reduce && !liteRef.current && now - start > 500) {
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
      // Far out, everything around your star returns to the default look while the star
      // itself keeps your settings. A friend's system always uses the look they picked.
      const mine = galaxyRef.current ? DEFAULT_CUSTOMIZATION : set;
      const lookFor = (si: number): Customization => (si === 0 ? mine : systems[si]?.look ?? set);
      const starLookFor = (si: number): Customization => (si === 0 ? set : systems[si]?.look ?? set);

      const zoom = zoomRef.current;
      const manualFocus = focusRef.current;
      if (modeRef.current === 'grid' || introOn) {
        zoom.target = 0;
        if (manualFocus.sys !== 0) {
          manualFocus.sys = 0;
          setFocusId('me');
        }
      }
      zoom.tau = now < manualFocus.flyUntil ? 420 : 130;
      zoom.cur = reduce ? zoom.target : zoom.cur + (zoom.target - zoom.cur) * (1 - Math.exp(-dt / zoom.tau));
      // Zooming all the way into any star opens its stats sheet: your own library, the
      // verified Orbit system, or a friend. It re-arms only after you zoom out a fair way,
      // so closing the sheet does not open it straight away.
      const statsReady =
        !stopRef.current &&
        !introOn &&
        modeRef.current !== 'grid' &&
        !searchOpenRef.current &&
        !customOpenRef.current &&
        !adminOpenRef.current &&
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
          setStatsSys(manualFocus.sys);
          setStatsOpen(true);
        }
      } else if (zoomHintRef.current) {
        zoomHintRef.current = false;
        setZoomHint(false);
      }
      // the camera's centre glides to the sun of the system you are visiting
      const fp = systems[manualFocus.sys].pos;
      const fk = reduce ? 1 : 1 - Math.exp(-dt / 420);
      manualFocus.x += (fp[0] - manualFocus.x) * fk;
      manualFocus.y += (fp[1] - manualFocus.y) * fk;
      manualFocus.z += (fp[2] - manualFocus.z) * fk;
      const cam = camRef.current;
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
      const system = destination === 'friends' ? 1 : 0;
      const shot = tourCamera(
        destination, now, { ...manualFocus, yaw: cam.yaw, pitch: cam.pitch, distance, framing: 0 },
        reduce, w, h, vs,
        (lead) =>
          subject
            ? {
                position: orbitPoint(
                  flatOrbit(subject, set.orbits.flat),
                  subject.theta0 + time * subject.omega * set.orbits.speed - lead * 1.3,
                  set.orbits.spread,
                  set.orbits.tilt,
                  set.orbits.height,
                ),
                size: subject.size * set.orbits.planetSize,
              }
            : { position: systems[system].pos, size: SUN * starLookFor(system).sun.size },
      );
      const attention = shot?.attention;
      const highlighted = attention === 'play' || attention === 'share' ? examples[attention] : null;
      const ready = shot?.ready ? destination : null;
      if (ready !== shown) {
        shown = ready;
        setReadyStop(ready);
      }
      const foc = shot ?? manualFocus;
      const { yaw, pitch } = shot ?? cam;
      const D = shot?.distance ?? distance;
      // The star is a real sphere: the stage turns it with the camera so every angle
      // shows a new face, with features that wrap round the limb.
      const spinTime = reduce || liteRef.current ? 0 : time;
      // Far enough out, every system is in view. Switch to the default look around your star
      // there, with a little gap between the two points so the view never flickers while zooming.
      if (!shot && !introOn && modeRef.current !== 'grid') {
        const next = galaxyRef.current ? D > 58 : D > 68;
        if (next !== galaxyRef.current) {
          galaxyRef.current = next;
          setGalaxy(next);
        }
      } else if (galaxyRef.current) {
        galaxyRef.current = false;
        setGalaxy(false);
      }
      const stageEl = scroller.parentElement;
      const skyZoom = shot ? Math.log(D0 / D) / 0.55 : zoom.cur;
      // Only touch the sky variables when they really move, so the page is not restyled every frame.
      const zoomStr = Math.min(3, Math.max(-1, skyZoom)).toFixed(2);
      const panxStr = String(Math.round(Math.sin(yaw) * 600));
      const panyStr = String(Math.round((pitch - PITCH0) * 500));
      if (stageEl) {
        if (zoomStr !== lastZoom) {
          lastZoom = zoomStr;
          stageEl.style.setProperty('--zoom', zoomStr);
        }
        if (panxStr !== lastPanx) {
          lastPanx = panxStr;
          stageEl.style.setProperty('--panx', panxStr);
        }
        if (panyStr !== lastPany) {
          lastPany = panyStr;
          stageEl.style.setProperty('--pany', panyStr);
        }
        const off = manualFocus.sys !== 0 || Math.abs(zoom.target) > 0.05 || Math.abs(Math.sin(cam.ty / 2)) > 0.01 || Math.abs(cam.tp - PITCH0) > 0.02;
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

      // Other systems only show up once you've pulled far back (or are flying to them); then
      // your own planets thin out to stars and you're left with a small sun among others.
      const reveal = smooth(clamp01((D - 38) / 30));
      const collapse = clamp01((110 - D) / 50);
      const sysVis = systems.map((sy) => {
        const near = clamp01(1 - Math.hypot(foc.x - sy.pos[0], foc.y - sy.pos[1], foc.z - sy.pos[2]) / 55);
        return Math.max(reveal, near);
      });

      orbits.forEach((o, i) => {
        const cover = coverRefs.current.get(o.id);
        const meta = metaRefs.current.get(o.id);
        if (!cover || !meta) return;
        const e = ease(clamp01((progress - o.delay) / 0.7));
        const sysPos = systems[o.sys].pos;
        const vis = lerp(sysVis[o.sys], 1, o === highlighted ? shot?.emphasis ?? 0 : 0);
        if (vis < 0.01 || (introOn && !o.own)) {
          setCss(cover, 'opacity', '0');
          setCss(cover, 'pointerEvents', 'none');
          setCss(meta, 'visibility', 'hidden');
          const hidden = starRefs.current.get(o.id);
          if (hidden) setCss(hidden, 'opacity', '0');
          return;
        }

        const ol = lookFor(o.sys).orbits;
        const [px0, py0, pz0] = orbitPoint(flatOrbit(o, ol.flat), o.theta0 + time * o.omega * ol.speed, ol.spread, ol.tilt, ol.height);
        const [vx, vy, vz] = view(px0 + sysPos[0] - foc.x, py0 + sysPos[1] - foc.y, pz0 + sysPos[2] - foc.z);
        const zc = D + vz;
        const fz = F / Math.max(zc, 0.9);
        const ox = cx + vx * fz;
        const oy = cy - vy * fz;
        const os = ((o.size * ol.planetSize) / BASE) * (fz / 80);

        // Far away a track is just a star; as it approaches it swells and turns into the cover.
        const m = smooth(clamp01((STAR_START - zc) / (STAR_START - STAR_END)));
        const nearFade = clamp01((zc - 0.9) / 1.3);
        const starA = 1 - smooth(clamp01((m - 0.15) / 0.6));
        const zs = os * (0.12 + 0.88 * m);

        const gi = Math.max(o.gi, 0);
        const gx = o.own ? grid.left + (gi % grid.cols) * grid.colPitch + grid.size / 2 : ox;
        const gy = o.own ? grid.top + Math.floor(gi / grid.cols) * grid.rowPitch + grid.size / 2 : oy;

        let x = lerp(ox, gx, e);
        let y = lerp(oy, gy, e);
        let s = lerp(zs, gs, e);
        const air = 0.55 + 0.45 * clamp01(1 - (zc - D) / 18);
        const baseOpacity = lerp(air, 1, e) * lerp(nearFade * m, 1, e) * vis * (o.own ? 1 : 1 - e);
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
        let hideMeta = ((nearFade < 0.3 || m < 0.85) && e < 0.5) || vis < 0.7 || (!o.own && e > 0.02);
        setCss(
          cover,
          'pointerEvents',
          ((nearFade < 0.3 || m < 0.6) && e < 0.5) || vis < 0.6 || (!o.own && e > 0.02) ? 'none' : '',
        );

        if (introOn && o.own) {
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
        const px = s * BASE;

        setCss(cover, 'transform', `translate3d(${x - BASE / 2}px, ${y - BASE / 2}px, 0) rotate(${rot.toFixed(2)}deg) scale(${s})`);
        setCss(cover, 'opacity', String(opacity));
        // Round the blur so the cover is not re-blurred every single frame.
        const qBlur = liteRef.current || blur < 0.3 ? 0 : Math.round(blur * 4) / 4;
        setCss(cover, 'filter', qBlur === 0 ? 'none' : `blur(${qBlur.toFixed(2)}px)`);
        setCss(cover, '--b', e.toFixed(3));

        const metaWidth = o === subject ? px : Math.max(px, 132);
        setCss(meta, 'transform', `translate3d(${x - px / 2}px, ${y + px / 2 + 12}px, 0)`);
        setCss(meta, 'width', `${Math.round(metaWidth)}px`);
        setCss(meta, 'visibility', hideMeta ? 'hidden' : '');
        setCss(meta, '--b', e.toFixed(3));
        stack.push({ zc, z: introZ, els: [cover, meta] });

        const star = starRefs.current.get(o.id);
        if (star) {
          const showStar = !introOn && e < 0.02 ? starA * vis * collapse : 0;
          const sp = 5 + 12 * m;
          setCss(star, 'opacity', showStar.toFixed(3));
          setCss(star, 'width', `${sp.toFixed(1)}px`);
          setCss(star, 'height', `${sp.toFixed(1)}px`);
          setCss(star, 'transform', `translate3d(${(x - sp / 2).toFixed(1)}px, ${(y - sp / 2).toFixed(1)}px, 0)`);
        }
      });

      // Every system has a sun. The one you're visiting sits dead centre; the rest are small
      // points of light you can click once you're far enough out.
      systems.forEach((sy, si) => {
        const el = sunRefs.current[si];
        if (!el) return;
        const [sx, sy2, sz] = view(sy.pos[0] - foc.x, sy.pos[1] - foc.y, sy.pos[2] - foc.z);
        const zcs = D + sz;
        const fs = F / Math.max(zcs, 0.9);
        const focused = si === (destination ? system : manualFocus.sys);
        // Far out, the suns shrink to small points so the whole galaxy stays readable.
        const far = clamp01((D - 150) / 350);
        const minScale = lerp(focused ? 0.34 : 0.3, 0.18, far);
        const ssBase = Math.min(8, Math.max(minScale, fs / 80));
        const ss = ssBase * starLookFor(si).sun.size;
        const passing = clamp01((zcs - 0.3) / 0.9);
        const hero = !highlighted && si === (attention === 'friends' ? 1 : 0);
        const fade = shot ? lerp(1, smooth(clamp01((zcs - 2) / 4)), shot.framing) : 1;
        const visible = sysVis[si] * passing * fade * (hero ? 1 : 1 - (shot?.emphasis ?? 0) * 0.68);
        const globe = sunGlobes.current[si];
        if (globe && visible > 0.02) globe.update(yaw, pitch, spinTime);
        // Halo rings are real 3D rings around the star, drawn into the sun's own small SVG.
        // They turn with the star's surface spin, drift slowly, and follow the camera like
        // the orbits do, so dragging the view changes where they sit.
        const sunLook = starLookFor(si).sun;
        const ringSvg = sunRingRefs.current[si];
        if (ringSvg) {
          if (sunLook.rings && visible > 0.02) {
            if (ringSvg.style.display !== 'block') ringSvg.style.display = 'block';
            const spinChurn = Math.min(2.5, Math.max(0.15, sunLook.churn));
            const spinRad = spinTime * 0.08 * spinChurn;
            const paths = ringSvg.children;
            for (let ri = 0; ri < paths.length && ri < RING_SPECS.length; ri++) {
              const spec = RING_SPECS[ri];
              const rad = spec[0] * (1 + 0.035 * Math.sin(time * 0.9 + ri * 1.7));
              const turn = spinRad + (ri % 2 ? -1 : 1) * (0.1 + ri * 0.035) * time;
              const inc = spec[1] + Math.sin(time * (0.25 + ri * 0.06) + ri) * 0.1;
              const sinI = Math.sin(inc);
              const cosI = Math.cos(inc);
              const sinT = Math.sin(turn);
              const cosT = Math.cos(turn);
              let d = '';
              for (let k = 0; k <= 40; k++) {
                const a = (k / 40) * Math.PI * 2;
                const x0 = rad * Math.cos(a);
                const z0 = rad * Math.sin(a);
                const z1 = z0 * cosI;
                const x2 = x0 * cosT + z1 * sinT;
                const z2 = -x0 * sinT + z1 * cosT;
                const [vx, vy] = view(x2, z0 * sinI, z2);
                d += `${k ? 'L' : 'M'}${(vx * 50).toFixed(1)} ${(-vy * 50).toFixed(1)}`;
              }
              paths[ri].setAttribute('d', `${d}Z`);
            }
          } else if (ringSvg.style.display !== 'none') {
            ringSvg.style.display = 'none';
          }
        }
        setCss(el, 'transform', `translate3d(${cx + sx * fs - SUN / 2}px, ${cy - sy2 * fs - SUN / 2}px, 0) scale(${ss.toFixed(3)})`);
        setCss(el, '--vis', visible.toFixed(3));
        // keep the name readable however small the sun gets
        setCss(el, '--inv', Math.min(4, 1 / ss).toFixed(3));
        setCss(el, '--gap', (4 + 14 / ss).toFixed(1));
        setCss(el, 'pointerEvents', visible < 0.4 ? 'none' : '');
        const labelOn =
          shot?.ready && destination
            ? hero
            : focused
              ? (ssBase > 0.55 && ssBase < 1.7) || ssBase <= 0.4
              : visible > 0.5 && far < 0.35;
        setCss(el, '--lab', labelOn ? '1' : '0');
        const labStr = labelOn ? '1' : '0';
        if (el.dataset.lab !== labStr) el.dataset.lab = labStr;
        stack.push({ zc: zcs, z: hero && shot?.ready ? 500 : 0, els: [el] });
      });

      // Faint rings show where each track travels. They redraw every other frame:
      // the camera moves slowly, so this looks the same and does half the work.
      frameNo++;
      const rings = ringsRef.current;
      if (rings) {
        const ringOp = introOn ? '0' : String(1 - progress);
        if (ringOp !== lastRingOpacity) {
          lastRingOpacity = ringOp;
          rings.style.opacity = ringOp;
        }
        if (reduce || (frameNo & 1) === 1) {
          const camKey = `${w.toFixed(0)}x${h.toFixed(0)}|${yaw.toFixed(3)}|${pitch.toFixed(3)}|${D.toFixed(1)}|${foc.x.toFixed(1)},${foc.y.toFixed(1)},${foc.z.toFixed(1)}`;
          orbits.forEach((o, i) => {
            const path = ringRefs.current[i];
            if (!path) return;
            const a = sysVis[o.sys] * collapse;
            const ol = lookFor(o.sys).orbits;
            const key = `${camKey}|${a.toFixed(3)}|${ol.spread.toFixed(3)}|${ol.tilt.toFixed(3)}|${ol.height.toFixed(3)}|${ol.flat.toFixed(3)}`;
            if (ringKeys[i] === key) return;
            ringKeys[i] = key;
            if (a < 0.01) {
              setCss(path, 'opacity', '0');
              return;
            }
            setCss(path, 'opacity', a.toFixed(3));
            const sp = systems[o.sys].pos;
            const oo = flatOrbit(o, ol.flat);
            let d = '';
            let pen = false;
            for (let k = 0; k <= 48; k++) {
              const [qx, qy, qz] = orbitPoint(oo, (k / 48) * Math.PI * 2, ol.spread, ol.tilt, ol.height);
              const [rx, ry, rz] = view(qx + sp[0] - foc.x, qy + sp[1] - foc.y, qz + sp[2] - foc.z);
              const zr = D + rz;
              if (zr < 1) {
                pen = false;
                continue;
              }
              const fr = F / zr;
              d += `${pen ? 'L' : 'M'}${(cx + rx * fr).toFixed(1)} ${(cy - ry * fr).toFixed(1)}`;
              pen = true;
            }
            path.setAttribute('d', d);
          });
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
  }, [orbits, examples]);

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

  // Opens the stats sheet for any system directly, without zooming in.
  const openStatsFor = (si: number) => {
    statsArmedRef.current = false;
    zoomHintRef.current = false;
    setZoomHint(false);
    setSearchOpen(false);
    setCustomOpen(false);
    setStatsLeaving(false);
    setStatsSys(si);
    setStatsOpen(true);
  };

  // Whose stats the sheet shows: null for your own library, else Orbit's picks or a friend's tracks.
  const statsSubject = useMemo(() => {
    const sys = systems[statsSys];
    if (!sys || sys.own) return null;
    return {
      kind: sys.showcase ? ('orbit' as const) : ('friend' as const),
      name: sys.name,
      verified: sys.verified,
      tracks: sys.tracks,
      openable: sys.showcase,
    };
  }, [systems, statsSys]);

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

  const flyTo = (si: number) => {
    const foc = focusRef.current;
    foc.sys = si;
    foc.flyUntil = performance.now() + 1800;
    zoomRef.current.target = 0;
    setFocusId(systemsRef.current[si].id);
  };

  // Click a sun: another system flies you over to it; your own opens Add (once you're close enough).
  const onSun = (si: number) => {
    if (si !== focusRef.current.sys) {
      flyTo(si);
      return;
    }
    if (zoomRef.current.cur < -1.2) {
      zoomRef.current.target = 0;
      return;
    }
    if (systemsRef.current[si].own) onAddTrack();
  };

  const recenter = () => {
    if (focusRef.current.sys !== 0) flyTo(0);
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
        const sense = customRef.current.motion.sensitivity;
        cam.ty -= dx * 0.0065 * sense;
        cam.tp += dy * 0.0055 * sense;
        cam.vy = lerp(cam.vy, (-dx * 0.0065 * sense) / dtm, 0.5);
        cam.vp = lerp(cam.vp, (dy * 0.0055 * sense) / dtm, 0.5);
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
  // Your star keeps your look at every zoom level. Everything else (sky, orbits, labels)
  // uses the default look when you pull back to see the whole galaxy. While you visit a
  // friend, the sky follows their system.
  const sceneLook = galaxy ? DEFAULT_CUSTOMIZATION : look;
  const skyIndex = touring && stop === 'friends' ? 1 : Math.max(0, systems.findIndex((s) => s.id === focusId));
  const skySystem = systems[skyIndex] ?? systems[0];
  const skyKey = galaxy ? 'galaxy' : skySystem.own ? 'me' : skySystem.id;
  const skyLook = galaxy ? DEFAULT_CUSTOMIZATION : skySystem.own ? look : skySystem.look ?? look;
  const stageVars = stageCssVars(skyLook) as React.CSSProperties;

  return (
    <div
      ref={stageRef}
      inert={arriving}
      style={stageVars}
      data-sky={skyKey}
      className={cn('stage', arriving && 'is-arriving', touring && 'is-touring', isGrid && 'is-grid', introPhase !== 'done' && 'is-intro', introPhase === 'play' && 'is-intro-play', lite && 'is-lite')}
      onPointerDown={() => {
        if (introPhase === 'play') skipRef.current = true;
      }}
      onContextMenu={(e) => {
        // right-drag steers the camera, so keep the browser's menu out of the way
        if (!isGrid && !searchOpen) e.preventDefault();
      }}
    >
      <div className="stage-sky" key={skyKey}>
        <SpaceBackdrop sky={skyLook.sky} parallax={skyLook.motion.parallax} lite={lite} />
      </div>
      {introPhase !== 'done' && <ShuffleWord leaving={introPhase === 'fly'} />}

      <div className="stage-scroll" ref={scrollRef} inert={touring}>
        <div className="stage-canvas" ref={canvasRef}>
          <svg className="stage-rings" ref={ringsRef} aria-hidden="true">
            {orbits.map((o, i) => {
              const ol = (o.own ? sceneLook : systems[o.sys]?.look ?? look).orbits;
              const dash = pathDash(ol.pathStyle);
              // Star shop Holo orbits: your own orbit lines flow with moving light.
              const holo = o.own && sceneLook.orbits.holo;
              return (
                <path
                  key={o.id}
                  ref={(el) => {
                    ringRefs.current[i] = el;
                  }}
                  className={holo ? 'stage-ring-holo' : undefined}
                  style={{
                    stroke: ol.pathTint,
                    strokeOpacity: Math.min(1, Math.max(0, ol.pathOpacity)),
                    strokeWidth: `${ol.pathWidth}px`,
                    ...(!holo && dash ? { strokeDasharray: dash } : null),
                    ...(!holo && ol.pathGlow ? { filter: `drop-shadow(0 0 3.5px ${ol.pathTint})` } : null),
                  }}
                />
              );
            })}
          </svg>
          {systems.map((sys, si) => {
            const focused = focusId === sys.id;
            const label = sys.own ? data.user.name : sys.name;
            const sl = sys.own ? look : sys.look ?? look;
            const labelLook = sys.own ? sceneLook : sl;
            return (
              <div
                key={sys.id}
                className="stage-sun-wrap"
                data-labels={labelLook.orbits.labels ? '1' : '0'}
                ref={(el) => {
                  sunRefs.current[si] = el;
                }}
                inert={isGrid}
              >
                <button
                  type="button"
                  className={cn('stage-sun', !sys.own && 'is-friend')}
                  style={sunCssVars(sl.sun) as React.CSSProperties}
                  data-rays={sl.sun.rays ? '1' : '0'}
                  data-rings={sl.sun.rings ? '1' : '0'}
                  data-eclipse={sl.sun.eclipse ? '1' : '0'}
                  data-churn={sl.sun.churn > 0 ? '1' : '0'}
                  data-pulse={sl.sun.pulse > 0 ? '1' : '0'}
                  data-flare={sl.sun.flare ? '1' : '0'}
                  data-beams={sl.sun.beams ? '1' : '0'}
                  onClick={() => onSun(si)}
                  aria-label={
                    sys.own
                      ? focused
                        ? 'Add track'
                        : 'Back to your orbit'
                      : sys.showcase
                        ? 'Visit Orbit (verified)'
                        : `Visit ${sys.name}'s orbit`
                  }
                >
                  <SunSphere sun={sl.sun} registry={sunGlobes} index={si} />
                  <span className="stage-sun-beams" aria-hidden="true">
                    <i />
                  </span>
                  <span className="stage-sun-flare" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="stage-sun-rays" aria-hidden="true" />
                  <svg className="stage-sun-rings" viewBox="-100 -100 200 200" aria-hidden="true"
                    ref={(el) => {
                      sunRingRefs.current[si] = el;
                    }}
                  >
                    <path />
                    <path />
                    <path />
                    <path />
                  </svg>
                  {sys.own && sceneLook.sky.solarWind > 0 ? (
                    <span
                      className="stage-sun-wind"
                      style={{ opacity: Math.min(1, Math.max(0, sceneLook.sky.solarWind)) } as React.CSSProperties}
                      aria-hidden="true"
                    />
                  ) : null}
                  {sys.own && <Plus size={44} strokeWidth={1.5} />}
                </button>
                {sl.sun.moon && (
                  <span className="stage-sun-moon" aria-hidden="true">
                    <i>
                      <svg viewBox="0 0 16 16">
                        <ellipse className="stage-moon-crater" cx="5.4" cy="5.2" rx="2.2" ry="1.9" />
                        <ellipse className="stage-moon-crater" cx="10.6" cy="8.4" rx="1.6" ry="1.4" />
                        <ellipse className="stage-moon-crater" cx="6.4" cy="11.2" rx="1.15" ry="0.95" />
                        <ellipse className="stage-moon-crater" cx="11.6" cy="4.4" rx="0.85" ry="0.72" />
                        <ellipse className="stage-moon-rim" cx="6.6" cy="6.4" rx="1.3" ry="1.0" />
                        <ellipse className="stage-moon-rim" cx="11.6" cy="9.3" rx="0.9" ry="0.7" />
                      </svg>
                    </i>
                  </span>
                )}
                {sl.sun.companion && (
                  <span className="stage-sun-companion" style={sunCssVars(sl.sun) as React.CSSProperties} aria-hidden="true" />
                )}
                <button
                  type="button"
                  className="stage-sun-label"
                  aria-label={
                    sys.own ? 'Open your profile' : sys.showcase ? 'Open Orbit stats' : `View ${sys.name}’s profile`
                  }
                  title={
                    sys.own ? 'Open your profile' : sys.showcase ? 'Open Orbit stats' : `View ${sys.name}’s profile`
                  }
                  onClick={() => {
                    if (sys.own) onEditProfile();
                    else if (sys.showcase) openStatsFor(si);
                    else setFriendProfile(sys.id);
                  }}
                >
                  {sys.own ? (
                    <ProfileAvatar
                      name={data.user.name}
                      avatar={data.user.avatar}
                      flair={data.user.flair}
                      fx={data.user.fx}
                      size="xs"
                      className="stage-sun-avatar"
                    />
                  ) : sys.showcase ? (
                    <span className="stage-sun-avatar avatar xs stage-orbit-avatar" aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/orbit-mark.png" alt="" draggable={false} />
                    </span>
                  ) : sys.flair || sys.fx ? (
                    <ProfileAvatar name={sys.name} flair={sys.flair} fx={sys.fx} size="xs" className="stage-sun-avatar" />
                  ) : (
                    <span className="stage-sun-avatar avatar xs" aria-hidden="true">
                      {initials(sys.name)}
                    </span>
                  )}
                  {label}
                  {sys.verified ? <BadgeCheck size={14} className="stage-verified" aria-label="Verified" /> : null}
                </button>
              </div>
            );
          })}
          {orbits.map((o) => {
            const track = o.track;
            // A cover plays: your own track while it plays, or a friend's track that they
            // are listening to right now. Both get the same playing animation.
            const sl = o.own ? sceneLook : systems[o.sys]?.look ?? look;
            const mine = o.mine;
            const friendNowId = o.own ? null : systems[o.sys]?.nowPlayingId ?? null;
            const live = (currentId === track.id && isPlaying) || track.id === friendNowId;
            const liveColor = mine ? '#4d82ff' : systems[o.sys]?.look?.sun.glow ?? sl.sun.glow;
            // Combined star rating, shown under each cover in the square (grid) view.
            const rate = mine ? combinedRating(track) : null;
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
                  data-shape={sl.orbits.shape}
                  data-halo={sl.orbits.halo ? '1' : '0'}
                  ref={(el) => {
                    if (el) coverRefs.current.set(o.id, el);
                    else coverRefs.current.delete(o.id);
                  }}
                  style={{ zIndex: Math.round(o.depth * 10), '--halo-color': sl.sun.glow, '--live-color': liveColor } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className="stage-cover"
                    onClick={() => (mine ? onOpenTrack(track.id) : onPlayTrack(track.id, o.queue))}
                    aria-label={`${mine ? 'Open' : live ? 'Pause' : 'Play'} ${track.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={track.artwork} alt="" draggable={false} decoding="async" />
                  </button>
                  {track.flair ? <span className="cover-flair" data-flair={track.flair} aria-hidden="true" /> : null}
                  {mine && sl.orbits.cometDust ? (
                    <span className="stage-dust" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : null}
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
                  {mine && (
                    <button
                      type="button"
                      className="stage-play"
                      tabIndex={isGrid ? 0 : -1}
                      onClick={() => onPlayTrack(track.id, queueIds)}
                      aria-label={`${live ? 'Pause' : 'Play'} ${track.title}`}
                    >
                      {live ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                    </button>
                  )}
                </div>
                <div
                  className={cn('stage-meta', o === featured && stop === readyStop && 'tour-featured', live && 'is-live')}
                  style={{ '--live-color': liveColor } as React.CSSProperties}
                  data-labels={sl.orbits.labels ? '1' : '0'}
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
                    {mine && (track.pinned || (track.projectId && pinnedProjectIds.has(track.projectId))) ? (
                      <Pin size={11} fill="currentColor" className="stage-meta-pin" aria-hidden="true" />
                    ) : null}
                    {mine ? (track.projectId ? projectNames.get(track.projectId) ?? 'Single' : 'Single') : o.sysName}
                  </span>
                  {isGrid && rate && rate.count > 0 ? (
                    <RatingBadge avg={rate.avg} count={rate.count} size={11} className="stage-meta-rating" />
                  ) : null}
                  {live && (
                    <span className="stage-live-now">
                      <i aria-hidden="true" />
                      {mine ? 'Playing now' : `${o.sysName.split(' ')[0]} is listening`}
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
        <Logo light label="Orbit profile" popoverTarget="stage-profile" />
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
              flair={data.user.flair}
              fx={data.user.fx}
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
                flair={data.user.flair}
                fx={data.user.fx}
                size="sm"
              />
            </button>
          )}
          <button
            type="button"
            className={cn('glass glass-round stage-customize', customOpen && 'is-active', !lookIsDefault && 'has-dot')}
            onClick={() => {
              if (isGrid) setMode('orbit');
              // Customizing is for your own system, so come home if you are visiting a friend
              // or looking at the whole galaxy from far away.
              if (focusRef.current.sys !== 0 || galaxyRef.current) recenter();
              setCustomOpen((v) => !v);
            }}
            aria-label="Customize your system"
            aria-pressed={customOpen}
            title="Customize"
          >
            <SlidersHorizontal size={17} />
          </button>
          <button
            type="button"
            className={cn('glass glass-round stage-admin', adminOpen && 'is-active')}
            onClick={() => setAdminOpen(true)}
            aria-label="Open admin menu"
            title="Admin goodies"
          >
            <AdminIcon size={18} />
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

      {focusId !== 'me' &&
        (() => {
          const visiting = systems.find((x) => x.id === focusId);
          const nowTrack = visiting?.nowPlayingId
            ? visiting.tracks.find((t) => t.id === visiting.nowPlayingId) ?? null
            : null;
          return (
            <div className="stage-where glass" role="status">
              <span>
                {visiting?.showcase ? visiting.name : `${visiting?.name ?? ''}\u2019s orbit`}
                {visiting?.verified ? <BadgeCheck size={14} className="stage-verified" aria-label="Verified" /> : null}
              </span>
              {nowTrack && (
                <span className="stage-where-now">
                  <span className="stage-where-eq" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  Listening to <strong>{nowTrack.title}</strong>
                </span>
              )}
              {visiting && !visiting.own && !visiting.showcase ? (
                <button type="button" onClick={() => setGiftFriend(visiting.id)}>
                  Send gift
                </button>
              ) : null}
              <button type="button" onClick={recenter}>
                Back to my orbit
              </button>
            </div>
          );
        })()}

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

      {adminOpen && (
        <AdminPanel
          onAction={onAdmin}
          onReset={() => {
            setAdminOpen(false);
            onResetDemo();
          }}
          onClose={() => setAdminOpen(false)}
        />
      )}

      {customOpen && custom && (
        <CustomizePanel
          value={custom}
          data={data}
          onChange={setCustom}
          onClose={() => setCustomOpen(false)}
          onBuyUnlock={onBuyUnlock}
          onBuyStar={onBuyStar}
        />
      )}

      {friendProfile &&
        (() => {
          const fr = systems.find((s) => s.id === friendProfile);
          const f = FRIENDS.find((x) => x.id === friendProfile);
          if (!fr || !f || fr.own || fr.showcase) return null;
          return (
            <FriendProfileModal
              name={fr.name}
              handle={f.handle}
              flair={fr.flair}
              fx={fr.fx}
              tracks={fr.tracks}
              onClose={() => setFriendProfile(null)}
              onGift={() => {
                setFriendProfile(null);
                setGiftFriend(fr.id);
              }}
            />
          );
        })()}

      {giftFriend &&
        (() => {
          const fr = systems.find((s) => s.id === giftFriend);
          if (!fr) return null;
          return (
            <GiftModal
              friend={{ id: fr.id, name: fr.name }}
              stats={libraryStats(data)}
              currentFlair={fr.flair}
              currentFx={fr.fx}
              onClose={() => setGiftFriend(null)}
              onSend={(gift) => {
                onGift(fr.id, gift);
                setGiftFriend(null);
              }}
            />
          );
        })()}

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
          subject={statsSubject}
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
          <ZoomIn size={15} />{' '}
          {(() => {
            const hs = systems.find((s) => s.id === focusId);
            return hs && !hs.own ? `Keep zooming to open ${hs.name}’s stats` : 'Keep zooming to open your music stats';
          })()}
        </div>
      )}
    </div>
  );
});
