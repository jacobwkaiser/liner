'use client';

import { RotateCcw, Shuffle, X } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import {
  DEFAULT_CUSTOMIZATION,
  NEBULA_TONES,
  SCENE_PRESETS,
  SUN_PALETTES,
  isDefaultCustomization,
  mixHex,
  randomizeCustomization,
  type Customization,
  type SkySettings,
} from '@/lib/customize';
import { cn } from '@/lib/format';
import { Switch } from '../Switch';

type Props = {
  value: Customization;
  onChange: (next: Customization) => void;
  onClose: () => void;
};

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="cz-group">
      <div className="cz-group-head">
        <h3>{label}</h3>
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

const nebulaRgb = (id: string, i: number) => `rgb(${(NEBULA_TONES.find((t) => t.id === id) ?? NEBULA_TONES[0]).colors[i].join(',')})`;

/** Six ready-made scenes and six controls. Kept small on purpose. */
export function CustomizePanel({ value, onChange, onClose }: Props) {
  const setSky = (patch: Partial<SkySettings>) => onChange({ ...value, sky: { ...value.sky, ...patch } });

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
            <p>Changes show right away and are saved for you.</p>
          </div>
          <button type="button" className="glass glass-round cz-close" onClick={onClose} aria-label="Close customization">
            <X size={17} />
          </button>
        </header>

        <div className="cz-scroll">
          <section className="cz-presets" aria-label="Scenes">
            <div className="cz-group-head">
              <h3>Scenes</h3>
            </div>
            <div className="cz-preset-grid">
              {SCENE_PRESETS.map((preset) => {
                // Scenes change the look, not whether the sun moves with your music.
                const p = { ...preset.value, sun: { ...preset.value.sun, liquid: value.sun.liquid } };
                const on = JSON.stringify(p) === JSON.stringify(value);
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
                          '--pn1': nebulaRgb(p.sky.nebulaTone, 0),
                          '--pn2': nebulaRgb(p.sky.nebulaTone, 1),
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

          <Group label="Sun">
            <div className="cz-switch">
              <span>
                <span className="cz-label">Liquid sun</span>
                <small>{value.sun.liquid ? 'Metal that moves with your music' : 'Plain sun, with a waveform orbit'}</small>
              </span>
              <Switch
                label="Liquid sun"
                checked={value.sun.liquid}
                onToggle={() => onChange({ ...value, sun: { ...value.sun, liquid: !value.sun.liquid } })}
              />
            </div>
            <div className="cz-swatches">
              {SUN_PALETTES.map(({ id, name, core, mid, edge, glow }) => (
                <button
                  key={id}
                  type="button"
                  className={cn('cz-swatch', value.sun.preset === id && 'is-active')}
                  onClick={() => onChange({ ...value, sun: { ...value.sun, preset: id, core, mid, edge, glow } })}
                  aria-label={`${name} sun`}
                  aria-pressed={value.sun.preset === id}
                  title={name}
                >
                  <i
                    style={{
                      background: `radial-gradient(circle at 35% 30%, ${mixHex(core, '#ffffff', 0.35)} 0%, ${core} 22%, ${mid} 58%, ${edge} 100%)`,
                      boxShadow: `0 0 14px 2px ${glow}88, inset -3px -4px 7px rgba(0, 0, 0, 0.28)`,
                    }}
                  />
                </button>
              ))}
            </div>
            <Slider
              label="Size"
              value={value.sun.size}
              min={0.55}
              max={1.6}
              step={0.01}
              display={`${Math.round(value.sun.size * 100)}%`}
              onChange={(size) => onChange({ ...value, sun: { ...value.sun, size } })}
            />
            <Slider
              label="Orbit speed"
              value={value.orbits.speed}
              min={0}
              max={3}
              step={0.05}
              display={value.orbits.speed === 0 ? 'Paused' : `${value.orbits.speed.toFixed(2)}×`}
              onChange={(speed) => onChange({ ...value, orbits: { ...value.orbits, speed } })}
            />
          </Group>

          <Group label="Sky">
            <div className="cz-swatches">
              {NEBULA_TONES.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  className={cn('cz-swatch', value.sky.nebulaTone === id && 'is-active')}
                  onClick={() => setSky({ nebulaTone: id })}
                  aria-label={`${name} nebula`}
                  aria-pressed={value.sky.nebulaTone === id}
                  title={name}
                >
                  <i
                    style={{
                      background: `radial-gradient(circle at 30% 32%, ${nebulaRgb(id, 0)} 0%, transparent 62%), radial-gradient(circle at 72% 68%, ${nebulaRgb(id, 1)} 0%, transparent 64%), radial-gradient(circle at 58% 90%, ${nebulaRgb(id, 2)} 0%, transparent 58%), #06060d`,
                    }}
                  />
                </button>
              ))}
            </div>
            <Slider
              label="Stars"
              value={value.sky.starDensity}
              min={0.2}
              max={2}
              step={0.05}
              display={`${Math.round(value.sky.starDensity * 100)}%`}
              onChange={(starDensity) => setSky({ starDensity })}
            />
            <Slider
              label="Scan lines"
              value={value.sky.grain}
              min={0}
              max={1.8}
              step={0.05}
              display={value.sky.grain === 0 ? 'Clean' : `${Math.round(value.sky.grain * 100)}%`}
              onChange={(grain) => setSky({ grain })}
            />
          </Group>
        </div>

        <footer className="cz-foot">
          <button type="button" className="cz-random" onClick={() => {
              const next = randomizeCustomization();
              onChange({ ...next, sun: { ...next.sun, liquid: value.sun.liquid } });
            }}>
            <Shuffle size={15} />
            Surprise me
          </button>
          <button
            type="button"
            className="cz-reset"
            onClick={() => onChange(DEFAULT_CUSTOMIZATION)}
            disabled={isDefaultCustomization(value)}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </footer>
      </aside>
    </div>
  );
}
