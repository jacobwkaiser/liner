/**
 * The liquid sun: a ball of molten metal drawn with WebGL, always moving slowly by itself. From afar it is
 * a simple glossy ball. As you come closer its fire shows: swirling bands, bright veins, dark patches,
 * loops of fire off its edge and a ragged corona. It is drawn in the sky's big pixels, over the whole
 * picture, so its dots stay the same size however close you are.
 */
export type SunColors = { core: string; mid: string; edge: string; glow: string };
export const AMBER: SunColors = { core: '#fff3c4', mid: '#ffb347', edge: '#d8431a', glow: '#ff9a3c' };

export type SunView = {
  /** The picture, in dots. */
  width: number;
  height: number;
  /** The middle of the sun and its size, in dots from the top left. */
  x: number;
  y: number;
  r: number;
  yaw: number;
  pitch: number;
  spin: number;
  /** Seconds of slow movement so far. */
  flow: number;
  /** 0 from afar, 1 with every detail. */
  detail: number;
};
export type LiquidSun = { update(view: SunView): void; dispose(): void };

const cLean = Math.cos(-0.34);
const sLean = Math.sin(-0.34);

/** Fills `mat` (column by column, for WebGL) with the turn from what you see to the sun's own surface. */
function turnMatrix(mat: Float32Array, yaw: number, pitch: number, spin: number) {
  const tilt = Math.min(1.2, Math.max(-1.2, pitch - 0.6));
  const ca = Math.cos(yaw + spin), sa = Math.sin(yaw + spin), ct = Math.cos(tilt), st = Math.sin(tilt);
  mat[0] = cLean * ca;
  mat[1] = sLean * ca;
  mat[2] = -sa;
  mat[3] = -cLean * sa * st - sLean * ct;
  mat[4] = -sLean * sa * st + cLean * ct;
  mat[5] = -ca * st;
  mat[6] = cLean * sa * ct - sLean * st;
  mat[7] = sLean * sa * ct + cLean * st;
  mat[8] = ca * ct;
}

/** The corona and the loops of fire end this many sun sizes from the middle. */
export const SUN_REACH = 1.95;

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
uniform float uPx, uT, uNear;
uniform mat3 uRot;
uniform vec3 uCore, uMid, uEdge, uGlowC;

float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float surface(vec3 d) {
  float wob = noise(d * 1.5 + vec3(0, uT * .55, uT * .2)) + .45 * noise(d * 3.1 - vec3(uT * .7, 0, 0)) - .72;
  return 1. + wob * mix(.13, .075, uNear);
}
float map(vec3 p) { float r = length(p); return (r - surface(p / r)) * .8; }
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
float ridge(float n) { return 1. - abs(n * 2. - 1.); }
/** How hot a spot on the surface is, up close. */
float fire(vec3 d) {
  float t = uT * .16;
  vec3 bend = vec3(noise(d * 2.3 + vec3(t, 0, 4.)), noise(d * 2.3 + vec3(7., t, 0)), noise(d * 2.3 + vec3(0, 9., -t))) - .5;
  vec3 s = d + bend * .55;
  vec3 curl = vec3(noise(s * 5.5 + vec3(0, 0, t * 1.6)), noise(s * 5.5 + vec3(3., t * 1.6, 0)), noise(s * 5.5 + vec3(t * 1.6, 5., 0))) - .5;
  // Long bands wind around it, stretched along its spin.
  float band = noise(vec3(s.x * 1.4, s.y * 6.5, s.z * 1.4) + curl * .7 + 11.);
  // Cells of hot metal, with thin bright veins where they meet.
  float cell = noise(s * 7. + curl * 1.3 + vec3(0, t, 0));
  float vein = pow(ridge(noise(s * 4.2 + curl * .9 - vec3(t, 0, 0))), 7.);
  float fine = pow(ridge(noise(d * 12. + curl * 2.4 + vec3(0, 0, t * 2.))), 4.);
  float dark = smoothstep(.6, .74, noise(d * 2.1 + bend * .8 + vec3(20., t * .5, 0)));
  // Small grains of heat, for when you are really close.
  float grain = noise(d * 26. + curl * 3. + vec3(t * 3., 0, 0)) - .5;
  return .06 + .5 * smoothstep(.15, .85, band) + .12 * cell + .3 * vein * (.4 + .9 * band) + .1 * fine + .13 * grain - .34 * dark * (1. - .5 * vein);
}
/** Loops of fire that rise from the surface, hang there and sink back, one after the other. */
float loops(vec2 q, float dotp) {
  float hot = 0.;
  for (int i = 0; i < 9; i++) {
    float k = float(i), life = uT * .035 + k * .381, turn = floor(life), f = fract(life), up = sin(f * 3.14159);
    float a = k * 2.399 + turn * 1.7, y = (hash(vec3(k, turn, 3.)) - .5) * 1.5, m = sqrt(1. - y * y);
    vec3 A = vec3(cos(a) * m, y, sin(a) * m);
    vec3 T = normalize(cross(A, normalize(vec3(hash(vec3(k, turn, 5.)) - .5, .8, hash(vec3(k, turn, 7.)) - .5))));
    A = A * uRot; T = T * uRot;
    float det = T.x * A.y - T.y * A.x;
    if (abs(det) < .3) continue;
    vec2 g = q - A.xy * .97;
    float u = (g.x * A.y - g.y * A.x) / det, v = (T.x * g.y - T.y * g.x) / det;
    if (v < 0. || A.z + u * T.z + v * A.z < 0. && dot(q, q) < 1.) continue;
    float size = (.19 + .2 * hash(vec3(k, turn, 9.))) * (.35 + .65 * up), tall = 1.25;
    float d = length(vec2(u, v / tall)), rag = noise(vec3(u * 9., v * 9. - uT * .5, k * 5.));
    // Several strands to a loop, thinner on the inside, with loose fire between them.
    float on = 0., bent = d - (rag - .5) * .07;
    for (int j = 0; j < 3; j++) on = max(on, (1. - abs(bent - size * (1. - .21 * float(j))) / (.03 + .02 * rag - .007 * float(j))) * (1. - .22 * float(j)));
    on = max(on, .34 * rag * step(bent, size) * smoothstep(size * .45, size * .8, bent));
    if (on > 0.) hot = max(hot, on * up * (1. - .3 * v / size / tall) * smoothstep(.3, .5, abs(det)));
  }
  return hot;
}
void main() {
  vec2 q = (gl_FragCoord.xy - uC) / uPx;
  float dotp = bayer(gl_FragCoord.xy), flat2 = length(q);
  if (flat2 > 1.95) { outColor = vec4(0); return; }
  vec3 ro = vec3(0, 0, 7), rd = normalize(vec3(q, -7.));
  float b = dot(ro, rd), disc = b * b - (49. - 1.3);
  bool hit = false; vec3 p;
  if (disc > 0.) {
    float t = -b - sqrt(disc), far = -b;
    for (int i = 0; i < 26; i++) {
      p = uRot * (ro + rd * t);
      float d = map(p);
      if (d < .005) { hit = true; break; }
      t += max(d, .006);
      if (t > far) break;
    }
  }
  float arc = uNear > .02 ? loops(q, dotp) * uNear : 0.;
  if (hit) {
    vec2 e = vec2(.014, -.014);
    vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    n = n * uRot; // back to the camera's side
    vec3 r = reflect(rd, n), key = normalize(vec3(-.45, .75, .55));
    float diff = max(0., dot(n, key)), facing = max(0., dot(n, -rd));
    // A bright band of sky mirrored in the metal is what makes it read as liquid.
    float mirror = smoothstep(-.12, .05, r.y) * (1. - smoothstep(.18, .75, r.y)) + .8 * smoothstep(.86, .93, dot(r, key));
    float rim = pow(1. - facing, 3.), v = .16 + .3 * diff + .3 * mirror + .2 * rim;
    if (uNear > .02) {
      // Darker towards the edge, then a thin line of white heat.
      float close = fire(normalize(p)) * (.72 + .34 * facing) + .07 * mirror + .06 * diff + .45 * smoothstep(.27, .08, facing);
      // The brightest parts are held back, so it never dazzles.
      close = min(close, .58 + max(0., close - .58) * .55);
      v = mix(v, min(close, .84), uNear);
    }
    v = max(v, arc * .72);
    float steps = mix(11., 9., uNear);
    v = floor(v * steps + dotp) / steps;
    outColor = vec4(ramp(clamp(v, 0., 1.)), 1.);
    return;
  }
  if (arc > .12) {
    float v = floor((.3 + arc * .5) * 9. + dotp) / 9.;
    if (arc * 1.9 > dotp) { outColor = vec4(ramp(v), 1.); return; }
  }
  // The glow hugs the metal, in flat steps broken into dots. Up close it frays into rays.
  vec3 out3 = uRot * vec3(q / flat2, 0.);
  float away = max(0., flat2 - surface(out3)), reach = .42;
  if (uNear > .02) {
    float ray = noise(out3 * 2.6 + vec3(0, uT * .07, away * 1.2)) * .75 + noise(out3 * 7. + vec3(away * 2.5, 0, away * 3. - uT * .16)) * .35;
    reach = mix(reach, .14 + .72 * ray, uNear);
  }
  float g = 1. - smoothstep(0., reach, away);
  g = floor(g * 5. + .35) / 5. * .72;
  float a = step(bayer(gl_FragCoord.xy + 1.), g);
  vec3 tint = mix(uGlowC, mix(uEdge, uMid, smoothstep(.2, .7, g)), uNear * .75);
  outColor = vec4(tint * a, a) * mix(.55, .62, uNear);
}`;

const NAMES = ['uC', 'uPx', 'uT', 'uNear', 'uRot', 'uCore', 'uMid', 'uEdge', 'uGlowC'] as const;

const rgb = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) || 0) / 255);

/** Null when this browser can't draw it. */
export function createLiquidSun(canvas: HTMLCanvasElement, sun: SunColors, onFail: () => void): LiquidSun | null {
  const g = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!g) return null;
  // The graphics chip prepares this in the background, so opening the page never freezes.
  const parallel = g.getExtension('KHR_parallel_shader_compile');
  const uniforms = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  const mat = new Float32Array(9);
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
    g.enable(g.SCISSOR_TEST);
    for (const name of NAMES) uniforms[name] = g.getUniformLocation(program, name);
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
    update({ width, height, x, y, r, yaw, pitch, spin, flow, detail }) {
      if (gone || g.isContextLost() || !begin()) return;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      turnMatrix(mat, yaw, pitch, spin * 0.08);
      const cx = Math.round(x), cy = height - Math.round(y), far = Math.ceil(r * SUN_REACH) + 1;
      g.viewport(0, 0, width, height);
      // Only the part of the picture the sun can reach is worked out.
      g.scissor(cx - far, cy - far, far * 2, far * 2);
      g.uniform2f(uniforms.uC, cx, cy);
      g.uniform1f(uniforms.uPx, r);
      g.uniform1f(uniforms.uT, flow);
      g.uniform1f(uniforms.uNear, detail);
      g.uniformMatrix3fv(uniforms.uRot, false, mat);
      g.drawArrays(g.TRIANGLES, 0, 3);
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
