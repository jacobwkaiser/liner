import { ArrowLeft, ArrowRight, Check, LocateFixed } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TourStop } from './tourCamera';

const copy = {
  sun: {
    title: 'This is your sun',
    body: 'Tap the + to upload a song. Each track gets its own orbit around your sun.',
  },
  play: {
    title: 'Give it a spin',
    body: 'Every cover is a track. Tap one to open it, then hit Play to listen.',
  },
  share: {
    title: 'Share a work in progress',
    body: 'Open a track to add notes or save a new version. Choose Share to make a listening link.',
  },
  friends: {
    title: 'Visit a friend’s orbit',
    body: 'Zoom out to find friends. Tap their sun to fly over, then tap a cover to hear what they’re making.',
  },
  home: {
    title: 'Back in your orbit',
    body: <>Drag to look around. Pinch or scroll to zoom. Tap <LocateFixed size={16} aria-label="Back to centre" /> to fly home anytime.</>,
  },
};

type Props = {
  stops: TourStop[];
  index: number;
  ready: boolean;
  onStep: (index: number) => void;
  onFinish: () => void;
};

export function OrbitTour({ stops, index, ready, onStep, onFinish }: Props) {
  // Keep the outgoing words in place until the card has faded away.
  const [presented, setPresented] = useState(index);
  const { title, body } = copy[stops[presented]];
  const last = presented === stops.length - 1;
  const dialog = useRef<HTMLElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (ready) {
      setPresented(index);
      next.current?.focus({ preventScroll: true });
    } else {
      dialog.current?.focus({ preventScroll: true });
    }
  }, [index, ready]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (e.key === 'Escape') onFinish();
      if (e.key === 'ArrowLeft' && index > 0) onStep(index - 1);
      if (e.key === 'ArrowRight' && index < stops.length - 1) onStep(index + 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [index, stops.length, onFinish, onStep]);

  return (
    <section ref={dialog} tabIndex={-1} className="orbit-tour" role="dialog" aria-modal="true" aria-label="Orbit tour">
      <button type="button" className="tour-skip" onClick={onFinish}>Skip tour</button>
      <div className="tour-card" data-ready={ready} inert={!ready}>
        <div className="tour-route" role="img" aria-label={`Step ${presented + 1} of ${stops.length}`}>
          {stops.map((stop, i) => <span key={stop} aria-current={i === presented ? 'step' : undefined} />)}
        </div>
        <div id="tour-instructions" aria-live="polite" aria-atomic="true">
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        <div className="tour-actions">
          {presented > 0 && (
            <button type="button" onClick={() => onStep(index - 1)}>
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <button type="button" ref={next} className="tour-next" aria-describedby="tour-instructions" onClick={() => index === stops.length - 1 ? onFinish() : onStep(index + 1)}>
            {last ? <>Finish <Check size={16} /></> : <>Next <ArrowRight size={16} /></>}
          </button>
        </div>
      </div>
    </section>
  );
}
