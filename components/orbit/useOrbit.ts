'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage } from '@/lib/client';
import { playable } from '@/lib/groups';
import type { Group } from '@/lib/orbit/layout';
import { openOrbit, orbitNews, recordPlay, type OrbitNow, type OrbitSongs } from '@/lib/publicOrbit';
import type { PlayerController } from '@/lib/useAudioPlayer';

const CHECK_MS = 60000;

/** The public orbit and its songs for the player. `looking` is true while it is on screen. */
export function useOrbit(looking: boolean) {
  const [now, setNow] = useState<OrbitNow | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Older songs found by searching. They join the sky for this visit. */
  const [found, setFound] = useState<OrbitSongs>({ songs: [], people: [] });

  const songs = useRef<OrbitNow['songs']>([]);
  songs.current = now?.songs ?? [];
  const asking = useRef(0);
  const refresh = useCallback(async () => {
    asking.current++;
    try {
      setNow(await openOrbit(songs.current));
      setProblem(null);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      asking.current--;
    }
  }, []);
  const stamp = useRef('');
  stamp.current = now?.stamp ?? '';
  const setPlays = useCallback((plays: Record<string, number>, only = false) => {
    setNow((was) => {
      if (!was || !was.songs.some((s) => (only ? s.id in plays && plays[s.id] !== s.plays : (plays[s.id] ?? 0) !== s.plays))) return was;
      return { ...was, songs: was.songs.map((s) => (only && !(s.id in plays) ? s : { ...s, plays: plays[s.id] ?? 0 })) };
    });
  }, []);

  // While it is on screen, look now and then for new songs and for what is being played.
  useEffect(() => {
    if (!looking) return;
    // Pressing the logo may already have asked.
    if (!asking.current) void refresh();
    const check = async () => {
      if (document.hidden) return;
      const news = await orbitNews().catch(() => null);
      if (!news) return;
      if (news.stamp !== stamp.current) await refresh();
      else setPlays(news.plays);
    };
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [looking, refresh, setPlays]);

  const group = useMemo<Group | null>(() => {
    if (!now) return null;
    const has = new Set(now.songs.map((s) => s.id)), known = new Set(now.people.map((p) => p.id));
    return {
      id: 'orbit', name: 'orbit', open: true,
      songs: [...now.songs, ...found.songs.filter((s) => !has.has(s.id))],
      members: [...now.people, ...found.people.filter((p) => !known.has(p.id))],
    };
  }, [now, found]);
  const tracks = useMemo(() => group?.songs.map(playable) ?? [], [group]);
  const add = useCallback((more: OrbitSongs) => setFound((was) => {
    const songs = new Set(was.songs.map((s) => s.id)), people = new Set(was.people.map((p) => p.id));
    return { songs: [...was.songs, ...more.songs.filter((s) => !songs.has(s.id))], people: [...was.people, ...more.people.filter((p) => !people.has(p.id))] };
  }), []);
  const drop = useCallback((id: string) => {
    setFound((was) => ({ ...was, songs: was.songs.filter((s) => s.id !== id) }));
    setNow((was) => was && { ...was, songs: was.songs.filter((s) => s.id !== id) });
  }, []);

  return { group, tracks, total: now?.total ?? 0, admin: !!now?.admin, reports: now?.reports ?? 0, problem, refresh, add, drop, setPlays };
}
export type OrbitState = ReturnType<typeof useOrbit>;

/** Counts a play once someone has really listened: 20 seconds, or half of a short song. */
export function usePlayCount(player: PlayerController, orbit: OrbitState) {
  const { currentId, isPlaying, getTime, duration } = player, { group, setPlays } = orbit;
  const counts = !!currentId && !!group?.songs.some((s) => s.id === currentId);
  const heard = useRef({ id: '', at: 0, seconds: 0, done: false });
  useEffect(() => {
    if (!counts || !isPlaying || !currentId) return;
    if (heard.current.id !== currentId) heard.current = { id: currentId, at: getTime(), seconds: 0, done: false };
    const timer = setInterval(() => {
      const h = heard.current, time = getTime();
      // Back at the start: the song is being played again.
      if (h.done && time < h.at && time < 5) { h.seconds = 0; h.done = false; }
      if (time > h.at && time - h.at < 3) h.seconds += time - h.at;
      h.at = time;
      if (h.done || h.seconds < Math.min(20, (duration || 40) / 2)) return;
      h.done = true;
      recordPlay(h.id).then((plays) => setPlays({ [h.id]: plays }, true)).catch(() => undefined);
    }, 1000);
    return () => clearInterval(timer);
  }, [counts, currentId, isPlaying, getTime, duration, setPlays]);
}
