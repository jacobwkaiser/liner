/**
 * Cover flairs for songs and albums.
 *
 * A flair is a small decoration around a cover: a frame, stars, a crown, a ribbon and so on.
 * Each one unlocks when listeners interact with your music: rate songs, give 5 stars, or
 * open live share links. Flairs are picked one item at a time, so one song can wear the Gold
 * frame while another wears the Crown. See lib/unlocks.ts for the milestones.
 */
import type { FeatureId } from './unlocks';

/** `track` picks from TRACK_FLAIRS; `album` picks from ALBUM_FLAIRS. */
export type FlairKind = 'track' | 'album';

export type FlairDef = {
  id: string;
  name: string;
  /** Short note shown under the name. */
  hint: string;
};

export const TRACK_FLAIRS: FlairDef[] = [
  { id: 'gold', name: 'Gold frame', hint: 'A warm gold frame' },
  { id: 'stars', name: 'Star corners', hint: 'Gold stars on the corners' },
  { id: 'aurora', name: 'Aurora glow', hint: 'A moving band of color' },
  { id: 'crown', name: 'Crown', hint: 'A small gold crown on top' },
  { id: 'prism', name: 'Prism edge', hint: 'A spinning rainbow edge' },
  { id: 'nova', name: 'Supernova', hint: 'A bright pulsing ring' },
];

export const ALBUM_FLAIRS: FlairDef[] = [
  { id: 'gold', name: 'Gold frame', hint: 'A warm gold frame' },
  { id: 'ribbon', name: 'Gold ribbon', hint: 'A gold corner ribbon with a star' },
  { id: 'aurora', name: 'Aurora glow', hint: 'A moving band of color' },
  { id: 'crown', name: 'Crown', hint: 'A small gold crown on top' },
  { id: 'holo', name: 'Holo sheen', hint: 'A moving rainbow shine' },
  { id: 'nova', name: 'Supernova', hint: 'A bright pulsing ring' },
];

/** All flairs for one kind of item. */
export function flairsFor(kind: FlairKind): FlairDef[] {
  return kind === 'track' ? TRACK_FLAIRS : ALBUM_FLAIRS;
}

/** Finds a flair by id, or undefined when the id is not valid for this kind. */
export function flairDef(kind: FlairKind, id: string): FlairDef | undefined {
  return flairsFor(kind).find((f) => f.id === id);
}

/** The lock key for a flair, e.g. `trackFlair:gold`. */
export function flairFeature(kind: FlairKind, id: string): FeatureId {
  return kind === 'track' ? `trackFlair:${id}` : `albumFlair:${id}`;
}
