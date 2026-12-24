/**
 * The bass of a song, moment by moment, so the song you hear can move with it. The song is studied on its
 * own, apart from the player, so nothing here can interrupt or change what you hear.
 */

const RATE = 22050;
const SIZE = 1024;
const HOP = SIZE / 2;
/** Longer or heavier songs move with their saved waveform instead. */
const MAX_SECONDS = 15 * 60;
const MAX_BYTES = 90 * 1024 * 1024;

/** How strong the bass is at each moment, 0 to 1. */
export type SongSound = Float32Array;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** An in-place fast Fourier transform. */
export function makeFft(SIZE: number) {
  const bits = Math.log2(SIZE);
  const order = Uint16Array.from({ length: SIZE }, (_, i) => {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    return r;
  });
  const cos = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
  const sin = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));
  return (re: Float32Array, im: Float32Array) => {
    for (let i = 0; i < SIZE; i++) {
      const j = order[i];
      if (j > i) {
        const t = re[i];
        re[i] = re[j];
        re[j] = t;
      }
    }
    for (let half = 1; half < SIZE; half *= 2) {
      const step = SIZE / (half * 2);
      for (let start = 0; start < SIZE; start += half * 2) {
        for (let k = 0; k < half; k++) {
          const a = start + k;
          const b = a + half;
          const c = cos[k * step];
          const s = sin[k * step];
          const x = re[b] * c + im[b] * s;
          const y = im[b] * c - re[b] * s;
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
      }
    }
  };
}

/** Fetches a song and unpacks it, apart from the player. Null when it is too big to study. */
export async function unpack(url: string, signal: AbortSignal): Promise<AudioBuffer | null> {
  // The player may have left a copy in the browser that this page is not allowed to read, so ask again if so.
  const res = await fetch(url, { signal }).catch(() => fetch(url, { signal, cache: 'reload' }));
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) {
    void res.body?.cancel();
    return null;
  }
  const file = await res.arrayBuffer();
  if (signal.aborted) return null;
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
  return signal.aborted ? null : audio;
}

async function study(url: string, signal: AbortSignal): Promise<SongSound | null> {
  const audio = await unpack(url, signal);
  if (!audio) return null;

  const left = audio.getChannelData(0);
  const right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : left;
  const count = Math.max(0, Math.floor((left.length - SIZE) / HOP));
  const moments = new Float32Array(count);
  const fft = makeFft(SIZE);
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  const smooth = new Float32Array(SIZE / 2);
  const level = new Float32Array(SIZE / 2);
  const taper = Float32Array.from({ length: SIZE }, (_, i) => {
    const a = (2 * Math.PI * i) / SIZE;
    return 0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a);
  });
  const bin = RATE / SIZE;
  const span = (from: number, to: number) => {
    const a = Math.max(1, Math.floor(from / bin));
    return [a, Math.min(SIZE / 2, Math.max(a + 1, Math.ceil(to / bin)))] as const;
  };
  const bass = span(35, 150);
  const dt = HOP / RATE;
  let bassTop = 0.2;
  let rest = performance.now();

  for (let n = 0; n < count; n++) {
    for (let i = 0, at = n * HOP; i < SIZE; i++, at++) {
      re[i] = ((left[at] + right[at]) / 2) * taper[i];
    }
    im.fill(0);
    fft(re, im);
    for (let i = bass[0]; i < bass[1]; i++) {
      smooth[i] = smooth[i] * 0.33 + (Math.hypot(re[i], im[i]) / SIZE) * 0.67;
      level[i] = clamp01((20 * Math.log10(smooth[i] + 1e-9) + 100) / 70);
    }
    let kick = 0;
    for (let i = bass[0]; i < bass[1]; i++) kick += level[i] / (bass[1] - bass[0]);
    // Measured against its own loudest recent moment, so quiet mixes still move.
    bassTop = Math.max(kick, bassTop * Math.exp(-dt / 12), 0.2);
    moments[n] = clamp01((kick / bassTop - 0.72) / 0.28) ** 1.3;
    // Work in short bursts so the page never stutters.
    if (performance.now() - rest > 5) {
      await new Promise((r) => setTimeout(r, 0));
      if (signal.aborted) return null;
      rest = performance.now();
    }
  }

  return moments;
}

const known = new Map<string, SongSound | null>();

/** Studies a song and remembers the last few. Gives null when it can't be studied. */
export async function loadSongSound(url: string, seconds: number, signal: AbortSignal): Promise<SongSound | null> {
  const before = known.get(url);
  if (before !== undefined) return before;
  if (seconds > MAX_SECONDS || typeof OfflineAudioContext === 'undefined') return null;
  let sound: SongSound | null = null;
  try {
    sound = await study(url, signal);
  } catch (err) {
    if (!signal.aborted) console.warn('This song could not be studied, so its beat follows the saved waveform.', err);
  }
  if (signal.aborted) return null;
  known.set(url, sound);
  if (known.size > 8) known.delete(known.keys().next().value as string);
  return sound;
}

/** The bass right now. Until the song is studied, or when it can't be, the saved waveform gives a rough idea. */
export function bassAt(sound: SongSound | null, peaks: number[], time: number, seconds: number) {
  if (sound) return sound[Math.min(sound.length - 1, Math.max(0, Math.floor((time * RATE) / HOP)))] ?? 0;
  const peak = peaks.length ? peaks[Math.min(peaks.length - 1, Math.floor((time / (seconds || 1)) * peaks.length))] : 0.6;
  return clamp01(peak) ** 2.2 * (0.4 + 0.3 * Math.sin(time * 5));
}
