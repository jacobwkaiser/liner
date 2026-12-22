export type TourStop = 'sun' | 'play' | 'share' | 'friends' | 'home';

type Pose = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
  framing: number;
};

type Subject = {
  position: [number, number, number];
  size: number;
};

// One continuous turn around the system. The last shot faces the same way as
// the resting camera, a full revolution later.
const angles = {
  sun: [0.35, 0.72],
  play: [1.56, 0.4],
  share: [2.84, 0.92],
  friends: [4.65, 0.54],
  home: [Math.PI * 2, 0.76],
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = Math.PI * 2;

/** Sampled by the stage's own frame loop. Never write into the manual camera:
 * even a mid-flight skip can blend back to the user's real view. */
export function createTourCamera(restDistance: number) {
  let stop: TourStop | null = null;
  let previous: TourStop | null = null;
  let emphasis = 0;
  let leaving = 0;
  let pose: Pose | null = null;
  let from: Pose;
  let start = 0;
  let duration = 0;
  let crossing = false;

  return function sample(
    next: TourStop | null,
    now: number,
    base: Pose,
    reduce: boolean,
    width: number,
    height: number,
    scale: number,
    subjectAt: (lead: number) => Subject,
  ) {
    if (!next && !pose) return null;
    if (next !== stop) {
      from = pose ?? base;
      previous = stop;
      leaving = emphasis;
      crossing = Math.hypot(from.x, from.z) > 20 || next === 'friends';
      duration = !next ? (crossing ? 1400 : 700) : crossing ? 2600 : !stop ? 1100 : 1650;
      start = now;
      stop = next;
    }
    const t = reduce ? 1 : Math.min(1, (now - start) / duration);
    if (!stop && t === 1) {
      pose = null;
      return null;
    }
    const s = t * t * (3 - 2 * t);
    const arc = Math.sin(Math.PI * s);
    const drift = reduce ? 0 : Math.sin((now - start) / 4200);
    const [yaw, pitch] = stop ? angles[stop] : [base.yaw, base.pitch];
    const targetYaw = yaw + turn * Math.round((from.yaw - yaw) / turn);
    // Approach covers along the very same inclined ring the track travels on.
    const { position, size } = subjectAt(1 - s);
    const [x, y, z] = stop ? position : [base.x, base.y, base.z];
    const portrait = width < 700 && height >= width;
    const diameter = Math.min(portrait ? 150 : 216, width * 0.32, height * 0.32);
    let distance = base.distance;
    if (stop === 'play' || stop === 'share') {
      distance = Math.max(4.6, (restDistance * scale * size) / diameter);
    } else if (stop === 'sun' || stop === 'friends') {
      distance = Math.max(6.4, Math.min(10.4, (restDistance * scale * size) / (diameter * 0.82)));
    } else if (stop === 'home') {
      distance = 13;
    }

    // On the way to another system, pull far enough back for the galaxy to
    // appear before diving in. Short flights just lift above the orbital plane.
    const travel = mix(from.distance, distance, s);
    pose = {
      x: mix(from.x, x, s),
      y: mix(from.y, y, s) + arc * (crossing ? 5 : 0.65),
      z: mix(from.z, z, s),
      yaw: mix(from.yaw, targetYaw + (stop ? drift * 0.075 : 0), s),
      pitch: mix(from.pitch, pitch + (stop ? drift * 0.025 : 0), s) + arc * 0.15,
      distance: crossing ? mix(travel, 102, arc * arc) : travel + arc * (next ? 2.6 : 0),
      framing: mix(from.framing, stop ? 1 : 0, s),
    };
    // Ease the other planets back into view as we leave a close-up, then
    // dim them again for the next subject. A hard reset here causes a flash.
    const departing = s < 0.3;
    const attention = departing ? previous : stop;
    emphasis = departing ? leaving * (1 - s / 0.3) : stop ? Math.max(0, (s - 0.6) / 0.4) : 0;
    return {
      ...pose,
      offsetX: portrait ? 0 : -Math.min(186, width * 0.25) * pose.framing,
      offsetY: portrait ? -Math.min(136, height * 0.225) * pose.framing : 0,
      ready: t >= (crossing ? 0.84 : 0.76),
      attention,
      emphasis,
    };
  };
}
