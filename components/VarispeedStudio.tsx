'use client';

import { Loader2, RotateCcw, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { editSummary, hasEdit, renderTrackEdit } from '@/lib/audioEdit';
import { apiUploadVersion, errorMessage } from '@/lib/client';
import { cn, formatPitch } from '@/lib/format';
import type { LibraryData, Track } from '@/lib/types';
import type { PlayerController } from '@/lib/useAudioPlayer';
import type { ToastTone } from '@/lib/views';

type VarispeedStudioProps = {
  track: Track;
  player: PlayerController;
  onDataChange: (next: LibraryData) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
};

const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VarispeedStudio({ track, player, onDataChange, onNotify }: VarispeedStudioProps) {
  const [saveBusy, setSaveBusy] = useState(false);

  useEffect(() => {
    setSaveBusy(false);
  }, [track.id, track.audioUrl]);

  const settings = { speed: player.speed, pitch: player.pitch, varispeed: player.varispeed };
  const canSave = hasEdit(settings);
  const active = player.speed !== 1 || player.pitch !== 0 || player.varispeed;
  const nextVersion = Math.max(0, ...track.versions.map((v) => v.number)) + 1;

  const save = async () => {
    if (saveBusy || !canSave) return;
    setSaveBusy(true);
    try {
      const rendered = await renderTrackEdit(track.audioUrl, settings);
      const note = editSummary(settings);
      const form = new FormData();
      form.append('file', new File([rendered.blob], `varispeed-v${nextVersion}.wav`, { type: 'audio/wav' }));
      form.append('meta', JSON.stringify({ duration: rendered.duration, peaks: rendered.peaks }));
      form.append('note', note);
      const next = await apiUploadVersion(track.id, form);
      onDataChange(next);
      onNotify(`Saved v${nextVersion} as “${note}”`, 'success');
    } catch (err) {
      onNotify(errorMessage(err), 'error');
    } finally {
      setSaveBusy(false);
    }
  };

  return (
    <section className="drawer-section varispeed-studio">
      <div className="drawer-section-head">
        <div>
          <span className="eyebrow">Varispeed</span>
          <p>
            Change the speed and pitch of this track. Turn on Varispeed to make pitch follow speed, like a
            record. Save the result as a new version. Preview uses the player.
          </p>
        </div>
        {active ? (
          <button type="button" className="text-link sm" onClick={player.resetSpeed}>
            <RotateCcw size={12} /> Reset
          </button>
        ) : null}
      </div>

      <div className="vs-panel">
        <div className="vs-row">
          <div className="vs-row-head">
            <span>Speed</span>
            <strong>{player.speed.toFixed(2)}×</strong>
          </div>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.01}
            value={player.speed}
            onChange={(e) => player.setSpeed(Number(e.target.value))}
            aria-label="Playback speed"
          />
          <div className="vs-scale">
            <span>0.5×</span>
            <span>1×</span>
            <span>1.5×</span>
            <span>2×</span>
          </div>
          <div className="vs-presets" role="group" aria-label="Speed presets">
            {SPEED_PRESETS.map((v) => {
              const on = Math.abs(player.speed - v) < 0.005;
              return (
                <button
                  key={v}
                  type="button"
                  className={cn('vs-chip', on && 'is-on')}
                  onClick={() => player.setSpeed(v)}
                  aria-pressed={on}
                  title={v < 1 ? `Slow down to ${v}×` : v > 1 ? `Speed up to ${v}×` : 'Normal speed'}
                >
                  {v}×
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={player.varispeed}
          className={cn('vs-switch', player.varispeed && 'is-on')}
          onClick={() => player.setVarispeed(!player.varispeed)}
        >
          <span className="vs-switch-track" aria-hidden="true">
            <i />
          </span>
          <span className="vs-switch-copy">
            <strong>Varispeed</strong>
            <small>Pitch follows speed, like a record.</small>
          </span>
        </button>

        <div className="vs-row">
          <div className="vs-row-head">
            <span>Pitch trim</span>
            <strong>{formatPitch(player.pitch)}</strong>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={player.pitch}
            onChange={(e) => player.setPitch(Number(e.target.value))}
            aria-label="Pitch shift in semitones"
          />
          <div className="vs-scale">
            <span>−12 st</span>
            <span>Original</span>
            <span>+12 st</span>
          </div>
        </div>

        <p className="vs-fineprint">
          {player.varispeed
            ? 'Varispeed is on: slower sounds lower and faster sounds higher.'
            : 'Varispeed is off: speed keeps the pitch. Pitch trim shifts pitch and speed together.'}
        </p>

        <div className="vs-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void save()}
            disabled={!canSave || saveBusy}
            title={canSave ? 'Save this speed and pitch as a new version' : 'Change speed or pitch first'}
          >
            {saveBusy ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
            {saveBusy ? 'Rendering…' : `Save as v${nextVersion}`}
          </button>
        </div>
        <p className="vs-save-hint">
          {canSave
            ? `Keeps the original. Adds a new version with ${editSummary(settings)}.`
            : 'Change speed or pitch to save a new version.'}
        </p>
      </div>
    </section>
  );
}
