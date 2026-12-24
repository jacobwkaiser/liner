'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage } from '@/lib/client';
import { groupStamp, listGroups, measureMissing, openGroup, playable, type GroupList, type OpenGroup } from '@/lib/groups';
import type { SoundPrint } from '@/lib/orbit/world';
import type { Track } from '@/lib/types';

const CHECK_MS = 20000;
const INVITE_CHECK_MS = 60000;

/** Your groups, the one on screen, and its songs for the player. */
export function useGroups(enabled: boolean, me: string, onGone: () => void) {
  const [list, setList] = useState<GroupList | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // Every group opened this visit, so its music carries on after you look elsewhere.
  const [seen, setSeen] = useState<Record<string, OpenGroup>>({});
  const [prints, setPrints] = useState<Record<string, SoundPrint>>({});
  const gone = useRef(onGone);
  gone.current = onGone;
  const openIdRef = useRef(openId);
  openIdRef.current = openId;

  const refreshList = useCallback(async () => {
    if (!enabled) return;
    try {
      setList(await listGroups());
      setProblem(null);
    } catch (err) {
      setProblem(errorMessage(err));
    }
  }, [enabled]);
  useEffect(() => { void refreshList(); }, [refreshList]);

  // An invite can arrive while the app is already open.
  useEffect(() => {
    if (!enabled) return;
    const check = async () => {
      if (document.hidden) return;
      const next = await listGroups().catch(() => null);
      if (next) setList((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    const timer = setInterval(check, INVITE_CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [enabled]);

  const stamp = useRef<string | null>(null);
  const refresh = useCallback(async (id: string) => {
    // The stamp is read first, so anything that changes in between is picked up by the next check.
    const next = await groupStamp(id);
    const group = next === null ? null : await openGroup(id);
    if (openIdRef.current === id) stamp.current = next;
    setSeen(({ [id]: _, ...rest }) => (group ? { ...rest, [id]: group } : rest));
    if (!group && openIdRef.current === id) gone.current();
  }, []);

  const open = useCallback(async (id: string) => {
    openIdRef.current = id;
    setOpenId(id);
    await refresh(id);
  }, [refresh]);
  const close = useCallback(() => {
    openIdRef.current = null;
    setOpenId(null);
  }, []);

  /** Drops a group you left, along with its songs. */
  const forget = useCallback((id: string) => setSeen(({ [id]: _, ...rest }) => rest), []);

  // While a group is on screen, look now and then for what others have added.
  useEffect(() => {
    if (!openId) return;
    const check = async () => {
      if (document.hidden) return;
      const next = await groupStamp(openId).catch(() => undefined);
      if (next !== undefined && next !== stamp.current && openIdRef.current === openId) await refresh(openId).catch(() => undefined);
    };
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [openId, refresh]);

  const raw = openId ? seen[openId] ?? null : null;
  const group = useMemo(
    () => raw && { ...raw, songs: raw.songs.map((s) => (s.sound || !s.versionId ? s : { ...s, sound: prints[s.versionId] ?? null })) },
    [raw, prints],
  );
  // Listen to songs that have no planet yet.
  const waiting = group?.songs.filter((s) => !s.sound).map((s) => s.versionId).join(' ') ?? '';
  const songs = useRef(group?.songs ?? []);
  songs.current = group?.songs ?? [];
  const measuring = useRef<{ key: string; stop: AbortController } | null>(null);
  useEffect(() => {
    // Finishing one song shortens the list. Only something new on it means starting over.
    const now = measuring.current;
    if (now && openId === now.key.split('|')[0] && waiting.split(' ').every((v) => now.key.includes(v))) return;
    now?.stop.abort();
    measuring.current = null;
    if (!waiting) return;
    const stop = new AbortController();
    measuring.current = { key: `${openId}|${waiting}`, stop };
    void measureMissing(songs.current, me, stop.signal, (_, version, sound) => setPrints((all) => ({ ...all, [version]: sound })));
  }, [waiting, openId, me]);
  useEffect(() => () => {
    measuring.current?.stop.abort();
    measuring.current = null;
  }, []);

  const tracks = useMemo(() => {
    const all = new Map<string, Track>();
    for (const g of Object.values(seen)) for (const s of g.songs) all.set(s.id, playable(s));
    return [...all.values()];
  }, [seen]);

  return { list, problem, group, openId, tracks, seen, refreshList, refresh, open, close, forget };
}

export type GroupsState = ReturnType<typeof useGroups>;
