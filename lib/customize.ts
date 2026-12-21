/**
 * Customization for the home galaxy: your sun, orbits, sky and camera.
 * Values live in this browser only (localStorage). Every visual is derived from
 * these settings, so the panel, presets and randomizer all share one model.
 * Your settings paint your own system only; each friend has their own look
 * (see lib/friends.ts), so their stars, planets and sky never follow yours.
 */

import type { FeatureId } from './unlocks';

export type CoverShape = 'square' | 'rounded' | 'circle';
export type PathStyle = 'solid' | 'dashed' | 'dotted';
export type NebulaToneId = 'dream' | 'ember' | 'lagoon' | 'orchid' | 'jade' | 'frost' | 'gilded' | 'twilight' | 'nova';

export type SunSettings = {
  /** last picked sun swatch, or "custom" after touching a colour */
  preset: string;
  core: string;
  mid: string;
  edge: string;
  glow: string;
  size: number;
  glowStrength: number;
  churn: number;
  pulse: number;
  rings: boolean;
  rays: boolean;
  moon: boolean;
  /** A small second star that circles yours. */
  companion: boolean;
  /** Hide the star behind a dark disc with a blazing rim. */
  eclipse: boolean;
  /** Star shop: burning loops of fire that arc off the star. */
  flare: boolean;
  /** Star shop: two bright beams that sweep around the star. */
  beams: boolean;
  /** Surface features, 0 (off) to 1 (full). */
  land: number;
  water: number;
  clouds: number;
  storm: number;
  craters: number;
  landColor: string;
  waterColor: string;
};

export type OrbitSettings = {
  spread: number;
  planetSize: number;
  tilt: number;
  /** Height of the orbit plane above (+) or below (−) the star, in world units. */
  height: number;
  /** 0 = each orbit at its own tilt and height, 1 = every orbit on one flat plane. */
  flat: number;
  speed: number;
  pathOpacity: number;
  pathWidth: number;
  pathTint: string;
  pathStyle: PathStyle;
  shape: CoverShape;
  halo: boolean;
  labels: boolean;
  /** A soft glow along the orbit lines. */
  pathGlow: boolean;
  /** Star shop: glowing dust trails behind each song cover. */
  cometDust: boolean;
  /** Star shop: orbit lines flow with moving light. */
  holo: boolean;
};

export type SkySettings = {
  background: string;
  nebulaTone: NebulaToneId;
  nebulaOpacity: number;
  nebulaSpeed: number;
  starDensity: number;
  starBrightness: number;
  starTint: string;
  twinkle: number;
  shooting: number;
  /** Soft ribbons of light across the sky, 0 (off) to 1 (full). */
  aurora: number;
  /** A bright band of stars across the sky, 0 (off) to 1 (full). */
  milkyWay: number;
  /** Bright meteor streaks racing across the sky, 0 (off) to 1 (full). */
  meteorStorm: number;
  /** A slow turning spiral of light in the sky, 0 (off) to 1 (full). */
  cosmicRift: number;
  /** Star shop: a slow rain of glittering stars, 0 (off) to 1 (full). */
  starRain: number;
  /** Star shop: tall ribbons of light swaying in the sky, 0 (off) to 1 (full). */
  pillars: number;
  /** Star shop: streams of light blowing out from your star, 0 (off) to 1 (full). */
  solarWind: number;
  grain: number;
  vignette: number;
};

export type MotionSettings = {
  autoOrbit: boolean;
  autoSpeed: number;
  sensitivity: number;
  parallax: number;
  depthBlur: number;
};

export type Customization = {
  sun: SunSettings;
  orbits: OrbitSettings;
  sky: SkySettings;
  motion: MotionSettings;
};

export type SunPalette = { id: string; name: string; core: string; mid: string; edge: string; glow: string };
export type NebulaTone = { id: NebulaToneId; name: string; colors: [number, number, number][] };
export type ScenePreset = { id: string; name: string; blurb: string; value: Customization };

/* ---------- colour helpers ---------- */

const HEX = /^#[0-9a-f]{6}$/i;

export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  let v = value.trim();
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  v = v.toLowerCase();
  return HEX.test(v) ? v : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const v = normalizeHex(hex, '#000000');
  return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
}

/** Mix two hex colours. t = 0 returns a, t = 1 returns b. */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const k = Math.min(1, Math.max(0, t));
  const to = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${to(ar + (br - ar) * k)}${to(ag + (bg - ag) * k)}${to(ab + (bb - ab) * k)}`;
}

const rgbList = (hex: string) => hexToRgb(hex).join(', ');

/** Hue in degrees and relative chroma (0..1) of a hex colour. */
function hexHueChroma(hex: string): { h: number; c: number } {
  const [r, g, b] = hexToRgb(hex).map((n) => n / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const c = max > 0 ? d / max : 0;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, c };
}

/* ---------- sun palettes ---------- */

export const SUN_PALETTES: SunPalette[] = [
  { id: 'amber', name: 'Amber', core: '#fff3c4', mid: '#ffb347', edge: '#d8431a', glow: '#ff9a3c' },
  { id: 'ion', name: 'Ion', core: '#e6f0ff', mid: '#4d8dff', edge: '#162a7a', glow: '#4d7dff' },
  { id: 'rose', name: 'Rose', core: '#ffe3ef', mid: '#ff6fa8', edge: '#84194f', glow: '#ff5c9d' },
  { id: 'violet', name: 'Violet', core: '#f0e4ff', mid: '#a066ff', edge: '#3d1580', glow: '#9b5cff' },
  { id: 'mint', name: 'Mint', core: '#e4fff5', mid: '#49dfb0', edge: '#0a5c4a', glow: '#35e0b0' },
  { id: 'ice', name: 'Ice', core: '#ffffff', mid: '#b8e2ff', edge: '#2f5f96', glow: '#7ec8ff' },
  { id: 'ember', name: 'Ember', core: '#ffe0c2', mid: '#ff5a36', edge: '#6b0f06', glow: '#ff4a2a' },
  { id: 'bone', name: 'Bone', core: '#ffffff', mid: '#e9e4d9', edge: '#7d7769', glow: '#fff2d6' },
  { id: 'gold', name: 'Gold', core: '#fff8d6', mid: '#ffd23f', edge: '#a86a00', glow: '#ffc93c' },
  { id: 'coral', name: 'Coral', core: '#fff0e4', mid: '#ff8a6b', edge: '#a1362f', glow: '#ff7a5c' },
  { id: 'lagoon', name: 'Lagoon', core: '#e8fbff', mid: '#3fd0e8', edge: '#0d4e73', glow: '#38c8e8' },
  { id: 'lime', name: 'Lime', core: '#f4ffd6', mid: '#9be04a', edge: '#2d6a12', glow: '#93e03c' },
  { id: 'neon', name: 'Neon', core: '#f2fff0', mid: '#6dff8a', edge: '#0d6b3a', glow: '#5dff86' },
  { id: 'twilight', name: 'Twilight', core: '#f3e8ff', mid: '#8a6cff', edge: '#241a7a', glow: '#8a6cff' },
  { id: 'nova', name: 'Nova', core: '#fff8e1', mid: '#ffb03a', edge: '#e0265a', glow: '#ff7a4a' },
];

export function sunPaletteById(id: string): SunPalette | undefined {
  return SUN_PALETTES.find((p) => p.id === id);
}

/* ---------- nebula tones ---------- */

export const NEBULA_TONES: NebulaTone[] = [
  { id: 'dream', name: 'Dream', colors: [[112, 56, 255], [22, 100, 255], [240, 44, 140], [30, 190, 230], [80, 36, 200]] },
  { id: 'ember', name: 'Ember', colors: [[255, 84, 28], [255, 38, 84], [255, 158, 44], [140, 22, 60], [255, 90, 20]] },
  { id: 'lagoon', name: 'Lagoon', colors: [[20, 180, 200], [16, 96, 255], [40, 220, 180], [10, 60, 160], [30, 140, 220]] },
  { id: 'orchid', name: 'Orchid', colors: [[230, 70, 220], [120, 50, 255], [255, 110, 170], [70, 30, 180], [200, 40, 160]] },
  { id: 'jade', name: 'Jade', colors: [[30, 200, 120], [18, 120, 90], [90, 230, 180], [10, 70, 90], [140, 230, 80]] },
  { id: 'frost', name: 'Frost', colors: [[200, 220, 255], [120, 150, 210], [230, 240, 255], [80, 100, 160], [170, 185, 230]] },
  { id: 'gilded', name: 'Gilded', colors: [[255, 190, 70], [255, 120, 40], [255, 230, 150], [120, 70, 20], [255, 160, 80]] },
  { id: 'twilight', name: 'Twilight', colors: [[90, 70, 255], [230, 70, 200], [70, 200, 255], [40, 30, 130], [160, 80, 255]] },
  { id: 'nova', name: 'Nova', colors: [[255, 110, 190], [60, 200, 255], [255, 225, 110], [150, 60, 255], [255, 140, 80]] },
];

const NEBULA_GEOMETRY = [
  { size: 'ellipse 46% 38% at 26% 30%', alpha: 0.85 },
  { size: 'ellipse 40% 34% at 76% 64%', alpha: 0.72 },
  { size: 'ellipse 34% 28% at 56% 88%', alpha: 0.5 },
  { size: 'ellipse 28% 24% at 86% 20%', alpha: 0.4 },
  { size: 'ellipse 30% 26% at 14% 78%', alpha: 0.5 },
];

/** The five soft clouds that make up the nebula, coloured by the chosen tone. */
export function nebulaBackground(sky: SkySettings): string {
  const tone = NEBULA_TONES.find((t) => t.id === sky.nebulaTone) ?? NEBULA_TONES[0];
  const keep = Math.min(1.5, Math.max(0, sky.nebulaOpacity));
  return tone.colors
    .map((c, i) => {
      const g = NEBULA_GEOMETRY[i];
      const a = Math.min(1, g.alpha * keep);
      return `radial-gradient(${g.size}, rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a.toFixed(3)}), transparent 72%)`;
    })
    .join(', ');
}

/* ---------- defaults ---------- */

const DEFAULT_SUN_PALETTE = SUN_PALETTES[0];

export const DEFAULT_CUSTOMIZATION: Customization = {
  sun: {
    preset: DEFAULT_SUN_PALETTE.id,
    core: DEFAULT_SUN_PALETTE.core,
    mid: DEFAULT_SUN_PALETTE.mid,
    edge: DEFAULT_SUN_PALETTE.edge,
    glow: DEFAULT_SUN_PALETTE.glow,
    size: 1,
    glowStrength: 1,
    churn: 1,
    pulse: 1,
    rings: false,
    rays: false,
    moon: false,
    companion: false,
    eclipse: false,
    flare: false,
    beams: false,
    land: 0,
    water: 0,
    clouds: 0,
    storm: 0,
    craters: 0,
    landColor: '#4f9d69',
    waterColor: '#49b8ff',
  },
  orbits: {
    spread: 1,
    planetSize: 1,
    tilt: 1,
    height: 0,
    flat: 0,
    speed: 1,
    pathOpacity: 0.16,
    pathWidth: 1,
    pathTint: '#d6e0ff',
    pathStyle: 'solid',
    shape: 'square',
    halo: false,
    labels: true,
    pathGlow: false,
    cometDust: false,
    holo: false,
  },
  sky: {
    background: '#04050b',
    nebulaTone: 'dream',
    nebulaOpacity: 1,
    nebulaSpeed: 1,
    starDensity: 1,
    starBrightness: 1,
    starTint: '#ffffff',
    twinkle: 1,
    shooting: 0,
    aurora: 0,
    milkyWay: 0,
    meteorStorm: 0,
    cosmicRift: 0,
    starRain: 0,
    pillars: 0,
    solarWind: 0,
    grain: 1,
    vignette: 1,
  },
  motion: {
    autoOrbit: false,
    autoSpeed: 0.6,
    sensitivity: 1,
    parallax: 1,
    depthBlur: 1,
  },
};

/* ---------- scene presets ---------- */

export function makeLook(parts: {
  sun?: Partial<SunSettings>;
  orbits?: Partial<OrbitSettings>;
  sky?: Partial<SkySettings>;
  motion?: Partial<MotionSettings>;
}): Customization {
  return {
    sun: { ...DEFAULT_CUSTOMIZATION.sun, ...parts.sun },
    orbits: { ...DEFAULT_CUSTOMIZATION.orbits, ...parts.orbits },
    sky: { ...DEFAULT_CUSTOMIZATION.sky, ...parts.sky },
    motion: { ...DEFAULT_CUSTOMIZATION.motion, ...parts.motion },
  };
}

const ion = SUN_PALETTES[1];
const rose = SUN_PALETTES[2];
const mint = SUN_PALETTES[4];
const ember = SUN_PALETTES[6];
const bone = SUN_PALETTES[7];

export const SCENE_PRESETS: ScenePreset[] = [
  {
    id: 'dream',
    name: 'Dream',
    blurb: 'The original night sky',
    value: makeLook({}),
  },
  {
    id: 'supernova',
    name: 'Supernova',
    blurb: 'A hot ember sun in a red storm',
    value: makeLook({
      sun: { preset: ember.id, core: ember.core, mid: ember.mid, edge: ember.edge, glow: ember.glow, rays: true, glowStrength: 1.3, pulse: 1.25, storm: 0.55, clouds: 0.2 },
      orbits: { speed: 1.4, spread: 1.06, tilt: 1.1, shape: 'rounded', halo: true, pathTint: '#ffb08a', pathOpacity: 0.24, pathStyle: 'dashed' },
      sky: { background: '#0a0204', nebulaTone: 'ember', nebulaOpacity: 1.12, nebulaSpeed: 1.25, starTint: '#ffd9b0', starDensity: 1.15, starBrightness: 1.08, shooting: 0.45, twinkle: 1.05, grain: 1.05, vignette: 1.05 },
      motion: { depthBlur: 1.1 },
    }),
  },
  {
    id: 'tidal',
    name: 'Tidal',
    blurb: 'Cool blue light, slow circular planets',
    value: makeLook({
      sun: { preset: ion.id, core: ion.core, mid: ion.mid, edge: ion.edge, glow: ion.glow, glowStrength: 1.15, water: 0.72, clouds: 0.32 },
      orbits: { speed: 0.75, spread: 1.05, planetSize: 1.06, tilt: 1.05, shape: 'circle', halo: true, pathTint: '#9cc8ff', pathOpacity: 0.28, pathStyle: 'dashed' },
      sky: { background: '#020812', nebulaTone: 'lagoon', nebulaOpacity: 1, nebulaSpeed: 0.8, starTint: '#bfe4ff', starDensity: 1.3, starBrightness: 1.05, shooting: 0.2, grain: 0.85 },
      motion: { autoOrbit: true, autoSpeed: 0.55, parallax: 1.15, depthBlur: 1.15 },
    }),
  },
  {
    id: 'aurora',
    name: 'Aurora',
    blurb: 'Green fire and a sky full of falling stars',
    value: makeLook({
      sun: { preset: mint.id, core: mint.core, mid: mint.mid, edge: mint.edge, glow: mint.glow, rays: true, land: 0.48, water: 0.34, clouds: 0.24, moon: true, landColor: '#1f7a55' },
      orbits: { speed: 0.9, spread: 1.12, tilt: 1.15, shape: 'circle', halo: true, pathTint: '#9ff2de', pathOpacity: 0.3, pathStyle: 'dotted' },
      sky: { background: '#020b0a', nebulaTone: 'jade', nebulaOpacity: 1.1, nebulaSpeed: 0.9, starTint: '#c8ffee', starDensity: 1.4, starBrightness: 1.08, shooting: 0.65, twinkle: 1.1, grain: 0.7 },
      motion: { autoOrbit: true, autoSpeed: 0.4, depthBlur: 1.2 },
    }),
  },
  {
    id: 'rose',
    name: 'Rose',
    blurb: 'Soft pink nebula with a haloed star',
    value: makeLook({
      sun: { preset: rose.id, core: rose.core, mid: rose.mid, edge: rose.edge, glow: rose.glow, rings: true, glowStrength: 1.1, clouds: 0.45 },
      orbits: { spread: 1.03, shape: 'rounded', halo: true, pathTint: '#ffb8d9', pathOpacity: 0.26, pathStyle: 'solid' },
      sky: { background: '#0b0410', nebulaTone: 'orchid', nebulaOpacity: 1.1, starTint: '#ffd6ec', shooting: 0.3, grain: 0.95, twinkle: 1.05 },
      motion: { depthBlur: 1.1 },
    }),
  },
  {
    id: 'mono',
    name: 'Mono',
    blurb: 'Quiet porcelain light on black',
    value: makeLook({
      sun: { preset: bone.id, core: bone.core, mid: bone.mid, edge: bone.edge, glow: bone.glow, glowStrength: 0.65, craters: 0.7, clouds: 0.12 },
      orbits: { speed: 0.8, pathTint: '#ffffff', pathOpacity: 0.18, shape: 'square' },
      sky: { background: '#08080a', nebulaTone: 'frost', nebulaOpacity: 0.32, nebulaSpeed: 0.7, starDensity: 0.9, shooting: 0, twinkle: 0.8, grain: 0.55, vignette: 0.9 },
      motion: { depthBlur: 0.9 },
    }),
  },
  {
    id: 'prism',
    name: 'Prism',
    blurb: 'Neon green star under violet curtains of light',
    value: makeLook({
      sun: { preset: 'neon', core: '#f2fff0', mid: '#6dff8a', edge: '#0d6b3a', glow: '#5dff86', rings: true, glowStrength: 1.2, pulse: 1.1, water: 0.3, clouds: 0.25 },
      orbits: { speed: 1.15, spread: 1.08, tilt: 1.12, shape: 'circle', halo: true, pathTint: '#b6ffd0', pathOpacity: 0.3, pathStyle: 'dotted', pathGlow: true },
      sky: { background: '#05041a', nebulaTone: 'twilight', nebulaOpacity: 1.05, nebulaSpeed: 1.1, starTint: '#d9e6ff', starDensity: 1.3, starBrightness: 1.05, shooting: 0.4, aurora: 0.65, grain: 0.9, twinkle: 1.05 },
      motion: { autoOrbit: true, autoSpeed: 0.5, depthBlur: 1.1 },
    }),
  },
  {
    id: 'comet',
    name: 'Comet',
    blurb: 'A golden twin star racing under the Milky Way',
    value: makeLook({
      sun: { preset: 'gold', core: '#fff8d6', mid: '#ffd23f', edge: '#a86a00', glow: '#ffc93c', companion: true, rays: true, glowStrength: 1.25, pulse: 1.2 },
      orbits: { speed: 1.6, spread: 1.1, tilt: 1.18, shape: 'rounded', halo: true, pathTint: '#ffe7a6', pathOpacity: 0.32, pathStyle: 'dashed', pathGlow: true },
      sky: { background: '#06040c', nebulaTone: 'dream', nebulaOpacity: 0.85, nebulaSpeed: 1.3, starTint: '#fff1d6', starDensity: 1.45, starBrightness: 1.1, shooting: 0.9, milkyWay: 0.95, grain: 1, twinkle: 1.15 },
      motion: { autoOrbit: true, autoSpeed: 0.7, depthBlur: 1.15 },
    }),
  },
  {
    id: 'binary',
    name: 'Binary',
    blurb: 'Two violet stars in a ringed dance over gilded clouds',
    value: makeLook({
      sun: { preset: 'twilight', core: '#f3e8ff', mid: '#8a6cff', edge: '#241a7a', glow: '#8a6cff', companion: true, moon: true, rings: true, glowStrength: 1.15, churn: 1.1, land: 0.35, water: 0.3, clouds: 0.2 },
      orbits: { speed: 0.95, spread: 1.1, tilt: 1.2, shape: 'circle', halo: true, pathTint: '#d3c2ff', pathOpacity: 0.3, pathStyle: 'dotted', pathGlow: true },
      sky: { background: '#0b0616', nebulaTone: 'gilded', nebulaOpacity: 0.95, nebulaSpeed: 0.8, starTint: '#ffe8c2', starDensity: 1.25, starBrightness: 1.05, shooting: 0.35, aurora: 0.35, grain: 0.95, twinkle: 1.05 },
      motion: { autoOrbit: true, autoSpeed: 0.45, depthBlur: 1.1 },
    }),
  },
  {
    id: 'blacksun',
    name: 'Black Sun',
    blurb: 'A dark eclipse ringed with fire under a burning sky',
    value: makeLook({
      sun: { preset: ember.id, core: ember.core, mid: ember.mid, edge: ember.edge, glow: ember.glow, eclipse: true, rings: true, rays: true, glowStrength: 1.5, pulse: 1.3 },
      orbits: { speed: 0.85, spread: 1.1, tilt: 1.18, shape: 'circle', halo: true, pathTint: '#ffb08a', pathOpacity: 0.34, pathStyle: 'dashed', pathGlow: true },
      sky: { background: '#0a0204', nebulaTone: 'ember', nebulaOpacity: 1.15, nebulaSpeed: 0.9, starTint: '#ffd9b0', starDensity: 1.3, starBrightness: 1.1, shooting: 0.8, meteorStorm: 0.8, cosmicRift: 0.75, aurora: 0.3, grain: 1.05, twinkle: 1.1 },
      motion: { autoOrbit: true, autoSpeed: 0.45, depthBlur: 1.15 },
    }),
  },
  {
    id: 'rapture',
    name: 'Rapture',
    blurb: 'A blazing rainbow star at the heart of everything',
    value: makeLook({
      sun: { preset: 'nova', core: '#fff8e1', mid: '#ffb03a', edge: '#e0265a', glow: '#ff7a4a', companion: true, moon: true, rings: true, rays: true, glowStrength: 1.6, pulse: 1.4, churn: 1.4 },
      orbits: { speed: 1.25, spread: 1.14, tilt: 1.22, shape: 'rounded', halo: true, pathTint: '#ffd6ec', pathOpacity: 0.4, pathStyle: 'dotted', pathGlow: true },
      sky: { background: '#07030f', nebulaTone: 'nova', nebulaOpacity: 1.2, nebulaSpeed: 1.2, starTint: '#ffe8f4', starDensity: 1.5, starBrightness: 1.15, shooting: 1, meteorStorm: 1, cosmicRift: 1, aurora: 0.9, milkyWay: 0.9, grain: 0.95, twinkle: 1.15 },
      motion: { autoOrbit: true, autoSpeed: 0.6, depthBlur: 1.15 },
    }),
  },
];

/* ---------- validation + storage ---------- */

function num(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

const SHAPES = ['square', 'rounded', 'circle'] as const;
const PATH_STYLES = ['solid', 'dashed', 'dotted'] as const;
const NEBULA_IDS = NEBULA_TONES.map((t) => t.id);

/** Turn anything (old saved data, hand-edited JSON) into a safe, complete setting. */
export function normalizeCustomization(raw: unknown): Customization {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rs = (r.sun && typeof r.sun === 'object' ? r.sun : {}) as Record<string, unknown>;
  const ro = (r.orbits && typeof r.orbits === 'object' ? r.orbits : {}) as Record<string, unknown>;
  const rk = (r.sky && typeof r.sky === 'object' ? r.sky : {}) as Record<string, unknown>;
  const rm = (r.motion && typeof r.motion === 'object' ? r.motion : {}) as Record<string, unknown>;
  const d = DEFAULT_CUSTOMIZATION;
  return {
    sun: {
      preset: typeof rs.preset === 'string' ? rs.preset : d.sun.preset,
      core: normalizeHex(rs.core, d.sun.core),
      mid: normalizeHex(rs.mid, d.sun.mid),
      edge: normalizeHex(rs.edge, d.sun.edge),
      glow: normalizeHex(rs.glow, d.sun.glow),
      size: num(rs.size, 0.55, 1.6, d.sun.size),
      glowStrength: num(rs.glowStrength, 0, 2, d.sun.glowStrength),
      churn: num(rs.churn, 0, 2.5, d.sun.churn),
      pulse: num(rs.pulse, 0, 2.5, d.sun.pulse),
      rings: bool(rs.rings, d.sun.rings),
      rays: bool(rs.rays, d.sun.rays),
      moon: bool(rs.moon, d.sun.moon),
      companion: bool(rs.companion, d.sun.companion),
      eclipse: bool(rs.eclipse, d.sun.eclipse),
      flare: bool(rs.flare, d.sun.flare),
      beams: bool(rs.beams, d.sun.beams),
      land: num(rs.land, 0, 1, d.sun.land),
      water: num(rs.water, 0, 1, d.sun.water),
      clouds: num(rs.clouds, 0, 1, d.sun.clouds),
      storm: num(rs.storm, 0, 1, d.sun.storm),
      craters: num(rs.craters, 0, 1, d.sun.craters),
      landColor: normalizeHex(rs.landColor, d.sun.landColor),
      waterColor: normalizeHex(rs.waterColor, d.sun.waterColor),
    },
    orbits: {
      spread: num(ro.spread, 0.7, 1.5, d.orbits.spread),
      planetSize: num(ro.planetSize, 0.65, 1.4, d.orbits.planetSize),
      tilt: num(ro.tilt, 0.35, 1.6, d.orbits.tilt),
      height: num(ro.height, -2.4, 2.4, d.orbits.height),
      flat: num(ro.flat, 0, 1, d.orbits.flat),
      speed: num(ro.speed, 0, 3, d.orbits.speed),
      pathOpacity: num(ro.pathOpacity, 0, 0.8, d.orbits.pathOpacity),
      pathWidth: num(ro.pathWidth, 0.5, 3, d.orbits.pathWidth),
      pathTint: normalizeHex(ro.pathTint, d.orbits.pathTint),
      pathStyle: oneOf(ro.pathStyle, PATH_STYLES, d.orbits.pathStyle),
      shape: oneOf(ro.shape, SHAPES, d.orbits.shape),
      halo: bool(ro.halo, d.orbits.halo),
      labels: bool(ro.labels, d.orbits.labels),
      pathGlow: bool(ro.pathGlow, d.orbits.pathGlow),
      cometDust: bool(ro.cometDust, d.orbits.cometDust),
      holo: bool(ro.holo, d.orbits.holo),
    },
    sky: {
      background: normalizeHex(rk.background, d.sky.background),
      nebulaTone: oneOf(rk.nebulaTone, NEBULA_IDS, d.sky.nebulaTone),
      nebulaOpacity: num(rk.nebulaOpacity, 0, 1.5, d.sky.nebulaOpacity),
      nebulaSpeed: num(rk.nebulaSpeed, 0.2, 3, d.sky.nebulaSpeed),
      starDensity: num(rk.starDensity, 0.2, 2, d.sky.starDensity),
      starBrightness: num(rk.starBrightness, 0.3, 1.8, d.sky.starBrightness),
      starTint: normalizeHex(rk.starTint, d.sky.starTint),
      twinkle: num(rk.twinkle, 0, 1.5, d.sky.twinkle),
      shooting: num(rk.shooting, 0, 1, d.sky.shooting),
      aurora: num(rk.aurora, 0, 1, d.sky.aurora),
      milkyWay: num(rk.milkyWay, 0, 1, d.sky.milkyWay),
      meteorStorm: num(rk.meteorStorm, 0, 1, d.sky.meteorStorm),
      cosmicRift: num(rk.cosmicRift, 0, 1, d.sky.cosmicRift),
      starRain: num(rk.starRain, 0, 1, d.sky.starRain),
      pillars: num(rk.pillars, 0, 1, d.sky.pillars),
      solarWind: num(rk.solarWind, 0, 1, d.sky.solarWind),
      grain: num(rk.grain, 0, 1.8, d.sky.grain),
      vignette: num(rk.vignette, 0, 1.5, d.sky.vignette),
    },
    motion: {
      autoOrbit: bool(rm.autoOrbit, d.motion.autoOrbit),
      autoSpeed: num(rm.autoSpeed, 0.1, 2, d.motion.autoSpeed),
      sensitivity: num(rm.sensitivity, 0.4, 2, d.motion.sensitivity),
      parallax: num(rm.parallax, 0, 2, d.motion.parallax),
      depthBlur: num(rm.depthBlur, 0, 2.5, d.motion.depthBlur),
    },
  };
}

const KEY = 'orbit.customization.v1';

export function readCustomization(): Customization {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return raw ? normalizeCustomization(raw) : DEFAULT_CUSTOMIZATION;
  } catch {
    // Private mode or broken storage must never stop the scene from loading.
    return DEFAULT_CUSTOMIZATION;
  }
}

export function saveCustomization(value: Customization) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // ignore: the scene still works for this visit
  }
}

const THEMES_KEY = 'orbit.themes.v1';
export const MAX_SAVED_THEMES = 24;

export type SavedTheme = { id: string; name: string; value: Customization };

/** Saved looks live in this browser, separate from the theme you are using now. */
export function readSavedThemes(): SavedTheme[] {
  try {
    const raw = JSON.parse(localStorage.getItem(THEMES_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: SavedTheme[] = [];
    raw.forEach((entry, i) => {
      if (!entry || typeof entry !== 'object') return;
      const t = entry as Record<string, unknown>;
      let id = typeof t.id === 'string' && t.id ? t.id : `theme-${i}`;
      while (seen.has(id)) id = `${id}-${i}`;
      seen.add(id);
      const name =
        typeof t.name === 'string' && t.name.trim() ? t.name.trim().slice(0, 28) : `Theme ${i + 1}`;
      out.push({ id, name, value: normalizeCustomization(t.value) });
    });
    return out.slice(0, MAX_SAVED_THEMES);
  } catch {
    return [];
  }
}

export function saveSavedThemes(list: SavedTheme[]) {
  try {
    localStorage.setItem(
      THEMES_KEY,
      JSON.stringify(list.slice(0, MAX_SAVED_THEMES).map((t) => ({ id: t.id, name: t.name, value: t.value }))),
    );
  } catch {
    // ignore: saved themes simply stay for this visit
  }
}

/** Next free default name, so unnamed saves never clash. */
export function nextThemeName(list: SavedTheme[]): string {
  const used = new Set(list.map((t) => t.name));
  let n = list.length + 1;
  while (used.has(`Theme ${n}`)) n++;
  return `Theme ${n}`;
}

export function isDefaultCustomization(value: Customization): boolean {
  return JSON.stringify(value) === JSON.stringify(DEFAULT_CUSTOMIZATION);
}

/* ---------- randomizer ---------- */

const BACKGROUNDS = ['#04050b', '#070312', '#020812', '#0a0204', '#050a08', '#0b0410', '#08080a'];
const LAND_COLORS = ['#4f9d69', '#3f8f7a', '#6aa84f', '#8c6b3f', '#9a5a3a', '#b06d86'];
const WATER_COLORS = ['#49b8ff', '#3d8fe0', '#5ccfd8', '#6aa8ff', '#7be0d0', '#6f8dff'];
const r2 = (v: number) => Math.round(v * 100) / 100;
const rnd = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const coin = (chance = 0.5) => Math.random() < chance;

/** Build a fresh, always-valid look: new palette, sky, orbit style and motion.
 *  `isUnlocked` keeps "Surprise me" to the looks the user has unlocked so far. */
export function randomizeCustomization(isUnlocked: (feature: FeatureId) => boolean = () => true): Customization {
  const palettes = SUN_PALETTES.filter((p) => isUnlocked(`palette:${p.id}` as FeatureId));
  const tones = NEBULA_TONES.filter((t) => isUnlocked(`nebula:${t.id}` as FeatureId));
  const pal = pick(palettes.length ? palettes : SUN_PALETTES);
  const tone = pick(tones.length ? tones : NEBULA_TONES);
  const shape = pick(SHAPES);
  const pathStyle = pick(PATH_STYLES);
  const dark = pick(BACKGROUNDS);
  const sun: SunSettings = {
    preset: pal.id,
    core: pal.core,
    mid: pal.mid,
    edge: pal.edge,
    glow: pal.glow,
    size: r2(rnd(0.85, 1.28)),
    glowStrength: r2(rnd(0.7, 1.45)),
    churn: r2(rnd(0.5, 1.9)),
    pulse: r2(rnd(0.6, 1.7)),
    rings: isUnlocked('sun:rings') && coin(0.45),
    rays: isUnlocked('sun:rays') && coin(0.4),
    moon: isUnlocked('sun:moon') && coin(0.38),
          companion: isUnlocked('sun:companion') && coin(0.3),
      eclipse: isUnlocked('sun:eclipse') && coin(0.18),
      flare: isUnlocked('sun:flare') && coin(0.4),
      beams: isUnlocked('sun:beams') && coin(0.35),
      land: coin(0.55) ? r2(rnd(0.28, 0.78)) : 0,
    water: coin(0.55) ? r2(rnd(0.28, 0.78)) : 0,
    clouds: coin(0.5) ? r2(rnd(0.22, 0.72)) : 0,
    storm: coin(0.4) ? r2(rnd(0.24, 0.76)) : 0,
    craters: coin(0.35) ? r2(rnd(0.24, 0.72)) : 0,
    landColor: pick(LAND_COLORS),
    waterColor: pick(WATER_COLORS),
  };
  const pathTint = mixHex(pal.glow, '#ffffff', r2(rnd(0.25, 0.6)));
  const starTint = mixHex(pal.core, '#ffffff', r2(rnd(0.1, 0.6)));
  return {
    sun,
    orbits: {
      spread: r2(rnd(0.95, 1.25)),
      planetSize: r2(rnd(0.92, 1.15)),
      tilt: r2(rnd(0.8, 1.3)),
      height: r2(rnd(-1.1, 1.1)),
      flat: coin(0.3) ? r2(rnd(0.35, 1)) : 0,
      speed: r2(rnd(0.65, 1.65)),
      pathOpacity: r2(rnd(0.14, 0.36)),
      pathWidth: r2(rnd(0.8, 1.8)),
      pathTint,
      pathStyle,
      shape,
      halo: coin(0.65),
      labels: true,
      pathGlow: isUnlocked('orbits:pathGlow') && coin(0.4),
      cometDust: isUnlocked('orbits:cometDust') && coin(0.45),
      holo: isUnlocked('orbits:holo') && coin(0.35),
    },
    sky: {
      background: dark,
      nebulaTone: tone.id,
      nebulaOpacity: r2(rnd(0.75, 1.3)),
      nebulaSpeed: r2(rnd(0.7, 1.5)),
      starDensity: r2(rnd(0.9, 1.55)),
      starBrightness: r2(rnd(0.9, 1.25)),
      starTint,
      twinkle: r2(rnd(0.7, 1.25)),
      shooting: coin(0.65) ? r2(rnd(0.15, 0.65)) : 0,
      aurora: isUnlocked('sky:aurora') && coin(0.4) ? r2(rnd(0.25, 0.75)) : 0,
      milkyWay: isUnlocked('sky:milkyWay') && coin(0.4) ? r2(rnd(0.3, 0.85)) : 0,
      meteorStorm: isUnlocked('sky:meteorStorm') && coin(0.3) ? r2(rnd(0.3, 0.9)) : 0,
      cosmicRift: isUnlocked('sky:cosmicRift') && coin(0.3) ? r2(rnd(0.3, 0.9)) : 0,
      starRain: isUnlocked('sky:starRain') && coin(0.45) ? r2(rnd(0.3, 0.95)) : 0,
      pillars: isUnlocked('sky:pillars') && coin(0.45) ? r2(rnd(0.35, 1)) : 0,
      solarWind: isUnlocked('sky:solarWind') && coin(0.4) ? r2(rnd(0.35, 0.9)) : 0,
      grain: r2(rnd(0.6, 1.2)),
      vignette: r2(rnd(0.75, 1.15)),
    },
    motion: {
      autoOrbit: coin(0.45),
      autoSpeed: r2(rnd(0.35, 0.85)),
      sensitivity: 1,
      parallax: r2(rnd(0.75, 1.45)),
      depthBlur: r2(rnd(0.8, 1.25)),
    },
  };
}

/* ---------- star surface ---------- */

/** Rough continent outlines for a 120 x 120 star disc. Lobes overlap into one landmass each. */
export const CONTINENT_PATHS: string[] = [
  'M58.3 33.3L59.4 35.5L59.3 38.0L57.5 40.4L59.3 43.2L59.7 46.3L59.6 49.8L55.8 51.7L52.9 53.9L48.4 53.6L45.9 56.1L42.7 58.3L39.1 58.5L35.4 59.5L30.9 61.3L27.4 59.9L24.5 58.1L24.5 53.7L24.7 50.4L25.4 47.5L21.2 46.8L21.1 44.4L22.6 41.8L21.4 39.5L24.8 37.5L23.4 34.7L22.7 31.3L25.3 29.1L27.9 27.0L28.3 21.1L32.1 18.3L36.6 17.1L41.0 18.4L44.5 21.1L46.4 25.1L49.9 24.2L51.4 26.7L53.3 28.2L55.7 29.3L58.0 30.8Z',
  'M68.3 30.4L67.3 31.7L66.1 32.8L64.7 33.9L62.5 34.3L60.5 36.1L57.7 34.7L54.6 34.5L51.1 33.7L48.6 31.6L49.7 28.7L48.5 26.9L47.4 24.8L47.2 22.7L48.7 21.2L50.2 19.8L53.3 20.0L55.6 20.0L57.8 19.7L60.4 18.6L62.9 20.3L66.0 21.0L68.4 22.8L71.9 24.6L72.7 27.2L72.3 29.5Z',
  'M39.6 58.6L35.4 59.4L33.3 60.2L32.2 62.0L29.9 62.0L27.9 64.1L25.3 63.7L22.9 62.6L20.5 61.3L17.2 60.0L18.6 56.7L18.0 54.4L18.2 52.0L19.9 50.2L20.4 47.4L23.3 47.2L26.0 47.6L28.1 47.9L30.4 47.1L32.7 48.0L36.0 48.3L37.9 50.4L39.4 52.9L40.4 55.8Z',
  'M56.0 56.8L57.5 58.3L57.2 60.2L56.5 62.5L53.5 63.1L51.3 64.4L48.5 65.0L46.4 63.6L44.3 62.8L43.1 61.2L41.9 59.6L43.0 57.7L44.5 56.3L45.1 54.7L46.2 52.6L48.6 50.9L51.5 51.0L54.2 51.5L56.7 52.4L55.9 55.2Z',
  'M20.9 37.8L20.4 39.0L19.3 40.3L17.4 40.9L15.2 40.4L13.7 39.0L13.8 37.5L12.5 36.1L12.7 34.4L14.7 33.8L16.6 33.0L18.6 34.0L20.3 35.0L21.4 36.4Z',
  'M93.4 80.3L92.3 81.6L91.1 82.9L90.4 84.8L88.7 86.0L86.6 86.8L84.8 89.4L81.9 90.5L78.8 90.1L75.8 88.6L74.1 85.4L73.1 82.6L70.1 81.7L68.5 79.6L68.9 77.0L66.8 75.0L65.7 72.6L66.3 70.3L67.6 68.5L70.8 67.9L72.0 66.6L70.7 63.0L73.5 63.0L75.5 62.2L77.4 61.4L80.0 62.8L82.1 61.9L84.9 59.6L87.0 62.0L90.6 61.5L94.2 62.2L97.8 63.8L98.9 67.0L98.6 70.2L94.9 73.2L96.2 75.2L95.8 77.2L93.7 78.5Z',
  'M103.8 55.3L101.7 58.2L101.6 60.3L100.8 62.2L99.5 63.5L98.2 65.0L96.0 63.9L94.4 65.8L92.3 65.4L91.0 63.5L89.3 62.1L87.7 60.2L86.2 57.8L86.4 55.0L88.9 53.6L91.0 53.1L92.2 51.8L93.9 51.6L95.5 51.6L97.4 51.4L99.7 51.7L101.9 53.0Z',
  'M76.3 89.3L75.8 90.6L75.3 92.1L74.0 93.6L71.4 93.5L69.1 92.6L66.1 93.2L64.3 91.5L62.6 90.0L61.8 88.2L62.8 86.5L63.0 84.9L65.6 84.6L67.2 84.0L68.5 81.8L71.3 81.5L74.3 82.2L76.7 83.8L77.4 86.0L77.7 87.8Z',
  'M109.7 85.6L108.8 87.3L106.8 88.2L104.6 87.3L103.2 85.8L102.6 84.2L102.1 82.4L103.1 80.6L105.2 79.7L107.3 81.0L108.9 82.1L110.3 83.7Z',
  'M46.5 92.6L48.9 93.8L50.4 95.7L47.9 97.8L44.1 99.3L40.9 100.3L39.6 102.4L36.0 102.4L33.4 102.7L30.7 103.5L28.8 102.6L26.1 102.9L24.4 102.2L19.8 102.9L19.6 101.1L19.9 99.4L20.8 97.7L20.4 96.2L20.6 94.5L21.8 92.7L22.3 90.2L25.9 89.1L29.6 88.9L32.6 88.7L35.2 88.6L38.2 88.0L39.0 90.0L41.3 90.1L42.5 91.0L44.9 91.5Z',
  'M53.6 104.7L52.0 105.7L51.0 107.1L48.9 107.5L46.5 107.8L44.0 106.9L42.2 105.1L43.3 103.0L43.0 101.5L43.8 100.1L45.0 98.9L47.0 98.1L49.6 97.7L51.4 99.7L53.0 101.2L53.9 103.0Z',
  'M61.4 94.7L60.4 95.8L58.9 96.1L57.5 96.5L56.0 95.9L54.2 94.9L54.6 93.3L55.9 92.5L57.0 91.7L58.5 91.6L60.1 92.0L60.8 93.3Z',
  'M91.4 26.8L91.8 28.5L89.6 29.2L87.8 30.0L85.5 29.0L84.1 28.2L82.4 27.7L79.3 26.8L79.8 25.1L80.4 23.6L82.7 23.0L84.7 22.9L86.5 23.0L89.0 22.6L90.2 24.1L90.9 25.4Z',
];

/** White disc with the continents cut out, so the sea never paints over the land. */
export const LAND_MASK_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/>${CONTINENT_PATHS.map(
    (d) => `<path d="${d}" fill="#000"/>`,
  ).join('')}</svg>`,
)}")`;

/** Crater marks: rough, varied rock bowls with a lit rim and a shaded inside. */
/** Crater marks: rough, varied rock bowls with a lit rim and a shaded inside. */
/** Crater marks: rough, varied rock bowls with a lit rim and a shaded inside. */
export type CraterMark = { rim: string; bowl: string; core: string; peak?: string; rimO: number; bowlO: number; coreO: number; peakO?: number };
export const CRATERS: CraterMark[] = [
  { rim: 'M64.2 18.2C63.7 19.0 61.8 19.0 60.7 19.4C59.6 19.8 58.7 20.3 57.8 20.5C56.9 20.6 56.2 20.2 55.4 20.2C54.7 20.2 54.1 20.4 53.3 20.5C52.4 20.5 51.4 20.6 50.1 20.4C48.8 20.2 46.1 19.7 45.6 19.1C45.1 18.6 47.1 17.8 47.1 17.1C47.1 16.3 46.1 15.4 45.6 14.5C45.1 13.6 44.2 12.6 44.1 11.8C44.0 11.1 44.3 10.4 45.2 9.9C46.0 9.4 47.9 9.0 49.2 9.0C50.5 8.9 52.2 9.4 53.1 9.5C54.0 9.7 54.1 9.6 54.6 9.9C55.1 10.2 55.3 11.0 56.2 11.4C57.1 11.9 58.8 12.0 60.0 12.6C61.2 13.2 62.8 13.9 63.5 14.9C64.2 15.8 64.6 17.5 64.2 18.2Z', bowl: 'M61.8 16.8C61.4 17.4 59.8 17.5 58.9 17.8C58.1 18.1 57.3 18.5 56.6 18.7C55.8 18.8 55.2 18.5 54.6 18.5C54.0 18.5 53.6 18.6 52.9 18.7C52.1 18.7 51.4 18.8 50.3 18.6C49.3 18.4 47.0 18.0 46.6 17.6C46.2 17.1 47.9 16.5 47.9 15.9C47.9 15.3 47.0 14.5 46.6 13.8C46.2 13.1 45.5 12.2 45.4 11.6C45.4 11.0 45.6 10.4 46.3 10.0C47.0 9.7 48.5 9.3 49.6 9.3C50.7 9.2 52.0 9.6 52.7 9.8C53.5 9.9 53.5 9.8 53.9 10.0C54.4 10.3 54.5 10.9 55.3 11.3C56.0 11.7 57.4 11.8 58.4 12.3C59.4 12.7 60.7 13.3 61.2 14.1C61.8 14.9 62.1 16.2 61.8 16.8Z', core: 'M57.2 14.9C56.9 15.2 56.0 15.3 55.5 15.4C55.1 15.6 54.6 15.9 54.2 15.9C53.8 16.0 53.4 15.8 53.1 15.8C52.7 15.8 52.5 15.9 52.1 15.9C51.7 15.9 51.2 16.0 50.6 15.9C50.0 15.8 48.7 15.6 48.5 15.3C48.3 15.0 49.2 14.7 49.2 14.4C49.2 14.0 48.8 13.6 48.5 13.2C48.3 12.7 47.9 12.3 47.8 11.9C47.8 11.5 47.9 11.2 48.3 11.0C48.7 10.8 49.6 10.6 50.2 10.6C50.8 10.5 51.6 10.8 52.0 10.8C52.4 10.9 52.5 10.9 52.7 11.0C52.9 11.2 53.0 11.5 53.5 11.7C53.9 11.9 54.7 12.0 55.2 12.3C55.8 12.5 56.5 12.9 56.9 13.3C57.2 13.8 57.4 14.5 57.2 14.9Z', peak: 'M52.1 15.9C51.9 16.1 52.3 17.0 52.4 16.6C52.5 16.2 52.6 14.1 52.8 13.6C52.9 13.1 53.1 13.2 53.4 13.4C53.8 13.5 54.8 14.1 54.9 14.3C54.9 14.6 54.3 14.8 53.9 15.1C53.4 15.4 52.4 15.6 52.1 15.9Z', peakO: 0.67, rimO: 0.46, bowlO: 0.47, coreO: 0.28 },
  { rim: 'M48.4 90.5C48.2 91.3 47.0 91.4 46.4 92.1C45.8 92.8 45.3 94.0 44.8 94.6C44.2 95.2 44.2 95.8 43.2 95.8C42.3 95.8 40.1 95.0 39.2 94.4C38.3 93.9 38.1 92.9 37.7 92.4C37.3 91.8 37.4 91.3 37.0 90.9C36.6 90.5 36.1 90.4 35.5 89.9C34.8 89.3 33.3 88.5 33.1 87.6C33.0 86.8 34.2 85.7 34.5 84.8C34.8 83.8 34.5 82.5 35.0 81.9C35.5 81.4 36.7 81.2 37.5 81.5C38.4 81.9 39.2 83.9 40.1 84.1C40.9 84.3 41.6 82.7 42.6 82.7C43.5 82.7 44.9 83.6 45.8 84.1C46.7 84.6 47.9 85.2 48.2 85.7C48.5 86.2 47.5 86.2 47.6 87.0C47.6 87.8 48.6 89.6 48.4 90.5Z', bowl: 'M46.4 89.6C46.2 90.3 45.3 90.4 44.8 90.9C44.4 91.5 43.9 92.4 43.5 92.9C43.1 93.4 43.0 93.9 42.3 93.8C41.6 93.8 39.8 93.2 39.1 92.7C38.4 92.3 38.2 91.6 37.9 91.1C37.6 90.6 37.6 90.3 37.3 89.9C37.0 89.6 36.6 89.5 36.1 89.1C35.6 88.7 34.4 88.0 34.3 87.3C34.1 86.7 35.1 85.8 35.3 85.1C35.6 84.3 35.3 83.2 35.7 82.8C36.1 82.4 37.1 82.2 37.8 82.5C38.4 82.8 39.1 84.4 39.8 84.5C40.4 84.7 41.0 83.4 41.8 83.4C42.5 83.4 43.6 84.1 44.3 84.5C45.1 84.9 46.0 85.4 46.2 85.8C46.5 86.2 45.7 86.2 45.8 86.8C45.8 87.5 46.5 88.9 46.4 89.6Z', core: 'M43.5 87.7C43.4 88.1 42.9 88.2 42.6 88.5C42.3 88.9 42.0 89.4 41.7 89.7C41.5 90.0 41.4 90.4 41.0 90.3C40.5 90.3 39.5 89.9 39.0 89.7C38.5 89.4 38.4 88.9 38.2 88.6C38.0 88.3 38.1 88.1 37.9 87.9C37.7 87.7 37.4 87.7 37.1 87.4C36.8 87.1 36.1 86.7 36.0 86.3C35.9 85.9 36.5 85.3 36.6 84.9C36.8 84.4 36.6 83.7 36.9 83.4C37.1 83.2 37.7 83.1 38.2 83.3C38.6 83.4 39.0 84.4 39.4 84.5C39.8 84.6 40.2 83.8 40.7 83.8C41.1 83.8 41.8 84.3 42.3 84.5C42.7 84.8 43.3 85.1 43.4 85.3C43.6 85.6 43.1 85.6 43.1 86.0C43.2 86.4 43.6 87.3 43.5 87.7Z', peak: 'M42.8 88.7C42.6 88.8 40.9 88.9 40.2 88.8C39.4 88.7 38.6 88.6 38.5 88.1C38.4 87.5 39.1 85.6 39.6 85.7C40.1 85.7 40.7 87.8 41.3 88.3C41.8 88.8 43.0 88.6 42.8 88.7Z', peakO: 0.47, rimO: 0.54, bowlO: 0.47, coreO: 0.35 },
  { rim: 'M70.5 80.0C69.7 79.7 69.1 78.1 68.5 77.6C67.9 77.1 67.7 77.4 67.0 77.0C66.3 76.7 64.7 76.2 64.3 75.4C64.0 74.6 64.8 73.3 64.9 72.3C65.0 71.3 64.8 70.4 65.2 69.6C65.6 68.8 66.6 67.8 67.3 67.5C68.1 67.2 68.9 67.5 69.5 68.0C70.2 68.5 70.7 69.6 71.3 70.4C71.9 71.3 72.8 72.3 73.1 73.1C73.5 73.9 73.6 74.0 73.6 75.1C73.7 76.2 73.9 78.7 73.4 79.5C72.9 80.3 71.3 80.4 70.5 80.0Z', bowl: 'M69.8 78.1C69.2 77.8 68.8 76.6 68.3 76.2C67.9 75.9 67.8 76.1 67.2 75.8C66.7 75.6 65.5 75.2 65.2 74.6C65.0 74.0 65.5 73.0 65.6 72.3C65.7 71.6 65.5 70.8 65.8 70.2C66.1 69.6 66.9 68.9 67.5 68.7C68.0 68.5 68.6 68.7 69.1 69.1C69.6 69.4 70.0 70.3 70.4 70.9C70.9 71.5 71.5 72.3 71.8 72.9C72.1 73.5 72.1 73.6 72.1 74.4C72.2 75.2 72.4 77.1 72.0 77.7C71.6 78.3 70.4 78.3 69.8 78.1Z', core: 'M68.8 75.8C68.4 75.6 68.1 74.8 67.8 74.6C67.5 74.3 67.4 74.5 67.1 74.3C66.7 74.1 65.9 73.9 65.8 73.5C65.6 73.1 66.0 72.5 66.0 72.0C66.1 71.5 66.0 71.0 66.2 70.6C66.4 70.3 66.9 69.8 67.2 69.6C67.6 69.5 68.0 69.6 68.3 69.9C68.6 70.1 68.9 70.7 69.2 71.1C69.5 71.5 69.9 72.0 70.1 72.4C70.3 72.7 70.3 72.8 70.3 73.3C70.3 73.9 70.4 75.1 70.2 75.5C69.9 75.9 69.2 75.9 68.8 75.8Z', peak: 'M68.3 76.1C68.3 76.3 69.0 75.5 68.8 74.9C68.6 74.3 67.1 73.1 67.2 72.7C67.2 72.3 68.6 72.3 69.1 72.5C69.7 72.7 70.5 73.5 70.5 73.7C70.4 73.9 69.2 73.1 68.8 73.5C68.5 73.9 68.3 75.8 68.3 76.1Z', peakO: 0.68, rimO: 0.53, bowlO: 0.48, coreO: 0.25 },
  { rim: 'M41.7 43.0C41.2 42.6 41.1 41.9 41.2 41.3C41.3 40.7 41.7 40.2 42.1 39.4C42.5 38.7 43.0 37.6 43.5 36.9C44.0 36.2 44.3 35.3 45.1 35.5C45.8 35.6 47.0 37.6 47.9 37.8C48.7 38.0 49.9 36.3 50.2 36.7C50.6 37.1 49.9 39.5 50.0 40.2C50.0 41.0 50.4 40.6 50.6 41.2C50.8 41.7 51.5 42.7 51.4 43.6C51.2 44.4 50.4 46.0 49.6 46.3C48.8 46.6 47.3 45.3 46.5 45.3C45.7 45.2 45.2 46.2 44.8 46.0C44.4 45.8 44.7 44.5 44.2 44.0C43.6 43.5 42.2 43.5 41.7 43.0Z', bowl: 'M42.1 42.4C41.7 42.0 41.7 41.5 41.7 41.0C41.8 40.5 42.2 40.0 42.5 39.4C42.8 38.8 43.2 37.8 43.6 37.3C44.0 36.7 44.4 35.9 45.0 36.1C45.6 36.2 46.6 37.8 47.3 38.0C48.1 38.2 49.0 36.7 49.3 37.1C49.6 37.4 49.1 39.4 49.1 40.1C49.2 40.7 49.4 40.4 49.6 40.8C49.8 41.3 50.4 42.1 50.3 42.9C50.1 43.6 49.5 44.9 48.8 45.2C48.1 45.4 46.9 44.3 46.2 44.3C45.5 44.3 45.1 45.1 44.7 44.9C44.4 44.7 44.6 43.6 44.2 43.2C43.8 42.8 42.6 42.8 42.1 42.4Z', core: 'M43.1 41.3C42.8 41.1 42.8 40.8 42.8 40.4C42.9 40.1 43.1 39.8 43.3 39.4C43.5 39.0 43.8 38.4 44.0 38.1C44.3 37.7 44.5 37.3 44.9 37.3C45.3 37.4 45.9 38.5 46.4 38.6C46.8 38.7 47.5 37.8 47.6 38.0C47.8 38.2 47.5 39.5 47.5 39.9C47.5 40.3 47.7 40.1 47.8 40.4C48.0 40.7 48.3 41.2 48.2 41.6C48.2 42.1 47.7 42.9 47.3 43.1C46.9 43.2 46.1 42.6 45.7 42.5C45.2 42.5 45.0 43.0 44.7 42.9C44.5 42.8 44.7 42.1 44.4 41.9C44.1 41.6 43.4 41.6 43.1 41.3Z', rimO: 0.43, bowlO: 0.31, coreO: 0.34 },
  { rim: 'M103.6 81.5C103.1 81.9 101.6 81.5 101.1 81.9C100.6 82.4 100.9 83.9 100.6 84.4C100.3 85.0 100.0 85.2 99.4 85.2C98.8 85.3 97.6 85.1 97.0 84.7C96.3 84.3 95.9 83.5 95.6 82.9C95.3 82.3 95.3 81.7 95.2 81.0C95.2 80.3 94.9 79.3 95.2 78.7C95.5 78.1 96.4 77.8 97.0 77.6C97.7 77.4 98.4 77.5 99.0 77.4C99.6 77.3 99.8 76.9 100.5 76.9C101.3 76.9 102.7 77.0 103.4 77.4C104.0 77.8 104.1 78.9 104.2 79.6C104.2 80.2 104.2 81.1 103.6 81.5Z', bowl: 'M102.7 81.0C102.3 81.3 101.0 80.9 100.5 81.4C100.1 81.8 100.3 83.0 100.1 83.5C99.8 84.0 99.6 84.2 99.1 84.2C98.6 84.2 97.5 84.0 97.0 83.7C96.4 83.4 96.1 82.7 95.8 82.2C95.6 81.6 95.5 81.1 95.5 80.5C95.4 79.9 95.2 79.0 95.4 78.6C95.7 78.1 96.5 77.8 97.0 77.6C97.6 77.5 98.2 77.5 98.7 77.4C99.2 77.3 99.4 77.0 100.0 77.0C100.7 77.0 101.9 77.1 102.5 77.5C103.0 77.8 103.1 78.7 103.2 79.3C103.2 79.9 103.2 80.6 102.7 81.0Z', core: 'M100.5 80.1C100.3 80.3 99.7 80.1 99.5 80.3C99.2 80.5 99.4 81.1 99.2 81.3C99.1 81.5 99.0 81.6 98.7 81.7C98.5 81.7 98.0 81.6 97.7 81.4C97.4 81.3 97.3 80.9 97.1 80.7C97.0 80.4 97.0 80.2 97.0 79.9C96.9 79.6 96.8 79.1 96.9 78.9C97.1 78.7 97.5 78.5 97.7 78.4C98.0 78.3 98.3 78.4 98.6 78.3C98.8 78.3 98.9 78.1 99.2 78.1C99.5 78.1 100.1 78.2 100.4 78.3C100.7 78.5 100.7 79.0 100.8 79.3C100.8 79.5 100.7 79.9 100.5 80.1Z', rimO: 0.44, bowlO: 0.37, coreO: 0.40 },
  { rim: 'M36.6 24.8C36.5 25.2 36.0 25.3 35.6 25.3C35.2 25.2 34.7 24.8 34.2 24.5C33.6 24.3 32.7 23.9 32.2 23.8C31.7 23.6 31.5 24.0 31.3 23.6C31.0 23.3 30.6 22.1 30.5 21.6C30.3 21.2 30.5 21.1 30.5 20.7C30.4 20.4 30.3 19.9 30.3 19.5C30.4 19.0 30.5 18.5 30.7 18.2C31.0 17.9 31.4 17.7 31.8 17.6C32.2 17.5 32.8 17.4 33.3 17.7C33.7 18.0 34.1 19.0 34.5 19.5C35.0 20.0 35.8 20.3 36.0 20.6C36.1 21.0 35.7 21.0 35.7 21.3C35.7 21.6 35.8 21.8 36.0 22.4C36.1 23.0 36.7 24.3 36.6 24.8Z', bowl: 'M35.5 23.6C35.5 24.0 35.1 24.0 34.8 24.0C34.5 23.9 34.1 23.6 33.7 23.4C33.3 23.2 32.6 23.0 32.2 22.9C31.9 22.7 31.8 23.0 31.6 22.7C31.3 22.5 31.1 21.6 31.0 21.3C30.9 20.9 31.0 20.9 31.0 20.6C30.9 20.4 30.8 20.0 30.9 19.7C30.9 19.4 31.0 19.0 31.2 18.7C31.3 18.5 31.7 18.3 32.0 18.3C32.3 18.2 32.7 18.1 33.1 18.3C33.4 18.6 33.6 19.3 34.0 19.7C34.3 20.0 34.9 20.3 35.0 20.5C35.2 20.8 34.8 20.8 34.8 21.1C34.8 21.3 34.9 21.4 35.0 21.8C35.2 22.3 35.6 23.3 35.5 23.6Z', core: 'M34.5 22.8C34.4 23.1 34.1 23.1 33.9 23.1C33.7 23.0 33.4 22.8 33.1 22.6C32.8 22.5 32.2 22.3 32.0 22.2C31.7 22.1 31.6 22.3 31.4 22.1C31.3 21.9 31.1 21.3 31.0 21.0C30.9 20.7 31.0 20.7 31.0 20.5C31.0 20.3 30.9 20.0 30.9 19.8C30.9 19.5 31.0 19.2 31.1 19.1C31.3 18.9 31.5 18.8 31.8 18.7C32.0 18.7 32.3 18.6 32.6 18.8C32.9 18.9 33.0 19.5 33.3 19.8C33.5 20.1 34.0 20.3 34.1 20.4C34.2 20.6 33.9 20.7 33.9 20.8C33.9 21.0 34.0 21.1 34.1 21.4C34.2 21.8 34.5 22.5 34.5 22.8Z', rimO: 0.50, bowlO: 0.48, coreO: 0.36 },
  { rim: 'M29.5 71.1C28.9 71.1 29.3 71.7 29.0 71.8C28.7 71.9 28.3 71.6 27.9 71.5C27.6 71.4 27.4 71.3 27.1 71.1C26.8 70.9 26.6 70.7 26.3 70.4C26.0 70.1 25.3 69.6 25.2 69.2C25.2 68.8 25.8 68.5 26.0 68.1C26.1 67.6 25.9 66.8 26.1 66.5C26.4 66.2 27.2 66.3 27.7 66.2C28.1 66.2 28.4 66.0 28.7 66.2C29.0 66.3 29.3 66.8 29.5 67.1C29.7 67.3 29.7 67.3 30.0 67.6C30.2 67.9 30.7 68.4 31.0 68.8C31.3 69.2 31.6 69.4 32.0 70.0C32.3 70.5 33.3 71.8 32.9 72.0C32.5 72.2 30.2 71.2 29.5 71.1Z', bowl: 'M29.2 70.4C28.7 70.4 29.0 70.9 28.7 71.0C28.5 71.0 28.2 70.8 27.9 70.7C27.7 70.7 27.5 70.6 27.3 70.4C27.0 70.3 26.9 70.1 26.6 69.9C26.4 69.6 25.8 69.2 25.8 68.9C25.7 68.6 26.3 68.4 26.4 68.0C26.5 67.7 26.3 67.0 26.5 66.8C26.7 66.6 27.4 66.6 27.7 66.6C28.0 66.5 28.3 66.4 28.5 66.5C28.8 66.6 29.0 67.0 29.2 67.2C29.3 67.4 29.3 67.4 29.5 67.6C29.7 67.9 30.1 68.3 30.3 68.6C30.6 68.9 30.8 69.1 31.1 69.5C31.4 69.9 32.2 71.0 31.9 71.1C31.5 71.3 29.7 70.5 29.2 70.4Z', core: 'M28.5 69.4C28.2 69.4 28.3 69.7 28.2 69.7C28.1 69.7 27.8 69.6 27.7 69.6C27.5 69.5 27.4 69.5 27.3 69.4C27.1 69.3 27.0 69.2 26.8 69.0C26.7 68.8 26.3 68.6 26.3 68.4C26.3 68.2 26.6 68.1 26.7 67.8C26.8 67.6 26.6 67.2 26.8 67.0C26.9 66.9 27.3 66.9 27.5 66.9C27.8 66.9 27.9 66.8 28.1 66.9C28.2 66.9 28.4 67.2 28.5 67.3C28.6 67.4 28.6 67.4 28.7 67.6C28.8 67.7 29.1 68.0 29.2 68.2C29.4 68.4 29.5 68.5 29.7 68.8C29.9 69.1 30.4 69.7 30.2 69.8C30.0 69.9 28.8 69.4 28.5 69.4Z', rimO: 0.57, bowlO: 0.34, coreO: 0.30 },
  { rim: 'M66.3 23.9C65.9 23.7 65.7 22.9 65.8 22.4C65.8 21.9 66.0 21.4 66.3 21.0C66.6 20.6 67.1 20.5 67.6 20.1C68.0 19.8 68.5 19.0 69.0 18.9C69.5 18.7 70.2 18.8 70.4 19.2C70.6 19.6 70.4 20.6 70.0 21.2C69.7 21.8 68.9 22.4 68.6 22.8C68.2 23.2 68.1 23.2 67.7 23.4C67.3 23.6 66.6 24.0 66.3 23.9Z', bowl: 'M66.5 23.1C66.3 23.0 66.1 22.4 66.1 22.0C66.1 21.7 66.3 21.3 66.6 21.0C66.8 20.7 67.2 20.6 67.5 20.3C67.8 20.0 68.2 19.5 68.6 19.4C68.9 19.2 69.5 19.3 69.6 19.6C69.8 19.9 69.6 20.7 69.4 21.1C69.1 21.6 68.5 22.1 68.2 22.3C68.0 22.6 67.9 22.6 67.6 22.8C67.3 22.9 66.7 23.3 66.5 23.1Z', core: 'M66.8 22.1C66.6 22.0 66.5 21.7 66.6 21.5C66.6 21.3 66.7 21.0 66.8 20.9C66.9 20.7 67.2 20.6 67.4 20.5C67.6 20.3 67.8 20.0 68.0 19.9C68.2 19.8 68.5 19.9 68.6 20.0C68.7 20.2 68.6 20.7 68.5 20.9C68.3 21.2 68.0 21.5 67.8 21.6C67.6 21.8 67.6 21.8 67.4 21.9C67.3 22.0 66.9 22.2 66.8 22.1Z', rimO: 0.44, bowlO: 0.38, coreO: 0.24 },
  { rim: 'M45.8 65.2C45.8 64.9 46.3 64.2 46.4 63.8C46.5 63.5 46.4 63.2 46.6 62.9C46.8 62.6 47.4 62.2 47.7 62.0C48.0 61.8 48.2 61.8 48.6 61.8C48.9 61.7 49.4 61.6 49.7 61.6C50.0 61.6 50.5 61.6 50.6 61.8C50.8 62.0 50.9 62.5 50.8 62.8C50.7 63.1 50.3 63.3 50.0 63.6C49.7 63.9 49.6 64.1 49.3 64.4C48.9 64.8 48.4 65.5 48.0 65.6C47.6 65.8 47.1 65.4 46.8 65.4C46.4 65.3 45.9 65.4 45.8 65.2Z', bowl: 'M46.4 64.5C46.4 64.3 46.7 63.8 46.8 63.5C46.9 63.3 46.8 63.1 47.0 62.9C47.1 62.6 47.5 62.3 47.8 62.2C48.0 62.0 48.2 62.1 48.4 62.0C48.7 62.0 49.0 61.9 49.2 61.9C49.5 61.9 49.8 61.9 49.9 62.0C50.1 62.2 50.1 62.6 50.0 62.8C50.0 63.0 49.7 63.2 49.5 63.4C49.3 63.6 49.2 63.7 48.9 64.0C48.7 64.2 48.3 64.7 48.0 64.9C47.7 65.0 47.4 64.7 47.1 64.7C46.8 64.6 46.4 64.7 46.4 64.5Z', core: 'M46.8 63.8C46.8 63.6 47.0 63.3 47.1 63.1C47.2 62.9 47.1 62.8 47.2 62.6C47.3 62.5 47.6 62.3 47.7 62.2C47.9 62.1 48.0 62.1 48.2 62.0C48.4 62.0 48.6 61.9 48.8 61.9C48.9 61.9 49.1 61.9 49.2 62.0C49.3 62.1 49.4 62.4 49.3 62.6C49.3 62.7 49.0 62.8 48.9 63.0C48.8 63.1 48.7 63.2 48.5 63.4C48.4 63.6 48.1 63.9 47.9 64.0C47.7 64.1 47.5 63.9 47.3 63.9C47.1 63.8 46.8 63.9 46.8 63.8Z', rimO: 0.59, bowlO: 0.29, coreO: 0.32 },
  { rim: 'M80.3 41.7C79.8 41.6 79.4 41.7 79.1 41.4C78.8 41.1 78.8 40.3 78.8 39.8C78.8 39.3 79.0 39.0 79.2 38.6C79.4 38.1 79.7 37.4 80.0 37.4C80.4 37.3 80.7 37.8 81.1 38.0C81.4 38.3 82.0 38.4 82.2 38.7C82.5 39.1 82.6 39.5 82.6 40.0C82.5 40.4 82.3 41.3 81.9 41.6C81.5 41.9 80.7 41.7 80.3 41.7Z', bowl: 'M80.2 41.0C79.9 41.0 79.5 41.1 79.3 40.8C79.2 40.6 79.1 40.0 79.1 39.7C79.1 39.3 79.2 39.1 79.4 38.8C79.5 38.5 79.8 38.0 80.0 37.9C80.3 37.8 80.5 38.2 80.8 38.4C81.0 38.5 81.4 38.7 81.6 38.9C81.8 39.1 81.9 39.4 81.9 39.8C81.8 40.1 81.7 40.7 81.4 40.9C81.1 41.1 80.5 41.0 80.2 41.0Z', core: 'M80.2 40.4C79.9 40.4 79.6 40.5 79.5 40.3C79.3 40.1 79.3 39.6 79.3 39.4C79.3 39.1 79.4 38.9 79.5 38.6C79.6 38.4 79.8 38.0 80.0 38.0C80.2 37.9 80.4 38.2 80.6 38.3C80.8 38.5 81.1 38.6 81.3 38.7C81.4 38.9 81.5 39.2 81.5 39.4C81.5 39.7 81.3 40.2 81.1 40.4C80.9 40.5 80.4 40.4 80.2 40.4Z', rimO: 0.60, bowlO: 0.38, coreO: 0.33 },
  { rim: 'M59.8 28.0C59.7 27.7 60.1 27.1 60.2 26.8C60.3 26.5 60.1 26.3 60.3 26.1C60.4 25.9 60.8 25.7 61.1 25.5C61.3 25.3 61.6 24.9 62.0 24.9C62.3 24.8 62.7 24.9 63.0 25.1C63.3 25.2 63.7 25.3 63.8 25.6C63.8 25.9 63.6 26.6 63.3 26.9C63.1 27.2 62.5 27.1 62.3 27.3C62.0 27.5 62.1 27.7 61.8 27.9C61.6 28.1 61.0 28.4 60.7 28.5C60.4 28.5 59.9 28.2 59.8 28.0Z', bowl: 'M59.9 27.6C59.9 27.3 60.2 26.8 60.3 26.6C60.4 26.3 60.2 26.2 60.3 26.0C60.5 25.8 60.8 25.7 61.0 25.5C61.3 25.3 61.5 25.0 61.8 25.0C62.0 24.9 62.4 25.0 62.7 25.1C62.9 25.2 63.2 25.3 63.3 25.6C63.3 25.8 63.1 26.4 62.9 26.7C62.7 26.9 62.3 26.9 62.1 27.0C61.8 27.2 61.9 27.4 61.7 27.6C61.4 27.7 61.0 28.0 60.7 28.0C60.4 28.0 60.0 27.8 59.9 27.6Z', core: 'M60.3 27.0C60.3 26.8 60.5 26.5 60.5 26.3C60.6 26.1 60.5 26.0 60.6 25.9C60.7 25.8 60.9 25.7 61.0 25.6C61.2 25.4 61.3 25.3 61.5 25.2C61.7 25.2 61.9 25.3 62.1 25.3C62.3 25.4 62.5 25.5 62.5 25.6C62.6 25.8 62.4 26.2 62.3 26.4C62.1 26.5 61.8 26.5 61.7 26.6C61.6 26.7 61.6 26.8 61.4 26.9C61.3 27.0 61.0 27.2 60.8 27.2C60.6 27.2 60.4 27.1 60.3 27.0Z', rimO: 0.65, bowlO: 0.36, coreO: 0.35 },
  { rim: 'M70.0 84.8C69.9 84.5 69.9 84.4 70.1 84.1C70.3 83.9 70.8 83.4 71.1 83.3C71.4 83.2 71.6 83.5 71.8 83.5C72.0 83.5 72.2 83.5 72.5 83.5C72.8 83.5 73.3 83.3 73.6 83.5C73.9 83.7 74.0 84.1 74.0 84.4C74.0 84.7 73.8 85.1 73.7 85.3C73.5 85.6 73.2 85.7 73.0 85.9C72.7 86.1 72.4 86.4 72.2 86.4C71.9 86.5 71.6 86.3 71.4 86.1C71.1 86.0 71.0 85.8 70.7 85.6C70.5 85.4 70.1 85.0 70.0 84.8Z', bowl: 'M70.2 84.6C70.1 84.4 70.2 84.3 70.3 84.1C70.5 83.9 70.9 83.5 71.1 83.4C71.3 83.3 71.5 83.6 71.7 83.6C71.9 83.6 72.0 83.6 72.3 83.6C72.5 83.6 73.0 83.4 73.2 83.6C73.4 83.7 73.5 84.1 73.5 84.3C73.6 84.6 73.4 84.9 73.2 85.1C73.1 85.3 72.9 85.4 72.7 85.6C72.5 85.7 72.2 86.0 72.0 86.0C71.8 86.0 71.5 85.9 71.3 85.8C71.1 85.7 71.0 85.5 70.8 85.3C70.6 85.1 70.3 84.8 70.2 84.6Z', core: 'M70.6 84.5C70.6 84.3 70.6 84.3 70.7 84.1C70.8 84.0 71.1 83.7 71.3 83.6C71.4 83.6 71.6 83.7 71.7 83.8C71.8 83.8 71.9 83.7 72.1 83.7C72.3 83.7 72.6 83.7 72.7 83.8C72.9 83.8 72.9 84.1 73.0 84.3C73.0 84.5 72.8 84.7 72.7 84.8C72.6 85.0 72.5 85.0 72.4 85.1C72.2 85.2 72.1 85.4 71.9 85.4C71.7 85.5 71.6 85.3 71.4 85.3C71.3 85.2 71.2 85.1 71.1 85.0C70.9 84.8 70.7 84.6 70.6 84.5Z', rimO: 0.40, bowlO: 0.41, coreO: 0.34 },
  { rim: 'M82.1 92.8C82.0 92.8 81.9 92.8 81.7 92.7C81.6 92.6 81.4 92.2 81.3 92.1C81.1 91.9 81.1 91.8 81.0 91.6C80.9 91.4 80.7 91.0 80.7 90.7C80.7 90.4 80.8 90.1 81.0 89.9C81.1 89.8 81.5 89.9 81.7 90.0C81.9 90.0 81.9 90.3 82.0 90.4C82.1 90.5 82.2 90.6 82.4 90.7C82.6 90.8 83.0 91.0 83.1 91.2C83.1 91.4 82.9 91.8 82.9 92.0C82.8 92.2 82.8 92.4 82.7 92.5C82.6 92.6 82.3 92.7 82.1 92.8Z', bowl: 'M82.0 92.3C81.9 92.3 81.8 92.3 81.7 92.3C81.6 92.2 81.4 91.9 81.3 91.8C81.3 91.6 81.2 91.6 81.2 91.4C81.1 91.3 80.9 91.0 80.9 90.8C80.9 90.6 81.0 90.3 81.1 90.2C81.3 90.1 81.5 90.2 81.7 90.2C81.8 90.3 81.8 90.5 81.9 90.6C82.0 90.6 82.1 90.7 82.2 90.8C82.3 90.9 82.6 91.0 82.7 91.1C82.7 91.3 82.6 91.6 82.5 91.7C82.5 91.9 82.5 92.0 82.4 92.1C82.3 92.2 82.1 92.2 82.0 92.3Z', core: 'M81.8 91.8C81.7 91.8 81.7 91.9 81.6 91.8C81.5 91.8 81.4 91.6 81.3 91.5C81.3 91.4 81.3 91.3 81.2 91.2C81.2 91.1 81.0 90.9 81.0 90.8C81.0 90.6 81.1 90.4 81.2 90.3C81.3 90.3 81.5 90.3 81.6 90.3C81.7 90.4 81.7 90.5 81.7 90.6C81.8 90.7 81.8 90.7 81.9 90.7C82.0 90.8 82.3 90.9 82.3 91.0C82.3 91.1 82.2 91.3 82.2 91.4C82.2 91.5 82.2 91.6 82.1 91.7C82.0 91.8 81.9 91.8 81.8 91.8Z', rimO: 0.50, bowlO: 0.46, coreO: 0.29 },
  { rim: 'M68.2 91.4C68.2 91.2 68.4 91.0 68.6 90.8C68.9 90.7 69.3 90.5 69.7 90.5C70.0 90.5 70.5 90.8 70.6 90.9C70.6 91.1 70.2 91.3 70.1 91.5C70.0 91.7 69.9 92.2 69.7 92.2C69.4 92.3 68.9 92.1 68.6 91.9C68.4 91.8 68.2 91.6 68.2 91.4Z', bowl: 'M68.3 91.3C68.3 91.2 68.5 91.0 68.7 90.8C68.9 90.7 69.3 90.5 69.5 90.6C69.8 90.6 70.2 90.8 70.3 90.9C70.3 91.0 70.0 91.2 69.9 91.4C69.8 91.6 69.8 91.9 69.6 92.0C69.3 92.0 68.9 91.8 68.7 91.7C68.5 91.6 68.3 91.5 68.3 91.3Z', core: 'M68.7 91.1C68.7 91.1 68.7 91.0 68.8 90.9C68.9 90.8 69.1 90.8 69.3 90.8C69.4 90.8 69.6 90.9 69.6 90.9C69.7 91.0 69.5 91.1 69.4 91.2C69.4 91.3 69.4 91.5 69.3 91.5C69.2 91.5 68.9 91.4 68.8 91.4C68.7 91.3 68.7 91.2 68.7 91.1Z', rimO: 0.34, bowlO: 0.32, coreO: 0.29 },
  { rim: 'M68.2 35.8C68.0 35.8 67.7 35.6 67.5 35.4C67.4 35.3 67.4 35.1 67.3 34.9C67.3 34.7 67.1 34.2 67.1 34.0C67.1 33.7 67.3 33.3 67.4 33.2C67.6 33.1 67.8 33.2 68.0 33.3C68.2 33.5 68.3 33.8 68.4 34.0C68.5 34.2 68.6 34.3 68.7 34.5C68.7 34.8 68.8 35.4 68.7 35.6C68.6 35.8 68.4 35.8 68.2 35.8Z', bowl: 'M68.1 35.4C67.9 35.4 67.7 35.2 67.6 35.1C67.5 35.0 67.5 34.9 67.4 34.8C67.4 34.6 67.3 34.3 67.3 34.0C67.3 33.8 67.4 33.6 67.5 33.5C67.6 33.4 67.8 33.5 67.9 33.6C68.0 33.7 68.2 33.9 68.2 34.1C68.3 34.2 68.4 34.3 68.4 34.5C68.5 34.7 68.5 35.1 68.4 35.3C68.4 35.4 68.2 35.4 68.1 35.4Z', core: 'M67.9 34.9C67.8 34.9 67.7 34.8 67.6 34.7C67.5 34.7 67.6 34.6 67.5 34.5C67.5 34.4 67.4 34.2 67.4 34.1C67.4 34.0 67.5 33.9 67.6 33.8C67.6 33.8 67.8 33.8 67.8 33.9C67.9 33.9 68.0 34.0 68.0 34.1C68.1 34.2 68.1 34.3 68.1 34.4C68.1 34.5 68.2 34.7 68.1 34.8C68.1 34.9 68.0 34.9 67.9 34.9Z', rimO: 0.52, bowlO: 0.31, coreO: 0.20 },
  { rim: 'M68.3 84.1C68.2 84.2 67.7 84.2 67.5 84.2C67.3 84.1 67.3 83.9 67.1 83.7C67.0 83.5 66.7 83.4 66.7 83.1C66.7 82.9 66.8 82.5 66.9 82.4C67.1 82.2 67.5 82.1 67.7 82.2C67.9 82.3 68.1 82.7 68.2 82.9C68.3 83.1 68.3 83.2 68.3 83.4C68.4 83.6 68.5 84.0 68.3 84.1Z', bowl: 'M68.2 83.9C68.1 84.0 67.7 84.0 67.5 84.0C67.3 83.9 67.3 83.7 67.2 83.6C67.0 83.4 66.8 83.3 66.8 83.1C66.8 82.9 66.9 82.6 67.0 82.5C67.1 82.3 67.4 82.2 67.6 82.3C67.8 82.4 68.0 82.7 68.1 82.9C68.2 83.0 68.2 83.2 68.2 83.3C68.2 83.5 68.3 83.8 68.2 83.9Z', core: 'M67.8 83.5C67.7 83.6 67.5 83.6 67.4 83.5C67.4 83.5 67.3 83.4 67.3 83.3C67.2 83.2 67.1 83.2 67.1 83.1C67.1 83.0 67.1 82.8 67.2 82.7C67.2 82.7 67.4 82.6 67.5 82.7C67.6 82.7 67.7 82.8 67.7 82.9C67.8 83.0 67.8 83.1 67.8 83.2C67.8 83.3 67.9 83.4 67.8 83.5Z', rimO: 0.56, bowlO: 0.31, coreO: 0.32 },
  { rim: 'M52.1 56.7C52.0 56.6 51.9 56.4 51.9 56.2C51.9 56.0 51.8 55.6 52.0 55.4C52.1 55.3 52.5 55.3 52.7 55.3C52.8 55.3 53.0 55.4 53.0 55.5C53.1 55.6 53.1 55.8 53.0 56.0C52.9 56.3 52.7 56.6 52.5 56.7C52.3 56.8 52.2 56.8 52.1 56.7Z', bowl: 'M52.1 56.4C52.1 56.4 52.0 56.3 52.0 56.1C52.0 56.0 52.0 55.6 52.1 55.5C52.2 55.4 52.4 55.4 52.6 55.4C52.7 55.4 52.8 55.5 52.8 55.6C52.9 55.7 52.9 55.8 52.8 56.0C52.8 56.1 52.6 56.4 52.5 56.5C52.3 56.6 52.2 56.5 52.1 56.4Z', core: 'M52.1 56.2C52.1 56.1 52.1 56.1 52.0 55.9C52.0 55.8 52.0 55.6 52.1 55.5C52.1 55.4 52.3 55.4 52.4 55.4C52.5 55.4 52.6 55.5 52.6 55.5C52.7 55.6 52.7 55.7 52.6 55.8C52.6 56.0 52.4 56.2 52.4 56.2C52.3 56.3 52.2 56.2 52.1 56.2Z', rimO: 0.59, bowlO: 0.41, coreO: 0.22 },
  { rim: 'M55.3 95.5C55.2 95.6 55.1 95.7 55.0 95.6C54.9 95.5 54.8 95.2 54.7 95.1C54.6 94.9 54.4 94.7 54.4 94.5C54.4 94.4 54.8 94.3 54.9 94.2C55.0 94.2 55.0 94.2 55.1 94.3C55.3 94.3 55.4 94.2 55.5 94.3C55.6 94.4 55.7 94.7 55.7 94.9C55.7 95.0 55.7 95.2 55.6 95.3C55.5 95.4 55.4 95.5 55.3 95.5Z', bowl: 'M55.2 95.3C55.1 95.4 55.1 95.4 55.0 95.3C54.9 95.3 54.8 95.1 54.8 94.9C54.7 94.8 54.5 94.7 54.5 94.6C54.6 94.4 54.8 94.3 54.9 94.3C55.0 94.3 55.0 94.3 55.1 94.3C55.2 94.3 55.3 94.3 55.4 94.4C55.5 94.4 55.5 94.7 55.5 94.8C55.5 94.9 55.5 95.0 55.5 95.1C55.4 95.2 55.3 95.3 55.2 95.3Z', core: 'M55.1 95.0C55.1 95.0 55.0 95.0 55.0 95.0C55.0 95.0 54.9 94.9 54.9 94.8C54.8 94.7 54.7 94.6 54.8 94.6C54.8 94.5 54.9 94.5 55.0 94.4C55.0 94.4 55.0 94.5 55.1 94.5C55.1 94.5 55.2 94.4 55.2 94.5C55.3 94.5 55.3 94.6 55.3 94.7C55.3 94.8 55.3 94.8 55.3 94.9C55.2 94.9 55.2 95.0 55.1 95.0Z', rimO: 0.57, bowlO: 0.35, coreO: 0.31 },
  { rim: 'M79.2 101.8C79.1 101.7 79.0 101.5 79.0 101.3C79.1 101.2 79.3 101.0 79.4 100.9C79.6 100.8 80.0 100.7 80.1 100.7C80.3 100.8 80.3 101.1 80.3 101.3C80.3 101.5 80.2 101.6 80.1 101.8C80.0 102.0 79.8 102.3 79.6 102.3C79.5 102.3 79.3 102.0 79.2 101.8Z', bowl: 'M79.3 101.7C79.2 101.5 79.1 101.4 79.2 101.3C79.2 101.2 79.3 101.0 79.5 101.0C79.6 100.9 79.9 100.8 80.0 100.9C80.1 100.9 80.1 101.2 80.1 101.3C80.1 101.4 80.0 101.5 79.9 101.6C79.9 101.8 79.7 102.0 79.6 102.0C79.5 102.0 79.3 101.8 79.3 101.7Z', core: 'M79.3 101.5C79.3 101.4 79.3 101.3 79.3 101.2C79.3 101.1 79.4 101.1 79.5 101.0C79.6 101.0 79.7 100.9 79.8 100.9C79.9 101.0 79.9 101.1 79.9 101.2C79.9 101.3 79.8 101.4 79.8 101.4C79.7 101.5 79.6 101.7 79.6 101.7C79.5 101.7 79.4 101.5 79.3 101.5Z', rimO: 0.57, bowlO: 0.44, coreO: 0.23 },
  { rim: 'M39.6 62.2C39.6 62.2 39.5 62.2 39.5 62.1C39.4 62.0 39.5 61.7 39.6 61.6C39.7 61.5 39.8 61.4 40.0 61.4C40.1 61.4 40.3 61.4 40.3 61.5C40.4 61.6 40.4 61.7 40.4 61.8C40.4 61.9 40.3 62.1 40.3 62.2C40.2 62.3 40.0 62.3 39.9 62.3C39.8 62.4 39.7 62.3 39.6 62.2Z', bowl: 'M39.7 62.1C39.6 62.1 39.6 62.1 39.6 62.0C39.5 61.9 39.6 61.7 39.6 61.6C39.7 61.5 39.8 61.5 39.9 61.5C40.0 61.5 40.1 61.5 40.2 61.6C40.2 61.6 40.2 61.7 40.2 61.8C40.2 61.9 40.2 62.0 40.1 62.1C40.1 62.1 39.9 62.2 39.9 62.2C39.8 62.2 39.7 62.1 39.7 62.1Z', core: 'M39.7 62.0C39.6 62.0 39.6 62.0 39.6 61.9C39.6 61.8 39.6 61.7 39.6 61.6C39.7 61.6 39.8 61.5 39.9 61.5C39.9 61.5 40.0 61.5 40.1 61.6C40.1 61.6 40.1 61.7 40.1 61.8C40.1 61.8 40.1 61.9 40.0 62.0C40.0 62.0 39.9 62.1 39.8 62.1C39.8 62.1 39.7 62.0 39.7 62.0Z', rimO: 0.38, bowlO: 0.31, coreO: 0.26 },
  { rim: 'M50.5 5.1C50.4 5.1 50.4 4.8 50.4 4.6C50.3 4.5 50.3 4.5 50.4 4.4C50.4 4.3 50.6 4.2 50.6 4.2C50.7 4.2 50.8 4.2 50.9 4.2C51.0 4.3 51.0 4.5 51.0 4.6C51.0 4.7 50.9 4.7 50.8 4.8C50.7 4.9 50.5 5.1 50.5 5.1Z', bowl: 'M50.5 4.9C50.4 4.9 50.4 4.7 50.4 4.6C50.4 4.5 50.4 4.5 50.4 4.4C50.5 4.3 50.6 4.3 50.6 4.3C50.7 4.2 50.8 4.2 50.8 4.3C50.9 4.3 50.9 4.5 50.9 4.5C50.9 4.6 50.8 4.7 50.7 4.7C50.7 4.8 50.5 5.0 50.5 4.9Z', core: 'M50.5 4.7C50.5 4.7 50.5 4.6 50.5 4.5C50.5 4.5 50.5 4.5 50.5 4.4C50.5 4.4 50.5 4.4 50.6 4.3C50.6 4.3 50.6 4.3 50.7 4.4C50.7 4.4 50.7 4.5 50.7 4.5C50.7 4.5 50.7 4.6 50.6 4.6C50.6 4.6 50.5 4.7 50.5 4.7Z', rimO: 0.45, bowlO: 0.47, coreO: 0.32 },
  { rim: 'M40.2 97.8C40.1 97.9 40.0 97.9 39.9 97.9C39.9 97.9 39.8 97.8 39.7 97.8C39.6 97.8 39.4 97.7 39.4 97.6C39.4 97.6 39.4 97.4 39.5 97.3C39.5 97.3 39.7 97.3 39.8 97.3C39.9 97.3 39.9 97.3 39.9 97.3C40.0 97.3 40.2 97.3 40.3 97.3C40.3 97.4 40.3 97.5 40.2 97.6C40.2 97.7 40.2 97.8 40.2 97.8Z', bowl: 'M40.1 97.7C40.0 97.8 40.0 97.8 39.9 97.8C39.8 97.8 39.8 97.8 39.7 97.7C39.6 97.7 39.5 97.7 39.5 97.6C39.5 97.5 39.5 97.4 39.5 97.3C39.6 97.3 39.7 97.3 39.8 97.3C39.8 97.3 39.8 97.3 39.9 97.3C40.0 97.3 40.1 97.3 40.2 97.4C40.2 97.4 40.2 97.5 40.1 97.6C40.1 97.6 40.1 97.7 40.1 97.7Z', core: 'M40.0 97.7C40.0 97.7 39.9 97.7 39.9 97.7C39.8 97.7 39.8 97.7 39.7 97.6C39.7 97.6 39.6 97.6 39.6 97.5C39.5 97.5 39.6 97.4 39.6 97.4C39.6 97.3 39.7 97.4 39.8 97.4C39.8 97.4 39.8 97.4 39.9 97.4C39.9 97.4 40.0 97.3 40.0 97.4C40.1 97.4 40.0 97.5 40.0 97.5C40.0 97.6 40.0 97.6 40.0 97.7Z', rimO: 0.53, bowlO: 0.42, coreO: 0.30 },
  { rim: 'M41.8 16.2C41.7 16.1 41.7 16.0 41.7 15.9C41.7 15.8 41.8 15.7 41.9 15.6C42.0 15.6 42.2 15.6 42.3 15.6C42.4 15.7 42.4 15.7 42.5 15.8C42.5 15.9 42.6 16.1 42.6 16.2C42.6 16.3 42.5 16.4 42.4 16.5C42.3 16.5 42.1 16.4 42.0 16.3C41.9 16.3 41.8 16.2 41.8 16.2Z', bowl: 'M41.8 16.1C41.8 16.0 41.7 16.0 41.7 15.9C41.7 15.8 41.8 15.7 41.9 15.7C42.0 15.6 42.1 15.6 42.2 15.6C42.3 15.7 42.4 15.7 42.4 15.8C42.4 15.9 42.5 16.0 42.5 16.1C42.5 16.2 42.4 16.3 42.3 16.3C42.2 16.4 42.1 16.3 42.0 16.2C41.9 16.2 41.9 16.2 41.8 16.1Z', core: 'M41.9 16.0C41.9 16.0 41.9 15.9 41.9 15.9C41.9 15.9 41.9 15.8 42.0 15.8C42.0 15.8 42.1 15.8 42.1 15.8C42.2 15.8 42.2 15.8 42.2 15.9C42.3 15.9 42.3 16.0 42.3 16.0C42.3 16.1 42.2 16.1 42.2 16.1C42.1 16.2 42.1 16.1 42.0 16.1C42.0 16.1 41.9 16.0 41.9 16.0Z', rimO: 0.48, bowlO: 0.38, coreO: 0.44 },
  { rim: 'M31.5 95.3C31.4 95.3 31.7 95.1 31.8 95.0C31.9 95.0 32.0 94.9 32.1 94.8C32.2 94.8 32.3 94.7 32.4 94.7C32.5 94.7 32.6 94.9 32.7 94.9C32.7 95.0 32.8 95.0 32.8 95.1C32.8 95.1 32.7 95.3 32.6 95.4C32.6 95.4 32.4 95.4 32.2 95.4C32.1 95.4 32.0 95.5 31.9 95.5C31.8 95.4 31.5 95.4 31.5 95.3Z', bowl: 'M31.6 95.3C31.6 95.2 31.7 95.1 31.8 95.0C31.9 95.0 32.0 94.9 32.1 94.9C32.2 94.8 32.3 94.8 32.4 94.8C32.4 94.8 32.5 94.9 32.6 94.9C32.6 95.0 32.6 95.0 32.6 95.0C32.6 95.1 32.6 95.2 32.5 95.3C32.5 95.3 32.3 95.3 32.2 95.3C32.1 95.3 32.0 95.4 31.9 95.4C31.8 95.3 31.6 95.3 31.6 95.3Z', core: 'M31.7 95.2C31.7 95.1 31.8 95.0 31.9 95.0C32.0 94.9 32.0 94.9 32.1 94.8C32.2 94.8 32.2 94.8 32.3 94.8C32.3 94.8 32.4 94.9 32.4 94.9C32.5 94.9 32.5 94.9 32.5 95.0C32.5 95.0 32.5 95.1 32.4 95.2C32.4 95.2 32.3 95.2 32.2 95.2C32.1 95.2 32.1 95.2 32.0 95.2C31.9 95.2 31.7 95.2 31.7 95.2Z', rimO: 0.60, bowlO: 0.44, coreO: 0.39 },
  { rim: 'M40.9 19.0C40.8 18.9 40.7 18.8 40.7 18.7C40.7 18.6 41.0 18.5 41.1 18.5C41.2 18.5 41.4 18.6 41.5 18.6C41.6 18.6 41.6 18.6 41.7 18.7C41.8 18.8 42.0 18.9 42.0 19.0C42.0 19.1 41.8 19.3 41.7 19.3C41.6 19.4 41.5 19.4 41.3 19.4C41.2 19.4 41.1 19.4 41.0 19.3C40.9 19.2 40.9 19.1 40.9 19.0Z', bowl: 'M41.0 19.0C40.9 18.9 40.8 18.8 40.8 18.7C40.9 18.6 41.0 18.6 41.1 18.6C41.2 18.6 41.3 18.6 41.4 18.7C41.5 18.7 41.5 18.7 41.6 18.7C41.7 18.8 41.8 18.9 41.8 19.0C41.8 19.0 41.6 19.2 41.6 19.2C41.5 19.2 41.4 19.2 41.3 19.2C41.2 19.2 41.1 19.2 41.0 19.2C41.0 19.1 41.0 19.1 41.0 19.0Z', core: 'M41.0 18.9C41.0 18.9 41.0 18.8 41.0 18.7C41.0 18.7 41.1 18.7 41.1 18.7C41.2 18.7 41.2 18.7 41.3 18.7C41.3 18.7 41.3 18.7 41.4 18.8C41.4 18.8 41.5 18.8 41.5 18.9C41.5 18.9 41.4 19.0 41.4 19.0C41.3 19.0 41.3 19.0 41.2 19.0C41.2 19.0 41.1 19.0 41.1 19.0C41.1 19.0 41.1 18.9 41.0 18.9Z', rimO: 0.38, bowlO: 0.43, coreO: 0.41 },
  { rim: 'M37.4 79.1C37.2 79.1 37.0 79.0 36.9 78.8C36.9 78.7 37.1 78.5 37.2 78.3C37.4 78.2 37.5 78.0 37.6 78.0C37.7 77.9 38.0 78.0 38.1 78.1C38.1 78.2 38.1 78.6 38.1 78.7C38.0 78.9 37.9 79.0 37.8 79.1C37.7 79.1 37.5 79.2 37.4 79.1Z', bowl: 'M37.4 79.0C37.3 78.9 37.1 78.8 37.1 78.7C37.0 78.6 37.2 78.4 37.3 78.3C37.4 78.2 37.5 78.1 37.6 78.1C37.7 78.0 37.9 78.1 37.9 78.2C38.0 78.3 38.0 78.5 37.9 78.6C37.9 78.8 37.8 78.8 37.7 78.9C37.7 79.0 37.5 79.0 37.4 79.0Z', core: 'M37.4 78.8C37.4 78.7 37.2 78.7 37.2 78.6C37.2 78.5 37.3 78.4 37.4 78.4C37.4 78.3 37.5 78.2 37.5 78.2C37.6 78.2 37.7 78.2 37.7 78.3C37.8 78.3 37.8 78.5 37.7 78.6C37.7 78.6 37.7 78.7 37.6 78.7C37.6 78.8 37.5 78.8 37.4 78.8Z', rimO: 0.55, bowlO: 0.43, coreO: 0.20 },
];
export type CloudPuff = { cx: number; cy: number; rx: number; ry: number; rot: number; o: number };
export const CLOUD_PUFFS: CloudPuff[] = [
  { cx: 6.2, cy: 87, rx: 3.2, ry: 1.6, rot: -20, o: 0.07 },
  { cx: 40.1, cy: 19, rx: 6.7, ry: 4, rot: -19, o: 0.08 },
  { cx: 52.5, cy: 86.5, rx: 5.6, ry: 3.3, rot: 20, o: 0.08 },
  { cx: 83.3, cy: 86.8, rx: 7.5, ry: 3.9, rot: 2, o: 0.08 },
  { cx: 79.9, cy: 21.6, rx: 5, ry: 2.7, rot: 92, o: 0.08 },
  { cx: 77.7, cy: 25.4, rx: 5.4, ry: 2.9, rot: 208, o: 0.08 },
  { cx: 8.8, cy: 87.7, rx: 3.7, ry: 2.6, rot: -7, o: 0.08 },
  { cx: 22.4, cy: 29.5, rx: 4, ry: 3, rot: 0, o: 0.09 },
  { cx: 17.8, cy: 32.4, rx: 6.9, ry: 3.6, rot: 3, o: 0.09 },
  { cx: 31.8, cy: 24, rx: 7.9, ry: 4.5, rot: -48, o: 0.09 },
  { cx: 89.2, cy: 82.6, rx: 4.8, ry: 3.3, rot: 8, o: 0.09 },
  { cx: 88.6, cy: 83.6, rx: 3.7, ry: 2.6, rot: -54, o: 0.09 },
  { cx: 68.1, cy: 21.9, rx: 6.2, ry: 2.8, rot: 269, o: 0.09 },
  { cx: 20.8, cy: 60.5, rx: 4.8, ry: 2.9, rot: 88, o: 0.09 },
  { cx: 18.4, cy: 63.7, rx: 3.2, ry: 1.9, rot: 90, o: 0.09 },
  { cx: 62.9, cy: 98.9, rx: 4.6, ry: 2.6, rot: 10, o: 0.09 },
  { cx: 66.5, cy: 101.3, rx: 3.5, ry: 2.6, rot: -26, o: 0.09 },
  { cx: 52.8, cy: 48.2, rx: 4.1, ry: 2.4, rot: -39, o: 0.09 },
  { cx: 22.1, cy: 89.7, rx: 3.9, ry: 2.4, rot: -13, o: 0.09 },
  { cx: 22.1, cy: 25.8, rx: 4.4, ry: 3, rot: 0, o: 0.1 },
  { cx: 92.8, cy: 62.2, rx: 6.2, ry: 3.1, rot: 51, o: 0.1 },
  { cx: 29.3, cy: 76.2, rx: 4.5, ry: 2.6, rot: 45, o: 0.1 },
  { cx: 31.3, cy: 78.5, rx: 6.1, ry: 4.3, rot: 37, o: 0.1 },
  { cx: 48.2, cy: 85.2, rx: 7.2, ry: 4.1, rot: 43, o: 0.1 },
  { cx: 86.5, cy: 86.6, rx: 4.9, ry: 3.4, rot: -36, o: 0.1 },
  { cx: 80.7, cy: 22.7, rx: 4.9, ry: 2.9, rot: 147, o: 0.1 },
  { cx: 74.9, cy: 26.1, rx: 5.2, ry: 2.9, rot: 221, o: 0.1 },
  { cx: 55.2, cy: 49.1, rx: 4.7, ry: 2.3, rot: -22, o: 0.1 },
  { cx: 53.7, cy: 43.4, rx: 3.2, ry: 2, rot: -13, o: 0.1 },
  { cx: 16.9, cy: 89.4, rx: 4.7, ry: 2.6, rot: 25, o: 0.1 },
  { cx: 63.3, cy: 72.3, rx: 1, ry: 0.5, rot: 15, o: 0.1 },
  { cx: 21.5, cy: 32.3, rx: 7.5, ry: 4.6, rot: -45, o: 0.11 },
  { cx: 27, cy: 26, rx: 5.7, ry: 3.7, rot: -18, o: 0.11 },
  { cx: 96.6, cy: 57.7, rx: 5, ry: 2.6, rot: 66, o: 0.11 },
  { cx: 41, cy: 76.4, rx: 6.6, ry: 4.4, rot: -1, o: 0.11 },
  { cx: 49.3, cy: 82.5, rx: 7.7, ry: 4, rot: 19, o: 0.11 },
  { cx: 80.6, cy: 88.7, rx: 6.8, ry: 3.9, rot: -41, o: 0.11 },
  { cx: 15.2, cy: 59, rx: 5.3, ry: 3.1, rot: 76, o: 0.11 },
  { cx: 59.9, cy: 101.6, rx: 4.9, ry: 3.5, rot: -8, o: 0.11 },
  { cx: 59.6, cy: 102, rx: 6.1, ry: 3.9, rot: -14, o: 0.11 },
  { cx: 48.2, cy: 49.8, rx: 3, ry: 1.9, rot: -15, o: 0.11 },
  { cx: 13, cy: 87.7, rx: 5.6, ry: 3.2, rot: 20, o: 0.11 },
  { cx: 12, cy: 86.6, rx: 6.3, ry: 3.2, rot: 0, o: 0.11 },
  { cx: 67, cy: 74.5, rx: 1.2, ry: 0.7, rot: 20, o: 0.11 },
  { cx: 64.3, cy: 63.1, rx: 1.3, ry: 0.7, rot: 148, o: 0.11 },
  { cx: 38.6, cy: 22.1, rx: 5.5, ry: 3.5, rot: -17, o: 0.12 },
  { cx: 85.2, cy: 53.5, rx: 6.1, ry: 3.5, rot: 28, o: 0.12 },
  { cx: 90.7, cy: 55, rx: 9.1, ry: 4.3, rot: 67, o: 0.12 },
  { cx: 71.6, cy: 25.7, rx: 5.7, ry: 2.8, rot: 216, o: 0.12 },
  { cx: 71, cy: 14.3, rx: 5.3, ry: 2.5, rot: 308, o: 0.12 },
  { cx: 12.4, cy: 48.2, rx: 3.6, ry: 2.4, rot: 84, o: 0.12 },
  { cx: 15, cy: 55.4, rx: 8.5, ry: 4, rot: 42, o: 0.12 },
  { cx: 9.4, cy: 87.5, rx: 1.1, ry: 0.7, rot: 45, o: 0.12 },
  { cx: 16.3, cy: 89.8, rx: 1.2, ry: 0.7, rot: -20, o: 0.12 },
  { cx: 28.1, cy: 28.6, rx: 7, ry: 3.8, rot: -7, o: 0.13 },
  { cx: 35.4, cy: 25.7, rx: 7.9, ry: 5.2, rot: -45, o: 0.13 },
  { cx: 44.3, cy: 22.5, rx: 5.5, ry: 2.9, rot: -42, o: 0.13 },
  { cx: 90.5, cy: 58.9, rx: 6.6, ry: 4.7, rot: 43, o: 0.13 },
  { cx: 48.2, cy: 78.9, rx: 7.2, ry: 4.6, rot: -2, o: 0.13 },
  { cx: 77.1, cy: 87.2, rx: 4.8, ry: 3.2, rot: 1, o: 0.13 },
  { cx: 94.2, cy: 82.8, rx: 5, ry: 3.5, rot: -15, o: 0.13 },
  { cx: 79.6, cy: 10, rx: 4.4, ry: 2.4, rot: 384, o: 0.13 },
  { cx: 14.5, cy: 50.1, rx: 4.5, ry: 2.8, rot: 65, o: 0.13 },
  { cx: 53.8, cy: 103.3, rx: 1, ry: 0.6, rot: -13, o: 0.13 },
  { cx: 60.3, cy: 101.9, rx: 5.6, ry: 3, rot: 3, o: 0.13 },
  { cx: 18.4, cy: 88.9, rx: 1, ry: 0.6, rot: 3, o: 0.13 },
  { cx: 71.3, cy: 48.8, rx: 1.1, ry: 0.6, rot: 102, o: 0.13 },
  { cx: 66.5, cy: 90.6, rx: 1.2, ry: 0.6, rot: 6, o: 0.13 },
  { cx: 62.3, cy: 64.4, rx: 1, ry: 0.7, rot: 145, o: 0.13 },
  { cx: 80.6, cy: 47.8, rx: 5, ry: 2.7, rot: 74, o: 0.14 },
  { cx: 89.3, cy: 58.9, rx: 7.4, ry: 4.1, rot: 45, o: 0.14 },
  { cx: 30.8, cy: 81.2, rx: 4.9, ry: 2.7, rot: 25, o: 0.14 },
  { cx: 34.7, cy: 74, rx: 6.9, ry: 4.7, rot: -12, o: 0.14 },
  { cx: 39.5, cy: 73.4, rx: 5.5, ry: 3.2, rot: 0, o: 0.14 },
  { cx: 85.9, cy: 84.2, rx: 5.9, ry: 2.9, rot: -12, o: 0.14 },
  { cx: 79.2, cy: 25, rx: 5.6, ry: 2.7, rot: 167, o: 0.14 },
  { cx: 16.2, cy: 51.2, rx: 7, ry: 4.3, rot: 94, o: 0.14 },
  { cx: 18.5, cy: 59, rx: 6.5, ry: 3.6, rot: 69, o: 0.14 },
  { cx: 54.4, cy: 102.1, rx: 4.6, ry: 2.6, rot: -4, o: 0.14 },
  { cx: 57.4, cy: 100.1, rx: 5.6, ry: 3.8, rot: 25, o: 0.14 },
  { cx: 57.4, cy: 103.5, rx: 1.6, ry: 1, rot: -16, o: 0.14 },
  { cx: 49, cy: 50.9, rx: 4, ry: 2.1, rot: -55, o: 0.14 },
  { cx: 52.9, cy: 47.7, rx: 0.9, ry: 0.5, rot: -63, o: 0.14 },
  { cx: 8.2, cy: 86.3, rx: 3.7, ry: 1.9, rot: 7, o: 0.14 },
  { cx: 16.8, cy: 88, rx: 5.9, ry: 3.1, rot: -1, o: 0.14 },
  { cx: 48.3, cy: 97.2, rx: 1, ry: 0.6, rot: 137, o: 0.14 },
  { cx: 23.4, cy: 34.7, rx: 1.9, ry: 1, rot: -7, o: 0.15 },
  { cx: 27.6, cy: 19.4, rx: 1.7, ry: 0.9, rot: -35, o: 0.15 },
  { cx: 32, cy: 25.5, rx: 8.3, ry: 5.2, rot: -18, o: 0.15 },
  { cx: 48.2, cy: 24, rx: 0.9, ry: 0.4, rot: -32, o: 0.15 },
  { cx: 85, cy: 54.4, rx: 8.1, ry: 5, rot: 59, o: 0.15 },
  { cx: 89.3, cy: 60.7, rx: 4.7, ry: 2.6, rot: 58, o: 0.15 },
  { cx: 93.3, cy: 60.4, rx: 0.9, ry: 0.5, rot: 60, o: 0.15 },
  { cx: 30.6, cy: 75, rx: 1.2, ry: 0.7, rot: -8, o: 0.15 },
  { cx: 45.2, cy: 82.4, rx: 1, ry: 0.6, rot: 45, o: 0.15 },
  { cx: 93.8, cy: 79.5, rx: 0.9, ry: 0.6, rot: -40, o: 0.15 },
  { cx: 68.7, cy: 15.9, rx: 5.4, ry: 3.7, rot: 279, o: 0.15 },
  { cx: 17.8, cy: 54.4, rx: 6, ry: 4, rot: 89, o: 0.15 },
  { cx: 20.2, cy: 61.4, rx: 1.9, ry: 1, rot: 63, o: 0.15 },
  { cx: 55.1, cy: 100.4, rx: 3.9, ry: 2.7, rot: -38, o: 0.15 },
  { cx: 54.1, cy: 47.9, rx: 3.7, ry: 2.3, rot: -39, o: 0.15 },
  { cx: 54.7, cy: 46.8, rx: 2.1, ry: 1.2, rot: -36, o: 0.15 },
  { cx: 5.6, cy: 86.6, rx: 0.5, ry: 0.3, rot: 3, o: 0.15 },
  { cx: 8.1, cy: 87.1, rx: 0.8, ry: 0.5, rot: 20, o: 0.15 },
  { cx: 18.4, cy: 90, rx: 4, ry: 2.4, rot: 5, o: 0.15 },
  { cx: 62.7, cy: 32.9, rx: 1, ry: 0.5, rot: 26, o: 0.15 },
  { cx: 19.4, cy: 26.7, rx: 7.4, ry: 4.5, rot: -17, o: 0.16 },
  { cx: 23.8, cy: 28, rx: 1.7, ry: 0.9, rot: -45, o: 0.16 },
  { cx: 37.2, cy: 21.3, rx: 1.5, ry: 1, rot: -21, o: 0.16 },
  { cx: 42.3, cy: 26.3, rx: 2, ry: 1.3, rot: 0, o: 0.16 },
  { cx: 82, cy: 48.6, rx: 4.6, ry: 2.8, rot: 14, o: 0.16 },
  { cx: 81.8, cy: 55.5, rx: 6.9, ry: 3, rot: 17, o: 0.16 },
  { cx: 40, cy: 81.2, rx: 9.1, ry: 4.5, rot: 6, o: 0.16 },
  { cx: 41, cy: 78.8, rx: 8.1, ry: 4.8, rot: -9, o: 0.16 },
  { cx: 52.6, cy: 79.6, rx: 5.4, ry: 3, rot: -7, o: 0.16 },
  { cx: 77, cy: 22.7, rx: 1.3, ry: 0.7, rot: 129, o: 0.16 },
  { cx: 69.9, cy: 22.4, rx: 5.5, ry: 3.2, rot: 255, o: 0.16 },
  { cx: 72.4, cy: 11.8, rx: 5.8, ry: 3.2, rot: 358, o: 0.16 },
  { cx: 16.9, cy: 87.3, rx: 3.2, ry: 2, rot: 18, o: 0.16 },
  { cx: 21.6, cy: 24.8, rx: 6.6, ry: 3.4, rot: -50, o: 0.17 },
  { cx: 38.4, cy: 28.2, rx: 7.1, ry: 4.5, rot: -30, o: 0.17 },
  { cx: 86.7, cy: 56.6, rx: 7.8, ry: 4.8, rot: 68, o: 0.17 },
  { cx: 45.3, cy: 80.1, rx: 6.4, ry: 3.4, rot: 5, o: 0.17 },
  { cx: 45.8, cy: 81.8, rx: 1.8, ry: 1.1, rot: 22, o: 0.17 },
  { cx: 76, cy: 89.3, rx: 4.1, ry: 2.4, rot: -50, o: 0.17 },
  { cx: 79.4, cy: 21.9, rx: 3.2, ry: 1.6, rot: 91, o: 0.17 },
  { cx: 14.4, cy: 48.4, rx: 1.2, ry: 0.7, rot: 99, o: 0.17 },
  { cx: 53.1, cy: 100.9, rx: 2.3, ry: 1.4, rot: -3, o: 0.17 },
  { cx: 21.7, cy: 40.9, rx: 2.1, ry: 1, rot: 43, o: 0.17 },
  { cx: 71.8, cy: 48.3, rx: 1.1, ry: 0.5, rot: 101, o: 0.17 },
  { cx: 19.4, cy: 27.5, rx: 1.2, ry: 0.7, rot: 8, o: 0.18 },
  { cx: 24.7, cy: 32, rx: 4.4, ry: 2.4, rot: -55, o: 0.18 },
  { cx: 25.9, cy: 23, rx: 6.9, ry: 4.2, rot: -1, o: 0.18 },
  { cx: 36.8, cy: 23.2, rx: 7.7, ry: 4, rot: 2, o: 0.18 },
  { cx: 78.8, cy: 49.4, rx: 4.9, ry: 3.3, rot: 57, o: 0.18 },
  { cx: 88.8, cy: 56.5, rx: 2.3, ry: 1.4, rot: 56, o: 0.18 },
  { cx: 91.5, cy: 60.7, rx: 2.9, ry: 1.9, rot: 62, o: 0.18 },
  { cx: 35.8, cy: 76.8, rx: 7.6, ry: 4.8, rot: 11, o: 0.18 },
  { cx: 82.2, cy: 85.8, rx: 7.9, ry: 4.4, rot: -46, o: 0.18 },
  { cx: 88.9, cy: 83.1, rx: 5.7, ry: 2.9, rot: -53, o: 0.18 },
  { cx: 12.9, cy: 88.1, rx: 2.8, ry: 1.9, rot: 18, o: 0.18 },
  { cx: 20.3, cy: 90.7, rx: 2.6, ry: 1.4, rot: 1, o: 0.18 },
  { cx: 21.8, cy: 41.5, rx: 1.8, ry: 1.1, rot: 53, o: 0.18 },
  { cx: 33.1, cy: 23.3, rx: 1.5, ry: 1, rot: -54, o: 0.19 },
  { cx: 31.2, cy: 79.8, rx: 3.5, ry: 1.8, rot: 25, o: 0.19 },
  { cx: 75.8, cy: 91.3, rx: 1.1, ry: 0.8, rot: -30, o: 0.19 },
  { cx: 89.6, cy: 83.1, rx: 3.4, ry: 2, rot: 6, o: 0.19 },
  { cx: 13.9, cy: 46.7, rx: 1.1, ry: 0.8, rot: 41, o: 0.19 },
  { cx: 14.2, cy: 58.7, rx: 1.1, ry: 0.7, rot: 65, o: 0.19 },
  { cx: 55.1, cy: 100.4, rx: 0.8, ry: 0.4, rot: 10, o: 0.19 },
  { cx: 61.1, cy: 103, rx: 1.4, ry: 0.7, rot: -29, o: 0.19 },
  { cx: 53.8, cy: 45.4, rx: 1, ry: 0.6, rot: -73, o: 0.19 },
  { cx: 9.5, cy: 87.4, rx: 2.1, ry: 1.4, rot: 24, o: 0.19 },
  { cx: 13.5, cy: 87.3, rx: 1.2, ry: 0.9, rot: 5, o: 0.19 },
  { cx: 19.6, cy: 79.3, rx: 1.6, ry: 1.2, rot: 116, o: 0.19 },
  { cx: 70, cy: 89.9, rx: 1.3, ry: 0.7, rot: -11, o: 0.19 },
  { cx: 19.9, cy: 30.2, rx: 1, ry: 0.6, rot: -45, o: 0.2 },
  { cx: 22.4, cy: 30.8, rx: 4.2, ry: 2.6, rot: -51, o: 0.2 },
  { cx: 36.6, cy: 25.2, rx: 4.1, ry: 2.4, rot: -43, o: 0.2 },
  { cx: 81.5, cy: 48.9, rx: 2.7, ry: 1.8, rot: 72, o: 0.2 },
  { cx: 86.5, cy: 57.5, rx: 2, ry: 1.1, rot: 24, o: 0.2 },
  { cx: 87.7, cy: 58.5, rx: 3.9, ry: 2.5, rot: 48, o: 0.2 },
  { cx: 38.5, cy: 76.9, rx: 1.6, ry: 1, rot: 3, o: 0.2 },
  { cx: 73.3, cy: 24.9, rx: 0.9, ry: 0.5, rot: 238, o: 0.2 },
  { cx: 54.1, cy: 44.1, rx: 1.8, ry: 1.1, rot: -33, o: 0.2 },
  { cx: 98.7, cy: 86.1, rx: 1.5, ry: 0.7, rot: 39, o: 0.2 },
  { cx: 31.9, cy: 77.4, rx: 1.2, ry: 0.7, rot: 33, o: 0.21 },
  { cx: 81, cy: 87.1, rx: 4.6, ry: 2.1, rot: 13, o: 0.21 },
  { cx: 82, cy: 85.9, rx: 1.8, ry: 1.1, rot: -31, o: 0.21 },
  { cx: 86.7, cy: 87.6, rx: 3.4, ry: 1.9, rot: 7, o: 0.21 },
  { cx: 87.4, cy: 88.6, rx: 1.2, ry: 0.9, rot: -27, o: 0.21 },
  { cx: 89.2, cy: 87.8, rx: 1.1, ry: 0.8, rot: 7, o: 0.21 },
  { cx: 87.6, cy: 81.3, rx: 1.1, ry: 0.7, rot: -29, o: 0.21 },
  { cx: 78.9, cy: 23.9, rx: 3.5, ry: 2.2, rot: 147, o: 0.21 },
  { cx: 17.5, cy: 54.1, rx: 4.3, ry: 2.5, rot: 41, o: 0.21 },
  { cx: 16.2, cy: 59.4, rx: 0.9, ry: 0.6, rot: 84, o: 0.21 },
  { cx: 13.4, cy: 86.6, rx: 3.1, ry: 2, rot: 21, o: 0.21 },
  { cx: 17.8, cy: 90.1, rx: 1.4, ry: 0.8, rot: 26, o: 0.21 },
  { cx: 82.1, cy: 64.9, rx: 1.2, ry: 0.9, rot: 64, o: 0.21 },
  { cx: 48.4, cy: 55.5, rx: 2, ry: 1.2, rot: 97, o: 0.21 },
  { cx: 50.6, cy: 30.5, rx: 1.5, ry: 0.7, rot: 140, o: 0.21 },
  { cx: 17.1, cy: 79.9, rx: 1.7, ry: 0.9, rot: 90, o: 0.21 },
  { cx: 62.7, cy: 55.8, rx: 1, ry: 0.6, rot: 30, o: 0.21 },
  { cx: 83.5, cy: 46.3, rx: 1.3, ry: 0.7, rot: 15, o: 0.22 },
  { cx: 90.9, cy: 52.6, rx: 4.2, ry: 2.3, rot: 62, o: 0.22 },
  { cx: 50.6, cy: 85.9, rx: 2.9, ry: 2.1, rot: 25, o: 0.22 },
  { cx: 77.7, cy: 88.2, rx: 2.9, ry: 1.9, rot: -46, o: 0.22 },
  { cx: 68.8, cy: 20.7, rx: 2.8, ry: 2, rot: 305, o: 0.22 },
  { cx: 71.5, cy: 13.6, rx: 2.6, ry: 1.6, rot: 347, o: 0.22 },
  { cx: 15, cy: 51.9, rx: 3.2, ry: 1.9, rot: 105, o: 0.22 },
  { cx: 60, cy: 102.9, rx: 1.4, ry: 0.7, rot: -9, o: 0.22 },
  { cx: 65.7, cy: 101.6, rx: 0.8, ry: 0.4, rot: 18, o: 0.22 },
  { cx: 49.9, cy: 50.4, rx: 0.8, ry: 0.4, rot: -56, o: 0.22 },
  { cx: 47.4, cy: 52.9, rx: 1.2, ry: 0.7, rot: -43, o: 0.22 },
  { cx: 54.8, cy: 44.5, rx: 0.7, ry: 0.5, rot: -64, o: 0.22 },
  { cx: 96.3, cy: 80.5, rx: 1, ry: 0.4, rot: 16, o: 0.22 },
  { cx: 23.7, cy: 23.9, rx: 4.1, ry: 2.5, rot: -56, o: 0.23 },
  { cx: 30, cy: 25.4, rx: 2.1, ry: 1.4, rot: 0, o: 0.23 },
  { cx: 29.2, cy: 24.6, rx: 4, ry: 2.2, rot: -8, o: 0.23 },
  { cx: 40.3, cy: 20.9, rx: 3.7, ry: 2, rot: 1, o: 0.23 },
  { cx: 75.9, cy: 50.4, rx: 1, ry: 0.6, rot: 17, o: 0.23 },
  { cx: 89.7, cy: 60.3, rx: 2.9, ry: 1.8, rot: 16, o: 0.23 },
  { cx: 44.3, cy: 79, rx: 3.8, ry: 1.9, rot: 15, o: 0.23 },
  { cx: 80.2, cy: 22.1, rx: 2.6, ry: 1.9, rot: 125, o: 0.23 },
  { cx: 76.6, cy: 25.8, rx: 2.6, ry: 2, rot: 179, o: 0.23 },
  { cx: 73.6, cy: 25.1, rx: 2.9, ry: 1.5, rot: 237, o: 0.23 },
  { cx: 71.1, cy: 14.9, rx: 1.2, ry: 0.7, rot: 310, o: 0.23 },
  { cx: 74.2, cy: 12.6, rx: 1, ry: 0.7, rot: 350, o: 0.23 },
  { cx: 20.4, cy: 61.8, rx: 1.2, ry: 0.6, rot: 75, o: 0.23 },
  { cx: 58.1, cy: 101.2, rx: 2.5, ry: 1.4, rot: -1, o: 0.23 },
  { cx: 51.9, cy: 47.9, rx: 2.5, ry: 1.4, rot: -24, o: 0.23 },
  { cx: 96.3, cy: 77, rx: 0.8, ry: 0.6, rot: 7, o: 0.23 },
  { cx: 45.1, cy: 57.5, rx: 2, ry: 1.2, rot: 74, o: 0.23 },
  { cx: 66.3, cy: 34.2, rx: 1, ry: 0.6, rot: 33, o: 0.23 },
  { cx: 19.7, cy: 27.3, rx: 3.3, ry: 1.6, rot: -52, o: 0.24 },
  { cx: 39.1, cy: 28.3, rx: 4.1, ry: 2.7, rot: -29, o: 0.24 },
  { cx: 35.9, cy: 73.9, rx: 1.3, ry: 0.7, rot: 25, o: 0.24 },
  { cx: 78.9, cy: 86.8, rx: 1.7, ry: 0.9, rot: -47, o: 0.24 },
  { cx: 89.3, cy: 84.3, rx: 2.4, ry: 1.2, rot: -45, o: 0.24 },
  { cx: 91.2, cy: 83.5, rx: 2.9, ry: 1.6, rot: -49, o: 0.24 },
  { cx: 15.9, cy: 51.7, rx: 0.9, ry: 0.6, rot: 51, o: 0.24 },
  { cx: 18.6, cy: 60.1, rx: 3.5, ry: 2, rot: 96, o: 0.24 },
  { cx: 6.7, cy: 86.8, rx: 1.6, ry: 0.9, rot: 29, o: 0.24 },
  { cx: 20, cy: 90.8, rx: 0.6, ry: 0.4, rot: 37, o: 0.24 },
  { cx: 45.7, cy: 95.2, rx: 1.1, ry: 0.7, rot: 124, o: 0.24 },
  { cx: 21.9, cy: 36.1, rx: 1.3, ry: 0.7, rot: 133, o: 0.24 },
  { cx: 19.7, cy: 28.1, rx: 1.3, ry: 0.8, rot: 7, o: 0.25 },
  { cx: 39.5, cy: 21.7, rx: 1.5, ry: 0.8, rot: -57, o: 0.25 },
  { cx: 84.5, cy: 53.9, rx: 3.3, ry: 2.1, rot: 10, o: 0.25 },
  { cx: 86.6, cy: 61.2, rx: 1.6, ry: 1.1, rot: 57, o: 0.25 },
  { cx: 92.3, cy: 62.8, rx: 0.9, ry: 0.7, rot: 27, o: 0.25 },
  { cx: 37.8, cy: 74.1, rx: 2, ry: 1.2, rot: 16, o: 0.25 },
  { cx: 38.8, cy: 75.6, rx: 3.3, ry: 2.3, rot: -18, o: 0.25 },
  { cx: 76.8, cy: 90, rx: 2.4, ry: 1.6, rot: -20, o: 0.25 },
  { cx: 79.3, cy: 86.8, rx: 1.1, ry: 0.6, rot: -12, o: 0.25 },
  { cx: 69.4, cy: 22, rx: 1, ry: 0.5, rot: 285, o: 0.25 },
  { cx: 15.6, cy: 50.6, rx: 3.1, ry: 1.5, rot: 99, o: 0.25 },
  { cx: 8.1, cy: 86.8, rx: 1.9, ry: 1, rot: 19, o: 0.25 },
  { cx: 17.2, cy: 88.9, rx: 2.8, ry: 1.6, rot: 3, o: 0.25 },
  { cx: 20.3, cy: 29.3, rx: 2.3, ry: 1.7, rot: -16, o: 0.26 },
  { cx: 32.4, cy: 23.8, rx: 4.5, ry: 2.5, rot: -6, o: 0.26 },
  { cx: 89.8, cy: 61.3, rx: 1.2, ry: 0.7, rot: 53, o: 0.26 },
  { cx: 39.9, cy: 72.5, rx: 1.3, ry: 0.9, rot: 35, o: 0.26 },
  { cx: 53.2, cy: 80.1, rx: 1.3, ry: 0.7, rot: -4, o: 0.26 },
  { cx: 75.2, cy: 11.7, rx: 2.9, ry: 1.3, rot: 345, o: 0.26 },
  { cx: 49.4, cy: 49.6, rx: 2.3, ry: 1.3, rot: -43, o: 0.26 },
  { cx: 53, cy: 29.9, rx: 1.5, ry: 0.7, rot: 103, o: 0.26 },
  { cx: 37, cy: 21.9, rx: 1.9, ry: 0.9, rot: -52, o: 0.27 },
  { cx: 87.1, cy: 55.9, rx: 4.4, ry: 2.8, rot: 51, o: 0.27 },
  { cx: 35.3, cy: 77.6, rx: 1.6, ry: 0.9, rot: 4, o: 0.27 },
  { cx: 76.9, cy: 25.2, rx: 1.1, ry: 0.6, rot: 217, o: 0.27 },
  { cx: 20.2, cy: 61.1, rx: 3.1, ry: 1.4, rot: 69, o: 0.27 },
  { cx: 19.1, cy: 32.3, rx: 3.6, ry: 2, rot: 7, o: 0.28 },
  { cx: 25.2, cy: 23.2, rx: 3.9, ry: 1.8, rot: -51, o: 0.28 },
  { cx: 79.3, cy: 49.7, rx: 3.1, ry: 1.6, rot: 49, o: 0.28 },
  { cx: 39.1, cy: 81.7, rx: 2.1, ry: 1.2, rot: 34, o: 0.28 },
  { cx: 46.7, cy: 77.2, rx: 4.6, ry: 2.6, rot: 3, o: 0.28 },
  { cx: 46.9, cy: 84, rx: 3.6, ry: 1.9, rot: -1, o: 0.28 },
  { cx: 53.2, cy: 101.7, rx: 2.1, ry: 1.3, rot: 1, o: 0.28 },
  { cx: 59.6, cy: 101.6, rx: 3.7, ry: 2.3, rot: 23, o: 0.28 },
  { cx: 67, cy: 101.6, rx: 2.2, ry: 1.3, rot: -27, o: 0.28 },
  { cx: 37.9, cy: 23.3, rx: 3.4, ry: 2.1, rot: -5, o: 0.29 },
  { cx: 85, cy: 56.1, rx: 4.4, ry: 2.5, rot: 24, o: 0.29 },
  { cx: 80.1, cy: 87.3, rx: 3.4, ry: 2.1, rot: -25, o: 0.29 },
  { cx: 78.2, cy: 25, rx: 3.1, ry: 2.1, rot: 179, o: 0.29 },
  { cx: 60.5, cy: 101.1, rx: 2.9, ry: 1.6, rot: -39, o: 0.29 },
  { cx: 88.1, cy: 59, rx: 3.8, ry: 2.2, rot: 10, o: 0.3 },
  { cx: 81.1, cy: 86.8, rx: 4.6, ry: 2.1, rot: -36, o: 0.3 },
  { cx: 85.2, cy: 84.3, rx: 3.3, ry: 2.3, rot: -38, o: 0.3 },
  { cx: 87.7, cy: 86.1, rx: 3.4, ry: 1.7, rot: -9, o: 0.3 },
  { cx: 53.1, cy: 48.2, rx: 2.1, ry: 1.4, rot: -48, o: 0.3 },
  { cx: 16, cy: 89.6, rx: 1.7, ry: 1.3, rot: 17, o: 0.3 },
  { cx: 29.9, cy: 25, rx: 4.7, ry: 2.4, rot: -6, o: 0.31 },
  { cx: 93.5, cy: 59.5, rx: 2.8, ry: 1.7, rot: 20, o: 0.31 },
  { cx: 37, cy: 75.4, rx: 4, ry: 2.3, rot: 28, o: 0.31 },
  { cx: 52.3, cy: 80.7, rx: 2.8, ry: 1.6, rot: 38, o: 0.31 },
  { cx: 74.6, cy: 24.8, rx: 2.1, ry: 1.1, rot: 214, o: 0.31 },
  { cx: 70.8, cy: 24.2, rx: 2.9, ry: 2.1, rot: 274, o: 0.31 },
  { cx: 14.6, cy: 49, rx: 2.2, ry: 1.5, rot: 55, o: 0.31 },
  { cx: 58.8, cy: 101.7, rx: 1.9, ry: 1.3, rot: 2, o: 0.31 },
  { cx: 47.5, cy: 50.8, rx: 1.9, ry: 1, rot: -57, o: 0.31 },
  { cx: 83.1, cy: 52.5, rx: 3.4, ry: 2.5, rot: 58, o: 0.32 },
  { cx: 32, cy: 78.5, rx: 2.9, ry: 2.1, rot: 7, o: 0.32 },
  { cx: 41.3, cy: 76.7, rx: 3.4, ry: 2.1, rot: 6, o: 0.32 },
  { cx: 80.1, cy: 21.9, rx: 2.1, ry: 1, rot: 100, o: 0.32 },
  { cx: 53.3, cy: 100.5, rx: 1.5, ry: 0.7, rot: -28, o: 0.32 },
  { cx: 17.2, cy: 87.9, rx: 2.1, ry: 1, rot: 19, o: 0.32 },
  { cx: 83.1, cy: 48.4, rx: 2.5, ry: 1.8, rot: 27, o: 0.33 },
  { cx: 67.8, cy: 18.7, rx: 3.6, ry: 2, rot: 279, o: 0.33 },
  { cx: 68.9, cy: 16.6, rx: 2.9, ry: 1.6, rot: 340, o: 0.33 },
  { cx: 22.5, cy: 89.5, rx: 1.7, ry: 1.3, rot: 13, o: 0.33 },
  { cx: 16, cy: 58.5, rx: 3.2, ry: 1.9, rot: 64, o: 0.34 },
  { cx: 20.5, cy: 62, rx: 2.4, ry: 1.4, rot: 103, o: 0.34 },
  { cx: 56.6, cy: 101, rx: 3.4, ry: 2, rot: -39, o: 0.34 },
  { cx: 63, cy: 100, rx: 2.4, ry: 1.2, rot: 27, o: 0.34 },
  { cx: 36, cy: 21.8, rx: 3.4, ry: 2, rot: -2, o: 0.35 },
  { cx: 29.7, cy: 76.1, rx: 2.6, ry: 1.5, rot: 39, o: 0.35 },
  { cx: 38.1, cy: 83.9, rx: 4.1, ry: 2.4, rot: 13, o: 0.35 },
  { cx: 16.2, cy: 55.2, rx: 3.4, ry: 2, rot: 58, o: 0.35 },
  { cx: 16.6, cy: 59, rx: 2.2, ry: 1.4, rot: 72, o: 0.35 },
  { cx: 54.5, cy: 43.5, rx: 0.4, ry: 0.3, rot: -32, o: 0.35 },
  { cx: 7.7, cy: 85, rx: 1.5, ry: 0.9, rot: -4, o: 0.35 },
  { cx: 29.6, cy: 30.8, rx: 4.1, ry: 2.6, rot: -32, o: 0.36 },
  { cx: 30.3, cy: 25.8, rx: 2.7, ry: 1.9, rot: -53, o: 0.36 },
  { cx: 38.8, cy: 82.8, rx: 5.3, ry: 2.9, rot: 9, o: 0.36 },
  { cx: 47.2, cy: 83.8, rx: 3.2, ry: 2, rot: 7, o: 0.36 },
  { cx: 47.6, cy: 83.4, rx: 2.9, ry: 1.5, rot: 11, o: 0.36 },
  { cx: 5.3, cy: 87.1, rx: 1.1, ry: 0.7, rot: 42, o: 0.36 },
  { cx: 5.7, cy: 87.2, rx: 0.5, ry: 0.3, rot: 9, o: 0.36 },
  { cx: 9.1, cy: 87.5, rx: 1.8, ry: 1, rot: 45, o: 0.36 },
  { cx: 39.4, cy: 21.5, rx: 2.8, ry: 1.4, rot: -41, o: 0.37 },
  { cx: 42.5, cy: 20.9, rx: 3.1, ry: 1.8, rot: -17, o: 0.37 },
  { cx: 81.3, cy: 53.4, rx: 2.6, ry: 1.9, rot: 74, o: 0.37 },
  { cx: 87, cy: 58.2, rx: 2.4, ry: 1.3, rot: 61, o: 0.37 },
  { cx: 40.4, cy: 78.5, rx: 5.1, ry: 2.9, rot: 48, o: 0.37 },
  { cx: 56.2, cy: 100.2, rx: 1.8, ry: 1.1, rot: 25, o: 0.37 },
  { cx: 35.3, cy: 77.8, rx: 3.4, ry: 2.1, rot: 15, o: 0.38 },
  { cx: 48.5, cy: 77.1, rx: 2.8, ry: 2, rot: 21, o: 0.38 },
  { cx: 81.3, cy: 87, rx: 2.8, ry: 1.5, rot: -12, o: 0.38 },
  { cx: 59, cy: 102.7, rx: 2.7, ry: 1.4, rot: -20, o: 0.38 },
  { cx: 54.7, cy: 44.8, rx: 1.1, ry: 0.5, rot: -29, o: 0.38 },
  { cx: 20.1, cy: 33.4, rx: 2, ry: 1.5, rot: -33, o: 0.39 },
  { cx: 77.1, cy: 88.2, rx: 1.7, ry: 1.1, rot: -44, o: 0.39 },
  { cx: 78.2, cy: 9.8, rx: 1.8, ry: 1.1, rot: 374, o: 0.39 },
  { cx: 48.7, cy: 50.1, rx: 1.4, ry: 0.9, rot: -45, o: 0.39 },
  { cx: 83.4, cy: 47.1, rx: 1.8, ry: 1, rot: 48, o: 0.4 },
  { cx: 93.2, cy: 60.3, rx: 2, ry: 1.1, rot: 38, o: 0.4 },
  { cx: 45.2, cy: 77.2, rx: 1, ry: 0.5, rot: 14, o: 0.4 },
  { cx: 80.1, cy: 22.7, rx: 1.3, ry: 0.7, rot: 129, o: 0.4 },
  { cx: 74, cy: 12.1, rx: 1.7, ry: 1.2, rot: 329, o: 0.4 },
  { cx: 21.5, cy: 59, rx: 0.8, ry: 0.5, rot: 51, o: 0.4 },
  { cx: 9.4, cy: 87.8, rx: 0.6, ry: 0.4, rot: 38, o: 0.4 },
  { cx: 21.1, cy: 90.6, rx: 1, ry: 0.6, rot: 9, o: 0.4 },
  { cx: 35.1, cy: 22.4, rx: 0.9, ry: 0.6, rot: 1, o: 0.41 },
  { cx: 81.7, cy: 47.7, rx: 1.7, ry: 1.3, rot: 20, o: 0.41 },
  { cx: 82.2, cy: 88.2, rx: 3.1, ry: 1.5, rot: 10, o: 0.41 },
  { cx: 69.1, cy: 14.9, rx: 1.5, ry: 0.8, rot: 321, o: 0.41 },
  { cx: 12.4, cy: 87.7, rx: 2.3, ry: 1.4, rot: 7, o: 0.41 },
  { cx: 43, cy: 21, rx: 2.1, ry: 1.2, rot: -57, o: 0.42 },
  { cx: 83.4, cy: 53.9, rx: 0.8, ry: 0.6, rot: 44, o: 0.42 },
  { cx: 31.6, cy: 80.4, rx: 2.1, ry: 1.1, rot: 33, o: 0.42 },
  { cx: 88.8, cy: 83.9, rx: 1.9, ry: 1.4, rot: -16, o: 0.42 },
  { cx: 19, cy: 62.2, rx: 1.6, ry: 0.8, rot: 62, o: 0.42 },
  { cx: 53.5, cy: 101.1, rx: 1.1, ry: 0.8, rot: -24, o: 0.42 },
  { cx: 54.9, cy: 47.8, rx: 1.2, ry: 0.8, rot: -12, o: 0.42 },
  { cx: 12.9, cy: 86.8, rx: 0.9, ry: 0.5, rot: -18, o: 0.42 },
  { cx: 19.5, cy: 90.6, rx: 1.9, ry: 1.2, rot: -16, o: 0.42 },
  { cx: 25.7, cy: 23.9, rx: 2.4, ry: 1.6, rot: -31, o: 0.43 },
  { cx: 84.5, cy: 56.1, rx: 2.5, ry: 1.7, rot: 23, o: 0.43 },
  { cx: 41.4, cy: 78.2, rx: 2.5, ry: 1.6, rot: -5, o: 0.43 },
  { cx: 91.7, cy: 82.5, rx: 0.5, ry: 0.3, rot: -40, o: 0.43 },
  { cx: 62.6, cy: 98.4, rx: 1.8, ry: 0.8, rot: -24, o: 0.43 },
  { cx: 84.2, cy: 52.1, rx: 1, ry: 0.6, rot: 72, o: 0.44 },
  { cx: 53.8, cy: 101.6, rx: 0.5, ry: 0.3, rot: 1, o: 0.44 },
  { cx: 12.1, cy: 86.7, rx: 2.2, ry: 1.1, rot: 9, o: 0.44 },
  { cx: 23.9, cy: 32.1, rx: 2.2, ry: 1.5, rot: 1, o: 0.45 },
  { cx: 40.5, cy: 21.5, rx: 0.7, ry: 0.4, rot: -50, o: 0.45 },
  { cx: 76.2, cy: 88.7, rx: 1.6, ry: 1.3, rot: -43, o: 0.45 },
  { cx: 86.3, cy: 85.9, rx: 2.7, ry: 1.5, rot: -17, o: 0.45 },
  { cx: 69, cy: 23, rx: 2, ry: 1.2, rot: 277, o: 0.45 },
  { cx: 66.8, cy: 101.5, rx: 1.5, ry: 0.9, rot: 17, o: 0.45 },
  { cx: 20.3, cy: 28.1, rx: 1.6, ry: 1.1, rot: -53, o: 0.46 },
  { cx: 89.3, cy: 59, rx: 2.2, ry: 1.5, rot: 68, o: 0.46 },
  { cx: 31.6, cy: 78.5, rx: 1.9, ry: 1.1, rot: 42, o: 0.46 },
  { cx: 39, cy: 82.3, rx: 1.2, ry: 0.8, rot: 37, o: 0.46 },
  { cx: 91.9, cy: 84.3, rx: 0.8, ry: 0.4, rot: -37, o: 0.46 },
  { cx: 20.9, cy: 60.7, rx: 1.8, ry: 1.3, rot: 72, o: 0.46 },
  { cx: 55.2, cy: 102.1, rx: 0.9, ry: 0.5, rot: -20, o: 0.46 },
  { cx: 51, cy: 48.3, rx: 1.4, ry: 1, rot: -55, o: 0.46 },
  { cx: 16.3, cy: 90.2, rx: 0.6, ry: 0.3, rot: -10, o: 0.46 },
  { cx: 33, cy: 23.7, rx: 3.1, ry: 1.8, rot: -10, o: 0.47 },
  { cx: 38.3, cy: 27.2, rx: 1.3, ry: 0.7, rot: -31, o: 0.47 },
  { cx: 29.8, cy: 76.6, rx: 2.2, ry: 1.3, rot: -9, o: 0.47 },
  { cx: 68.9, cy: 19.9, rx: 1.6, ry: 1, rot: 254, o: 0.47 },
  { cx: 15.2, cy: 51, rx: 2, ry: 1.3, rot: 101, o: 0.47 },
  { cx: 55.7, cy: 46.2, rx: 0.6, ry: 0.4, rot: -41, o: 0.47 },
  { cx: 21.2, cy: 30.1, rx: 0.9, ry: 0.6, rot: -11, o: 0.48 },
  { cx: 22.1, cy: 31, rx: 3, ry: 1.8, rot: -57, o: 0.48 },
  { cx: 24.3, cy: 24.5, rx: 2.9, ry: 1.6, rot: -32, o: 0.48 },
  { cx: 31.1, cy: 25.5, rx: 1.2, ry: 0.6, rot: -9, o: 0.48 },
  { cx: 79.5, cy: 49.3, rx: 1, ry: 0.5, rot: 22, o: 0.48 },
  { cx: 16, cy: 60.2, rx: 0.7, ry: 0.4, rot: 56, o: 0.48 },
  { cx: 61.6, cy: 102, rx: 1, ry: 0.6, rot: -8, o: 0.48 },
  { cx: 86.2, cy: 55.5, rx: 3.6, ry: 2.3, rot: 68, o: 0.49 },
  { cx: 35.8, cy: 75.3, rx: 2.4, ry: 1.4, rot: -13, o: 0.49 },
  { cx: 86.3, cy: 85.1, rx: 2.5, ry: 1.5, rot: -43, o: 0.49 },
  { cx: 72.2, cy: 23.9, rx: 1.4, ry: 0.8, rot: 209, o: 0.49 },
  { cx: 52.7, cy: 100.6, rx: 0.7, ry: 0.4, rot: 19, o: 0.49 },
  { cx: 21.1, cy: 29.4, rx: 1.3, ry: 0.7, rot: -27, o: 0.5 },
  { cx: 23.3, cy: 23.4, rx: 1.4, ry: 0.7, rot: -20, o: 0.5 },
  { cx: 32.3, cy: 79.9, rx: 1, ry: 0.6, rot: 12, o: 0.5 },
  { cx: 47.5, cy: 82.9, rx: 2, ry: 1.1, rot: 0, o: 0.5 },
  { cx: 78.5, cy: 88.5, rx: 1, ry: 0.8, rot: -18, o: 0.5 },
  { cx: 87.9, cy: 85, rx: 1.2, ry: 0.7, rot: 8, o: 0.5 },
  { cx: 15.9, cy: 54, rx: 2.4, ry: 1.5, rot: 64, o: 0.5 },
  { cx: 13.4, cy: 87.1, rx: 1, ry: 0.5, rot: 1, o: 0.5 },
  { cx: 41.1, cy: 77.3, rx: 3.9, ry: 1.8, rot: -15, o: 0.51 },
  { cx: 48.3, cy: 84.7, rx: 0.9, ry: 0.5, rot: 43, o: 0.51 },
  { cx: 49.5, cy: 49.9, rx: 0.5, ry: 0.3, rot: -27, o: 0.51 },
  { cx: 22.6, cy: 91, rx: 0.5, ry: 0.3, rot: 44, o: 0.51 },
  { cx: 29.5, cy: 26, rx: 1.4, ry: 0.7, rot: 5, o: 0.52 },
  { cx: 90.3, cy: 52.5, rx: 2.4, ry: 1.7, rot: 64, o: 0.53 },
  { cx: 38.5, cy: 75.9, rx: 2.9, ry: 1.7, rot: 13, o: 0.53 },
  { cx: 46.9, cy: 75.8, rx: 1, ry: 0.7, rot: 28, o: 0.53 },
  { cx: 52.1, cy: 80.7, rx: 1.6, ry: 1, rot: 7, o: 0.53 },
  { cx: 51.2, cy: 80, rx: 0.9, ry: 0.6, rot: 39, o: 0.53 },
  { cx: 14, cy: 49.3, rx: 1.9, ry: 1, rot: 62, o: 0.53 },
  { cx: 37.6, cy: 23.5, rx: 2.5, ry: 1.3, rot: -18, o: 0.54 },
  { cx: 91.5, cy: 59.1, rx: 1.7, ry: 1, rot: 9, o: 0.54 },
  { cx: 92.6, cy: 59.9, rx: 0.7, ry: 0.4, rot: 35, o: 0.54 },
  { cx: 34, cy: 78.2, rx: 2.1, ry: 1.4, rot: 44, o: 0.54 },
  { cx: 34.8, cy: 22.5, rx: 2.6, ry: 1.5, rot: -5, o: 0.55 },
  { cx: 89.9, cy: 59.4, rx: 0.9, ry: 0.6, rot: 66, o: 0.55 },
  { cx: 51.8, cy: 85.2, rx: 2.2, ry: 1.1, rot: 9, o: 0.55 },
  { cx: 83.7, cy: 86.8, rx: 0.9, ry: 0.6, rot: -16, o: 0.55 },
  { cx: 90.4, cy: 83.6, rx: 1.2, ry: 0.9, rot: -13, o: 0.55 },
  { cx: 29, cy: 30.8, rx: 3.1, ry: 2.1, rot: -31, o: 0.56 },
  { cx: 81.4, cy: 87.8, rx: 1.9, ry: 1.2, rot: -30, o: 0.56 },
  { cx: 16.9, cy: 57, rx: 2.4, ry: 1.1, rot: 51, o: 0.56 },
  { cx: 24.7, cy: 31.9, rx: 1.5, ry: 0.9, rot: -12, o: 0.57 },
  { cx: 13.6, cy: 47.4, rx: 0.6, ry: 0.4, rot: 92, o: 0.57 },
  { cx: 17.8, cy: 58.8, rx: 1.5, ry: 0.8, rot: 108, o: 0.57 },
  { cx: 28.8, cy: 31.3, rx: 1.1, ry: 0.6, rot: -40, o: 0.58 },
  { cx: 77.7, cy: 91, rx: 0.6, ry: 0.3, rot: -40, o: 0.58 },
  { cx: 36.7, cy: 25.6, rx: 1.2, ry: 0.8, rot: 4, o: 0.59 },
  { cx: 86.4, cy: 57, rx: 1.3, ry: 1, rot: 32, o: 0.59 },
  { cx: 84.8, cy: 86.7, rx: 0.8, ry: 0.5, rot: -30, o: 0.6 },
  { cx: 86.4, cy: 56.7, rx: 0.9, ry: 0.7, rot: 46, o: 0.61 },
  { cx: 28, cy: 73.9, rx: 0.6, ry: 0.4, rot: 44, o: 0.61 },
  { cx: 17, cy: 56, rx: 1.4, ry: 0.8, rot: 74, o: 0.62 },
];
export type CloudWisp = { d: string; w: number; o: number };
export const CLOUD_WISPS: CloudWisp[] = [
  { d: 'M55.6 53.3 C67.1 47.7 76.2 53.7 88.2 49.7', w: 1.5, o: 0.32 },
  { d: 'M55.9 55.4 C65.9 49.4 75.9 55.4 87.9 51.4', w: 0.97, o: 0.24 },
  { d: 'M8.0 68.4 C17.6 63.4 30.6 68.2 40.9 60.3', w: 1.4, o: 0.28 },
  { d: 'M60.9 29.8 C73.1 27.9 85.5 31.7 97.9 25.5', w: 1.3, o: 0.26 },
  { d: 'M23.6 44.0 C34.8 40.4 46.7 45.0 55.2 37.3', w: 1.2, o: 0.24 },
  { d: 'M75.2 102.9 C88.2 104.1 97.2 98.8 108.3 92.8', w: 1.2, o: 0.24 },
  { d: 'M16.8 24.2 C26.8 17.9 40.7 21.2 50.6 15.0', w: 1.15, o: 0.24 },
  { d: 'M92.6 64.6 C100.0 58.9 107.4 63.1 114.9 55.5', w: 1.05, o: 0.22 },
  { d: 'M91.2 62.8 C99.2 56.8 107.2 60.8 113.2 54.8', w: 0.54, o: 0.17 },
];
export const CLOUD_BANDS: CloudWisp[] = [
  { d: 'M10 42 C26 30 52 40 70 58', w: 4, o: 0.15 },
  { d: 'M46 12 C66 16 90 34 112 48', w: 3.4, o: 0.13 },
  { d: 'M28 92 C44 88 64 92 78 70', w: 3.2, o: 0.13 },
  { d: 'M72 62 C86 66 98 76 112 74', w: 2.6, o: 0.12 },
];

export type StormBand = { d: string; w: number; o: number; dark?: boolean };
export type StormSystem = { cx: number; cy: number; rx: number; ry: number; rot: number; er: number; bands: StormBand[] };
/** Swirling storm systems for the 120 x 120 star disc. */
export const STORMS: StormSystem[] = [
  {
    cx: 53, cy: 45, rx: 21, ry: 15.5, rot: -18, er: 2.3,
    bands: [
      { d: 'M4 1.7Q3.4 3 2.7 3.5Q2 4.1 1 4.4Q0 4.8 -1.2 4.8Q-2.4 4.9 -3.6 4.7Q-4.9 4.4 -6 3.8Q-7.1 3.1 -7.9 2.2Q-8.7 1.3 -9.1 0.1Q-9.4 -1.1 -9.2 -2.3Q-8.9 -3.6 -8 -4.8Q-7.1 -5.9 -5.7 -6.9Q-4.2 -7.8 -2.3 -8.3Q-0.4 -8.8 1.7 -8.8Q3.8 -8.8 5.9 -8.3Q8 -7.7 9.8 -6.6Q11.6 -5.5 12.8 -3.9Q14.1 -2.4 14.5 -0.5Q14.9 1.3 14.4 3.3Q14 5.2 12.6 7Q11.2 8.7 9 10.1Q6.8 11.4 4 12.1Q1.2 12.9 -1.9 12.9Q-5 12.8 -8 12Q-10.9 11.2 -13.4 9.6L-15.9 8.1', w: 3.4, o: 0.5 },
      { d: 'M6 1.5Q5.5 3 4.8 3.7Q4.2 4.4 3.3 5Q2.3 5.6 1.1 5.9Q-0.1 6.2 -1.5 6.2Q-2.9 6.2 -4.3 5.9Q-5.7 5.6 -6.9 4.9Q-8.2 4.2 -9.1 3.3Q-10 2.3 -10.5 1.1Q-11 -0.1 -11 -1.4Q-10.9 -2.8 -10.3 -4.1Q-9.7 -5.4 -8.4 -6.5Q-7.2 -7.6 -5.6 -8.4Q-3.9 -9.3 -1.8 -9.7Q0.2 -10.1 2.4 -10Q4.6 -9.9 6.7 -9.3Q8.8 -8.7 10.6 -7.6Q12.5 -6.5 13.8 -4.9Q15.1 -3.4 15.7 -1.6Q16.3 0.2 16.1 2.1Q15.9 4 14.9 5.8Q13.9 7.7 12.1 9.2Q10.3 10.8 7.8 11.9Q5.4 13 2.5 13.5L-0.3 13.9', w: 3, o: 0.28, dark: true },
      { d: 'M6.5 3.9Q4.8 5.4 3.7 6Q2.5 6.5 1.2 6.8Q-0.2 7.1 -1.7 7Q-3.2 7 -4.6 6.6Q-6.1 6.2 -7.4 5.5Q-8.6 4.8 -9.6 3.8Q-10.6 2.8 -11.1 1.6Q-11.6 0.4 -11.6 -0.9Q-11.6 -2.3 -11.1 -3.6Q-10.5 -4.9 -9.4 -6Q-8.4 -7.2 -6.8 -8.1Q-5.3 -9 -3.4 -9.5Q-1.5 -10 0.6 -10.1Q2.7 -10.2 4.8 -9.8Q6.8 -9.4 8.7 -8.5Q10.6 -7.7 12.1 -6.4Q13.6 -5.1 14.5 -3.6Q15.4 -2 15.7 -0.2Q15.9 1.5 15.4 3.3Q15 5 13.8 6.7Q12.6 8.3 10.7 9.6Q8.9 10.9 6.5 11.8Q4.2 12.7 1.5 13L-1.1 13.3', w: 1.25, o: 0.42 },
      { d: 'M12 3.7Q11.2 5.3 10.6 6.1Q10 6.8 9.2 7.5Q8.5 8.2 7.5 8.8Q6.6 9.3 5.5 9.8Q4.4 10.2 3.2 10.6Q2 10.9 0.7 11Q-0.6 11.2 -1.9 11.2Q-3.2 11.2 -4.6 11Q-5.9 10.8 -7.2 10.4Q-8.5 10.1 -9.7 9.5Q-10.9 9 -12 8.3Q-13.1 7.6 -14 6.8Q-15 6 -15.7 5Q-16.4 4 -16.9 3Q-17.4 1.9 -17.7 0.8Q-17.9 -0.3 -17.9 -1.5Q-17.9 -2.6 -17.6 -3.8Q-17.3 -4.9 -16.7 -6Q-16.1 -7.2 -15.3 -8.2Q-14.5 -9.3 -13.4 -10.2Q-12.3 -11.1 -11 -11.9Q-9.7 -12.7 -8.2 -13.3Q-6.7 -14 -5 -14.4L-3.4 -14.8', w: 1.6, o: 0.26 },
      { d: 'M-3.6 -2.1Q-2.7 -3.3 -1.9 -3.8Q-1.2 -4.2 -0.1 -4.5Q0.9 -4.7 2.1 -4.7Q3.3 -4.6 4.5 -4.2Q5.7 -3.8 6.7 -3.1Q7.7 -2.3 8.3 -1.3Q8.9 -0.3 9 0.9Q9.1 2.1 8.6 3.3Q8.1 4.5 7 5.6Q5.9 6.6 4.2 7.4Q2.6 8.2 0.6 8.5Q-1.4 8.8 -3.5 8.5Q-5.6 8.3 -7.5 7.5Q-9.5 6.7 -11.1 5.5Q-12.6 4.2 -13.5 2.5Q-14.4 0.8 -14.4 -1.1Q-14.5 -3 -13.6 -4.8Q-12.8 -6.7 -11 -8.3Q-9.3 -9.8 -6.8 -10.9Q-4.4 -12 -1.5 -12.4Q1.4 -12.9 4.5 -12.5Q7.5 -12.1 10.3 -11Q13.1 -9.9 15.2 -8L17.4 -6.2', w: 3.4, o: 0.5 },
      { d: 'M-5.6 -2.1Q-4.8 -3.6 -4 -4.2Q-3.3 -4.9 -2.2 -5.3Q-1.2 -5.7 0.1 -5.9Q1.4 -6.1 2.8 -6Q4.1 -5.8 5.4 -5.4Q6.7 -4.9 7.8 -4.1Q8.9 -3.3 9.7 -2.2Q10.4 -1.1 10.6 0.1Q10.9 1.3 10.6 2.6Q10.2 3.9 9.4 5.1Q8.5 6.4 7 7.3Q5.6 8.3 3.8 9Q1.9 9.6 -0.2 9.8Q-2.3 9.9 -4.4 9.6Q-6.5 9.3 -8.5 8.4Q-10.5 7.6 -12.1 6.3Q-13.6 5 -14.6 3.4Q-15.6 1.7 -15.8 -0.1Q-16.1 -2 -15.5 -3.9Q-14.9 -5.7 -13.5 -7.4Q-12.1 -9.1 -10.1 -10.5Q-8 -11.8 -5.3 -12.6Q-2.7 -13.4 0.2 -13.6L3.1 -13.8', w: 3, o: 0.28, dark: true },
      { d: 'M-5.6 -4.6Q-3.7 -5.9 -2.4 -6.3Q-1.2 -6.7 0.2 -6.9Q1.6 -7 3.1 -6.8Q4.6 -6.6 5.9 -6Q7.3 -5.5 8.4 -4.6Q9.5 -3.8 10.3 -2.7Q11 -1.6 11.3 -0.3Q11.6 0.9 11.3 2.2Q11 3.5 10.2 4.7Q9.4 6 8.1 7Q6.8 8 5.1 8.7Q3.4 9.4 1.4 9.7Q-0.6 10.1 -2.6 9.9Q-4.7 9.8 -6.7 9.1Q-8.7 8.5 -10.3 7.5Q-12 6.4 -13.2 5Q-14.4 3.6 -15 1.9Q-15.6 0.3 -15.5 -1.5Q-15.4 -3.2 -14.6 -4.9Q-13.8 -6.6 -12.3 -8.1Q-10.8 -9.6 -8.7 -10.7Q-6.6 -11.8 -4.1 -12.4Q-1.6 -13 1.1 -13L3.8 -13', w: 1.25, o: 0.42 },
      { d: 'M-11.1 -5Q-10 -6.5 -9.3 -7.2Q-8.5 -7.9 -7.6 -8.4Q-6.7 -9 -5.7 -9.5Q-4.6 -9.9 -3.4 -10.3Q-2.3 -10.6 -1 -10.8Q0.2 -11 1.5 -11Q2.8 -11 4.2 -10.8Q5.5 -10.7 6.7 -10.4Q8 -10 9.2 -9.5Q10.4 -9 11.5 -8.4Q12.6 -7.7 13.6 -6.9Q14.5 -6.1 15.2 -5.2Q16 -4.3 16.5 -3.2Q17 -2.2 17.3 -1.1Q17.6 0 17.6 1.1Q17.7 2.3 17.4 3.4Q17.1 4.6 16.6 5.7Q16.1 6.8 15.3 7.8Q14.5 8.9 13.5 9.8Q12.4 10.7 11.2 11.6Q9.9 12.4 8.4 13Q7 13.6 5.4 14.1Q3.8 14.5 2 14.8L0.3 15', w: 1.6, o: 0.26 },
      { d: 'M-12.6 6.2Q-13.6 5.2 -14.1 4.6Q-14.5 4.1 -14.9 3.5Q-15.3 2.9 -15.6 2.3Q-15.9 1.7 -16.1 1.1Q-16.2 0.4 -16.3 -0.2Q-16.4 -0.9 -16.4 -1.6Q-16.4 -2.3 -16.3 -2.9Q-16.2 -3.6 -16 -4.3Q-15.8 -5 -15.5 -5.7Q-15.1 -6.3 -14.7 -7Q-14.3 -7.6 -13.8 -8.2Q-13.2 -8.8 -12.6 -9.4Q-12 -10 -11.3 -10.5Q-10.6 -11 -9.8 -11.5Q-9 -12 -8.1 -12.4Q-7.2 -12.8 -6.3 -13.1Q-5.4 -13.4 -4.4 -13.7Q-3.4 -14 -2.3 -14.1Q-1.3 -14.3 -0.2 -14.4Q0.9 -14.5 1.9 -14.5Q3 -14.5 4.1 -14.4Q5.2 -14.3 6.3 -14.2Q7.4 -14 8.5 -13.7L9.6 -13.5', w: 1.1, o: 0.22 },
      { d: 'M0 -1.9Q0.4 -2 0.6 -2.1Q0.8 -2.1 1 -2.2Q1.3 -2.2 1.5 -2.2Q1.8 -2.2 2 -2.2Q2.3 -2.2 2.6 -2.1Q2.8 -2.1 3.1 -2Q3.4 -1.9 3.6 -1.8Q3.9 -1.6 4.1 -1.5Q4.4 -1.3 4.6 -1.1Q4.8 -0.9 5 -0.7Q5.2 -0.5 5.3 -0.2Q5.5 0 5.6 0.3Q5.7 0.6 5.7 0.9Q5.7 1.1 5.7 1.5Q5.7 1.8 5.6 2.1Q5.6 2.4 5.4 2.7Q5.3 3 5.1 3.3Q4.9 3.6 4.6 3.9Q4.4 4.2 4 4.5Q3.7 4.7 3.3 5Q2.9 5.2 2.5 5.4Q2 5.6 1.5 5.8Q1 6 0.5 6.1L0 6.2', w: 1.3, o: 0.28, dark: true },
    ],
  },
  {
    cx: 24, cy: 29, rx: 9.5, ry: 7, rot: 24, er: 1.25,
    bands: [
      { d: 'M1.8 0.8Q1.4 1.4 1.1 1.6Q0.8 1.9 0.4 2Q-0.1 2.2 -0.6 2.2Q-1.2 2.2 -1.7 2.1Q-2.3 1.9 -2.8 1.6Q-3.3 1.3 -3.6 0.9Q-4 0.5 -4.1 -0.1Q-4.2 -0.6 -4.1 -1.2Q-3.9 -1.7 -3.5 -2.2Q-3.1 -2.8 -2.4 -3.2Q-1.7 -3.6 -0.9 -3.8Q0 -4 1 -4Q1.9 -3.9 2.9 -3.7Q3.8 -3.4 4.6 -2.9Q5.4 -2.3 5.9 -1.6Q6.4 -0.9 6.6 -0.1Q6.7 0.8 6.5 1.7Q6.2 2.5 5.5 3.3Q4.9 4.1 3.8 4.7Q2.8 5.2 1.5 5.5Q0.2 5.8 -1.2 5.8Q-2.5 5.7 -3.9 5.3Q-5.2 4.9 -6.3 4.2L-7.4 3.4', w: 1.54, o: 0.5 },
      { d: 'M2.7 0.8Q2.4 1.4 2.1 1.7Q1.8 2.1 1.4 2.3Q0.9 2.5 0.4 2.7Q-0.2 2.8 -0.8 2.8Q-1.4 2.8 -2.1 2.6Q-2.7 2.4 -3.2 2.1Q-3.8 1.8 -4.2 1.4Q-4.6 0.9 -4.8 0.4Q-5 -0.2 -4.9 -0.8Q-4.9 -1.4 -4.6 -2Q-4.2 -2.5 -3.7 -3Q-3.1 -3.5 -2.3 -3.9Q-1.5 -4.2 -0.6 -4.4Q0.3 -4.5 1.3 -4.5Q2.3 -4.4 3.2 -4.1Q4.2 -3.8 5 -3.3Q5.8 -2.8 6.3 -2.1Q6.9 -1.4 7.1 -0.5Q7.4 0.3 7.2 1.1Q7.1 2 6.6 2.8Q6.1 3.6 5.2 4.3Q4.4 5 3.3 5.5Q2.1 5.9 0.8 6.1L-0.4 6.3', w: 1.36, o: 0.28, dark: true },
      { d: 'M2.8 1.9Q2.1 2.5 1.5 2.7Q1 3 0.4 3.1Q-0.3 3.2 -0.9 3.2Q-1.6 3.1 -2.2 2.9Q-2.9 2.7 -3.5 2.4Q-4 2.1 -4.4 1.6Q-4.8 1.1 -5 0.6Q-5.3 0 -5.2 -0.6Q-5.2 -1.2 -4.9 -1.7Q-4.7 -2.3 -4.1 -2.8Q-3.6 -3.3 -2.9 -3.7Q-2.2 -4.1 -1.3 -4.3Q-0.4 -4.5 0.5 -4.5Q1.4 -4.6 2.4 -4.4Q3.3 -4.2 4.1 -3.7Q5 -3.3 5.6 -2.7Q6.2 -2.2 6.6 -1.4Q7 -0.7 7.1 0.1Q7.2 0.9 6.9 1.7Q6.7 2.5 6.1 3.2Q5.5 3.9 4.6 4.5Q3.8 5 2.7 5.4Q1.6 5.8 0.4 5.9L-0.8 6', w: 0.57, o: 0.42 },
      { d: 'M5.3 1.8Q4.9 2.5 4.7 2.9Q4.4 3.2 4 3.5Q3.6 3.8 3.2 4Q2.8 4.3 2.3 4.5Q1.8 4.7 1.2 4.8Q0.7 4.9 0.1 5Q-0.5 5 -1.1 5Q-1.7 5 -2.3 4.9Q-2.9 4.8 -3.5 4.6Q-4.1 4.4 -4.6 4.2Q-5.1 3.9 -5.6 3.6Q-6.1 3.3 -6.5 2.9Q-6.9 2.5 -7.2 2.1Q-7.5 1.6 -7.7 1.1Q-7.9 0.7 -8 0.2Q-8.1 -0.4 -8.1 -0.9Q-8 -1.4 -7.9 -1.9Q-7.7 -2.4 -7.4 -2.9Q-7.1 -3.4 -6.7 -3.9Q-6.3 -4.4 -5.8 -4.8Q-5.3 -5.2 -4.7 -5.5Q-4.1 -5.9 -3.4 -6.1Q-2.7 -6.4 -1.9 -6.6L-1.2 -6.7', w: 0.72, o: 0.26 },
      { d: 'M-1.8 -0.8Q-1.4 -1.4 -1.1 -1.6Q-0.8 -1.9 -0.3 -2Q0.1 -2.2 0.7 -2.2Q1.2 -2.2 1.8 -2Q2.3 -1.9 2.8 -1.6Q3.3 -1.3 3.6 -0.9Q4 -0.4 4.1 0.1Q4.2 0.6 4.1 1.2Q3.9 1.8 3.5 2.3Q3.1 2.8 2.4 3.2Q1.7 3.6 0.8 3.8Q-0.1 4 -1 4Q-2 3.9 -2.9 3.6Q-3.9 3.4 -4.6 2.8Q-5.4 2.3 -5.9 1.6Q-6.4 0.8 -6.6 0Q-6.7 -0.8 -6.4 -1.7Q-6.2 -2.6 -5.5 -3.3Q-4.8 -4.1 -3.8 -4.7Q-2.7 -5.3 -1.4 -5.5Q-0.1 -5.8 1.2 -5.8Q2.6 -5.7 3.9 -5.3Q5.3 -4.9 6.4 -4.1L7.4 -3.4', w: 1.54, o: 0.5 },
      { d: 'M-2.6 -0.8Q-2.4 -1.5 -2.1 -1.8Q-1.8 -2.1 -1.3 -2.3Q-0.9 -2.5 -0.3 -2.7Q0.2 -2.8 0.9 -2.8Q1.5 -2.8 2.1 -2.6Q2.7 -2.4 3.3 -2.1Q3.8 -1.8 4.2 -1.3Q4.6 -0.9 4.8 -0.3Q5 0.2 4.9 0.8Q4.9 1.4 4.5 2Q4.2 2.6 3.6 3.1Q3 3.5 2.3 3.9Q1.5 4.2 0.5 4.4Q-0.4 4.5 -1.4 4.5Q-2.4 4.4 -3.3 4.1Q-4.2 3.8 -5 3.2Q-5.8 2.7 -6.4 2Q-6.9 1.3 -7.1 0.5Q-7.3 -0.3 -7.2 -1.2Q-7.1 -2.1 -6.5 -2.9Q-6 -3.7 -5.2 -4.4Q-4.3 -5 -3.2 -5.5Q-2.1 -5.9 -0.8 -6.1L0.5 -6.3', w: 1.36, o: 0.28, dark: true },
      { d: 'M-2.8 -1.9Q-2 -2.5 -1.5 -2.8Q-1 -3 -0.3 -3.1Q0.3 -3.2 1 -3.2Q1.6 -3.1 2.3 -2.9Q2.9 -2.7 3.5 -2.4Q4 -2 4.4 -1.6Q4.9 -1.1 5.1 -0.5Q5.3 0 5.2 0.6Q5.2 1.2 4.9 1.8Q4.6 2.4 4.1 2.9Q3.6 3.4 2.8 3.7Q2.1 4.1 1.2 4.3Q0.4 4.5 -0.6 4.5Q-1.5 4.5 -2.4 4.3Q-3.4 4.1 -4.2 3.7Q-5 3.3 -5.6 2.7Q-6.3 2.1 -6.6 1.4Q-7 0.7 -7.1 -0.1Q-7.1 -0.9 -6.9 -1.7Q-6.6 -2.5 -6 -3.2Q-5.4 -3.9 -4.6 -4.5Q-3.7 -5.1 -2.6 -5.4Q-1.5 -5.8 -0.3 -5.9L0.9 -6', w: 0.57, o: 0.42 },
      { d: 'M-5.3 -1.9Q-4.9 -2.6 -4.6 -2.9Q-4.3 -3.2 -4 -3.5Q-3.6 -3.8 -3.1 -4.1Q-2.7 -4.3 -2.2 -4.5Q-1.7 -4.7 -1.1 -4.8Q-0.6 -4.9 0 -5Q0.6 -5 1.2 -5Q1.8 -5 2.4 -4.9Q3 -4.8 3.6 -4.6Q4.1 -4.4 4.7 -4.2Q5.2 -3.9 5.7 -3.6Q6.1 -3.2 6.5 -2.8Q6.9 -2.5 7.2 -2Q7.5 -1.6 7.7 -1.1Q7.9 -0.6 8 -0.1Q8.1 0.4 8 0.9Q8 1.5 7.8 2Q7.7 2.5 7.4 3Q7.1 3.5 6.7 3.9Q6.3 4.4 5.7 4.8Q5.2 5.2 4.6 5.6Q4 5.9 3.3 6.2Q2.6 6.4 1.8 6.6L1.1 6.7', w: 0.72, o: 0.26 },
      { d: 'M-6.8 0.2Q-6.9 -0.3 -6.9 -0.6Q-6.9 -0.9 -6.9 -1.2Q-6.9 -1.5 -6.8 -1.8Q-6.7 -2 -6.6 -2.3Q-6.4 -2.6 -6.3 -2.9Q-6.1 -3.2 -5.9 -3.4Q-5.7 -3.7 -5.4 -3.9Q-5.2 -4.2 -4.9 -4.4Q-4.6 -4.6 -4.2 -4.8Q-3.9 -5 -3.5 -5.2Q-3.2 -5.4 -2.8 -5.5Q-2.4 -5.7 -2 -5.8Q-1.5 -5.9 -1.1 -6Q-0.7 -6.1 -0.2 -6.1Q0.3 -6.2 0.7 -6.2Q1.2 -6.2 1.7 -6.2Q2.1 -6.1 2.6 -6.1Q3.1 -6 3.5 -5.9Q4 -5.8 4.4 -5.6Q4.9 -5.5 5.3 -5.3Q5.7 -5.1 6.1 -4.9Q6.5 -4.7 6.9 -4.4Q7.3 -4.2 7.6 -3.9L7.9 -3.6', w: 0.5, o: 0.22 },
      { d: 'M0.2 -0.8Q0.4 -0.9 0.5 -0.9Q0.6 -0.9 0.7 -0.9Q0.8 -0.9 0.9 -0.9Q1 -0.9 1.1 -0.9Q1.3 -0.8 1.4 -0.8Q1.5 -0.8 1.6 -0.7Q1.7 -0.6 1.8 -0.6Q1.9 -0.5 2 -0.4Q2.1 -0.3 2.2 -0.2Q2.2 -0.1 2.3 0Q2.4 0.1 2.4 0.2Q2.4 0.3 2.4 0.5Q2.5 0.6 2.4 0.7Q2.4 0.9 2.4 1Q2.3 1.1 2.3 1.3Q2.2 1.4 2.1 1.5Q2 1.7 1.9 1.8Q1.8 1.9 1.6 2Q1.5 2.1 1.3 2.2Q1.1 2.3 0.9 2.4Q0.7 2.5 0.5 2.6Q0.3 2.6 0 2.7Q-0.2 2.7 -0.5 2.7L-0.7 2.8', w: 0.59, o: 0.28, dark: true },
    ],
  },
  {
    cx: 82, cy: 76, rx: 8.5, ry: 6.2, rot: -8, er: 1.05,
    bands: [
      { d: 'M1.3 1Q0.9 1.4 0.5 1.6Q0.2 1.7 -0.3 1.8Q-0.7 1.8 -1.2 1.8Q-1.6 1.7 -2.1 1.5Q-2.5 1.3 -2.9 1Q-3.2 0.6 -3.4 0.2Q-3.6 -0.2 -3.6 -0.7Q-3.5 -1.2 -3.2 -1.6Q-2.9 -2.1 -2.4 -2.5Q-1.9 -2.9 -1.2 -3.1Q-0.5 -3.3 0.3 -3.4Q1.1 -3.4 2 -3.3Q2.8 -3.1 3.5 -2.7Q4.3 -2.3 4.8 -1.8Q5.3 -1.2 5.6 -0.5Q5.8 0.2 5.7 1Q5.6 1.7 5.1 2.4Q4.7 3.1 3.9 3.7Q3.1 4.2 2 4.6Q1 4.9 -0.2 5Q-1.4 5.1 -2.6 4.8Q-3.8 4.6 -4.9 4Q-5.9 3.4 -6.7 2.6L-7.4 1.8', w: 1.38, o: 0.5 },
      { d: 'M2.1 1.1Q1.7 1.6 1.3 1.8Q1 2 0.5 2.2Q0.1 2.3 -0.4 2.4Q-1 2.4 -1.5 2.3Q-2 2.2 -2.5 1.9Q-3 1.7 -3.4 1.3Q-3.8 1 -4 0.5Q-4.2 0.1 -4.3 -0.4Q-4.3 -0.9 -4.1 -1.4Q-3.9 -1.9 -3.4 -2.4Q-3 -2.8 -2.3 -3.2Q-1.7 -3.5 -0.9 -3.7Q-0.1 -3.9 0.7 -3.9Q1.6 -3.9 2.4 -3.7Q3.2 -3.4 4 -3Q4.7 -2.6 5.3 -2.1Q5.8 -1.5 6.1 -0.8Q6.4 -0.1 6.3 0.6Q6.3 1.4 6 2.1Q5.6 2.8 4.9 3.4Q4.3 4.1 3.3 4.5Q2.4 5 1.3 5.2Q0.2 5.4 -1 5.4L-2.2 5.4', w: 1.21, o: 0.28, dark: true },
      { d: 'M1.9 2Q1.1 2.5 0.6 2.6Q0 2.7 -0.6 2.7Q-1.1 2.7 -1.7 2.6Q-2.3 2.4 -2.8 2.2Q-3.3 1.9 -3.7 1.5Q-4.1 1.2 -4.3 0.7Q-4.5 0.2 -4.6 -0.3Q-4.6 -0.8 -4.4 -1.3Q-4.2 -1.8 -3.8 -2.3Q-3.4 -2.7 -2.8 -3.1Q-2.2 -3.4 -1.5 -3.6Q-0.7 -3.9 0.1 -3.9Q0.9 -4 1.7 -3.8Q2.5 -3.7 3.3 -3.4Q4 -3.1 4.7 -2.6Q5.3 -2.1 5.7 -1.5Q6 -0.9 6.2 -0.2Q6.3 0.5 6.1 1.1Q6 1.8 5.5 2.5Q5.1 3.1 4.4 3.7Q3.7 4.2 2.8 4.6Q1.9 4.9 0.8 5.1Q-0.2 5.2 -1.3 5.1L-2.4 5', w: 0.51, o: 0.42 },
      { d: 'M4.1 2.4Q3.6 2.9 3.2 3.2Q2.9 3.4 2.5 3.6Q2.1 3.8 1.6 4Q1.2 4.1 0.7 4.2Q0.2 4.3 -0.3 4.3Q-0.8 4.3 -1.4 4.3Q-1.9 4.3 -2.4 4.2Q-2.9 4 -3.4 3.9Q-3.9 3.7 -4.3 3.4Q-4.8 3.2 -5.2 2.9Q-5.6 2.6 -5.9 2.3Q-6.2 1.9 -6.5 1.5Q-6.7 1.1 -6.9 0.7Q-7 0.3 -7 -0.2Q-7.1 -0.6 -7 -1.1Q-6.9 -1.5 -6.8 -2Q-6.6 -2.4 -6.3 -2.8Q-6 -3.3 -5.6 -3.7Q-5.2 -4 -4.8 -4.4Q-4.3 -4.7 -3.7 -5Q-3.2 -5.3 -2.5 -5.5Q-1.9 -5.7 -1.2 -5.8Q-0.5 -5.9 0.2 -5.9L0.9 -6', w: 0.65, o: 0.26 },
      { d: 'M-1.4 -0.9Q-1 -1.4 -0.6 -1.5Q-0.3 -1.7 0.1 -1.8Q0.6 -1.9 1.1 -1.8Q1.5 -1.8 2 -1.6Q2.5 -1.4 2.8 -1.1Q3.2 -0.7 3.4 -0.3Q3.6 0.1 3.6 0.6Q3.6 1 3.3 1.5Q3.1 2 2.6 2.4Q2.1 2.8 1.4 3Q0.7 3.3 -0.1 3.4Q-0.9 3.5 -1.8 3.3Q-2.6 3.2 -3.4 2.8Q-4.1 2.5 -4.7 1.9Q-5.3 1.4 -5.6 0.7Q-5.8 0 -5.8 -0.8Q-5.7 -1.5 -5.3 -2.2Q-4.9 -3 -4.1 -3.5Q-3.3 -4.1 -2.3 -4.5Q-1.3 -4.9 -0.1 -5Q1.1 -5.1 2.3 -4.9Q3.6 -4.7 4.6 -4.2Q5.7 -3.6 6.5 -2.9L7.3 -2.1', w: 1.38, o: 0.5 },
      { d: 'M-2.2 -1Q-1.8 -1.5 -1.4 -1.8Q-1.1 -2 -0.7 -2.2Q-0.2 -2.3 0.3 -2.4Q0.8 -2.4 1.4 -2.3Q1.9 -2.2 2.4 -2Q2.9 -1.8 3.3 -1.5Q3.7 -1.1 4 -0.7Q4.2 -0.2 4.3 0.3Q4.3 0.8 4.1 1.3Q4 1.8 3.6 2.3Q3.1 2.7 2.5 3.1Q1.9 3.4 1.1 3.7Q0.4 3.9 -0.5 3.9Q-1.3 3.9 -2.2 3.7Q-3 3.6 -3.8 3.2Q-4.6 2.8 -5.1 2.2Q-5.7 1.7 -6 1Q-6.4 0.3 -6.4 -0.4Q-6.4 -1.2 -6.1 -1.9Q-5.8 -2.6 -5.1 -3.3Q-4.5 -3.9 -3.6 -4.4Q-2.7 -4.9 -1.6 -5.1Q-0.5 -5.4 0.7 -5.4L1.8 -5.4', w: 1.21, o: 0.28, dark: true },
      { d: 'M-2.1 -2Q-1.2 -2.4 -0.7 -2.6Q-0.2 -2.7 0.4 -2.7Q1 -2.7 1.5 -2.6Q2.1 -2.5 2.6 -2.3Q3.2 -2 3.6 -1.7Q4 -1.3 4.3 -0.8Q4.5 -0.4 4.6 0.1Q4.6 0.6 4.5 1.1Q4.3 1.7 3.9 2.1Q3.6 2.6 3 3Q2.4 3.4 1.7 3.6Q1 3.8 0.2 3.9Q-0.7 4 -1.5 3.9Q-2.3 3.8 -3.1 3.5Q-3.9 3.2 -4.5 2.7Q-5.1 2.3 -5.6 1.7Q-6 1.1 -6.2 0.4Q-6.3 -0.2 -6.2 -0.9Q-6.1 -1.6 -5.7 -2.3Q-5.3 -3 -4.6 -3.5Q-3.9 -4.1 -3 -4.5Q-2.1 -4.8 -1.1 -5Q-0.1 -5.2 1 -5.2L2.1 -5.1', w: 0.51, o: 0.42 },
      { d: 'M-4.3 -2.3Q-3.8 -2.8 -3.4 -3.1Q-3.1 -3.3 -2.7 -3.5Q-2.3 -3.7 -1.9 -3.9Q-1.4 -4.1 -1 -4.2Q-0.5 -4.3 0 -4.3Q0.6 -4.4 1.1 -4.3Q1.6 -4.3 2.1 -4.2Q2.7 -4.1 3.2 -4Q3.7 -3.8 4.1 -3.6Q4.6 -3.4 5 -3.1Q5.4 -2.8 5.8 -2.4Q6.1 -2.1 6.4 -1.7Q6.6 -1.3 6.8 -0.9Q7 -0.5 7 0Q7.1 0.4 7.1 0.9Q7 1.3 6.9 1.8Q6.7 2.2 6.5 2.6Q6.2 3.1 5.8 3.5Q5.5 3.9 5 4.2Q4.6 4.6 4 4.9Q3.5 5.2 2.9 5.4Q2.2 5.6 1.6 5.7Q0.9 5.9 0.2 5.9L-0.5 6', w: 0.65, o: 0.26 },
      { d: 'M-4.9 2.7Q-5.3 2.3 -5.5 2.1Q-5.7 1.9 -5.9 1.7Q-6.1 1.5 -6.2 1.3Q-6.3 1 -6.4 0.8Q-6.5 0.5 -6.6 0.2Q-6.7 0 -6.7 -0.3Q-6.7 -0.6 -6.7 -0.8Q-6.7 -1.1 -6.6 -1.4Q-6.6 -1.7 -6.5 -1.9Q-6.4 -2.2 -6.2 -2.5Q-6.1 -2.7 -5.9 -3Q-5.7 -3.2 -5.5 -3.5Q-5.2 -3.7 -5 -4Q-4.7 -4.2 -4.4 -4.4Q-4.1 -4.6 -3.8 -4.8Q-3.4 -4.9 -3 -5.1Q-2.7 -5.3 -2.3 -5.4Q-1.9 -5.5 -1.5 -5.6Q-1.1 -5.7 -0.6 -5.7Q-0.2 -5.8 0.2 -5.8Q0.7 -5.9 1.1 -5.8Q1.6 -5.8 2 -5.8Q2.5 -5.7 2.9 -5.6L3.3 -5.6', w: 0.45, o: 0.22 },
      { d: 'M0.2 -0.7Q0.3 -0.8 0.4 -0.8Q0.5 -0.8 0.6 -0.8Q0.7 -0.8 0.8 -0.8Q0.9 -0.8 1 -0.8Q1.1 -0.8 1.2 -0.7Q1.3 -0.7 1.4 -0.6Q1.5 -0.6 1.6 -0.5Q1.7 -0.5 1.8 -0.4Q1.9 -0.3 1.9 -0.2Q2 -0.2 2.1 -0.1Q2.1 0 2.1 0.1Q2.2 0.3 2.2 0.4Q2.2 0.5 2.2 0.6Q2.2 0.7 2.2 0.8Q2.1 1 2.1 1.1Q2 1.2 1.9 1.3Q1.9 1.4 1.8 1.5Q1.7 1.7 1.5 1.8Q1.4 1.9 1.2 2Q1.1 2 0.9 2.1Q0.7 2.2 0.5 2.3Q0.3 2.3 0.1 2.4Q-0.1 2.4 -0.3 2.4L-0.5 2.4', w: 0.53, o: 0.28, dark: true },
    ],
  },
];

/** Mountain peaks, rivers and lakes drawn inside the continents. */
export type LandPeak = { light: string; dark: string; cap: string | null };
export const LAND_PEAKS: LandPeak[] = [
  { light: 'M29.6 26.9L29.8 27.7L29.8 28.8L26.5 29Z', dark: 'M29.6 26.9L33.6 28.9L29.8 28.8L29.8 27.7Z', cap: null },
  { light: 'M33.3 28.8L33.6 30.1L34.4 31L28.4 31.7Z', dark: 'M33.3 28.8L38.5 31.8L34.4 31L33.6 30.1Z', cap: 'M33.3 28.8L32.5 30L33.1 29.8L33.7 30.1L34.1 29.9Z' },
  { light: 'M35.9 26.3L35.6 27.4L35.4 28.3L31 28.6Z', dark: 'M35.9 26.3L38.5 28.9L35.4 28.3L35.6 27.4Z', cap: 'M35.9 26.3L35.2 27.3L35.7 27.1L36.3 27.4L36.5 27.2Z' },
  { light: 'M39.5 30.3L39.5 31.6L39.2 32.8L34.9 32.8Z', dark: 'M39.5 30.3L44.4 32.9L39.2 32.8L39.5 31.6Z', cap: 'M39.5 30.3L38.8 31.5L39.4 31.2L40 31.6L40.3 31.4Z' },
  { light: 'M43.7 28.8L44.1 29.9L43 31.3L37.7 31.6Z', dark: 'M43.7 28.8L46.4 31.6L43 31.3L44.1 29.9Z', cap: 'M43.7 28.8L43 29.9L43.5 29.7L44.1 29.9L44.4 29.8Z' },
  { light: 'M47.2 33.8L46.7 34.8L46.7 36L42.6 35.8Z', dark: 'M47.2 33.8L49.4 36L46.7 36L46.7 34.8Z', cap: 'M47.2 33.8L46.6 34.8L47 34.6L47.6 34.8L47.8 34.7Z' },
  { light: 'M51.2 35.9L50.7 36.7L50.8 37.4L47.6 37.9Z', dark: 'M51.2 35.9L53.2 37.9L50.8 37.4L50.7 36.7Z', cap: null },
  { light: 'M25.8 38.4L25.6 39.1L25.9 40L23.3 40.1Z', dark: 'M25.8 38.4L27.9 39.9L25.9 40L25.6 39.1Z', cap: null },
  { light: 'M26.8 39.9L27.2 40.6L27 41.2L25.1 41.5Z', dark: 'M26.8 39.9L30 41.4L27 41.2L27.2 40.6Z', cap: null },
  { light: 'M28.8 39.9L28.9 40.7L28.6 41.7L26.3 41.7Z', dark: 'M28.8 39.9L31.9 41.5L28.6 41.7L28.9 40.7Z', cap: null },
  { light: 'M31.4 40.9L31.6 41.5L31.3 42.3L30 42.3Z', dark: 'M31.4 40.9L34.5 42.4L31.3 42.3L31.6 41.5Z', cap: null },
  { light: 'M44.9 44.9L44.9 45.5L45.2 46.1L42.7 46.1Z', dark: 'M44.9 44.9L46.3 46L45.2 46.1L44.9 45.5Z', cap: null },
  { light: 'M48.4 47.9L48.8 48.5L48.5 49.2L46.3 49.1Z', dark: 'M48.4 47.9L50.3 49.1L48.5 49.2L48.8 48.5Z', cap: null },
  { light: 'M51.8 46.4L51.2 47L51.6 47.5L49.4 47.9Z', dark: 'M51.8 46.4L54.4 47.9L51.6 47.5L51.2 47Z', cap: null },
  { light: 'M76.7 66.8L77.4 67.9L77.6 68.8L73.5 69.1Z', dark: 'M76.7 66.8L81.3 68.8L77.6 68.8L77.4 67.9Z', cap: 'M76.7 66.8L76.1 67.8L76.5 67.6L77.1 67.9L77.3 67.7Z' },
  { light: 'M80.7 64.3L80.7 65.4L80.9 66.3L75 67Z', dark: 'M80.7 64.3L83.9 66.5L80.9 66.3L80.7 65.4Z', cap: 'M80.7 64.3L80 65.4L80.5 65.2L81.1 65.4L81.4 65.3Z' },
  { light: 'M83.9 67.4L84.4 68.2L83.8 69.4L80.2 69.2Z', dark: 'M83.9 67.4L87.3 69.1L83.8 69.4L84.4 68.2Z', cap: null },
  { light: 'M87.5 64.9L87.1 65.8L87.8 66.7L84.7 67Z', dark: 'M87.5 64.9L90.9 67.2L87.8 66.7L87.1 65.8Z', cap: 'M87.5 64.9L86.9 65.7L87.4 65.6L87.9 65.8L88.1 65.6Z' },
  { light: 'M91.2 68.3L91.2 69.3L90.7 70.4L88.2 70.3Z', dark: 'M91.2 68.3L94.4 70.5L90.7 70.4L91.2 69.3Z', cap: 'M91.2 68.3L90.6 69.3L91.1 69.1L91.6 69.3L91.9 69.2Z' },
  { light: 'M94.5 65.8L94.6 67L94.3 68L92.1 68.6Z', dark: 'M94.5 65.8L99.1 68.4L94.3 68L94.6 67Z', cap: 'M94.5 65.8L93.7 66.9L94.3 66.7L94.9 67L95.2 66.8Z' },
  { light: 'M96.3 69.8L95.9 70.9L97.1 72.2L92.3 72Z', dark: 'M96.3 69.8L100.4 71.9L97.1 72.2L95.9 70.9Z', cap: 'M96.3 69.8L95.6 70.8L96.1 70.6L96.7 70.9L97 70.7Z' },
  { light: 'M71.2 74.9L70.7 75.6L71.5 76.4L69.2 76.3Z', dark: 'M71.2 74.9L73.5 76.3L71.5 76.4L70.7 75.6Z', cap: null },
  { light: 'M74.2 77.9L74.4 78.6L73.4 79.2L71.4 79.4Z', dark: 'M74.2 77.9L76.1 79.4L73.4 79.2L74.4 78.6Z', cap: null },
  { light: 'M77.5 76.4L77.8 77L77.7 77.6L75.6 77.6Z', dark: 'M77.5 76.4L80 77.7L77.7 77.6L77.8 77Z', cap: null },
  { light: 'M25.8 94.9L25.5 95.8L25.5 96.7L23 96.8Z', dark: 'M25.8 94.9L28.6 97.1L25.5 96.7L25.5 95.8Z', cap: null },
  { light: 'M29 93.4L29.1 94.1L29.1 94.8L27.1 94.8Z', dark: 'M29 93.4L31.7 94.7L29.1 94.8L29.1 94.1Z', cap: null },
  { light: 'M32.2 95.9L32.4 96.7L32.4 97.4L29.8 97.5Z', dark: 'M32.2 95.9L36.2 97.4L32.4 97.4L32.4 96.7Z', cap: null },
  { light: 'M35.9 94.4L36.4 95.3L36.3 96.3L33.6 96.5Z', dark: 'M35.9 94.4L39.3 96.4L36.3 96.3L36.4 95.3Z', cap: 'M35.9 94.4L35.3 95.2L35.7 95.1L36.2 95.3L36.4 95.2Z' },
  { light: 'M39.8 96.4L39.3 97.2L39.5 97.9L35.7 98Z', dark: 'M39.8 96.4L41.5 98.5L39.5 97.9L39.3 97.2Z', cap: null },
  { light: 'M43.2 94.9L43 95.7L43.3 96.7L40.2 96.7Z', dark: 'M43.2 94.9L45 96.4L43.3 96.7L43 95.7Z', cap: null },
  { light: 'M85.2 26.4L85.3 26.8L85.4 27.2L83.8 27.2Z', dark: 'M85.2 26.4L86.7 27.4L85.4 27.2L85.3 26.8Z', cap: null },
  { light: 'M88.1 25.4L88.5 26L88.1 26.7L86.6 26.8Z', dark: 'M88.1 25.4L91 26.6L88.1 26.7L88.5 26Z', cap: null },
  { light: 'M89.8 26.9L90.2 27.4L90.2 27.8L88 28.1Z', dark: 'M89.8 26.9L91.2 28.1L90.2 27.8L90.2 27.4Z', cap: null },
];
export type LandRiver = { d: string; w: number };
export const RIVERS: LandRiver[] = [
  { d: 'M43 33.5Q46 37.5 45 39.8Q44 42 45.8 44.3Q47.5 46.5 48.8 48.8Q50 51 51 53.3Q52 55.5 53.5 57L55 58.5', w: 1.5 },
  { d: 'M26 44.5Q23.5 48.5 23.3 50.3Q23 52 22 53.5Q21 55 20.3 56.3L19.5 57.5', w: 1.2 },
  { d: 'M38 40Q41 42.5 42.5 42.3L44 42', w: 0.9 },
  { d: 'M84 70.5Q81.5 74 82.5 76Q83.5 78 81.8 79.8Q80 81.5 78.5 83Q77 84.5 75.8 85.5L74.5 86.5', w: 1.35 },
  { d: 'M91 75.5Q87.5 77 86.3 78Q85 79 83.8 79.3L82.5 79.5', w: 0.9 },
  { d: 'M33 95Q35 98 34.3 99Q33.5 100 32.8 101Q32 102 30.5 102L29 102', w: 1.15 },
];
export type LandLake = { d: string; shine: string };
export const LAKES: LandLake[] = [
  { d: 'M42.9 34.8C42.7 35.3 41.9 35.7 41.5 36C41.1 36.4 41 36.6 40.6 36.9C40.1 37.2 39.5 37.9 38.9 37.9C38.3 38 37.4 37.7 37 37.4C36.6 37.1 36.5 36.6 36.4 36.1C36.4 35.7 36.5 35.1 36.8 34.8C37.2 34.5 37.9 34.3 38.4 34.1C39 33.9 39.4 33.5 40 33.4C40.7 33.2 41.8 33.1 42.3 33.4C42.8 33.6 43 34.4 42.9 34.8Z', shine: 'M37.7 35Q38.6 34.4 39.8 35' },
  { d: 'M27.5 44.1C27.4 44.3 27.6 44.7 27.4 45C27.2 45.2 26.7 45.6 26.3 45.6C25.9 45.6 25.3 45.2 25 44.9C24.7 44.6 24.7 44.1 24.6 43.7C24.5 43.4 24.4 43.1 24.4 42.9C24.4 42.6 24.5 42.3 24.7 42.1C24.8 41.9 25.1 41.6 25.5 41.5C25.8 41.4 26.3 41.6 26.7 41.7C27.1 41.9 27.8 42.1 28 42.4C28.2 42.7 28.1 43.2 28 43.5C27.9 43.8 27.6 43.8 27.5 44.1Z', shine: 'M24.9 43Q25.6 42.5 26.4 43' },
  { d: 'M87.8 70.1C87.9 70.5 87.1 71.1 86.5 71.2C85.9 71.2 84.9 70.7 84.3 70.4C83.7 70.2 83.3 70 82.8 69.7C82.4 69.3 81.8 68.9 81.6 68.5C81.5 68.1 81.6 67.5 81.9 67.2C82.2 66.8 82.9 66.3 83.4 66.4C84 66.4 84.9 67.1 85.4 67.4C85.8 67.8 85.7 68.1 86.2 68.5C86.6 69 87.8 69.6 87.8 70.1Z', shine: 'M82.7 68.3Q83.6 67.8 84.7 68.3' },
  { d: 'M71 71.8C71.2 72 71.3 72.3 71.2 72.5C71.2 72.8 71 73.2 70.8 73.4C70.5 73.6 70 73.7 69.7 73.7C69.4 73.7 69.2 73.6 69 73.5C68.8 73.4 68.7 73.3 68.5 73.2C68.2 73.1 67.7 73.1 67.6 72.9C67.4 72.7 67.5 72.2 67.7 72C67.9 71.8 68.5 71.6 68.9 71.6C69.2 71.5 69.4 71.6 69.7 71.6C69.9 71.6 70.2 71.5 70.4 71.5C70.6 71.5 70.9 71.7 71 71.8Z', shine: 'M68.5 72.2Q69 71.9 69.7 72.2' },
  { d: 'M42.1 97C41.9 97.2 41.5 97.3 41.3 97.4C41 97.6 40.9 97.9 40.6 98C40.2 98.1 39.6 98.2 39.2 98.2C38.7 98.1 38.2 97.8 37.8 97.6C37.5 97.3 37.1 97 37 96.7C36.9 96.4 37.1 96 37.3 95.8C37.6 95.6 38.2 95.6 38.6 95.5C39 95.4 39.3 95.5 39.7 95.4C40.1 95.4 40.7 95.2 41.2 95.3C41.7 95.3 42.6 95.7 42.7 96C42.9 96.2 42.4 96.7 42.1 97Z', shine: 'M38.3 96.2Q39.1 95.8 40.1 96.2' },
  { d: 'M88.6 26.1C88.6 26.2 88.6 26.4 88.5 26.5C88.4 26.6 88.1 26.7 87.9 26.8C87.7 26.8 87.6 26.9 87.3 27C87.1 27 86.6 27.2 86.4 27.1C86.2 27 85.9 26.8 85.9 26.6C85.9 26.5 86.2 26.3 86.3 26.1C86.5 26 86.6 25.9 86.7 25.8C86.8 25.7 86.9 25.4 87.1 25.3C87.3 25.2 87.8 25.1 88 25.2C88.2 25.2 88.4 25.5 88.5 25.6C88.6 25.8 88.6 25.9 88.6 26.1Z', shine: 'M86.6 26Q87 25.7 87.5 26' },
];

/** Biomes: each continent gets its own biome, colour tint and terrain details. */
export type BiomeId =
  | 'forest'
  | 'jungle'
  | 'savanna'
  | 'desert'
  | 'highland'
  | 'tundra'
  | 'ice'
  | 'crystal'
  | 'meadow';

/** The star colour family decides the climate, the biome layout and the ground cover. */
export type ClimateId = 'verdant' | 'frozen' | 'arid' | 'mystic' | 'rocky';

export const CLIMATE_NAMES: Record<ClimateId, string> = {
  verdant: 'Verdant',
  frozen: 'Frozen',
  arid: 'Arid',
  mystic: 'Mystic',
  rocky: 'Rocky',
};

/** One biome layout for each path in CONTINENT_PATHS, in the same order. */
export const CLIMATE_BIOMES: Record<ClimateId, BiomeId[]> = {
  verdant: ['forest', 'meadow', 'jungle', 'savanna', 'meadow', 'forest', 'highland', 'jungle', 'forest', 'tundra', 'meadow', 'highland', 'forest'],
  frozen: ['ice', 'tundra', 'ice', 'highland', 'tundra', 'ice', 'highland', 'tundra', 'ice', 'ice', 'highland', 'tundra', 'ice'],
  arid: ['desert', 'savanna', 'desert', 'highland', 'desert', 'savanna', 'desert', 'highland', 'savanna', 'desert', 'highland', 'desert', 'savanna'],
  mystic: ['crystal', 'forest', 'jungle', 'crystal', 'highland', 'ice', 'crystal', 'tundra', 'jungle', 'crystal', 'highland', 'crystal', 'ice'],
  rocky: ['highland', 'tundra', 'highland', 'savanna', 'desert', 'highland', 'highland', 'tundra', 'savanna', 'ice', 'highland', 'desert', 'tundra'],
};

/** Natural base colours for the biomes. The star colours tint these. */
const BIOME_BASE: Record<BiomeId, string> = {
  forest: '#2f7a45',
  jungle: '#1c6f5e',
  savanna: '#b39a4a',
  desert: '#dfb26a',
  highland: '#8a7d6e',
  tundra: '#a9c3d2',
  ice: '#e6f2fa',
  crystal: '#8f7be8',
  meadow: '#7fc45a',
};

const CLIMATE_SEEDS: Record<ClimateId, number> = {
  verdant: 0x51f15e,
  frozen: 0x1ceb0a,
  arid: 0xd35e47,
  mystic: 0x7a41c3,
  rocky: 0x9a8b7c,
};

type LandPoint = [number, number];
type LandTone = 'a' | 'b' | 'c' | 'd';
export type LandFlora = {
  kind: 'pine' | 'tree' | 'grass' | 'rock' | 'snow' | 'bloom' | 'cliff' | 'drift' | 'shard' | 'spark';
  x: number;
  y: number;
  r?: number;
  s?: number;
  d?: string;
  tone?: LandTone;
};
export type LandTerrain = LandFlora | { kind: 'dune'; d: string; tone: 'a' | 'b' } | { kind: 'crack'; d: string };

const CONTINENT_POLYS: LandPoint[][] = CONTINENT_PATHS.map((d) =>
  d
    .slice(1, -1)
    .split('L')
    .map((pair) => {
      const [x, y] = pair.split(' ').map(Number);
      return [x, y] as LandPoint;
    }),
);

function landPolyArea(poly: LandPoint[]) {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  }
  return Math.abs(sum / 2);
}

function landPolyBox(poly: LandPoint[]): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  poly.forEach(([x, y]) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });
  return [minX, minY, maxX, maxY];
}

function landInPoly(x: number, y: number, poly: LandPoint[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function buildLandTerrain(biomes: BiomeId[], climate: ClimateId): LandTerrain[] {
  const out: LandTerrain[] = [];
  let seed = CLIMATE_SEEDS[climate];
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (a: number, b: number) => a + rnd() * (b - a);
  const toned = (): LandTone => (rnd() < 0.55 ? 'a' : 'b');

  const point = (poly: LandPoint[], margin: number, scale: number): LandPoint | null => {
    const [minX, minY, maxX, maxY] = landPolyBox(poly);
    const m = 0.35 + margin * scale;
    for (let i = 0; i < 240; i++) {
      const x = range(minX, maxX);
      const y = range(minY, maxY);
      if (landInPoly(x, y, poly) && landInPoly(x + m, y, poly) && landInPoly(x - m, y, poly) && landInPoly(x, y + m, poly) && landInPoly(x, y - m, poly)) {
        return [x, y];
      }
    }
    return null;
  };

  const grassPath = (x: number, y: number, h: number) =>
    `M${r2(x - 0.3)} ${r2(y)}l-0.28 -${r2(h * 0.75)}M${r2(x)} ${r2(y)}l0 -${r2(h)}M${r2(x + 0.3)} ${r2(y)}l0.28 -${r2(h * 0.75)}`;

  biomes.forEach((biome, ci) => {
    const poly = CONTINENT_POLYS[ci];
    if (!poly) return;
    const area = Math.max(8, landPolyArea(poly));
    const scale = Math.min(1, Math.max(0.45, Math.sqrt(area) / 15));
    const count = (div: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(area / div)));

    if (biome === 'forest') {
      for (let i = 0, n = count(26, 3, 17); i < n; i++) {
        const p = point(poly, 0.9, scale);
        if (p) out.push({ kind: 'pine', x: r2(p[0]), y: r2(p[1]), s: r2(range(0.9, 1.7) * scale), tone: toned() });
      }
      for (let i = 0, n = count(48, 2, 9); i < n; i++) {
        const p = point(poly, 0.9, scale);
        if (p) out.push({ kind: 'tree', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.55, 1.05) * scale), tone: toned() });
      }
      for (let i = 0, n = count(95, 1, 4); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.5, 0.85) * scale), tone: 'd' });
      }
    } else if (biome === 'jungle') {
      for (let i = 0, n = count(16, 4, 15); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'tree', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.7, 1.25) * scale), tone: toned() });
      }
      for (let i = 0, n = count(70, 2, 5); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.55, 0.9) * scale), tone: 'd' });
      }
      for (let i = 0, n = count(95, 1, 4); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'bloom', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.22, 0.38) * scale), tone: rnd() < 0.5 ? 'b' : 'a' });
      }
    } else if (biome === 'savanna') {
      for (let i = 0, n = count(13, 4, 15); i < n; i++) {
        const p = point(poly, 0.75, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.55, 0.95) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(70, 1, 4); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.38, 0.68) * scale), tone: toned() });
      }
      for (let i = 0, n = count(90, 1, 3); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'bloom', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.2, 0.32) * scale), tone: 'a' });
      }
    } else if (biome === 'desert') {
      for (let i = 0, n = count(34, 2, 8); i < n; i++) {
        const p = point(poly, 0.5, scale);
        if (!p) continue;
        const w = range(1.7, 2.8) * scale;
        const h = range(0.45, 0.85) * scale;
        for (let k = 0; k < 10; k++) {
          const cx = p[0] + range(-w * 0.6, w * 0.6);
          const cy = p[1] + range(-h * 0.6, h * 0.6);
          if (landInPoly(cx - w, cy, poly) && landInPoly(cx + w, cy, poly) && landInPoly(cx, cy - h, poly)) {
            out.push({ kind: 'dune', d: `M${r2(cx - w)} ${r2(cy)}Q${r2(cx)} ${r2(cy - h)} ${r2(cx + w)} ${r2(cy)}`, tone: 'a' });
            if (rnd() < 0.7) out.push({ kind: 'dune', d: `M${r2(cx - w + 0.35)} ${r2(cy + 0.42 * scale + 0.12)}Q${r2(cx)} ${r2(cy + 0.42 * scale + 0.12 - h * 0.75)} ${r2(cx + w - 0.35)} ${r2(cy + 0.42 * scale + 0.12)}`, tone: 'b' });
            break;
          }
        }
      }
      for (let i = 0, n = count(45, 2, 6); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.36, 0.62) * scale), tone: toned() });
      }
    } else if (biome === 'highland') {
      for (let i = 0, n = count(22, 3, 10); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.5, 0.9) * scale), tone: toned() });
      }
      for (let i = 0, n = count(36, 2, 7); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (!p) continue;
        const l = range(0.9, 1.45) * scale;
        const h = range(0.4, 0.75) * scale;
        const x = p[0];
        const y = p[1];
        out.push({ kind: 'cliff', x: r2(x), y: r2(y), d: `M${r2(x - l)} ${r2(y + 0.25)}L${r2(x)} ${r2(y - h)}L${r2(x + l)} ${r2(y + 0.25)}`, tone: 'a' });
        if (rnd() < 0.55) out.push({ kind: 'cliff', x: r2(x), y: r2(y), d: `M${r2(x - l + 0.28)} ${r2(y + 0.1)}L${r2(x + 0.06)} ${r2(y - h + 0.2)}`, tone: 'b' });
      }
      for (let i = 0, n = count(70, 1, 4); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.5, 0.8) * scale), tone: 'c' });
      }
    } else if (biome === 'tundra') {
      for (let i = 0, n = count(42, 2, 7); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'snow', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.55, 1.05) * scale), tone: toned() });
      }
      for (let i = 0, n = count(55, 2, 5); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.4, 0.68) * scale), tone: toned() });
      }
      for (let i = 0, n = count(65, 1, 4); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.45, 0.75) * scale), tone: 'c' });
      }
      for (let i = 0, n = count(60, 1, 3); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (!p) continue;
        const w = range(1, 1.5) * scale;
        if (landInPoly(p[0] - w, p[1], poly) && landInPoly(p[0] + w, p[1], poly)) {
          out.push({ kind: 'drift', x: r2(p[0]), y: r2(p[1]), d: `M${r2(p[0] - w)} ${r2(p[1])}Q${r2(p[0])} ${r2(p[1] - 0.5 * scale)} ${r2(p[0] + w)} ${r2(p[1])}` });
        }
      }
    } else if (biome === 'ice') {
      for (let i = 0, n = count(40, 2, 6); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (!p) continue;
        const w = range(1, 1.55) * scale;
        if (landInPoly(p[0] - w, p[1], poly) && landInPoly(p[0] + w, p[1], poly)) {
          out.push({ kind: 'drift', x: r2(p[0]), y: r2(p[1]), d: `M${r2(p[0] - w)} ${r2(p[1])}Q${r2(p[0])} ${r2(p[1] - 0.5 * scale)} ${r2(p[0] + w)} ${r2(p[1])}` });
        }
      }
      for (let i = 0, n = count(42, 2, 5); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (!p) continue;
        const pts: LandPoint[] = [p];
        for (let k = 0; k < 4; k++) {
          const last = pts[pts.length - 1];
          const nx = last[0] + range(-1.1, 1.1) * scale;
          const ny = last[1] + range(0.5, 1.05) * scale;
          if (!landInPoly(nx, ny, poly)) break;
          pts.push([nx, ny]);
        }
        if (pts.length >= 2) {
          out.push({ kind: 'crack', d: pts.map((q, k) => `${k === 0 ? 'M' : 'L'}${r2(q[0])} ${r2(q[1])}`).join('') });
        }
      }
      for (let i = 0, n = count(58, 2, 5); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'snow', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.5, 0.95) * scale), tone: rnd() < 0.6 ? 'a' : 'b' });
      }
    } else if (biome === 'meadow') {
      for (let i = 0, n = count(11, 5, 18); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'bloom', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.24, 0.4) * scale), tone: rnd() < 0.45 ? 'a' : rnd() < 0.6 ? 'b' : 'c' });
      }
      for (let i = 0, n = count(30, 2, 7); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.5, 0.85) * scale), tone: rnd() < 0.6 ? 'd' : 'a' });
      }
      for (let i = 0, n = count(70, 1, 5); i < n; i++) {
        const p = point(poly, 0.9, scale);
        if (p) out.push({ kind: 'tree', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.5, 0.85) * scale), tone: toned() });
      }
      for (let i = 0, n = count(95, 1, 3); i < n; i++) {
        const p = point(poly, 0.9, scale);
        if (p) out.push({ kind: 'pine', x: r2(p[0]), y: r2(p[1]), s: r2(range(0.8, 1.4) * scale), tone: toned() });
      }
    } else if (biome === 'crystal') {
      for (let i = 0, n = count(18, 4, 12); i < n; i++) {
        const p = point(poly, 1, scale);
        if (p) out.push({ kind: 'shard', x: r2(p[0]), y: r2(p[1]), s: r2(range(0.85, 1.55) * scale), tone: rnd() < 0.55 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(38, 2, 7); i < n; i++) {
        const p = point(poly, 0.9, scale);
        if (p) out.push({ kind: 'shard', x: r2(p[0]), y: r2(p[1]), s: r2(range(0.45, 0.8) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(26, 3, 8); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'spark', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.16, 0.3) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(78, 1, 4); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.36, 0.6) * scale), tone: toned() });
      }
    }
  });

  // Each climate adds its own ground cover on every continent.
  biomes.forEach((_, ci) => {
    const poly = CONTINENT_POLYS[ci];
    if (!poly) return;
    const area = Math.max(8, landPolyArea(poly));
    const scale = Math.min(1, Math.max(0.45, Math.sqrt(area) / 15));
    const count = (div: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(area / div)));
    if (climate === 'verdant') {
      for (let i = 0, n = count(34, 2, 6); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'bloom', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.22, 0.36) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(46, 2, 5); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'grass', x: r2(p[0]), y: r2(p[1]), d: grassPath(p[0], p[1], range(0.5, 0.8) * scale), tone: 'd' });
      }
    } else if (climate === 'arid') {
      for (let i = 0, n = count(26, 2, 6); i < n; i++) {
        const p = point(poly, 0.5, scale);
        if (!p) continue;
        const w = range(1.4, 2.3) * scale;
        const h = range(0.4, 0.75) * scale;
        if (landInPoly(p[0] - w, p[1], poly) && landInPoly(p[0] + w, p[1], poly)) {
          out.push({ kind: 'dune', d: `M${r2(p[0] - w)} ${r2(p[1])}Q${r2(p[0])} ${r2(p[1] - h)} ${r2(p[0] + w)} ${r2(p[1])}`, tone: rnd() < 0.6 ? 'a' : 'b' });
        }
      }
      for (let i = 0, n = count(60, 1, 4); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.32, 0.55) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
    } else if (climate === 'frozen') {
      for (let i = 0, n = count(36, 2, 6); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'snow', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.45, 0.85) * scale), tone: rnd() < 0.6 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(48, 2, 5); i < n; i++) {
        const p = point(poly, 0.8, scale);
        if (!p) continue;
        const w = range(0.9, 1.4) * scale;
        if (landInPoly(p[0] - w, p[1], poly) && landInPoly(p[0] + w, p[1], poly)) {
          out.push({ kind: 'drift', x: r2(p[0]), y: r2(p[1]), d: `M${r2(p[0] - w)} ${r2(p[1])}Q${r2(p[0])} ${r2(p[1] - 0.45 * scale)} ${r2(p[0] + w)} ${r2(p[1])}` });
        }
      }
    } else if (climate === 'mystic') {
      for (let i = 0, n = count(22, 3, 7); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'spark', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.2, 0.34) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(42, 2, 5); i < n; i++) {
        const p = point(poly, 1, scale);
        if (p) out.push({ kind: 'shard', x: r2(p[0]), y: r2(p[1]), s: r2(range(0.55, 0.95) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
    } else {
      for (let i = 0, n = count(28, 2, 6); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (p) out.push({ kind: 'rock', x: r2(p[0]), y: r2(p[1]), r: r2(range(0.42, 0.72) * scale), tone: rnd() < 0.5 ? 'a' : 'b' });
      }
      for (let i = 0, n = count(58, 1, 4); i < n; i++) {
        const p = point(poly, 0.85, scale);
        if (!p) continue;
        const l = range(0.8, 1.25) * scale;
        const h = range(0.35, 0.65) * scale;
        out.push({ kind: 'cliff', x: r2(p[0]), y: r2(p[1]), d: `M${r2(p[0] - l)} ${r2(p[1] + 0.22)}L${r2(p[0])} ${r2(p[1] - h)}L${r2(p[0] + l)} ${r2(p[1] + 0.22)}`, tone: rnd() < 0.5 ? 'a' : 'b' });
      }
    }
  });

  return out;
}

const terrainCache = new Map<ClimateId, LandTerrain[]>();

function terrainForClimate(climate: ClimateId): LandTerrain[] {
  const hit = terrainCache.get(climate);
  if (hit) return hit;
  const built = buildLandTerrain(CLIMATE_BIOMES[climate], climate);
  terrainCache.set(climate, built);
  return built;
}

/** Pick the climate family from the star's glow and mid colours. */
export function climateForSun(sun: SunSettings): ClimateId {
  const a = hexHueChroma(sun.mid);
  const b = hexHueChroma(sun.glow);
  const wa = 0.65;
  const wb = 0.35;
  const x = Math.cos((a.h * Math.PI) / 180) * wa + Math.cos((b.h * Math.PI) / 180) * wb;
  const y = Math.sin((a.h * Math.PI) / 180) * wa + Math.sin((b.h * Math.PI) / 180) * wb;
  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const chroma = a.c * wa + b.c * wb;
  if (chroma < 0.2) return 'rocky';
  if (hue >= 62 && hue < 175) return 'verdant';
  if (hue >= 175 && hue < 255) return 'frozen';
  if (hue >= 255 && hue < 345) return 'mystic';
  return 'arid';
}

/** Biome and terrain colours for one star: natural bases tinted by its light. */
function landCssVars(sun: SunSettings, climate: ClimateId): Record<string, string> {
  const blend = (base: string, star: number, glow: number, ground: number) =>
    mixHex(mixHex(mixHex(base, sun.mid, star), sun.glow, glow), sun.landColor, ground);
  const vars: Record<string, string> = {};
  (Object.keys(BIOME_BASE) as BiomeId[]).forEach((id) => {
    vars[`--biome-${id}`] = blend(BIOME_BASE[id], 0.3, 0.14, 0.14);
  });
  const dark = mixHex(sun.edge, '#0a0812', 0.35);
  Object.assign(vars, {
    '--land-climate': climate,
    '--ter-pine': mixHex('#1d4b2c', sun.edge, 0.35),
    '--ter-pine-b': mixHex('#2f6a3a', sun.mid, 0.35),
    '--ter-tree': mixHex('#0e5646', sun.edge, 0.32),
    '--ter-tree-b': mixHex('#3f9160', sun.mid, 0.32),
    '--ter-grass-a': mixHex('#8a6a2a', sun.mid, 0.25),
    '--ter-grass-b': mixHex('#a5823a', sun.glow, 0.3),
    '--ter-grass-c': mixHex('#6b6a52', sun.mid, 0.25),
    '--ter-grass-d': mixHex('#2d6b40', sun.mid, 0.3),
    '--ter-cliff-a': dark,
    '--ter-cliff-b': mixHex(sun.core, '#ffffff', 0.45),
    '--ter-rock-a': mixHex('#635a50', sun.edge, 0.28),
    '--ter-rock-b': mixHex('#a89d8c', sun.mid, 0.28),
    '--ter-snow-a': mixHex('#ffffff', sun.mid, 0.16),
    '--ter-snow-b': mixHex('#d6ecfa', sun.glow, 0.25),
    '--ter-bloom-a': mixHex('#ffe680', sun.glow, 0.35),
    '--ter-bloom-b': mixHex('#ff9fbe', sun.mid, 0.35),
    '--ter-bloom-c': mixHex('#ffffff', sun.core, 0.3),
    '--ter-dune-a': mixHex('#f0d9a0', sun.core, 0.35),
    '--ter-dune-b': mixHex('#8a5e2c', sun.edge, 0.25),
    '--ter-crack': mixHex('#3c6a86', sun.edge, 0.35),
    '--ter-drift': mixHex('#ffffff', sun.core, 0.25),
    '--ter-shard-a': mixHex(mixHex('#a58bff', sun.mid, 0.35), sun.core, 0.2),
    '--ter-shard-b': mixHex(sun.glow, sun.edge, 0.42),
    '--ter-spark': mixHex(sun.core, '#ffffff', 0.4),
    '--ter-spark-b': mixHex(sun.glow, '#ffffff', 0.35),
    '--peak-light': mixHex(sun.core, '#ffffff', 0.4),
    '--peak-dark': mixHex(sun.edge, '#000000', 0.5),
    '--peak-cap': mixHex(sun.core, '#ffffff', 0.55),
  });
  return vars;
}

export type LandWorld = {
  climate: ClimateId;
  biomes: BiomeId[];
  terrain: LandTerrain[];
  vars: Record<string, string>;
};

const worldCache = new Map<string, LandWorld>();

/** Climate, biome layout, terrain and colours for one star. Cached per colour set. */
export function landWorld(sun: SunSettings): LandWorld {
  const key = `${sun.mid}|${sun.glow}|${sun.edge}|${sun.core}|${sun.landColor}`;
  const hit = worldCache.get(key);
  if (hit) return hit;
  const climate = climateForSun(sun);
  const world: LandWorld = {
    climate,
    biomes: CLIMATE_BIOMES[climate],
    terrain: terrainForClimate(climate),
    vars: landCssVars(sun, climate),
  };
  if (worldCache.size > 48) worldCache.clear();
  worldCache.set(key, world);
  return world;
}

/* ---------- CSS output ---------- */

/** SVG dash pattern for an orbit path style. */
export function pathDash(style: PathStyle): string | undefined {
  if (style === 'dashed') return '5 9';
  if (style === 'dotted') return '0.5 8';
  return undefined;
}

/** Stops, corona, glow shadows and timings for one system's sun. */
export function sunCssVars(sun: SunSettings): Record<string, string> {
  const s0 = mixHex(sun.core, '#ffffff', 0.3);
  const s1 = mixHex(sun.core, sun.mid, 0.58);
  const s2 = sun.mid;
  const s3 = mixHex(sun.mid, sun.edge, 0.56);
  const s4 = sun.edge;
  const g = rgbList(sun.glow);
  const shade = rgbList(mixHex(sun.edge, '#000000', 0.58));
  const k = sun.glowStrength;
  const a = (base: number) => Math.min(1, Math.max(0, base * k)).toFixed(3);
  const shadow = [
    `inset -10px -12px 26px rgba(${shade}, 0.55)`,
    'inset 6px 8px 18px rgba(255, 255, 240, 0.55)',
    `0 0 34px 10px rgba(${g}, ${a(0.55)})`,
    `0 0 110px 36px rgba(${g}, ${a(0.3)})`,
    `0 0 260px 100px rgba(${g}, ${a(0.15)})`,
    `0 0 380px 150px rgba(${g}, ${a(0.09)})`,
  ].join(', ');
  return {
    '--s0': s0,
    '--s1': s1,
    '--s2': s2,
    '--s3': s3,
    '--s4': s4,
    '--glow': g,
    '--shade': shade,
    '--land-rgb': rgbList(sun.landColor),
    '--water-rgb': rgbList(sun.waterColor),
    ...landWorld(sun).vars,
    '--sun-shadow': shadow,
    '--churn-dur': `${(50 / Math.max(0.1, sun.churn)).toFixed(2)}s`,
    '--corona-dur': `${(6 / Math.max(0.1, sun.pulse)).toFixed(2)}s`,
  };
}

/** Sky and film layer for the system you are in. The stage root follows the active sky. */
export function stageCssVars(value: Customization): Record<string, string> {
  return {
    '--stage-bg': value.sky.background,
    '--vignette': String(value.sky.vignette),
    '--grain': String(value.sky.grain),
  };
}
