'use client';

import { AlertCircle, Check, Loader2, Mic, RotateCcw, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeAudio } from '@/lib/audio';
import { apiUpload, errorMessage } from '@/lib/client';
import { cn, formatBytes, formatDuration } from '@/lib/format';
import type { LibraryData } from '@/lib/types';
import { Modal } from '../Modal';

type Phase = 'idle' | 'requesting' | 'recording' | 'processing' | 'review' | 'saving';

type RecordModalProps = {
  data: LibraryData;
  initialProjectId?: string | null;
  onClose: () => void;
  onComplete: (next: LibraryData, message: string) => void;
};

const LIVE_BARS = 38;

export function RecordModal({ data, initialProjectId, onClose, onComplete }: RecordModalProps) {
  const activeProjects = data.projects.filter((p) => !p.deletedAt);
  const initialProject = activeProjects.find((p) => p.id === initialProjectId) ?? null;
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => new Array(LIVE_BARS).fill(0.08));
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(initialProject ? initialProject.id : '');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const secondsRef = useRef(0);
  const closedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopAudioGraph = () => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  };

  const finishRecording = useCallback(async (recorded: Blob) => {
    clearTimer();
    stopAudioGraph();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (closedRef.current) return;

    setBlob(recorded);
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const url = URL.createObjectURL(recorded);
    blobUrlRef.current = url;
    setPreviewUrl(url);
    setPhase('processing');
    setError(null);

    let finalDuration = secondsRef.current;
    let finalPeaks: number[] = [];
    try {
      const analysis = await analyzeAudio(recorded);
      if (analysis.duration > 0) finalDuration = analysis.duration;
      finalPeaks = analysis.peaks;
    } catch {
      finalPeaks = [];
    }
    if (closedRef.current) return;
    setDuration(finalDuration > 0 ? finalDuration : secondsRef.current);
    setPeaks(finalPeaks);
    setTitle(`Voice memo — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
    setPhase('review');
  }, []);

  useEffect(() => {
    return () => {
      closedRef.current = true;
      clearTimer();
      stopAudioGraph();
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      } catch {
        /* recorder already stopped */
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    setError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Recording is not available in this browser. Try Chrome, Edge, Firefox, or Safari.');
      return;
    }
    setPhase('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (!closedRef.current) {
          setError('Recording stopped unexpectedly. Try again.');
          setPhase('idle');
        }
      };
      recorder.onstop = () => {
        if (closedRef.current) return;
        const type = recorder.mimeType || mime || 'audio/webm';
        void finishRecording(new Blob(chunksRef.current, { type }));
      };
      recorder.start(250);
      secondsRef.current = 0;
      setSeconds(0);
      setLevels(new Array(LIVE_BARS).fill(0.08));
      setPhase('recording');

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000;
        secondsRef.current = elapsed;
        setSeconds(elapsed);
      }, 100);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          analyserRef.current = analyser;
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteFrequencyData(data);
            const next = Array.from({ length: LIVE_BARS }, (_, i) => {
              const idx = Math.min(data.length - 1, Math.floor(Math.pow(i / LIVE_BARS, 1.35) * 48) + 1);
              const value = data[idx] ?? 0;
              return Math.min(1, Math.max(0.08, value / 170 + 0.05));
            });
            setLevels(next);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // The live visualizer is optional; recording continues without it.
      }
    } catch (err) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setPhase('idle');
      const name = (err as DOMException)?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError('Microphone access was blocked. Allow microphone access in your browser, then try again.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone was found. Connect one and try again.');
      } else {
        setError('Could not start recording. Check your microphone and try again.');
      }
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    clearTimer();
    setPhase('processing');
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      setError('Could not finish the recording. Try again.');
      setPhase('idle');
    }
  };

  const resetRecording = () => {
    clearTimer();
    stopAudioGraph();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setBlob(null);
    setPreviewUrl(null);
    setPeaks([]);
    setDuration(0);
    setSeconds(0);
    secondsRef.current = 0;
    setError(null);
    setPhase('idle');
  };

  const saveRecording = async () => {
    if (!blob) return;
    const cleanTitle = title.trim() || 'Voice memo';
    const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
    const file = new File([blob], `voice-memo-${Date.now()}.${ext}`, { type: blob.type || 'audio/webm' });
    const form = new FormData();
    form.append('files', file, file.name);
    form.append(
      'meta',
      JSON.stringify([{ title: cleanTitle, duration: duration || secondsRef.current, peaks }]),
    );
    form.append('projectId', projectId);
    form.append('folderId', '');
    setPhase('saving');
    setError(null);
    try {
      const next = await apiUpload(form);
      const project = activeProjects.find((p) => p.id === projectId);
      onComplete(next, `“${cleanTitle}” was saved to ${project ? project.title : 'your library'}`);
    } catch (err) {
      setError(errorMessage(err));
      setPhase('review');
    }
  };

  return (
    <Modal
      eyebrow="[ record an idea ]"
      title="Catch it before it slips away."
      description="Use your microphone to record a melody, a riff, or a late-night voice memo. It saves straight into your studio."
      onClose={onClose}
      size="md"
    >
      {phase === 'idle' && (
        <div className="record-shell">
          <button type="button" className="record-big" onClick={startRecording} aria-label="Start recording">
            <Mic size={30} />
          </button>
          <strong>Press to start recording</strong>
          <p>Your browser will ask for microphone access. Nothing leaves your device until you press save.</p>
          {error ? (
            <div className="form-error" role="alert">
              <AlertCircle size={15} /> {error}
            </div>
          ) : null}
        </div>
      )}

      {phase === 'requesting' && (
        <div className="record-shell">
          <span className="record-big is-waiting">
            <Loader2 size={28} className="spin" />
          </span>
          <strong>Waiting for your microphone…</strong>
          <p>Allow microphone access in the browser prompt to begin.</p>
        </div>
      )}

      {phase === 'recording' && (
        <div className="record-shell">
          <div className="record-status">
            <span className="rec-dot" /> Recording <span className="record-timer">{formatDuration(seconds)}</span>
          </div>
          <div className="record-live-wave" aria-hidden="true">
            {levels.map((level, i) => (
              <span key={i} style={{ height: `${Math.max(8, Math.round(level * 100))}%` }} />
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-lg record-stop" onClick={stopRecording}>
            <Square size={15} fill="currentColor" /> Stop &amp; listen
          </button>
          <p>Take your time. You can listen back and re-record before saving.</p>
        </div>
      )}

      {phase === 'processing' && (
        <div className="record-shell">
          <span className="record-big is-waiting">
            <Loader2 size={28} className="spin" />
          </span>
          <strong>Shaping your recording…</strong>
          <p>Reading the waveform so it looks right in your library.</p>
        </div>
      )}

      {(phase === 'review' || phase === 'saving') && previewUrl && (
        <div className="record-review">
          <div className="record-preview-card">
            <div className="record-preview-cover">
              <Mic size={24} />
            </div>
            <div className="record-preview-main">
              <span className="eyebrow">[ new recording ]</span>
              <strong>
                {formatDuration(duration)} · {blob ? formatBytes(blob.size) : ''}
              </strong>
              <audio controls src={previewUrl} className="record-audio">
                Your browser does not support audio playback.
              </audio>
            </div>
          </div>

          <div className="form-grid two">
            <label className="field">
              <span className="field-label">Title</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Name this idea"
                maxLength={100}
                disabled={phase === 'saving'}
              />
            </label>
            <label className="field">
              <span className="field-label">Add to project</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                disabled={phase === 'saving'}
              >
                <option value="">No project — keep as a single</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error ? (
            <div className="form-error" role="alert">
              <AlertCircle size={15} /> {error}
            </div>
          ) : null}

          <div className="record-actions">
            <button type="button" className="btn btn-ghost" onClick={resetRecording} disabled={phase === 'saving'}>
              <RotateCcw size={15} /> Record again
            </button>
            <button type="button" className="btn btn-primary btn-lg" onClick={saveRecording} disabled={phase === 'saving'}>
              {phase === 'saving' ? <Loader2 size={17} className="spin" /> : <Check size={17} />}
              {phase === 'saving' ? 'Saving to studio…' : 'Save to studio'}
            </button>
          </div>
        </div>
      )}

      <div className={cn('record-footnote', phase === 'recording' && 'is-hidden')}>
        <span>Voice memos are saved as private tracks. You can rename, move, or delete them anytime.</span>
      </div>
    </Modal>
  );
}
