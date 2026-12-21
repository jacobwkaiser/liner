import type { Project, Track } from './types';

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

export function pad2(n: number) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}`;
  return `${m}:${pad2(s)}`;
}

export function formatLongDuration(seconds: number) {
  const total = Math.round(seconds);
  if (total < 60) return `${total} sec`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm ? `${h} hr ${rm} min` : `${h} hr`;
  }
  return s ? `${m} min ${s} sec` : `${m} min`;
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

export function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' as const }),
  });
}

export function formatRelative(iso: string, nowMs: number = Date.now()) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, nowMs - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day === 1) return 'yesterday';
  if (day < 7) return `${day} days ago`;
  return formatShortDate(iso);
}

export function formatClock(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function formatLongDate(date: Date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function formatNumber(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`;
  return n.toLocaleString('en-US');
}

export function titleFromFilename(filename: string) {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
  const cleaned = base.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Untitled track';
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function trackDisc(track: Pick<Track, 'discNumber'>): number {
  const n = Math.floor(Number(track.discNumber ?? 1));
  return Number.isFinite(n) && n >= 1 ? Math.min(12, n) : 1;
}

export function projectDiscCount(project: Pick<Project, 'id' | 'discs'> | null | undefined, tracks: Track[]): number {
  if (!project) return 1;
  const declared = Math.floor(Number(project.discs ?? 1));
  const fromTracks = tracks.reduce(
    (max, t) => (t.projectId === project.id && !t.deletedAt ? Math.max(max, trackDisc(t)) : max),
    1,
  );
  const base = Number.isFinite(declared) && declared >= 1 ? declared : 1;
  return Math.max(1, Math.min(12, Math.max(base, fromTracks)));
}

export function projectTracks(tracks: Track[], project: Project) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return project.trackIds
    .map((id) => byId.get(id))
    .filter((t): t is Track => Boolean(t) && !t!.deletedAt)
    .sort((a, b) => trackDisc(a) - trackDisc(b));
}

export function tracksForProject(tracks: Track[], projectId: string | null) {
  if (!projectId) return tracks.filter((t) => !t.deletedAt && !t.projectId);
  return tracks
    .filter((t) => !t.deletedAt && t.projectId === projectId)
    .sort(
      (a, b) =>
        trackDisc(a) - trackDisc(b) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
}

export function sumDuration(tracks: Track[]) {
  return tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
}

export function sumSize(tracks: Track[]) {
  return tracks.reduce((sum, t) => sum + (t.size || 0), 0);
}

export function pluralize(n: number, word: string, plural?: string) {
  return `${n} ${n === 1 ? word : plural || `${word}s`}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function greet(date: Date) {
  const h = date.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function formatPitch(semitones: number) {
  if (semitones === 0) return 'Original';
  return `${semitones > 0 ? '+' : ''}${semitones} st`;
}

export const COVER_OPTIONS = [
  { src: '/covers/red-gate.jpg', label: 'Red gate' },
  { src: '/covers/fish-spiral.jpg', label: 'Fish spiral' },
  { src: '/covers/evening-flowers.jpg', label: 'Evening flowers' },
  { src: '/covers/peace-trees.jpg', label: 'Peace trees' },
  { src: '/covers/skulls.jpg', label: 'Skulls' },
  { src: '/covers/stained-glass.jpg', label: 'Stained glass' },
  { src: '/covers/crescent-moon.jpg', label: 'Crescent moon' },
  { src: '/covers/brick-arch.jpg', label: 'Brick arch' },
  { src: '/covers/aurora.jpg', label: 'Aurora' },
];

export const ACCEPTED_AUDIO =
  '.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm,audio/*';

export function isAudioFile(file: File) {
  if (file.type.startsWith('audio/')) return true;
  return /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm)$/i.test(file.name);
}

export const MAX_UPLOAD_BYTES = 150 * 1024 * 1024;
export const STORAGE_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;

/** The last part of a file URL, e.g. "velvet-static-v3.mp3". */
export function fileNameFromUrl(url: string): string {
  const last = (url.split('?')[0].split('/').pop() || '').trim();
  try {
    return decodeURIComponent(last) || 'Unknown file';
  } catch {
    return last || 'Unknown file';
  }
}

/** The audio file the user imported for a track or version, or its stored file name. */
export function originalFileName(item: { originalFileName?: string; audioUrl: string }): string {
  const name = item.originalFileName?.trim();
  return name || fileNameFromUrl(item.audioUrl);
}

/** Average of listener star ratings, or 0 when nobody has rated the track yet. */
export function ratingAvg(sum = 0, count = 0): number {
  return count > 0 ? sum / count : 0;
}

export type RatingLike = { rating?: number; ratingsSum?: number; ratingsCount?: number };

/** All stars for one track: your own rating plus the ratings from listeners. */
export function combinedRating(track: RatingLike): { avg: number; count: number } {
  const count = (track.ratingsCount ?? 0) + (track.rating ? 1 : 0);
  const sum = (track.ratingsSum ?? 0) + (track.rating ?? 0);
  return { avg: count > 0 ? sum / count : 0, count };
}

/** All stars across a list of tracks, so a project shows one combined rating. */
export function combinedRatingOf(tracks: RatingLike[]): { avg: number; count: number } {
  let sum = 0;
  let count = 0;
  for (const t of tracks) {
    sum += (t.ratingsSum ?? 0) + (t.rating ?? 0);
    count += (t.ratingsCount ?? 0) + (t.rating ? 1 : 0);
  }
  return { avg: count > 0 ? sum / count : 0, count };
}
