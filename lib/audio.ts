export type AudioAnalysis = {
  duration: number;
  peaks: number[];
};

export function syntheticPeaks(seed = 1, bars = 96): number[] {
  const out: number[] = [];
  let x = seed || 7;
  const rand = () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
  for (let i = 0; i < bars; i += 1) {
    const arc = Math.sin((i / bars) * Math.PI);
    const v = 0.25 + 0.45 * arc * (0.55 + 0.45 * Math.abs(Math.sin(i * 0.37 + seed))) + 0.18 * rand();
    out.push(Number(Math.min(1, Math.max(0.1, v)).toFixed(3)));
  }
  return out;
}

function durationFromElement(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    let settled = false;
    const done = (value: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => done(0);
    window.setTimeout(() => done(Number.isFinite(audio.duration) ? audio.duration : 0), 8000);
    audio.src = url;
  });
}

export async function analyzeAudio(input: Blob, bars = 96): Promise<AudioAnalysis> {
  let duration = 0;
  let peaks: number[] = [];
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const arrayBuffer = await input.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
        duration = decoded.duration;
        const left = decoded.getChannelData(0);
        const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
        const block = Math.max(1, Math.floor(left.length / bars));
        const raw: number[] = [];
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
            const v = right ? (left[j] + right[j]) * 0.5 : left[j];
            sum += v * v;
            count += 1;
          }
          raw.push(Math.sqrt(sum / Math.max(1, count)));
        }
        const max = Math.max(...raw, 1e-6);
        peaks = raw.map((v) =>
          Number(Math.min(1, Math.max(0.07, Math.sqrt(v / max) * 0.94 + 0.04)).toFixed(3)),
        );
      } finally {
        await ctx.close().catch(() => undefined);
      }
    }
  } catch {
    // Some formats (for example some m4a files) cannot be decoded in every browser.
    // Fall back to an <audio> element for duration and a generated waveform.
  }

  if (!duration) duration = await durationFromElement(input);
  if (peaks.length < bars) peaks = syntheticPeaks(input.size % 9973, bars);
  return { duration: Number.isFinite(duration) && duration > 0 ? duration : 0, peaks };
}
