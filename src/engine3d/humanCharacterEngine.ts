import * as THREE from 'three';
import type {
  HumanAnimationType,
  HumanAppearanceProfile,
} from '../types/oniria';

export const DEFAULT_HUMAN_PROFILE: HumanAppearanceProfile = {
  apparentAge: 'adulto',
  heightMeters: 1.72,
  bodyBuild: 'medio',
  proportions: 'estilizado',
  facialTraits: 'sereno',
  skinTone: '#d9b194',
  eyeColor: '#4c7a96',
  hairStyle: 'ondulado',
  hairColor: '#2d2420',
  clothingStyle: 'abrigo',
  clothingColor: '#4a3d6b',
  pantsColor: '#1f2636',
  footwear: 'botas',
  footwearColor: '#241b17',
  accessory: 'ninguno',
};

export interface HumanCharacterRig {
  kind: 'human';
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  jawMouth: THREE.Mesh;
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  footL: THREE.Group;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  footR: THREE.Group;
  detailGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  basePelvisY: number;
  thighLength: number;
  shinLength: number;
  ownedMaterials: THREE.MeshStandardMaterial[];
  animState: {
    stridePhase: number;
    blinkTimer: number;
    currentAnim: HumanAnimationType;
    blend: number;
    opacity: number;
  };
}

export interface HumanUpdateParams {
  dt: number;
  elapsed: number;
  animation: HumanAnimationType;
  moveSpeed: number;
  mouthOpenLevel: number; // Strictly > 0 ONLY when this actor is the active speaker
  lookAtWorldPos?: { x: number; y: number; z: number } | null;
  seatHeight?: number | null;
  lodLow?: boolean;
  opacity?: number;
  snap?: boolean;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * Math.min(dt, 0.1)));
}

function makeMat(color: string, roughness = 0.72, metalness = 0.06): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    flatShading: true,
    transparent: false,
    opacity: 1,
  });
}

function createWolfShirtBadgeTexture(bgHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Purple t-shirt background
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle moonlight halo behind wolf
  const halo = ctx.createRadialGradient(64, 58, 10, 64, 58, 52);
  halo.addColorStop(0, 'rgba(216, 180, 254, 0.42)');
  halo.addColorStop(1, 'rgba(109, 40, 217, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Stylized geometric wolf head silhouette
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(32, 20); // Left ear tip
  ctx.lineTo(48, 40);
  ctx.lineTo(80, 40);
  ctx.lineTo(96, 20); // Right ear tip
  ctx.lineTo(94, 56);
  ctx.lineTo(104, 74);
  ctx.lineTo(84, 96);
  ctx.lineTo(64, 112); // Chin
  ctx.lineTo(44, 96);
  ctx.lineTo(24, 74);
  ctx.lineTo(34, 56);
  ctx.closePath();
  ctx.fill();

  // Shading planes & inner ears
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(36, 29);
  ctx.lineTo(45, 43);
  ctx.lineTo(36, 48);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(92, 29);
  ctx.lineTo(83, 43);
  ctx.lineTo(92, 48);
  ctx.closePath();
  ctx.fill();

  // Snout bridge
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(54, 54);
  ctx.lineTo(74, 54);
  ctx.lineTo(70, 86);
  ctx.lineTo(64, 94);
  ctx.lineTo(58, 86);
  ctx.closePath();
  ctx.fill();

  // Nose & dark brow markings
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.moveTo(57, 83);
  ctx.lineTo(71, 83);
  ctx.lineTo(64, 92);
  ctx.closePath();
  ctx.fill();

  // Glowing golden-amber wolf eyes
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(42, 60);
  ctx.lineTo(54, 63);
  ctx.lineTo(46, 67);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(86, 60);
  ctx.lineTo(74, 63);
  ctx.lineTo(82, 67);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHumanCharacterRig(
  partial?: Partial<HumanAppearanceProfile>,
  contactShadowMat?: THREE.Material,
  castShadow = false
): HumanCharacterRig {
  const p: HumanAppearanceProfile = { ...DEFAULT_HUMAN_PROFILE, ...(partial ?? {}) };
  const ownedMaterials: THREE.MeshStandardMaterial[] = [];
  const track = (m: THREE.MeshStandardMaterial) => {
    ownedMaterials.push(m);
    return m;
  };

  const ageHeightMul = p.apparentAge === 'nino' ? 0.76 : p.apparentAge === 'mayor' ? 0.96 : 1.0;
  const totalScale = THREE.MathUtils.clamp((p.heightMeters * ageHeightMul) / 1.72, 0.65, 1.24);
  const widthMul =
    p.bodyBuild === 'delgado'
      ? 0.86
      : p.bodyBuild === 'atletico'
        ? 1.08
        : p.bodyBuild === 'robusto'
          ? 1.18
          : 1.0;
  const legRatio = p.proportions === 'esbelto' ? 1.08 : p.proportions === 'natural' ? 0.96 : 1.02;

  const thighLength = 0.43 * legRatio;
  const shinLength = 0.42 * legRatio;
  const footHeight = 0.09;
  const basePelvisY = thighLength + shinLength + footHeight;

  const skinMat = track(makeMat(p.skinTone, 0.65, 0.04));
  const eyeMat = track(makeMat(p.eyeColor, 0.25, 0.15));
  const scleraMat = track(makeMat('#eef2f8', 0.35, 0.02));
  const hairMat = track(makeMat(p.hairColor, 0.78, 0.05));
  const clothMat = track(makeMat(p.clothingColor, 0.82, 0.04));
  const clothAccentMat = track(
    makeMat(
      '#' + new THREE.Color(p.clothingColor).multiplyScalar(0.74).getHexString(),
      0.86,
      0.05
    )
  );
  const pantsMat = track(makeMat(p.pantsColor, 0.86, 0.03));
  const shoeMat = track(makeMat(p.footwear === 'descalzo' ? p.skinTone : p.footwearColor, 0.7, 0.08));
  const mouthMat = track(makeMat('#4b2025', 0.6, 0.02));
  const accMat = track(makeMat('#cbb57c', 0.4, 0.55));

  const root = new THREE.Group();
  root.scale.setScalar(totalScale);

  const pelvis = new THREE.Group();
  pelvis.position.y = basePelvisY;
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155 * widthMul, 0.145 * widthMul, 0.16, 8),
    p.clothingStyle === 'vestido' || p.clothingStyle === 'tunica' ? clothMat : pantsMat
  );
  pelvis.add(pelvisMesh);

  if (p.clothingStyle === 'vestido' || p.clothingStyle === 'tunica') {
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * widthMul, 0.28 * widthMul, 0.48, 9),
      clothMat
    );
    skirt.position.y = -0.24;
    pelvis.add(skirt);
  }

  // Spine -> Chest -> Neck -> Head
  const spine = new THREE.Group();
  spine.position.y = 0.07;
  pelvis.add(spine);

  const waistMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155 * widthMul, 0.14 * widthMul, 0.22, 8),
    clothMat
  );
  waistMesh.position.y = 0.11;
  spine.add(waistMesh);

  const chest = new THREE.Group();
  chest.position.y = 0.22;
  spine.add(chest);

  const chestMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.195 * widthMul, 0.155 * widthMul, 0.28, 8),
    clothMat
  );
  chestMesh.position.y = 0.14;
  chest.add(chestMesh);

  const detailGroup = new THREE.Group();
  chest.add(detailGroup);

  if (p.clothingStyle === 'abrigo' || p.clothingStyle === 'formal') {
    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.04), clothAccentMat);
    lapelL.position.set(-0.07 * widthMul, 0.15, 0.15 * widthMul);
    lapelL.rotation.z = -0.18;
    const lapelR = lapelL.clone();
    lapelR.position.x = 0.07 * widthMul;
    lapelR.rotation.z = 0.18;
    detailGroup.add(lapelL, lapelR);
  } else if (p.clothingStyle === 'camiseta_lobo') {
    const wolfTex = createWolfShirtBadgeTexture(p.clothingColor);
    const wolfMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: wolfTex ?? undefined,
        roughness: 0.78,
        metalness: 0.02,
      })
    );
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.22 * widthMul, 0.23), wolfMat);
    patch.position.set(0, 0.135, 0.185 * widthMul);
    chest.add(patch);
  } else if (p.clothingStyle === 'camiseta_mandil') {
    const apronMat = track(makeMat('#252f42', 0.84, 0.04));
    const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.24 * widthMul, 0.26, 0.028), apronMat);
    apronBib.position.set(0, 0.11, 0.18 * widthMul);
    const apronStrap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 5, 12), apronMat);
    apronStrap.rotation.x = Math.PI / 2 + 0.35;
    apronStrap.position.set(0, 0.27, 0.03);
    const apronWaist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.168 * widthMul, 0.165 * widthMul, 0.05, 8),
      apronMat
    );
    apronWaist.position.set(0, -0.02, 0);
    const apronSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.32 * widthMul, 0.38, 0.032), apronMat);
    apronSkirt.position.set(0, -0.22, 0.155 * widthMul);
    const apronPocket = new THREE.Mesh(new THREE.BoxGeometry(0.16 * widthMul, 0.11, 0.02), clothAccentMat);
    apronPocket.position.set(0, -0.17, 0.175 * widthMul);
    chest.add(apronBib, apronStrap, apronWaist, apronSkirt, apronPocket);
  }

  if (p.accessory === 'bufanda') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.11 * widthMul, 0.036, 6, 12),
      clothAccentMat
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.28;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.03), clothAccentMat);
    tail.position.set(0.06, 0.17, 0.15 * widthMul);
    detailGroup.add(scarf, tail);
  } else if (p.accessory === 'collar') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 6, 14), accMat);
    collar.rotation.x = Math.PI / 2 + 0.25;
    collar.position.set(0, 0.27, 0.02);
    detailGroup.add(collar);
  } else if (p.accessory === 'bolso') {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.24 * widthMul, 0.014, 5, 16), shoeMat);
    strap.rotation.y = 0.35;
    strap.position.set(0, 0.05, 0);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.18), shoeMat);
    bag.position.set(0.22 * widthMul, -0.14, 0.02);
    detailGroup.add(strap, bag);
  }

  const neck = new THREE.Group();
  neck.position.y = 0.28;
  chest.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 7), skinMat);
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.y = 0.09;
  neck.add(head);

  const headScaleZ = p.facialTraits === 'marcado' ? 1.06 : p.facialTraits === 'suave' ? 0.96 : 1.0;
  const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(0.125, 1), skinMat);
  cranium.scale.set(0.95, 1.08, headScaleZ);
  cranium.position.y = 0.12;
  head.add(cranium);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 4), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.115, 0.125 * headScaleZ);
  head.add(nose);

  const earGeo = new THREE.BoxGeometry(0.025, 0.048, 0.032);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.12, 0.115, 0);
  const earR = earL.clone();
  earR.position.x = 0.12;
  head.add(earL, earR);

  // Eyes + eyelids + eyebrows + articulated jaw mouth
  const eyeGeo = new THREE.SphereGeometry(0.017, 6, 6);
  const irisGeo = new THREE.SphereGeometry(0.01, 6, 6);
  const lidGeo = new THREE.BoxGeometry(0.038, 0.022, 0.014);
  const browGeo = new THREE.BoxGeometry(0.042, 0.011, 0.012);

  const eyeL = new THREE.Mesh(eyeGeo, scleraMat);
  eyeL.position.set(-0.042, 0.135, 0.108 * headScaleZ);
  const irisL = new THREE.Mesh(irisGeo, eyeMat);
  irisL.position.set(0, 0, 0.011);
  eyeL.add(irisL);

  const eyeR = new THREE.Mesh(eyeGeo, scleraMat);
  eyeR.position.set(0.042, 0.135, 0.108 * headScaleZ);
  const irisR = new THREE.Mesh(irisGeo, eyeMat);
  irisR.position.set(0, 0, 0.011);
  eyeR.add(irisR);

  const eyelidL = new THREE.Mesh(lidGeo, skinMat);
  eyelidL.position.set(-0.042, 0.145, 0.118 * headScaleZ);
  eyelidL.scale.y = 0.25;
  const eyelidR = new THREE.Mesh(lidGeo, skinMat);
  eyelidR.position.set(0.042, 0.145, 0.118 * headScaleZ);
  eyelidR.scale.y = 0.25;

  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.position.set(-0.042, 0.165, 0.114 * headScaleZ);
  const browR = new THREE.Mesh(browGeo, hairMat);
  browR.position.set(0.042, 0.165, 0.114 * headScaleZ);

  const jawMouth = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.018), mouthMat);
  jawMouth.position.set(0, 0.068, 0.112 * headScaleZ);
  head.add(eyeL, eyeR, eyelidL, eyelidR, browL, browR, jawMouth);

  // Hair styles (corto, largo, lacio, ondulado, rizado, rapado)
  if (p.hairStyle !== 'rapado') {
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.132, 1), hairMat);
    cap.scale.set(1.0, 0.78, 1.02);
    cap.position.set(0, 0.165, -0.012);
    head.add(cap);

    if (p.hairStyle === 'largo' || p.hairStyle === 'lacio') {
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.12), hairMat);
      backHair.position.set(0, 0.02, -0.095);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.09), hairMat);
      sideL.position.set(-0.11, 0.05, -0.01);
      const sideR = sideL.clone();
      sideR.position.x = 0.11;
      head.add(backHair, sideL, sideR);
    } else if (p.hairStyle === 'ondulado') {
      for (let i = 0; i < 4; i++) {
        const wave = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), hairMat);
        wave.position.set((i - 1.5) * 0.055, 0.05 - (i % 2) * 0.04, -0.095);
        head.add(wave);
      }
    } else if (p.hairStyle === 'rizado') {
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 1.4 - Math.PI * 0.7;
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.058, 0), hairMat);
        puff.position.set(Math.sin(ang) * 0.115, 0.14 + Math.cos(ang) * 0.055, -0.045 - Math.abs(Math.sin(ang)) * 0.03);
        head.add(puff);
      }
    }
  }

  if (p.accessory === 'lentes') {
    const ringGeo = new THREE.TorusGeometry(0.026, 0.004, 5, 12);
    const glL = new THREE.Mesh(ringGeo, accMat);
    glL.position.set(-0.042, 0.135, 0.128 * headScaleZ);
    const glR = glL.clone();
    glR.position.x = 0.042;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.006), accMat);
    bridge.position.set(0, 0.135, 0.128 * headScaleZ);
    head.add(glL, glR, bridge);
  } else if (p.accessory === 'sombrero') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.018, 12), clothAccentMat);
    brim.position.set(0, 0.225, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.12, 10), clothAccentMat);
    crown.position.set(0, 0.285, 0);
    head.add(brim, crown);
  }

  // Arms
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.235 * widthMul, 0.24, 0);
    chest.add(shoulder);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052 * widthMul, 0.044 * widthMul, 0.29, 7),
      clothMat
    );
    upperArm.position.y = -0.145;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    const isShortSleeve =
      p.clothingStyle === 'casual' ||
      p.clothingStyle === 'camiseta_lobo' ||
      p.clothingStyle === 'camiseta_mandil';
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042 * widthMul, 0.034 * widthMul, 0.27, 7),
      isShortSleeve ? skinMat : clothMat
    );
    forearm.position.y = -0.135;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.036), skinMat);
    hand.position.y = -0.3;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const { shoulder: shoulderL, elbow: elbowL } = makeArm(-1);
  const { shoulder: shoulderR, elbow: elbowR } = makeArm(1);

  const denimCuffMat =
    p.pantsStyle === 'mezclilla_remangado'
      ? track(makeMat('#84a2c7', 0.85, 0.03))
      : pantsMat;

  // Legs
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095 * widthMul, -0.02, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068 * widthMul, 0.055 * widthMul, thighLength, 7),
      pantsMat
    );
    thigh.position.y = -thighLength / 2;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -thighLength;
    hip.add(knee);

    if (p.pantsStyle === 'mezclilla_remangado' && p.footwear !== 'botas') {
      const upperShinLen = shinLength * 0.68;
      const lowerAnkleLen = shinLength * 0.32;
      const upperShin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.053 * widthMul, 0.047 * widthMul, upperShinLen, 7),
        pantsMat
      );
      upperShin.position.y = -upperShinLen / 2;
      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055 * widthMul, 0.055 * widthMul, 0.055, 8),
        denimCuffMat
      );
      cuff.position.y = -upperShinLen + 0.015;
      const ankle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.041 * widthMul, 0.037 * widthMul, lowerAnkleLen, 7),
        skinMat
      );
      ankle.position.y = -upperShinLen - lowerAnkleLen / 2;
      knee.add(upperShin, cuff, ankle);
    } else {
      const shin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052 * widthMul, 0.042 * widthMul, shinLength, 7),
        p.footwear === 'botas' ? shoeMat : pantsMat
      );
      shin.position.y = -shinLength / 2;
      knee.add(shin);
    }

    const foot = new THREE.Group();
    foot.position.y = -shinLength;
    knee.add(foot);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, footHeight, 0.21), shoeMat);
    shoe.position.set(0, -footHeight / 2, 0.045);
    foot.add(shoe);

    return { hip, knee, foot };
  };

  const { hip: hipL, knee: kneeL, foot: footL } = makeLeg(-1);
  const { hip: hipR, knee: kneeR, foot: footR } = makeLeg(1);

  const shadowMat =
    contactShadowMat ??
    new THREE.MeshBasicMaterial({
      color: 0x020308,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 14), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  root.traverse((child) => {
    if (child instanceof THREE.Mesh && child !== contactShadow) {
      child.castShadow = castShadow;
      child.receiveShadow = true;
    }
  });

  return {
    kind: 'human',
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    jawMouth,
    eyelidL,
    eyelidR,
    browL,
    browR,
    shoulderL,
    elbowL,
    shoulderR,
    elbowR,
    hipL,
    kneeL,
    footL,
    hipR,
    kneeR,
    footR,
    detailGroup,
    contactShadow,
    basePelvisY,
    thighLength,
    shinLength,
    ownedMaterials,
    animState: {
      stridePhase: 0,
      blinkTimer: 1.5 + Math.random() * 2.5,
      currentAnim: 'respirar',
      blend: 1,
      opacity: 1,
    },
  };
}

export function setHumanRigOpacity(rig: HumanCharacterRig, opacity: number): void {
  const clamped = THREE.MathUtils.clamp(opacity, 0, 1);
  if (Math.abs(rig.animState.opacity - clamped) < 0.005) return;
  rig.animState.opacity = clamped;
  const useTransparent = clamped < 0.99;
  for (const mat of rig.ownedMaterials) {
    if (mat.transparent !== useTransparent) {
      mat.transparent = useTransparent;
      mat.needsUpdate = true;
    }
    mat.opacity = clamped;
  }
  rig.contactShadow.visible = clamped > 0.15;
  rig.root.visible = clamped > 0.02;
}

export function updateHumanCharacterRig(rig: HumanCharacterRig, params: HumanUpdateParams): void {
  const { dt, elapsed, animation, moveSpeed, mouthOpenLevel, lookAtWorldPos, seatHeight, lodLow } =
    params;

  if (params.opacity !== undefined) {
    setHumanRigOpacity(rig, params.opacity);
  }
  if (!rig.root.visible) return;
  rig.detailGroup.visible = !lodLow;

  const k = 9.0; // smooth damping constant
  const breath = Math.sin(elapsed * 2.15);

  // Target joint angles
  let pelvisY = rig.basePelvisY + breath * 0.008;
  let pelvisRotX = 0;
  let pelvisRotY = 0;
  let spineRotX = 0.02 + breath * 0.012;
  let spineRotY = 0;
  let headRotX = 0;
  let headRotY = Math.sin(elapsed * 0.7) * 0.06;

  let shLX = 0.04;
  let shLZ = 0.08;
  let elLX = -0.14;
  let elLZ = 0;
  let shRX = 0.04;
  let shRZ = -0.08;
  let elRX = -0.14;
  let elRZ = 0;

  let hipLX = 0;
  let kneeLX = 0.04;
  let footLX = 0;
  let hipRX = 0;
  let kneeRX = 0.04;
  let footRX = 0;
  let browTilt = 0;

  const applySeatIK = () => {
    const targetSeatY = seatHeight !== null && seatHeight !== undefined ? seatHeight : 0.48;
    const rootScale = Math.max(0.65, rig.root.scale.y || 1);
    pelvisY = THREE.MathUtils.clamp(
      (targetSeatY + 0.085) / rootScale,
      0.42,
      rig.basePelvisY - 0.14
    );
    hipLX = -1.52;
    hipRX = -1.52;
    kneeLX = 1.5;
    kneeRX = 1.5;
    footLX = 0.04;
    footRX = 0.04;
  };

  if (animation === 'caminar' || animation === 'correr') {
    const isRun = animation === 'correr';
    // Distance-driven stride prevents foot sliding
    const effectiveSpeed = moveSpeed > 0.04 ? moveSpeed : isRun ? 3.2 : 1.35;
    const strideLen = isRun ? 1.55 : 1.15;
    rig.animState.stridePhase += (effectiveSpeed / strideLen) * Math.PI * 2 * dt;
    const ph = rig.animState.stridePhase;
    const swing = isRun ? 0.82 : 0.48;
    const kneeAmp = isRun ? 1.1 : 0.62;

    hipLX = Math.sin(ph) * swing;
    hipRX = -Math.sin(ph) * swing;
    kneeLX = Math.max(0.05, Math.sin(ph - 0.85) * kneeAmp);
    kneeRX = Math.max(0.05, Math.sin(ph + Math.PI - 0.85) * kneeAmp);
    footLX = -hipLX * 0.35;
    footRX = -hipRX * 0.35;

    shLX = -hipLX * 0.75;
    shRX = -hipRX * 0.75;
    elLX = isRun ? -1.15 : -0.32 - Math.max(0, -shLX) * 0.4;
    elRX = isRun ? -1.15 : -0.32 - Math.max(0, -shRX) * 0.4;

    pelvisY = rig.basePelvisY - (isRun ? 0.06 : 0.025) + Math.abs(Math.cos(ph)) * (isRun ? 0.065 : 0.032);
    pelvisRotY = Math.sin(ph) * 0.09;
    spineRotY = -pelvisRotY * 0.8;
    spineRotX = isRun ? 0.22 : 0.07;
  } else if (animation === 'sentarse') {
    applySeatIK();
    spineRotX = 0.05 + breath * 0.01;
    shLX = -0.28;
    shRX = -0.28;
    elLX = -0.78;
    elRX = -0.78;
  } else if (animation === 'brazos_cruzados') {
    if (seatHeight !== null && seatHeight !== undefined) {
      applySeatIK();
    }
    spineRotX = 0.04 + breath * 0.01;
    // Upper arms angle forward to clear chest; forearms fold inward across front of torso
    shLX = -0.78;
    shLZ = 0.12;
    elLX = -0.42;
    elLZ = 1.44;
    shRX = -0.88;
    shRZ = -0.12;
    elRX = -0.42;
    elRZ = -1.44;
  } else if (animation === 'levantarse') {
    const rise = 0.5 + 0.5 * Math.sin(elapsed * 2.0);
    pelvisY = THREE.MathUtils.lerp(0.56, rig.basePelvisY, rise);
    hipLX = THREE.MathUtils.lerp(-1.35, 0, rise);
    hipRX = hipLX;
    kneeLX = THREE.MathUtils.lerp(1.32, 0.05, rise);
    kneeRX = kneeLX;
    spineRotX = (1 - rise) * 0.34;
    shLX = -0.3 * (1 - rise);
    shRX = shLX;
  } else if (animation === 'acostarse') {
    pelvisY = 0.22;
    pelvisRotX = -Math.PI / 2;
    shLX = 0.08;
    shRX = 0.08;
    elLX = -0.22;
    elRX = -0.22;
    kneeLX = 0.14;
    kneeRX = 0.18;
  } else if (animation === 'girar') {
    pelvisRotY = Math.sin(elapsed * 1.4) * 0.55;
    spineRotY = Math.sin(elapsed * 1.4) * 0.35;
    headRotY = Math.sin(elapsed * 1.4) * 0.45;
  } else if (animation === 'senalar') {
    shRX = -1.32;
    shRZ = -0.14;
    elRX = -0.12;
    spineRotY = -0.18;
    headRotY = 0.18;
  } else if (animation === 'saludar') {
    shRX = -2.35;
    shRZ = -0.35 + Math.sin(elapsed * 6.5) * 0.25;
    elRX = -0.55 + Math.sin(elapsed * 6.5) * 0.2;
    headRotX = -0.05;
  } else if (animation === 'abrazar') {
    shLX = -1.05;
    shLZ = -0.32;
    elLX = -0.95;
    shRX = -1.05;
    shRZ = 0.32;
    elRX = -0.95;
    spineRotX = 0.12;
  } else if (animation === 'conversar') {
    if (seatHeight !== null && seatHeight !== undefined) {
      applySeatIK();
    }
    const g = Math.sin(elapsed * 3.1);
    const g2 = Math.cos(elapsed * 2.3);
    shLX = -0.35 + g * 0.18;
    elLX = -0.82 + g2 * 0.2;
    shRX = -0.42 - g * 0.2;
    elRX = -0.88 - g2 * 0.18;
    headRotX = Math.sin(elapsed * 2.4) * 0.07;
    headRotY = Math.sin(elapsed * 1.3) * 0.14;
    spineRotY = Math.sin(elapsed * 1.1) * 0.06;
  } else if (animation === 'llorar') {
    spineRotX = 0.22 + Math.sin(elapsed * 4.2) * 0.04;
    headRotX = 0.26;
    shLX = -1.15;
    elLX = -1.45;
    shLZ = -0.18;
    shRX = -1.15;
    elRX = -1.45;
    shRZ = 0.18;
    browTilt = 0.26;
  } else if (animation === 'reir') {
    spineRotX = -0.08 + Math.sin(elapsed * 8.5) * 0.06;
    headRotX = -0.12 + Math.sin(elapsed * 8.5) * 0.06;
    shLX = -0.25;
    elLX = -0.75;
    shRX = -0.25;
    elRX = -0.75;
    browTilt = -0.16;
  } else if (animation === 'manipular') {
    // Carrying a plate / handling an object cleanly in front of chest (also works while walking!)
    if (moveSpeed > 0.08) {
      rig.animState.stridePhase += (moveSpeed / 1.15) * Math.PI * 2 * dt;
      const ph = rig.animState.stridePhase;
      hipLX = Math.sin(ph) * 0.42;
      hipRX = -Math.sin(ph) * 0.42;
      kneeLX = Math.max(0.05, Math.sin(ph - 0.85) * 0.55);
      kneeRX = Math.max(0.05, Math.sin(ph + Math.PI - 0.85) * 0.55);
      pelvisY = rig.basePelvisY - 0.02 + Math.abs(Math.cos(ph)) * 0.025;
    }
    shLX = -0.58;
    elLX = -0.92;
    shRX = -0.58;
    elRX = -0.92;
    spineRotX = 0.08;
    headRotX = 0.12;
  } else if (animation === 'mirar') {
    if (seatHeight !== null && seatHeight !== undefined) {
      applySeatIK();
    }
    headRotY = Math.sin(elapsed * 1.1) * 0.45;
    headRotX = Math.sin(elapsed * 0.65) * 0.12;
  }

  // Smooth Look-At override toward another actor or point of interest
  if (lookAtWorldPos) {
    const wp = new THREE.Vector3();
    rig.root.getWorldPosition(wp);
    const dx = lookAtWorldPos.x - wp.x;
    const dz = lookAtWorldPos.z - wp.z;
    const desiredWorldYaw = Math.atan2(dx, dz);
    let relYaw = desiredWorldYaw - rig.root.rotation.y;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;
    headRotY = THREE.MathUtils.clamp(relYaw, -0.78, 0.78);
    const dy = lookAtWorldPos.y - (wp.y + rig.basePelvisY + 0.55);
    headRotX = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(0.8, Math.hypot(dx, dz))), -0.35, 0.35);
  }

  // Periodic natural blinking
  rig.animState.blinkTimer -= dt;
  let lidScale = 0.22;
  if (rig.animState.blinkTimer <= 0) {
    if (rig.animState.blinkTimer > -0.14) {
      lidScale = 1.15;
    } else {
      rig.animState.blinkTimer = animation === 'parpadear' ? 1.4 : 2.6 + Math.random() * 2.8;
    }
  }
  rig.eyelidL.scale.y = damp(rig.eyelidL.scale.y, lidScale, 28, dt);
  rig.eyelidR.scale.y = damp(rig.eyelidR.scale.y, lidScale, 28, dt);
  rig.browL.rotation.z = damp(rig.browL.rotation.z, browTilt, 10, dt);
  rig.browR.rotation.z = damp(rig.browR.rotation.z, -browTilt, 10, dt);

  // Exclusive speaker mouth sync: closed (scale.y = 0.55) unless mouthOpenLevel > 0
  const targetMouthScaleY =
    mouthOpenLevel > 0.01 ? 0.65 + Math.min(1, mouthOpenLevel) * 2.1 : 0.55;
  const applyJoint = (current: number, target: number, lambda = k) =>
    params.snap ? target : damp(current, target, lambda, dt);

  rig.jawMouth.scale.y = applyJoint(rig.jawMouth.scale.y, targetMouthScaleY, 26);

  // Apply smoothly damped (or snapped on scene load/scrub) poses
  rig.pelvis.position.y = applyJoint(rig.pelvis.position.y, pelvisY);
  rig.pelvis.rotation.x = applyJoint(rig.pelvis.rotation.x, pelvisRotX);
  rig.pelvis.rotation.y = applyJoint(rig.pelvis.rotation.y, pelvisRotY);
  rig.spine.rotation.x = applyJoint(rig.spine.rotation.x, spineRotX);
  rig.spine.rotation.y = applyJoint(rig.spine.rotation.y, spineRotY);
  rig.head.rotation.x = applyJoint(rig.head.rotation.x, headRotX);
  rig.head.rotation.y = applyJoint(rig.head.rotation.y, headRotY);

  rig.shoulderL.rotation.x = applyJoint(rig.shoulderL.rotation.x, shLX);
  rig.shoulderL.rotation.z = applyJoint(rig.shoulderL.rotation.z, shLZ);
  rig.elbowL.rotation.x = applyJoint(rig.elbowL.rotation.x, elLX);
  rig.elbowL.rotation.z = applyJoint(rig.elbowL.rotation.z, elLZ);
  rig.shoulderR.rotation.x = applyJoint(rig.shoulderR.rotation.x, shRX);
  rig.shoulderR.rotation.z = applyJoint(rig.shoulderR.rotation.z, shRZ);
  rig.elbowR.rotation.x = applyJoint(rig.elbowR.rotation.x, elRX);
  rig.elbowR.rotation.z = applyJoint(rig.elbowR.rotation.z, elRZ);

  rig.hipL.rotation.x = applyJoint(rig.hipL.rotation.x, hipLX);
  rig.kneeL.rotation.x = applyJoint(rig.kneeL.rotation.x, kneeLX);
  rig.footL.rotation.x = applyJoint(rig.footL.rotation.x, footLX);
  rig.hipR.rotation.x = applyJoint(rig.hipR.rotation.x, hipRX);
  rig.kneeR.rotation.x = applyJoint(rig.kneeR.rotation.x, kneeRX);
  rig.footR.rotation.x = applyJoint(rig.footR.rotation.x, footRX);
}
