import type { CartoonLightingMood } from './types';

/**
 * ONIRIA Toon Style — shared constants and helpers for the adult-animation look
 * (thick uniform warm-black outline, flat fills, one-tone cel shadow, optional rim light).
 *
 * The numbers follow the style guide in the v0.6 research notes: outline ≈ 3.4 % of the
 * head height, inner lines ≈ 65 % of the outline, characters animated "on twos" (12 fps)
 * while the camera stays at 60 fps.
 */

export const INK = '#1b1714';
export const MOUTH_DARK = '#3a1414';
export const TEETH = '#f4efe6';
export const TONGUE = '#c8505a';
export const SCLERA = '#fbfaf5';

/** Characters are posed "on twos": every pose is held for 1/12 s. */
export const CHARACTER_FPS = 12;

export function stepTime(time: number, fps = CHARACTER_FPS): number {
  if (!Number.isFinite(time)) return 0;
  return Math.floor(time * fps + 1e-6) / fps;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

export function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if ([r, g, b].some((n) => Number.isNaN(n))) return [160, 140, 130];
    return [r, g, b];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n) || clean.length < 6) return [160, 140, 130];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function mixColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const k = clamp01(t);
  return toHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

export function darken(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex);
  const k = 1 - clamp01(amount);
  return toHex(r * k, g * k, b * k);
}

export function lighten(hex: string, amount: number): string {
  return mixColor(hex, '#ffffff', amount);
}

/** Relative luminance 0..1 (sRGB approximation, enough for ink decisions). */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
}

// ---------------------------------------------------------------------------
// Scene light per mood
// ---------------------------------------------------------------------------

export interface ToonLight {
  /** Unit vector pointing TOWARD the key light, in screen space (y down). */
  dirX: number;
  dirY: number;
  tint: string;
  tintAmount: number;
  shadowTint: string;
  shadowAmount: number;
  /** Rim (back) light color, or null when the mood has no rim. */
  rim: string | null;
  /** Fog / atmosphere color used for depth layers. */
  fog: string;
}

const LIGHTS: Record<CartoonLightingMood, ToonLight> = {
  calido_restaurante: {
    dirX: -0.32,
    dirY: -0.95,
    tint: '#ffcf8a',
    tintAmount: 0.1,
    shadowTint: '#4b2c4a',
    shadowAmount: 0.36,
    rim: null,
    fog: '#e9cfa2',
  },
  noche_onirica: {
    dirX: 0.62,
    dirY: -0.78,
    tint: '#7d86ff',
    tintAmount: 0.26,
    shadowTint: '#17183f',
    shadowAmount: 0.5,
    rim: '#8fe9ff',
    fog: '#27306a',
  },
  amanecer_suave: {
    dirX: -0.8,
    dirY: -0.6,
    tint: '#ffd6c6',
    tintAmount: 0.12,
    shadowTint: '#5f4677',
    shadowAmount: 0.34,
    rim: null,
    fog: '#f1c5b8',
  },
  atardecer_dorado: {
    dirX: 0.84,
    dirY: -0.54,
    tint: '#ffaf66',
    tintAmount: 0.17,
    shadowTint: '#55284f',
    shadowAmount: 0.42,
    rim: '#ffd77e',
    fog: '#e79a6f',
  },
  luz_dia: {
    dirX: -0.42,
    dirY: -0.9,
    tint: '#fff6e0',
    tintAmount: 0.04,
    shadowTint: '#46518a',
    shadowAmount: 0.28,
    rim: null,
    fog: '#cfe4f4',
  },
  penumbra_azul: {
    dirX: 0.5,
    dirY: -0.86,
    tint: '#6d84cc',
    tintAmount: 0.3,
    shadowTint: '#121632',
    shadowAmount: 0.52,
    rim: '#a9c9ff',
    fog: '#1f2b4d',
  },
};

export function getToonLight(mood: CartoonLightingMood | undefined): ToonLight {
  return LIGHTS[mood ?? 'calido_restaurante'] ?? LIGHTS.calido_restaurante;
}

export interface ToonPaint {
  fill: string;
  shadow: string;
  rim: string | null;
}

/** Applies the scene tint to a flat color and derives its single cel-shadow tone. */
export function paintFor(base: string, light: ToonLight, cache?: Map<string, ToonPaint>): ToonPaint {
  const key = base;
  const hit = cache?.get(key);
  if (hit) return hit;
  const fill = mixColor(base, light.tint, light.tintAmount);
  const shadow = mixColor(darken(fill, 0.1), light.shadowTint, light.shadowAmount);
  const rim = light.rim ? mixColor(fill, light.rim, 0.72) : null;
  const paint = { fill, shadow, rim };
  cache?.set(key, paint);
  return paint;
}

// ---------------------------------------------------------------------------
// Deterministic per-character randomness (fixed seed → no "boiling")
// ---------------------------------------------------------------------------

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 PRNG — returns a function producing floats in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Path helpers
// ---------------------------------------------------------------------------

export interface Pt {
  x: number;
  y: number;
}

/** Closed smooth curve through the midpoints of `pts` (each point acts as a control point). */
export function smoothClosedPath(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  const n = pts.length;
  if (n < 3) return;
  const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  ctx.closePath();
}

/** Open polyline drawn with rounded joins (callers set lineJoin = 'round'). */
export function polylinePath(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  if (pts.length === 0) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

/** Samples the quadratic that passes through `a`, `b` (at t = 0.5) and `c`. */
export function sampleBend(a: Pt, b: Pt, c: Pt, segments = 10): Pt[] {
  const cx = 2 * b.x - (a.x + c.x) * 0.5;
  const cy = 2 * b.y - (a.y + c.y) * 0.5;
  const out: Pt[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    out.push({
      x: u * u * a.x + 2 * u * t * cx + t * t * c.x,
      y: u * u * a.y + 2 * u * t * cy + t * t * c.y,
    });
  }
  return out;
}

/** Returns the leading fraction (0..1, by arc length) of a polyline. */
export function slicePolyline(pts: Pt[], from: number, to: number): Pt[] {
  if (pts.length < 2) return pts.slice();
  const lens: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const total = lens[lens.length - 1] || 1;
  const a = clamp01(Math.min(from, to)) * total;
  const b = clamp01(Math.max(from, to)) * total;
  const at = (d: number): Pt => {
    for (let i = 1; i < pts.length; i++) {
      if (lens[i] >= d) {
        const seg = lens[i] - lens[i - 1] || 1;
        const k = (d - lens[i - 1]) / seg;
        return {
          x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k,
          y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k,
        };
      }
    }
    return pts[pts.length - 1];
  };
  const out: Pt[] = [at(a)];
  for (let i = 1; i < pts.length - 1; i++) {
    if (lens[i] > a && lens[i] < b) out.push(pts[i]);
  }
  out.push(at(b));
  return out;
}
