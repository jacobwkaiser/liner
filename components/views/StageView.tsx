'use client';

import { LayoutGrid, Link2, Orbit, Pause, Play, Plus, Search, ZoomIn, ZoomOut, LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/format';
import { FRIENDS } from '@/lib/friends';
import type { LibraryData } from '@/lib/types';
import { Logo } from '../Logo';
import { OrbitTour } from './OrbitTour';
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
};

const BASE = 144; // every cover is laid out at this size, then scaled
const FLIGHT_MS = 1100;

// Intro timeline, in ms: text shuffles, covers stack up in the middle, then fly out to float.
const ZOOM_MIN = -4.2;
const ZOOM_MAX = 2.4;
const D0 = 14; // camera distance from the sun at rest
const PITCH0 = 0.6; // resting view angle, a little above the orbits
const PITCH_MAX = 1.45;
const SUN = 120;
const STAR_START = 38; // beyond this distance a track is only a star
const STAR_END = 26; // inside this it is a full cover
const smooth = (v: number) => v * v * (3 - 2 * v);
type Orbit = { R: number; inc: number; node: number };
/** A point on a tilted circular orbit around the sun, in world units (y is up). */
function orbitPoint(o: Orbit, th: number): [number, number, number] {
  const x0 = o.R * Math.cos(th);
  const z0 = o.R * Math.sin(th);
  const y1 = z0 * Math.sin(o.inc);
  const z1 = z0 * Math.cos(o.inc);
  return [x0 * Math.cos(o.node) + z1 * Math.sin(o.node), y1, -x0 * Math.sin(o.node) + z1 * Math.cos(o.node)];
}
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

export function StageView({ data, arriving, touring, onTourChange, onLogOut, currentId, isPlaying, onAddTrack, onOpenTrack, onPlayTrack }: StageViewProps) {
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
  const zoomRef = useRef({ target: 0, cur: 0, tau: 130 });
  // Which solar system the camera is centred on (0 = yours) and where that is in the galaxy.
  const focusRef = useRef({ sys: 0, x: 0, y: 0, z: 0, flyUntil: 0 });
  const [focusId, setFocusId] = useState('me');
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
  const sunRefs = useRef<(HTMLDivElement | null)[]>([]);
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

  // Your system sits at the middle of the galaxy; each friend's is out in the dark around it.
  const systems = useMemo(
    () => [
      { id: 'me', name: data.user.name, own: true, pos: [0, 0, 0] as [number, number, number], sun: null, tracks },
      ...FRIENDS.map((f) => ({ id: f.id, name: f.name, own: false, pos: f.pos, sun: f.sun, tracks: f.tracks })),
    ],
    [tracks, data.user.name],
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
        return list.map((track, index) => {
          const depth = 0.15 + 0.85 * seeded(track.id, 1);
          const R = (3.1 + 4.4 * ((rank.get(track.id) ?? 0) / Math.max(n - 1, 1)) + (seeded(track.id, 4) - 0.5) * 0.3) * (sys.own ? 1 : 0.8);
          return {
            id: track.id,
            track,
            queue,
            sys: si,
            own: sys.own,
            sysName: sys.name,
            gi: sys.own ? index : -1, // slot in the grid (your tracks only)
            depth,
            R,
            inc: (seeded(track.id, 5) - 0.5) * 0.9,
            node: seeded(track.id, 9) * Math.PI * 2,
            theta0: (index / n) * Math.PI * 2 + seeded(track.id, 2) * 0.5,
            omega: 0.22 / Math.pow(R, 1.5),
            size: 38 + 116 * depth * depth,
            delay: sys.own ? (index / n) * 0.3 : 0,
          };
        });
      }),
    [systems],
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
      const target = modeRef.current === 'grid' ? 1 : 0;
      if (reduce) progress = target;
      else progress = target > progress ? Math.min(target, progress + dt / FLIGHT_MS) : Math.max(target, progress - dt / FLIGHT_MS);
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const time = reduce ? 0 : (now - start) / 1000;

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
      // the camera's centre glides to the sun of the system you are visiting
      const fp = systems[manualFocus.sys].pos;
      const fk = reduce ? 1 : 1 - Math.exp(-dt / 420);
      manualFocus.x += (fp[0] - manualFocus.x) * fk;
      manualFocus.y += (fp[1] - manualFocus.y) * fk;
      manualFocus.z += (fp[2] - manualFocus.z) * fk;
      const cam = camRef.current;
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
      const w = scroller.clientWidth;
      const h = scroller.clientHeight;
      const vs = Math.min(1.3, Math.max(0.42, Math.min(w / 1280, h / 760)));
      const distance = D0 * Math.exp(-0.55 * zoom.cur);
      const destination = stopRef.current;
      const subject = destination === 'play' || destination === 'share' ? examples[destination] : null;
      const system = destination === 'friends' ? 1 : 0;
      const shot = tourCamera(
        destination, now, { ...manualFocus, yaw: cam.yaw, pitch: cam.pitch, distance, framing: 0 },
        reduce, w, h, vs,
        (lead) => subject
          ? { position: orbitPoint(subject, subject.theta0 + time * subject.omega - lead * 1.3), size: subject.size }
          : { position: systems[system].pos, size: SUN },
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
      const stageEl = scroller.parentElement;
      const skyZoom = shot ? Math.log(D0 / D) / 0.55 : zoom.cur;
      stageEl?.style.setProperty('--zoom', Math.min(3, Math.max(-1, skyZoom)).toFixed(3));
      stageEl?.style.setProperty('--panx', (Math.sin(yaw) * 600).toFixed(1));
      stageEl?.style.setProperty('--pany', ((pitch - PITCH0) * 500).toFixed(1));
      if (stageEl) {
        const off = manualFocus.sys !== 0 || Math.abs(zoom.target) > 0.05 || Math.abs(Math.sin(cam.ty / 2)) > 0.01 || Math.abs(cam.tp - PITCH0) > 0.02;
        stageEl.dataset.off = off ? '1' : '0';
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

      const grid = gridLayout(w, orbits.length);
      const wantH = progress > 0 || modeRef.current === 'grid' ? Math.max(h, grid.height) : h;
      if (wantH !== canvasH) {
        canvasH = wantH;
        canvas.style.height = `${wantH}px`;
      }
      if (progress === 0 && scroller.scrollTop !== 0) scroller.scrollTop = 0;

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
          cover.style.opacity = '0';
          cover.style.pointerEvents = 'none';
          meta.style.visibility = 'hidden';
          const hidden = starRefs.current.get(o.id);
          if (hidden) hidden.style.opacity = '0';
          return;
        }

        const [px0, py0, pz0] = orbitPoint(o, o.theta0 + time * o.omega);
        const [vx, vy, vz] = view(px0 + sysPos[0] - foc.x, py0 + sysPos[1] - foc.y, pz0 + sysPos[2] - foc.z);
        const zc = D + vz;
        const fz = F / Math.max(zc, 0.9);
        const ox = cx + vx * fz;
        const oy = cy - vy * fz;
        const os = (o.size / BASE) * (fz / 80);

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
        const baseBlur = lerp((1 - o.depth) * 2.4 * clamp01((zc - D + 2) / 8), 0, e);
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
        cover.style.pointerEvents = ((nearFade < 0.3 || m < 0.6) && e < 0.5) || vis < 0.6 || (!o.own && e > 0.02) ? 'none' : '';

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

        cover.style.transform = `translate3d(${x - BASE / 2}px, ${y - BASE / 2}px, 0) rotate(${rot.toFixed(2)}deg) scale(${s})`;
        cover.style.opacity = String(opacity);
        cover.style.filter = blur < 0.05 ? 'none' : `blur(${blur.toFixed(2)}px)`;
        cover.style.setProperty('--b', e.toFixed(3));

        const metaWidth = o === subject ? px : Math.max(px, 132);
        meta.style.transform = `translate3d(${x - px / 2}px, ${y + px / 2 + 12}px, 0)`;
        meta.style.width = `${metaWidth}px`;
        meta.style.visibility = hideMeta ? 'hidden' : '';
        meta.style.setProperty('--b', e.toFixed(3));
        stack.push({ zc, z: introZ, els: [cover, meta] });

        const star = starRefs.current.get(o.id);
        if (star) {
          const showStar = !introOn && e < 0.02 ? starA * vis * collapse : 0;
          const sp = 5 + 12 * m;
          star.style.opacity = showStar.toFixed(3);
          star.style.width = star.style.height = `${sp.toFixed(1)}px`;
          star.style.transform = `translate3d(${(x - sp / 2).toFixed(1)}px, ${(y - sp / 2).toFixed(1)}px, 0)`;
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
        const ss = Math.min(8, Math.max(focused ? 0.34 : 0.3, fs / 80));
        const passing = clamp01((zcs - 0.3) / 0.9);
        const hero = !highlighted && si === (attention === 'friends' ? 1 : 0);
        const fade = shot ? lerp(1, smooth(clamp01((zcs - 2) / 4)), shot.framing) : 1;
        const visible = sysVis[si] * passing * fade * (hero ? 1 : 1 - (shot?.emphasis ?? 0) * 0.68);
        el.style.transform = `translate3d(${cx + sx * fs - SUN / 2}px, ${cy - sy2 * fs - SUN / 2}px, 0) scale(${ss.toFixed(3)})`;
        el.style.setProperty('--vis', visible.toFixed(3));
        // keep the name readable however small the sun gets
        el.style.setProperty('--inv', Math.min(3, 1 / ss).toFixed(3));
        el.style.setProperty('--gap', (4 + 14 / ss).toFixed(1));
        el.style.pointerEvents = visible < 0.4 ? 'none' : '';
        const labelOn = shot?.ready && destination ? hero : focused ? (ss > 0.55 && ss < 1.7) || ss <= 0.4 : visible > 0.5;
        el.style.setProperty('--lab', labelOn ? '1' : '0');
        stack.push({ zc: zcs, z: hero && shot?.ready ? 500 : 0, els: [el] });
      });

      // Faint rings show where each track travels.
      const rings = ringsRef.current;
      if (rings) {
        rings.style.opacity = introOn ? '0' : String(1 - progress);
        orbits.forEach((o, i) => {
          const path = ringRefs.current[i];
          if (!path) return;
          const a = sysVis[o.sys] * collapse;
          if (a < 0.01) {
            path.style.opacity = '0';
            return;
          }
          path.style.opacity = a.toFixed(3);
          const sp = systems[o.sys].pos;
          let d = '';
          let pen = false;
          for (let k = 0; k <= 72; k++) {
            const [qx, qy, qz] = orbitPoint(o, (k / 72) * Math.PI * 2);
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

      // Nearer things are drawn on top.
      stack.sort((a, b) => b.zc - a.zc);
      stack.forEach((it, rank) => {
        const z = it.z || rank * 2 + 2;
        it.els.forEach((el) => {
          if (el) el.style.zIndex = String(z);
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
      window.removeEventListener('pointermove', onMove);
    };
  }, [orbits, examples]);

  // Keyboard: Cmd/Ctrl+K opens search, Escape closes search first, then leaves the grid.
  useEffect(() => {
    if (locked) return;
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
  }, [searchOpen, locked]);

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
    let drag: { id: number; sx: number; sy: number; x: number; y: number; at: number; moved: boolean } | null = null;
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
      if ((e.button !== 0 && e.button !== 2) || !canZoom() || touches.size > 1) return;
      if ((e.target as HTMLElement).closest('.stage-top, .stage-zoom, .stage-center, .stage-search-layer')) return;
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
        }
      }
      if (drag && drag.id === e.pointerId) {
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
        drag.moved = true;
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
        swallowClick = drag.moved && e.button !== 2;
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
  }, [locked]);

  const featured = stop === 'play' || stop === 'share' ? examples[stop] : null;

  return (
    <div
      ref={stageRef}
      inert={arriving}
      className={cn('stage', arriving && 'is-arriving', touring && 'is-touring', isGrid && 'is-grid', introPhase !== 'done' && 'is-intro', introPhase === 'play' && 'is-intro-play')}
      onPointerDown={() => {
        if (introPhase === 'play') skipRef.current = true;
      }}
      onContextMenu={(e) => {
        // right-drag steers the camera, so keep the browser's menu out of the way
        if (!isGrid && !searchOpen) e.preventDefault();
      }}
    >
      <SpaceBackdrop />
      {introPhase !== 'done' && <ShuffleWord leaving={introPhase === 'fly'} />}

      <div className="stage-scroll" ref={scrollRef} inert={touring}>
        <div className="stage-canvas" ref={canvasRef}>
          <svg className="stage-rings" ref={ringsRef} aria-hidden="true">
            {orbits.map((o, i) => (
              <path
                key={o.id}
                ref={(el) => {
                  ringRefs.current[i] = el;
                }}
              />
            ))}
          </svg>
          {systems.map((sys, si) => {
            const focused = focusId === sys.id;
            const label = sys.own ? (focused ? 'Add track' : 'Your orbit') : sys.name;
            return (
              <div
                key={sys.id}
                className="stage-sun-wrap"
                ref={(el) => {
                  sunRefs.current[si] = el;
                }}
                inert={isGrid}
              >
                <button
                  type="button"
                  className={cn('stage-sun', !sys.own && 'is-friend')}
                  style={
                    sys.sun
                      ? ({
                          '--s0': sys.sun.stops[0],
                          '--s1': sys.sun.stops[1],
                          '--s2': sys.sun.stops[2],
                          '--s3': sys.sun.stops[3],
                          '--s4': sys.sun.stops[4],
                          '--glow': sys.sun.glow,
                          '--shade': sys.sun.shade,
                        } as React.CSSProperties)
                      : undefined
                  }
                  onClick={() => onSun(si)}
                  aria-label={sys.own ? (focused ? 'Add track' : 'Back to your orbit') : `Visit ${sys.name}'s orbit`}
                >
                  {sys.own && <Plus size={44} strokeWidth={1.5} />}
                </button>
                <span className="stage-sun-label">{label}</span>
              </div>
            );
          })}
          {orbits.map((o) => {
            const track = o.track;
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
                  <button
                    type="button"
                    className="stage-cover"
                    onClick={() => (o.own ? onOpenTrack(track.id) : onPlayTrack(track.id, o.queue))}
                    aria-label={`${o.own ? 'Open' : live ? 'Pause' : 'Play'} ${track.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={track.artwork} alt="" draggable={false} />
                  </button>
                  {o.own && (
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
                  className={cn('stage-meta', o === featured && stop === readyStop && 'tour-featured')}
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
                  <span>{o.own ? (track.projectId ? projectNames.get(track.projectId) ?? 'Single' : 'Single') : o.sysName}</span>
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
          <strong>{data.user.name}</strong>
          <span>@{data.user.handle}</span>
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

      {focusId !== 'me' && (
        <div className="stage-where glass" role="status">
          <span>{systems.find((x) => x.id === focusId)?.name}&rsquo;s orbit</span>
          <button type="button" onClick={recenter}>
            Back to my orbit
          </button>
        </div>
      )}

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
