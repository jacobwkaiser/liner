/**
 * Customization for the home screen: your sun, orbits, sky and camera.
 * Values live in this browser and, for accounts, are saved online (see openLooks). Every visual is derived from
 * these settings, so the panel, presets and randomizer all share one model.
 */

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
  /** Living metal that moves with your music. Off brings back the plain sun and the waveform orbit. */
  liquid: boolean;
};

export type OrbitSettings = {
  spread: number;
  planetSize: number;
  tilt: number;
  speed: number;
  pathOpacity: number;
  pathWidth: number;
  pathTint: string;
  pathStyle: PathStyle;
  shape: CoverShape;
  halo: boolean;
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
  grain: number;
  vignette: number;
};

export type MotionSettings = {
  autoOrbit: boolean;
  autoSpeed: number;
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
    liquid: true,
  },
  orbits: {
    spread: 1,
    planetSize: 1,
    tilt: 1,
    speed: 1,
    pathOpacity: 0.16,
    pathWidth: 1,
    pathTint: '#d6e0ff',
    pathStyle: 'solid',
    shape: 'square',
    halo: false,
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
    grain: 1,
    vignette: 1,
  },
  motion: {
    autoOrbit: false,
    autoSpeed: 0.6,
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
    blurb: 'A hot ember sun in a red sky',
    value: makeLook({
      sun: { preset: ember.id, core: ember.core, mid: ember.mid, edge: ember.edge, glow: ember.glow, glowStrength: 1.3, pulse: 1.25 },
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
      sun: { preset: ion.id, core: ion.core, mid: ion.mid, edge: ion.edge, glow: ion.glow, glowStrength: 1.15 },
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
      sun: { preset: mint.id, core: mint.core, mid: mint.mid, edge: mint.edge, glow: mint.glow },
      orbits: { speed: 0.9, spread: 1.12, tilt: 1.15, shape: 'circle', halo: true, pathTint: '#9ff2de', pathOpacity: 0.3, pathStyle: 'dotted' },
      sky: { background: '#020b0a', nebulaTone: 'jade', nebulaOpacity: 1.1, nebulaSpeed: 0.9, starTint: '#c8ffee', starDensity: 1.4, starBrightness: 1.08, shooting: 0.65, twinkle: 1.1, grain: 0.7 },
      motion: { autoOrbit: true, autoSpeed: 0.4, depthBlur: 1.2 },
    }),
  },
  {
    id: 'rose',
    name: 'Rose',
    blurb: 'Soft pink nebula and a rosy star',
    value: makeLook({
      sun: { preset: rose.id, core: rose.core, mid: rose.mid, edge: rose.edge, glow: rose.glow, glowStrength: 1.1 },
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
      sun: { preset: bone.id, core: bone.core, mid: bone.mid, edge: bone.edge, glow: bone.glow, glowStrength: 0.65 },
      orbits: { speed: 0.8, pathTint: '#ffffff', pathOpacity: 0.18, shape: 'square' },
      sky: { background: '#08080a', nebulaTone: 'frost', nebulaOpacity: 0.32, nebulaSpeed: 0.7, starDensity: 0.9, shooting: 0, twinkle: 0.8, grain: 0.55, vignette: 0.9 },
      motion: { depthBlur: 0.9 },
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

/** Turn anything (old saved data, hand-edited JSON) into a safe, complete setting.
 *  Settings that no longer exist are dropped, so looks saved before the cleanup still load. */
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
      liquid: bool(rs.liquid, d.sun.liquid),
    },
    orbits: {
      spread: num(ro.spread, 0.7, 1.5, d.orbits.spread),
      planetSize: num(ro.planetSize, 0.65, 1.4, d.orbits.planetSize),
      tilt: num(ro.tilt, 0.35, 1.6, d.orbits.tilt),
      speed: num(ro.speed, 0, 3, d.orbits.speed),
      pathOpacity: num(ro.pathOpacity, 0, 0.8, d.orbits.pathOpacity),
      pathWidth: num(ro.pathWidth, 0.5, 3, d.orbits.pathWidth),
      pathTint: normalizeHex(ro.pathTint, d.orbits.pathTint),
      pathStyle: oneOf(ro.pathStyle, PATH_STYLES, d.orbits.pathStyle),
      shape: oneOf(ro.shape, SHAPES, d.orbits.shape),
      halo: bool(ro.halo, d.orbits.halo),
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
      grain: num(rk.grain, 0, 1.8, d.sky.grain),
      vignette: num(rk.vignette, 0, 1.5, d.sky.vignette),
    },
    motion: {
      autoOrbit: bool(rm.autoOrbit, d.motion.autoOrbit),
      autoSpeed: num(rm.autoSpeed, 0.1, 2, d.motion.autoSpeed),
      parallax: num(rm.parallax, 0, 2, d.motion.parallax),
      depthBlur: num(rm.depthBlur, 0, 2.5, d.motion.depthBlur),
    },
  };
}

const KEY = 'orbit.customization.v1';

// Each account keeps its own copy in this browser, so two people sharing one do not mix looks.
let scope = '';
let sync: ((patch: { look: Customization }) => void) | null = null;

/** Switches to one account's saved look. `onChange` is called when it should be saved online. */
export function openLooks(accountId: string | null, saved: unknown, onChange: typeof sync) {
  scope = accountId ? `.${accountId}` : '';
  sync = onChange;
  try {
    if (saved) localStorage.setItem(KEY + scope, JSON.stringify(normalizeCustomization(saved)));
  } catch {
    // Storage may be off; the default look is used for this visit.
  }
}

export function readCustomization(): Customization {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY + scope) ?? 'null');
    return raw ? normalizeCustomization(raw) : DEFAULT_CUSTOMIZATION;
  } catch {
    // Private mode or broken storage must never stop the scene from loading.
    return DEFAULT_CUSTOMIZATION;
  }
}

export function saveCustomization(value: Customization) {
  const next = JSON.stringify(value);
  let before: string | null = null;
  try {
    before = localStorage.getItem(KEY + scope);
    localStorage.setItem(KEY + scope, next);
  } catch {
    // ignore: the scene still works for this visit
  }
  if (next !== (before ?? JSON.stringify(DEFAULT_CUSTOMIZATION))) sync?.({ look: value });
}

export function isDefaultCustomization(value: Customization): boolean {
  return JSON.stringify(value) === JSON.stringify(DEFAULT_CUSTOMIZATION);
}

/* ---------- randomizer ---------- */

const BACKGROUNDS = ['#04050b', '#070312', '#020812', '#0a0204', '#050a08', '#0b0410', '#08080a'];
const r2 = (v: number) => Math.round(v * 100) / 100;
const rnd = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const coin = (chance = 0.5) => Math.random() < chance;

/** Build a fresh, always-valid look: new palette, sky, orbit style and motion. */
export function randomizeCustomization(): Customization {
  const pal = pick(SUN_PALETTES);
  const tone = pick(NEBULA_TONES);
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
    liquid: true,
  };
  const pathTint = mixHex(pal.glow, '#ffffff', r2(rnd(0.25, 0.6)));
  const starTint = mixHex(pal.core, '#ffffff', r2(rnd(0.1, 0.6)));
  return {
    sun,
    orbits: {
      spread: r2(rnd(0.95, 1.25)),
      planetSize: r2(rnd(0.92, 1.15)),
      tilt: r2(rnd(0.8, 1.3)),
      speed: r2(rnd(0.65, 1.65)),
      pathOpacity: r2(rnd(0.14, 0.36)),
      pathWidth: r2(rnd(0.8, 1.8)),
      pathTint,
      pathStyle,
      shape,
      halo: coin(0.65),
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
      grain: r2(rnd(0.6, 1.2)),
      vignette: r2(rnd(0.75, 1.15)),
    },
    motion: {
      autoOrbit: coin(0.45),
      autoSpeed: r2(rnd(0.35, 0.85)),
      parallax: r2(rnd(0.75, 1.45)),
      depthBlur: r2(rnd(0.8, 1.25)),
    },
  };
}

/* ---------- CSS output ---------- */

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
    '--sun-shadow': shadow,
    '--glow-k': String(sun.glowStrength),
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
