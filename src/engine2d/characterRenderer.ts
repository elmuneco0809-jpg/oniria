import type {
  CartoonAnimationId,
  CartoonCharacterProfile,
  CartoonExpressionId,
  CartoonHairStyle,
  CartoonLightingMood,
  CartoonPerspective,
  CartoonViseme,
} from './types';
import { clamp, type SolvedCartoonPose, type SolvedLimb, type Vec2 } from './skeleton';
import {
  INK,
  MOUTH_DARK,
  SCLERA,
  TEETH,
  TONGUE,
  darken,
  getToonLight,
  hashString,
  lighten,
  luminance,
  mixColor,
  paintFor,
  polylinePath,
  sampleBend,
  seededRandom,
  slicePolyline,
  smoothClosedPath,
  type Pt,
  type ToonLight,
  type ToonPaint,
} from './toonStyle';

export { mixColor } from './toonStyle';

/**
 * ONIRIA Toon Character Renderer (v0.6).
 *
 * Adult-animation cartoon look: one thick warm-black outline around every piece, flat fills,
 * a single cel-shadow band cut by the scene light, optional rim light in night moods,
 * big bulb heads, round eyes with dot pupils, noodle limbs, four-finger hands and bean shoes.
 * Every character gets a fixed per-id seed for small asymmetries, so silhouettes feel
 * hand-drawn without ever "boiling" between frames.
 *
 * Coordinates: local character space, feet on y = 0, +x points where the character faces.
 */
export interface CharacterRenderOptions {
  profile: CartoonCharacterProfile;
  pose: SolvedCartoonPose;
  perspective: CartoonPerspective;
  facing: 1 | -1;
  expression: CartoonExpressionId;
  viseme: CartoonViseme;
  animation: CartoonAnimationId;
  gazeLocal?: Vec2 | null;
  lightingMood?: CartoonLightingMood;
  time?: number;
  showContactShadow?: boolean;
  /** Kept for compatibility; the light direction now comes from the lighting mood. */
  keyLightDir?: 1 | -1;
  /**
   * Multiplier for line thickness. The renderer passes `1 / screenScale^0.75` so lines stay
   * almost constant on screen between a wide shot and an extreme close-up.
   */
  inkScale?: number;
  /**
   * Dream "line boil" 0..1: the outline wobbles slightly every few poses, like hand-drawn
   * animation. Only used in dream moods; waking scenes stay perfectly stable.
   */
  boil?: number;
}

/** Legacy helpers kept for any external caller. */
export function celShadow(hex: string, amount = 0.24): string {
  return mixColor(hex, '#1c1430', amount);
}

export function celHighlight(hex: string, amount = 0.22): string {
  return mixColor(hex, '#fff7e4', amount);
}

// ============================================================================
// DRAW CONTEXT
// ============================================================================

interface Draw {
  ctx: CanvasRenderingContext2D;
  profile: CartoonCharacterProfile;
  pose: SolvedCartoonPose;
  perspective: CartoonPerspective;
  light: ToonLight;
  paints: Map<string, ToonPaint>;
  /** Light direction in the CURRENT drawing frame (rotated with head/limb frames). */
  lx: number;
  ly: number;
  lw: number;
  lwInner: number;
  shadeOffset: number;
  turn: number;
  back: boolean;
  seed: {
    headJitter: number[];
    headTilt: number;
    eyeAsym: number;
    mouthShift: number;
    browAsym: number;
  };
  time: number;
}

function paint(d: Draw, base: string): ToonPaint {
  return paintFor(base, d.light, d.paints);
}

interface ShapeOpts {
  shade?: boolean;
  rim?: boolean;
  outline?: boolean;
  offset?: number;
  lineWidth?: number;
  ink?: string;
}

/** Fills a closed shape with flat color + one cel-shadow band (+ optional rim) and outlines it. */
function paintShape(
  d: Draw,
  build: (ctx: CanvasRenderingContext2D) => void,
  base: string,
  o: ShapeOpts = {}
): void {
  const { ctx } = d;
  const p = paint(d, base);
  const off = o.offset ?? d.shadeOffset;
  ctx.beginPath();
  build(ctx);
  if (o.shade === false || off <= 0.05) {
    ctx.fillStyle = p.fill;
    ctx.fill();
  } else {
    ctx.save();
    ctx.clip();
    const useRim = Boolean(p.rim) && o.rim !== false;
    ctx.fillStyle = useRim ? (p.rim as string) : p.shadow;
    ctx.fillRect(-5000, -5000, 10000, 10000);
    if (useRim) {
      const rw = Math.min(off * 0.42, d.lw * 1.5);
      ctx.save();
      ctx.translate(d.lx * rw, d.ly * rw);
      ctx.beginPath();
      build(ctx);
      ctx.fillStyle = p.shadow;
      ctx.fill();
      ctx.restore();
    }
    ctx.translate(d.lx * off, d.ly * off);
    ctx.beginPath();
    build(ctx);
    ctx.fillStyle = p.fill;
    ctx.fill();
    ctx.restore();
  }
  if (o.outline !== false) {
    ctx.beginPath();
    build(ctx);
    ctx.lineWidth = o.lineWidth ?? d.lw;
    ctx.strokeStyle = o.ink ?? INK;
    ctx.stroke();
  }
}

/** Outlined, shaded tube along a polyline ("noodle" limbs, sleeves, pant legs, braids). */
function paintTube(d: Draw, pts: Pt[], width: number, base: string, o: { shade?: boolean } = {}): void {
  if (pts.length < 2 || width <= 0) return;
  const { ctx } = d;
  const p = paint(d, base);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  polylinePath(ctx, pts);
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + d.lw * 2;
  ctx.stroke();

  if (o.shade === false) {
    ctx.strokeStyle = p.fill;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.strokeStyle = p.rim ?? p.shadow;
  ctx.lineWidth = width;
  ctx.stroke();
  if (p.rim) {
    const s = width * 0.08;
    ctx.translate(d.lx * s, d.ly * s);
    ctx.beginPath();
    polylinePath(ctx, pts);
    ctx.strokeStyle = p.shadow;
    ctx.lineWidth = width * 0.84;
    ctx.stroke();
    ctx.translate(-d.lx * s, -d.ly * s);
  }
  const s2 = width * 0.17;
  ctx.translate(d.lx * s2, d.ly * s2);
  ctx.beginPath();
  polylinePath(ctx, pts);
  ctx.strokeStyle = p.fill;
  ctx.lineWidth = width * 0.66;
  ctx.stroke();
  ctx.restore();
}

/** Simple ink line (inner detail). */
function inkLine(d: Draw, pts: Pt[], width?: number, color: string = INK): void {
  if (pts.length < 2) return;
  const { ctx } = d;
  ctx.beginPath();
  polylinePath(ctx, pts);
  ctx.lineWidth = width ?? d.lwInner;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Runs `fn` inside a translated/rotated frame and keeps the light vector consistent. */
function inFrame(d: Draw, x: number, y: number, angle: number, fn: () => void, sx = 1, sy = 1): void {
  const { ctx } = d;
  const oldLx = d.lx;
  const oldLy = d.ly;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(sx, sy);
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  let lx = oldLx * c - oldLy * s;
  let ly = oldLx * s + oldLy * c;
  lx *= Math.sign(sx) || 1;
  ly *= Math.sign(sy) || 1;
  const len = Math.hypot(lx, ly) || 1;
  d.lx = lx / len;
  d.ly = ly / len;
  try {
    fn();
  } finally {
    ctx.restore();
    d.lx = oldLx;
    d.ly = oldLy;
  }
}

function limbPoints(limb: SolvedLimb): Pt[] {
  return sampleBend(limb.root, limb.mid, limb.end, 10);
}

// ============================================================================
// HEAD GEOMETRY
// ============================================================================

const HEAD_SHAPES: Record<CartoonCharacterProfile['face']['headShape'], number[]> = {
  // radius multipliers at 8 directions: 0 front, 1 front-low (jaw), 2 chin, 3 back-low,
  // 4 back, 5 back-top, 6 top, 7 front-top (forehead)
  ovalada: [1.0, 0.92, 0.97, 0.92, 1.0, 1.03, 1.0, 1.03],
  redondeada: [1.0, 1.0, 1.0, 1.0, 1.0, 1.01, 1.0, 1.01],
  angulosa: [0.97, 1.12, 0.96, 1.12, 0.97, 1.08, 0.98, 1.08],
  corazon: [1.0, 0.84, 1.02, 0.84, 1.0, 1.1, 0.97, 1.1],
  alargada: [1.0, 0.95, 1.0, 0.95, 1.0, 1.02, 1.0, 1.02],
};

function headRadiusMultiplier(d: Draw, theta: number): number {
  const base = HEAD_SHAPES[d.profile.face.headShape] ?? HEAD_SHAPES.ovalada;
  const t = d.turn;
  const mods = base.map((v, k) => {
    let m = v * (1 + d.seed.headJitter[k]);
    // Three-quarter / profile: skull bulges back, face plane flattens, jaw pushes forward
    if (k === 3 || k === 4 || k === 5) m *= 1 + 0.09 * t;
    if (k === 0) m *= 1 - 0.05 * t;
    if (k === 1) m *= 1 + 0.05 * t;
    return m;
  });
  const step = Math.PI / 4;
  let a = theta % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  const i = Math.floor(a / step);
  const f = a / step - i;
  const p0 = mods[(i + 7) % 8];
  const p1 = mods[i % 8];
  const p2 = mods[(i + 1) % 8];
  const p3 = mods[(i + 2) % 8];
  // periodic Catmull-Rom
  const f2 = f * f;
  const f3 = f2 * f;
  return (
    0.5 *
    (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3)
  );
}

function headPoint(d: Draw, theta: number, inflate = 0): Pt {
  const m = d.pose.metrics;
  const r = headRadiusMultiplier(d, theta) * (1 + inflate);
  return {
    x: Math.cos(theta) * m.headWidth * 0.5 * r,
    y: Math.sin(theta) * m.headHeight * 0.5 * r,
  };
}

function headContour(d: Draw, inflate = 0, samples = 36): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < samples; i++) {
    pts.push(headPoint(d, (i / samples) * Math.PI * 2, inflate));
  }
  return pts;
}

// ============================================================================
// EXPRESSIONS
// ============================================================================

interface FaceParams {
  lidTop: number;
  lidBottom: number;
  /** + = inner corners down (angry), - = inner corners up (sad) */
  lidSlant: number;
  browRaise: number;
  browSlant: number;
  browAsym: number;
  pupil: number;
  mouthCurve: number;
  mouthOpen: number;
  mouthWide: number;
  mouthWave: boolean;
  teeth: boolean;
  tongue: boolean;
  happyEyes: boolean;
  sweat: boolean;
  bags: boolean;
  blush: number;
}

function faceParams(expr: CartoonExpressionId): FaceParams {
  const base: FaceParams = {
    lidTop: 0.1,
    lidBottom: 0,
    lidSlant: 0,
    browRaise: 0,
    browSlant: 0,
    browAsym: 0,
    pupil: 1,
    mouthCurve: 0.08,
    mouthOpen: 0,
    mouthWide: 1,
    mouthWave: false,
    teeth: false,
    tongue: false,
    happyEyes: false,
    sweat: false,
    bags: false,
    blush: 0,
  };
  switch (expr) {
    case 'feliz':
      return { ...base, lidTop: 0.08, lidBottom: 0.22, browRaise: 0.25, mouthCurve: 0.85, mouthOpen: 0.32, teeth: true, blush: 0.2 };
    case 'triste':
      return { ...base, lidTop: 0.32, lidSlant: -0.35, browRaise: 0.2, browSlant: -0.55, mouthCurve: -0.7, pupil: 1.05 };
    case 'enojado':
      return { ...base, lidTop: 0.34, lidSlant: 0.42, browRaise: -0.35, browSlant: 0.75, mouthCurve: -0.55, mouthOpen: 0.22, teeth: true, pupil: 0.85 };
    case 'asustado':
      return { ...base, lidTop: 0, browRaise: 0.75, browSlant: -0.5, pupil: 0.5, mouthCurve: -0.25, mouthOpen: 0.42, mouthWave: true, teeth: true, sweat: true };
    case 'sorprendido':
      return { ...base, lidTop: 0, browRaise: 0.85, pupil: 0.62, mouthCurve: 0, mouthOpen: 0.62, mouthWide: 0.55, tongue: true };
    case 'confundido':
      return { ...base, lidTop: 0.24, browRaise: 0.15, browAsym: 0.55, mouthCurve: -0.2, mouthWave: true, mouthWide: 0.75 };
    case 'preocupado':
      return { ...base, lidTop: 0.22, lidSlant: -0.2, browRaise: 0.35, browSlant: -0.6, mouthCurve: -0.35, mouthWave: true, mouthWide: 0.8, sweat: true };
    case 'cansado':
      return { ...base, lidTop: 0.55, lidBottom: 0.1, browRaise: -0.1, mouthCurve: -0.12, mouthWide: 0.8, bags: true };
    case 'risa':
      return { ...base, happyEyes: true, browRaise: 0.45, mouthCurve: 1, mouthOpen: 0.78, mouthWide: 1.18, teeth: true, tongue: true, blush: 0.35 };
    default:
      return base;
  }
}

interface MouthShape {
  open: number;
  wide: number;
  round: boolean;
  teethTop: boolean;
  teethBottom: boolean;
  tongue: boolean;
  pressed: boolean;
}

function visemeShape(v: CartoonViseme): MouthShape | null {
  switch (v) {
    case 'A':
      return { open: 0.75, wide: 1, round: false, teethTop: true, teethBottom: false, tongue: true, pressed: false };
    case 'E':
      return { open: 0.42, wide: 1.1, round: false, teethTop: true, teethBottom: true, tongue: false, pressed: false };
    case 'I':
      return { open: 0.24, wide: 1.12, round: false, teethTop: true, teethBottom: true, tongue: false, pressed: false };
    case 'O':
      return { open: 0.7, wide: 0.55, round: true, teethTop: false, teethBottom: false, tongue: true, pressed: false };
    case 'U':
      return { open: 0.38, wide: 0.36, round: true, teethTop: false, teethBottom: false, tongue: false, pressed: false };
    case 'MBP':
      return { open: 0, wide: 0.82, round: false, teethTop: false, teethBottom: false, tongue: false, pressed: true };
    case 'FV':
      return { open: 0.2, wide: 0.85, round: false, teethTop: true, teethBottom: false, tongue: false, pressed: false };
    case 'CONS':
      return { open: 0.3, wide: 0.9, round: false, teethTop: true, teethBottom: false, tongue: false, pressed: false };
    default:
      return null;
  }
}

// ============================================================================
// HAIR
// ============================================================================

type FringeKind = 'bumps' | 'straight' | 'swoop' | 'part' | 'curls' | 'high' | 'smooth';

interface HairSpec {
  volume: number;
  sideDrop: number;
  hairline: number; // fraction of head height (negative = above center)
  fringe: FringeKind;
  scallop: number;
  back: null | { length: number; width: number; edge: 'straight' | 'wavy' | 'curly' };
  extra: null | 'bun' | 'pigtails' | 'braids' | 'tufts';
  coversEars: boolean;
  buzz: boolean;
  none: boolean;
}

function hairSpecFor(style: CartoonHairStyle): HairSpec {
  const base: HairSpec = {
    volume: 0.08,
    sideDrop: 0.35,
    hairline: -0.31,
    fringe: 'bumps',
    scallop: 0,
    back: null,
    extra: null,
    coversEars: false,
    buzz: false,
    none: false,
  };
  switch (style) {
    case 'corto':
      return { ...base, volume: 0.1, hairline: -0.31 };
    case 'canas':
      return { ...base, volume: 0.07, fringe: 'high', hairline: -0.34 };
    case 'largo':
      return { ...base, volume: 0.1, sideDrop: 0.95, fringe: 'part', hairline: -0.33, back: { length: 1.35, width: 1.04, edge: 'straight' }, coversEars: true };
    case 'lacio':
      return { ...base, volume: 0.08, sideDrop: 0.9, fringe: 'straight', hairline: -0.24, back: { length: 0.75, width: 1.0, edge: 'straight' }, coversEars: true };
    case 'ondulado':
      return { ...base, volume: 0.13, sideDrop: 0.9, fringe: 'swoop', hairline: -0.3, back: { length: 1.1, width: 1.08, edge: 'wavy' }, coversEars: true };
    case 'rizado':
      return { ...base, volume: 0.17, sideDrop: 0.7, fringe: 'curls', hairline: -0.31, scallop: 0.055, back: { length: 0.95, width: 1.1, edge: 'curly' }, coversEars: true };
    case 'muy_rizado':
      return { ...base, volume: 0.34, sideDrop: 1.0, fringe: 'curls', hairline: -0.33, scallop: 0.075, coversEars: true };
    case 'recogido':
      return { ...base, volume: 0.07, fringe: 'smooth', hairline: -0.33, extra: 'bun' };
    case 'coletas':
      return { ...base, volume: 0.08, sideDrop: 0.45, fringe: 'straight', hairline: -0.27, extra: 'pigtails' };
    case 'trenzas':
      return { ...base, volume: 0.07, sideDrop: 0.5, fringe: 'part', hairline: -0.33, extra: 'braids' };
    case 'rapado':
      return { ...base, volume: 0.015, fringe: 'smooth', hairline: -0.34, buzz: true };
    case 'calvicie':
      return { ...base, none: true, extra: 'tufts' };
    default:
      return base;
  }
}

function hairColorFor(profile: CartoonCharacterProfile): string {
  if (profile.hairStyle === 'canas') return mixColor(profile.hairColor, '#d6d7dd', 0.82);
  return profile.hairColor;
}

/** Face center shift (head frame) for the current perspective. */
function faceShift(d: Draw): number {
  return d.pose.metrics.headWidth * 0.33 * d.turn;
}

function buildHairCap(d: Draw, spec: HairSpec, ctx: CanvasRenderingContext2D): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  const fx = faceShift(d);

  if (d.back) {
    const drop = Math.max(1.15, spec.sideDrop + 0.5);
    const a0 = Math.PI - drop;
    const a1 = Math.PI * 2 + drop;
    const steps = 26;
    const outer: Pt[] = [];
    for (let i = 0; i <= steps; i++) outer.push(headPoint(d, a0 + ((a1 - a0) * i) / steps, spec.volume));
    traceScalloped(ctx, outer, spec.scallop * H, true);
    const nape = H * 0.3;
    ctx.quadraticCurveTo(W * 0.2, nape + H * 0.04, 0, nape);
    ctx.quadraticCurveTo(-W * 0.2, nape + H * 0.04, outer[0].x, outer[0].y);
    ctx.closePath();
    return;
  }

  const hy = spec.hairline * H;
  // Turned heads: the cap ends right where the forehead hairline meets the silhouette
  const hairlineAngle = Math.asin(clamp(hy / (H * 0.5 * (1 + spec.volume)), -0.95, 0.95));
  const frontDrop = t > 0.1 ? hairlineAngle + 0.04 : spec.sideDrop;
  const backDrop = spec.sideDrop + (1.15 - spec.sideDrop) * t;
  const a0 = Math.PI - backDrop;
  const a1 = Math.PI * 2 + frontDrop;
  const steps = 28;
  const outer: Pt[] = [];
  for (let i = 0; i <= steps; i++) outer.push(headPoint(d, a0 + ((a1 - a0) * i) / steps, spec.volume));
  traceScalloped(ctx, outer, spec.scallop * H, true);

  const xa = t > 0.1 ? outer[outer.length - 1].x - W * 0.05 : fx + W * 0.36;
  const xb = fx - W * (0.36 + 0.14 * t);
  const end = outer[outer.length - 1];
  const start = outer[0];

  // From the front-lower end of the cap up to the front temple
  ctx.quadraticCurveTo(end.x - W * 0.02, (end.y + hy) * 0.5, xa, hy);

  // Across the forehead (fringe)
  const span = xb - xa;
  switch (spec.fringe) {
    case 'bumps': {
      const n = 4;
      for (let i = 0; i < n; i++) {
        const x0 = xa + (span * i) / n;
        const x1 = xa + (span * (i + 1)) / n;
        const dip = H * (0.075 + (i % 2) * 0.03);
        ctx.quadraticCurveTo((x0 + x1) * 0.5 + span * 0.06, hy + dip * 1.6, x1, hy + (i === n - 1 ? 0 : -H * 0.02));
      }
      break;
    }
    case 'curls': {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x0 = xa + (span * i) / n;
        const x1 = xa + (span * (i + 1)) / n;
        ctx.quadraticCurveTo((x0 + x1) * 0.5, hy + H * 0.13, x1, hy);
      }
      break;
    }
    case 'straight':
      ctx.quadraticCurveTo((xa + xb) * 0.5, hy + H * 0.035, xb, hy);
      break;
    case 'swoop':
      ctx.bezierCurveTo(xa + span * 0.3, hy - H * 0.06, xa + span * 0.55, hy + H * 0.2, xb, hy + H * 0.12);
      break;
    case 'part': {
      const px = fx + W * 0.06;
      ctx.quadraticCurveTo(xa - W * 0.02, hy - H * 0.12, px, -H * 0.36);
      ctx.quadraticCurveTo(xb + W * 0.06, hy - H * 0.1, xb, hy + H * 0.1);
      break;
    }
    case 'high':
      ctx.quadraticCurveTo((xa + xb) * 0.5, hy - H * 0.08, xb, hy);
      break;
    default:
      ctx.quadraticCurveTo((xa + xb) * 0.5, hy - H * 0.03, xb, hy);
  }

  // Back temple down to the start of the cap (sideburn in front view, behind the ear otherwise)
  if (t > 0.1) {
    const earX = -W * (0.16 + 0.08 * t);
    ctx.quadraticCurveTo(earX + W * 0.06, hy + H * 0.16, earX + W * 0.02, H * 0.02);
    ctx.quadraticCurveTo(earX - W * 0.06, H * 0.22, start.x, start.y);
  } else {
    ctx.quadraticCurveTo(xb - W * 0.06, (hy + start.y) * 0.5, start.x, start.y);
  }
  ctx.closePath();
}

/** Traces a polyline either smoothly or as outward "curl" bumps. Starts with moveTo when `move`. */
function traceScalloped(ctx: CanvasRenderingContext2D, pts: Pt[], bump: number, move: boolean): void {
  if (pts.length === 0) return;
  if (move) ctx.moveTo(pts[0].x, pts[0].y);
  else ctx.lineTo(pts[0].x, pts[0].y);
  if (bump <= 0.01) {
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    return;
  }
  for (let i = 1; i < pts.length; i += 2) {
    const a = pts[i - 1];
    const b = pts[Math.min(i + 1, pts.length - 1)];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const len = Math.hypot(mx, my) || 1;
    ctx.quadraticCurveTo(mx + (mx / len) * bump * 2, my + (my / len) * bump * 2, b.x, b.y);
  }
}

/** Long hair mass hanging behind head and body. */
function drawHairBackMass(d: Draw, spec: HairSpec, color: string, sway: number): void {
  if (!spec.back) return;
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  const cx = -W * 0.22 * t;
  const halfW = W * 0.5 * spec.back.width * (1 - 0.18 * t);
  const top = d.back ? -H * 0.46 : -H * 0.3;
  const bottom = H * 0.35 + H * spec.back.length;
  const edge = spec.back.edge;
  paintShape(
    d,
    (ctx) => {
      ctx.moveTo(cx - halfW * 0.9, top);
      ctx.quadraticCurveTo(cx - halfW * 1.05, (top + bottom) * 0.5, cx - halfW * 1.02 + sway * 0.6, bottom);
      const n = edge === 'straight' ? 1 : edge === 'wavy' ? 3 : 5;
      const x0 = cx - halfW * 1.02 + sway * 0.6;
      const x1 = cx + halfW * 1.02 + sway;
      for (let i = 0; i < n; i++) {
        const a = x0 + ((x1 - x0) * i) / n;
        const b = x0 + ((x1 - x0) * (i + 1)) / n;
        const depth = edge === 'straight' ? H * 0.04 : edge === 'wavy' ? H * 0.1 : H * 0.14;
        ctx.quadraticCurveTo((a + b) * 0.5, bottom + depth, b, bottom);
      }
      ctx.quadraticCurveTo(cx + halfW * 1.05, (top + bottom) * 0.5, cx + halfW * 0.9, top);
      ctx.bezierCurveTo(cx + halfW * 0.8, top - H * 0.24, cx - halfW * 0.8, top - H * 0.24, cx - halfW * 0.9, top);
      ctx.closePath();
    },
    color
  );
}

function drawHairExtrasBehind(d: Draw, spec: HairSpec, color: string, sway: number): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  if (spec.extra === 'pigtails') {
    const sides = t > 0.8 ? [-1] : [-1, 1];
    for (const side of sides) {
      const ax = side * W * (0.55 - 0.25 * t) - W * 0.12 * t;
      const ay = -H * 0.05;
      paintShape(
        d,
        (ctx) => {
          ctx.moveTo(ax, ay - H * 0.08);
          ctx.quadraticCurveTo(ax + side * W * 0.32, ay + H * 0.2, ax + side * W * 0.08 + sway * 0.5, ay + H * 0.62);
          ctx.quadraticCurveTo(ax - side * W * 0.06, ay + H * 0.3, ax, ay - H * 0.08);
          ctx.closePath();
        },
        color
      );
      paintShape(d, (ctx) => ctx.ellipse(ax, ay - H * 0.02, W * 0.06, H * 0.05, 0, 0, Math.PI * 2), d.profile.wardrobe.accessoryColor, { shade: false });
    }
  } else if (spec.extra === 'braids') {
    const sides = t > 0.8 ? [-1] : [-1, 1];
    for (const side of sides) {
      const ax = side * W * (0.36 - 0.2 * t) - W * 0.1 * t;
      let y = H * 0.18;
      const seg = H * 0.2;
      for (let i = 0; i < 5; i++) {
        const x = ax + sway * (i / 5) * 0.7;
        paintShape(d, (ctx) => ctx.ellipse(x, y, W * 0.085, seg * 0.62, 0, 0, Math.PI * 2), color, { offset: W * 0.03 });
        y += seg * 0.85;
      }
      paintShape(d, (ctx) => ctx.ellipse(ax + sway * 0.7, y, W * 0.05, H * 0.035, 0, 0, Math.PI * 2), d.profile.wardrobe.accessoryColor, { shade: false });
    }
  }
}

function drawHairExtrasFront(d: Draw, spec: HairSpec, color: string): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  if (spec.extra === 'bun') {
    const bx = -W * 0.12 - W * 0.22 * t;
    const by = -H * 0.5;
    paintShape(d, (ctx) => ctx.ellipse(bx, by, W * 0.2, H * 0.17, 0.2, 0, Math.PI * 2), color);
    inkLine(d, [
      { x: bx - W * 0.1, y: by + H * 0.02 },
      { x: bx + W * 0.02, y: by - H * 0.06 },
      { x: bx + W * 0.11, y: by - H * 0.01 },
    ]);
  } else if (spec.extra === 'tufts') {
    const sides = d.back ? [-1, 1] : t > 0.8 ? [-1] : [-1, 1];
    for (const side of sides) {
      const cx = d.back ? side * W * 0.42 : side > 0 ? W * (0.44 - 0.3 * t) : -W * (0.44 + 0.02 * t);
      if (side > 0 && t > 0.3 && !d.back) continue;
      paintShape(
        d,
        (ctx) => {
          ctx.moveTo(cx, -H * 0.14);
          ctx.quadraticCurveTo(cx + side * W * 0.16, -H * 0.06, cx + side * W * 0.06, H * 0.12);
          ctx.quadraticCurveTo(cx - side * W * 0.04, H * 0.02, cx, -H * 0.14);
          ctx.closePath();
        },
        color
      );
    }
  }
}

// ============================================================================
// FACE
// ============================================================================

function drawEar(d: Draw, x: number, y: number, side: number, skin: string): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const rx = W * 0.085;
  const ry = H * 0.12;
  paintShape(d, (ctx) => ctx.ellipse(x, y, rx, ry, side * 0.15, 0, Math.PI * 2), skin, { offset: rx * 0.35 });
  inkLine(d, [
    { x: x + side * rx * 0.1, y: y - ry * 0.45 },
    { x: x - side * rx * 0.35, y: y - ry * 0.1 },
    { x: x + side * rx * 0.05, y: y + ry * 0.35 },
  ]);
  if (d.profile.wardrobe.accessory === 'aretes') {
    const c = d.profile.wardrobe.accessoryColor;
    paintShape(d, (ctx) => ctx.arc(x, y + ry * 1.15, rx * 0.42, 0, Math.PI * 2), c, { shade: false, lineWidth: d.lwInner });
  }
}

interface EyeSpec {
  cx: number;
  cy: number;
  r: number;
  sx: number;
  /** +1 if the inner corner (toward nose) is on the +x side */
  innerSide: number;
  lidTop: number;
}

function drawEye(d: Draw, e: EyeSpec, fp: FaceParams, gaze: Vec2, skin: string): void {
  const { ctx } = d;
  if (fp.happyEyes) {
    inFrame(d, e.cx, e.cy, 0, () => {
      inkLine(
        d,
        [
          { x: -e.r * 0.85, y: e.r * 0.15 },
          { x: -e.r * 0.35, y: -e.r * 0.45 },
          { x: e.r * 0.35, y: -e.r * 0.45 },
          { x: e.r * 0.85, y: e.r * 0.15 },
        ],
        d.lw * 1.25
      );
    }, e.sx, 1);
    return;
  }

  inFrame(d, e.cx, e.cy, 0, () => {
    const r = e.r;
    const ry = r * 1.06;
    // Sclera
    ctx.beginPath();
    ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = SCLERA;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    // Dot pupil
    const pr = r * 0.2 * fp.pupil;
    const reach = r - pr * 1.6;
    const px = clamp(gaze.x, -1, 1) * reach * 0.85;
    const py = clamp(gaze.y, -1, 1) * reach * 0.7;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();

    // Lids (skin-colored flaps clipped inside the sclera)
    const lidColor = paint(d, skin).fill;
    const lidLine = (y: number, slant: number, top: boolean) => {
      ctx.save();
      ctx.rotate(slant);
      ctx.beginPath();
      if (top) ctx.rect(-r * 2, -ry * 2, r * 4, ry * 2 + y);
      else ctx.rect(-r * 2, y, r * 4, ry * 2);
      ctx.fillStyle = lidColor;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 1.2, y);
      ctx.lineTo(r * 1.2, y);
      ctx.lineWidth = d.lw;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.restore();
    };
    const slant = fp.lidSlant * e.innerSide * 0.55;
    if (e.lidTop > 0.02) lidLine(-ry + 2 * ry * clamp(e.lidTop, 0, 1), slant, true);
    if (fp.lidBottom > 0.02) lidLine(ry - 2 * ry * fp.lidBottom, -slant * 0.3, false);
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = d.lw;
    ctx.strokeStyle = INK;
    ctx.stroke();

    if (fp.bags || d.profile.ageGroup === 'adulto_mayor') {
      ctx.beginPath();
      ctx.arc(0, ry * 0.2, r * 1.05, Math.PI * 0.25, Math.PI * 0.75);
      ctx.lineWidth = d.lwInner * 0.85;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }, e.sx, 1);
}

function drawBrow(d: Draw, e: EyeSpec, fp: FaceParams, asymSign: number, color: string): void {
  const r = e.r;
  const raise = fp.browRaise + fp.browAsym * asymSign + d.seed.browAsym * asymSign;
  const baseY = e.cy - r * 1.45 - raise * r * 0.55;
  const inner = e.cx + e.innerSide * r * 0.7 * e.sx;
  const outer = e.cx - e.innerSide * r * 0.85 * e.sx;
  const slant = fp.browSlant * r * 0.5;
  const thick = d.lw * 1.55 * clamp(d.profile.face.eyebrowThickness, 0.75, 1.35);
  inkLine(
    d,
    [
      { x: outer, y: baseY + r * 0.12 + slant * -0.2 },
      { x: (outer + inner) * 0.5, y: baseY - r * 0.12 },
      { x: inner, y: baseY + slant },
    ],
    thick,
    color
  );
}

function drawNose(d: Draw, x: number, y: number, skin: string): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  const style = d.profile.face.noseStyle;
  const fwd = W * 0.1 * t;
  if (style === 'pequena' && t < 0.5) {
    inkLine(d, [
      { x: x - W * 0.035, y: y + H * 0.01 },
      { x: x, y: y + H * 0.04 },
      { x: x + W * 0.035, y: y + H * 0.01 },
    ]);
    return;
  }
  paintShape(
    d,
    (ctx) => {
      if (style === 'aguilena') {
        ctx.moveTo(x - W * 0.04, y - H * 0.14);
        ctx.quadraticCurveTo(x + W * 0.08 + fwd * 1.3, y - H * 0.1, x + W * 0.05 + fwd * 1.2, y + H * 0.05);
        ctx.quadraticCurveTo(x + W * 0.02, y + H * 0.08, x - W * 0.06, y + H * 0.04);
        ctx.quadraticCurveTo(x - W * 0.07, y - H * 0.06, x - W * 0.04, y - H * 0.14);
      } else if (style === 'definida') {
        ctx.ellipse(x + fwd * 0.55, y - H * 0.02, W * 0.055 + fwd * 0.5, H * 0.085, -0.15 * t, 0, Math.PI * 2);
      } else if (style === 'pequena') {
        ctx.ellipse(x + fwd * 0.5, y + H * 0.01, W * 0.035 + fwd * 0.35, H * 0.04, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(x + fwd * 0.5, y, W * 0.065 + fwd * 0.45, H * 0.06, 0, 0, Math.PI * 2);
      }
    },
    skin,
    { offset: W * 0.025 }
  );
}

function drawMouth(
  d: Draw,
  x: number,
  y: number,
  sx: number,
  fp: FaceParams,
  viseme: CartoonViseme
): void {
  const { ctx } = d;
  const m = d.pose.metrics;
  const W = m.headWidth;
  const baseW = W * 0.42;
  const shape = visemeShape(viseme);
  const curve = fp.mouthCurve;

  const open = shape ? shape.open : fp.mouthOpen;
  const wide = (shape ? shape.wide : fp.mouthWide) * baseW;
  const pressed = shape ? shape.pressed : false;

  inFrame(d, x, y, d.seed.headTilt * 0.6, () => {
    const hw = wide * 0.5;
    if (open < 0.05 || pressed) {
      const lift = -curve * hw * 0.45;
      const pts: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const xx = -hw + 2 * hw * u;
        const bow = (1 - Math.pow(2 * u - 1, 2)) * lift * -1;
        const wave = fp.mouthWave ? Math.sin(u * Math.PI * 3) * hw * 0.08 : 0;
        pts.push({ x: xx, y: lift + bow + wave });
      }
      inkLine(d, pts, pressed ? d.lw * 1.3 : d.lw * 1.1);
      if (Math.abs(curve) > 0.4) {
        // little dimple ticks at the corners
        const s = Math.sign(curve);
        inkLine(d, [{ x: -hw - hw * 0.05, y: lift - s * hw * 0.12 }, { x: -hw + hw * 0.05, y: lift + s * hw * 0.04 }], d.lwInner);
        inkLine(d, [{ x: hw + hw * 0.05, y: lift - s * hw * 0.12 }, { x: hw - hw * 0.05, y: lift + s * hw * 0.04 }], d.lwInner);
      }
      return;
    }

    const h = open * hw * 1.1;
    const round = shape ? shape.round : fp.mouthWide < 0.7;
    const teethTop = shape ? shape.teethTop : fp.teeth;
    const teethBottom = shape ? shape.teethBottom : false;
    const tongue = shape ? shape.tongue : fp.tongue;
    const smile = curve * hw * 0.35;

    const build = (c: CanvasRenderingContext2D) => {
      if (round) {
        c.ellipse(0, 0, hw * 0.9, h * 0.62, 0, 0, Math.PI * 2);
      } else {
        // flat-ish top lip, round bottom; corners follow the smile curve
        c.moveTo(-hw, -smile);
        c.quadraticCurveTo(0, -h * 0.28 + smile * 0.5, hw, -smile);
        c.quadraticCurveTo(hw * 0.85, h * 0.9 - smile * 0.4, 0, h * 0.95);
        c.quadraticCurveTo(-hw * 0.85, h * 0.9 - smile * 0.4, -hw, -smile);
        c.closePath();
      }
    };

    ctx.beginPath();
    build(ctx);
    ctx.fillStyle = MOUTH_DARK;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    build(ctx);
    ctx.clip();
    if (teethTop) {
      ctx.fillStyle = TEETH;
      ctx.fillRect(-hw * 1.2, -h * 1.2, hw * 2.4, h * 1.2 * (round ? 0.75 : 0.55) + h * 0.15);
    }
    if (teethBottom) {
      ctx.fillStyle = TEETH;
      ctx.fillRect(-hw * 1.2, h * 0.68, hw * 2.4, h);
    }
    if (tongue) {
      ctx.beginPath();
      ctx.ellipse(hw * 0.12, h * 0.85, hw * 0.55, h * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = TONGUE;
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    build(ctx);
    ctx.lineWidth = d.lw;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }, sx, 1);
}

function drawFace(d: Draw, opts: CharacterRenderOptions, skin: string): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  const fx = faceShift(d);
  const fp = faceParams(opts.expression);
  const blink = clamp(d.pose.blinkClosure, 0, 1);

  // Gaze in head frame (unit-ish vector)
  let gaze: Vec2 = { x: 0.25 + t * 0.55, y: 0.05 };
  if (opts.gazeLocal) {
    const hc = d.pose.headCenter;
    const gx = opts.gazeLocal.x - hc.x;
    const gy = opts.gazeLocal.y - hc.y;
    const len = Math.hypot(gx, gy) || 1;
    gaze = { x: gx / len, y: (gy / len) * 0.8 };
  }

  const r = W * 0.2 * m.eyeScale;
  const eyeY = -H * 0.03;
  const lidTop = Math.max(fp.lidTop, blink);
  const eyes: EyeSpec[] = [];
  if (t < 0.2) {
    eyes.push({ cx: fx - r * 0.98, cy: eyeY + d.seed.eyeAsym * r * 0.1, r: r * (1 + d.seed.eyeAsym * 0.06), sx: 1, innerSide: 1, lidTop });
    eyes.push({ cx: fx + r * 0.98, cy: eyeY, r: r * (1 - d.seed.eyeAsym * 0.06), sx: 1, innerSide: -1, lidTop });
  } else if (t < 0.8) {
    eyes.push({ cx: fx - r * 0.9, cy: eyeY, r, sx: 1, innerSide: 1, lidTop });
    eyes.push({ cx: fx + r * 0.78, cy: eyeY - r * 0.02, r: r * 0.98, sx: 0.66, innerSide: -1, lidTop });
  } else {
    eyes.push({ cx: fx - r * 0.05, cy: eyeY, r: r * 0.96, sx: 0.6, innerSide: 1, lidTop });
  }

  // Blush & freckles under everything
  const blush = clamp((d.profile.face.blushIntensity ?? 0) + fp.blush, 0, 1);
  if (blush > 0.05) {
    d.ctx.fillStyle = `rgba(236, 110, 120, ${0.12 + blush * 0.28})`;
    for (const e of eyes) {
      d.ctx.beginPath();
      d.ctx.ellipse(e.cx - e.innerSide * r * 0.2, eyeY + r * 1.55, r * 0.7 * e.sx, r * 0.36, 0, 0, Math.PI * 2);
      d.ctx.fill();
    }
  }
  if (d.profile.face.freckles) {
    d.ctx.fillStyle = withAlphaInk(0.55);
    for (const e of eyes) {
      for (let i = 0; i < 4; i++) {
        d.ctx.beginPath();
        d.ctx.arc(e.cx + (i - 1.5) * r * 0.28 * e.sx, eyeY + r * 1.45 + (i % 2) * r * 0.18, Math.max(0.5, d.lwInner * 0.45), 0, Math.PI * 2);
        d.ctx.fill();
      }
    }
  }

  // Facial hair (beard) sits under the features
  const fh = d.profile.face.facialHair ?? 'ninguno';
  const hairCol = hairColorFor(d.profile);
  if (fh === 'barba_corta') {
    const a0 = 0.06 * Math.PI;
    const a1 = (0.94 - 0.2 * t) * Math.PI;
    paintShape(
      d,
      (ctx) => {
        const outer: Pt[] = [];
        for (let i = 0; i <= 14; i++) outer.push(headPoint(d, a0 + ((a1 - a0) * i) / 14, 0.04));
        traceScalloped(ctx, outer, 0, true);
        ctx.quadraticCurveTo(fx - W * 0.32, H * 0.06, fx - W * 0.1, H * 0.16);
        ctx.quadraticCurveTo(fx + W * 0.08, H * 0.12, fx + W * 0.32, H * 0.08);
        ctx.closePath();
      },
      mixColor(hairCol, skin, 0.15),
      { lineWidth: d.lwInner }
    );
  }

  const noseY = eyeY + r * 1.0;
  const mouthX = fx + W * 0.02 * t + d.seed.mouthShift * W * (1 - t * 0.7);
  const mouthY = H * 0.29;
  const mouthSx = t > 0.8 ? 0.55 : t > 0.2 ? 0.78 : 1;

  drawMouth(d, mouthX, mouthY, mouthSx, fp, opts.viseme);

  if (fh === 'bigote') {
    paintShape(
      d,
      (ctx) => {
        const mx = mouthX;
        const my = mouthY - H * 0.07;
        ctx.moveTo(mx - W * 0.17 * mouthSx, my + H * 0.04);
        ctx.quadraticCurveTo(mx - W * 0.1 * mouthSx, my - H * 0.05, mx, my - H * 0.02);
        ctx.quadraticCurveTo(mx + W * 0.1 * mouthSx, my - H * 0.05, mx + W * 0.17 * mouthSx, my + H * 0.04);
        ctx.quadraticCurveTo(mx, my + H * 0.02, mx - W * 0.17 * mouthSx, my + H * 0.04);
        ctx.closePath();
      },
      hairCol,
      { lineWidth: d.lwInner }
    );
  }

  // Eyes: far eye first so the nose and near eye overlap it
  const ordered = [...eyes].sort((a, b) => b.cx - a.cx);
  for (const e of ordered) drawEye(d, e, fp, gaze, skin);

  const browColor = mixColor(hairCol, INK, luminance(hairCol) > 0.55 ? 0.45 : 0.7);
  eyes.forEach((e, i) => drawBrow(d, e, fp, i === 0 ? 1 : -1, browColor));

  drawNose(d, fx + W * 0.02 * t, noseY, skin);

  if (d.profile.wardrobe.accessory === 'lentes') {
    const c = d.profile.wardrobe.accessoryColor;
    for (const e of eyes) {
      d.ctx.beginPath();
      d.ctx.ellipse(e.cx, e.cy, e.r * 1.14 * e.sx, e.r * 1.14, 0, 0, Math.PI * 2);
      d.ctx.lineWidth = d.lw * 2.0;
      d.ctx.strokeStyle = INK;
      d.ctx.stroke();
      d.ctx.lineWidth = d.lw * 0.95;
      d.ctx.strokeStyle = c;
      d.ctx.stroke();
    }
    if (eyes.length === 2) {
      const [a, b] = [...eyes].sort((p, q) => p.cx - q.cx);
      inkLine(d, [{ x: a.cx + a.r * 1.1 * a.sx, y: eyeY - r * 0.1 }, { x: b.cx - b.r * 1.1 * b.sx, y: eyeY - r * 0.1 }], d.lw * 1.2);
    }
    if (t > 0.2) {
      const back = [...eyes].sort((p, q) => p.cx - q.cx)[0];
      inkLine(d, [{ x: back.cx - back.r * 1.2 * back.sx, y: eyeY }, { x: -W * 0.2, y: eyeY + H * 0.02 }], d.lw * 1.2);
    }
  }

  if (fp.sweat) {
    const sx = fx + W * 0.3;
    const sy = -H * 0.24;
    paintShape(
      d,
      (ctx) => {
        ctx.moveTo(sx, sy - H * 0.07);
        ctx.quadraticCurveTo(sx + W * 0.05, sy, sx, sy + H * 0.03);
        ctx.quadraticCurveTo(sx - W * 0.05, sy, sx, sy - H * 0.07);
        ctx.closePath();
      },
      '#9fd8ff',
      { shade: false, lineWidth: d.lwInner }
    );
  }

  if (d.profile.ageGroup === 'adulto_mayor') {
    inkLine(d, [
      { x: fx - W * 0.16, y: -H * 0.3 },
      { x: fx, y: -H * 0.32 },
      { x: fx + W * 0.16, y: -H * 0.3 },
    ], d.lwInner * 0.85);
  }
}

function withAlphaInk(a: number): string {
  return `rgba(27, 23, 20, ${a})`;
}

// ============================================================================
// HEAD (shape + face + hair + headwear)
// ============================================================================

function drawHead(d: Draw, opts: CharacterRenderOptions, skin: string): void {
  const pose = d.pose;
  const m = pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  const spec = hairSpecFor(d.profile.hairStyle);
  const hairCol = hairColorFor(d.profile);
  const angle = pose.headTilt + pose.torsoTilt * 0.35 + d.seed.headTilt;

  inFrame(d, pose.headCenter.x, pose.headCenter.y, angle, () => {
    // Ears that stick out of the silhouette (front & back views) go behind the head
    if (t < 0.2) {
      if (!spec.coversEars || d.back) {
        drawEar(d, -W * 0.49, -H * 0.0, -1, skin);
        drawEar(d, W * 0.49, -H * 0.0, 1, skin);
      }
    }

    // Hair extras that hang behind the skull
    if (!d.back) drawHairExtrasFront(d, { ...spec, extra: spec.extra === 'bun' ? 'bun' : null }, hairCol);

    paintShape(d, (ctx) => smoothClosedPath(ctx, headContour(d)), skin, { offset: W * 0.07 });

    if (!d.back) drawFace(d, opts, skin);

    if (!spec.none) {
      const cap = spec.buzz ? mixColor(skin, hairCol, 0.62) : hairCol;
      paintShape(d, (ctx) => buildHairCap(d, spec, ctx), cap, {
        offset: W * 0.06,
        lineWidth: spec.buzz ? d.lwInner : d.lw,
      });
      // a couple of inner strand lines for texture on bigger styles
      if (!spec.buzz && !d.back && spec.volume >= 0.1) {
        inkLine(d, [
          { x: -W * 0.18 - W * 0.1 * t, y: -H * 0.42 },
          { x: -W * 0.05 - W * 0.12 * t, y: -H * 0.33 },
        ]);
      }
    }
    if (spec.extra === 'tufts') drawHairExtrasFront(d, spec, hairCol);

    // Ear on the side of the head (3/4 and profile) — on top of short hair
    if (t >= 0.2 && !d.back && !spec.coversEars) {
      drawEar(d, -W * (0.16 + 0.06 * t), H * 0.03, -1, skin);
    }

    if (d.profile.wardrobe.accessory === 'gorra') drawCap(d);
  });
}

function drawCap(d: Draw): void {
  const m = d.pose.metrics;
  const W = m.headWidth;
  const H = m.headHeight;
  const t = d.turn;
  const c = d.profile.wardrobe.accessoryColor;
  const a0 = Math.PI * 1.02;
  const a1 = Math.PI * 1.98;
  paintShape(
    d,
    (ctx) => {
      const pts: Pt[] = [];
      for (let i = 0; i <= 18; i++) pts.push(headPoint(d, a0 + ((a1 - a0) * i) / 18, 0.12));
      traceScalloped(ctx, pts, 0, true);
      ctx.quadraticCurveTo(0, -H * 0.12, pts[0].x, pts[0].y);
      ctx.closePath();
    },
    c
  );
  if (d.back) return;
  const vx = faceShift(d) + W * 0.2 * t;
  paintShape(
    d,
    (ctx) => {
      if (t < 0.2) {
        ctx.ellipse(vx, -H * 0.2, W * 0.42, H * 0.08, 0, 0, Math.PI);
      } else {
        ctx.moveTo(vx - W * 0.1, -H * 0.22);
        ctx.quadraticCurveTo(vx + W * 0.45, -H * 0.24, vx + W * 0.5, -H * 0.15);
        ctx.quadraticCurveTo(vx + W * 0.2, -H * 0.12, vx - W * 0.1, -H * 0.16);
        ctx.closePath();
      }
    },
    darken(c, 0.15)
  );
}

// ============================================================================
// BODY
// ============================================================================

interface TorsoFrame {
  u: Vec2; // up
  n: Vec2; // forward
}

function torsoFrame(pose: SolvedCartoonPose): TorsoFrame {
  const ux = pose.neckBase.x - pose.pelvis.x;
  const uy = pose.neckBase.y - pose.pelvis.y;
  const len = Math.hypot(ux, uy) || 1;
  const u = { x: ux / len, y: uy / len };
  return { u, n: { x: -u.y, y: u.x } };
}

function at(p: Vec2, f: TorsoFrame, fwd: number, up: number): Pt {
  return { x: p.x + f.n.x * fwd + f.u.x * up, y: p.y + f.n.y * fwd + f.u.y * up };
}

function fitMul(d: Draw): number {
  const fit = d.profile.wardrobe.fit;
  return fit === 'ajustado' ? 0.94 : fit === 'holgado' ? 1.12 : 1;
}

function bellyMul(d: Draw): number {
  const b = d.profile.build;
  return b === 'corpulenta' ? 1.3 : b === 'robusta' ? 1.16 : b === 'delgada' ? 0.95 : 1;
}

/** Torso silhouette points from neck to hem. `hemDrop` measured below the pelvis. */
function torsoPoints(d: Draw, hemDrop: number, flare = 1, inflate = 0): Pt[] {
  const pose = d.pose;
  const m = pose.metrics;
  const f = torsoFrame(pose);
  const t = d.turn;
  const widthK = (1 - 0.32 * t) * fitMul(d) * (1 + inflate);
  const sw = m.shoulderHalfWidth * widthK;
  const ww = m.waistHalfWidth * widthK * bellyMul(d);
  const hw = m.hipHalfWidth * widthK;
  const belly = (bellyMul(d) - 1) * m.waistHalfWidth * 1.2 + t * m.waistHalfWidth * 0.12;
  const neckW = m.headWidth * 0.17;
  const shift = t * m.shoulderHalfWidth * 0.08;
  const chestFwd = t * m.shoulderHalfWidth * 0.16;
  const hemC = { x: pose.pelvis.x, y: pose.pelvis.y };
  return [
    at(pose.neckBase, f, neckW + shift, -1),
    at(pose.chest, f, sw + shift + chestFwd, 1),
    at(pose.chest, f, sw * 0.96 + shift + chestFwd, -m.torsoLength * 0.18),
    at(pose.waist, f, ww + shift + belly, 0),
    at(hemC, f, hw * flare + shift * 0.5 + belly * 0.5, -hemDrop * 0.4),
    at(hemC, f, hw * flare * 1.02 + shift * 0.5, -hemDrop),
    at(hemC, f, -hw * flare * 1.02 + shift * 0.5, -hemDrop),
    at(hemC, f, -hw * flare + shift * 0.5, -hemDrop * 0.4),
    at(pose.waist, f, -ww + shift - t * ww * 0.08, 0),
    at(pose.chest, f, -sw * 0.96 + shift, -m.torsoLength * 0.18),
    at(pose.chest, f, -sw + shift, 1),
    at(pose.neckBase, f, -neckW + shift, -1),
  ];
}

function drawLeg(d: Draw, limb: SolvedLimb, isFar: boolean): void {
  const m = d.pose.metrics;
  const w = d.profile.wardrobe;
  const pts = limbPoints(limb);
  const skin = isFar ? darken(d.profile.skinTone, 0.08) : d.profile.skinTone;
  const legW = m.thighRadius * 2;
  const pantW = legW * 1.55 * fitMul(d);
  const pantColor = isFar ? darken(w.bottomColor, 0.08) : w.bottomColor;
  const bottom = w.bottom;
  const longPants = bottom === 'pantalon' || bottom === 'mezclilla' || bottom === 'pijama';
  const isDress = w.top === 'vestido' || w.top === 'abrigo';

  if (longPants) {
    paintTube(d, pts, pantW * (bottom === 'pijama' ? 1.12 : 1), pantColor);
    if (w.rolledCuffs) {
      const cuff = slicePolyline(pts, 0.86, 0.96);
      paintTube(d, cuff, pantW * 1.12, lighten(pantColor, 0.18));
    }
    if (bottom === 'mezclilla') {
      const seam = slicePolyline(pts, 0.15, 0.85);
      inkLine(d, seam.map((p) => ({ x: p.x + pantW * 0.18, y: p.y })), d.lwInner * 0.7, darken(pantColor, 0.35));
    }
  } else {
    paintTube(d, pts, legW, skin);
    if (bottom === 'shorts') {
      paintTube(d, slicePolyline(pts, 0, 0.42), pantW * 1.08, pantColor);
    } else if (bottom === 'ninguno' && !isDress && w.top !== 'pijama') {
      // underwear-free fallback: keep a short neutral trunk so legs read as clothed
      paintTube(d, slicePolyline(pts, 0, 0.2), pantW, darken(pantColor, 0.1));
    }
  }
  drawShoe(d, limb, isFar);
}

function drawShoe(d: Draw, limb: SolvedLimb, isFar: boolean): void {
  const m = d.pose.metrics;
  const w = d.profile.wardrobe;
  const t = d.turn;
  const ankle = limb.end;
  const groundY = limb.tip.y;
  const L = m.footLen;
  const proj = 0.55 + 0.45 * t;
  const heel = ankle.x - L * 0.22 * proj;
  const toe = ankle.x + L * 0.78 * proj;
  const top = Math.min(ankle.y - L * 0.06, groundY - L * 0.34);
  const color = w.footwear === 'descalzo' ? d.profile.skinTone : isFar ? darken(w.footwearColor, 0.08) : w.footwearColor;
  const h = groundY - top;

  if (w.footwear === 'botas') {
    paintTube(d, [{ x: ankle.x, y: ankle.y - L * 0.45 }, { x: ankle.x, y: ankle.y }], m.calfRadius * 2.6, color);
  }

  paintShape(
    d,
    (ctx) => {
      ctx.moveTo(heel, groundY);
      ctx.lineTo(toe - h * 0.4, groundY);
      ctx.quadraticCurveTo(toe + h * 0.25, groundY, toe, groundY - h * 0.55);
      ctx.quadraticCurveTo(toe - L * 0.12 * proj, top - h * 0.05, ankle.x + L * 0.12 * proj, top);
      ctx.quadraticCurveTo(heel - h * 0.2, top, heel - h * 0.12, groundY - h * 0.45);
      ctx.quadraticCurveTo(heel - h * 0.1, groundY, heel, groundY);
      ctx.closePath();
    },
    color,
    { offset: h * 0.18 }
  );

  if (w.footwear === 'tenis') {
    // white rubber sole stripe + lace tick
    paintShape(
      d,
      (ctx) => {
        ctx.moveTo(heel - h * 0.08, groundY - h * 0.22);
        ctx.lineTo(toe + h * 0.08, groundY - h * 0.22);
        ctx.quadraticCurveTo(toe + h * 0.2, groundY, toe - h * 0.3, groundY + d.lw * 0.2);
        ctx.lineTo(heel, groundY + d.lw * 0.2);
        ctx.quadraticCurveTo(heel - h * 0.12, groundY, heel - h * 0.08, groundY - h * 0.22);
        ctx.closePath();
      },
      '#f3efe6',
      { shade: false, lineWidth: d.lwInner }
    );
    inkLine(d, [{ x: ankle.x + L * 0.18 * proj, y: top + h * 0.2 }, { x: ankle.x + L * 0.34 * proj, y: top + h * 0.32 }]);
  } else if (w.footwear === 'sandalias') {
    inkLine(d, [{ x: ankle.x, y: top + h * 0.3 }, { x: toe - h * 0.4, y: groundY - h * 0.5 }], d.lw * 1.4, darken(color, 0.4));
  }
}

function drawPantsHips(d: Draw): void {
  const w = d.profile.wardrobe;
  if (w.top === 'vestido') return;
  const pose = d.pose;
  const m = pose.metrics;
  const f = torsoFrame(pose);
  const t = d.turn;
  const bottom = w.bottom;
  const color = bottom === 'ninguno' ? darken(w.bottomColor, 0.1) : w.bottomColor;
  const k = (1 - 0.3 * t) * fitMul(d);
  const hw = m.hipHalfWidth * k + m.thighRadius * 0.9;
  const crotch = m.pelvisHeight * 0.75;

  if (bottom === 'falda') {
    const len = m.thighLen * 0.95;
    paintShape(
      d,
      (ctx) => {
        const a = at(pose.waist, f, hw * 0.9, 2);
        const b = at(pose.waist, f, -hw * 0.9, 2);
        const c = at(pose.pelvis, f, -hw * 1.35, -len);
        const e = at(pose.pelvis, f, hw * 1.35, -len);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(e.x, e.y);
        ctx.quadraticCurveTo((e.x + c.x) * 0.5, (e.y + c.y) * 0.5 + m.thighLen * 0.08, c.x, c.y);
        ctx.lineTo(b.x, b.y);
        ctx.closePath();
      },
      color
    );
    return;
  }
  paintShape(
    d,
    (ctx) =>
      smoothClosedPath(ctx, [
        at(pose.waist, f, hw * 0.95, 3),
        at(pose.pelvis, f, hw * 1.05, 0),
        at(pose.pelvis, f, hw * 0.7, -crotch),
        at(pose.pelvis, f, 0, -crotch * 1.05),
        at(pose.pelvis, f, -hw * 0.7, -crotch),
        at(pose.pelvis, f, -hw * 1.05, 0),
        at(pose.waist, f, -hw * 0.95, 3),
      ]),
    color
  );
}

function drawTorso(d: Draw): void {
  const pose = d.pose;
  const m = pose.metrics;
  const w = d.profile.wardrobe;
  const t = d.turn;
  const f = torsoFrame(pose);
  const top = w.top;
  const hemDrop =
    top === 'vestido'
      ? m.thighLen * 0.95
      : top === 'abrigo'
        ? m.thighLen * 0.62
        : top === 'sudadera' || top === 'pijama'
          ? m.pelvisHeight * 0.45
          : m.pelvisHeight * 0.18;
  const flare = top === 'vestido' ? 1.55 : top === 'abrigo' ? 1.25 : top === 'sudadera' ? 1.06 : 1;

  // Hoodie hood mass behind the neck
  if (top === 'sudadera') {
    const hb = at(pose.neckBase, f, -m.shoulderHalfWidth * (0.15 + 0.45 * t), -m.headHeight * 0.06);
    paintShape(d, (ctx) => ctx.ellipse(hb.x, hb.y, m.headWidth * (0.42 - 0.12 * t), m.headHeight * 0.2, 0, 0, Math.PI * 2), darken(w.topColor, 0.06));
  }

  const pts = torsoPoints(d, hemDrop, flare);
  paintShape(d, (ctx) => smoothClosedPath(ctx, pts), w.topColor, { offset: m.shoulderHalfWidth * 0.2 });

  if (d.back) {
    if (w.outerLayer === 'mandil') {
      const a = at(pose.waist, f, -m.waistHalfWidth * 0.9, 0);
      const b = at(pose.waist, f, m.waistHalfWidth * 0.9, 0);
      inkLine(d, [a, b], d.lw * 1.6, w.outerColor);
    }
    return;
  }

  const front = (fwd: number, up: number, base: Vec2 = pose.chest) => at(base, f, fwd + t * m.shoulderHalfWidth * 0.32, up);

  // Necklines & clothing details
  if (top === 'camisa' || top === 'uniforme' || top === 'abrigo') {
    const nc = at(pose.neckBase, f, t * m.shoulderHalfWidth * 0.2, -2);
    for (const side of t > 0.5 ? [1] : [-1, 1]) {
      paintShape(
        d,
        (ctx) => {
          ctx.moveTo(nc.x, nc.y + 2);
          ctx.lineTo(nc.x + side * m.headWidth * 0.2, nc.y - 1);
          ctx.lineTo(nc.x + side * m.headWidth * 0.12, nc.y + m.torsoLength * 0.16);
          ctx.closePath();
        },
        top === 'abrigo' ? darken(w.topColor, 0.1) : w.topSecondaryColor,
        { shade: false, lineWidth: d.lwInner }
      );
    }
    const line = [front(0, -4, pose.neckBase), front(0, -m.torsoLength * 0.95, pose.neckBase)];
    inkLine(d, line, d.lwInner * 0.8);
    if (top !== 'abrigo') {
      for (let i = 1; i <= 3; i++) {
        const b = front(m.headWidth * 0.03, -m.torsoLength * 0.22 * i, pose.neckBase);
        d.ctx.beginPath();
        d.ctx.arc(b.x, b.y, Math.max(0.8, d.lwInner * 0.7), 0, Math.PI * 2);
        d.ctx.fillStyle = INK;
        d.ctx.fill();
      }
    }
    if (top === 'uniforme') {
      const patch = front(-m.shoulderHalfWidth * 0.38, -m.torsoLength * 0.22, pose.neckBase);
      paintShape(d, (ctx) => ctx.ellipse(patch.x, patch.y, m.headWidth * 0.08, m.headWidth * 0.08, 0, 0, Math.PI * 2), w.topSecondaryColor, { shade: false, lineWidth: d.lwInner });
    }
  } else {
    // crew neck collar line
    const nl = at(pose.neckBase, f, t * m.shoulderHalfWidth * 0.12, -m.headHeight * 0.02);
    const nw = m.headWidth * (0.2 - 0.06 * t);
    inkLine(d, [
      { x: nl.x - nw, y: nl.y - 1 },
      { x: nl.x, y: nl.y + m.headHeight * 0.07 },
      { x: nl.x + nw, y: nl.y - 1 },
    ], d.lwInner);
  }

  if (top === 'sudadera') {
    // kangaroo pocket + drawstrings
    const c = front(0, m.pelvisHeight * 0.55, pose.pelvis);
    const pw = m.waistHalfWidth * (0.7 - 0.25 * t);
    inkLine(d, [
      { x: c.x - pw, y: c.y + m.pelvisHeight * 0.3 },
      { x: c.x - pw * 0.7, y: c.y - m.pelvisHeight * 0.35 },
      { x: c.x + pw * 0.7, y: c.y - m.pelvisHeight * 0.35 },
      { x: c.x + pw, y: c.y + m.pelvisHeight * 0.3 },
    ], d.lwInner);
    const nk = front(0, -3, pose.neckBase);
    for (const s of t > 0.5 ? [1] : [-1, 1]) {
      inkLine(d, [{ x: nk.x + s * m.headWidth * 0.07, y: nk.y }, { x: nk.x + s * m.headWidth * 0.08, y: nk.y + m.torsoLength * 0.3 }], d.lwInner * 0.9, w.topSecondaryColor);
    }
  }

  if (top === 'pijama') {
    const c = front(0, -m.torsoLength * 0.5, pose.neckBase);
    d.ctx.fillStyle = withAlphaInkColor(w.topSecondaryColor, 0.9);
    for (let i = 0; i < 6; i++) {
      d.ctx.beginPath();
      d.ctx.arc(c.x + ((i % 3) - 1) * m.shoulderHalfWidth * 0.5, c.y + Math.floor(i / 3) * m.torsoLength * 0.3, m.headWidth * 0.025, 0, Math.PI * 2);
      d.ctx.fill();
    }
  }

  drawPrint(d, f);
  drawOuterLayer(d, f, hemDrop);

  if (w.accessory === 'collar') {
    const c = at(pose.neckBase, f, t * m.shoulderHalfWidth * 0.18, -m.headHeight * 0.06);
    d.ctx.beginPath();
    d.ctx.arc(c.x, c.y - m.headHeight * 0.06, m.headWidth * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
    d.ctx.lineWidth = d.lwInner;
    d.ctx.strokeStyle = w.accessoryColor;
    d.ctx.stroke();
    paintShape(d, (ctx) => ctx.arc(c.x, c.y + m.headWidth * 0.12, m.headWidth * 0.035, 0, Math.PI * 2), w.accessoryColor, { shade: false, lineWidth: d.lwInner });
  }
}

function withAlphaInkColor(hex: string, a: number): string {
  const v = hex.replace('#', '');
  const n = parseInt(v.length === 3 ? v.split('').map((c) => c + c).join('') : v.slice(0, 6), 16);
  if (Number.isNaN(n)) return `rgba(240, 230, 220, ${a})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function drawPrint(d: Draw, f: TorsoFrame): void {
  const w = d.profile.wardrobe;
  if (w.printPattern === 'ninguno' || d.turn > 0.8) return;
  if (w.top !== 'camiseta_estampada' && w.top !== 'camiseta' && w.top !== 'sudadera' && w.top !== 'pijama') return;
  const pose = d.pose;
  const m = pose.metrics;
  const t = d.turn;
  const c = at(pose.chest, f, t * m.shoulderHalfWidth * 0.3, -m.torsoLength * 0.32);
  const s = m.shoulderHalfWidth * 0.42;
  const sx = 1 - 0.35 * t;
  const col = w.topSecondaryColor;
  inFrame(d, c.x, c.y, Math.atan2(f.n.y, f.n.x), () => {
    switch (w.printPattern) {
      case 'lobo':
        paintShape(
          d,
          (ctx) => {
            ctx.moveTo(-s * 0.7, -s * 0.2);
            ctx.lineTo(-s * 0.55, -s * 0.95);
            ctx.lineTo(-s * 0.18, -s * 0.45);
            ctx.lineTo(s * 0.18, -s * 0.45);
            ctx.lineTo(s * 0.55, -s * 0.95);
            ctx.lineTo(s * 0.7, -s * 0.2);
            ctx.quadraticCurveTo(s * 0.5, s * 0.5, 0, s * 0.9);
            ctx.quadraticCurveTo(-s * 0.5, s * 0.5, -s * 0.7, -s * 0.2);
            ctx.closePath();
          },
          col,
          { shade: false, lineWidth: d.lwInner }
        );
        d.ctx.fillStyle = INK;
        for (const ex of [-0.28, 0.28]) {
          d.ctx.beginPath();
          d.ctx.arc(ex * s, -s * 0.05, s * 0.08, 0, Math.PI * 2);
          d.ctx.fill();
        }
        d.ctx.beginPath();
        d.ctx.arc(0, s * 0.55, s * 0.11, 0, Math.PI * 2);
        d.ctx.fill();
        break;
      case 'estrellas':
        for (const [x, y, r] of [[-0.5, -0.4, 0.32], [0.45, -0.1, 0.24], [-0.1, 0.5, 0.2]] as const) {
          paintShape(d, (ctx) => starPath(ctx, x * s, y * s, r * s), col, { shade: false, lineWidth: d.lwInner * 0.8 });
        }
        break;
      case 'rayas':
        for (let i = -1; i <= 1; i++) {
          inkLine(d, [{ x: -s * 1.6, y: i * s * 0.6 }, { x: s * 1.6, y: i * s * 0.6 }], s * 0.22, col);
        }
        break;
      case 'botanico':
        paintShape(
          d,
          (ctx) => {
            ctx.moveTo(0, s * 0.9);
            ctx.quadraticCurveTo(-s * 0.9, 0, 0, -s * 0.9);
            ctx.quadraticCurveTo(s * 0.9, 0, 0, s * 0.9);
            ctx.closePath();
          },
          col,
          { shade: false, lineWidth: d.lwInner }
        );
        inkLine(d, [{ x: 0, y: s * 0.9 }, { x: 0, y: -s * 0.6 }]);
        break;
      case 'emblema':
        paintShape(d, (ctx) => ctx.arc(0, 0, s * 0.75, 0, Math.PI * 2), col, { shade: false, lineWidth: d.lwInner });
        paintShape(d, (ctx) => starPath(ctx, 0, 0, s * 0.42), w.topColor, { shade: false, lineWidth: d.lwInner * 0.8 });
        break;
    }
  }, sx, 1);
}

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawOuterLayer(d: Draw, f: TorsoFrame, hemDrop: number): void {
  const w = d.profile.wardrobe;
  const pose = d.pose;
  const m = pose.metrics;
  const t = d.turn;
  if (w.outerLayer === 'mandil') {
    const k = 1 - 0.55 * t;
    const off = t * m.shoulderHalfWidth * 0.55;
    const len = m.thighLen * 0.55;
    paintShape(
      d,
      (ctx) => {
        const a = at(pose.chest, f, -m.shoulderHalfWidth * 0.55 * k + off, -m.torsoLength * 0.1);
        const b = at(pose.chest, f, m.shoulderHalfWidth * 0.55 * k + off, -m.torsoLength * 0.1);
        const c = at(pose.pelvis, f, m.hipHalfWidth * 1.0 * k + off + t * 4, -len);
        const e = at(pose.pelvis, f, -m.hipHalfWidth * 1.0 * k + off, -len);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.quadraticCurveTo(b.x + (c.x - b.x) * 0.3 + f.n.x * 4, (b.y + c.y) * 0.5, c.x, c.y);
        ctx.lineTo(e.x, e.y);
        ctx.quadraticCurveTo(a.x + (e.x - a.x) * 0.3, (a.y + e.y) * 0.5, a.x, a.y);
        ctx.closePath();
      },
      w.outerColor
    );
    // neck strap + pocket
    const s1 = at(pose.chest, f, -m.shoulderHalfWidth * 0.45 * k + off, -m.torsoLength * 0.1);
    const s2 = at(pose.chest, f, m.shoulderHalfWidth * 0.45 * k + off, -m.torsoLength * 0.1);
    const nk = at(pose.neckBase, f, t * m.shoulderHalfWidth * 0.2, 0);
    inkLine(d, [s1, nk, s2], d.lw * 1.3, darken(w.outerColor, 0.25));
    const pc = at(pose.pelvis, f, off, -len * 0.25);
    const pw = m.hipHalfWidth * 0.5 * k;
    inkLine(d, [
      { x: pc.x - pw, y: pc.y - m.pelvisHeight * 0.35 },
      { x: pc.x - pw, y: pc.y + m.pelvisHeight * 0.3 },
      { x: pc.x + pw, y: pc.y + m.pelvisHeight * 0.3 },
      { x: pc.x + pw, y: pc.y - m.pelvisHeight * 0.35 },
    ], d.lwInner);
  } else if (w.outerLayer === 'chamarra') {
    const pts = torsoPoints(d, Math.max(hemDrop, m.pelvisHeight * 0.35), 1.04, 0.08);
    paintShape(d, (ctx) => smoothClosedPath(ctx, pts), w.outerColor, { offset: m.shoulderHalfWidth * 0.2 });
    // open zipper showing the shirt
    const off = t * m.shoulderHalfWidth * 0.34;
    const gap = m.shoulderHalfWidth * (0.22 - 0.1 * t);
    paintShape(
      d,
      (ctx) => {
        const a = at(pose.neckBase, f, off + gap, -2);
        const b = at(pose.pelvis, f, off + gap * 0.6, -m.pelvisHeight * 0.3);
        const c = at(pose.pelvis, f, off - gap * 0.6, -m.pelvisHeight * 0.3);
        const e = at(pose.neckBase, f, off - gap, -2);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(e.x, e.y);
        ctx.closePath();
      },
      w.topColor,
      { shade: false }
    );
  } else if (w.outerLayer === 'bufanda') {
    const nk = at(pose.neckBase, f, t * m.shoulderHalfWidth * 0.15, -m.headHeight * 0.02);
    paintShape(d, (ctx) => ctx.ellipse(nk.x, nk.y, m.headWidth * (0.34 - 0.08 * t), m.headHeight * 0.1, 0, 0, Math.PI * 2), w.outerColor);
    const tail = at(pose.neckBase, f, t * m.shoulderHalfWidth * 0.3 + m.headWidth * 0.12, -m.torsoLength * 0.5);
    paintShape(
      d,
      (ctx) => {
        ctx.moveTo(nk.x + m.headWidth * 0.06, nk.y);
        ctx.lineTo(nk.x + m.headWidth * 0.2, nk.y);
        ctx.lineTo(tail.x + m.headWidth * 0.06, tail.y);
        ctx.lineTo(tail.x - m.headWidth * 0.08, tail.y);
        ctx.closePath();
      },
      w.outerColor
    );
  }
}

function drawNeck(d: Draw, skin: string): void {
  const pose = d.pose;
  const m = pose.metrics;
  const top: Pt = {
    x: pose.headCenter.x - m.headWidth * 0.04 * d.turn,
    y: pose.headCenter.y + m.headHeight * 0.28,
  };
  paintTube(d, [{ x: pose.neckBase.x, y: pose.neckBase.y + 3 }, top], m.headWidth * (d.profile.build === 'delgada' ? 0.24 : 0.3), skin);
}

type HandMode = 'relaxed' | 'pointing' | 'holding';

function drawHand(d: Draw, limb: SolvedLimb, mode: HandMode, skin: string): void {
  const m = d.pose.metrics;
  const L = m.handLen;
  const ang = Math.atan2(limb.tip.y - limb.end.y, limb.tip.x - limb.end.x);
  inFrame(d, limb.end.x, limb.end.y, ang, () => {
    // Local frame: +x runs from wrist toward the fingertips
    const pr = L * 0.36;
    const fw = L * 0.19;
    if (mode === 'pointing') {
      paintTube(d, [{ x: L * 0.3, y: -fw * 0.2 }, { x: L * 1.05, y: -fw * 0.3 }], fw, skin, { shade: false });
      paintShape(d, (ctx) => ctx.ellipse(L * 0.32, 0, pr * 1.05, pr * 0.95, 0, 0, Math.PI * 2), skin, { offset: pr * 0.3 });
      inkLine(d, [{ x: L * 0.42, y: pr * 0.1 }, { x: L * 0.55, y: pr * 0.25 }]);
      paintTube(d, [{ x: L * 0.3, y: -pr * 0.7 }, { x: L * 0.5, y: -pr * 0.95 }], fw * 0.95, skin, { shade: false });
      return;
    }
    const curl = mode === 'holding' ? -1 : 1;
    // three sausage fingers + thumb, drawn back to front
    const fingers = [
      { a: 0.26 * curl, len: 0.52 },
      { a: 0.04 * curl, len: 0.6 },
      { a: -0.18 * curl, len: 0.54 },
    ];
    paintTube(d, [{ x: L * 0.3, y: -pr * 0.55 * curl }, { x: L * 0.62, y: -pr * 1.05 * curl }], fw * 1.05, skin, { shade: false });
    paintShape(d, (ctx) => ctx.ellipse(L * 0.34, 0, pr * 1.05, pr, 0, 0, Math.PI * 2), skin, { offset: pr * 0.3 });
    for (const fg of fingers) {
      const bx = L * 0.55;
      const by = fg.a * pr * 1.9;
      const ex = bx + Math.cos(fg.a * 0.5 + 0.35 * curl) * L * fg.len * 0.72;
      const ey = by + Math.sin(fg.a * 0.5 + 0.35 * curl) * L * fg.len * 0.72;
      paintTube(d, [{ x: bx, y: by }, { x: ex, y: ey }], fw, skin, { shade: false });
    }
    // cover the knuckle seams with the palm color
    d.ctx.beginPath();
    d.ctx.ellipse(L * 0.42, 0, pr * 0.62, pr * 0.72, 0, 0, Math.PI * 2);
    d.ctx.fillStyle = paint(d, skin).fill;
    d.ctx.fill();
  });
}

function drawArm(d: Draw, limb: SolvedLimb, isFar: boolean, mode: HandMode): void {
  const m = d.pose.metrics;
  const w = d.profile.wardrobe;
  const skin = isFar ? darken(d.profile.skinTone, 0.08) : d.profile.skinTone;
  const pts = limbPoints(limb);
  const armW = m.armRadius * 2;
  const outerSleeve = w.outerLayer === 'chamarra';
  const sleeveBase = outerSleeve ? w.outerColor : w.topColor;
  const sleeveColor = isFar ? darken(sleeveBase, 0.08) : sleeveBase;
  const sleeveLen = outerSleeve
    ? 0.96
    : w.top === 'vestido'
      ? (w.sleeveLength === 'larga' ? 0.95 : w.sleeveLength === 'media' ? 0.6 : 0.28)
      : w.sleeveLength === 'larga' || w.top === 'sudadera' || w.top === 'abrigo'
        ? 0.96
        : w.sleeveLength === 'media'
          ? 0.62
          : 0.36;

  paintTube(d, pts, armW, skin);
  const sleeve = slicePolyline(pts, 0, sleeveLen);
  const sw = armW * (sleeveLen > 0.9 ? 1.55 : 1.9) * fitMul(d);
  paintTube(d, sleeve, sw, sleeveColor);
  if (sleeveLen > 0.9 && (w.top === 'sudadera' || outerSleeve)) {
    paintTube(d, slicePolyline(pts, 0.88, sleeveLen), sw * 1.04, darken(sleeveColor, 0.12));
  }
  drawHand(d, limb, mode, skin);

  if (!isFar && w.accessory === 'reloj') {
    const p = slicePolyline(pts, 0.86, 0.92);
    paintTube(d, p, armW * 1.45, w.accessoryColor, { shade: false });
  }
}

// ============================================================================
// PUBLIC ENTRY
// ============================================================================

export function drawCartoonCharacter(ctx: CanvasRenderingContext2D, options: CharacterRenderOptions): void {
  const { profile, pose, perspective, facing, animation } = options;
  const m = pose.metrics;
  const light = getToonLight(options.lightingMood);
  const rand = seededRandom(hashString(profile.id || profile.name || 'oniria'));
  const boil = clamp(options.boil ?? 0, 0, 1);
  // Boil renews every 2 poses (6 times per second) and never accumulates
  const boilRand = seededRandom(hashString(`${profile.id}:${Math.floor((options.time ?? 0) * 6)}`));
  const headJitter = Array.from({ length: 8 }, () => (rand() - 0.5) * 0.07 + (boil > 0 ? (boilRand() - 0.5) * 0.028 * boil : 0));
  // keep chin/top jitter symmetric-ish so heads never look broken
  const lw = clamp(m.headHeight * 0.034, 1.3, 4.2) * clamp(options.inkScale ?? 1, 0.35, 1.6);

  const d: Draw = {
    ctx,
    profile,
    pose,
    perspective,
    light,
    paints: new Map(),
    lx: light.dirX * facing,
    ly: light.dirY,
    lw,
    lwInner: lw * 0.66,
    shadeOffset: m.headHeight * 0.07,
    turn: perspective === 'trasera' ? 0 : pose.turnFactor,
    back: perspective === 'trasera',
    seed: {
      headJitter,
      headTilt: (rand() - 0.5) * 0.09,
      eyeAsym: (rand() - 0.5) * 2,
      mouthShift: (rand() - 0.5) * 0.12,
      browAsym: (rand() - 0.5) * 0.25,
    },
    time: options.time ?? 0,
  };

  const skin = profile.skinTone;
  const spec = hairSpecFor(profile.hairStyle);
  const hairCol = hairColorFor(profile);
  const sway = pose.hairChain.length ? pose.hairChain[pose.hairChain.length - 1].x - pose.headCenter.x + m.headWidth * 0.1 : 0;

  const handMode: HandMode =
    animation === 'sujetar_objeto' || animation === 'entregar_objeto' ? 'holding' : 'relaxed';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.scale(facing * pose.squashX, pose.squashY);

  if (options.showContactShadow !== false) {
    ctx.save();
    ctx.fillStyle = `rgba(20, 12, 28, ${clamp(pose.shadowAlpha + 0.06, 0.15, 0.45)})`;
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x * 0.35, 1.5, pose.shadowRadiusX * 1.25 + m.footLen * 0.35, m.footLen * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 1. Hair hanging behind the body
  if (!d.back) {
    inFrame(d, pose.headCenter.x, pose.headCenter.y, pose.headTilt + pose.torsoTilt * 0.35, () => {
      drawHairBackMass(d, spec, hairCol, sway);
      drawHairExtrasBehind(d, spec, hairCol, sway);
    });
  }

  // 2. Far arm (behind the body unless arms are crossed)
  if (animation !== 'cruzar_brazos') drawArm(d, pose.farArm, true, handMode);

  // 3. Legs and shoes, then hips
  drawLeg(d, pose.farLeg, true);
  drawLeg(d, pose.nearLeg, false);
  drawPantsHips(d);

  // 4. Neck, torso and clothes
  drawNeck(d, skin);
  drawTorso(d);

  // 5. Head
  drawHead(d, options, skin);
  if (d.back) {
    inFrame(d, pose.headCenter.x, pose.headCenter.y, pose.headTilt + pose.torsoTilt * 0.35, () => {
      drawHairBackMass(d, spec, hairCol, sway);
      drawHairExtrasBehind(d, spec, hairCol, sway);
    });
  }

  // 6. Front arms
  if (animation === 'cruzar_brazos') drawArm(d, pose.farArm, false, 'relaxed');
  drawArm(d, pose.nearArm, false, animation === 'senalar' ? 'pointing' : handMode);

  ctx.restore();
}
