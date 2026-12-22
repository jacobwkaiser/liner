'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clamp } from './format';
import type { Track } from './types';

export type RepeatMode = 'off' | 'all' | 'one';

export function useAudioPlayer(tracks: Track[]) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const setAudioRef = useCallback((node: HTMLAudioElement | null) => {
    audioRef.current = node;
    setAudioEl(node);
  }, []);
  const [queue, setQueue] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [speed, setSpeedState] = useState(1);
  const [pitch, setPitchState] = useState(0);
  const [varispeed, setVarispeedState] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentId && !t.deletedAt) ?? null,
    [tracks, currentId],
  );

  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const currentTrackRef = useRef<Track | null>(currentTrack);
  currentTrackRef.current = currentTrack;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const currentIdRef = useRef(currentId);
  currentIdRef.current = currentId;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const pitchRef = useRef(pitch);
  pitchRef.current = pitch;
  const varispeedRef = useRef(varispeed);
  varispeedRef.current = varispeed;
  const repeatRef = useRef(repeatMode);
  repeatRef.current = repeatMode;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const loopARef = useRef(loopA);
  loopARef.current = loopA;
  const loopBRef = useRef(loopB);
  loopBRef.current = loopB;
  const autoplayRef = useRef(false);

  const applyRate = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const rate = clamp(speedRef.current * Math.pow(2, pitchRef.current / 12), 0.25, 4);
    audio.playbackRate = rate;
    // Varispeed lets pitch follow speed like a record. With it off, speed alone keeps the pitch.
    const preserve = pitchRef.current === 0 && !varispeedRef.current;
    try {
      audio.preservesPitch = preserve;
      (audio as HTMLAudioElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean }).webkitPreservesPitch = preserve;
      (audio as HTMLAudioElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean }).mozPreservesPitch = preserve;
    } catch {
      /* older browsers ignore pitch preservation */
    }
  }, []);

  const advanceRef = useRef<(dir: 1 | -1, auto?: boolean) => void>(() => {});

  advanceRef.current = (dir, auto = false) => {
    const alive = (id: string) => {
      const t = tracksRef.current.find((x) => x.id === id);
      return Boolean(t && !t.deletedAt);
    };
    let ids = queueRef.current.filter(alive);
    if (!ids.length) ids = tracksRef.current.filter((t) => !t.deletedAt).map((t) => t.id);
    if (!ids.length) return;
    const cur = currentIdRef.current;
    const curIdx = cur ? ids.indexOf(cur) : -1;
    let nextId: string | undefined;

    if (shuffleRef.current && dir === 1 && ids.length > 1) {
      const options = ids.filter((id) => id !== cur);
      nextId = options[Math.floor(Math.random() * options.length)];
    } else {
      let idx = curIdx + dir;
      if (idx >= ids.length) {
        if (auto && repeatRef.current === 'off') {
          setIsPlaying(false);
          return;
        }
        idx = 0;
      }
      if (idx < 0) idx = ids.length - 1;
      nextId = ids[idx];
    }

    if (!nextId) return;
    if (nextId === cur) {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            setIsPlaying(false);
            setError('Playback could not start. Try again.');
          });
      }
    } else {
      autoplayRef.current = true;
      setError(null);
      setCurrentId(nextId);
    }
  };

  // Load a new source when the current track or its active version changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrack) {
      audio.pause();
      setIsPlaying(false);
      setIsLoading(false);
      return;
    }
    const same = audio.dataset.trackId === currentTrack.id && audio.dataset.audioUrl === currentTrack.audioUrl;
    if (!same) {
      audio.pause();
      audio.src = currentTrack.audioUrl;
      audio.dataset.trackId = currentTrack.id;
      audio.dataset.audioUrl = currentTrack.audioUrl;
      audio.load();
      applyRate();
      setCurrentTime(0);
      setDuration(currentTrack.duration || 0);
      setLoopA(null);
      setLoopB(null);
      setIsLoading(true);
    }
    if (autoplayRef.current) {
      autoplayRef.current = false;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setIsLoading(false);
          setError('Playback could not start. Tap play once more.');
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, currentTrack?.audioUrl]);

  // Apply volume and tape-style speed / pitch.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume, audioEl]);

  useEffect(() => {
    applyRate();
  }, [speed, pitch, varispeed, applyRate, currentTrack?.audioUrl, audioEl]);

  // Audio element events.
  useEffect(() => {
    const audio = audioEl;
    if (!audio) return;

    const onPlay = () => {
      setIsPlaying(true);
      setError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onTime = () => {
      const t = audio.currentTime;
      const a = loopARef.current;
      const b = loopBRef.current;
      if (a != null && b != null && b > a + 0.25 && t >= b) {
        try {
          audio.currentTime = a;
        } catch {
          /* seeking not ready yet */
        }
        setCurrentTime(a);
        return;
      }
      setCurrentTime(t);
    };
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
      else if (currentTrackRef.current) setDuration(currentTrackRef.current.duration);
      setIsLoading(false);
    };
    const onWaiting = () => setIsLoading(true);
    const onCanPlay = () => setIsLoading(false);
    const onEnded = () => {
      if (repeatRef.current === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => setIsPlaying(false));
        return;
      }
      advanceRef.current(1, true);
    };
    const onError = () => {
      if (!audio.dataset.trackId) return;
      setIsLoading(false);
      setIsPlaying(false);
      setError('This audio file could not be loaded.');
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [audioEl]);

  const playTrack = useCallback((trackId: string, contextIds?: string[]) => {
    const target = tracksRef.current.find((t) => t.id === trackId && !t.deletedAt);
    if (!target) return;
    const audio = audioRef.current;
    if (currentIdRef.current === trackId) {
      if (!audio) return;
      if (contextIds && contextIds.length) {
        const nextQueue = contextIds.filter((id) => tracksRef.current.some((t) => t.id === id && !t.deletedAt));
        if (nextQueue.length) {
          setQueue(nextQueue);
          queueRef.current = nextQueue;
        }
      }
      if (audio.paused) {
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setError('Playback could not start. Tap play once more.'));
      } else {
        audio.pause();
      }
      return;
    }
    const base = contextIds && contextIds.length ? contextIds : [trackId];
    const nextQueue = base.filter((id) => tracksRef.current.some((t) => t.id === id && !t.deletedAt));
    if (!nextQueue.includes(trackId)) nextQueue.push(trackId);
    setQueue(nextQueue);
    queueRef.current = nextQueue;
    setError(null);
    autoplayRef.current = true;
    setCurrentId(trackId);
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentIdRef.current) {
      const first = tracksRef.current.find((t) => !t.deletedAt);
      if (first) playTrack(first.id, [first.id]);
      return;
    }
    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setError('Playback could not start. Tap play once more.'));
    } else {
      audio.pause();
    }
  }, [playTrack]);

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const d = durationRef.current || currentTrackRef.current?.duration || 0;
    const next = clamp(time, 0, Math.max(0, d - 0.05));
    try {
      audio.currentTime = next;
      setCurrentTime(next);
    } catch {
      /* seeking before metadata is ready */
    }
  }, []);

  const next = useCallback(() => advanceRef.current(1, false), []);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      seek(0);
      return;
    }
    advanceRef.current(-1, false);
  }, [seek]);

  const changeVolume = useCallback((value: number) => {
    const next = clamp(value, 0, 1);
    setVolumeState(next);
    if (audioRef.current) audioRef.current.volume = next;
  }, []);

  const changeSpeed = useCallback((value: number) => {
    setSpeedState(clamp(Math.round(value * 100) / 100, 0.5, 2));
  }, []);

  const changePitch = useCallback((value: number) => {
    setPitchState(clamp(Math.round(value), -12, 12));
  }, []);

  const changeVarispeed = useCallback((on: boolean) => {
    setVarispeedState(on);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);

  const markLoopA = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const t = audio.currentTime;
    setLoopA(t);
    if (loopBRef.current != null && t >= loopBRef.current - 0.2) {
      setLoopB(null);
      loopBRef.current = null;
    }
  }, []);

  const markLoopB = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return false;
    const t = audio.currentTime;
    const aPt = loopARef.current;
    if (aPt == null || t <= aPt + 0.3) return false;
    setLoopB(t);
    return true;
  }, []);

  const clearLoop = useCallback(() => {
    setLoopA(null);
    setLoopB(null);
  }, []);

  const resetSpeed = useCallback(() => {
    setSpeedState(1);
    setPitchState(0);
    setVarispeedState(false);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    audioRef: setAudioRef,
    currentTrack,
    queue,
    currentId,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    speed,
    pitch,
    varispeed,
    repeatMode,
    shuffle,
    loopA,
    loopB,
    error,
    playTrack,
    togglePlay,
    next,
    prev,
    seek,
    setVolume: changeVolume,
    setSpeed: changeSpeed,
    setPitch: changePitch,
    setVarispeed: changeVarispeed,
    cycleRepeat,
    toggleShuffle,
    markLoopA,
    markLoopB,
    clearLoop,
    resetSpeed,
    clearError,
  };
}

export type PlayerController = ReturnType<typeof useAudioPlayer>;
