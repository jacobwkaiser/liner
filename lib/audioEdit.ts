'use client';

/**
 * Client-side audio editing helpers: speed/pitch rendering, a light stem split
 * (bass, drums, vocals, remaining parts) and a 16-bit WAV encoder. Nothing leaves
 * the browser until a saved mix is uploaded as a new version.
 */

export type EditSettings = { speed: number; pitch: number; varispeed: boolean };

export const STEM_DEFS = [
  { id: 'vocals', label: 'Vocals', hint: 'Center voices and leads' },
  { id: 'drums', label: 'Drums', hint: 'Hits, snare and hats' },
  { id: 'bass', label: 'Bass', hint: 'Low end and sub' },
  { id: 'other', label: 'Other', hint: 'Pads, keys and room' },
] as const;

export type StemId = (typeof STEM_DEFS)[number]['id'];

export type StemBuffers = {
  sampleRate: number;
  length: number;
  buffers: Record<StemId, AudioBuffer>;
};

export function clampNum(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/** Speed multiplier for the audio element: speed times the pitch ratio. */
export function effectiveRate(s: EditSettings) {
  return clampNum(s.speed * Math.pow(2, s.pitch / 12), 0.25, 4);
}

export function hasEdit(s: EditSettings) {
  return Math.abs(s.speed - 1) > 0.0005 || s.pitch !== 0;
}

export function editSummary(s: EditSettings) {
  const bits: string[] = [];
  if (Math.abs(s.speed - 1) > 0.0005) {
    bits.push(`${s.varispeed ? 'Varispeed' : 'Speed'} ${s.speed.toFixed(2)}×`);
  }
  if (s.pitch !== 0) bits.push(`pitch ${s.pitch > 0 ? '+' : ''}${s.pitch} st`);
  return bits.join(' · ') || 'Original speed';
}

export async function decodeAudioUrl(url: string): Promise<AudioBuffer> {
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error('Could not load the audio for this track.');
  }
  if (!res.ok) throw new Error('Could not load the audio for this track.');
  const raw = await res.arrayBuffer();
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('This browser cannot decode audio for editing.');
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(raw.slice(0));
  } catch {
    throw new Error('This audio file could not be decoded in the browser.');
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

/* ---------- filters and stem split ---------- */

function biquad(input: Float32Array, sr: number, type: 'lowpass' | 'highpass', freq: number) {
  const w0 = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * 0.70710678);
  let b0: number;
  let b1: number;
  let b2: number;
  if (type === 'lowpass') {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = (1 - cos) / 2;
  } else {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;
  const out = new Float32Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i += 1) {
    const x = input[i];
    const y = nb0 * x + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    out[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
  return out;
}

function filtered(input: Float32Array, sr: number, type: 'lowpass' | 'highpass', freq: number, passes = 2) {
  let cur = input;
  for (let p = 0; p < passes; p += 1) cur = biquad(cur, sr, type, freq);
  return cur;
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Split a decoded track into four rough stems. Summing all four stems at full gain gives the source back. */
export async function splitStems(
  buffer: AudioBuffer,
  onStage?: (stage: string) => void,
): Promise<StemBuffers> {
  if (buffer.duration > 12 * 60) {
    throw new Error('Stem split works for tracks up to 12 minutes long.');
  }
  const sr = buffer.sampleRate;
  const n = buffer.length;
  const L0 = buffer.getChannelData(0);
  const R0 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L0;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const mid = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    L[i] = L0[i];
    R[i] = R0[i];
    mid[i] = (L0[i] + R0[i]) * 0.5;
  }

  onStage?.('Finding voices and lows…');
  await tick();

  const lowMid = filtered(mid, sr, 'lowpass', 160);
  const kick = new Float32Array(n);
  {
    let fast = 0;
    let slow = 0;
    let gain = 0;
    const aF = 1 - Math.exp(-1 / (sr * 0.005));
    const aS = 1 - Math.exp(-1 / (sr * 0.09));
    for (let i = 0; i < n; i += 1) {
      const a = Math.abs(lowMid[i]);
      fast += (a - fast) * aF;
      slow += (a - slow) * aS;
      const raw = Math.max(0, fast - slow * 1.18) / (fast + 0.006);
      const target = Math.min(1, raw * 2.1);
      gain += (target - gain) * (target > gain ? 0.35 : 0.002);
      kick[i] = gain;
    }
  }

  onStage?.('Lifting drums…');
  await tick();

  const highMid = filtered(mid, sr, 'highpass', 1600);
  const perc = new Float32Array(n);
  {
    let fast = 0;
    let slow = 0;
    let gain = 0;
    const aF = 1 - Math.exp(-1 / (sr * 0.003));
    const aS = 1 - Math.exp(-1 / (sr * 0.11));
    for (let i = 0; i < n; i += 1) {
      const a = Math.abs(highMid[i]);
      fast += (a - fast) * aF;
      slow += (a - slow) * aS;
      const raw = Math.max(0, fast - slow * 1.08) / (fast + 0.004);
      const target = Math.min(1, raw * 1.9);
      gain += (target - gain) * (target > gain ? 0.35 : 0.0025);
      perc[i] = gain;
    }
  }

  onStage?.('Mixing the parts…');
  await tick();

  const highL = filtered(L, sr, 'highpass', 150);
  const highR = filtered(R, sr, 'highpass', 150);
  const band = filtered(filtered(mid, sr, 'highpass', 240), sr, 'lowpass', 5200);

  const make = () => new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr });
  const vocals = make();
  const drums = make();
  const bass = make();
  const other = make();
  const vL = vocals.getChannelData(0);
  const vR = vocals.getChannelData(1);
  const dL = drums.getChannelData(0);
  const dR = drums.getChannelData(1);
  const bL = bass.getChannelData(0);
  const bR = bass.getChannelData(1);
  const oL = other.getChannelData(0);
  const oR = other.getChannelData(1);

  for (let i = 0; i < n; i += 1) {
    const k = kick[i];
    const p = perc[i];
    const low = lowMid[i] * (1 - 0.82 * k);
    const drumL = highL[i] * p * 1.25 + lowMid[i] * k * 0.85;
    const drumR = highR[i] * p * 1.25 + lowMid[i] * k * 0.85;
    const vocal = band[i] * (1 - 0.65 * Math.min(1, p + k)) * 1.18;
    bL[i] = low;
    bR[i] = low;
    dL[i] = drumL;
    dR[i] = drumR;
    vL[i] = vocal;
    vR[i] = vocal;
    oL[i] = L[i] - low - drumL - vocal;
    oR[i] = R[i] - low - drumR - vocal;
  }

  onStage?.('Ready');
  return { sampleRate: sr, length: n, buffers: { vocals, drums, bass, other } };
}

export function mixStems(stems: StemBuffers, gains: Record<StemId, number>) {
  const n = stems.length;
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (const def of STEM_DEFS) {
    const g = gains[def.id] ?? 1;
    if (!g) continue;
    const buf = stems.buffers[def.id];
    const l = buf.getChannelData(0);
    const r = buf.getChannelData(1);
    for (let i = 0; i < n; i += 1) {
      left[i] += l[i] * g;
      right[i] += r[i] * g;
    }
  }
  return { left, right };
}

/* ---------- speed, pitch and time stretch ---------- */

function tapeResample(src: Float32Array, factor: number) {
  if (Math.abs(factor - 1) < 0.0005) return src;
  const n = src.length;
  const outLen = Math.max(1, Math.floor(n / factor));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const pos = i * factor;
    const i0 = Math.floor(pos);
    const f = pos - i0;
    const p0 = src[Math.max(0, i0 - 1)];
    const p1 = src[Math.min(n - 1, i0)];
    const p2 = src[Math.min(n - 1, i0 + 1)];
    const p3 = src[Math.min(n - 1, i0 + 2)];
    out[i] =
      p1 +
      0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
  }
  return out;
}

/** Overlap-add time stretch that keeps the pitch. factor > 1 makes the track shorter and faster. */
function stretchPreservePitch(srcL: Float32Array, srcR: Float32Array, factor: number) {
  const n = srcL.length;
  const f = clampNum(factor, 0.5, 2);
  if (Math.abs(f - 1) < 0.0005) return { left: new Float32Array(srcL), right: new Float32Array(srcR) };
  const frame = 2048;
  const hop = 1024;
  const outLen = Math.max(1, Math.floor(n / f));
  const outL = new Float32Array(outLen + frame);
  const outR = new Float32Array(outLen + frame);
  const win = new Float32Array(frame);
  for (let j = 0; j < frame; j += 1) win[j] = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (frame - 1));
  const search = 240;
  const step = 12;
  let prevStart = 0;
  let outPos = 0;
  let k = 0;
  while (outPos < outLen) {
    let start = Math.round(k * hop * f);
    if (k > 0) {
      const ideal = start;
      const natural = prevStart + hop;
      let best = ideal;
      let bestScore = Infinity;
      let found = false;
      if (natural + hop < n) {
        for (let d = -search; d <= search; d += step) {
          const cand = ideal + d;
          if (cand < 0 || cand + frame > n) continue;
          let score = 0;
          for (let j = 0; j < hop; j += 4) {
            const diff = srcL[cand + j] - srcL[natural + j];
            score += diff * diff;
            if (score >= bestScore) break;
          }
          if (score < bestScore) {
            bestScore = score;
            best = cand;
            found = true;
          }
        }
      }
      if (!found) best = Math.min(Math.max(0, ideal), Math.max(0, n - frame));
      start = best;
    }
    start = Math.min(Math.max(0, start), Math.max(0, n - 1));
    const avail = Math.min(frame, n - start);
    for (let j = 0; j < avail; j += 1) {
      const w = win[j];
      outL[outPos + j] += srcL[start + j] * w;
      outR[outPos + j] += srcR[start + j] * w;
    }
    prevStart = start;
    outPos += hop;
    k += 1;
  }
  return { left: outL.slice(0, outLen), right: outR.slice(0, outLen) };
}

function peaksFromChannels(left: Float32Array, right: Float32Array, bars = 96) {
  const raw: number[] = [];
  const block = Math.max(1, Math.floor(left.length / bars));
  const step = Math.max(1, Math.floor(block / 1600));
  for (let i = 0; i < bars; i += 1) {
    const start = i * block;
    const end = Math.min(left.length, start + block);
    if (start >= left.length) {
      raw.push(0);
      continue;
    }
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += step) {
      const v = (left[j] + right[j]) * 0.5;
      sum += v * v;
      count += 1;
    }
    raw.push(Math.sqrt(sum / Math.max(1, count)));
  }
  const max = Math.max(...raw, 1e-6);
  return raw.map((v) => Number(Math.min(1, Math.max(0.07, Math.sqrt(v / max) * 0.94 + 0.04)).toFixed(3)));
}

function encodeWav(left: Float32Array, right: Float32Array, sampleRate: number) {
  const n = left.length;
  const bytes = 44 + n * 4;
  const ab = new ArrayBuffer(bytes);
  const dv = new DataView(ab);
  const writeStr = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) dv.setUint8(offset + i, text.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  dv.setUint32(4, bytes - 8, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 2, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 4, true);
  dv.setUint16(32, 4, true);
  dv.setUint16(34, 16, true);
  writeStr(36, 'data');
  dv.setUint32(40, n * 4, true);
  let off = 44;
  for (let i = 0; i < n; i += 1) {
    const l = clampNum(left[i], -1, 1);
    const r = clampNum(right[i], -1, 1);
    dv.setInt16(off, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    dv.setInt16(off + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    off += 4;
  }
  return new Blob([ab], { type: 'audio/wav' });
}

/** Render stereo channels through the chosen speed and pitch settings into a WAV file. */
export async function renderEdit(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  settings: EditSettings,
) {
  const tape = settings.pitch !== 0 || settings.varispeed;
  const factor = effectiveRate(settings);
  let outL: Float32Array;
  let outR: Float32Array;
  if (!hasEdit(settings)) {
    outL = left;
    outR = right;
  } else if (tape) {
    await tick();
    outL = tapeResample(left, factor);
    outR = tapeResample(right, factor);
  } else {
    await tick();
    const res = stretchPreservePitch(left, right, settings.speed);
    outL = res.left;
    outR = res.right;
  }
  const peaks = peaksFromChannels(outL, outR);
  const blob = encodeWav(outL, outR, sampleRate);
  return { blob, duration: outL.length / sampleRate, peaks };
}

/** Render the current version of a track with the player's varispeed settings. */
export async function renderTrackEdit(url: string, settings: EditSettings) {
  const buffer = await decodeAudioUrl(url);
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
  const rendered = await renderEdit(left, right, buffer.sampleRate, settings);
  return { ...rendered, size: rendered.blob.size };
}
