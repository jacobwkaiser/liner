/**
 * The liquid sun: a ball of molten metal drawn with WebGL. Bass makes it bulge, every part of the song
 * raises its own spikes, and drums send ripples across it and fling off drops. With no music it settles
 * back into a smooth ball. It is drawn in the sky's big pixels and only ever changes brightness slowly,
 * so it never flashes.
 */
import type { SunSettings } from './customize';
import { BANDS, type SoundMoment } from './songSound';
import { globeMatrix, type SunGlobe } from './sunGlobe';

/** The picture reaches this many times past the sun's own size on every side, to fit spikes and glow. */
export const LIQUID_REACH = 3.8;
/** How much bigger the sun gets while music plays. */
const SWELL = 0.55;
const SPIKES = 130;
/** The most dots the picture may be across, so a close-up stays quick to draw. */
const MAX_DOTS = 360;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const toward = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

type Vec = [number, number, number];

/** How the metal is moving right now. The stage feeds it sound; the sun draws it. */
export type SunMotion = {
  hear(ms: number, sound: SoundMoment | null): void;
  /** Turns a direction on screen into one on the sun. Kept up to date by the sun as it is drawn. */
  mat: Float32Array;
  bands: Float32Array;
  hits: Float32Array;
  hitPower: Float32Array;
  drops: Float32Array;
  low: number;
  energy: number;
  glow: number;
  jolt: number;
  flow: number;
  /** The sun's size compared with rest: 1 when quiet. */
  grow: number;
  /** Slow devices draw the metal in bigger dots. */
  coarse: boolean;
};

export function createSunMotion(calm: boolean): SunMotion {
  const power = calm ? 0.45 : 1;
  const speed = new Float32Array(BANDS);
  const spring = new Float32Array(BANDS);
  const thrown = Array.from({ length: 5 }, () => ({ dir: [0, 0, 1] as Vec, age: 9, reach: 0, size: 0 }));
  let nextHit = 0;
  let nextDrop = 0;

  const m: SunMotion = {
    mat: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
    bands: new Float32Array(BANDS),
    hits: new Float32Array(20).fill(9),
    hitPower: new Float32Array(5),
    drops: new Float32Array(20),
    low: 0,
    energy: 0,
    glow: 0,
    jolt: 0,
    flow: 0,
    grow: 1,
    coarse: false,
    hear(ms, sound) {
      const dt = Math.min(0.05, ms / 1000);
      // Springs, so the metal overshoots and jiggles instead of just following.
      for (let i = 0; i < BANDS; i++) {
        const want = sound ? sound.bands[i] : 0;
        for (let k = 0; k < 2; k++) {
          speed[i] += ((want - spring[i]) * 420 - speed[i] * 24) * (dt / 2);
          spring[i] += speed[i] * (dt / 2);
        }
        spring[i] = Math.min(1.25, Math.max(-0.15, spring[i]));
        m.bands[i] = Math.max(0, spring[i]) * power;
      }
      const low = (sound?.low ?? 0) * power;
      m.low = mix(m.low, low, toward(dt, low > m.low ? 0.04 : 0.2));
      m.energy = mix(m.energy, (sound?.energy ?? 0) * power, toward(dt, sound ? 0.7 : 0.35));
      m.glow = mix(m.glow, 0.35 * m.energy + 0.65 * low, toward(dt, 0.28));
      m.grow = mix(m.grow, sound ? 1 + SWELL : 1, toward(dt, 0.6));
      m.jolt *= Math.exp(-dt / 0.3);
      m.flow += dt * (calm ? 0.25 : 0.55 + m.energy * 0.9);

      for (let i = 0; i < 5; i++) {
        m.hits[i * 4 + 3] += dt;
        if (m.hits[i * 4 + 3] > 2) m.hitPower[i] = 0;
      }
      if (sound && sound.hit > 0) {
        // Land on the side you can see.
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * 0.95;
        m.hits.set([...onSun(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)), 0], nextHit * 4);
        m.hitPower[nextHit] = sound.hit * power * 0.8;
        nextHit = (nextHit + 1) % 5;
        if (!calm) {
          m.jolt = Math.max(m.jolt, sound.hit);
          if (sound.hit > 0.55) {
            const side = Math.random() * Math.PI * 2;
            thrown[nextDrop] = {
              dir: onSun(Math.cos(side) * 0.94, Math.sin(side) * 0.94, 0.34),
              age: 0,
              reach: 0.55 + sound.hit * 0.3,
              size: 0.09 + 0.07 * Math.random(),
            };
            nextDrop = (nextDrop + 1) % 5;
          }
        }
      }
      // Up and back down, like a drop thrown off a shaken puddle.
      thrown.forEach((d, i) => {
        d.age += dt;
        const f = d.age / 0.95;
        const far = 0.95 + 4 * f * (1 - f) * d.reach;
        for (let k = 0; k < 3; k++) m.drops[i * 4 + k] = d.dir[k] * far;
        m.drops[i * 4 + 3] = f < 1 ? d.size : 0;
      });
    },
  };
  const onSun = (x: number, y: number, z: number): Vec => {
    const t = m.mat;
    return [t[0] * x + t[3] * y + t[6] * z, t[1] * x + t[4] * y + t[7] * z, t[2] * x + t[5] * y + t[8] * z];
  };
  return m;
}

/* ---------- drawing ---------- */

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
out vec4 outColor;
uniform vec2 uC;
uniform float uPx, uT, uLow, uGlow, uE, uSpikes, uShine;
uniform float uB[16];
uniform vec4 uHit[5];   // where a drum landed, and how long ago
uniform float uHitS[5]; // how hard
uniform vec4 uDrop[5];  // flung drops: position, size
uniform mat3 uRot;
uniform vec3 uCore, uMid, uEdge, uGlowC;
const float PI = 3.14159265359, PHI = 1.61803398875;

float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// The nearest of N evenly spread points on a ball (spherical Fibonacci lattice).
vec4 nearest(vec3 p, float n) {
  float k = max(2., floor(log2(n * PI * sqrt(5.) * (1. - p.z * p.z)) / log2(PHI + 1.)));
  float Fk = pow(PHI, k) / sqrt(5.);
  vec2 F = vec2(round(Fk), round(Fk * PHI));
  vec2 ka = 2. * F / n, kb = 2. * PI * (fract((F + 1.) * PHI) - (PHI - 1.));
  mat2 iB = mat2(ka.y, -ka.x, kb.y, -kb.x) / (ka.y * kb.x - ka.x * kb.y);
  vec2 c = floor(iB * vec2(atan(p.y, p.x), p.z - 1. + 1. / n));
  float best = 8.; vec4 r = vec4(p, 0.);
  for (int s = 0; s < 4; s++) {
    float id = clamp(dot(F, vec2(float(s & 1), float(s >> 1)) + c), 0., n - 1.);
    float ph = 2. * PI * fract(id * PHI), z = 1. - (2. * id + 1.) / n, q = sqrt(1. - z * z);
    vec3 v = vec3(cos(ph) * q, sin(ph) * q, z);
    float d = dot(v - p, v - p);
    if (d < best) { best = d; r = vec4(v, id); }
  }
  return r;
}
float waves(vec3 d) {
  float r = 0.;
  for (int i = 0; i < 5; i++) {
    if (uHitS[i] < .01) continue;
    float x = acos(clamp(dot(d, uHit[i].xyz), -1., 1.)) - uHit[i].w * 2.7;
    r += uHitS[i] * exp(-x * x * 26.) * exp(-uHit[i].w * 1.9);
  }
  return r;
}
float surface(vec3 d) {
  float wob = noise(d * 1.5 + vec3(0, uT * .55, uT * .2)) + .45 * noise(d * 3.1 - vec3(uT * .7, 0, 0)) - .72;
  float h = wob * (.13 + .42 * uLow);
  vec4 s = nearest(d, uSpikes);
  float gap = distance(d, s.xyz), wide = 1.75 / sqrt(uSpikes);
  if (gap < wide) {
    int b = int(mod(s.w * 7., 16.));
    // Spikes come up in patches that wander over the surface. More of the sun joins in as the song gets fuller.
    float patchy = smoothstep(.6 - .5 * uE, .84 - .44 * uE, noise(s.xyz * 1.7 + vec3(uT * .32, 3., -uT * .2)));
    float tall = .74 * uB[b] * patchy + .62 * waves(s.xyz);
    float c = 1. - gap / wide;
    h += min(tall, .95) * c * c * (.35 + .65 * c);
  }
  return 1. + h + .1 * waves(d);
}
float map(vec3 p) {
  float r = length(p), k = r > 1.99 ? r - 1.95 : (r - surface(p / r)) * .42;
  for (int i = 0; i < 5; i++) if (uDrop[i].w > .01) {
    float b = length(p - uDrop[i].xyz) - uDrop[i].w, m = clamp(.5 + .5 * (b - k) / .16, 0., 1.);
    k = mix(b, k, m) - .16 * m * (1. - m);
  }
  return k;
}
float bayer(vec2 p) {
  int x = int(p.x) & 3, y = int(p.y) & 3;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(m[y * 4 + x]) + .5) / 16.;
}
vec3 ramp(float t) {
  vec3 dark = uEdge * .2;
  if (t < .3) return mix(dark, uEdge, t / .3);
  if (t < .6) return mix(uEdge, uMid, (t - .3) / .3);
  if (t < .85) return mix(uMid, uCore, (t - .6) / .25);
  return mix(uCore, vec3(1), min(1., (t - .85) / .2));
}
void main() {
  vec2 q = (gl_FragCoord.xy - uC) / uPx;
  float dotp = bayer(gl_FragCoord.xy);
  float flat2 = length(q);
  if (flat2 > 2.7) { outColor = vec4(0); return; }
  vec3 ro = vec3(0, 0, 7), rd = normalize(vec3(q, -7.));
  float b = dot(ro, rd), disc = b * b - (49. - 5.3), near = 9.;
  bool hit = false; vec3 p; float t = 0.;
  if (disc > 0.) {
    t = -b - sqrt(disc); float far = -b + sqrt(disc);
    for (int i = 0; i < 72; i++) {
      p = uRot * (ro + rd * t);
      float d = map(p);
      if (length(p) < 1.95) near = min(near, d);
      if (d < .006) { hit = true; break; }
      t += max(d, .008);
      if (t > far) break;
    }
  }
  if (hit) {
    vec2 e = vec2(.014, -.014);
    vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    n = n * uRot; // back to the camera's side
    vec3 r = reflect(rd, n), key = normalize(vec3(-.45, .75, .55));
    float high = clamp((length(p) - 1.) * 1.5, 0., 1.);
    float diff = max(0., dot(n, key));
    // A bright band of sky mirrored in the metal is what makes it read as liquid.
    float mirror = smoothstep(-.12, .05, r.y) * (1. - smoothstep(.18, .75, r.y)) + .8 * smoothstep(.86, .93, dot(r, key));
    float rim = pow(1. - max(0., dot(n, -rd)), 3.);
    float v = .16 + .3 * diff + .3 * mirror + .3 * high + .2 * rim + .1 * uGlow;
    v = floor(v * 11. + dotp) / 11.;
    outColor = vec4(ramp(clamp(v, 0., 1.05)), 1.);
    return;
  }
  // The glow hugs whatever shape the metal is in, in flat steps broken into dots.
  float away = min(near * 1.9, max(0., flat2 - .98));
  float g = 1. - smoothstep(0., .42 + .42 * uGlow, away);
  g = floor(g * 5. + .35) / 5. * .72;
  float a = step(bayer(gl_FragCoord.xy + 1.), g);
  outColor = vec4(uGlowC * a, a) * min(1., (.55 + .2 * uGlow) * uShine);
}`;

const NAMES = ['uC', 'uPx', 'uT', 'uLow', 'uGlow', 'uE', 'uSpikes', 'uShine', 'uB', 'uHit', 'uHitS', 'uDrop', 'uRot', 'uCore', 'uMid', 'uEdge', 'uGlowC'] as const;

const rgb = (hex: string): Vec => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) || 0) / 255) as Vec;

/** Null when this browser can't draw it; the ordinary sun is used then. */
export function createLiquidSun(canvas: HTMLCanvasElement, sun: SunSettings, onFail: () => void): SunGlobe | null {
  const g = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!g) return null;
  // The graphics chip prepares this in the background, so opening the page never freezes.
  const parallel = g.getExtension('KHR_parallel_shader_compile');
  const uniforms = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  let program: WebGLProgram | null = null;
  let ready = false;
  let gone = false;

  const prepare = () => {
    ready = false;
    program = g.createProgram();
    if (!program) return;
    for (const [type, source] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = g.createShader(type);
      if (!shader) return;
      g.shaderSource(shader, source);
      g.compileShader(shader);
      g.attachShader(program, shader);
      g.deleteShader(shader);
    }
    g.linkProgram(program);
  };
  const begin = () => {
    if (ready) return true;
    if (!program || (parallel && !g.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))) return false;
    if (!g.getProgramParameter(program, g.LINK_STATUS)) {
      if (!g.isContextLost()) {
        gone = true;
        console.warn('The liquid sun could not be drawn.', g.getProgramInfoLog(program));
        onFail();
      }
      return false;
    }
    g.useProgram(program);
    g.bindVertexArray(g.createVertexArray());
    for (const name of NAMES) uniforms[name] = g.getUniformLocation(program, name);
    g.uniform1f(uniforms.uSpikes, SPIKES);
    g.uniform1f(uniforms.uShine, sun.glowStrength);
    g.uniform3fv(uniforms.uCore, rgb(sun.core));
    g.uniform3fv(uniforms.uMid, rgb(sun.mid));
    g.uniform3fv(uniforms.uEdge, rgb(sun.edge));
    g.uniform3fv(uniforms.uGlowC, rgb(sun.glow));
    ready = true;
    return true;
  };
  const onLost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', prepare);
  prepare();

  return {
    update(yaw, pitch, spin, cssSize = 120, allowResize = true, motion) {
      if (gone || !motion || g.isContextLost() || !begin()) return;
      // One dot for every two on screen, to match the sky. The size only changes once the camera rests.
      const dots = Math.max(24, Math.round(Math.min(MAX_DOTS, (cssSize * LIQUID_REACH) / 2) / (motion.coarse ? 1.5 : 1)));
      if (canvas.width !== dots && (allowResize || !canvas.dataset.ready)) canvas.width = canvas.height = dots;
      const size = canvas.width;
      globeMatrix(motion.mat, yaw, pitch, spin * 0.08 * Math.max(0.15, sun.churn));
      g.viewport(0, 0, size, size);
      g.uniform2f(uniforms.uC, size / 2, size / 2);
      g.uniform1f(uniforms.uPx, (size / 2 / LIQUID_REACH) * motion.grow * (1 + motion.jolt * 0.035));
      g.uniform1f(uniforms.uT, motion.flow);
      g.uniform1f(uniforms.uLow, motion.low);
      g.uniform1f(uniforms.uGlow, motion.glow);
      g.uniform1f(uniforms.uE, motion.energy);
      g.uniform1fv(uniforms.uB, motion.bands);
      g.uniform4fv(uniforms.uHit, motion.hits);
      g.uniform1fv(uniforms.uHitS, motion.hitPower);
      g.uniform4fv(uniforms.uDrop, motion.drops);
      g.uniformMatrix3fv(uniforms.uRot, false, motion.mat);
      g.drawArrays(g.TRIANGLES, 0, 3);
      if (!canvas.dataset.ready) canvas.dataset.ready = '1';
    },
    dispose() {
      if (gone) return;
      gone = true;
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', prepare);
      g.deleteProgram(program);
      // Give the graphics memory back only when the canvas has really left the page.
      setTimeout(() => {
        if (!canvas.isConnected) g.getExtension('WEBGL_lose_context')?.loseContext();
      }, 0);
    },
  };
}
