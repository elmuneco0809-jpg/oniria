import type {
  CartoonAnimationId,
  CartoonCharacterProfile,
  CartoonExpressionId,
  CartoonLightingMood,
  CartoonPerspective,
  CartoonViseme,
} from './types';
import { clamp, type SolvedCartoonPose, type SolvedLimb, type Vec2 } from './skeleton';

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
  /** Optional world-space light direction sign (+1 from left, -1 from right) */
  keyLightDir?: 1 | -1;
}

// ============================================================================
// COLOR & CEL-SHADING UTILITIES (Warm/Cool Hue-Shifted Cel Shading)
// ============================================================================

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 128,
      parseInt(clean[1] + clean[1], 16) || 128,
      parseInt(clean[2] + clean[2], 16) || 128,
    ];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(n)) return [160, 140, 130];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Shifts shadows toward rich cool plum/indigo so cel shading feels painterly, never muddy grey */
export function celShadow(hex: string, amount = 0.24): string {
  const [r, g, b] = parseHex(hex);
  const tr = 28;
  const tg = 20;
  const tb = 48;
  return toHex(r + (tr - r) * amount, g + (tg - g) * amount, b + (tb - b) * amount);
}

/** Shifts highlights toward warm golden cream for cinematic rim & key lighting */
export function celHighlight(hex: string, amount = 0.22): string {
  const [r, g, b] = parseHex(hex);
  const tr = 255;
  const tg = 247;
  const tb = 228;
  return toHex(r + (tr - r) * amount, g + (tg - g) * amount, b + (tb - b) * amount);
}

export function mixColor(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const k = clamp(t, 0, 1);
  return toHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

/** Warm calligraphic ink color derived from base surface (never dead black) */
function inkFor(hex: string, darken = 0.72): string {
  const [r, g, b] = parseHex(hex);
  return toHex(
    r * (1 - darken) + 22 * darken,
    g * (1 - darken) + 17 * darken,
    b * (1 - darken) + 33 * darken
  );
}

function moodRimColor(mood: CartoonLightingMood): string {
  switch (mood) {
    case 'calido_restaurante':
      return 'rgba(255, 226, 168, 0.55)';
    case 'atardecer_dorado':
      return 'rgba(255, 196, 128, 0.62)';
    case 'amanecer_suave':
      return 'rgba(255, 212, 224, 0.52)';
    case 'noche_onirica':
      return 'rgba(136, 206, 255, 0.48)';
    case 'penumbra_azul':
      return 'rgba(148, 178, 255, 0.44)';
    default:
      return 'rgba(255, 252, 240, 0.48)';
  }
}

// ============================================================================
// ORGANIC CONTINUOUS TAPERED LIMBS (ZERO MECHANICAL CIRCLE JOINTS!)
// ============================================================================

function perpUnit(ax: number, ay: number, bx: number, by: number): Vec2 {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  return { x: -dy / len, y: dx / len };
}

/**
 * Draws a single continuous organic tapered limb from root -> mid -> end using
 * smooth quadratic/cubic contours along both flanks. No separate rectangles or
 * visible mechanical circles at elbows/knees!
 */
function drawContinuousLimb(
  ctx: CanvasRenderingContext2D,
  root: Vec2,
  mid: Vec2,
  end: Vec2,
  rRoot: number,
  rMid: number,
  rEnd: number,
  fill: string,
  shadow: string,
  ink: string,
  options?: {
    lineWidth?: number;
    sleeveRatio?: number; // 0 = bare, 0.45 = short sleeve, 0.78 = mid, 1.0 = long
    sleeveFill?: string;
    sleeveShadow?: string;
    sleeveInk?: string;
    cuffColor?: string;
    rolledCuff?: boolean;
    crease?: boolean;
  }
): void {
  const n1 = perpUnit(root.x, root.y, mid.x, mid.y);
  const n2 = perpUnit(mid.x, mid.y, end.x, end.y);
  // Bisector normal at the bend for smooth continuous silhouette
  let bx = n1.x + n2.x;
  let by = n1.y + n2.y;
  const bLen = Math.hypot(bx, by) || 1;
  bx /= bLen;
  by /= bLen;

  const p0L = { x: root.x + n1.x * rRoot, y: root.y + n1.y * rRoot };
  const p0R = { x: root.x - n1.x * rRoot, y: root.y - n1.y * rRoot };
  const p1L = { x: mid.x + bx * rMid, y: mid.y + by * rMid };
  const p1R = { x: mid.x - bx * rMid, y: mid.y - by * rMid };
  const p2L = { x: end.x + n2.x * rEnd, y: end.y + n2.y * rEnd };
  const p2R = { x: end.x - n2.x * rEnd, y: end.y - n2.y * rEnd };

  // Subtle organic muscle bulge control points along upper & lower segments
  const u1L = { x: (p0L.x + p1L.x) * 0.5 + n1.x * rRoot * 0.14, y: (p0L.y + p1L.y) * 0.5 + n1.y * rRoot * 0.14 };
  const u2L = { x: (p1L.x + p2L.x) * 0.5 + n2.x * rMid * 0.12, y: (p1L.y + p2L.y) * 0.5 + n2.y * rMid * 0.12 };
  const u2R = { x: (p1R.x + p2R.x) * 0.5 - n2.x * rMid * 0.12, y: (p1R.y + p2R.y) * 0.5 - n2.y * rMid * 0.12 };
  const u1R = { x: (p0R.x + p1R.x) * 0.5 - n1.x * rRoot * 0.14, y: (p0R.y + p1R.y) * 0.5 - n1.y * rRoot * 0.14 };

  const traceLimbPath = () => {
    ctx.beginPath();
    ctx.moveTo(p0L.x, p0L.y);
    ctx.quadraticCurveTo(u1L.x, u1L.y, p1L.x, p1L.y);
    ctx.quadraticCurveTo(u2L.x, u2L.y, p2L.x, p2L.y);
    // Smooth rounded end cap (wrist / ankle)
    const dirEndX = (end.x - mid.x) / (Math.hypot(end.x - mid.x, end.y - mid.y) || 1);
    const dirEndY = (end.y - mid.y) / (Math.hypot(end.x - mid.x, end.y - mid.y) || 1);
    ctx.quadraticCurveTo(
      end.x + dirEndX * rEnd * 0.65,
      end.y + dirEndY * rEnd * 0.65,
      p2R.x,
      p2R.y
    );
    ctx.quadraticCurveTo(u2R.x, u2R.y, p1R.x, p1R.y);
    ctx.quadraticCurveTo(u1R.x, u1R.y, p0R.x, p0R.y);
    // Smooth shoulder/hip rounded root cap
    const dirRootX = (root.x - mid.x) / (Math.hypot(root.x - mid.x, root.y - mid.y) || 1);
    const dirRootY = (root.y - mid.y) / (Math.hypot(root.x - mid.x, root.y - mid.y) || 1);
    ctx.quadraticCurveTo(
      root.x + dirRootX * rRoot * 0.72,
      root.y + dirRootY * rRoot * 0.72,
      p0L.x,
      p0L.y
    );
    ctx.closePath();
  };

  // Base fill
  traceLimbPath();
  ctx.fillStyle = fill;
  ctx.fill();

  // Cel-shading strip along the shaded side (clipped cleanly to the organic contour)
  ctx.save();
  traceLimbPath();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(root.x - n1.x * rRoot * 0.25, root.y - n1.y * rRoot * 0.25);
  ctx.quadraticCurveTo(
    (root.x + mid.x) * 0.5 - n1.x * rRoot * 0.35,
    (root.y + mid.y) * 0.5 - n1.y * rRoot * 0.35,
    mid.x - bx * rMid * 0.28,
    mid.y - by * rMid * 0.28
  );
  ctx.quadraticCurveTo(
    (mid.x + end.x) * 0.5 - n2.x * rMid * 0.3,
    (mid.y + end.y) * 0.5 - n2.y * rMid * 0.3,
    end.x - n2.x * rEnd * 0.22,
    end.y - n2.y * rEnd * 0.22
  );
  ctx.lineTo(p2R.x - n2.x * 8, p2R.y - n2.y * 8);
  ctx.lineTo(p1R.x - bx * 8, p1R.y - by * 8);
  ctx.lineTo(p0R.x - n1.x * 8, p0R.y - n1.y * 8);
  ctx.closePath();
  ctx.fillStyle = shadow;
  ctx.fill();

  // Optional sleeve overlay (cleanly clipped inside or slightly fuller than limb)
  const sleeveRatio = options?.sleeveRatio ?? 0;
  if (sleeveRatio > 0.05 && options?.sleeveFill) {
    const seg1Len = Math.hypot(mid.x - root.x, mid.y - root.y);
    const seg2Len = Math.hypot(end.x - mid.x, end.y - mid.y);
    const totalLen = seg1Len + seg2Len;
    const targetDist = totalLen * clamp(sleeveRatio, 0, 1);

    let cutCenter: Vec2;
    let cutN: Vec2;
    let cutR: number;
    if (targetDist <= seg1Len) {
      const k = seg1Len > 0.01 ? targetDist / seg1Len : 0;
      cutCenter = { x: root.x + (mid.x - root.x) * k, y: root.y + (mid.y - root.y) * k };
      cutN = n1;
      cutR = rRoot + (rMid - rRoot) * k + 1.8;
    } else {
      const k = seg2Len > 0.01 ? (targetDist - seg1Len) / seg2Len : 1;
      cutCenter = { x: mid.x + (end.x - mid.x) * k, y: mid.y + (end.y - mid.y) * k };
      cutN = n2;
      cutR = rMid + (rEnd - rMid) * k + 1.4;
    }

    ctx.beginPath();
    ctx.moveTo(p0L.x + n1.x * 2, p0L.y + n1.y * 2);
    if (targetDist > seg1Len) {
      ctx.quadraticCurveTo(u1L.x + n1.x * 2, u1L.y + n1.y * 2, p1L.x + bx * 2, p1L.y + by * 2);
    }
    ctx.lineTo(cutCenter.x + cutN.x * (cutR + 3), cutCenter.y + cutN.y * (cutR + 3));
    ctx.lineTo(cutCenter.x - cutN.x * (cutR + 3), cutCenter.y - cutN.y * (cutR + 3));
    if (targetDist > seg1Len) {
      ctx.lineTo(p1R.x - bx * 2, p1R.y - by * 2);
    }
    ctx.lineTo(p0R.x - n1.x * 2, p0R.y - n1.y * 2);
    ctx.closePath();
    ctx.fillStyle = options.sleeveFill;
    ctx.fill();

    // Sleeve shadow band
    ctx.fillStyle = options.sleeveShadow ?? celShadow(options.sleeveFill, 0.24);
    ctx.beginPath();
    ctx.moveTo(root.x - n1.x * rRoot * 0.25, root.y - n1.y * rRoot * 0.25);
    if (targetDist > seg1Len) {
      ctx.lineTo(mid.x - bx * rMid * 0.25, mid.y - by * rMid * 0.25);
    }
    ctx.lineTo(cutCenter.x - cutN.x * cutR * 0.22, cutCenter.y - cutN.y * cutR * 0.22);
    ctx.lineTo(cutCenter.x - cutN.x * (cutR + 6), cutCenter.y - cutN.y * (cutR + 6));
    ctx.lineTo(p0R.x - n1.x * 6, p0R.y - n1.y * 6);
    ctx.closePath();
    ctx.fill();

    // Clean cuff hem line
    ctx.strokeStyle = options.sleeveInk ?? ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cutCenter.x + cutN.x * cutR, cutCenter.y + cutN.y * cutR);
    ctx.lineTo(cutCenter.x - cutN.x * cutR, cutCenter.y - cutN.y * cutR);
    ctx.stroke();
  }

  // Optional rolled trouser cuff (e.g., remangado denim!)
  if (options?.rolledCuff) {
    const dirX = (end.x - mid.x) / (Math.hypot(end.x - mid.x, end.y - mid.y) || 1);
    const dirY = (end.y - mid.y) / (Math.hypot(end.x - mid.x, end.y - mid.y) || 1);
    const cTop = { x: end.x - dirX * 9, y: end.y - dirY * 9 };
    ctx.fillStyle = options.cuffColor ?? celHighlight(fill, 0.34);
    ctx.beginPath();
    ctx.moveTo(cTop.x + n2.x * (rEnd + 3), cTop.y + n2.y * (rEnd + 3));
    ctx.lineTo(end.x + n2.x * (rEnd + 3), end.y + n2.y * (rEnd + 3));
    ctx.lineTo(end.x - n2.x * (rEnd + 3), end.y - n2.y * (rEnd + 3));
    ctx.lineTo(cTop.x - n2.x * (rEnd + 3), cTop.y - n2.y * (rEnd + 3));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cTop.x + n2.x * rEnd, cTop.y + n2.y * rEnd);
    ctx.lineTo(cTop.x - n2.x * rEnd, cTop.y - n2.y * rEnd);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle fabric/anatomical fold tick at elbow/knee bend (NEVER a mechanical circle)
  if (options?.crease !== false) {
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mid.x - bx * rMid * 0.45, mid.y - by * rMid * 0.45);
    ctx.quadraticCurveTo(mid.x, mid.y, mid.x + bx * rMid * 0.12, mid.y + by * rMid * 0.12);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Crisp calligraphic outer outline
  traceLimbPath();
  ctx.strokeStyle = ink;
  ctx.lineWidth = options?.lineWidth ?? 1.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

// ============================================================================
// ARTICULATED HANDS & STYLIZED FOOTWEAR
// ============================================================================

function drawHand(
  ctx: CanvasRenderingContext2D,
  wrist: Vec2,
  tip: Vec2,
  size: number,
  skin: string,
  skinShadow: string,
  ink: string,
  mode: 'relaxed' | 'pointing' | 'holding'
): void {
  const ang = Math.atan2(tip.y - wrist.y, tip.x - wrist.x);
  ctx.save();
  ctx.translate(wrist.x, wrist.y);
  ctx.rotate(ang);

  const palmW = size * 0.62;
  const palmH = size * 0.46;

  // Palm & grouped fingers sculpted silhouette
  ctx.beginPath();
  ctx.moveTo(-1, -palmH * 0.58);
  ctx.quadraticCurveTo(palmW * 0.55, -palmH * 0.72, palmW * 0.85, -palmH * 0.45);
  if (mode === 'pointing') {
    // Extended index finger
    ctx.lineTo(size * 1.28, -palmH * 0.36);
    ctx.quadraticCurveTo(size * 1.4, -palmH * 0.18, size * 1.24, -palmH * 0.04);
    ctx.lineTo(palmW * 0.9, palmH * 0.04);
    // Curled remaining fingers
    ctx.quadraticCurveTo(palmW * 1.02, palmH * 0.45, palmW * 0.52, palmH * 0.58);
  } else if (mode === 'holding') {
    // Cupped supportive fingers gripping plate/object
    ctx.quadraticCurveTo(size * 1.12, -palmH * 0.25, size * 1.05, palmH * 0.15);
    ctx.quadraticCurveTo(size * 0.85, palmH * 0.58, palmW * 0.35, palmH * 0.56);
  } else {
    // Relaxed natural tapered fingers
    ctx.quadraticCurveTo(size * 1.08, -palmH * 0.34, size * 1.04, 0.2);
    ctx.quadraticCurveTo(size * 0.96, palmH * 0.52, palmW * 0.42, palmH * 0.55);
  }
  // Thumb notch
  ctx.quadraticCurveTo(palmW * 0.28, palmH * 0.88, palmW * 0.02, palmH * 0.72);
  ctx.quadraticCurveTo(-1, palmH * 0.48, -1, palmH * 0.38);
  ctx.closePath();

  ctx.fillStyle = skin;
  ctx.fill();

  // Subtle underside cel shadow
  ctx.save();
  ctx.clip();
  ctx.fillStyle = skinShadow;
  ctx.fillRect(-2, palmH * 0.1, size * 1.5, palmH);
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Delicate finger separation stroke
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(palmW * 0.72, -palmH * 0.08);
  ctx.lineTo(size * 0.96, -palmH * 0.04);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawFootwear(
  ctx: CanvasRenderingContext2D,
  ankle: Vec2,
  tip: Vec2,
  footLen: number,
  footwear: CartoonCharacterProfile['wardrobe']['footwear'],
  color: string,
  skin: string,
  turnFactor: number
): void {
  const groundY = tip.y;
  const soleH = footwear === 'descalzo' ? 3.5 : footwear === 'botas' ? 6.5 : 5;
  const baseFill = footwear === 'descalzo' ? skin : color;
  const shadow = celShadow(baseFill, 0.28);
  const ink = inkFor(baseFill, 0.76);

  const heelX = ankle.x - footLen * (0.28 - turnFactor * 0.06);
  const toeX = ankle.x + footLen * (0.58 + turnFactor * 0.26);
  const topY = ankle.y - (footwear === 'botas' ? 11 : 3);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(heelX, groundY - 2);
  ctx.quadraticCurveTo(heelX - 2, topY + 3, ankle.x - 4, topY);
  ctx.lineTo(ankle.x + 6, topY);
  ctx.quadraticCurveTo(ankle.x + footLen * 0.26, ankle.y + 1, toeX - 3, groundY - soleH - 2);
  ctx.quadraticCurveTo(toeX + 5, groundY - soleH * 0.4, toeX + 2, groundY);
  ctx.lineTo(heelX + 1, groundY);
  ctx.quadraticCurveTo(heelX - 2, groundY, heelX, groundY - 2);
  ctx.closePath();

  ctx.fillStyle = baseFill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Heel/back cel shade
  ctx.fillStyle = shadow;
  ctx.fillRect(heelX - 4, topY - 4, footLen * 0.42, groundY - topY + 8);
  // Crisp white sneaker midsole or dark boot outsole
  if (footwear === 'tenis') {
    ctx.fillStyle = '#f2f0ec';
    ctx.fillRect(heelX - 4, groundY - soleH, toeX - heelX + 14, soleH + 2);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(heelX - 2, groundY - soleH);
    ctx.lineTo(toeX + 6, groundY - soleH);
    ctx.stroke();
  } else if (footwear === 'zapatos' || footwear === 'botas') {
    ctx.fillStyle = celShadow(color, 0.55);
    ctx.fillRect(heelX - 4, groundY - soleH * 0.72, toeX - heelX + 14, soleH);
  }
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Sneaker laces / sandal strap detail
  if (footwear === 'tenis') {
    ctx.strokeStyle = '#f7f5f2';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ankle.x + 5, ankle.y + 1);
    ctx.lineTo(ankle.x + 11, ankle.y + 2);
    ctx.moveTo(ankle.x + 8, ankle.y + 4);
    ctx.lineTo(ankle.x + 14, ankle.y + 5);
    ctx.stroke();
  } else if (footwear === 'sandalias') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ankle.x + 3, groundY - 5);
    ctx.lineTo(ankle.x + 12, groundY - 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// CLOTHING PRINTS (Wolf Emblem, Botanical, Stars, Stripes, Crest)
// ============================================================================

function drawClothingPrint(
  ctx: CanvasRenderingContext2D,
  pattern: CartoonCharacterProfile['wardrobe']['printPattern'],
  cx: number,
  cy: number,
  scale: number,
  accentColor: string,
  baseColor: string
): void {
  if (pattern === 'ninguno') return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (pattern === 'lobo') {
    // Stylized geometric-organic wolf silhouette + moon crescent emblem!
    ctx.fillStyle = mixColor(accentColor, '#d8c8ff', 0.35);
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, -1, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Wolf head silhouette
    ctx.fillStyle = '#e7e4f2';
    ctx.strokeStyle = inkFor(baseColor, 0.8);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, 11); // chin
    ctx.lineTo(-7, 5); // left cheek fur
    ctx.lineTo(-9.5, 1);
    ctx.lineTo(-7.5, -2.5);
    ctx.lineTo(-9, -11); // left ear tip
    ctx.lineTo(-3.5, -6.5);
    ctx.lineTo(0, -7.5);
    ctx.lineTo(3.5, -6.5);
    ctx.lineTo(9, -11); // right ear tip
    ctx.lineTo(7.5, -2.5);
    ctx.lineTo(9.5, 1);
    ctx.lineTo(7, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner grey muzzle shading
    ctx.fillStyle = '#9aa0ba';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(-4.5, 2);
    ctx.lineTo(0, 9);
    ctx.lineTo(4.5, 2);
    ctx.closePath();
    ctx.fill();

    // Glowing amber wolf eyes + dark nose
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.moveTo(-5.2, -1.6);
    ctx.lineTo(-2.1, -0.4);
    ctx.lineTo(-4.4, 0.8);
    ctx.closePath();
    ctx.moveTo(5.2, -1.6);
    ctx.lineTo(2.1, -0.4);
    ctx.lineTo(4.4, 0.8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#241e33';
    ctx.beginPath();
    ctx.moveTo(-2, 4.4);
    ctx.lineTo(2, 4.4);
    ctx.lineTo(0, 6.8);
    ctx.closePath();
    ctx.fill();
  } else if (pattern === 'estrellas') {
    ctx.fillStyle = accentColor;
    const stars = [
      { x: 0, y: -4, r: 5.5 },
      { x: -8, y: 5, r: 3.2 },
      { x: 7.5, y: 4, r: 3.6 },
    ];
    for (const s of stars) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? s.r : s.r * 0.42;
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const px = s.x + Math.cos(a) * rad;
        const py = s.y + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else if (pattern === 'rayas') {
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.72;
    for (let y = -12; y <= 14; y += 6.5) {
      ctx.fillRect(-18, y, 36, 2.6);
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'botanico') {
    ctx.strokeStyle = accentColor;
    ctx.fillStyle = accentColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(-2, 0, 1, -10);
    ctx.stroke();
    for (const [lx, ly, rot] of [
      [-5, 3, -0.6],
      [5, 0, 0.6],
      [-4.5, -4.5, -0.5],
      [4, -6.5, 0.55],
    ]) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (pattern === 'emblema') {
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = inkFor(baseColor, 0.7);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(8, -5);
    ctx.lineTo(6.5, 5.5);
    ctx.lineTo(0, 10);
    ctx.lineTo(-6.5, 5.5);
    ctx.lineTo(-8, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// SCULPTED TORSO, GARMENTS & OUTER LAYERS (Mandil, Chamarra, Bufanda)
// ============================================================================

function drawTorsoAndClothing(
  ctx: CanvasRenderingContext2D,
  profile: CartoonCharacterProfile,
  pose: SolvedCartoonPose,
  perspective: CartoonPerspective,
  lightingMood: CartoonLightingMood
): void {
  const { metrics: m, pelvis, waist, chest, turnFactor } = pose;
  const w = profile.wardrobe;
  const isBack = perspective === 'trasera';
  const fitMul = w.fit === 'holgado' ? 1.14 : w.fit === 'ajustado' ? 0.94 : 1.03;

  // Perspective foreshortening of torso width
  const widthFactor = 1 - turnFactor * 0.34;
  const shW = m.shoulderHalfWidth * widthFactor * fitMul;
  const waW = m.waistHalfWidth * widthFactor * fitMul;
  const hiW = m.hipHalfWidth * widthFactor * fitMul;

  const topFill = w.topColor;
  const topShadow = celShadow(topFill, 0.25);
  const topInk = inkFor(topFill, 0.74);

  // Pelvis / bottom garment base (pants waist, shorts, skirt, or dress hem)
  const botFill = w.top === 'vestido' ? topFill : w.bottomColor;
  const botShadow = celShadow(botFill, 0.26);
  const botInk = inkFor(botFill, 0.74);

  if (w.bottom !== 'ninguno' || w.top === 'vestido') {
    ctx.save();
    ctx.beginPath();
    const hipTopY = waist.y + 4;
    const hipBotY =
      w.bottom === 'falda' || w.top === 'vestido'
        ? pelvis.y + m.thighLen * 0.68
        : pelvis.y + m.pelvisHeight * 0.52;
    const skirtFlare = w.bottom === 'falda' || w.top === 'vestido' ? 1.38 : 1.02;

    ctx.moveTo(waist.x - waW * 0.98, hipTopY);
    ctx.quadraticCurveTo(pelvis.x - hiW * 1.08, pelvis.y, pelvis.x - hiW * skirtFlare, hipBotY);
    ctx.quadraticCurveTo(pelvis.x, hipBotY + 5, pelvis.x + hiW * skirtFlare, hipBotY);
    ctx.quadraticCurveTo(pelvis.x + hiW * 1.08, pelvis.y, waist.x + waW * 0.98, hipTopY);
    ctx.closePath();

    ctx.fillStyle = botFill;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = botShadow;
    ctx.fillRect(pelvis.x - hiW * 1.5, hipTopY - 2, hiW * 1.15, hipBotY - hipTopY + 12);
    ctx.restore();

    ctx.strokeStyle = botInk;
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // Denim belt seam / pocket lines
    if (w.bottom === 'mezclilla' && w.top !== 'vestido') {
      ctx.strokeStyle = celHighlight(botFill, 0.35);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(waist.x - waW * 0.88, hipTopY + 4);
      ctx.lineTo(waist.x + waW * 0.88, hipTopY + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sculpted Upper Torso / Shirt / Sweater / Coat silhouette
  const hemY = w.top === 'abrigo' ? pelvis.y + m.thighLen * 0.36 : pelvis.y + m.pelvisHeight * 0.24;
  const shoulderY = chest.y + 2;

  const traceTorso = () => {
    ctx.beginPath();
    ctx.moveTo(chest.x - shW * 0.42, shoulderY - 6);
    ctx.quadraticCurveTo(chest.x - shW * 0.96, shoulderY - 2, chest.x - shW, shoulderY + 10);
    ctx.bezierCurveTo(
      waist.x - waW * 1.06,
      waist.y - 6,
      waist.x - waW * 1.04,
      waist.y + 8,
      pelvis.x - hiW * 0.98,
      hemY
    );
    ctx.quadraticCurveTo(pelvis.x, hemY + 6, pelvis.x + hiW * 0.98, hemY);
    ctx.bezierCurveTo(
      waist.x + waW * 1.04,
      waist.y + 8,
      waist.x + waW * 1.06,
      waist.y - 6,
      chest.x + shW,
      shoulderY + 10
    );
    ctx.quadraticCurveTo(chest.x + shW * 0.96, shoulderY - 2, chest.x + shW * 0.42, shoulderY - 6);
    ctx.quadraticCurveTo(chest.x, shoulderY + (isBack ? -2 : 6), chest.x - shW * 0.42, shoulderY - 6);
    ctx.closePath();
  };

  ctx.save();
  traceTorso();
  ctx.fillStyle = topFill;
  ctx.fill();

  // Clip interior details: cel shadow, rim light, print emblem, shirt placket/collar
  ctx.save();
  traceTorso();
  ctx.clip();

  // Cool-shifted cel shadow along back/side of torso
  ctx.fillStyle = topShadow;
  ctx.beginPath();
  ctx.moveTo(chest.x - shW * 1.2, shoulderY - 12);
  ctx.lineTo(chest.x - shW * (0.28 - turnFactor * 0.16), shoulderY - 12);
  ctx.quadraticCurveTo(
    waist.x - waW * 0.22,
    waist.y,
    pelvis.x - hiW * 0.12,
    hemY + 10
  );
  ctx.lineTo(pelvis.x - hiW * 1.3, hemY + 10);
  ctx.closePath();
  ctx.fill();

  // Subtle warm rim highlight on front-facing edge
  ctx.strokeStyle = moodRimColor(lightingMood);
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(chest.x + shW * 0.92, shoulderY + 4);
  ctx.quadraticCurveTo(waist.x + waW * 0.92, waist.y, pelvis.x + hiW * 0.88, hemY - 2);
  ctx.stroke();

  // Printed graphic on front of t-shirt / hoodie (shifts with 3/4 perspective!)
  if (!isBack && (w.top === 'camiseta_estampada' || w.printPattern !== 'ninguno')) {
    const printShiftX = shW * turnFactor * 0.42;
    const printScaleX = 1 - turnFactor * 0.42;
    ctx.save();
    ctx.translate(chest.x + printShiftX, (chest.y + waist.y) * 0.54 + 4);
    ctx.scale(printScaleX * (m.totalHeight / 235), m.totalHeight / 235);
    drawClothingPrint(ctx, w.printPattern, 0, 0, 1.05, w.topSecondaryColor, topFill);
    ctx.restore();
  }

  // Collar / Shirt Placket / Hoodie drawstring
  if (!isBack) {
    const frontShift = shW * turnFactor * 0.36;
    if (w.top === 'camisa' || w.top === 'uniforme' || w.top === 'pijama') {
      ctx.strokeStyle = topInk;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(chest.x + frontShift, shoulderY + 5);
      ctx.lineTo(pelvis.x + frontShift * 0.8, hemY);
      ctx.stroke();
      // Shirt collar points
      ctx.fillStyle = celHighlight(topFill, 0.16);
      ctx.beginPath();
      ctx.moveTo(chest.x + frontShift, shoulderY + 7);
      ctx.lineTo(chest.x - shW * 0.32 + frontShift * 0.5, shoulderY - 5);
      ctx.lineTo(chest.x - shW * 0.16 + frontShift * 0.5, shoulderY + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (w.top === 'sudadera') {
      ctx.strokeStyle = w.topSecondaryColor;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(chest.x + frontShift - 4, shoulderY + 6);
      ctx.lineTo(chest.x + frontShift - 5, shoulderY + 23);
      ctx.moveTo(chest.x + frontShift + 4, shoulderY + 6);
      ctx.lineTo(chest.x + frontShift + 5, shoulderY + 22);
      ctx.stroke();
    } else {
      // Clean crew neckline rib
      ctx.strokeStyle = topShadow;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(chest.x + frontShift * 0.4, shoulderY - 2, shW * 0.38, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Outer torso calligraphic contour
  traceTorso();
  ctx.strokeStyle = topInk;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // OUTER LAYERS: Mandil (Chef Apron), Chamarra (Open Jacket), Bufanda (Scarf)
  if (w.outerLayer === 'mandil') {
    const apronFill = w.outerColor;
    const apronShadow = celShadow(apronFill, 0.25);
    const apronInk = inkFor(apronFill, 0.78);
    const frontShift = shW * turnFactor * 0.34;
    const bibW = shW * 0.56;
    const skirtW = hiW * 1.04;
    const apronTopY = shoulderY + 8;
    const apronBotY = pelvis.y + m.thighLen * 0.52;

    ctx.save();
    if (!isBack) {
      // Neck strap looping behind collar
      ctx.strokeStyle = apronInk;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(chest.x + frontShift - bibW * 0.72, apronTopY + 2);
      ctx.quadraticCurveTo(chest.x + frontShift * 0.4, shoulderY - 12, chest.x + frontShift + bibW * 0.72, apronTopY + 2);
      ctx.stroke();

      // Sculpted apron bib + lower skirt
      ctx.beginPath();
      ctx.moveTo(chest.x + frontShift - bibW * 0.78, apronTopY);
      ctx.lineTo(chest.x + frontShift + bibW * 0.78, apronTopY);
      ctx.lineTo(waist.x + frontShift * 0.85 + waW * 0.78, waist.y + 4);
      ctx.lineTo(pelvis.x + frontShift * 0.7 + skirtW * 0.92, apronBotY);
      ctx.quadraticCurveTo(pelvis.x + frontShift * 0.5, apronBotY + 6, pelvis.x - skirtW * 0.86, apronBotY);
      ctx.lineTo(waist.x - waW * 0.82, waist.y + 4);
      ctx.closePath();

      ctx.fillStyle = apronFill;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = apronShadow;
      ctx.fillRect(pelvis.x - skirtW * 1.2, apronTopY - 4, skirtW * 0.92, apronBotY - apronTopY + 14);
      ctx.restore();
      ctx.strokeStyle = apronInk;
      ctx.lineWidth = 1.75;
      ctx.stroke();

      // Waist tie ribbon + front utility pocket
      ctx.strokeStyle = apronInk;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(waist.x - waW * 0.96, waist.y + 4);
      ctx.lineTo(waist.x + waW * 0.96, waist.y + 4);
      ctx.stroke();

      const pkX = pelvis.x + frontShift * 0.65;
      const pkY = pelvis.y + 6;
      ctx.fillStyle = celShadow(apronFill, 0.14);
      ctx.beginPath();
      ctx.roundRect(pkX - 11, pkY, 22, 14, 3);
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.stroke();
    } else {
      // Back view: crisp tied bow at waist!
      ctx.strokeStyle = apronInk;
      ctx.fillStyle = apronFill;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(waist.x - waW, waist.y + 4);
      ctx.lineTo(waist.x + waW, waist.y + 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(waist.x - 6, waist.y + 4, 6, 3.2, -0.3, 0, Math.PI * 2);
      ctx.ellipse(waist.x + 6, waist.y + 4, 6, 3.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (w.outerLayer === 'chamarra') {
    const jFill = w.outerColor;
    const jInk = inkFor(jFill, 0.78);
    ctx.save();
    ctx.fillStyle = jFill;
    ctx.strokeStyle = jInk;
    ctx.lineWidth = 1.8;
    // Left lapel panel
    ctx.beginPath();
    ctx.moveTo(chest.x - shW * 0.42, shoulderY - 5);
    ctx.lineTo(chest.x - shW * 1.05, shoulderY + 10);
    ctx.lineTo(pelvis.x - hiW * 1.05, hemY + 4);
    ctx.lineTo(pelvis.x - hiW * 0.18, hemY + 4);
    ctx.lineTo(chest.x - shW * 0.16, shoulderY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right lapel panel
    ctx.beginPath();
    ctx.moveTo(chest.x + shW * 0.42, shoulderY - 5);
    ctx.lineTo(chest.x + shW * 1.05, shoulderY + 10);
    ctx.lineTo(pelvis.x + hiW * 1.05, hemY + 4);
    ctx.lineTo(pelvis.x + hiW * 0.28, hemY + 4);
    ctx.lineTo(chest.x + shW * 0.24, shoulderY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (w.outerLayer === 'bufanda') {
    const sFill = w.outerColor;
    const sInk = inkFor(sFill, 0.78);
    ctx.save();
    ctx.fillStyle = sFill;
    ctx.strokeStyle = sInk;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.roundRect(chest.x - shW * 0.56, shoulderY - 12, shW * 1.12, 13, 6);
    ctx.fill();
    ctx.stroke();
    // Hanging scarf tail
    ctx.beginPath();
    ctx.roundRect(chest.x + shW * 0.1, shoulderY - 2, 10, 26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// ============================================================================
// MULTI-LAYER HAIR SYSTEM (All 12 Styles + Dynamic Secondary Physics Chain)
// ============================================================================

function drawBackHairLayer(
  ctx: CanvasRenderingContext2D,
  profile: CartoonCharacterProfile,
  pose: SolvedCartoonPose,
  perspective: CartoonPerspective
): void {
  const style = profile.hairStyle;
  if (style === 'rapado' || style === 'calvicie') return;

  const { metrics: m, headCenter, hairChain, turnFactor } = pose;
  const rx = m.headWidth * 0.52;
  const ry = m.headHeight * 0.52;
  const fill = style === 'canas' ? mixColor(profile.hairColor, '#cbd2dc', 0.48) : profile.hairColor;
  const deep = celShadow(fill, 0.34);
  const ink = inkFor(fill, 0.8);

  const isLong =
    style === 'largo' ||
    style === 'lacio' ||
    style === 'ondulado' ||
    style === 'rizado' ||
    style === 'muy_rizado' ||
    style === 'coletas' ||
    style === 'trenzas';

  if (!isLong && perspective !== 'trasera') {
    // Short / bun / grey still gets a subtle nape volume silhouette behind ear
    if (style === 'recogido') {
      const bunX = headCenter.x - rx * (0.65 + turnFactor * 0.42);
      const bunY = headCenter.y - ry * 0.42;
      ctx.save();
      ctx.fillStyle = deep;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(bunX, bunY, rx * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  const n0 = hairChain[0] ?? { x: headCenter.x - 6, y: headCenter.y + ry * 1.1, angle: 0 };
  const n1 = hairChain[1] ?? { x: headCenter.x - 8, y: headCenter.y + ry * 2.1, angle: 0 };
  const n2 = hairChain[2] ?? { x: headCenter.x - 10, y: headCenter.y + ry * 3.0, angle: 0 };

  ctx.save();
  ctx.fillStyle = deep;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';

  if (style === 'rizado' || style === 'muy_rizado') {
    // Cohesive, full-volume scalloped curly hair drape framing neck & shoulders (NEVER disconnected balls!)
    const spread = style === 'muy_rizado' ? 1.2 : 1.06;
    const leftTopX = headCenter.x - rx * (1.06 * spread);
    const rightTopX = headCenter.x + rx * (0.98 - turnFactor * 0.34) * spread;
    const botY = n2.y + 4;

    // 1. Unified sculpted wavy-cloud mass silhouette
    ctx.beginPath();
    ctx.moveTo(leftTopX, headCenter.y - ry * 0.38);
    ctx.quadraticCurveTo(leftTopX - rx * 0.32, headCenter.y + ry * 0.12, n0.x - rx * 0.96 * spread, n0.y + 2);
    ctx.quadraticCurveTo(n1.x - rx * 1.12 * spread, n1.y + 2, n2.x - rx * 0.78 * spread, botY - 8);
    ctx.quadraticCurveTo(n2.x - rx * 0.36, botY + 12, n2.x, botY + 6);
    ctx.quadraticCurveTo(n2.x + rx * 0.44, botY + 12, n2.x + rx * (0.76 - turnFactor * 0.16), botY - 6);
    ctx.quadraticCurveTo(n1.x + rx * (1.02 - turnFactor * 0.24), n1.y + 2, n0.x + rx * (0.86 - turnFactor * 0.26), n0.y);
    ctx.quadraticCurveTo(rightTopX + rx * 0.24, headCenter.y + ry * 0.08, rightTopX, headCenter.y - ry * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Soft overlapping interior curl ridges (gives rich curly texture without looking like beads!)
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    const locks = [
      { x: n0.x - rx * 0.62, y: n0.y + 2, r: rx * 0.28 },
      { x: n1.x - rx * 0.56, y: n1.y, r: rx * 0.3 },
      { x: n2.x - rx * 0.26, y: botY - 8, r: rx * 0.26 },
      { x: n1.x + rx * 0.32, y: n1.y + 1, r: rx * 0.25 },
      { x: n2.x + rx * 0.28, y: botY - 9, r: rx * 0.24 },
    ];
    for (const lk of locks) {
      ctx.beginPath();
      ctx.arc(lk.x, lk.y, lk.r, 0.35, Math.PI * 1.45);
      ctx.stroke();
    }
  } else if (style === 'ondulado') {
    // Flowing S-curve wavy hair curtain (signature look for Personaje B — Valeria!)
    const leftX = headCenter.x - rx * (1.06 + turnFactor * 0.12);
    const rightX = headCenter.x + rx * (1.02 - turnFactor * 0.36);
    ctx.beginPath();
    ctx.moveTo(leftX, headCenter.y - ry * 0.35);
    ctx.bezierCurveTo(
      leftX - 10,
      n0.y - 6,
      n1.x - rx * 0.72,
      n1.y - 8,
      n2.x - rx * 0.55,
      n2.y - 6
    );
    ctx.quadraticCurveTo(n2.x, n2.y + 10, n2.x + rx * 0.62, n2.y - 8);
    ctx.bezierCurveTo(
      n1.x + rx * 0.84,
      n1.y - 4,
      rightX + 8,
      n0.y - 6,
      rightX,
      headCenter.y - ry * 0.32
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft interior wave highlights
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftX + 5, n0.y);
    ctx.quadraticCurveTo(n1.x - rx * 0.35, n1.y, n2.x - rx * 0.25, n2.y - 10);
    ctx.moveTo(rightX - 6, n0.y);
    ctx.quadraticCurveTo(n1.x + rx * 0.3, n1.y, n2.x + rx * 0.24, n2.y - 12);
    ctx.stroke();
  } else if (style === 'coletas') {
    // Twin bouncy pigtails swinging with secondary hairChain
    const drawTail = (anchorX: number, dir: number) => {
      ctx.beginPath();
      ctx.moveTo(anchorX, headCenter.y - ry * 0.2);
      ctx.quadraticCurveTo(
        anchorX + dir * 18 + (n1.x - headCenter.x) * 0.35,
        n0.y,
        anchorX + dir * 12 + (n2.x - headCenter.x) * 0.55,
        n1.y + 10
      );
      ctx.quadraticCurveTo(
        anchorX + dir * 2 + (n1.x - headCenter.x) * 0.3,
        n1.y + 2,
        anchorX - dir * 3,
        headCenter.y + 4
      );
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
    };
    drawTail(headCenter.x - rx * 0.92, -1);
    if (perspective !== 'lateral') {
      drawTail(headCenter.x + rx * (0.9 - turnFactor * 0.42), 1);
    }
  } else if (style === 'trenzas') {
    // Sculpted overlapping braid links following hairChain
    const drawBraid = (ox: number) => {
      for (let i = 0; i < 4; i++) {
        const k = i / 3;
        const bx = headCenter.x + ox + (n2.x - headCenter.x) * k * 0.45;
        const by = headCenter.y + ry * 0.45 + i * 11;
        ctx.fillStyle = i % 2 === 0 ? fill : deep;
        ctx.beginPath();
        ctx.ellipse(bx, by, 5.5 - i * 0.5, 6.2, (i % 2 === 0 ? 1 : -1) * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    };
    drawBraid(-rx * 0.82);
    if (perspective !== 'lateral') {
      drawBraid(rx * (0.8 - turnFactor * 0.45));
    }
  } else {
    // 'largo' / 'lacio' sleek flowing drape
    const leftX = headCenter.x - rx * 1.04;
    const rightX = headCenter.x + rx * (1.0 - turnFactor * 0.36);
    ctx.beginPath();
    ctx.moveTo(leftX, headCenter.y - ry * 0.3);
    ctx.quadraticCurveTo(n0.x - rx * 0.72, n1.y, n2.x - rx * 0.5, n2.y - 4);
    ctx.lineTo(n2.x + rx * 0.52, n2.y - 6);
    ctx.quadraticCurveTo(n0.x + rx * 0.75, n1.y, rightX, headCenter.y - ry * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawFrontHairLayer(
  ctx: CanvasRenderingContext2D,
  profile: CartoonCharacterProfile,
  pose: SolvedCartoonPose,
  perspective: CartoonPerspective
): void {
  const style = profile.hairStyle;
  const { metrics: m, headCenter, turnFactor } = pose;
  const rx = m.headWidth * 0.52;
  const ry = m.headHeight * 0.52;
  const baseFill = style === 'canas' ? mixColor(profile.hairColor, '#d5dce6', 0.45) : profile.hairColor;
  const highlight = profile.hairHighlightColor || celHighlight(baseFill, 0.34);
  const shadow = celShadow(baseFill, 0.24);
  const ink = inkFor(baseFill, 0.82);
  const isBack = perspective === 'trasera';

  ctx.save();
  ctx.translate(headCenter.x, headCenter.y);

  if (style === 'calvicie') {
    // Classic side fringe & subtle crown shine
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.82, -ry * 0.08, rx * 0.26, ry * 0.36, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!isBack && perspective !== 'lateral') {
      ctx.beginPath();
      ctx.ellipse(rx * 0.82, -ry * 0.08, rx * 0.22, ry * 0.32, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (style === 'rapado') {
    // Close-cropped architectural hairline
    ctx.fillStyle = mixColor(baseFill, profile.skinTone, 0.22);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -ry * 0.12, rx * 0.99, Math.PI * 1.06, Math.PI * 1.94);
    ctx.quadraticCurveTo(0, -ry * 0.52, -rx * 0.97, -ry * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // BACK VIEW: Full sculpted cranium hair covering nape
  if (isBack) {
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.08, rx * 1.08, ry * 1.04, 0, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(rx * 0.9, ry * 0.68, 0, ry * 0.74);
    ctx.quadraticCurveTo(-rx * 0.9, ry * 0.68, -rx * 1.06, ry * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glossy crown ribbon highlight
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(0, -ry * 0.1, rx * 0.68, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
    return;
  }

  // FRONT / 3/4 / LATERAL CROWN & BANGS
  ctx.fillStyle = baseFill;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.85;
  ctx.lineJoin = 'round';

  const shiftX = rx * turnFactor * 0.18;

  if (style === 'rizado' || style === 'muy_rizado') {
    // Organic cloud of sculpted curls framing forehead & crown
    const curlPts = [
      { x: -rx * 0.88, y: -ry * 0.42, r: rx * 0.42 },
      { x: -rx * 0.48, y: -ry * 0.82, r: rx * 0.48 },
      { x: 0, y: -ry * 0.95, r: rx * 0.52 },
      { x: rx * 0.52, y: -ry * 0.82, r: rx * 0.46 },
      { x: rx * 0.82 - turnFactor * 4, y: -ry * 0.45, r: rx * 0.36 },
      // Forehead framing curls
      { x: -rx * 0.55 + shiftX, y: -ry * 0.55, r: rx * 0.28 },
      { x: rx * 0.18 + shiftX, y: -ry * 0.62, r: rx * 0.3 },
    ];
    ctx.beginPath();
    for (const c of curlPts) {
      ctx.moveTo(c.x + c.r, c.y);
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    }
    ctx.fill();
    // Outer contour scallops
    for (let i = 0; i < 5; i++) {
      const c = curlPts[i];
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, Math.PI * 0.95, Math.PI * 2.15);
      ctx.stroke();
    }
    // Forehead curl spirals + warm highlight
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(-rx * 0.25, -ry * 0.88, rx * 0.26, Math.PI * 1.15, Math.PI * 1.8);
    ctx.arc(rx * 0.32, -ry * 0.78, rx * 0.22, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (style === 'corto' || style === 'canas') {
    // Neat cinematic layered short hair with side-swept fringe (signature look for Personaje C — Haneul!)
    ctx.beginPath();
    ctx.moveTo(-rx * 1.02, -ry * 0.04);
    ctx.bezierCurveTo(-rx * 1.12, -ry * 0.82, -rx * 0.55, -ry * 1.24, rx * 0.08, -ry * 1.18);
    ctx.bezierCurveTo(rx * 0.74, -ry * 1.12, rx * 1.08, -ry * 0.74, rx * 0.96, -ry * 0.22);
    // Layered textured bangs across forehead
    ctx.lineTo(rx * 0.64 + shiftX * 0.5, -ry * 0.42);
    ctx.lineTo(rx * 0.46 + shiftX * 0.5, -ry * 0.22);
    ctx.lineTo(rx * 0.14 + shiftX * 0.5, -ry * 0.44);
    ctx.lineTo(-rx * 0.18 + shiftX * 0.4, -ry * 0.24);
    ctx.lineTo(-rx * 0.58, -ry * 0.46);
    // Clean sideburn tuck in front of ear
    ctx.quadraticCurveTo(-rx * 0.86, -ry * 0.24, -rx * 0.92, ry * 0.06);
    ctx.closePath();
    ctx.fill();

    // Cool cel shade on crown back
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shadow;
    ctx.fillRect(-rx * 1.2, -ry * 1.3, rx * 0.72, ry * 1.6);
    // Silver temple streaks for 'canas'
    if (style === 'canas') {
      ctx.strokeStyle = '#eef2f8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.92, -ry * 0.22);
      ctx.lineTo(-rx * 0.62, -ry * 0.56);
      ctx.stroke();
    }
    ctx.restore();
    ctx.stroke();

    // Glossy crown highlight
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.arc(rx * 0.08, -ry * 0.45, rx * 0.56, Math.PI * 1.22, Math.PI * 1.72);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    // Sleek parted crown + face-framing locks ('ondulado', 'largo', 'lacio', 'recogido', 'coletas', 'trenzas')
    ctx.beginPath();
    ctx.moveTo(-rx * 1.06, ry * 0.14);
    ctx.bezierCurveTo(-rx * 1.15, -ry * 0.78, -rx * 0.58, -ry * 1.24, 0, -ry * 1.2);
    ctx.bezierCurveTo(rx * 0.68, -ry * 1.18, rx * 1.12, -ry * 0.76, rx * 1.02, ry * 0.08);
    // Soft arched parted bangs
    ctx.quadraticCurveTo(rx * 0.84, -ry * 0.44, rx * 0.34 + shiftX * 0.5, -ry * 0.52);
    ctx.quadraticCurveTo(rx * 0.05 + shiftX * 0.5, -ry * 0.26, -rx * 0.22 + shiftX * 0.3, -ry * 0.56);
    ctx.quadraticCurveTo(-rx * 0.74, -ry * 0.48, -rx * 0.88, ry * 0.22);
    ctx.quadraticCurveTo(-rx * 1.0, ry * 0.28, -rx * 1.06, ry * 0.14);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = shadow;
    ctx.fillRect(-rx * 1.25, -ry * 1.3, rx * 0.68, ry * 1.8);
    ctx.restore();
    ctx.stroke();

    // Glossy animated-feature hair sheen ribbon
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.58;
    ctx.beginPath();
    ctx.arc(0, -ry * 0.38, rx * 0.64, Math.PI * 1.18, Math.PI * 1.76);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

// ============================================================================
// SCULPTED HEAD, ANATOMICAL FACE, 10 EXPRESSIONS & 9 VISEMES
// ============================================================================

function drawSculptedHead(
  ctx: CanvasRenderingContext2D,
  options: CharacterRenderOptions
): void {
  const { profile, pose, perspective, expression, viseme, gazeLocal, lightingMood = 'calido_restaurante' } =
    options;
  const { metrics: m, neckBase, headCenter, blinkClosure, turnFactor } = pose;
  const rx = m.headWidth * 0.52;
  const ry = m.headHeight * 0.52;
  const skin = profile.skinTone;
  const skinShadow = celShadow(skin, 0.22);
  const skinDeep = celShadow(skin, 0.36);
  const skinInk = inkFor(skin, 0.72);
  const isBack = perspective === 'trasera';
  const isSide = perspective === 'lateral';

  // 1. Sculpted Neck + Chin Cast Shadow
  const neckW = rx * 0.36;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(neckBase.x - neckW, neckBase.y + 4);
  ctx.lineTo(headCenter.x - neckW * 0.9, headCenter.y + ry * 0.55);
  ctx.lineTo(headCenter.x + neckW * 0.9, headCenter.y + ry * 0.55);
  ctx.lineTo(neckBase.x + neckW, neckBase.y + 4);
  ctx.quadraticCurveTo(neckBase.x, neckBase.y + 9, neckBase.x - neckW, neckBase.y + 4);
  ctx.closePath();
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Cast shadow beneath chin/jawline
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.ellipse(headCenter.x, headCenter.y + ry * 0.72, rx * 0.62, ry * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = skinInk;
  ctx.lineWidth = 1.75;
  ctx.stroke();
  ctx.restore();

  // 2. Sculpted Cranium, Cheekbones & Jawline (NEVER a plain circle!)
  ctx.save();
  ctx.translate(headCenter.x, headCenter.y);
  ctx.rotate(pose.headTilt);

  const jawNarrow =
    profile.face.headShape === 'corazon'
      ? 0.54
      : profile.face.headShape === 'angulosa'
        ? 0.78
        : profile.face.headShape === 'redondeada'
          ? 0.82
          : profile.face.headShape === 'alargada'
            ? 0.64
            : 0.7;
  const chinDrop = profile.face.headShape === 'alargada' ? 1.12 : profile.face.headShape === 'redondeada' ? 0.94 : 1.02;

  // Far ear (visible in frontal & trasera)
  if (perspective === 'frontal' || perspective === 'trasera') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = side === -1 ? skinShadow : skin;
      ctx.strokeStyle = skinInk;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.ellipse(side * rx * 0.96, ry * 0.06, rx * 0.16, ry * 0.22, side * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  const traceHeadContour = () => {
    ctx.beginPath();
    if (isSide) {
      // True anatomical side profile: cranium -> forehead -> brow -> nose bridge -> lips -> chin -> jaw
      ctx.moveTo(-rx * 0.15, -ry * 0.98);
      ctx.bezierCurveTo(rx * 0.62, -ry * 0.96, rx * 0.88, -ry * 0.52, rx * 0.86, -ry * 0.14);
      // Nose profile (adapts to noseStyle!)
      const noseOut =
        profile.face.noseStyle === 'aguilena'
          ? 1.2
          : profile.face.noseStyle === 'definida'
            ? 1.14
            : profile.face.noseStyle === 'pequena'
              ? 1.02
              : 1.08;
      ctx.lineTo(rx * noseOut, ry * 0.14);
      ctx.quadraticCurveTo(rx * (noseOut - 0.05), ry * 0.25, rx * 0.84, ry * 0.27);
      // Upper/lower lip contour + sculpted chin
      ctx.quadraticCurveTo(rx * 0.92, ry * 0.42, rx * 0.84, ry * 0.56);
      ctx.quadraticCurveTo(rx * 0.9, ry * 0.76, rx * 0.72, ry * 0.96 * chinDrop);
      ctx.quadraticCurveTo(rx * 0.22, ry * 1.04 * chinDrop, -rx * 0.32, ry * 0.76);
      ctx.bezierCurveTo(-rx * 0.94, ry * 0.52, -rx * 1.04, -ry * 0.35, -rx * 0.65, -ry * 0.82);
      ctx.quadraticCurveTo(-rx * 0.42, -ry * 0.98, -rx * 0.15, -ry * 0.98);
    } else if (perspective === 'tres_cuartos') {
      // Sculpted 3/4 view with subtle cheekbone contour & tapered chin!
      ctx.moveTo(0, -ry * 0.98);
      ctx.bezierCurveTo(rx * 0.72, -ry * 0.96, rx * 0.96, -ry * 0.48, rx * 0.92, -ry * 0.06);
      // Slight far cheek swell & chin taper
      ctx.quadraticCurveTo(rx * 0.98, ry * 0.24, rx * 0.82, ry * 0.54);
      ctx.quadraticCurveTo(rx * 0.62, ry * 0.92 * chinDrop, rx * 0.22, ry * 1.02 * chinDrop);
      ctx.quadraticCurveTo(-rx * 0.28, ry * 1.0 * chinDrop, -rx * jawNarrow * 0.96, ry * 0.62);
      ctx.bezierCurveTo(-rx * 1.02, ry * 0.24, -rx * 1.0, -ry * 0.54, -rx * 0.56, -ry * 0.88);
      ctx.quadraticCurveTo(-rx * 0.32, -ry * 0.99, 0, -ry * 0.98);
    } else {
      // Frontal / Trasera sculpted oval/jaw contour
      ctx.moveTo(0, -ry * 0.98);
      ctx.bezierCurveTo(rx * 0.78, -ry * 0.96, rx * 1.0, -ry * 0.46, rx * 0.94, ry * 0.04);
      ctx.quadraticCurveTo(rx * jawNarrow * 1.12, ry * 0.64, rx * 0.34, ry * 0.96 * chinDrop);
      ctx.quadraticCurveTo(0, ry * 1.06 * chinDrop, -rx * 0.34, ry * 0.96 * chinDrop);
      ctx.quadraticCurveTo(-rx * jawNarrow * 1.12, ry * 0.64, -rx * 0.94, ry * 0.04);
      ctx.bezierCurveTo(-rx * 1.0, -ry * 0.46, -rx * 0.78, -ry * 0.96, 0, -ry * 0.98);
    }
    ctx.closePath();
  };

  traceHeadContour();
  ctx.fillStyle = skin;
  ctx.fill();

  // Cel shading on back/side of face + rim light
  ctx.save();
  traceHeadContour();
  ctx.clip();
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(-rx * 1.2, -ry * 1.2);
  ctx.lineTo(-rx * (0.42 - turnFactor * 0.14), -ry * 1.2);
  ctx.quadraticCurveTo(-rx * 0.32, 0, -rx * 0.14, ry * 1.25);
  ctx.lineTo(-rx * 1.2, ry * 1.25);
  ctx.closePath();
  ctx.fill();

  // Soft warm rim highlight along leading cheek/forehead
  ctx.strokeStyle = moodRimColor(lightingMood);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(rx * 0.56, -ry * 0.76);
  ctx.quadraticCurveTo(rx * 0.92, -ry * 0.1, rx * 0.64, ry * 0.72);
  ctx.stroke();

  // Soft cheek blush & optional freckles
  if (!isBack) {
    const blushA =
      (profile.face.blushIntensity ?? 0.25) +
      (expression === 'feliz' || expression === 'risa' ? 0.2 : expression === 'sorprendido' ? 0.1 : 0);
    if (blushA > 0.05) {
      const fx = rx * turnFactor * 0.34;
      ctx.fillStyle = `rgba(232, 118, 128, ${clamp(blushA * 0.35, 0, 0.32)})`;
      if (!isSide) {
        ctx.beginPath();
        ctx.ellipse(fx - rx * 0.44, ry * 0.26, rx * 0.2, ry * 0.11, 0, 0, Math.PI * 2);
        ctx.ellipse(fx + rx * 0.44, ry * 0.26, rx * 0.18, ry * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(rx * 0.38, ry * 0.28, rx * 0.2, ry * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (profile.face.freckles && !isSide) {
      const fx = rx * turnFactor * 0.34;
      ctx.fillStyle = skinDeep;
      ctx.globalAlpha = 0.55;
      for (const [dx, dy] of [
        [-0.42, 0.22],
        [-0.34, 0.26],
        [-0.48, 0.27],
        [0.36, 0.22],
        [0.44, 0.26],
      ]) {
        ctx.beginPath();
        ctx.arc(fx + rx * dx, ry * dy, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  traceHeadContour();
  ctx.strokeStyle = skinInk;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Near ear (in 3/4 & side view) + optional earring
  if (perspective === 'tres_cuartos' || isSide) {
    const earX = isSide ? -rx * 0.18 : -rx * 0.88;
    const earY = ry * 0.08;
    ctx.fillStyle = skin;
    ctx.strokeStyle = skinInk;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.ellipse(earX, earY, rx * 0.16, ry * 0.22, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Subtle inner ear curve
    ctx.beginPath();
    ctx.strokeStyle = skinShadow;
    ctx.lineWidth = 1.25;
    ctx.arc(earX + 1, earY, rx * 0.07, -0.8, 1.4);
    ctx.stroke();

    if (profile.wardrobe.accessory === 'aretes') {
      ctx.fillStyle = profile.wardrobe.accessoryColor;
      ctx.strokeStyle = inkFor(profile.wardrobe.accessoryColor, 0.7);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(earX + 1, earY + ry * 0.24, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 3. EXPRESSIVE FACIAL FEATURES (Eyes, Brows, Nose, Mouth/Visemes, Glasses, Facial Hair)
  if (!isBack) {
    const faceShiftX = isSide ? rx * 0.56 : rx * turnFactor * 0.26;
    const eyeY = -ry * 0.04;
    const eyeScale = m.eyeScale;
    const eyeW = rx * 0.21 * eyeScale;
    const eyeH = ry * 0.2 * eyeScale;

    // Gaze offset normalized toward target
    let gazeX = isSide ? 0.24 : turnFactor * 0.16;
    let gazeY = 0;
    if (gazeLocal) {
      const gx = gazeLocal.x - headCenter.x;
      const gy = gazeLocal.y - headCenter.y;
      const gLen = Math.hypot(gx, gy) || 1;
      gazeX = clamp((gx / gLen) * 0.38, -0.34, 0.34);
      gazeY = clamp((gy / gLen) * 0.28, -0.24, 0.24);
    }

    // Expression parameters (10 genuinely distinct, appealing facial expressions!)
    let upperLidDrop = 0;
    let lowerLidLift = 0;
    let eyeOpenMul = 1;
    let pupilMul = 1;
    let browLiftL = -1.2;
    let browLiftR = -1.2;
    let browTiltL = 0; // + tilts outer up, - furrows inner down
    let browTiltR = 0;

    switch (expression) {
      case 'feliz':
        lowerLidLift = 0.26;
        browLiftL = -2.8;
        browLiftR = -2.8;
        break;
      case 'risa':
        lowerLidLift = 0.62;
        browLiftL = -3.4;
        browLiftR = -3.4;
        break;
      case 'sorprendido':
        eyeOpenMul = 1.26;
        pupilMul = 0.78;
        browLiftL = -5.6;
        browLiftR = -5.6;
        break;
      case 'asustado':
        eyeOpenMul = 1.22;
        pupilMul = 0.68;
        browLiftL = -4.5;
        browLiftR = -4.5;
        browTiltL = 0.22;
        browTiltR = -0.22;
        break;
      case 'enojado':
        upperLidDrop = 0.24;
        browLiftL = 1.4;
        browLiftR = 1.4;
        browTiltL = -0.34;
        browTiltR = 0.34;
        break;
      case 'triste':
        upperLidDrop = 0.14;
        browLiftL = -1.8;
        browLiftR = -1.8;
        browTiltL = 0.26;
        browTiltR = -0.26;
        break;
      case 'preocupado':
        browLiftL = -2.4;
        browLiftR = -2.4;
        browTiltL = 0.22;
        browTiltR = -0.22;
        break;
      case 'confundido':
        browLiftL = -4.2;
        browLiftR = 0.2;
        browTiltL = 0.12;
        browTiltR = 0.16;
        break;
      case 'cansado':
        upperLidDrop = 0.42;
        lowerLidLift = 0.16;
        browLiftL = 0.8;
        browLiftR = 0.8;
        break;
      default:
        break;
    }

    const effectiveBlink = Math.max(blinkClosure, upperLidDrop * 0.35);

    const drawSingleEye = (ex: number, ey: number, wMul: number, isLeft: boolean) => {
      const ew = eyeW * wMul;
      const eh = eyeH * eyeOpenMul;

      if (blinkClosure > 0.78 || expression === 'risa') {
        // Expressive curved closed / laughing eye arc
        ctx.strokeStyle = '#1d1626';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (expression === 'risa') {
          ctx.arc(ex, ey + eh * 0.22, ew * 0.86, Math.PI * 1.12, Math.PI * 1.88);
        } else {
          ctx.arc(ex, ey - eh * 0.18, ew * 0.85, Math.PI * 0.12, Math.PI * 0.88);
        }
        ctx.stroke();
        return;
      }

      // Sclera almond shape
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, ew, eh, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#faf8f5';
      ctx.fill();

      // Clip iris & pupil inside sclera
      ctx.save();
      ctx.clip();

      const irisR = Math.min(ew, eh) * 0.78 * pupilMul;
      const ix = ex + gazeX * ew * 0.7;
      const iy = ey + gazeY * eh * 0.65;

      // Rich shaded iris
      ctx.fillStyle = profile.face.eyeColor;
      ctx.beginPath();
      ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Darker top iris ring + crisp pupil
      ctx.fillStyle = celShadow(profile.face.eyeColor, 0.45);
      ctx.beginPath();
      ctx.arc(ix, iy - irisR * 0.16, irisR * 0.88, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#181322';
      ctx.beginPath();
      ctx.arc(ix, iy, irisR * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Dual cinematic specular catchlights (brings character eyes to life!)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ix - irisR * 0.3, iy - irisR * 0.3, Math.max(1.2, irisR * 0.28), 0, Math.PI * 2);
      ctx.arc(ix + irisR * 0.25, iy + irisR * 0.25, Math.max(0.7, irisR * 0.13), 0, Math.PI * 2);
      ctx.fill();

      // Upper eyelid overlay (for blink, angry, tired, sad)
      const lidH = eh * 2 * clamp(upperLidDrop + effectiveBlink * 0.85, 0, 1);
      if (lidH > 0.4) {
        ctx.fillStyle = skinShadow;
        ctx.fillRect(ex - ew - 2, ey - eh - 2, ew * 2 + 4, lidH);
      }
      // Lower eyelid cheek lift (for happy)
      if (lowerLidLift > 0.05) {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.ellipse(ex, ey + eh * (1.32 - lowerLidLift * 0.55), ew * 1.15, eh * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Crisp calligraphic upper eyelash line
      ctx.strokeStyle = '#1b1524';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const topY = ey - eh * (1 - clamp(upperLidDrop + effectiveBlink * 0.75, 0, 0.85));
      ctx.moveTo(ex - ew * 1.04, ey + (isLeft ? 0.5 : 0));
      ctx.quadraticCurveTo(ex, topY - eh * 0.22, ex + ew * 1.06, ey + (isLeft ? 0 : 0.5));
      ctx.stroke();

      // Subtle under-eye tired crease for 'cansado' or older adults
      if (expression === 'cansado' || profile.ageGroup === 'adulto_mayor') {
        ctx.strokeStyle = skinDeep;
        ctx.lineWidth = 1.05;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(ex, ey + eh * 0.35, ew * 0.72, 0.22 * Math.PI, 0.78 * Math.PI);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    };

    const drawBrow = (bx: number, by: number, wMul: number, lift: number, tilt: number) => {
      const bw = eyeW * 1.05 * wMul;
      const thick = 2.1 * clamp(profile.face.eyebrowThickness, 0.75, 1.35);
      ctx.save();
      ctx.translate(bx, by + lift);
      ctx.rotate(tilt);
      ctx.strokeStyle = inkFor(profile.hairColor, 0.6);
      ctx.lineWidth = thick;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bw, 0.8);
      ctx.quadraticCurveTo(0, -2.8, bw, 0.4);
      ctx.stroke();
      ctx.restore();
    };

    if (isSide) {
      drawSingleEye(faceShiftX, eyeY, 0.78, false);
      drawBrow(faceShiftX, eyeY - eyeH * 1.68, 0.82, browLiftR, browTiltR);
    } else {
      const eyeSpacing = rx * (0.41 - turnFactor * 0.05);
      const nearEyeX = faceShiftX - eyeSpacing;
      const farEyeX = faceShiftX + eyeSpacing * (1 - turnFactor * 0.18);
      const farWidthMul = 1 - turnFactor * 0.18;

      drawSingleEye(nearEyeX, eyeY, 1, true);
      drawSingleEye(farEyeX, eyeY, farWidthMul, false);
      drawBrow(nearEyeX, eyeY - eyeH * 1.72, 1, browLiftL, browTiltL);
      drawBrow(farEyeX, eyeY - eyeH * 1.72, farWidthMul, browLiftR, browTiltR);
    }

    // Anatomical stylized nose (frontal / 3/4 subtle bridge + shadow; lateral already in silhouette!)
    if (!isSide) {
      const nx = faceShiftX + rx * turnFactor * 0.14;
      const ny = ry * 0.18;
      ctx.strokeStyle = skinDeep;
      ctx.fillStyle = skinShadow;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (perspective === 'tres_cuartos') {
        const protrude =
          profile.face.noseStyle === 'aguilena'
            ? 5.8
            : profile.face.noseStyle === 'definida'
              ? 5.0
              : profile.face.noseStyle === 'pequena'
                ? 3.0
                : 4.1;
        ctx.moveTo(nx - 1.5, ny - ry * 0.22);
        ctx.quadraticCurveTo(nx + protrude, ny + 1, nx - 0.5, ny + 3.2);
        ctx.stroke();
      } else {
        ctx.moveTo(nx - 2.6, ny + 1.2);
        ctx.quadraticCurveTo(nx, ny + 3.4, nx + 2.6, ny + 1.2);
        ctx.stroke();
      }
    }

    // Optional Facial Hair (Short Beard / Mustache)
    if (profile.face.facialHair === 'barba_corta') {
      ctx.save();
      traceHeadContour();
      ctx.clip();
      ctx.fillStyle = mixColor(profile.hairColor, skinShadow, 0.35);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(faceShiftX * 0.7, ry * 0.76, rx * 0.76, ry * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    } else if (profile.face.facialHair === 'bigote') {
      ctx.fillStyle = profile.hairColor;
      ctx.beginPath();
      ctx.ellipse(faceShiftX, ry * 0.36, rx * 0.28, ry * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. EXPRESSIVE MOUTH & 9-VISEME LIP-SYNC RENDERER
    const mx = isSide ? rx * 0.74 : faceShiftX;
    const my = ry * 0.49;
    const mw = rx * (isSide ? 0.24 : 0.32 * (1 - turnFactor * 0.16));
    drawMouth(ctx, mx, my, mw, ry * 0.24, expression, viseme, skinInk);

    // 5. Optional Eyeglasses ('lentes')
    if (profile.wardrobe.accessory === 'lentes') {
      ctx.save();
      ctx.strokeStyle = profile.wardrobe.accessoryColor;
      ctx.lineWidth = 2.0;
      ctx.fillStyle = 'rgba(220, 240, 255, 0.18)';
      if (isSide) {
        ctx.beginPath();
        ctx.roundRect(faceShiftX - eyeW * 1.15, eyeY - eyeH * 1.3, eyeW * 2.2, eyeH * 2.5, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(faceShiftX - eyeW * 1.15, eyeY - eyeH * 0.3);
        ctx.lineTo(-rx * 0.22, ry * 0.02);
        ctx.stroke();
      } else {
        const sp = rx * (0.37 - turnFactor * 0.06);
        const lx = faceShiftX - sp;
        const rxx = faceShiftX + sp * (1 - turnFactor * 0.22);
        const lw = eyeW * 1.38;
        const rw = eyeW * 1.38 * (1 - turnFactor * 0.22);
        const lh = eyeH * 1.48;
        ctx.beginPath();
        ctx.roundRect(lx - lw, eyeY - lh, lw * 2, lh * 2, 5);
        ctx.roundRect(rxx - rw, eyeY - lh, rw * 2, lh * 2, 5);
        ctx.fill();
        ctx.stroke();
        // Bridge
        ctx.beginPath();
        ctx.moveTo(lx + lw, eyeY - 1);
        ctx.quadraticCurveTo((lx + rxx) * 0.5, eyeY - 4, rxx - rw, eyeY - 1);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  mw: number,
  maxH: number,
  expression: CartoonExpressionId,
  viseme: CartoonViseme,
  ink: string
): void {
  ctx.save();
  ctx.translate(mx, my);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Active speech viseme takes mouth shape priority while retaining emotional corners!
  if (viseme !== 'rest') {
    const happyLift = expression === 'feliz' || expression === 'risa' ? -2 : expression === 'triste' || expression === 'enojado' ? 2 : 0;
    const drawOpenCavity = (w: number, h: number, showTeeth: boolean, roundness: number) => {
      ctx.beginPath();
      if (roundness > 0.7) {
        ctx.ellipse(0, happyLift * 0.3, w, h, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(-w, happyLift);
        ctx.quadraticCurveTo(0, -h * 0.55, w, happyLift);
        ctx.quadraticCurveTo(w * 0.75, h * 1.15, 0, h * 1.12);
        ctx.quadraticCurveTo(-w * 0.75, h * 1.15, -w, happyLift);
        ctx.closePath();
      }
      ctx.fillStyle = '#5c1f2c';
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Tongue curve
      ctx.fillStyle = '#d46374';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.92, w * 0.65, h * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      if (showTeeth) {
        ctx.fillStyle = '#fbfaf8';
        ctx.fillRect(-w, -h, w * 2, h * 0.56);
      }
      ctx.restore();
      ctx.stroke();
    };

    switch (viseme) {
      case 'A':
        drawOpenCavity(mw * 0.95, maxH * 0.92, true, 0.25);
        break;
      case 'E':
        drawOpenCavity(mw * 1.08, maxH * 0.52, true, 0.15);
        break;
      case 'I':
        drawOpenCavity(mw * 1.02, maxH * 0.36, true, 0.1);
        break;
      case 'O':
        drawOpenCavity(mw * 0.62, maxH * 0.78, false, 0.95);
        break;
      case 'U':
        drawOpenCavity(mw * 0.44, maxH * 0.52, false, 1.0);
        break;
      case 'FV':
        // Upper teeth lightly resting over lower lip
        ctx.beginPath();
        ctx.moveTo(-mw * 0.85, 0);
        ctx.quadraticCurveTo(0, 2.5, mw * 0.85, 0);
        ctx.stroke();
        ctx.fillStyle = '#faf8f6';
        ctx.fillRect(-mw * 0.42, -1.5, mw * 0.84, 3.2);
        break;
      case 'MBP':
        // Pressed closed bilabial lips
        ctx.beginPath();
        ctx.moveTo(-mw * 0.82, 0.6);
        ctx.quadraticCurveTo(0, -1.2, mw * 0.82, 0.6);
        ctx.stroke();
        break;
      case 'CONS':
        drawOpenCavity(mw * 0.78, maxH * 0.34, true, 0.2);
        break;
    }
    ctx.restore();
    return;
  }

  // Non-speaking expressive mouths (10 distinct expressions)
  switch (expression) {
    case 'feliz':
      ctx.beginPath();
      ctx.moveTo(-mw * 0.96, -1.5);
      ctx.quadraticCurveTo(0, maxH * 0.76, mw * 0.96, -1.5);
      ctx.stroke();
      break;
    case 'risa': {
      ctx.beginPath();
      ctx.moveTo(-mw * 1.05, -2.5);
      ctx.quadraticCurveTo(0, -1, mw * 1.05, -2.5);
      ctx.quadraticCurveTo(mw * 0.65, maxH * 1.15, 0, maxH * 1.08);
      ctx.quadraticCurveTo(-mw * 0.65, maxH * 1.15, -mw * 1.05, -2.5);
      ctx.closePath();
      ctx.fillStyle = '#5c1f2c';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-mw * 1.1, -4, mw * 2.2, maxH * 0.44);
      ctx.fillStyle = '#d9697a';
      ctx.beginPath();
      ctx.ellipse(0, maxH * 0.95, mw * 0.62, maxH * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.stroke();
      break;
    }
    case 'sorprendido':
      ctx.beginPath();
      ctx.ellipse(0, maxH * 0.18, mw * 0.54, maxH * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#571e2b';
      ctx.fill();
      ctx.stroke();
      break;
    case 'asustado':
      ctx.beginPath();
      ctx.moveTo(-mw * 0.85, maxH * 0.35);
      ctx.quadraticCurveTo(0, -maxH * 0.35, mw * 0.85, maxH * 0.35);
      ctx.quadraticCurveTo(0, maxH * 0.82, -mw * 0.85, maxH * 0.35);
      ctx.closePath();
      ctx.fillStyle = '#571e2b';
      ctx.fill();
      ctx.stroke();
      break;
    case 'enojado':
      ctx.beginPath();
      ctx.moveTo(-mw * 0.9, maxH * 0.32);
      ctx.quadraticCurveTo(0, -maxH * 0.38, mw * 0.9, maxH * 0.32);
      ctx.stroke();
      break;
    case 'triste':
    case 'preocupado':
      ctx.beginPath();
      ctx.moveTo(-mw * 0.82, maxH * 0.28);
      ctx.quadraticCurveTo(0, -maxH * 0.28, mw * 0.82, maxH * 0.28);
      ctx.stroke();
      break;
    case 'confundido':
      ctx.beginPath();
      ctx.moveTo(-mw * 0.72, 1.5);
      ctx.bezierCurveTo(-mw * 0.2, -2.5, mw * 0.2, 3.2, mw * 0.76, -1.2);
      ctx.stroke();
      break;
    case 'cansado':
      ctx.beginPath();
      ctx.moveTo(-mw * 0.62, 1.2);
      ctx.quadraticCurveTo(0, 2.8, mw * 0.62, 0.8);
      ctx.stroke();
      break;
    default:
      // Warm relaxed neutral mouth with subtle lower-lip shadow tick
      ctx.beginPath();
      ctx.moveTo(-mw * 0.72, 0);
      ctx.quadraticCurveTo(0, 2.8, mw * 0.72, -0.4);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

// ============================================================================
// ACCESSORIES (Cap, Necklace, Watch)
// ============================================================================

function drawCapAccessory(
  ctx: CanvasRenderingContext2D,
  profile: CartoonCharacterProfile,
  pose: SolvedCartoonPose,
  perspective: CartoonPerspective
): void {
  if (profile.wardrobe.accessory !== 'gorra') return;
  const { metrics: m, headCenter, turnFactor } = pose;
  const rx = m.headWidth * 0.54;
  const ry = m.headHeight * 0.52;
  const fill = profile.wardrobe.accessoryColor;
  const ink = inkFor(fill, 0.78);

  ctx.save();
  ctx.translate(headCenter.x, headCenter.y);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = fill;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;

  // Dome
  ctx.beginPath();
  ctx.arc(0, -ry * 0.42, rx * 1.04, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Visor pointing forward (or back if trasera)
  const visorDir = perspective === 'trasera' ? 0 : 1;
  if (visorDir !== 0) {
    ctx.fillStyle = celShadow(fill, 0.24);
    ctx.beginPath();
    ctx.ellipse(rx * (0.28 + turnFactor * 0.56), -ry * 0.42, rx * 0.88, ry * 0.16, 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// MAIN PUBLIC CHARACTER RENDER ENTRYPOINT
// ============================================================================

/**
 * Renders a complete ONIRIA Cartoon Style character with layered depth sorting,
 * continuous anatomical contours, cool-shifted cel shading, dynamic secondary hair,
 * 4 true perspectives, 10 facial expressions, and 9 lip-sync visemes.
 *
 * Character local origin (0, 0) is exact ground contact between the feet.
 */
export function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  options: CharacterRenderOptions
): void {
  const {
    profile,
    pose,
    perspective,
    facing,
    animation,
    lightingMood = 'calido_restaurante',
    showContactShadow = true,
  } = options;
  const m = pose.metrics;
  const w = profile.wardrobe;

  const skin = profile.skinTone;
  const skinShadow = celShadow(skin, 0.23);
  const skinInk = inkFor(skin, 0.72);

  // Far limbs get slightly deeper shade for immediate atmospheric depth separation
  const farSkin = celShadow(skin, 0.12);
  const farTop = celShadow(w.topColor, 0.12);
  const farBot = celShadow(w.bottomColor, 0.12);

  const sleeveRatio =
    w.sleeveLength === 'larga' ? 0.92 : w.sleeveLength === 'media' ? 0.62 : 0.36;
  const pantsRatio =
    w.bottom === 'shorts' || w.bottom === 'falda' || w.bottom === 'ninguno' ? 0 : 0.96;

  const handMode =
    animation === 'senalar'
      ? 'pointing'
      : animation === 'sujetar_objeto' || animation === 'entregar_objeto'
        ? 'holding'
        : 'relaxed';

  ctx.save();
  // Mirror horizontally only for facing direction (+1 right / -1 left)
  // True perspective geometry (frontal / 3/4 / lateral / trasera) is drawn anatomically!
  ctx.scale(facing * pose.squashX, pose.squashY);

  // 0. Ground Contact Shadow (anchored cleanly at y = 0)
  if (showContactShadow) {
    ctx.save();
    ctx.fillStyle = `rgba(18, 13, 32, ${pose.shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x * 0.35, 2, pose.shadowRadiusX, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const drawLegLayer = (limb: SolvedLimb, isFar: boolean) => {
    const legSkin = isFar ? farSkin : skin;
    const legPant = isFar ? farBot : w.bottomColor;
    const legFill = pantsRatio > 0 ? legPant : legSkin;
    const legShadow = celShadow(legFill, 0.25);
    const legInk = inkFor(legFill, 0.75);

    drawContinuousLimb(
      ctx,
      limb.root,
      limb.mid,
      limb.end,
      m.thighRadius,
      (m.thighRadius + m.calfRadius) * 0.5,
      m.calfRadius * 0.78,
      legFill,
      legShadow,
      legInk,
      {
        rolledCuff: pantsRatio > 0 && Boolean(w.rolledCuffs),
        cuffColor: celHighlight(legPant, 0.36),
      }
    );

    drawFootwear(
      ctx,
      limb.end,
      limb.tip,
      m.footLen,
      w.footwear,
      isFar ? celShadow(w.footwearColor, 0.14) : w.footwearColor,
      legSkin,
      pose.turnFactor
    );
  };

  const drawArmLayer = (limb: SolvedLimb, isFar: boolean, isPointingArm: boolean) => {
    const armSkin = isFar ? farSkin : skin;
    const sleeveFill = isFar ? farTop : w.topColor;
    drawContinuousLimb(
      ctx,
      limb.root,
      limb.mid,
      limb.end,
      m.armRadius,
      (m.armRadius + m.forearmRadius) * 0.5,
      m.forearmRadius * 0.78,
      armSkin,
      celShadow(armSkin, 0.22),
      skinInk,
      {
        lineWidth: 1.75,
        sleeveRatio,
        sleeveFill,
        sleeveShadow: celShadow(sleeveFill, 0.24),
        sleeveInk: inkFor(sleeveFill, 0.76),
      }
    );
    drawHand(
      ctx,
      limb.end,
      limb.tip,
      m.handLen,
      armSkin,
      celShadow(armSkin, 0.24),
      skinInk,
      isPointingArm ? 'pointing' : handMode === 'pointing' ? 'relaxed' : handMode
    );

    // Optional wristwatch on near wrist
    if (!isFar && w.accessory === 'reloj') {
      const n = perpUnit(limb.mid.x, limb.mid.y, limb.end.x, limb.end.y);
      ctx.strokeStyle = w.accessoryColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(limb.end.x - n.x * 4.5, limb.end.y - n.y * 4.5);
      ctx.lineTo(limb.end.x + n.x * 4.5, limb.end.y + n.y * 4.5);
      ctx.stroke();
    }
  };

  // LAYERED DEPTH ORDER (strict painterly painter's algorithm):
  // 1. Back hair curtain (behind shoulders/torso)
  if (perspective !== 'trasera') {
    drawBackHairLayer(ctx, profile, pose, perspective);
  }

  // 2. Far Arm (behind torso, except when crossing arms over chest!)
  if (animation !== 'cruzar_brazos') {
    drawArmLayer(pose.farArm, true, false);
  }

  // 3. Far Leg -> Near Leg
  drawLegLayer(pose.farLeg, true);
  drawLegLayer(pose.nearLeg, false);

  // 4. Sculpted Torso, Clothing, Print & Outer Layers
  drawTorsoAndClothing(ctx, profile, pose, perspective, lightingMood);

  // Optional Necklace ('collar')
  if (w.accessory === 'collar' && perspective !== 'trasera') {
    ctx.strokeStyle = w.accessoryColor;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(pose.chest.x + m.shoulderHalfWidth * pose.turnFactor * 0.15, pose.chest.y + 1, m.shoulderHalfWidth * 0.36, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = celHighlight(w.accessoryColor, 0.3);
    ctx.beginPath();
    ctx.arc(pose.chest.x + m.shoulderHalfWidth * pose.turnFactor * 0.15, pose.chest.y + 1 + m.shoulderHalfWidth * 0.36, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Head + Face + Front Hair + Cap
  drawSculptedHead(ctx, options);
  drawFrontHairLayer(ctx, profile, pose, perspective);
  if (perspective === 'trasera') {
    // In back view, flowing back hair drapes over the back of shoulders!
    drawBackHairLayer(ctx, profile, pose, perspective);
  }
  drawCapAccessory(ctx, profile, pose, perspective);

  // 6. Crossed Far Arm (if arms crossed in front of torso) + Near Arm
  if (animation === 'cruzar_brazos') {
    drawArmLayer(pose.farArm, false, false);
  }
  drawArmLayer(pose.nearArm, false, animation === 'senalar');

  ctx.restore();
}
