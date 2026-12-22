/**
 * A real 3D star globe: the surface is painted into a flat "map" and wrapped around a
 * sphere drawn with WebGL. Turning the camera turns the sphere, so features foreshorten
 * at the limb, pass around the back and come round again, and looking up or down shows
 * the poles, like spinning a globe.
 */
import type { SunSettings } from './customize';
import type { SunMotion } from './liquidSun';

export type SunGlobe = {
  /** `cssSize` is the on-screen width in CSS pixels. Passing it avoids a layout read every frame. */
  update(yaw: number, pitch: number, spin: number, cssSize?: number, allowResize?: boolean, motion?: SunMotion): void;
  dispose(): void;
};

// Drawing buffer sizes for the star sphere. The canvas only resizes when the star crosses
// one of these steps while zooming, never on every frame.
const SIZE_STEPS = [32, 48, 64, 96, 128, 192, 256, 384, 512, 640];
const TEX_W = 1024;
const TEX_H = 512;
const PITCH0 = 0.6;
const AXIS_LEAN = -0.34;

type RGB = [number, number, number];

function hexRgb(hex: string, fallback = '#808080'): RGB {
  let v = typeof hex === 'string' ? hex.trim() : '';
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  if (!/^#[0-9a-f]{6}$/i.test(v)) v = fallback;
  return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  const k = Math.min(1, Math.max(0, t));
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
}

function rgba(c: RGB, a = 1): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, Math.max(0, a)).toFixed(3)})`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function makeRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1000003) / 1000003;
  };
}

/* ---------- star plasma surface, painted straight onto the globe map ---------- */

function paintPlasma(ctx: CanvasRenderingContext2D, sun: SunSettings, rnd: () => number) {
  const W = TEX_W;
  const H = TEX_H;
  const core = hexRgb(sun.core, '#fff6d8');
  const mid = hexRgb(sun.mid, '#ffb347');
  const edge = hexRgb(sun.edge, '#d8431a');
  const dark = mix(edge, [0, 0, 0], 0.62);
  const deep = mix(edge, [0, 0, 0], 0.86);
  const base = mix(mid, edge, 0.32);
  const bright = mix(core, mid, 0.25);
  const hot = mix(core, [255, 255, 255], 0.35);

  ctx.fillStyle = rgba(base);
  ctx.fillRect(0, 0, W, H);

  // One gradient serves all wrapped copies (gradient coordinates follow the canvas
  // transform at paint time). Tiny blobs are plain dots: a fill is much cheaper than a
  // radial gradient and looks the same at this size.
  const blob = (x: number, y: number, rx: number, ry: number, c0: RGB, a0: number, a1 = 0, inner = 0) => {
    if (rx <= 8) {
      // A smaller, softer dot matches the weight of the old gradient blob.
      ctx.fillStyle = rgba(c0, a0 * 0.42);
      for (const dx of [-W, 0, W]) {
        const px = x + dx;
        if (px + rx < 0 || px - rx > W) continue;
        ctx.beginPath();
        ctx.ellipse(px, y, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    const g = ctx.createRadialGradient(0, 0, rx * inner, 0, 0, rx);
    g.addColorStop(0, rgba(c0, a0));
    g.addColorStop(1, rgba(c0, a1));
    ctx.fillStyle = g;
    for (const dx of [-W, 0, W]) {
      if (x + dx + rx < 0 || x + dx - rx > W) continue;
      ctx.save();
      ctx.translate(x + dx, y);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // broad bright and dark plasma seas
  for (let i = 0; i < 46; i++) {
    const y = rnd() * H;
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.4, Math.cos(lat));
    const rx = (45 + rnd() * 115) * stretch;
    const ry = 34 + rnd() * 74;
    const lit = rnd() < 0.55;
    blob(rnd() * W, y, rx, ry, lit ? bright : mix(mid, edge, 0.9), 0.08 + rnd() * 0.16);
  }

  // churning granulation cells
  for (let i = 0; i < 1000; i++) {
    const y = rnd() * H;
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.35, Math.cos(lat));
    const rx = (2 + rnd() * 7) * stretch;
    const ry = rx * (0.5 + rnd() * 0.5) / stretch;
    const lit = rnd() < 0.52;
    blob(rnd() * W, y, rx, Math.max(1.5, ry), lit ? mix(bright, core, rnd() * 0.4) : dark, 0.07 + rnd() * 0.17);
  }

  // fine bright flecks and dark pores
  for (let i = 0; i < 1000; i++) {
    const y = rnd() * H;
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.4, Math.cos(lat));
    const rx = (0.7 + rnd() * 1.7) * stretch;
    const lit = rnd() < 0.6;
    blob(rnd() * W, y, rx, rx / stretch, lit ? hot : deep, 0.12 + rnd() * 0.28);
  }

  // soft bright plasma rivers twisting over the surface. The softness comes from three
  // stacked strokes (wide and faint, then narrow and brighter) instead of a canvas blur
  // filter, which is very slow to paint.
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x0 = rnd() * W;
    const y0 = H * (0.12 + rnd() * 0.76);
    const len = 60 + rnd() * 160;
    const rise = (rnd() - 0.5) * 90;
    const bend = rise + (rnd() - 0.5) * 70;
    const col = mix(core, [255, 255, 255], 0.3);
    const a = 0.08 + rnd() * 0.13;
    const lw = 2 + rnd() * 6;
    for (const pass of [
      [3.2, 0.2],
      [1.7, 0.3],
      [1, 0.45],
    ]) {
      ctx.strokeStyle = rgba(col, a * pass[1]);
      ctx.lineWidth = lw * pass[0];
      for (const dx of [-W, 0, W]) {
        const px = x0 + dx;
        if (px + len / 2 + lw * 2 < 0 || px - len / 2 - lw * 2 > W) continue;
        ctx.beginPath();
        ctx.moveTo(px - len / 2, y0);
        ctx.quadraticCurveTo(px, y0 + bend, px + len / 2, y0 + rise);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // bright active regions: soft glowing plage with hot flecks and short bright filaments.
  // They are always bright, so no star shows round dark marks on it.
  const regions = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < regions; i++) {
    // the first two sit near the starting face, so the very first view shows surface detail
    const y = i === 0 ? H * 0.42 : i === 1 ? H * 0.6 : H * (0.18 + rnd() * 0.64);
    const lat = (0.5 - y / H) * Math.PI;
    const stretch = 1 / Math.max(0.45, Math.cos(lat));
    const r = i === 0 ? 24 : i === 1 ? 16 : 10 + rnd() * 12;
    const x = i === 0 ? W * 0.38 : i === 1 ? W * 0.6 : rnd() * W;
    for (const dx of [-W, 0, W]) {
      const px = x + dx;
      if (px + r * stretch * 2 < 0 || px - r * stretch * 2 > W) continue;
      ctx.save();
      ctx.translate(px, y);
      ctx.scale(stretch, 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
      glow.addColorStop(0, rgba(hot, 0.24));
      glow.addColorStop(0.55, rgba(bright, 0.11));
      glow.addColorStop(1, rgba(bright, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
      ctx.fill();
      // hot flecks scattered through the region
      for (let f = 0; f < 24; f++) {
        const ang = rnd() * Math.PI * 2;
        const rad = r * (0.12 + rnd() * 0.9);
        ctx.fillStyle = rgba(mix(hot, bright, rnd() * 0.5), 0.16 + rnd() * 0.3);
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(ang) * rad,
          Math.sin(ang) * rad * 0.72,
          0.9 + rnd() * 2.2,
          0.7 + rnd() * 1.5,
          ang,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      // a few bright filaments curling away from the region
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const a0 = rnd() * Math.PI * 2;
        const len = r * (0.7 + rnd() * 1.1);
        ctx.strokeStyle = rgba(hot, 0.1 + rnd() * 0.14);
        ctx.lineWidth = 1 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * r * 0.25, Math.sin(a0) * r * 0.18);
        ctx.quadraticCurveTo(
          Math.cos(a0 + 0.5) * len * 0.55,
          Math.sin(a0 + 0.5) * len * 0.4,
          Math.cos(a0 + 0.25) * len,
          Math.sin(a0 + 0.25) * len * 0.7,
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

const texCache = new Map<string, HTMLCanvasElement>();

function buildTexture(sun: SunSettings): HTMLCanvasElement {
  const key = [sun.core, sun.mid, sun.edge, sun.glow].join('|');
  const hit = texCache.get(key);
  if (hit) return hit;

  const map = document.createElement('canvas');
  map.width = TEX_W;
  map.height = TEX_H;
  const ctx = map.getContext('2d')!;
  const rnd = makeRng(key);
  paintPlasma(ctx, sun, rnd);

  if (texCache.size >= 12) texCache.clear();
  texCache.set(key, map);
  return map;
}

/* ---------- WebGL sphere ---------- */

const cLean = Math.cos(AXIS_LEAN);
const sLean = Math.sin(AXIS_LEAN);

/** Fills `mat` (column by column, for WebGL) with the turn from what you see to the star's own surface. */
export function globeMatrix(mat: Float32Array, yaw: number, pitch: number, spin: number) {
  const tilt = clamp(pitch - PITCH0, -1.2, 1.2);
  // rot = rotZ(AXIS_LEAN) * rotY(yaw + spin) * rotX(-tilt), written out to avoid
  // building several small arrays on every frame.
  const a = yaw + spin;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  // Ry * Rx(-tilt)
  const m00 = ca;
  const m01 = -sa * st;
  const m02 = sa * ct;
  const m10 = 0;
  const m11 = ct;
  const m12 = -st;
  const m20 = -sa;
  const m21 = -ca * st;
  const m22 = ca * ct;
  // Rz(AXIS_LEAN) * above, stored column-major for WebGL.
  mat[0] = cLean * m00 - sLean * m10;
  mat[1] = sLean * m00 + cLean * m10;
  mat[2] = m20;
  mat[3] = cLean * m01 - sLean * m11;
  mat[4] = sLean * m01 + cLean * m11;
  mat[5] = m21;
  mat[6] = cLean * m02 - sLean * m12;
  mat[7] = sLean * m02 + cLean * m12;
  mat[8] = m22;
}

const VERT = `
attribute vec2 aPos;
varying vec2 vP;
void main() {
  vP = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vP;
uniform sampler2D uTex;
uniform mat3 uRot;
uniform vec3 uGlow;
void main() {
  float r2 = dot(vP, vP);
  if (r2 > 1.0) discard;
  float z = sqrt(max(0.0, 1.0 - r2));
  vec3 vn = vec3(vP.x, vP.y, z);
  vec3 n = uRot * vn;
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(n.x, n.z);
  vec2 uv = vec2(0.5 + lon / 6.283185307, 0.5 - lat / 3.141592654);
  vec3 col = texture2D(uTex, uv).rgb;
  // self-luminous ball: gentle limb darkening, a soft key light and a glowing rim
  float light = clamp(dot(vn, normalize(vec3(-0.42, 0.5, 0.76))), 0.0, 1.0);
  float limb = pow(z, 0.55);
  col *= mix(0.46, 1.06, limb);
  col *= mix(0.84, 1.12, light);
  float rim = pow(1.0 - z, 3.0);
  col += uGlow * rim * 0.55;
  // A few flat shades with a dot pattern between them, like an old 256-colour picture.
  vec2 cell = mod(gl_FragCoord.xy, 2.0);
  float dotAt = cell.x < 1.0 ? (cell.y < 1.0 ? 0.125 : 0.875) : (cell.y < 1.0 ? 0.625 : 0.375);
  col = floor(col * 9.0 + dotAt) / 9.0;
  float a = 1.0;
  gl_FragColor = vec4(col * a, a);
}`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function createSunGlobe(canvas: HTMLCanvasElement, sun: SunSettings): SunGlobe | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl =
      (canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'default',
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const g = gl;

  const vs = compile(g, g.VERTEX_SHADER, VERT);
  const fs = compile(g, g.FRAGMENT_SHADER, FRAG);
  const program = g.createProgram();
  if (!vs || !fs || !program) return null;
  g.attachShader(program, vs);
  g.attachShader(program, fs);
  g.linkProgram(program);
  g.deleteShader(vs);
  g.deleteShader(fs);
  if (!g.getProgramParameter(program, g.LINK_STATUS)) {
    g.deleteProgram(program);
    return null;
  }

  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const aPos = g.getAttribLocation(program, 'aPos');
  const uRot = g.getUniformLocation(program, 'uRot');
  const uGlow = g.getUniformLocation(program, 'uGlow');
  const uTex = g.getUniformLocation(program, 'uTex');

  const tex = g.createTexture();
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, tex);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 0);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, buildTexture(sun));
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  g.generateMipmap(g.TEXTURE_2D);

  const glowRgb = hexRgb(sun.glow, '#ffb050').map((n) => (n / 255) * 0.9);
  const spinSpeed = 0.08 * clamp(sun.churn, 0.15, 2.5);

  // Set the fixed GL state once. Every globe has its own context, so it stays set.
  g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.enableVertexAttribArray(aPos);
  g.vertexAttribPointer(aPos, 2, g.FLOAT, false, 0, 0);
  g.activeTexture(g.TEXTURE0);
  g.bindTexture(g.TEXTURE_2D, tex);
  if (uTex) g.uniform1i(uTex, 0);
  g.uniform3f(uGlow, glowRgb[0], glowRgb[1], glowRgb[2]);

  // Reused column-major matrix, so a draw allocates nothing.
  const mat = new Float32Array(9);

  let lastYaw = NaN;
  let lastPitch = NaN;
  let lastSpin = NaN;
  let lost = false;

  return {
    update(yaw: number, pitch: number, spin: number, cssSize?: number, allowResize = true) {
      if (lost || g.isContextLost()) return;
      // Use the size the stage already knows. Reading layout here would force the
      // browser to recalculate the whole stage every frame.
      const cssW = cssSize === undefined ? canvas.getBoundingClientRect().width : cssSize;
      if (cssW < 2) return;
      // One dot for every two on screen, so the star matches the pixel sky.
      const want = cssW / 2;
      let size = SIZE_STEPS[SIZE_STEPS.length - 1];
      for (let i = 0; i < SIZE_STEPS.length; i++) {
        if (SIZE_STEPS[i] >= want) {
          size = SIZE_STEPS[i];
          break;
        }
      }
      let resized = false;
      // While the camera is zooming, keep the current buffer size. Resizing a WebGL canvas
      // mid-gesture causes stutter and flicker; we snap to the right size when it stops.
      if (allowResize && canvas.width !== size) {
        canvas.width = size;
        canvas.height = size;
        resized = true;
      }
      const effSpin = spin * spinSpeed;
      if (!resized && Math.abs(yaw - lastYaw) < 1e-4 && Math.abs(pitch - lastPitch) < 1e-4 && Math.abs(effSpin - lastSpin) < 1e-5) {
        return;
      }
      lastYaw = yaw;
      lastPitch = pitch;
      lastSpin = effSpin;

      globeMatrix(mat, yaw, pitch, effSpin);

      g.viewport(0, 0, canvas.width, canvas.height);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.uniformMatrix3fv(uRot, false, mat);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      if (lost) return;
      lost = true;
      try {
        g.deleteTexture(tex);
        g.deleteBuffer(buf);
        g.deleteProgram(program);
      } catch {
        // context already gone
      }
      // Free the GPU context only when the canvas has really left the page. A rebuild
      // (for example after a look change) reuses the same canvas and its context.
      setTimeout(() => {
        if (canvas.isConnected) return;
        try {
          g.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // ignore
        }
      }, 0);
    },
  };
}
