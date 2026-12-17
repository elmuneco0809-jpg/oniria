import type {
  CartoonAgeGroup,
  CartoonAnimationId,
  CartoonBuildType,
  CartoonCharacterProfile,
  CartoonPerspective,
} from './types';

export interface Vec2 {
  x: number;
  y: number;
}

export interface AnatomicalMetrics {
  totalHeight: number; // px in reference stage coordinates (~175 - 265px)
  headHeight: number;
  headWidth: number;
  neckLength: number;
  torsoLength: number;
  pelvisHeight: number;
  shoulderHalfWidth: number;
  waistHalfWidth: number;
  hipHalfWidth: number;
  upperArmLen: number;
  forearmLen: number;
  handLen: number;
  thighLen: number;
  calfLen: number;
  footLen: number;
  armRadius: number;
  forearmRadius: number;
  thighRadius: number;
  calfRadius: number;
  eyeScale: number;
  jawSoftness: number; // 0 = sharp/angular, 1 = soft/childlike
  strideLength: number; // horizontal px covered per full 2-step cycle
}

export interface SolvedLimb {
  root: Vec2;
  mid: Vec2;
  end: Vec2;
  tip: Vec2;
}

export interface SolvedHairNode {
  x: number;
  y: number;
  angle: number;
}

export interface SolvedCartoonPose {
  metrics: AnatomicalMetrics;
  /** Ground root reference (0, 0) in local character space (Y goes UP as negative canvas Y) */
  pelvis: Vec2;
  pelvisTilt: number;
  waist: Vec2;
  chest: Vec2;
  torsoTilt: number;
  neckBase: Vec2;
  headCenter: Vec2;
  headTilt: number;
  /** Near = closer to viewer in 3/4 & side; Far = behind torso */
  nearArm: SolvedLimb;
  farArm: SolvedLimb;
  nearLeg: SolvedLimb;
  farLeg: SolvedLimb;
  /** Secondary physics chain for flowing/long hair (3 trailing nodes from crown/nape) */
  hairChain: SolvedHairNode[];
  /** Blink closure 0 (open) to 1 (closed) */
  blinkClosure: number;
  /** Breathing expansion 0..1 */
  breathPhase: number;
  /** Perspective horizontal projection factor: 0 = frontal, 0.55 = 3/4, 0.92 = lateral, 0 = trasera */
  turnFactor: number;
  /** Ground contact shadow width & opacity */
  shadowRadiusX: number;
  shadowAlpha: number;
  /** Subtle squash/stretch scale on chest/pelvis */
  squashX: number;
  squashY: number;
}

export interface PoseSolveInput {
  profile: CartoonCharacterProfile;
  time: number;
  animation: CartoonAnimationId;
  animationProgress: number; // 0..1 within current event
  speed?: number;
  intensity?: number;
  perspective: CartoonPerspective;
  facing: 1 | -1;
  velocityX?: number;
  distanceWalked?: number;
  seatOffsetY?: number | null; // height of seat above ground in px (e.g. 64px for stool)
  handTargetLocal?: Vec2 | null; // local target relative to character feet
  windStrength?: number;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const x = clamp(t, 0, 1);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Computes age-authentic anatomical proportions (never uniform scaling across ages).
 * Children have proportionally larger heads, shorter legs, and softer jaws;
 * teenagers are lanky; adults have balanced 7.2-head animated feature proportions;
 * older adults have distinct posture and subtle shoulder/waist structure.
 */
export function computeAnatomicalMetrics(profile: CartoonCharacterProfile): AnatomicalMetrics {
  const ageTable: Record<
    CartoonAgeGroup,
    {
      baseHeight: number;
      headFraction: number;
      torsoFraction: number;
      legFraction: number;
      shoulderBase: number;
      waistBase: number;
      hipBase: number;
      eyeScale: number;
      jawSoftness: number;
    }
  > = {
    nino: {
      baseHeight: 168,
      headFraction: 0.42,
      torsoFraction: 0.23,
      legFraction: 0.3,
      shoulderBase: 19,
      waistBase: 16.5,
      hipBase: 18,
      eyeScale: 1.16,
      jawSoftness: 0.92,
    },
    adolescente: {
      baseHeight: 222,
      headFraction: 0.34,
      torsoFraction: 0.26,
      legFraction: 0.37,
      shoulderBase: 24,
      waistBase: 18,
      hipBase: 20.5,
      eyeScale: 1.07,
      jawSoftness: 0.62,
    },
    adulto_joven: {
      baseHeight: 238,
      headFraction: 0.33,
      torsoFraction: 0.26,
      legFraction: 0.365,
      shoulderBase: 27,
      waistBase: 19.5,
      hipBase: 22.5,
      eyeScale: 1.02,
      jawSoftness: 0.48,
    },
    adulto: {
      baseHeight: 248,
      headFraction: 0.325,
      torsoFraction: 0.265,
      legFraction: 0.36,
      shoulderBase: 29,
      waistBase: 21.5,
      hipBase: 24.5,
      eyeScale: 0.98,
      jawSoftness: 0.36,
    },
    adulto_mayor: {
      baseHeight: 232,
      headFraction: 0.335,
      torsoFraction: 0.27,
      legFraction: 0.345,
      shoulderBase: 27,
      waistBase: 22.5,
      hipBase: 24,
      eyeScale: 0.92,
      jawSoftness: 0.42,
    },
  };

  const buildTable: Record<
    CartoonBuildType,
    { widthMul: number; limbMul: number; waistMul: number }
  > = {
    delgada: { widthMul: 0.86, limbMul: 0.85, waistMul: 0.82 },
    media: { widthMul: 1.0, limbMul: 1.0, waistMul: 1.0 },
    atletica: { widthMul: 1.12, limbMul: 1.08, waistMul: 0.94 },
    robusta: { widthMul: 1.2, limbMul: 1.18, waistMul: 1.22 },
    corpulenta: { widthMul: 1.32, limbMul: 1.28, waistMul: 1.36 },
  };

  const age = ageTable[profile.ageGroup] ?? ageTable.adulto_joven;
  const bld = buildTable[profile.build] ?? buildTable.media;
  const p = profile.proportions;

  let distShoulder = 1;
  let distHip = 1;
  let distTorso = 1;
  let distLeg = 1;
  if (profile.distribution === 'hombros_anchos') {
    distShoulder = 1.14;
    distHip = 0.94;
  } else if (profile.distribution === 'cadera_ancha') {
    distShoulder = 0.94;
    distHip = 1.18;
  } else if (profile.distribution === 'torso_largo') {
    distTorso = 1.09;
    distLeg = 0.94;
  } else if (profile.distribution === 'piernas_largas') {
    distTorso = 0.94;
    distLeg = 1.09;
  }

  const totalHeight = age.baseHeight * clamp(p.heightScale, 0.72, 1.18);
  const headHeight = totalHeight * age.headFraction;
  // Cartoon heads are wide "bulbs": width close to height for most shapes.
  const headWidth =
    headHeight *
    (profile.face.headShape === 'redondeada'
      ? 0.96
      : profile.face.headShape === 'alargada'
        ? 0.74
        : profile.face.headShape === 'angulosa'
          ? 0.9
          : profile.face.headShape === 'corazon'
            ? 0.9
            : 0.86);
  const neckLength = headHeight * (profile.ageGroup === 'nino' ? 0.12 : 0.2);
  const torsoLength = totalHeight * age.torsoFraction * distTorso;
  const pelvisHeight = torsoLength * 0.34;
  const totalLeg = totalHeight * age.legFraction * distLeg * clamp(p.legLength, 0.85, 1.18);
  const thighLen = totalLeg * 0.49;
  const calfLen = totalLeg * 0.47;
  // Big bean shoes give the figure weight (style rule: 0.45–0.6 × head height).
  const footLen = headHeight * 0.58;

  // Long cartoon arms: relaxed hands hang near mid-thigh.
  const armBase = torsoLength * 1.34 * clamp(p.armLength, 0.88, 1.14);
  const upperArmLen = armBase * 0.48;
  const forearmLen = armBase * 0.44;
  const handLen = headHeight * 0.34;

  const shoulderHalfWidth =
    age.shoulderBase * bld.widthMul * distShoulder * clamp(p.shoulderWidth, 0.8, 1.25);
  const waistHalfWidth = age.waistBase * bld.waistMul * clamp(p.waistWidth, 0.78, 1.3);
  const hipHalfWidth = age.hipBase * bld.widthMul * distHip * clamp(p.waistWidth, 0.82, 1.22);

  // "Noodle" limbs: near-constant tubes, thickness tied to the head (≈ 0.12 × head height).
  const armRadius = headHeight * 0.056 * bld.limbMul;
  const forearmRadius = armRadius * 0.95;
  const thighRadius = headHeight * 0.068 * bld.limbMul;
  const calfRadius = thighRadius * 0.92;

  // Exact stride length tied to leg length so walk cycle never slides
  const strideLength = totalLeg * 1.42;

  return {
    totalHeight,
    headHeight,
    headWidth,
    neckLength,
    torsoLength,
    pelvisHeight,
    shoulderHalfWidth,
    waistHalfWidth,
    hipHalfWidth,
    upperArmLen,
    forearmLen,
    handLen,
    thighLen,
    calfLen,
    footLen,
    armRadius,
    forearmRadius,
    thighRadius,
    calfRadius,
    eyeScale: age.eyeScale * clamp(profile.face.eyeSize, 0.85, 1.2),
    jawSoftness: age.jawSoftness,
    strideLength,
  };
}

/**
 * Exact 2-bone analytical Inverse Kinematics solver in 2D canvas space (Y points down).
 * Guarantees continuous bone lengths with zero joint popping or separation.
 */
export function solveTwoBoneIK2D(
  root: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bendDir: 1 | -1
): { mid: Vec2; end: Vec2 } {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = Math.max(0.01, len1 + len2 - 0.5);
  const minReach = Math.abs(len1 - len2) + 0.5;
  const dist = clamp(rawDist, minReach, maxReach);

  const baseAngle = Math.atan2(dy, dx);
  const cosA = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const angleA = Math.acos(cosA);
  const jointAngle = baseAngle + bendDir * angleA;

  const mid: Vec2 = {
    x: root.x + Math.cos(jointAngle) * len1,
    y: root.y + Math.sin(jointAngle) * len1,
  };

  const scaleToDist = rawDist > 0.001 ? dist / rawDist : 1;
  const end: Vec2 = {
    x: root.x + dx * scaleToDist,
    y: root.y + dy * scaleToDist,
  };

  return { mid, end };
}

function fkLimb(
  root: Vec2,
  len1: number,
  len2: number,
  tipLen: number,
  ang1: number,
  ang2Rel: number,
  tipRel: number
): SolvedLimb {
  // Angles measured from straight down (+Y axis), positive = swinging forward (+X)
  const mid: Vec2 = {
    x: root.x + Math.sin(ang1) * len1,
    y: root.y + Math.cos(ang1) * len1,
  };
  const ang2 = ang1 + ang2Rel;
  const end: Vec2 = {
    x: mid.x + Math.sin(ang2) * len2,
    y: mid.y + Math.cos(ang2) * len2,
  };
  const angTip = ang2 + tipRel;
  const tip: Vec2 = {
    x: end.x + Math.sin(angTip) * tipLen,
    y: end.y + Math.cos(angTip) * tipLen,
  };
  return { root, mid, end, tip };
}

/**
 * Pose-to-pose acting: picks a key pose per beat, snaps to it quickly (with a little overshoot)
 * and then HOLDS — the adult-animation timing (strong pose, hold, fast change) instead of
 * endless sine-wave waving.
 */
function actingBeat(
  time: number,
  period: number,
  seed: number,
  count: number
): { from: number; to: number; k: number } {
  const x = time / Math.max(0.2, period);
  const beat = Math.floor(x);
  const local = x - beat;
  const pick = (b: number) => {
    let h = (b * 374761393 + seed * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return Math.abs(h ^ (h >>> 16)) % count;
  };
  let from = pick(beat - 1);
  let to = pick(beat);
  if (to === from) to = (to + 1) % count;
  if (from === to) from = (from + 1) % count;
  const k = easeOutBack(clamp(local / 0.3, 0, 1));
  return { from, to, k };
}

function seedOf(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h) % 9973;
}

/**
 * Deterministic procedural skeletal pose solver for all 12 core animations,
 * multi-perspective foreshortening, IK foot-ground contact, IK hand targeting,
 * natural breathing/blinking, and 3-node secondary hair physics.
 */
export function solveCartoonPose(input: PoseSolveInput): SolvedCartoonPose {
  const {
    profile,
    time,
    animation,
    animationProgress,
    perspective,
    facing,
    velocityX = 0,
    distanceWalked = 0,
    seatOffsetY = null,
    handTargetLocal = null,
    windStrength = 0.2,
  } = input;

  const speed = clamp(input.speed ?? 1, 0.35, 2.2);
  const intensity = clamp(input.intensity ?? 1, 0.25, 1.6);
  const m = computeAnatomicalMetrics(profile);

  // Perspective horizontal factor (0 = front, 0.56 = 3/4, 0.94 = side, 0 = back)
  const turnFactor =
    perspective === 'frontal' || perspective === 'trasera'
      ? 0
      : perspective === 'tres_cuartos'
        ? 0.56
        : 0.94;

  // Natural breathing & deterministic blinking
  const breathSpeed = animation === 'respiracion' ? 2.6 * speed : 1.75 * speed;
  const breathWave = Math.sin(time * breathSpeed);
  const breathPhase = 0.5 + 0.5 * breathWave;

  // Deterministic natural blink cycle (~every 3.4s, or rapid in 'parpadeo')
  const blinkPeriod = animation === 'parpadeo' ? 1.15 : 3.6;
  const blinkMod = ((time * speed + (profile.id.length % 5) * 0.43) % blinkPeriod + blinkPeriod) % blinkPeriod;
  let blinkClosure = 0;
  if (blinkMod < 0.16) {
    blinkClosure = Math.sin((blinkMod / 0.16) * Math.PI);
  }

  // Base standing pelvis height (character feet rest cleanly on y = 0 with natural ~6deg soft knee, never crouching!)
  const legRestHeight = m.thighLen + m.calfLen + m.pelvisHeight * 0.22 + m.footLen * 0.12;
  let pelvisX = 0;
  let pelvisY = -legRestHeight;
  let pelvisTilt = 0;
  let torsoTilt = profile.ageGroup === 'adulto_mayor' ? 0.07 : 0.015;
  let headTilt = 0;
  let squashX = 1;
  let squashY = 1;
  let shadowRadiusX = m.hipHalfWidth * 1.45;
  let shadowAlpha = 0.28;

  // Hip attachment spread (foreshortened by perspective)
  const hipSpread = m.hipHalfWidth * (1 - turnFactor * 0.72) * 0.54;
  const shoulderSpread = m.shoulderHalfWidth * (1 - turnFactor * 0.68);

  // Default relaxed arm angles (graceful slight S-curve at elbow)
  let nearArmAng1 = -0.1 + breathWave * 0.02;
  let nearArmAng2 = 0.22;
  let farArmAng1 = 0.08 - breathWave * 0.02;
  let farArmAng2 = 0.18;

  // Foot targets in local character space (y = 0 is exact ground plane!)
  const standStance = m.hipHalfWidth * (0.42 + turnFactor * 0.28);
  let nearFootTarget: Vec2 = { x: standStance * 0.45, y: 0 };
  let farFootTarget: Vec2 = { x: -standStance * 0.55, y: 0 };
  let useIKLegs = true;
  let useIKNearHand = false;
  let useIKFarHand = false;
  let nearHandGoal: Vec2 = { x: 24, y: -legRestHeight - m.torsoLength * 0.45 };
  let farHandGoal: Vec2 = { x: 18, y: -legRestHeight - m.torsoLength * 0.45 };

  // Animation choreography
  if (animation === 'reposo' || animation === 'respiracion' || animation === 'parpadeo') {
    const sway = Math.sin(time * 0.9 * speed) * 2.2 * intensity;
    const breathAmp = animation === 'respiracion' ? 3.2 : 1.4;
    pelvisX = sway * 0.4;
    pelvisY = -legRestHeight + breathWave * breathAmp * 0.35;
    torsoTilt += Math.sin(time * 0.85 * speed) * 0.02 * intensity;
    // idle head shifts are held poses, not a constant wobble
    const idle = actingBeat(time * speed, 2.3, seedOf(profile.id), 3);
    const idleHeads = [-0.05, 0.02, 0.07];
    headTilt = lerp(idleHeads[idle.from], idleHeads[idle.to], idle.k) * intensity;
    squashX = 1 + breathWave * 0.015 * (animation === 'respiracion' ? 1.8 : 1);
    squashY = 1 - breathWave * 0.01 * (animation === 'respiracion' ? 1.8 : 1);
  } else if (animation === 'caminar') {
    // Non-sliding distance-driven walk cycle!
    // When actor moves across stage, phase locks to distanceWalked / strideLength.
    // In studio preview (distanceWalked === 0), falls back to clean time-based walk.
    const cyclePhase =
      distanceWalked > 0.5
        ? (distanceWalked / m.strideLength) * Math.PI * 2
        : time * 4.4 * speed;
    const strideHalf = m.strideLength * 0.27 * intensity;
    const stepLift = Math.min(24, m.calfLen * 0.28) * intensity;

    // Contact / passing / lift curve for near & far feet (grounded during stance phase!)
    const footPos = (ph: number): Vec2 => {
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      // Forward during swing (c > 0), planted flat on y = 0 during stance (c <= 0)
      const x = s * strideHalf;
      const y = c > 0 ? -Math.pow(c, 0.75) * stepLift : 0;
      return { x, y };
    };

    nearFootTarget = footPos(cyclePhase);
    farFootTarget = footPos(cyclePhase + Math.PI);

    // Cartoon bounce (~3.5 % of height): low at contact, high at passing; head lags the body
    const bounce = Math.abs(Math.sin(cyclePhase)) * m.totalHeight * 0.036 * intensity;
    pelvisY = -legRestHeight + 5.5 - bounce;
    pelvisTilt = Math.sin(cyclePhase) * 0.06 * intensity;
    torsoTilt = 0.08 * intensity + Math.sin(cyclePhase * 2) * 0.03;
    headTilt = -0.04 + Math.sin(cyclePhase * 2 - 1.1) * 0.045;

    // Opposite loose arm swing with elbow lag
    const armSwing = 0.58 * intensity;
    nearArmAng1 = -Math.sin(cyclePhase) * armSwing;
    nearArmAng2 = 0.22 + Math.max(0, nearArmAng1) * 0.65;
    farArmAng1 = Math.sin(cyclePhase) * armSwing;
    farArmAng2 = 0.22 + Math.max(0, farArmAng1) * 0.65;
    shadowRadiusX = m.hipHalfWidth * (1.55 + Math.abs(Math.sin(cyclePhase)) * 0.22);
  } else if (animation === 'girar') {
    // Anticipation -> swift weight-transfer turn -> follow-through settle
    const p = easeInOutCubic(animationProgress);
    const anticipation = Math.sin(p * Math.PI * 2) * 0.08;
    pelvisY = -legRestHeight + Math.sin(p * Math.PI) * 5;
    torsoTilt = 0.04 + anticipation;
    headTilt = Math.sin(p * Math.PI) * 0.1;
    nearArmAng1 = -0.18 + Math.sin(p * Math.PI) * 0.34;
    nearArmAng2 = 0.35;
    farArmAng1 = 0.18 - Math.sin(p * Math.PI) * 0.28;
    farArmAng2 = 0.28;
  } else if (animation === 'sentarse') {
    const seatH = seatOffsetY ?? Math.round(m.calfLen * 0.92);
    const t = easeInOutCubic(clamp(animationProgress * 1.45, 0, 1));
    // Pelvis rests flush on wooden stool / chair surface (zero floating gap!)
    const sitPelvisY = -(seatH + m.pelvisHeight * 0.05);
    pelvisY = lerp(-legRestHeight, sitPelvisY, t);
    pelvisX = lerp(0, -m.thighLen * 0.08 * (0.4 + turnFactor * 0.6), t);
    torsoTilt = lerp(0.03, 0.05 + breathWave * 0.014, t);
    headTilt = breathWave * 0.02;

    // Feet grounded cleanly on floor in front of seat
    const kneeForward = m.thighLen * (0.28 + turnFactor * 0.52);
    nearFootTarget = { x: lerp(standStance * 0.45, kneeForward + 8, t), y: 0 };
    farFootTarget = { x: lerp(-standStance * 0.55, kneeForward - 10, t), y: 0 };

    // Relaxed seated hands resting near lap/knees
    nearArmAng1 = lerp(-0.06, 0.24, t);
    nearArmAng2 = lerp(0.16, 0.62, t);
    farArmAng1 = lerp(0.06, 0.18, t);
    farArmAng2 = lerp(0.14, 0.56, t);
    shadowRadiusX = m.hipHalfWidth * 1.65;
  } else if (animation === 'levantarse') {
    const seatH = seatOffsetY ?? Math.round(m.calfLen * 0.92);
    const t = easeOutBack(clamp(animationProgress, 0, 1));
    const sitPelvisY = -(seatH + m.pelvisHeight * 0.05);
    // Lean forward during mid-rise (anticipation & center-of-gravity shift!)
    const leanForward = Math.sin(clamp(animationProgress, 0, 1) * Math.PI) * 0.26 * intensity;
    pelvisY = lerp(sitPelvisY, -legRestHeight, clamp(t, 0, 1));
    torsoTilt = 0.03 + leanForward;
    headTilt = -leanForward * 0.4;
    const kneeForward = m.thighLen * (0.28 + turnFactor * 0.52);
    nearFootTarget = { x: lerp(kneeForward + 8, standStance * 0.45, clamp(t, 0, 1)), y: 0 };
    farFootTarget = { x: lerp(kneeForward - 10, -standStance * 0.55, clamp(t, 0, 1)), y: 0 };
    nearArmAng1 = 0.24 - leanForward * 0.5;
    nearArmAng2 = 0.55 * (1 - clamp(t, 0, 1)) + 0.16;
    farArmAng1 = 0.18 - leanForward * 0.4;
    farArmAng2 = 0.48 * (1 - clamp(t, 0, 1)) + 0.14;
  } else if (animation === 'conversar') {
    const g1 = Math.sin(time * 3.4 * speed);
    const g2 = Math.cos(time * 2.5 * speed);
    if (seatOffsetY != null) {
      pelvisY = -(seatOffsetY + m.pelvisHeight * 0.05);
      const kneeForward = m.thighLen * (0.28 + turnFactor * 0.52);
      nearFootTarget = { x: kneeForward + 8, y: 0 };
      farFootTarget = { x: kneeForward - 10, y: 0 };
    } else {
      pelvisY = -legRestHeight + breathWave * 1.2;
    }
    // Pose-to-pose talking gestures: snap into a key pose, hold it, snap to the next
    const keys = [
      { n1: 0.22, n2: 0.95, f1: 0.14, f2: 0.72, torso: 0.04, head: 0.05 },
      { n1: 0.95, n2: 0.55, f1: 0.1, f2: 0.32, torso: 0.09, head: -0.06 },
      { n1: 0.5, n2: 1.45, f1: 0.48, f2: 1.3, torso: 0.02, head: 0.09 },
      { n1: -0.08, n2: 0.28, f1: 0.8, f2: 0.92, torso: 0.05, head: -0.03 },
      { n1: 1.2, n2: 0.25, f1: 0.06, f2: 0.28, torso: 0.11, head: 0.01 },
    ];
    const beat = actingBeat(time * speed, 0.85, seedOf(profile.id), keys.length);
    const A = keys[beat.from];
    const B = keys[beat.to];
    const mix = (a: number, b: number) => lerp(a, b, beat.k);
    const amp = 0.55 + 0.45 * intensity;
    torsoTilt = 0.03 + mix(A.torso, B.torso) * amp + g1 * 0.006;
    headTilt = mix(A.head, B.head) * amp + g2 * 0.01;
    nearArmAng1 = mix(A.n1, B.n1) * amp;
    nearArmAng2 = mix(A.n2, B.n2);
    farArmAng1 = mix(A.f1, B.f1) * amp;
    farArmAng2 = mix(A.f2, B.f2);
  } else if (animation === 'senalar') {
    const t = easeOutBack(clamp(animationProgress * 1.8, 0, 1));
    if (seatOffsetY != null) {
      pelvisY = -(seatOffsetY + m.pelvisHeight * 0.05);
      const kneeForward = m.thighLen * (0.28 + turnFactor * 0.52);
      nearFootTarget = { x: kneeForward + 8, y: 0 };
      farFootTarget = { x: kneeForward - 10, y: 0 };
    }
    torsoTilt = 0.08 * t * intensity;
    headTilt = -0.04 * t;
    // Near arm extends cleanly forward pointing
    nearArmAng1 = lerp(0.1, 1.28, t) + Math.sin(time * 3.0) * 0.03;
    nearArmAng2 = lerp(0.3, 0.08, t);
    farArmAng1 = -0.12;
    farArmAng2 = 0.34;
  } else if (animation === 'cruzar_brazos') {
    if (seatOffsetY != null) {
      pelvisY = -(seatOffsetY + m.pelvisHeight * 0.05);
      const kneeForward = m.thighLen * (0.28 + turnFactor * 0.52);
      nearFootTarget = { x: kneeForward + 8, y: 0 };
      farFootTarget = { x: kneeForward - 10, y: 0 };
    }
    torsoTilt = -0.02 + breathWave * 0.012;
    headTilt = 0.03;
    // Cleanly tucked forearms folded across the front of the chest (no sticking-out elbow!)
    useIKNearHand = true;
    useIKFarHand = true;
    const chestY = pelvisY - m.torsoLength * 0.44;
    nearHandGoal = { x: m.shoulderHalfWidth * (0.48 - turnFactor * 0.12), y: chestY - 2 };
    farHandGoal = { x: -m.shoulderHalfWidth * (0.38 - turnFactor * 0.18), y: chestY + 5 };
  } else if (animation === 'sujetar_objeto') {
    if (seatOffsetY != null) {
      pelvisY = -(seatOffsetY + m.pelvisHeight * 0.05);
      const kneeForward = m.thighLen * (0.28 + turnFactor * 0.52);
      nearFootTarget = { x: kneeForward + 8, y: 0 };
      farFootTarget = { x: kneeForward - 10, y: 0 };
    } else if (Math.abs(velocityX) > 4 || distanceWalked > 0.5) {
      // Allow smooth non-sliding walking while carrying a plate/object!
      const cyclePhase =
        distanceWalked > 0.5
          ? (distanceWalked / m.strideLength) * Math.PI * 2
          : time * 4.2 * speed;
      const strideHalf = m.strideLength * 0.25 * intensity;
      const stepLift = Math.min(20, m.calfLen * 0.24) * intensity;
      const footPos = (ph: number): Vec2 => ({
        x: Math.sin(ph) * strideHalf,
        y: Math.cos(ph) > 0 ? -Math.pow(Math.cos(ph), 0.75) * stepLift : 0,
      });
      nearFootTarget = footPos(cyclePhase);
      farFootTarget = footPos(cyclePhase + Math.PI);
      pelvisY = -legRestHeight + 4.5 - Math.abs(Math.sin(cyclePhase)) * 5.5;
    }
    torsoTilt = 0.05;
    useIKNearHand = true;
    useIKFarHand = true;
    const holdY = pelvisY - m.torsoLength * 0.42;
    const defaultGoal = handTargetLocal ?? {
      x: m.shoulderHalfWidth * 0.65 + m.forearmLen * 0.52,
      y: holdY,
    };
    nearHandGoal = { x: defaultGoal.x - 4, y: defaultGoal.y + 3 };
    farHandGoal = { x: defaultGoal.x + 8, y: defaultGoal.y - 2 };
  } else if (animation === 'entregar_objeto') {
    // Anticipation (pull slightly in) -> extend forward smoothly -> settle
    const p = clamp(animationProgress, 0, 1);
    const reach = p < 0.2 ? -0.15 * (p / 0.2) : easeOutBack((p - 0.2) / 0.8);
    torsoTilt = 0.04 + reach * 0.14 * intensity;
    headTilt = 0.06 * reach;
    useIKNearHand = true;
    useIKFarHand = true;
    const holdY = pelvisY - m.torsoLength * 0.44;
    const extX = m.shoulderHalfWidth * 0.7 + m.forearmLen * (0.45 + 0.52 * reach);
    const goal = handTargetLocal
      ? {
          x: lerp(m.shoulderHalfWidth * 0.7 + m.forearmLen * 0.45, handTargetLocal.x, clamp(reach, 0, 1)),
          y: lerp(holdY, handTargetLocal.y, clamp(reach, 0, 1)),
        }
      : { x: extX, y: holdY + reach * 8 };
    nearHandGoal = { x: goal.x - 5, y: goal.y + 3 };
    farHandGoal = { x: goal.x + 7, y: goal.y - 2 };
  }

  // Spine chain (pelvis -> waist -> chest -> neckBase -> headCenter)
  const pelvis: Vec2 = { x: pelvisX, y: pelvisY };
  const waist: Vec2 = {
    x: pelvis.x + Math.sin(torsoTilt * 0.45) * (m.torsoLength * 0.42),
    y: pelvis.y - Math.cos(torsoTilt * 0.45) * (m.torsoLength * 0.42),
  };
  const chest: Vec2 = {
    x: waist.x + Math.sin(torsoTilt) * (m.torsoLength * 0.58),
    y: waist.y - Math.cos(torsoTilt) * (m.torsoLength * 0.58),
  };
  const neckBase: Vec2 = {
    x: chest.x + Math.sin(torsoTilt) * 4,
    y: chest.y - Math.cos(torsoTilt) * 4,
  };
  const headCenter: Vec2 = {
    x: neckBase.x + Math.sin(torsoTilt + headTilt * 0.5) * (m.neckLength + m.headHeight * 0.45),
    y: neckBase.y - Math.cos(torsoTilt + headTilt * 0.5) * (m.neckLength + m.headHeight * 0.45),
  };

  // Solve legs via 2-bone IK so feet stay planted on y = 0 with bent knees (knees bend forward +X!)
  const nearHip: Vec2 = { x: pelvis.x - hipSpread * 0.6, y: pelvis.y + m.pelvisHeight * 0.22 };
  const farHip: Vec2 = { x: pelvis.x + hipSpread * 0.6, y: pelvis.y + m.pelvisHeight * 0.22 };

  const solveLeg = (hip: Vec2, target: Vec2): SolvedLimb => {
    if (!useIKLegs) {
      return fkLimb(hip, m.thighLen, m.calfLen, m.footLen * 0.65, 0, 0, Math.PI / 2);
    }
    const ankleTarget: Vec2 = { x: target.x, y: target.y - m.footLen * 0.16 };
    // bendDir = -1 bends knee toward +X (anatomical forward knee bend in Y-down canvas coords)
    const ik = solveTwoBoneIK2D(hip, ankleTarget, m.thighLen, m.calfLen, -1);
    const tip: Vec2 = {
      x: ik.end.x + m.footLen * (0.45 + turnFactor * 0.42),
      y: target.y,
    };
    return { root: hip, mid: ik.mid, end: ik.end, tip };
  };

  const nearLeg = solveLeg(nearHip, nearFootTarget);
  const farLeg = solveLeg(farHip, farFootTarget);

  // Solve arms (IK when crossing arms / holding / delivering; FK with natural swing otherwise)
  const nearShoulder: Vec2 = {
    x: chest.x - shoulderSpread * (perspective === 'lateral' ? 0.15 : 0.85),
    y: chest.y + 6,
  };
  const farShoulder: Vec2 = {
    x: chest.x + shoulderSpread * (perspective === 'lateral' ? 0.25 : 0.85),
    y: chest.y + 5,
  };

  const buildArm = (
    shoulder: Vec2,
    useIK: boolean,
    goal: Vec2,
    ang1: number,
    ang2: number,
    bendDir: 1 | -1
  ): SolvedLimb => {
    if (useIK) {
      const ik = solveTwoBoneIK2D(shoulder, goal, m.upperArmLen, m.forearmLen, bendDir);
      const foreAng = Math.atan2(ik.end.y - ik.mid.y, ik.end.x - ik.mid.x);
      return {
        root: shoulder,
        mid: ik.mid,
        end: ik.end,
        tip: {
          x: ik.end.x + Math.cos(foreAng) * m.handLen,
          y: ik.end.y + Math.sin(foreAng) * m.handLen,
        },
      };
    }
    return fkLimb(shoulder, m.upperArmLen, m.forearmLen, m.handLen, ang1, ang2, 0.08);
  };

  // Elbows bend backward (+1 in Y-down coords when reaching forward +X)
  const nearArm = buildArm(
    nearShoulder,
    useIKNearHand,
    nearHandGoal,
    nearArmAng1,
    nearArmAng2,
    animation === 'cruzar_brazos' ? 1 : 1
  );
  const farArm = buildArm(
    farShoulder,
    useIKFarHand,
    farHandGoal,
    farArmAng1,
    farArmAng2,
    animation === 'cruzar_brazos' ? -1 : 1
  );

  // 3-node secondary hair physics chain (cohesive shoulder-length flow reacting smoothly to walk velocity & wind)
  const hairDrag = clamp(-velocityX * facing * 0.038, -14, 14);
  const hairSegLen = m.headHeight * 0.34;
  const hairChain: SolvedHairNode[] = [];
  let prevX = headCenter.x - m.headWidth * (0.1 + turnFactor * 0.16);
  let prevY = headCenter.y + m.headHeight * 0.18;
  for (let i = 0; i < 3; i++) {
    const wave =
      Math.sin(time * (2.2 + i * 0.45) - i * 0.85) * (2.4 + windStrength * 6.0) * (i + 1) * 0.42;
    const nodeX = prevX + hairDrag * (i + 1) * 0.42 + wave - turnFactor * 2.5 * (i + 1);
    const nodeY = prevY + hairSegLen;
    const angle = Math.atan2(nodeX - prevX, nodeY - prevY);
    hairChain.push({ x: nodeX, y: nodeY, angle });
    prevX = nodeX;
    prevY = nodeY;
  }

  return {
    metrics: m,
    pelvis,
    pelvisTilt,
    waist,
    chest,
    torsoTilt,
    neckBase,
    headCenter,
    headTilt,
    nearArm,
    farArm,
    nearLeg,
    farLeg,
    hairChain,
    blinkClosure,
    breathPhase,
    turnFactor,
    shadowRadiusX,
    shadowAlpha,
    squashX,
    squashY,
  };
}
