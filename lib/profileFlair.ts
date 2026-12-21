/**
 * Profile flair (frames around your avatar) and fx (effects on it). Most are unlocked by
 * the same library milestones that open star system looks. See lib/unlocks.ts.
 *
 * `cost` is the price in star points to send that item to a friend as a gift.
 */

export type ProfileFlairId =
  | 'none'
  | 'gold'
  | 'aurora'
  | 'ember'
  | 'crown'
  | 'supernova'
  | 'prism'
  | 'eclipse'
  | 'legend';
export type ProfileFxId = 'none' | 'glow' | 'sparkle' | 'pulse' | 'orbit' | 'nova' | 'meteor' | 'warp';

export type ProfileFlair = { id: ProfileFlairId; name: string; hint: string; cost: number };
export type ProfileFx = { id: ProfileFxId; name: string; hint: string; cost: number };

export const PROFILE_FLAIRS: ProfileFlair[] = [
  { id: 'none', name: 'None', hint: 'No frame', cost: 0 },
  { id: 'gold', name: 'Gold ring', hint: 'A warm gold ring', cost: 30 },
  { id: 'aurora', name: 'Aurora ring', hint: 'A green and violet glow', cost: 60 },
  { id: 'ember', name: 'Ember ring', hint: 'A coral glow', cost: 50 },
  { id: 'crown', name: 'Star crown', hint: 'A small star above your photo', cost: 80 },
  { id: 'supernova', name: 'Supernova', hint: 'A bright double ring', cost: 100 },
  { id: 'prism', name: 'Prism halo', hint: 'A rainbow ring that slowly turns', cost: 120 },
  { id: 'eclipse', name: 'Eclipse ring', hint: 'A dark band with a blazing rim', cost: 150 },
  { id: 'legend', name: 'Legend halo', hint: 'A bright triple ring of light', cost: 250 },
];

export const PROFILE_FX: ProfileFx[] = [
  { id: 'none', name: 'None', hint: 'No effect', cost: 0 },
  { id: 'glow', name: 'Soft glow', hint: 'A gentle light around your avatar', cost: 30 },
  { id: 'sparkle', name: 'Sparkle', hint: 'A twinkling star at the corner', cost: 50 },
  { id: 'pulse', name: 'Pulse', hint: 'A slow soft pulse', cost: 50 },
  { id: 'orbit', name: 'Orbit', hint: 'A dashed ring that turns slowly', cost: 60 },
  { id: 'nova', name: 'Nova sparks', hint: 'Tiny stars that burst and fade', cost: 70 },
  { id: 'meteor', name: 'Meteor', hint: 'A shooting star that streaks past', cost: 90 },
  { id: 'warp', name: 'Warp', hint: 'A spinning ring of coloured light', cost: 120 },
];

/** Star points for sending a flair and/or a reward (fx) to a friend. */
export function giftCost(flairId?: string | null, fxId?: string | null): number {
  const flair = PROFILE_FLAIRS.find((f) => f.id === flairId);
  const fx = PROFILE_FX.find((f) => f.id === fxId);
  return (flair?.cost ?? 0) + (fx?.cost ?? 0);
}
