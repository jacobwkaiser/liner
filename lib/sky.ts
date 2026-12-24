/**
 * The sky behind every page. An account can have its own colours and stars, picked in the full
 * version of orbit. This version shows them but never changes them.
 */

type Rgb = [number, number, number];

export type SkySettings = {
  background: string;
  nebulaTone: string;
  nebulaOpacity: number;
  nebulaSpeed: number;
  starDensity: number;
  starBrightness: number;
  starTint: string;
  twinkle: number;
  shooting: number;
  grain: number;
  vignette: number;
  /** How far the sky shifts as the mouse moves. */
  parallax: number;
};

export const NEBULA_TONES: Record<string, Rgb[]> = {
  dream: [[112, 56, 255], [22, 100, 255], [240, 44, 140], [30, 190, 230], [80, 36, 200]],
  ember: [[255, 84, 28], [255, 38, 84], [255, 158, 44], [140, 22, 60], [255, 90, 20]],
  lagoon: [[20, 180, 200], [16, 96, 255], [40, 220, 180], [10, 60, 160], [30, 140, 220]],
  orchid: [[230, 70, 220], [120, 50, 255], [255, 110, 170], [70, 30, 180], [200, 40, 160]],
  jade: [[30, 200, 120], [18, 120, 90], [90, 230, 180], [10, 70, 90], [140, 230, 80]],
  frost: [[200, 220, 255], [120, 150, 210], [230, 240, 255], [80, 100, 160], [170, 185, 230]],
  gilded: [[255, 190, 70], [255, 120, 40], [255, 230, 150], [120, 70, 20], [255, 160, 80]],
  twilight: [[90, 70, 255], [230, 70, 200], [70, 200, 255], [40, 30, 130], [160, 80, 255]],
  nova: [[255, 110, 190], [60, 200, 255], [255, 225, 110], [150, 60, 255], [255, 140, 80]],
};

export const DEFAULT_SKY: SkySettings = {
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
  parallax: 1,
};

const record = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;

/** The sky from an account's saved look. Anything missing or odd falls back to the usual sky. */
export function readSky(look: unknown): SkySettings {
  const saved = record(record(look).sky);
  const num = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  const hex = (value: unknown, fallback: string) =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
  const d = DEFAULT_SKY;
  return {
    background: hex(saved.background, d.background),
    nebulaTone: typeof saved.nebulaTone === 'string' && Object.hasOwn(NEBULA_TONES, saved.nebulaTone) ? saved.nebulaTone : d.nebulaTone,
    nebulaOpacity: num(saved.nebulaOpacity, 0, 1.5, d.nebulaOpacity),
    nebulaSpeed: num(saved.nebulaSpeed, 0.2, 3, d.nebulaSpeed),
    starDensity: num(saved.starDensity, 0.2, 2, d.starDensity),
    starBrightness: num(saved.starBrightness, 0.3, 1.8, d.starBrightness),
    starTint: hex(saved.starTint, d.starTint),
    twinkle: num(saved.twinkle, 0, 1.5, d.twinkle),
    shooting: num(saved.shooting, 0, 1, d.shooting),
    grain: num(saved.grain, 0, 1.8, d.grain),
    vignette: num(saved.vignette, 0, 1.5, d.vignette),
    parallax: num(record(record(look).motion).parallax, 0, 2, d.parallax),
  };
}
