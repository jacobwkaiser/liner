'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readTour, saveTour, STEPS, type TourStep } from '@/lib/tour';
import '../app/styles/tour.css';

/** What is going on in the app. The tutorial watches this to see each thing really happen. */
export type TourFacts = {
  songs: number;
  playing: boolean;
  /** The orbit is on screen and has finished arriving. */
  inOrbit: boolean;
  orbitSongs: number;
  visiting: boolean;
  /** Choosing or uploading songs for the orbit. */
  adding: boolean;
};

type Part = {
  title: string;
  text: string;
  /** What to press. The first one on screen gets the ring. */
  target?: string;
  place?: 'music' | 'orbit';
  /** Leaves the page bright, for things worth seeing. */
  bright?: boolean;
};

const BUSY = '.modal-overlay, .np-overlay, .track-drawer, .drop-veil, .arrive';

const PARTS: Record<TourStep, Part> = {
  welcome: { title: 'Welcome to orbit', text: 'Let’s try it for real. It takes about a minute, and you can skip any step.' },
  add: { title: 'Add your first song', text: 'Press Add Music and pick a song file. A rough demo is fine. Only you can hear it.', target: '.music-add .btn-primary', place: 'music' },
  play: { title: 'Play it', text: 'Press the blue ball on your song.', target: '.app-content :is(.tile-play, .pd-play, .track-play)', place: 'music' },
  warp: { title: 'Go to the orbit', text: 'Press the logo. The orbit is one sky where everyone’s public songs float around a sun.', target: '.portal-top .logo' },
  visit: { title: 'Fly to a song', text: 'Press any disc to get close and hear it. Drag to look around.', place: 'orbit', bright: true },
  back: { title: 'Come back out', text: 'Press the X to see the whole orbit again.', target: '.orbit-close', place: 'orbit', bright: true },
  share: { title: 'Want your song up here?', text: 'Press Add Music and pick it. Anyone can play songs in the orbit, so skip this to keep yours private.', target: '.orbit-tools .btn-primary', place: 'orbit' },
  end: { title: 'You’re all set', text: 'My Music is just for you. The orbit is for everyone. To do this again, open My Profile.', bright: true },
};

/** When someone wanders off, this shows the way back. */
const BACK_TO: Record<'music' | 'orbit', Part> = {
  music: { title: 'Go to My Music', text: 'That’s where your own songs live. Only you can see it.', target: '[data-tour="music"]' },
  orbit: { title: 'Go back to the orbit', text: 'Press the logo to carry on.', target: '.portal-top .logo' },
};

type Box = { left: number; top: number; width: number; height: number };
type Spot = { ring: Box | null; card: { left: number; top: number } };

const seen = (el: Element) => {
  const b = el.getBoundingClientRect();
  return b.width > 0 && b.height > 0;
};

/** A tutorial you do for real: it points at the actual buttons and moves on once you have used them. */
export function Tour({ userId, name, facts }: { userId: string; name: string; facts: TourFacts }) {
  const [step, setStep] = useState<TourStep | null>(() => readTour(userId));
  const [spot, setSpot] = useState<Spot | null>(null);
  const card = useRef<HTMLElement>(null);

  const go = useCallback((next: TourStep | null) => {
    saveTour(userId, next);
    setSpot(null);
    setStep(next);
  }, [userId]);
  const next = useCallback(() => {
    if (step) go(STEPS[STEPS.indexOf(step) + 1] ?? null);
  }, [step, go]);

  // Move on when the thing has happened, or when there is nothing to do it with.
  const { songs, playing, inOrbit, orbitSongs, visiting, adding } = facts;
  const began = useRef({ step, songs, added: false });
  useEffect(() => {
    if (began.current.step !== step) began.current = { step, songs, added: false };
    const start = began.current;
    if (step === 'share' && adding) start.added = true;
    const done = step === 'add' ? songs > start.songs
      : step === 'play' ? playing || !songs
        : step === 'warp' ? inOrbit
          : step === 'visit' ? inOrbit && (visiting || !orbitSongs)
            : step === 'back' ? inOrbit && !visiting
              : step === 'share' && start.added && !adding;
    if (done) next();
  }, [step, songs, playing, inOrbit, orbitSongs, visiting, adding, next]);

  // Keep the ring on its button while the page scrolls, loads or changes size.
  const plain = step ? PARTS[step] : null;
  const lost = !!plain?.place && (plain.place === 'orbit' ? !inOrbit : inOrbit);
  const [away, setAway] = useState(false);
  const part = plain && (lost || away) && plain.place ? BACK_TO[plain.place] : plain;
  useEffect(() => {
    if (!plain || !part) return;
    let shown: Element | null = null;
    const place = () => {
      const el = card.current;
      if (!el) return;
      const find = (query?: string) => (query ? [...document.querySelectorAll(query)].find((n) => !n.closest('.arrive-ghost') && seen(n)) ?? null : null);
      if (document.querySelector(BUSY)) return setSpot(null);
      const target = find(part.target);
      // The button is not on this page, so point at the way back instead.
      setAway(plain.place === 'music' && !find(plain.target));
      if (part.target && !target) return setSpot(null);
      const w = el.offsetWidth, h = el.offsetHeight, room = 12;
      let ring: Box | null = null, left = (innerWidth - w) / 2, top = (innerHeight - h) / 2;
      if (target) {
        if (target !== shown) {
          shown = target;
          const b = target.getBoundingClientRect();
          if (b.top < 0 || b.bottom > innerHeight - 80) target.scrollIntoView({ block: 'center' });
        }
        const b = target.getBoundingClientRect();
        ring = { left: b.left - 6, top: b.top - 6, width: b.width + 12, height: b.height + 12 };
        left = b.left + b.width / 2 - w / 2;
        const above = b.top - 20 - h, below = b.bottom + 20;
        top = below + h > innerHeight - room || (b.top > innerHeight * 0.6 && above > room) ? above : below;
      } else if (part.bright) {
        const dock = document.querySelector('.is-docked') ? 100 : 0;
        // Under the song list, clear of the discs.
        left = innerWidth < 760 ? left : innerWidth - w - 20;
        top = innerHeight - h - 70 - dock;
      }
      const to = { left: Math.round(Math.max(room, Math.min(innerWidth - w - room, left))), top: Math.round(Math.max(room, Math.min(innerHeight - h - room, top))) };
      setSpot((was) => (JSON.stringify(was) === JSON.stringify({ ring, card: to }) ? was : { ring, card: to }));
    };
    place();
    const timer = setInterval(place, 150);
    addEventListener('scroll', place, { passive: true });
    addEventListener('resize', place);
    return () => {
      clearInterval(timer);
      removeEventListener('scroll', place);
      removeEventListener('resize', place);
    };
  }, [plain, part]);

  if (!step || !part) return null;
  const hidden = !spot, at = STEPS.indexOf(step), todo = STEPS.length - 2;
  return (
    <div className="tour" style={{ visibility: hidden ? 'hidden' : 'visible' }}>
      {!part.bright && (spot?.ring ? null : <div className="tour-dim" />)}
      {spot?.ring && <div className={part.bright ? 'tour-ring' : 'tour-ring is-dim'} style={spot.ring} />}
      <section ref={card} key={part.title} className="tour-card" aria-label="Tutorial" style={{ left: spot?.card.left ?? 0, top: spot?.card.top ?? 0 }}>
        <div role="status">
          <h2>{step === 'welcome' && name ? `Welcome to orbit, ${name}` : part.title}</h2>
          <p>{part.text}</p>
        </div>
        <div className="tour-row">
          {step === 'welcome' ? (
            <>
              <button type="button" className="rt-link" onClick={() => go(null)}>No thanks</button>
              <button type="button" className="btn btn-primary" onClick={next}>Start</button>
            </>
          ) : step === 'end' ? (
            <button type="button" className="btn btn-primary" onClick={next}>Done</button>
          ) : (
            <>
              <span className="tour-dots" role="img" aria-label={`Step ${at} of ${todo}`}>
                {STEPS.slice(1, -1).map((s, i) => <i key={s} className={i < at ? 'is-done' : undefined} />)}
              </span>
              <button type="button" className="rt-link" onClick={() => go(null)}>End tutorial</button>
              <button type="button" className="btn btn-sm" onClick={next}>Skip</button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
