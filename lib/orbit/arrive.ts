import type { Scene } from './scene';

/** Room the boxes around the orbit take up. The sun sits in the middle of what is left. */
export function orbitRoom(docked: boolean, side = 254) {
  const small = innerWidth < 760;
  return { right: small ? 0 : side, top: small ? 118 : 92, bottom: (small ? 104 : 62) + (docked ? 60 : 0) };
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Stars rushing past, drawn in big square dots like the rest of the sky. */
function warp(at: { x: number; y: number }) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d') as CanvasRenderingContext2D, px = 3;
  canvas.className = 'arrive';
  const w = (canvas.width = Math.ceil(innerWidth / px)), h = (canvas.height = Math.ceil(innerHeight / px));
  document.body.append(canvas);
  const cx = at.x / px, cy = at.y / px, far = Math.hypot(w, h);
  const colors = ['#ffffff', '#ffffff', '#c3d4ff', '#ffe2cc', '#ff9fd2', '#8fdcff'];
  const stars = Array.from({ length: Math.min(320, Math.round((w * h) / 260)) }, (_, i) => ({ turn: Math.random() * Math.PI * 2, z: Math.random(), color: colors[i % colors.length] }));
  const began = performance.now();
  let last = began, ending = 0, raf = 0;
  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(50, now - last) / 1000, up = Math.min(1, (now - began) / 480), down = ending ? Math.max(0, 1 - (now - ending) / 620) : 1;
    last = now;
    const speed = up * up * down * down;
    g.clearRect(0, 0, w, h);
    for (const s of stars) {
      s.z -= dt * (0.05 + speed * 1.5);
      if (s.z <= 0.04) { s.z = 1; s.turn = Math.random() * Math.PI * 2; }
      const near = (0.05 * far) / s.z, tail = (0.05 * far) / (s.z + 0.015 + speed * 0.2), c = Math.cos(s.turn), n = Math.sin(s.turn);
      g.fillStyle = s.color;
      g.globalAlpha = Math.min(1, (1 - s.z) * 1.6) * Math.min(1, up * 2) * down;
      const steps = Math.min(90, Math.max(1, Math.ceil(near - tail)));
      for (let k = 0; k < steps; k++) {
        const d = near - k;
        // The tail breaks up into dots instead of fading.
        if (k > steps * 0.55 && k % 2) continue;
        g.fillRect(Math.round(cx + c * d), Math.round(cy + n * d), 1, 1);
      }
    }
  };
  raf = requestAnimationFrame(draw);
  return {
    slow() { ending = performance.now(); },
    remove() { cancelAnimationFrame(raf); canvas.remove(); },
  };
}

/** A picture of the page as it stands, scrolled where it is, that nobody can press. */
function ghostOf(page: HTMLElement, at: { x: number; y: number }) {
  const box = page.getBoundingClientRect(), ghost = page.cloneNode(true) as HTMLElement, drawn = page.querySelectorAll('canvas');
  // Copying a page leaves its drawings blank.
  ghost.querySelectorAll('canvas').forEach((c, i) => { if (drawn[i].width && drawn[i].height) c.getContext('2d')?.drawImage(drawn[i], 0, 0); });
  ghost.classList.add('arrive-ghost');
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, transformOrigin: `${at.x - box.left}px ${at.y - box.top}px` });
  page.parentElement?.append(ghost);
  return ghost;
}

let busy = false;

/**
 * The way to the orbit after pressing the logo: you rush forward, the stars stretch into lines, and you
 * drop out at the orbit. `swap` must put the orbit on the page. Until it is ready to be seen it stays
 * hidden, and the ordinary sky should stay behind it.
 */
export async function arrive({ docked, swap, scene, done }: {
  docked: boolean;
  swap: () => void;
  scene: () => Scene | null;
  done: () => void;
}) {
  if (busy) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    swap();
    done();
    return;
  }
  busy = true;
  const room = orbitRoom(docked), at = { x: (innerWidth - room.right) / 2, y: (innerHeight + room.top - room.bottom) / 2 };
  const began = performance.now(), page = document.querySelector<HTMLElement>('.app-main'), stars = warp(at);
  // A picture of the page does the leaving, so the orbit can start loading behind it straight away.
  const ghost = page && ghostOf(page, at);
  document.documentElement.dataset.arriving = 'true';
  try {
    ghost?.animate({ opacity: [1, 0.9, 0], transform: ['none', 'scale(1.06)', 'scale(1.5)'] }, { duration: 480, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'forwards' });
    // Let the first frame of that out before the work begins.
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    swap();
    const from = performance.now();
    while (!scene()?.ready() && performance.now() - from < 5000) await new Promise(requestAnimationFrame);
    const made = scene();
    // Still not here: show the waiting page, which says what is wrong.
    if (!made) return;
    await wait(Math.max(0, 520 - (performance.now() - began)));
    made.approach();
    stars.slow();
    const space = document.querySelector('.orbit-page')?.animate({ opacity: [0, 1] }, { duration: 520, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' });
    await wait(640);
    delete document.documentElement.dataset.arriving;
    space?.cancel();
  } finally {
    delete document.documentElement.dataset.arriving;
    ghost?.remove();
    stars.remove();
    busy = false;
    done();
  }
}
