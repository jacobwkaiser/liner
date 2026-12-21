'use client';

import { Bookmark, Gauge, Orbit, RotateCcw, Shuffle, Sparkles, Sun, X } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  DEFAULT_CUSTOMIZATION,
  MAX_SAVED_THEMES,
  NEBULA_TONES,
  SCENE_PRESETS,
  SUN_PALETTES,
  isDefaultCustomization,
  mixHex,
  nextThemeName,
  randomizeCustomization,
  readSavedThemes,
  saveSavedThemes,
  type SavedTheme,
  type CoverShape,
  type Customization,
  type MotionSettings,
  type OrbitSettings,
  type PathStyle,
  type SkySettings,
  type SunPalette,
  type SunSettings,
} from '@/lib/customize';
import { cn } from '@/lib/format';

type Props = {
  value: Customization;
  onChange: (next: Customization) => void;
  onClose: () => void;
};

type TabId = 'star' | 'orbits' | 'sky' | 'motion';

const TABS: { id: TabId; label: string; icon: typeof Sun }[] = [
  { id: 'star', label: 'Star', icon: Sun },
  { id: 'orbits', label: 'Orbits', icon: Orbit },
  { id: 'sky', label: 'Sky', icon: Sparkles },
  { id: 'motion', label: 'Camera', icon: Gauge },
];

/* ---------- small controls ---------- */

function Group({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section className="cz-group">
      <div className="cz-group-head">
        <h3>{label}</h3>
        {hint ? <p>{hint}</p> : null}
      </div>
      <div className="cz-stack">{children}</div>
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  return (
    <label className="cz-slider">
      <span className="cz-row">
        <span className="cz-label">{label}</span>
        <span className="cz-value">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${pct.toFixed(2)}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="cz-toggle" onClick={() => onChange(!checked)}>
      <span className="cz-toggle-copy">
        <span className="cz-label">{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
      <span className={cn('cz-switch', checked && 'is-on')} aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="cz-field">
      <span className="cz-label">{label}</span>
      <div className="cz-seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={cn(o.value === value && 'is-active')}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="cz-color">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />
      <span>
        <span className="cz-color-name">{label}</span>
        <span className="cz-color-hex">{value.toUpperCase()}</span>
      </span>
    </label>
  );
}

const orbStyle = (p: SunPalette): CSSProperties => ({
  background: `radial-gradient(circle at 35% 30%, ${mixHex(p.core, '#ffffff', 0.35)} 0%, ${p.core} 22%, ${p.mid} 58%, ${p.edge} 100%)`,
  boxShadow: `0 0 14px 2px ${p.glow}88, inset -3px -4px 7px rgba(0, 0, 0, 0.28)`,
});

/* ---------- tabs ---------- */

function StarTab({ value, onChange }: { value: Customization; onChange: (next: Customization) => void }) {
  const set = (patch: Partial<SunSettings>) => onChange({ ...value, sun: { ...value.sun, ...patch } });
  const pick = (p: SunPalette) => set({ preset: p.id, core: p.core, mid: p.mid, edge: p.edge, glow: p.glow });
  const color = (key: 'core' | 'mid' | 'edge' | 'glow', hex: string) =>
    onChange({ ...value, sun: { ...value.sun, preset: 'custom', [key]: hex } });

  return (
    <>
      <Group label="Finish" hint="Pick a mood, then fine-tune the colours.">
        <div className="cz-swatches">
          {SUN_PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={cn('cz-swatch', value.sun.preset === p.id && 'is-active')}
              onClick={() => pick(p)}
              aria-label={`${p.name} sun`}
              aria-pressed={value.sun.preset === p.id}
              title={p.name}
            >
              <i style={orbStyle(p)} />
            </button>
          ))}
        </div>
        <div className="cz-colors">
          <ColorField label="Core" value={value.sun.core} onChange={(v) => color('core', v)} />
          <ColorField label="Middle" value={value.sun.mid} onChange={(v) => color('mid', v)} />
          <ColorField label="Edge" value={value.sun.edge} onChange={(v) => color('edge', v)} />
          <ColorField label="Glow" value={value.sun.glow} onChange={(v) => color('glow', v)} />
        </div>
      </Group>

      <Group label="Presence">
        <Slider
          label="Size"
          value={value.sun.size}
          min={0.55}
          max={1.6}
          step={0.01}
          display={`${Math.round(value.sun.size * 100)}%`}
          onChange={(v) => set({ size: v })}
        />
        <Slider
          label="Glow strength"
          value={value.sun.glowStrength}
          min={0}
          max={2}
          step={0.05}
          display={value.sun.glowStrength === 0 ? 'Off' : `${Math.round(value.sun.glowStrength * 100)}%`}
          onChange={(v) => set({ glowStrength: v })}
        />
        <Slider
          label="Surface motion"
          value={value.sun.churn}
          min={0}
          max={2.5}
          step={0.05}
          display={value.sun.churn === 0 ? 'Still' : `${value.sun.churn.toFixed(2)}×`}
          onChange={(v) => set({ churn: v })}
        />
        <Slider
          label="Corona pulse"
          value={value.sun.pulse}
          min={0}
          max={2.5}
          step={0.05}
          display={value.sun.pulse === 0 ? 'Still' : `${value.sun.pulse.toFixed(2)}×`}
          onChange={(v) => set({ pulse: v })}
        />
      </Group>

      <Group label="Surface" hint="Give your star continents, seas, weather and craters.">
        <Slider
          label="Land"
          value={value.sun.land}
          min={0}
          max={1}
          step={0.01}
          display={value.sun.land === 0 ? 'None' : `${Math.round(value.sun.land * 100)}%`}
          onChange={(v) => set({ land: v })}
        />
        {value.sun.land > 0 && (
          <div className="cz-colors cz-colors-wide">
            <ColorField label="Land colour" value={value.sun.landColor} onChange={(v) => set({ landColor: v })} />
          </div>
        )}
        <Slider
          label="Water"
          value={value.sun.water}
          min={0}
          max={1}
          step={0.01}
          display={value.sun.water === 0 ? 'None' : `${Math.round(value.sun.water * 100)}%`}
          onChange={(v) => set({ water: v })}
        />
        {value.sun.water > 0 && (
          <div className="cz-colors cz-colors-wide">
            <ColorField label="Water colour" value={value.sun.waterColor} onChange={(v) => set({ waterColor: v })} />
          </div>
        )}
        <Slider
          label="Clouds"
          value={value.sun.clouds}
          min={0}
          max={1}
          step={0.01}
          display={value.sun.clouds === 0 ? 'None' : `${Math.round(value.sun.clouds * 100)}%`}
          onChange={(v) => set({ clouds: v })}
        />
        <Slider
          label="Storms"
          value={value.sun.storm}
          min={0}
          max={1}
          step={0.01}
          display={value.sun.storm === 0 ? 'None' : `${Math.round(value.sun.storm * 100)}%`}
          onChange={(v) => set({ storm: v })}
        />
        <Slider
          label="Craters"
          value={value.sun.craters}
          min={0}
          max={1}
          step={0.01}
          display={value.sun.craters === 0 ? 'None' : `${Math.round(value.sun.craters * 100)}%`}
          onChange={(v) => set({ craters: v })}
        />
      </Group>

      <Group label="Style">
        <Toggle label="Halo rings" hint="Layered tilted rings around your star" checked={value.sun.rings} onChange={(v) => set({ rings: v })} />
        <Toggle label="Light rays" hint="Layered slow sunbeams behind the star" checked={value.sun.rays} onChange={(v) => set({ rays: v })} />
        <Toggle label="Orbiting moon" hint="A cratered moon circles your star" checked={value.sun.moon} onChange={(v) => set({ moon: v })} />
      </Group>
    </>
  );
}

function OrbitsTab({ value, onChange }: { value: Customization; onChange: (next: Customization) => void }) {
  const set = (patch: Partial<OrbitSettings>) => onChange({ ...value, orbits: { ...value.orbits, ...patch } });
  return (
    <>
      <Group label="Shape of the system">
        <Slider
          label="Orbit spread"
          value={value.orbits.spread}
          min={0.7}
          max={1.5}
          step={0.01}
          display={`${Math.round(value.orbits.spread * 100)}%`}
          onChange={(v) => set({ spread: v })}
        />
        <Slider
          label="Planet size"
          value={value.orbits.planetSize}
          min={0.65}
          max={1.4}
          step={0.01}
          display={`${Math.round(value.orbits.planetSize * 100)}%`}
          onChange={(v) => set({ planetSize: v })}
        />
        <Slider
          label="Orbit tilt"
          value={value.orbits.tilt}
          min={0.35}
          max={1.6}
          step={0.01}
          display={`${Math.round(value.orbits.tilt * 100)}%`}
          onChange={(v) => set({ tilt: v })}
        />
        <Slider
          label="Orbit speed"
          value={value.orbits.speed}
          min={0}
          max={3}
          step={0.05}
          display={value.orbits.speed === 0 ? 'Paused' : `${value.orbits.speed.toFixed(2)}×`}
          onChange={(v) => set({ speed: v })}
        />
      </Group>

      <Group label="Planets">
        <Segmented<CoverShape>
          label="Cover shape"
          value={value.orbits.shape}
          options={[
            { value: 'square', label: 'Square' },
            { value: 'rounded', label: 'Rounded' },
            { value: 'circle', label: 'Circle' },
          ]}
          onChange={(v) => set({ shape: v })}
        />
        <Toggle label="Halo glow" hint="Colour the light around each planet" checked={value.orbits.halo} onChange={(v) => set({ halo: v })} />
        <Toggle label="Titles" hint="Show track names and orbit labels" checked={value.orbits.labels} onChange={(v) => set({ labels: v })} />
      </Group>

      <Group label="Orbit paths">
        <Segmented<PathStyle>
          label="Line style"
          value={value.orbits.pathStyle}
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'dashed', label: 'Dashed' },
            { value: 'dotted', label: 'Dotted' },
          ]}
          onChange={(v) => set({ pathStyle: v })}
        />
        <div className="cz-colors cz-colors-wide">
          <ColorField label="Line colour" value={value.orbits.pathTint} onChange={(v) => set({ pathTint: v })} />
        </div>
        <Slider
          label="Line brightness"
          value={value.orbits.pathOpacity}
          min={0}
          max={0.8}
          step={0.01}
          display={value.orbits.pathOpacity === 0 ? 'Hidden' : `${Math.round((value.orbits.pathOpacity / 0.8) * 100)}%`}
          onChange={(v) => set({ pathOpacity: v })}
        />
        <Slider
          label="Line weight"
          value={value.orbits.pathWidth}
          min={0.5}
          max={3}
          step={0.1}
          display={`${value.orbits.pathWidth.toFixed(1)} px`}
          onChange={(v) => set({ pathWidth: v })}
        />
      </Group>
    </>
  );
}

function SkyTab({ value, onChange }: { value: Customization; onChange: (next: Customization) => void }) {
  const set = (patch: Partial<SkySettings>) => onChange({ ...value, sky: { ...value.sky, ...patch } });
  return (
    <>
      <Group label="Space" hint="The deep colour behind everything.">
        <div className="cz-colors cz-colors-wide">
          <ColorField label="Deep space" value={value.sky.background} onChange={(v) => set({ background: v })} />
        </div>
      </Group>

      <Group label="Nebula">
        <div className="cz-swatches">
          {NEBULA_TONES.map((tone) => {
            const c = tone.colors;
            const style: CSSProperties = {
              background: `radial-gradient(circle at 30% 32%, rgb(${c[0].join(',')}) 0%, transparent 62%), radial-gradient(circle at 72% 68%, rgb(${c[1].join(',')}) 0%, transparent 64%), radial-gradient(circle at 58% 90%, rgb(${c[2].join(',')}) 0%, transparent 58%), #06060d`,
            };
            const on = value.sky.nebulaTone === tone.id;
            return (
              <button
                key={tone.id}
                type="button"
                className={cn('cz-swatch', on && 'is-active')}
                onClick={() => set({ nebulaTone: tone.id })}
                aria-label={`${tone.name} nebula`}
                aria-pressed={on}
                title={tone.name}
              >
                <i style={style} />
              </button>
            );
          })}
        </div>
        <Slider
          label="Cloud density"
          value={value.sky.nebulaOpacity}
          min={0}
          max={1.5}
          step={0.02}
          display={value.sky.nebulaOpacity === 0 ? 'Off' : `${Math.round((value.sky.nebulaOpacity / 1.5) * 100)}%`}
          onChange={(v) => set({ nebulaOpacity: v })}
        />
        <Slider
          label="Cloud drift"
          value={value.sky.nebulaSpeed}
          min={0.2}
          max={3}
          step={0.05}
          display={`${value.sky.nebulaSpeed.toFixed(2)}×`}
          onChange={(v) => set({ nebulaSpeed: v })}
        />
      </Group>

      <Group label="Stars">
        <div className="cz-colors cz-colors-wide">
          <ColorField label="Star tint" value={value.sky.starTint} onChange={(v) => set({ starTint: v })} />
        </div>
        <Slider
          label="Star count"
          value={value.sky.starDensity}
          min={0.2}
          max={2}
          step={0.05}
          display={`${Math.round(value.sky.starDensity * 100)}%`}
          onChange={(v) => set({ starDensity: v })}
        />
        <Slider
          label="Star brightness"
          value={value.sky.starBrightness}
          min={0.3}
          max={1.8}
          step={0.05}
          display={`${Math.round(value.sky.starBrightness * 100)}%`}
          onChange={(v) => set({ starBrightness: v })}
        />
        <Slider
          label="Twinkle"
          value={value.sky.twinkle}
          min={0}
          max={1.5}
          step={0.05}
          display={value.sky.twinkle === 0 ? 'Steady' : `${Math.round(value.sky.twinkle * 100)}%`}
          onChange={(v) => set({ twinkle: v })}
        />
        <Slider
          label="Shooting stars"
          value={value.sky.shooting}
          min={0}
          max={1}
          step={0.05}
          display={value.sky.shooting === 0 ? 'Off' : value.sky.shooting < 0.35 ? 'Rare' : value.sky.shooting < 0.7 ? 'Often' : 'Storm'}
          onChange={(v) => set({ shooting: v })}
        />
      </Group>

      <Group label="Film">
        <Slider
          label="Grain"
          value={value.sky.grain}
          min={0}
          max={1.8}
          step={0.05}
          display={value.sky.grain === 0 ? 'Clean' : `${Math.round(value.sky.grain * 100)}%`}
          onChange={(v) => set({ grain: v })}
        />
        <Slider
          label="Vignette"
          value={value.sky.vignette}
          min={0}
          max={1.5}
          step={0.05}
          display={`${Math.round(value.sky.vignette * 100)}%`}
          onChange={(v) => set({ vignette: v })}
        />
      </Group>
    </>
  );
}

function CameraTab({ value, onChange }: { value: Customization; onChange: (next: Customization) => void }) {
  const set = (patch: Partial<MotionSettings>) => onChange({ ...value, motion: { ...value.motion, ...patch } });
  return (
    <>
      <Group label="Camera">
        <Toggle
          label="Auto orbit"
          hint="Let the camera circle your system when idle"
          checked={value.motion.autoOrbit}
          onChange={(v) => set({ autoOrbit: v })}
        />
        <Slider
          label="Drift speed"
          value={value.motion.autoSpeed}
          min={0.1}
          max={2}
          step={0.05}
          display={`${value.motion.autoSpeed.toFixed(2)}×`}
          onChange={(v) => set({ autoSpeed: v })}
        />
        <Slider
          label="Drag sensitivity"
          value={value.motion.sensitivity}
          min={0.4}
          max={2}
          step={0.05}
          display={`${value.motion.sensitivity.toFixed(2)}×`}
          onChange={(v) => set({ sensitivity: v })}
        />
      </Group>

      <Group label="Depth">
        <Slider
          label="Parallax"
          value={value.motion.parallax}
          min={0}
          max={2}
          step={0.05}
          display={value.motion.parallax === 0 ? 'Flat' : `${Math.round(value.motion.parallax * 100)}%`}
          onChange={(v) => set({ parallax: v })}
        />
        <Slider
          label="Depth blur"
          value={value.motion.depthBlur}
          min={0}
          max={2.5}
          step={0.05}
          display={value.motion.depthBlur === 0 ? 'Sharp' : `${Math.round(value.motion.depthBlur * 100)}%`}
          onChange={(v) => set({ depthBlur: v })}
        />
      </Group>
    </>
  );
}

/* ---------- panel ---------- */

export function CustomizePanel({ value, onChange, onClose }: Props) {
  const [tab, setTab] = useState<TabId>('star');
  const [themes, setThemes] = useState<SavedTheme[]>(() => readSavedThemes());
  const [themeName, setThemeName] = useState('');
  const untouched = isDefaultCustomization(value);
  const isPreset = (presetValue: Customization) => JSON.stringify(presetValue) === JSON.stringify(value);
  const full = themes.length >= MAX_SAVED_THEMES;

  const saveTheme = () => {
    if (full) return;
    const name = themeName.trim().slice(0, 28) || nextThemeName(themes);
    const snapshot = JSON.parse(JSON.stringify(value)) as Customization;
    const next: SavedTheme[] = [
      { id: `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name, value: snapshot },
      ...themes,
    ].slice(0, MAX_SAVED_THEMES);
    setThemes(next);
    saveSavedThemes(next);
    setThemeName('');
  };

  const removeTheme = (id: string) => {
    const next = themes.filter((t) => t.id !== id);
    setThemes(next);
    saveSavedThemes(next);
  };

  const useTheme = (theme: SavedTheme) => {
    onChange(JSON.parse(JSON.stringify(theme.value)) as Customization);
  };

  return (
    <div
      className="customize-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="customize-panel" role="dialog" aria-modal="true" aria-label="Customize your system">
        <header className="cz-head">
          <div>
            <h2>Make it yours</h2>
            <p>Only your system changes. Friends keep their own looks. Saved in this browser.</p>
          </div>
          <button type="button" className="glass glass-round cz-close" onClick={onClose} aria-label="Close customization">
            <X size={17} />
          </button>
        </header>

        <div className="cz-scroll">
          <section className="cz-presets" aria-label="Scene presets">
            <div className="cz-group-head">
              <h3>Scenes</h3>
            </div>
            <div className="cz-preset-grid">
              {SCENE_PRESETS.map((preset) => {
                const p = preset.value;
                const on = isPreset(p);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={cn('cz-preset', on && 'is-active')}
                    onClick={() => onChange(p)}
                    aria-pressed={on}
                    title={preset.blurb}
                  >
                    <span
                      className="cz-preset-art"
                      style={
                        {
                          '--pa': p.sun.glow,
                          '--pb': p.sun.mid,
                          '--pc': p.sun.edge,
                          '--pbg': p.sky.background,
                          '--pn1': `rgb(${NEBULA_TONES.find((t) => t.id === p.sky.nebulaTone)?.colors[0].join(',') ?? '112,56,255'})`,
                          '--pn2': `rgb(${NEBULA_TONES.find((t) => t.id === p.sky.nebulaTone)?.colors[1].join(',') ?? '22,100,255'})`,
                        } as CSSProperties
                      }
                    >
                      <i className="cz-preset-star cs1" />
                      <i className="cz-preset-star cs2" />
                      <i className="cz-preset-star cs3" />
                      <i className="cz-preset-orbit" data-style={p.orbits.pathStyle} />
                      <i className="cz-preset-planet cp1" style={{ backgroundImage: `linear-gradient(135deg, ${p.sun.mid}, ${p.sun.edge})` }} />
                      <i className="cz-preset-planet cp2" style={{ backgroundImage: `linear-gradient(135deg, ${mixHex(p.sky.background, '#ffffff', 0.4)}, ${p.sun.glow})` }} />
                      <i className="cz-preset-sun" />
                    </span>
                    <span className="cz-preset-name">{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="cz-themes" aria-label="Saved themes">
            <div className="cz-group-head">
              <h3>My themes</h3>
              {themes.length > 0 ? <p>Tap a saved theme to switch to it.</p> : null}
            </div>
            <div className="cz-theme-save">
              <input
                type="text"
                className="cz-theme-input"
                placeholder={nextThemeName(themes)}
                value={themeName}
                maxLength={28}
                aria-label="Theme name"
                onChange={(e) => setThemeName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveTheme();
                }}
              />
              <button
                type="button"
                className="cz-theme-save-btn"
                onClick={saveTheme}
                disabled={full}
                title={full ? `You can keep up to ${MAX_SAVED_THEMES} saved themes` : 'Save this look as a theme'}
              >
                <Bookmark size={14} />
                Save theme
              </button>
            </div>
            {themes.length > 0 ? (
              <div className="cz-theme-list">
                {themes.map((t) => {
                  const active = JSON.stringify(t.value) === JSON.stringify(value);
                  return (
                    <span key={t.id} className={cn('cz-theme-chip', active && 'is-active')}>
                      <button
                        type="button"
                        className="cz-theme-pick"
                        onClick={() => useTheme(t)}
                        aria-pressed={active}
                        title={`Use ${t.name}`}
                      >
                        <i
                          style={{
                            background: `radial-gradient(circle at 35% 30%, ${mixHex(t.value.sun.core, '#ffffff', 0.35)} 0%, ${t.value.sun.core} 22%, ${t.value.sun.mid} 58%, ${t.value.sun.edge} 100%)`,
                          }}
                        />
                        <span>{t.name}</span>
                      </button>
                      <button
                        type="button"
                        className="cz-theme-del"
                        onClick={() => removeTheme(t.id)}
                        aria-label={`Delete ${t.name}`}
                        title="Delete theme"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="cz-theme-empty">Save a look you like, then jump back to it anytime.</p>
            )}
          </section>

          <div className="cz-tabs" role="tablist" aria-label="Customization sections">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={cn(tab === t.id && 'is-active')}
                  onClick={() => setTab(t.id)}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="cz-tab-body" role="tabpanel" key={tab}>
            {tab === 'star' && <StarTab value={value} onChange={onChange} />}
            {tab === 'orbits' && <OrbitsTab value={value} onChange={onChange} />}
            {tab === 'sky' && <SkyTab value={value} onChange={onChange} />}
            {tab === 'motion' && <CameraTab value={value} onChange={onChange} />}
          </div>
        </div>

        <footer className="cz-foot">
          <button type="button" className="cz-random" onClick={() => onChange(randomizeCustomization())}>
            <Shuffle size={15} />
            Surprise me
          </button>
          <button
            type="button"
            className="cz-reset"
            onClick={() => onChange(DEFAULT_CUSTOMIZATION)}
            disabled={untouched}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </footer>
      </aside>
    </div>
  );
}
