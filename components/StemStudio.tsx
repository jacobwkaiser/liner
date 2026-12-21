'use client';

import { AlertCircle, Loader2, Pause, Play, RotateCcw, Save, Scissors } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  STEM_DEFS,
  decodeAudioUrl,
  editSummary,
  hasEdit,
  mixStems,
  renderEdit,
  splitStems,
  type StemBuffers,
  type StemId,
} from '@/lib/audioEdit';
import { apiUploadVersion, errorMessage } from '@/lib/client';
import { clamp, cn, formatDuration } from '@/lib/format';
import type { LibraryData, Track } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import type { ToastTone } from '@/lib/views';

type StemStudioProps = {
  track: Track;
  player: PlayerController;
  onDataChange: (next: LibraryData) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
};

const DEFAULT_LEVELS: Record<StemId, number> = { vocals: 1, drums: 1, bass: 1, other: 1 };
const DEFAULT_MUTES: Record<StemId, boolean> = { vocals: false, drums: false, bass: false, other: false };

export function StemStudio({ track, player, onDataChange, onNotify }: StemStudioProps) {
  const [stems, setStems] = useState<StemBuffers | null>(null);
  const [levels, setLevels] = useState<Record<StemId, number>>(DEFAULT_LEVELS);
  const [mutes, setMutes] = useState<Record<StemId, boolean>>(DEFAULT_MUTES);
  const [solo, setSolo] = useState<StemId | null>(null);
  const [busy, setBusy] = useState<'split' | 'save' | null>(null);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const nodesRef = useRef<Array<{ id: StemId; gain: GainNode; source: AudioBufferSourceNode }>>([]);
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const stemsRef = useRef<StemBuffers | null>(null);
  stemsRef.current = stems;
  const timeRef = useRef(0);
  timeRef.current = time;

  const stopSources = useCallback(() => {
    nodesRef.current.forEach((node) => {
      node.source.onended = null;
      try {
        node.source.stop();
      } catch {
        /* already stopped */
      }
      node.source.disconnect();
      node.gain.disconnect();
    });
    nodesRef.current = [];
    masterRef.current?.disconnect();
    masterRef.current = null;
  }, []);

  const gainFor = useCallback(
    (id: StemId) => {
      if (solo !== null) return id === solo ? levels[id] : 0;
      return mutes[id] ? 0 : levels[id];
    },
    [solo, mutes, levels],
  );

  // Live level, mute and solo changes apply while the stems play.
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    nodesRef.current.forEach((node) => {
      node.gain.gain.setTargetAtTime(gainFor(node.id), now, 0.015);
    });
  }, [gainFor]);

  const stopPlayback = useCallback(
    (nextTime = 0) => {
      const ctx = ctxRef.current;
      let cur = nextTime;
      if (ctx && startedAtRef.current > 0) {
        cur = offsetRef.current + (ctx.currentTime - startedAtRef.current);
      }
      stopSources();
      startedAtRef.current = 0;
      const buf = stemsRef.current;
      const dur = buf ? buf.length / buf.sampleRate : 0;
      const clamped = clamp(cur, 0, dur);
      offsetRef.current = clamped;
      setPlaying(false);
      setTime(clamped);
    },
    [stopSources],
  );

  // Reset the studio when a different track or audio version opens.
  useEffect(() => {
    stopSources();
    startedAtRef.current = 0;
    offsetRef.current = 0;
    setStems(null);
    setLevels(DEFAULT_LEVELS);
    setMutes(DEFAULT_MUTES);
    setSolo(null);
    setBusy(null);
    setStage('');
    setError(null);
    setPlaying(false);
    setTime(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, track.currentVersionId]);

  useEffect(() => {
    return () => {
      stopSources();
      ctxRef.current?.close().catch(() => undefined);
      ctxRef.current = null;
    };
  }, [stopSources]);

  // Main player and stem preview never play over each other.
  useEffect(() => {
    if (player.isPlaying && playing) stopPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.isPlaying]);

  // Move the play head and stop at the end.
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const ctx = ctxRef.current;
      const buf = stemsRef.current;
      if (!ctx || !buf) return;
      const dur = buf.length / buf.sampleRate;
      const t = offsetRef.current + (ctx.currentTime - startedAtRef.current);
      if (t >= dur) {
        stopSources();
        startedAtRef.current = 0;
        offsetRef.current = 0;
        setPlaying(false);
        setTime(0);
      } else {
        setTime(t);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [playing, stopSources]);

  const ensureCtx = () => {
    if (!ctxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) throw new Error('This browser cannot play web audio.');
      ctxRef.current = new Ctx();
    }
    return ctxRef.current;
  };

  const playFrom = useCallback(
    (start: number) => {
      const buf = stemsRef.current;
      if (!buf) return;
      if (player.isPlaying) player.togglePlay();
      try {
        const ctx = ensureCtx();
        void ctx.resume();
        stopSources();
        const dur = buf.length / buf.sampleRate;
        const t0 = clamp(start, 0, Math.max(0, dur - 0.03));
        const master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        const nodes: Array<{ id: StemId; gain: GainNode; source: AudioBufferSourceNode }> = [];
        for (const def of STEM_DEFS) {
          const source = ctx.createBufferSource();
          source.buffer = buf.buffers[def.id];
          const gain = ctx.createGain();
          gain.gain.value = gainFor(def.id);
          source.connect(gain);
          gain.connect(master);
          source.start(0, t0);
          nodes.push({ id: def.id, gain, source });
        }
        nodesRef.current = nodes;
        masterRef.current = master;
        startedAtRef.current = ctx.currentTime;
        offsetRef.current = t0;
        setTime(t0);
        setPlaying(true);
      } catch {
        setError('The stems could not play. Try splitting again.');
        setPlaying(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gainFor, player.isPlaying, stopSources],
  );

  const split = async () => {
    if (busy) return;
    setBusy('split');
    setError(null);
    setStage('Loading audio…');
    try {
      const decoded = await decodeAudioUrl(track.audioUrl);
      const result = await splitStems(decoded, setStage);
      stopSources();
      offsetRef.current = 0;
      setStems(result);
      setTime(0);
      setPlaying(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStage('');
      setBusy(null);
    }
  };

  const togglePlay = () => {
    if (!stems) return;
    if (playing) {
      stopPlayback();
      return;
    }
    playFrom(timeRef.current);
  };

  const seek = (value: number) => {
    if (!stems) return;
    const dur = stems.length / stems.sampleRate;
    const next = clamp(value, 0, dur);
    if (playing) playFrom(next);
    else {
      offsetRef.current = next;
      setTime(next);
    }
  };

  const resetMix = () => {
    setLevels(DEFAULT_LEVELS);
    setMutes(DEFAULT_MUTES);
    setSolo(null);
  };

  const saveMix = async () => {
    if (!stems || busy) return;
    stopPlayback(0);
    offsetRef.current = 0;
    setBusy('save');
    setError(null);
    try {
      const gains: Record<StemId, number> = {
        vocals: gainFor('vocals'),
        drums: gainFor('drums'),
        bass: gainFor('bass'),
        other: gainFor('other'),
      };
      const mixed = mixStems(stems, gains);
      const settings = { speed: player.speed, pitch: player.pitch, varispeed: player.varispeed };
      const rendered = await renderEdit(mixed.left, mixed.right, stems.sampleRate, settings);
      const nextNumber = Math.max(0, ...track.versions.map((v) => v.number)) + 1;
      const note = hasEdit(settings) ? `Stem mix · ${editSummary(settings)}` : 'Stem mix';
      const form = new FormData();
      form.append('file', new File([rendered.blob], `stem-mix-v${nextNumber}.wav`, { type: 'audio/wav' }));
      form.append('meta', JSON.stringify({ duration: rendered.duration, peaks: rendered.peaks }));
      form.append('note', note);
      const next = await apiUploadVersion(track.id, form);
      onDataChange(next);
      onNotify(`Saved v${nextNumber} as “${note}”`, 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const duration = stems ? stems.length / stems.sampleRate : 0;
  const nextVersion = Math.max(0, ...track.versions.map((v) => v.number)) + 1;
  const dirty = solo !== null || STEM_DEFS.some((d) => mutes[d.id] || levels[d.id] < 0.999);

  return (
    <section className="drawer-section stem-studio">
      <div className="drawer-section-head">
        <div>
          <span className="eyebrow">Stem studio</span>
          <p>
            Split this track into four stems. Set the level of each stem, mute or solo it, then save the
            mix as a new version. Splitting runs in your browser and does not upload anything.
          </p>
        </div>
      </div>

      {!stems && (
        <button type="button" className="stem-split-btn" onClick={() => void split()} disabled={busy === 'split'}>
          {busy === 'split' ? <Loader2 size={15} className="spin" /> : <Scissors size={15} />}
          {busy === 'split' ? stage || 'Splitting…' : 'Split into stems'}
        </button>
      )}

      {error && (
        <div className="form-error" role="alert">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      {stems && (
        <div className="stem-mixer">
          <div className="stem-transport">
            <button
              type="button"
              className="stem-play"
              onClick={togglePlay}
              aria-label={playing ? 'Pause stems' : 'Play stems'}
              title={playing ? 'Pause stems' : 'Play stems'}
            >
              {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <span className="stem-time">{formatDuration(time)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(0.01, duration)}
              step={0.01}
              value={Math.min(time, duration)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Seek in stems"
            />
            <span className="stem-time">{formatDuration(duration)}</span>
          </div>

          <div className="stem-rows">
            {STEM_DEFS.map((def) => {
              const audible = solo !== null ? solo === def.id : !mutes[def.id];
              return (
                <div
                  key={def.id}
                  className={cn('stem-row', `stem-${def.id}`, !audible && 'is-silent', solo === def.id && 'is-solo')}
                >
                  <span className="stem-dot" aria-hidden="true" />
                  <div className="stem-copy">
                    <strong>{def.label}</strong>
                    <small>{def.hint}</small>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={levels[def.id]}
                    onChange={(e) => setLevels((prev) => ({ ...prev, [def.id]: Number(e.target.value) }))}
                    aria-label={`${def.label} level`}
                  />
                  <span className="stem-pct">{Math.round(levels[def.id] * 100)}%</span>
                  <button
                    type="button"
                    className={cn('stem-toggle', mutes[def.id] && 'is-on')}
                    onClick={() => setMutes((prev) => ({ ...prev, [def.id]: !prev[def.id] }))}
                    aria-pressed={mutes[def.id]}
                    aria-label={`Mute ${def.label}`}
                    title={`Mute ${def.label}`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    className={cn('stem-toggle solo', solo === def.id && 'is-on')}
                    onClick={() => setSolo((prev) => (prev === def.id ? null : def.id))}
                    aria-pressed={solo === def.id}
                    aria-label={`Solo ${def.label}`}
                    title={`Solo ${def.label}`}
                  >
                    S
                  </button>
                </div>
              );
            })}
          </div>

          <div className="stem-actions">
            <button type="button" className="btn btn-outline btn-sm" onClick={resetMix} disabled={!dirty || busy !== null}>
              <RotateCcw size={13} /> Reset mix
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void saveMix()}
              disabled={busy !== null}
            >
              {busy === 'save' ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
              {busy === 'save' ? 'Saving…' : `Save mix as v${nextVersion}`}
            </button>
          </div>
          <p className="stem-fineprint">
            Preview plays at normal speed. Your player speed and pitch settings apply when you save the mix.
          </p>
        </div>
      )}
    </section>
  );
}
