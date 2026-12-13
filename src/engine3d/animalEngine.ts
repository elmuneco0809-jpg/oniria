import * as THREE from 'three';
import type {
  AnimalBehaviorType,
  AnimalProfile,
  AnimalSpecies,
} from '../types/oniria';

export const ANIMAL_SPECIES_DEFAULTS: Record<AnimalSpecies, AnimalProfile> = {
  gato: {
    species: 'gato',
    primaryColor: '#c9ccd6',
    secondaryColor: '#6f7484',
    eyeColor: '#5eead4',
    sizeScale: 1.0,
    defaultBehavior: 'caminar',
  },
  perro: {
    species: 'perro',
    primaryColor: '#8d6647',
    secondaryColor: '#d9c2a3',
    eyeColor: '#3b2b20',
    sizeScale: 1.0,
    defaultBehavior: 'observar',
  },
  gallina: {
    species: 'gallina',
    primaryColor: '#e8e2d5',
    secondaryColor: '#b9413b',
    eyeColor: '#222026',
    sizeScale: 1.0,
    defaultBehavior: 'comer',
  },
  loro: {
    species: 'loro',
    primaryColor: '#1ea866',
    secondaryColor: '#e6b83c',
    eyeColor: '#1f232c',
    sizeScale: 1.0,
    defaultBehavior: 'observar',
  },
  caballo: {
    species: 'caballo',
    primaryColor: '#5c3c29',
    secondaryColor: '#251a14',
    eyeColor: '#1f1916',
    sizeScale: 1.0,
    defaultBehavior: 'caminar',
  },
  vaca: {
    species: 'vaca',
    primaryColor: '#e4dfd7',
    secondaryColor: '#2f2b2e',
    eyeColor: '#221e1e',
    sizeScale: 1.0,
    defaultBehavior: 'comer',
  },
  ave_pequena: {
    species: 'ave_pequena',
    primaryColor: '#5e88b8',
    secondaryColor: '#dce6f2',
    eyeColor: '#171920',
    sizeScale: 1.0,
    defaultBehavior: 'observar',
  },
};

export const ANIMAL_SPECIES_LABELS: Record<AnimalSpecies, string> = {
  gato: 'Gato',
  perro: 'Perro',
  gallina: 'Gallina',
  loro: 'Loro',
  caballo: 'Caballo',
  vaca: 'Vaca',
  ave_pequena: 'Ave pequeña',
};

export const ANIMAL_BEHAVIOR_LABELS: Record<AnimalBehaviorType, string> = {
  caminar: 'Caminar',
  correr: 'Correr',
  descansar: 'Descansar',
  comer: 'Comer',
  observar: 'Observar',
  reaccionar: 'Reaccionar',
  seguir: 'Seguir',
  alejarse: 'Alejarse',
};

export interface AnimalRig {
  kind: 'animal';
  species: AnimalSpecies;
  isAvian: boolean;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  legs: THREE.Group[]; // [FL, FR, BL, BR] for quadrupeds, [L, R] for birds
  wings: THREE.Group[]; // [L, R] for avian species
  ears: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  baseBodyY: number;
  ownedMaterials: THREE.MeshStandardMaterial[];
  animState: {
    phase: number;
    opacity: number;
  };
}

export interface AnimalUpdateParams {
  dt: number;
  elapsed: number;
  behavior: AnimalBehaviorType;
  moveSpeed: number;
  lookAtWorldPos?: { x: number; y: number; z: number } | null;
  opacity?: number;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * Math.min(dt, 0.1)));
}

function makeMat(hex: string, roughness = 0.8, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
    flatShading: true,
  });
}

export function buildAnimalRig(
  partial?: Partial<AnimalProfile>,
  contactShadowMat?: THREE.Material,
  castShadow = false
): AnimalRig {
  const species: AnimalSpecies = partial?.species ?? 'gato';
  const p: AnimalProfile = { ...ANIMAL_SPECIES_DEFAULTS[species], ...(partial ?? {}), species };
  const ownedMaterials: THREE.MeshStandardMaterial[] = [];
  const track = (m: THREE.MeshStandardMaterial) => {
    ownedMaterials.push(m);
    return m;
  };

  const primaryMat = track(makeMat(p.primaryColor, 0.82, 0.04));
  const secondaryMat = track(makeMat(p.secondaryColor, 0.84, 0.05));
  const eyeMat = track(makeMat(p.eyeColor, 0.25, 0.15));
  const beakHoofMat = track(makeMat('#c7923e', 0.6, 0.1));

  const root = new THREE.Group();
  root.scale.setScalar(THREE.MathUtils.clamp(p.sizeScale, 0.65, 1.45));

  const isAvian = species === 'gallina' || species === 'loro' || species === 'ave_pequena';
  const bodyGroup = new THREE.Group();
  const neckGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const tailGroup = new THREE.Group();
  const legs: THREE.Group[] = [];
  const wings: THREE.Group[] = [];
  const ears: THREE.Mesh[] = [];
  let baseBodyY = 0.36;
  let shadowRadius = 0.5;

  if (isAvian) {
    const dim =
      species === 'gallina'
        ? { w: 0.24, h: 0.22, l: 0.34, legH: 0.22, neckY: 0.08, neckZ: 0.15, headR: 0.085, wingL: 0.22 }
        : species === 'loro'
          ? { w: 0.16, h: 0.22, l: 0.22, legH: 0.16, neckY: 0.1, neckZ: 0.08, headR: 0.075, wingL: 0.24 }
          : { w: 0.11, h: 0.11, l: 0.17, legH: 0.12, neckY: 0.05, neckZ: 0.07, headR: 0.052, wingL: 0.15 };

    baseBodyY = dim.legH + dim.h * 0.5;
    shadowRadius = dim.l * 0.72;
    bodyGroup.position.y = baseBodyY;
    root.add(bodyGroup);

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(dim.w * 0.72, 1), primaryMat);
    torso.scale.set(0.95, dim.h / dim.w, dim.l / dim.w);
    bodyGroup.add(torso);

    const breast = new THREE.Mesh(new THREE.BoxGeometry(dim.w * 0.6, dim.h * 0.55, dim.l * 0.45), secondaryMat);
    breast.position.set(0, -dim.h * 0.08, dim.l * 0.22);
    bodyGroup.add(breast);

    neckGroup.position.set(0, dim.neckY, dim.neckZ);
    bodyGroup.add(neckGroup);

    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(dim.headR * 0.55, dim.headR * 0.72, dim.headR * 1.1, 6),
      primaryMat
    );
    neckMesh.position.y = dim.headR * 0.4;
    neckGroup.add(neckMesh);

    headGroup.position.set(0, dim.headR * 0.95, 0.02);
    neckGroup.add(headGroup);

    const headMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(dim.headR, 1), primaryMat);
    headGroup.add(headMesh);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(dim.headR * 0.34, dim.headR * 0.95, 4), beakHoofMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -dim.headR * 0.08, dim.headR * 1.08);
    headGroup.add(beak);

    if (species === 'gallina') {
      const comb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.085), secondaryMat);
      comb.position.set(0, dim.headR * 1.05, 0.01);
      headGroup.add(comb);
    } else if (species === 'loro') {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 4), secondaryMat);
      crest.position.set(0, dim.headR * 1.08, -0.01);
      crest.rotation.x = -0.35;
      headGroup.add(crest);
    }

    const eyeGeo = new THREE.SphereGeometry(dim.headR * 0.16, 5, 5);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(s * dim.headR * 0.78, dim.headR * 0.22, dim.headR * 0.42);
      headGroup.add(eye);
    }

    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(s * dim.w * 0.56, 0.02, -0.02);
      const wingMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, dim.h * 0.55, dim.wingL),
        species === 'loro' ? secondaryMat : primaryMat
      );
      wingMesh.position.set(s * 0.02, -dim.h * 0.12, -dim.wingL * 0.2);
      wing.add(wingMesh);
      bodyGroup.add(wing);
      wings.push(wing);
    }

    tailGroup.position.set(0, 0.02, -dim.l * 0.48);
    const tailLen = species === 'loro' ? 0.28 : 0.14;
    const tailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(dim.w * 0.48, 0.032, tailLen),
      secondaryMat
    );
    tailMesh.position.set(0, 0.02, -tailLen * 0.5);
    tailMesh.rotation.x = species === 'gallina' ? 0.55 : -0.25;
    tailGroup.add(tailMesh);
    bodyGroup.add(tailGroup);

    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * dim.w * 0.28, -dim.h * 0.42, 0);
      const legShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.011, dim.legH, 5),
        beakHoofMat
      );
      legShaft.position.y = -dim.legH / 2;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.015, 0.075), beakHoofMat);
      foot.position.set(0, -dim.legH, 0.02);
      leg.add(legShaft, foot);
      bodyGroup.add(leg);
      legs.push(leg);
    }
  } else {
    // Quadrupeds: gato, perro, caballo, vaca
    const spec =
      species === 'gato'
        ? { w: 0.22, h: 0.21, l: 0.52, legH: 0.24, legR: 0.028, neckL: 0.12, headW: 0.16, snoutL: 0.07, earH: 0.075, tailL: 0.42 }
        : species === 'perro'
          ? { w: 0.3, h: 0.29, l: 0.72, legH: 0.36, legR: 0.038, neckL: 0.16, headW: 0.2, snoutL: 0.14, earH: 0.09, tailL: 0.34 }
          : species === 'caballo'
            ? { w: 0.56, h: 0.58, l: 1.48, legH: 0.94, legR: 0.065, neckL: 0.58, headW: 0.28, snoutL: 0.34, earH: 0.14, tailL: 0.68 }
            : { w: 0.68, h: 0.64, l: 1.44, legH: 0.76, legR: 0.072, neckL: 0.34, headW: 0.32, snoutL: 0.24, earH: 0.12, tailL: 0.58 };

    baseBodyY = spec.legH + spec.h * 0.46;
    shadowRadius = spec.l * 0.56;
    bodyGroup.position.y = baseBodyY;
    root.add(bodyGroup);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.l), primaryMat);
    bodyGroup.add(torso);

    // Distinct markings (e.g. cow spots, horse mane, cat chest)
    if (species === 'vaca') {
      const spot1 = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.02, spec.h * 0.45, spec.l * 0.32), secondaryMat);
      spot1.position.set(0, spec.h * 0.12, -spec.l * 0.12);
      const spot2 = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.02, spec.h * 0.36, spec.l * 0.24), secondaryMat);
      spot2.position.set(0, -spec.h * 0.08, spec.l * 0.24);
      bodyGroup.add(spot1, spot2);
    } else if (species === 'gato' || species === 'perro') {
      const chestPatch = new THREE.Mesh(
        new THREE.BoxGeometry(spec.w * 0.7, spec.h * 0.58, spec.l * 0.28),
        secondaryMat
      );
      chestPatch.position.set(0, -spec.h * 0.12, spec.l * 0.38);
      bodyGroup.add(chestPatch);
    }

    neckGroup.position.set(0, spec.h * 0.24, spec.l * 0.45);
    bodyGroup.add(neckGroup);

    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.w * 0.26, spec.w * 0.36, spec.neckL, 7),
      primaryMat
    );
    neckMesh.position.set(0, spec.neckL * 0.42, spec.neckL * 0.22);
    neckMesh.rotation.x = species === 'caballo' ? 0.42 : 0.35;
    neckGroup.add(neckMesh);

    if (species === 'caballo') {
      const mane = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, spec.neckL * 0.95, 0.12),
        secondaryMat
      );
      mane.position.set(0, spec.neckL * 0.48, spec.neckL * 0.04);
      mane.rotation.x = 0.42;
      neckGroup.add(mane);
    }

    headGroup.position.set(0, spec.neckL * 0.85, spec.neckL * 0.42);
    neckGroup.add(headGroup);

    const headMesh = new THREE.Mesh(
      new THREE.BoxGeometry(spec.headW, spec.headW * 0.88, spec.headW * 1.05),
      primaryMat
    );
    headGroup.add(headMesh);

    const snout = new THREE.Mesh(
      new THREE.BoxGeometry(spec.headW * 0.62, spec.headW * 0.52, spec.snoutL),
      species === 'perro' || species === 'vaca' ? secondaryMat : primaryMat
    );
    snout.position.set(0, -spec.headW * 0.14, spec.headW * 0.52 + spec.snoutL * 0.42);
    headGroup.add(snout);

    const eyeGeo = new THREE.SphereGeometry(spec.headW * 0.12, 6, 6);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(s * spec.headW * 0.42, spec.headW * 0.14, spec.headW * 0.44);
      headGroup.add(eye);

      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(spec.headW * 0.2, spec.earH, 4),
        species === 'gato' ? secondaryMat : primaryMat
      );
      ear.position.set(s * spec.headW * 0.34, spec.headW * 0.52, -spec.headW * 0.12);
      if (species === 'perro') ear.rotation.z = s * 0.65;
      headGroup.add(ear);
      ears.push(ear);

      if (species === 'vaca') {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 5), beakHoofMat);
        horn.position.set(s * spec.headW * 0.44, spec.headW * 0.46, 0.02);
        horn.rotation.z = -s * 0.85;
        headGroup.add(horn);
      }
    }

    tailGroup.position.set(0, spec.h * 0.22, -spec.l * 0.48);
    const tailMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.legR * 0.45, spec.legR * 0.72, spec.tailL, 6),
      secondaryMat
    );
    tailMesh.position.set(0, species === 'gato' ? spec.tailL * 0.38 : -spec.tailL * 0.32, -spec.tailL * 0.25);
    tailMesh.rotation.x = species === 'gato' ? -0.45 : 0.48;
    tailGroup.add(tailMesh);
    bodyGroup.add(tailGroup);

    const legCoords: Array<[number, number]> = [
      [-spec.w * 0.34, spec.l * 0.35],
      [spec.w * 0.34, spec.l * 0.35],
      [-spec.w * 0.34, -spec.l * 0.35],
      [spec.w * 0.34, -spec.l * 0.35],
    ];
    for (const [lx, lz] of legCoords) {
      const leg = new THREE.Group();
      leg.position.set(lx, -spec.h * 0.42, lz);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.legR, spec.legR * 0.82, spec.legH, 6),
        primaryMat
      );
      shaft.position.y = -spec.legH / 2;
      const paw = new THREE.Mesh(
        new THREE.BoxGeometry(spec.legR * 2.1, spec.legR * 1.1, spec.legR * 2.4),
        species === 'caballo' || species === 'vaca' ? beakHoofMat : secondaryMat
      );
      paw.position.set(0, -spec.legH + spec.legR * 0.45, spec.legR * 0.25);
      leg.add(shaft, paw);
      bodyGroup.add(leg);
      legs.push(leg);
    }
  }

  const shadowMat =
    contactShadowMat ??
    new THREE.MeshBasicMaterial({
      color: 0x020308,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(shadowRadius, 12), shadowMat);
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
    kind: 'animal',
    species,
    isAvian,
    root,
    bodyGroup,
    neckGroup,
    headGroup,
    tailGroup,
    legs,
    wings,
    ears,
    contactShadow,
    baseBodyY,
    ownedMaterials,
    animState: { phase: Math.random() * Math.PI * 2, opacity: 1 },
  };
}

export function setAnimalRigOpacity(rig: AnimalRig, opacity: number): void {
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

export function updateAnimalRig(rig: AnimalRig, params: AnimalUpdateParams): void {
  const { dt, elapsed, behavior, moveSpeed, lookAtWorldPos } = params;
  if (params.opacity !== undefined) setAnimalRigOpacity(rig, params.opacity);
  if (!rig.root.visible) return;

  const k = 10;
  let bodyY = rig.baseBodyY + Math.sin(elapsed * 2.6) * 0.008;
  let bodyRotX = 0;
  let neckRotX = 0;
  let headRotY = Math.sin(elapsed * 1.1) * 0.12;
  let headRotX = 0;
  let tailRotY = Math.sin(elapsed * 2.4) * 0.24;
  let tailRotX = 0;
  let wingFlap = 0;

  const isMoving =
    behavior === 'caminar' ||
    behavior === 'correr' ||
    behavior === 'seguir' ||
    behavior === 'alejarse';

  if (isMoving) {
    const isRun = behavior === 'correr' || behavior === 'alejarse';
    const spd = moveSpeed > 0.05 ? moveSpeed : isRun ? 2.8 : 1.1;
    const stride = rig.species === 'caballo' || rig.species === 'vaca' ? 1.45 : 0.72;
    rig.animState.phase += (spd / stride) * Math.PI * 2 * dt;
    const ph = rig.animState.phase;
    const amp = isRun ? 0.68 : 0.42;

    if (rig.isAvian) {
      if (rig.legs.length >= 2) {
        rig.legs[0].rotation.x = damp(rig.legs[0].rotation.x, Math.sin(ph) * amp, k, dt);
        rig.legs[1].rotation.x = damp(rig.legs[1].rotation.x, -Math.sin(ph) * amp, k, dt);
      }
      wingFlap = isRun ? 0.4 + Math.abs(Math.sin(elapsed * 11)) * 0.85 : 0.12;
      bodyY = rig.baseBodyY + Math.abs(Math.sin(ph)) * (isRun ? 0.08 : 0.025);
    } else if (rig.legs.length >= 4) {
      // Diagonal quadruped gait (trot/gallop)
      const diagA = Math.sin(ph) * amp;
      const diagB = isRun ? Math.sin(ph + 0.65) * amp : -diagA;
      rig.legs[0].rotation.x = damp(rig.legs[0].rotation.x, diagA, k, dt);
      rig.legs[3].rotation.x = damp(rig.legs[3].rotation.x, diagA, k, dt);
      rig.legs[1].rotation.x = damp(rig.legs[1].rotation.x, diagB, k, dt);
      rig.legs[2].rotation.x = damp(rig.legs[2].rotation.x, diagB, k, dt);
      bodyY = rig.baseBodyY + Math.abs(Math.cos(ph)) * (isRun ? 0.06 : 0.022);
      tailRotY = Math.sin(ph) * 0.32;
    }
  } else {
    for (const leg of rig.legs) {
      leg.rotation.x = damp(leg.rotation.x, behavior === 'descansar' ? 0.92 : 0, k, dt);
    }
    if (behavior === 'descansar') {
      bodyY = rig.baseBodyY * 0.52;
      tailRotY = Math.sin(elapsed * 1.2) * 0.14;
    } else if (behavior === 'comer') {
      neckRotX = 0.68 + Math.sin(elapsed * 5.2) * 0.12;
      headRotX = 0.25;
      bodyRotX = 0.08;
    } else if (behavior === 'reaccionar') {
      bodyY = rig.baseBodyY + Math.abs(Math.sin(elapsed * 6.5)) * 0.06;
      neckRotX = -0.18;
      tailRotX = 0.35;
      tailRotY = Math.sin(elapsed * 9) * 0.45;
      wingFlap = rig.isAvian ? 0.55 + Math.sin(elapsed * 12) * 0.35 : 0;
    } else if (behavior === 'observar') {
      headRotY = Math.sin(elapsed * 1.4) * 0.38;
      tailRotY = Math.sin(elapsed * 2.8) * 0.28;
    }
  }

  if (lookAtWorldPos) {
    const wp = new THREE.Vector3();
    rig.root.getWorldPosition(wp);
    const desired = Math.atan2(lookAtWorldPos.x - wp.x, lookAtWorldPos.z - wp.z);
    let rel = desired - rig.root.rotation.y;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    headRotY = THREE.MathUtils.clamp(rel, -0.7, 0.7);
  }

  rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, bodyY, k, dt);
  rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, bodyRotX, k, dt);
  rig.neckGroup.rotation.x = damp(rig.neckGroup.rotation.x, neckRotX, k, dt);
  rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, headRotY, k, dt);
  rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, headRotX, k, dt);
  rig.tailGroup.rotation.y = damp(rig.tailGroup.rotation.y, tailRotY, k, dt);
  rig.tailGroup.rotation.x = damp(rig.tailGroup.rotation.x, tailRotX, k, dt);

  if (rig.wings.length === 2) {
    rig.wings[0].rotation.z = damp(rig.wings[0].rotation.z, wingFlap, 14, dt);
    rig.wings[1].rotation.z = damp(rig.wings[1].rotation.z, -wingFlap, 14, dt);
  }
}
