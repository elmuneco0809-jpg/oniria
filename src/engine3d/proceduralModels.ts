import * as THREE from 'three';
import type {
  EditableObjectKind,
  ExplorerPlacedObject,
  MaterialPresetId,
  SurfaceMaterialType,
} from '../types/oniria';
import { buildHumanCharacterRig } from './humanCharacterEngine';
import { buildAnimalRig } from './animalEngine';

export interface SharedMaterialSet {
  stoneDark: THREE.MeshStandardMaterial;
  stoneTrim: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  plasterWarm: THREE.MeshStandardMaterial;
  plasterUrban: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  metalBronze: THREE.MeshStandardMaterial;
  metalSteel: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  foliageDeep: THREE.MeshStandardMaterial;
  foliageMist: THREE.MeshStandardMaterial;
  grassBlade: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  woodWarm: THREE.MeshStandardMaterial;
  fabricDeep: THREE.MeshStandardMaterial;
  waterSurface: THREE.MeshStandardMaterial;
  emissiveViolet: THREE.MeshStandardMaterial;
  emissiveEmerald: THREE.MeshStandardMaterial;
  emissiveWarm: THREE.MeshStandardMaterial;
  portalVeil: THREE.MeshStandardMaterial;
  avatarCloak: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
}

export interface ObjectCatalogEntry {
  kind: EditableObjectKind;
  label: string;
  category: 'arquitectura' | 'naturaleza' | 'objetos';
}

export const PROCEDURAL_CATALOG: ObjectCatalogEntry[] = [
  // Arquitectura
  { kind: 'casa_rural', label: 'Casa rural', category: 'arquitectura' },
  { kind: 'casa_urbana', label: 'Casa urbana', category: 'arquitectura' },
  { kind: 'corredor', label: 'Corredor', category: 'arquitectura' },
  { kind: 'patio', label: 'Patio', category: 'arquitectura' },
  { kind: 'habitacion', label: 'Habitación', category: 'arquitectura' },
  { kind: 'cocina', label: 'Cocina', category: 'arquitectura' },
  { kind: 'escalera', label: 'Escalera', category: 'arquitectura' },
  { kind: 'puerta', label: 'Puerta', category: 'arquitectura' },
  { kind: 'ventana', label: 'Ventana', category: 'arquitectura' },
  { kind: 'edificio_abandonado', label: 'Edificio abandonado', category: 'arquitectura' },
  { kind: 'construccion_incompleta', label: 'Obra incompleta', category: 'arquitectura' },
  { kind: 'arco', label: 'Arco', category: 'arquitectura' },
  { kind: 'pabellon', label: 'Pabellón', category: 'arquitectura' },
  // Naturaleza
  { kind: 'arbol', label: 'Ciprés', category: 'naturaleza' },
  { kind: 'arbol_frondoso', label: 'Árbol frondoso', category: 'naturaleza' },
  { kind: 'arbusto', label: 'Arbusto', category: 'naturaleza' },
  { kind: 'pasto', label: 'Pasto', category: 'naturaleza' },
  { kind: 'montana', label: 'Montaña', category: 'naturaleza' },
  { kind: 'rio', label: 'Río', category: 'naturaleza' },
  { kind: 'lago', label: 'Lago', category: 'naturaleza' },
  // Objetos y Actores
  { kind: 'silla', label: 'Silla', category: 'objetos' },
  { kind: 'mesa', label: 'Mesa', category: 'objetos' },
  { kind: 'cama', label: 'Cama', category: 'objetos' },
  { kind: 'mueble', label: 'Mueble', category: 'objetos' },
  { kind: 'vehiculo', label: 'Vehículo', category: 'objetos' },
  { kind: 'lampara', label: 'Lámpara', category: 'objetos' },
  { kind: 'electrodomestico', label: 'Electrodoméstico', category: 'objetos' },
  { kind: 'cerca', label: 'Cerca', category: 'objetos' },
  { kind: 'monolito', label: 'Monolito', category: 'objetos' },
  { kind: 'linterna', label: 'Linterna', category: 'objetos' },
  { kind: 'portal', label: 'Portal', category: 'objetos' },
  { kind: 'personaje', label: 'Personaje', category: 'objetos' },
  { kind: 'animal', label: 'Animal', category: 'objetos' },
  { kind: 'restaurante_interior', label: 'Local comida rápida', category: 'arquitectura' },
  { kind: 'mostrador', label: 'Mostrador', category: 'objetos' },
  { kind: 'banco_madera', label: 'Banco de madera', category: 'objetos' },
  { kind: 'plato_sushi', label: 'Plato de sushi', category: 'objetos' },
  { kind: 'plato_sushi_pan', label: 'Sushi en pan horneado', category: 'objetos' },
];

export const OBJECT_KIND_LABELS: Record<EditableObjectKind, string> = Object.fromEntries(
  PROCEDURAL_CATALOG.map((c) => [c.kind, c.label])
) as Record<EditableObjectKind, string>;

/**
 * Generates procedural tileable albedo + bump textures via HTML5 2D Canvas
 * for the active terrain surface type (stone, grass, dirt, wood, water, metal).
 * Zero external image URLs / zero 404s.
 */
export function createProceduralSurfaceTextures(
  surface: SurfaceMaterialType,
  maxAnisotropy: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (surface === 'grass') {
    cCtx.fillStyle = '#0d2220';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const x = (i * 59) % size;
      const y = (i * 113) % size;
      const g = 34 + (i % 26);
      cCtx.fillStyle = `rgb(${12 + (i % 10)}, ${g}, ${26 + (i % 16)})`;
      cCtx.fillRect(x, y, 2, 5 + (i % 4));
      const b = 115 + (i % 35);
      bCtx.fillStyle = `rgb(${b},${b},${b})`;
      bCtx.fillRect(x, y, 2, 5);
    }
  } else if (surface === 'dirt') {
    cCtx.fillStyle = '#1b1514';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 800; i++) {
      const x = (i * 83) % size;
      const y = (i * 149) % size;
      const r = 24 + (i % 18);
      cCtx.fillStyle = `rgb(${r + 8}, ${r + 2}, ${r - 4})`;
      cCtx.fillRect(x, y, 3 + (i % 4), 3 + (i % 3));
      const b = 100 + (i % 48);
      bCtx.fillStyle = `rgb(${b},${b},${b})`;
      bCtx.fillRect(x, y, 3, 3);
    }
  } else if (surface === 'wood') {
    cCtx.fillStyle = '#261b18';
    cCtx.fillRect(0, 0, size, size);
    for (let plank = 0; plank < 8; plank++) {
      const y = plank * 32;
      cCtx.fillStyle = plank % 2 === 0 ? '#2b1e1a' : '#231815';
      cCtx.fillRect(0, y, size, 30);
      cCtx.strokeStyle = 'rgba(10,7,6,0.55)';
      cCtx.strokeRect(0, y, size, 32);
      bCtx.strokeStyle = 'rgb(50,50,50)';
      bCtx.strokeRect(0, y, size, 32);
    }
  } else if (surface === 'metal') {
    cCtx.fillStyle = '#161c2b';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 400; i++) {
      const y = (i * 19) % size;
      cCtx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.18)';
      cCtx.fillRect(0, y, size, 1);
    }
    cCtx.strokeStyle = 'rgba(94,109,140,0.35)';
    cCtx.strokeRect(2, 2, size - 4, size - 4);
  } else if (surface === 'ceramic') {
    // White ceramic vitropiso tile floor with clean grout lines and subtle light-brown stains
    cCtx.fillStyle = '#edf0f2';
    cCtx.fillRect(0, 0, size, size);

    // Subtle tile variation
    const tile = 64;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const v = 235 + ((row * 7 + col * 11) % 9);
        cCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 2})`;
        cCtx.fillRect(col * tile + 2, row * tile + 2, tile - 4, tile - 4);
      }
    }

    // Light-brown organic floor stains ("algunas manchas de color café claro")
    const stains = [
      { x: 46, y: 52, rx: 16, ry: 10, a: 0.42 },
      { x: 162, y: 118, rx: 20, ry: 12, a: 0.36 },
      { x: 96, y: 204, rx: 14, ry: 9, a: 0.38 },
      { x: 214, y: 182, rx: 17, ry: 11, a: 0.34 },
      { x: 132, y: 38, rx: 11, ry: 7, a: 0.35 },
    ];
    for (const st of stains) {
      const grad = cCtx.createRadialGradient(st.x, st.y, 2, st.x, st.y, st.rx);
      grad.addColorStop(0, `rgba(164, 118, 76, ${st.a})`);
      grad.addColorStop(0.65, `rgba(188, 148, 106, ${st.a * 0.58})`);
      grad.addColorStop(1, 'rgba(188, 148, 106, 0)');
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.ellipse(st.x, st.y, st.rx, st.ry, 0.35, 0, Math.PI * 2);
      cCtx.fill();
    }

    // Crisp grout grid
    cCtx.strokeStyle = 'rgba(154, 162, 174, 0.92)';
    cCtx.lineWidth = 2;
    bCtx.strokeStyle = 'rgb(75, 75, 75)';
    bCtx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      const p = i * tile;
      cCtx.beginPath();
      cCtx.moveTo(0, p);
      cCtx.lineTo(size, p);
      cCtx.moveTo(p, 0);
      cCtx.lineTo(p, size);
      cCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(0, p);
      bCtx.lineTo(size, p);
      bCtx.moveTo(p, 0);
      bCtx.lineTo(p, size);
      bCtx.stroke();
    }
  } else {
    // stone / water basin floor
    cCtx.fillStyle = '#0c1020';
    cCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const r = 1 + (i % 4);
      const shade = 12 + (i % 14);
      cCtx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 18})`;
      cCtx.fillRect(x, y, r * 2, r * 2);

      const bShade = 110 + (i % 35);
      bCtx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
      bCtx.fillRect(x, y, r * 2, r * 2);
    }
    cCtx.strokeStyle = 'rgba(8, 10, 18, 0.45)';
    cCtx.lineWidth = 2;
    bCtx.strokeStyle = 'rgb(60, 60, 60)';
    bCtx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
    }
  }

  const repeatCount = surface === 'ceramic' ? 32 : 16;
  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatCount, repeatCount);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatCount, repeatCount);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createProceduralStoneTextures(maxAnisotropy: number) {
  return createProceduralSurfaceTextures('stone', maxAnisotropy);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedMaterials(): SharedMaterialSet {
  const shadowTex = createContactShadowTexture();
  return {
    stoneDark: new THREE.MeshStandardMaterial({
      color: 0x1e253b,
      roughness: 0.86,
      metalness: 0.08,
      flatShading: true,
    }),
    stoneTrim: new THREE.MeshStandardMaterial({
      color: 0x384364,
      roughness: 0.56,
      metalness: 0.22,
      flatShading: true,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0x475063,
      roughness: 0.92,
      metalness: 0.05,
      flatShading: true,
    }),
    plasterWarm: new THREE.MeshStandardMaterial({
      color: 0x7c7484,
      roughness: 0.85,
      metalness: 0.04,
      flatShading: true,
    }),
    plasterUrban: new THREE.MeshStandardMaterial({
      color: 0x343d59,
      roughness: 0.78,
      metalness: 0.12,
      flatShading: true,
    }),
    roofTile: new THREE.MeshStandardMaterial({
      color: 0x4b2c3b,
      roughness: 0.82,
      metalness: 0.08,
      flatShading: true,
    }),
    metalBronze: new THREE.MeshStandardMaterial({
      color: 0x7b6a99,
      roughness: 0.28,
      metalness: 0.78,
    }),
    metalSteel: new THREE.MeshStandardMaterial({
      color: 0x8a95ad,
      roughness: 0.34,
      metalness: 0.82,
    }),
    glassDark: new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
    }),
    foliageDeep: new THREE.MeshStandardMaterial({
      color: 0x123836,
      roughness: 0.82,
      metalness: 0.04,
      flatShading: true,
    }),
    foliageMist: new THREE.MeshStandardMaterial({
      color: 0x1c5750,
      roughness: 0.72,
      metalness: 0.06,
      flatShading: true,
    }),
    grassBlade: new THREE.MeshStandardMaterial({
      color: 0x226658,
      roughness: 0.85,
      metalness: 0.02,
      flatShading: true,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0x2f232c,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    }),
    woodWarm: new THREE.MeshStandardMaterial({
      color: 0x5c4338,
      roughness: 0.78,
      metalness: 0.05,
      flatShading: true,
    }),
    fabricDeep: new THREE.MeshStandardMaterial({
      color: 0x3b2c5c,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    }),
    waterSurface: new THREE.MeshStandardMaterial({
      color: 0x0e4252,
      emissive: 0x072634,
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.42,
      transparent: true,
      opacity: 0.84,
    }),
    emissiveViolet: new THREE.MeshStandardMaterial({
      color: 0xa78bfa,
      emissive: 0x7c3aed,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.15,
    }),
    emissiveEmerald: new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.15,
    }),
    emissiveWarm: new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.24,
      metalness: 0.1,
    }),
    portalVeil: new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.44,
      roughness: 0.15,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    avatarCloak: new THREE.MeshStandardMaterial({
      color: 0x2c2447,
      roughness: 0.78,
      metalness: 0.1,
      flatShading: true,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    }),
  };
}

function getPresetMaterial(
  preset: MaterialPresetId | undefined,
  mats: SharedMaterialSet
): THREE.MeshStandardMaterial | null {
  switch (preset) {
    case 'piedra':
      return mats.stoneDark;
    case 'madera':
      return mats.woodWarm;
    case 'metal':
      return mats.metalSteel;
    case 'hormigon':
      return mats.concrete;
    case 'cristal':
      return mats.glassDark;
    case 'vegetacion':
      return mats.foliageMist;
    case 'tela':
      return mats.fabricDeep;
    case 'emisivo':
      return mats.emissiveViolet;
    default:
      return null;
  }
}

function addContactShadow(group: THREE.Group, radius: number, mats: SharedMaterialSet) {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 18), mats.contactShadow);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  group.add(disc);
}

/**
 * Builds composite 3–12 part procedural low-poly architectural, natural, furniture, vehicle,
 * and animation-ready actor models. Every model pivots at bottom-center (y = 0).
 */
export function buildProceduralObject(
  itemOrKind: EditableObjectKind | ExplorerPlacedObject,
  mats: SharedMaterialSet,
  castShadow: boolean
): THREE.Group {
  const item: Partial<ExplorerPlacedObject> =
    typeof itemOrKind === 'string' ? { kind: itemOrKind } : itemOrKind;
  const kind = item.kind ?? 'monolito';
  const group = new THREE.Group();

  // Primary custom material override (only cloned when the user or imported JSON specifies custom material/color)
  let primaryOverride: THREE.MeshStandardMaterial | null = null;
  const presetMat = getPresetMaterial(item.materialPreset, mats);
  if (presetMat || item.colorHex || item.roughness !== undefined || item.metalness !== undefined) {
    const base = presetMat ?? mats.stoneDark;
    primaryOverride = base.clone();
    if (item.colorHex) primaryOverride.color.set(item.colorHex);
    if (item.roughness !== undefined) primaryOverride.roughness = item.roughness;
    if (item.metalness !== undefined) primaryOverride.metalness = item.metalness;
    group.userData.ownedMaterials = [primaryOverride];
  }

  const pickPrimary = (fallback: THREE.MeshStandardMaterial) => primaryOverride ?? fallback;

  if (kind === 'arco') {
    const leftBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.5), mats.stoneTrim);
    leftBase.position.set(-2.15, 0.275, 0);
    const rightBase = leftBase.clone();
    rightBase.position.set(2.15, 0.275, 0);
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 5.2, 1.05), pickPrimary(mats.stoneDark));
    leftPillar.position.set(-2.15, 3.1, 0);
    const rightPillar = leftPillar.clone();
    rightPillar.position.set(2.15, 3.1, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.95, 1.35), pickPrimary(mats.stoneDark));
    lintel.position.set(0, 6.1, 0);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.35, 1.55), mats.stoneTrim);
    crown.position.set(0, 6.72, 0);
    const runeBand = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 1.42), mats.emissiveViolet);
    runeBand.position.set(0, 5.65, 0);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mats.emissiveEmerald);
    crest.position.set(0, 7.65, 0);
    crest.userData.floatAccent = true;
    group.add(leftBase, rightBase, leftPillar, rightPillar, lintel, crown, runeBand, crest);
    addContactShadow(group, 3.4, mats);
  } else if (kind === 'pabellon') {
    const baseStep1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.35, 8), pickPrimary(mats.stoneDark));
    baseStep1.position.y = 0.175;
    const baseStep2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.85, 0.3, 8), mats.stoneTrim);
    baseStep2.position.y = 0.5;
    group.add(baseStep1, baseStep2);
    const colGeo = new THREE.CylinderGeometry(0.22, 0.28, 3.8, 6);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const col = new THREE.Mesh(colGeo, pickPrimary(mats.stoneDark));
      col.position.set(Math.cos(angle) * 2.15, 2.55, Math.sin(angle) * 2.15);
      group.add(col);
    }
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.75, 0.35, 8), mats.stoneTrim);
    cornice.position.y = 4.6;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.25, 1.85, 8), pickPrimary(mats.stoneDark));
    roof.position.y = 5.68;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 0.9, 6), mats.metalBronze);
    spire.position.y = 6.95;
    const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.emissiveEmerald);
    coreOrb.position.y = 3.1;
    coreOrb.userData.floatAccent = true;
    group.add(cornice, roof, spire, coreOrb);
    addContactShadow(group, 3.8, mats);
  } else if (kind === 'casa_rural') {
    // 10-part stylized rural cottage: stone foundation, plaster/wood walls, pitched roof, chimney, porch & glowing windows
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 4.8), mats.stoneDark);
    foundation.position.y = 0.225;
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 4.4), pickPrimary(mats.plasterWarm));
    body.position.y = 1.85;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.2, 4), mats.roofTile);
    roof.position.y = 4.32;
    roof.rotation.y = Math.PI / 4;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.8, 0.65), mats.stoneTrim);
    chimney.position.set(1.4, 4.6, -0.8);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.95, 0.14), mats.woodDark);
    door.position.set(0, 1.42, 2.22);
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.2), mats.woodWarm);
    porchDeck.position.set(0, 0.28, 2.8);
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.12), mats.emissiveWarm);
    winL.position.set(-1.55, 1.95, 2.21);
    winL.userData.flickerBulb = true;
    const winR = winL.clone();
    winR.position.set(1.55, 1.95, 2.21);
    winR.userData.flickerBulb = true;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.2, 4.55), mats.woodDark);
    beam.position.y = 3.22;
    group.add(foundation, body, roof, chimney, door, porchDeck, winL, winR, beam);
    addContactShadow(group, 4.2, mats);
  } else if (kind === 'casa_urbana') {
    // 10-part multi-story urban residence with balcony, cornice & warm lit windows
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.4, 5.2), mats.stoneDark);
    plinth.position.y = 0.2;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.4, 6.2, 4.8), pickPrimary(mats.plasterUrban));
    tower.position.y = 3.5;
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.35, 5.2), mats.stoneTrim);
    cornice.position.y = 6.72;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.1), mats.metalSteel);
    canopy.position.set(0, 2.45, 2.9);
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.9), mats.stoneTrim);
    balcony.position.set(0, 3.6, 2.8);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.08), mats.metalSteel);
    rail.position.set(0, 3.95, 3.22);
    const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.1, 0.15), mats.woodDark);
    entryDoor.position.set(0, 1.45, 2.42);
    group.add(plinth, tower, cornice, canopy, balcony, rail, entryDoor);
    const winGeo = new THREE.BoxGeometry(0.9, 1.15, 0.1);
    for (const wx of [-1.5, 1.5]) {
      for (const wy of [2.1, 4.8]) {
        const w = new THREE.Mesh(winGeo, wy > 3 ? mats.emissiveWarm : mats.glassDark);
        w.position.set(wx, wy, 2.41);
        if (wy > 3) w.userData.flickerBulb = true;
        group.add(w);
      }
    }
    addContactShadow(group, 4.4, mats);
  } else if (kind === 'corredor') {
    // 10-part walkable colonnade corridor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 8.4), mats.stoneTrim);
    floor.position.y = 0.07;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.28, 8.6), pickPrimary(mats.stoneDark));
    roof.position.y = 3.85;
    group.add(floor, roof);
    const colGeo = new THREE.BoxGeometry(0.48, 3.6, 0.48);
    for (const side of [-2.3, 2.3]) {
      for (const dz of [-3.2, 0, 3.2]) {
        const c = new THREE.Mesh(colGeo, pickPrimary(mats.stoneDark));
        c.position.set(side, 1.92, dz);
        group.add(c);
      }
    }
    const lamp1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mats.emissiveViolet);
    lamp1.position.set(0, 3.45, -2.0);
    lamp1.userData.flickerBulb = true;
    const lamp2 = lamp1.clone();
    lamp2.position.set(0, 3.45, 2.0);
    lamp2.userData.flickerBulb = true;
    group.add(lamp1, lamp2);
    addContactShadow(group, 4.6, mats);
  } else if (kind === 'patio') {
    // Walkable stone courtyard with 4 corner piers, low perimeter ledges & central stone basin
    const floor = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 7.4), pickPrimary(mats.stoneTrim));
    floor.position.y = 0.06;
    group.add(floor);
    const pierGeo = new THREE.BoxGeometry(0.7, 1.8, 0.7);
    for (const sx of [-3.4, 3.4]) {
      for (const sz of [-3.4, 3.4]) {
        const pier = new THREE.Mesh(pierGeo, mats.stoneDark);
        pier.position.set(sx, 0.96, sz);
        group.add(pier);
      }
    }
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.55, 8), mats.stoneDark);
    basin.position.y = 0.38;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 8), mats.waterSurface);
    water.position.y = 0.65;
    group.add(basin, water);
    addContactShadow(group, 5.2, mats);
  } else if (kind === 'habitacion') {
    // 7-part cutaway interior bedroom/study (open +Z front so player walks inside!)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 6.0), mats.woodWarm);
    floor.position.y = 0.07;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.2, 0.28), pickPrimary(mats.plasterWarm));
    backWall.position.set(0, 1.72, -2.86);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 6.0), pickPrimary(mats.plasterWarm));
    leftWall.position.set(-2.86, 1.72, 0);
    const rightWall = leftWall.clone();
    rightWall.position.set(2.86, 1.72, 0);
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 0.34), mats.woodDark);
    baseboard.position.set(0, 0.24, -2.82);
    const windowGlow = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.14), mats.glassDark);
    windowGlow.position.set(0, 2.0, -2.76);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.03, 2.0), mats.fabricDeep);
    rug.position.set(0, 0.16, 0.2);
    group.add(floor, backWall, leftWall, rightWall, baseboard, windowGlow, rug);
    addContactShadow(group, 4.4, mats);
  } else if (kind === 'cocina') {
    // 9-part walkable kitchen module with rear counters, stove, sink & overhead cabinet
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 6.0), mats.stoneTrim);
    floor.position.y = 0.07;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.2, 0.28), pickPrimary(mats.plasterUrban));
    backWall.position.set(0, 1.72, -2.86);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 5.6), pickPrimary(mats.plasterUrban));
    leftWall.position.set(-2.86, 1.72, -0.1);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.92, 0.85), mats.woodDark);
    counter.position.set(-0.2, 0.6, -2.25);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.08, 0.92), mats.stoneTrim);
    counterTop.position.set(-0.2, 1.08, -2.25);
    const stove = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.65), mats.metalSteel);
    stove.position.set(0.8, 1.14, -2.25);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.65, 4), mats.metalSteel);
    hood.position.set(0.8, 2.45, -2.25);
    hood.rotation.y = Math.PI / 4;
    const upperCab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 0.5), mats.woodWarm);
    upperCab.position.set(-1.1, 2.42, -2.42);
    const underLight = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.08), mats.emissiveWarm);
    underLight.position.set(-1.1, 2.02, -2.35);
    underLight.userData.flickerBulb = true;
    group.add(floor, backWall, leftWall, counter, counterTop, stove, hood, upperCab, underLight);
    addContactShadow(group, 4.4, mats);
  } else if (kind === 'escalera') {
    // 12-part walkable low-poly staircase rising from +Z (bottom) to -Z (top, height 2.6m)
    const steps = 10;
    const totalDepth = 4.6;
    const totalHeight = 2.6;
    const stepD = totalDepth / steps;
    const stepH = totalHeight / steps;
    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * stepH;
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, h, stepD + 0.04),
        pickPrimary(i % 2 === 0 ? mats.stoneDark : mats.stoneTrim)
      );
      stepMesh.position.set(0, h / 2, totalDepth / 2 - (i + 0.5) * stepD);
      group.add(stepMesh);
    }
    // Handrail posts & sloped rails
    const railLen = Math.hypot(totalDepth, totalHeight);
    const railAngle = Math.atan2(totalHeight, totalDepth);
    for (const side of [-1.28, 1.28]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, railLen), mats.metalBronze);
      rail.position.set(side, totalHeight / 2 + 0.85, 0);
      rail.rotation.x = railAngle;
      const postBot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), mats.woodDark);
      postBot.position.set(side, 0.5, totalDepth / 2 - 0.15);
      const postTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), mats.woodDark);
      postTop.position.set(side, totalHeight + 0.45, -totalDepth / 2 + 0.15);
      group.add(rail, postBot, postTop);
    }
    addContactShadow(group, 3.0, mats);
  } else if (kind === 'puerta') {
    // 7-part functional hinged door with solid wall jambs, lintel, swinging door leaf & brass handle
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.75, 0.44), mats.stoneDark);
    jambL.position.set(-1.05, 1.375, 0);
    const jambR = jambL.clone();
    jambR.position.set(1.05, 1.375, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.36, 0.5), mats.stoneTrim);
    lintel.position.set(0, 2.92, 0);
    const threshold = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.5), mats.stoneTrim);
    threshold.position.set(0, 0.04, 0);

    // Hinged pivot at left inner jamb (-0.86, 0, 0)
    const pivot = new THREE.Group();
    pivot.position.set(-0.86, 0.08, 0);
    pivot.rotation.y = item.isOpen ? -Math.PI * 0.48 : 0;
    pivot.userData.doorPivot = true;

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.6, 0.12), pickPrimary(mats.woodWarm));
    leaf.position.set(0.85, 1.3, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.9, 0.15), mats.woodDark);
    panel.position.set(0.85, 1.35, 0);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), mats.metalBronze);
    handle.position.set(1.48, 1.18, 0.1);
    const handleBack = handle.clone();
    handleBack.position.set(1.48, 1.18, -0.1);
    pivot.add(leaf, panel, handle, handleBack);

    group.add(jambL, jambR, lintel, threshold, pivot);
    addContactShadow(group, 1.6, mats);
  } else if (kind === 'ventana') {
    // 6-part architectural freestanding window bay with glowing lunar glass
    const wallBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.34), pickPrimary(mats.stoneDark));
    wallBase.position.y = 0.55;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 0.48), mats.stoneTrim);
    sill.position.y = 1.16;
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 0.36), mats.woodDark);
    frameL.position.set(-1.18, 2.1, 0);
    const frameR = frameL.clone();
    frameR.position.set(1.18, 2.1, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.24, 0.4), mats.stoneTrim);
    topBar.position.y = 3.06;
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.14), mats.woodDark);
    mullionV.position.set(0, 2.1, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.7, 0.06), mats.glassDark);
    glass.position.set(0, 2.1, 0);
    group.add(wallBase, sill, frameL, frameR, topBar, mullionV, glass);
    addContactShadow(group, 1.8, mats);
  } else if (kind === 'edificio_abandonado') {
    // 9-part weathered concrete structure with broken upper walls & boarded windows
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 5.4), pickPrimary(mats.concrete));
    base.position.y = 1.6;
    const upperLeft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 4.8), pickPrimary(mats.concrete));
    upperLeft.position.set(-1.5, 4.5, -0.2);
    const brokenSlab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 4.2), mats.stoneDark);
    brokenSlab.position.set(1.2, 3.3, 0.2);
    brokenSlab.rotation.z = -0.18;
    const board1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.12), mats.woodWarm);
    board1.position.set(-1.4, 1.8, 2.75);
    board1.rotation.z = 0.16;
    const board2 = board1.clone();
    board2.position.set(1.4, 1.7, 2.75);
    board2.rotation.z = -0.14;
    const rebar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 5), mats.metalSteel);
    rebar1.position.set(2.6, 4.1, -2.1);
    const rebar2 = rebar1.clone();
    rebar2.position.set(2.2, 3.9, 2.0);
    const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), mats.stoneTrim);
    rubble.position.set(2.4, 0.42, 2.8);
    group.add(base, upperLeft, brokenSlab, board1, board2, rebar1, rebar2, rubble);
    addContactShadow(group, 4.8, mats);
  } else if (kind === 'construccion_incompleta') {
    // 9-part unfinished deck with scaffolding poles, brick partial wall & timber stack
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 5.0), pickPrimary(mats.concrete));
    deck.position.y = 0.175;
    const partialWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.1, 0.32), mats.roofTile);
    partialWall.position.set(-0.8, 1.38, -2.1);
    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 3.8), mats.concrete);
    upperDeck.position.set(0, 3.1, 0);
    group.add(deck, partialWall, upperDeck);
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 4.4, 6);
    for (const px of [-2.4, 2.4]) {
      for (const pz of [-2.1, 2.1]) {
        const pole = new THREE.Mesh(poleGeo, mats.metalSteel);
        pole.position.set(px, 2.2, pz);
        group.add(pole);
      }
    }
    const planks = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 0.8), mats.woodWarm);
    planks.position.set(1.2, 0.5, 1.3);
    group.add(planks);
    addContactShadow(group, 4.2, mats);
  } else if (kind === 'arbol') {
    const roots = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.6, 6), mats.woodDark);
    roots.position.y = 0.3;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.5, 6), mats.woodDark);
    trunk.position.y = 1.4;
    const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 2.6, 7), pickPrimary(mats.foliageDeep));
    tier1.position.y = 3.2;
    const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.3, 7), pickPrimary(mats.foliageMist));
    tier2.position.y = 4.7;
    const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.8, 6), pickPrimary(mats.foliageDeep));
    tier3.position.y = 6.1;
    group.add(roots, trunk, tier1, tier2, tier3);
    addContactShadow(group, 1.8, mats);
  } else if (kind === 'arbol_frondoso') {
    // 6-part multi-canopy broadleaf dream tree
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 2.8, 7), mats.woodWarm);
    trunk.position.y = 1.4;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 6), mats.woodWarm);
    branch.position.set(0.6, 2.5, 0.2);
    branch.rotation.z = -0.6;
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), pickPrimary(mats.foliageDeep));
    c1.position.set(0, 3.8, 0);
    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), pickPrimary(mats.foliageMist));
    c2.position.set(1.05, 3.25, 0.45);
    const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), pickPrimary(mats.foliageMist));
    c3.position.set(-0.95, 3.35, -0.4);
    group.add(trunk, branch, c1, c2, c3);
    addContactShadow(group, 2.2, mats);
  } else if (kind === 'arbusto') {
    const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), pickPrimary(mats.foliageDeep));
    b1.position.set(0, 0.55, 0);
    const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), pickPrimary(mats.foliageMist));
    b2.position.set(0.55, 0.4, 0.25);
    const b3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), pickPrimary(mats.foliageMist));
    b3.position.set(-0.48, 0.38, -0.2);
    group.add(b1, b2, b3);
    addContactShadow(group, 1.1, mats);
  } else if (kind === 'pasto') {
    const bladeGeo = new THREE.ConeGeometry(0.14, 0.72, 4);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = 0.25 + (i % 3) * 0.28;
      const blade = new THREE.Mesh(bladeGeo, pickPrimary(mats.grassBlade));
      blade.position.set(Math.cos(a) * r, 0.35, Math.sin(a) * r);
      blade.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18;
      blade.rotation.y = a;
      group.add(blade);
    }
  } else if (kind === 'montana') {
    const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(6.5, 11.5, 7), pickPrimary(mats.stoneDark));
    mainPeak.position.y = 5.75;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.15, 3.6, 7), mats.stoneTrim);
    cap.position.y = 9.72;
    const ridgeL = new THREE.Mesh(new THREE.ConeGeometry(4.2, 6.8, 6), mats.stoneDark);
    ridgeL.position.set(-4.2, 3.4, 1.6);
    const ridgeR = new THREE.Mesh(new THREE.ConeGeometry(3.8, 5.9, 6), mats.stoneTrim);
    ridgeR.position.set(4.1, 2.95, -1.5);
    group.add(mainPeak, cap, ridgeL, ridgeR);
  } else if (kind === 'rio') {
    const stream = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 12.0), pickPrimary(mats.waterSurface));
    stream.position.y = 0.05;
    const bankL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 12.0), mats.stoneDark);
    bankL.position.set(-2.35, 0.12, 0);
    const bankR = bankL.clone();
    bankR.position.set(2.35, 0.12, 0);
    group.add(stream, bankL, bankR);
  } else if (kind === 'lago') {
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.4, 0.08, 16), pickPrimary(mats.waterSurface));
    pool.position.y = 0.05;
    group.add(pool);
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rock = new THREE.Mesh(rockGeo, mats.stoneTrim);
      rock.position.set(Math.cos(a) * 5.2, 0.28, Math.sin(a) * 5.2);
      rock.scale.set(1.2, 0.65, 1.0);
      group.add(rock);
    }
  } else if (kind === 'silla') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.09, 0.7), pickPrimary(mats.woodWarm));
    seat.position.y = 0.55;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 0.09), pickPrimary(mats.woodWarm));
    back.position.set(0, 0.92, -0.31);
    const legGeo = new THREE.BoxGeometry(0.08, 0.55, 0.08);
    for (const lx of [-0.28, 0.28]) {
      for (const lz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(legGeo, mats.woodDark);
        leg.position.set(lx, 0.275, lz);
        group.add(leg);
      }
    }
    group.add(seat, back);
    addContactShadow(group, 0.55, mats);
  } else if (kind === 'mesa') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.25), pickPrimary(mats.woodWarm));
    top.position.y = 0.88;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 1.0), mats.woodDark);
    apron.position.y = 0.78;
    const legGeo = new THREE.BoxGeometry(0.1, 0.84, 0.1);
    for (const lx of [-0.84, 0.84]) {
      for (const lz of [-0.48, 0.48]) {
        const leg = new THREE.Mesh(legGeo, mats.woodDark);
        leg.position.set(lx, 0.42, lz);
        group.add(leg);
      }
    }
    group.add(top, apron);
    addContactShadow(group, 1.35, mats);
  } else if (kind === 'cama') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.34, 2.45), mats.woodDark);
    frame.position.y = 0.25;
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 0.14), mats.woodWarm);
    headboard.position.set(0, 0.65, -1.18);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 2.25), mats.plasterWarm);
    mattress.position.y = 0.54;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 1.45), pickPrimary(mats.fabricDeep));
    blanket.position.set(0, 0.68, 0.32);
    const pillow1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.42), mats.stoneTrim);
    pillow1.position.set(-0.42, 0.74, -0.82);
    const pillow2 = pillow1.clone();
    pillow2.position.set(0.42, 0.74, -0.82);
    group.add(frame, headboard, mattress, blanket, pillow1, pillow2);
    addContactShadow(group, 1.7, mats);
  } else if (kind === 'mueble') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 0.7), pickPrimary(mats.woodWarm));
    body.position.y = 1.05;
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.78), mats.woodDark);
    topTrim.position.y = 2.15;
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.75, 0.08), mats.woodDark);
    doorL.position.set(-0.38, 1.05, 0.36);
    const doorR = doorL.clone();
    doorR.position.set(0.38, 1.05, 0.36);
    const pullL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), mats.metalBronze);
    pullL.position.set(-0.1, 1.05, 0.42);
    const pullR = pullL.clone();
    pullR.position.set(0.1, 1.05, 0.42);
    group.add(body, topTrim, doorL, doorR, pullL, pullR);
    addContactShadow(group, 1.2, mats);
  } else if (kind === 'vehiculo') {
    // 10-part stylized low-poly nocturnal retro sedan
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.68, 4.2), pickPrimary(mats.plasterUrban));
    chassis.position.y = 0.68;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 2.15), pickPrimary(mats.plasterUrban));
    cabin.position.set(0, 1.32, -0.2);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.52, 2.2), mats.glassDark);
    windshield.position.set(0, 1.3, -0.2);
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wx of [-1.02, 1.02]) {
      for (const wz of [-1.3, 1.3]) {
        const wheel = new THREE.Mesh(wheelGeo, mats.stoneDark);
        wheel.position.set(wx, 0.38, wz);
        group.add(wheel);
      }
    }
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.08), mats.emissiveWarm);
    hlL.position.set(-0.62, 0.72, 2.12);
    hlL.userData.flickerBulb = true;
    const hlR = hlL.clone();
    hlR.position.set(0.62, 0.72, 2.12);
    hlR.userData.flickerBulb = true;
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.18, 0.16), mats.metalSteel);
    bumper.position.set(0, 0.42, 2.14);
    group.add(chassis, cabin, windshield, hlL, hlR, bumper);
    addContactShadow(group, 2.5, mats);
  } else if (kind === 'lampara') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.1, 10), mats.metalBronze);
    base.position.y = 0.05;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.7, 8), mats.metalBronze);
    stem.position.y = 0.92;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.48, 10, 1, true), pickPrimary(mats.fabricDeep));
    shade.position.y = 1.9;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.emissiveWarm);
    bulb.position.y = 1.78;
    bulb.userData.flickerBulb = true;
    group.add(base, stem, shade, bulb);
    addContactShadow(group, 0.55, mats);
  } else if (kind === 'electrodomestico') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.85), pickPrimary(mats.metalSteel));
    body.position.y = 0.925;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.04, 0.87), mats.stoneDark);
    seam.position.y = 1.25;
    const handleTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.08), mats.metalBronze);
    handleTop.position.set(-0.34, 1.54, 0.46);
    const handleBot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.08), mats.metalBronze);
    handleBot.position.set(-0.34, 0.86, 0.46);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), mats.emissiveEmerald);
    led.position.set(0.28, 1.65, 0.44);
    group.add(body, seam, handleTop, handleBot, led);
    addContactShadow(group, 0.85, mats);
  } else if (kind === 'cerca') {
    const postGeo = new THREE.BoxGeometry(0.14, 1.35, 0.14);
    for (const px of [-1.8, -0.6, 0.6, 1.8]) {
      const post = new THREE.Mesh(postGeo, pickPrimary(mats.woodDark));
      post.position.set(px, 0.675, 0);
      group.add(post);
    }
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.12, 0.08), pickPrimary(mats.woodWarm));
    railTop.position.set(0, 1.05, 0);
    const railBot = railTop.clone();
    railBot.position.set(0, 0.5, 0);
    group.add(railTop, railBot);
    addContactShadow(group, 1.8, mats);
  } else if (kind === 'personaje') {
    const humanRig = buildHumanCharacterRig(
      item.characterMeta?.humanProfile,
      mats.contactShadow,
      castShadow
    );
    group.add(humanRig.root);
    group.userData.actorRig = humanRig;
    const prevOwned = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    group.userData.ownedMaterials = [...prevOwned, ...humanRig.ownedMaterials];
  } else if (kind === 'animal') {
    const animalRig = buildAnimalRig(
      item.characterMeta?.animalProfile,
      mats.contactShadow,
      castShadow
    );
    group.add(animalRig.root);
    group.userData.actorRig = animalRig;
    const prevOwned = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    group.userData.ownedMaterials = [...prevOwned, ...animalRig.ownedMaterials];
  } else if (kind === 'monolito') {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.5, 6), mats.stoneTrim);
    plinth.position.y = 0.25;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.85, 5.2, 6), pickPrimary(mats.stoneDark));
    shaft.position.y = 3.1;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.28, 6), mats.emissiveEmerald);
    band.position.y = 4.1;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.1, 6), mats.metalBronze);
    cap.position.y = 6.25;
    group.add(plinth, shaft, band, cap);
    addContactShadow(group, 1.5, mats);
  } else if (kind === 'linterna') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.4, 6), mats.stoneTrim);
    base.position.y = 0.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.7, 6), mats.metalBronze);
    pole.position.y = 1.65;
    const housingTop = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.32, 6), mats.metalBronze);
    housingTop.position.y = 3.32;
    const housingBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 6), mats.metalBronze);
    housingBottom.position.y = 2.86;
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), pickPrimary(mats.emissiveViolet));
    bulb.position.y = 3.08;
    bulb.userData.flickerBulb = true;
    group.add(base, pole, housingTop, housingBottom, bulb);
    addContactShadow(group, 0.7, mats);
  } else if (kind === 'restaurante_interior') {
    // Bright white-walled fast-food interior room (9.4m x 8.4m x 3.6m high) with multiple bright overhead light panels
    const own: THREE.Material[] = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    const whiteWallMat = new THREE.MeshStandardMaterial({
      color: 0xf4f6f8,
      roughness: 0.72,
      metalness: 0.02,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xdbe1e8,
      roughness: 0.55,
      metalness: 0.08,
      flatShading: true,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.82,
      metalness: 0.01,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfffdf5,
      emissiveIntensity: 1.9,
      roughness: 0.15,
      metalness: 0.05,
    });
    const menuBgMat = new THREE.MeshStandardMaterial({
      color: 0x1e2433,
      roughness: 0.45,
      metalness: 0.12,
    });
    const menuAccentMat = new THREE.MeshStandardMaterial({
      color: 0xe67e51,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    const kitchenBackMat = new THREE.MeshStandardMaterial({
      color: 0xe6eaef,
      roughness: 0.75,
      metalness: 0.04,
    });
    own.push(whiteWallMat, trimMat, ceilingMat, ledMat, menuBgMat, menuAccentMat, kitchenBackMat);
    group.userData.ownedMaterials = own;

    const wallH = 3.55;
    // Left wall (sister sits against this white wall at x ≈ -4.2)
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, 8.6), whiteWallMat);
    wallL.position.set(-4.65, wallH / 2, 0);
    // Right wall
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, 8.6), whiteWallMat);
    wallR.position.set(4.65, wallH / 2, 0);
    // Front wall behind dreamer
    const wallF = new THREE.Mesh(new THREE.BoxGeometry(9.5, wallH, 0.24), whiteWallMat);
    wallF.position.set(0, wallH / 2, 4.25);

    // Back wall split cleanly around doorway at x = 1.65 (width 1.8m opening, height 2.55m)
    const wallBackLeft = new THREE.Mesh(new THREE.BoxGeometry(5.55, wallH, 0.24), whiteWallMat);
    wallBackLeft.position.set(-1.95, wallH / 2, -3.8);
    const wallBackRight = new THREE.Mesh(new THREE.BoxGeometry(2.15, wallH, 0.24), whiteWallMat);
    wallBackRight.position.set(3.65, wallH / 2, -3.8);
    const wallBackHeader = new THREE.Mesh(new THREE.BoxGeometry(1.9, wallH - 2.55, 0.24), whiteWallMat);
    wallBackHeader.position.set(1.65, 2.55 + (wallH - 2.55) / 2, -3.8);

    // Back kitchen recess behind the door so opening the door reveals real interior depth (never void!)
    const kitchenRear = new THREE.Mesh(new THREE.BoxGeometry(4.4, wallH, 0.2), kitchenBackMat);
    kitchenRear.position.set(1.65, wallH / 2, -6.2);
    const kitchenSideL = new THREE.Mesh(new THREE.BoxGeometry(0.2, wallH, 2.6), kitchenBackMat);
    kitchenSideL.position.set(-0.45, wallH / 2, -5.0);
    const kitchenSideR = new THREE.Mesh(new THREE.BoxGeometry(0.2, wallH, 2.6), kitchenBackMat);
    kitchenSideR.position.set(3.75, wallH / 2, -5.0);
    const kitchenCeiling = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 2.6), ceilingMat);
    kitchenCeiling.position.set(1.65, wallH, -5.0);

    // Ceiling & 6 bright overhead fluorescent/LED panels ("varias luces que permitían apreciar los detalles")
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.18, 8.6), ceilingMat);
    ceiling.position.set(0, wallH + 0.05, 0);

    const lightCoords: Array<[number, number]> = [
      [-2.4, -1.6], [0, -1.6], [2.4, -1.6],
      [-2.4, 1.4], [0, 1.4], [2.4, 1.4],
    ];
    for (const [lx, lz] of lightCoords) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.56), trimMat);
      frame.position.set(lx, wallH - 0.06, lz);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 0.44), ledMat);
      panel.position.set(lx, wallH - 0.1, lz);
      group.add(frame, panel);
    }

    // Subtle interior baseboards along white walls
    const baseL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 8.3), trimMat);
    baseL.position.set(-4.5, 0.07, 0);
    const baseR = baseL.clone();
    baseR.position.x = 4.5;
    const baseB = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, 0.06), trimMat);
    baseB.position.set(-1.9, 0.07, -3.66);

    // Minimalist fast-food menu board mounted on the back white wall behind the counter
    const menuFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 0.08), menuBgMat);
    menuFrame.position.set(-1.6, 2.35, -3.64);
    const menuBar1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.09), menuAccentMat);
    menuBar1.position.set(-1.6, 2.62, -3.63);
    const menuBar2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.09), trimMat);
    menuBar2.position.set(-1.6, 2.32, -3.63);
    const menuBar3 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.09), trimMat);
    menuBar3.position.set(-1.8, 2.1, -3.63);

    group.add(
      wallL, wallR, wallF, wallBackLeft, wallBackRight, wallBackHeader,
      kitchenRear, kitchenSideL, kitchenSideR, kitchenCeiling,
      ceiling, baseL, baseR, baseB, menuFrame, menuBar1, menuBar2, menuBar3
    );
  } else if (kind === 'mostrador') {
    // Clean fast-food service counter (4.2m wide, 0.92m high, 0.95m deep)
    const own: THREE.Material[] = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe9edf2,
      roughness: 0.58,
      metalness: 0.06,
      flatShading: true,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: 0xd4b087,
      roughness: 0.42,
      metalness: 0.05,
      flatShading: true,
    });
    const kickMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.5,
      metalness: 0.35,
    });
    own.push(bodyMat, topMat, kickMat);
    group.userData.ownedMaterials = own;

    const kick = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 0.84), kickMat);
    kick.position.y = 0.06;
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.78, 0.88), bodyMat);
    base.position.y = 0.5;
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.08, 1.04), topMat);
    top.position.y = 0.92;
    const register = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.32), kickMat);
    register.position.set(-1.45, 1.08, -0.1);
    const napkinHolder = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.12), mats.metalSteel);
    napkinHolder.position.set(1.45, 1.04, 0.18);
    group.add(kick, base, top, register, napkinHolder);
    addContactShadow(group, 1.85, mats);
  } else if (kind === 'banco_madera') {
    // Detailed low-poly wooden stool / bench (seat top at y = 0.58m for clean IK seating)
    const own: THREE.Material[] = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    const oakMat = new THREE.MeshStandardMaterial({
      color: 0xa67449,
      roughness: 0.62,
      metalness: 0.04,
      flatShading: true,
    });
    const oakDarkMat = new THREE.MeshStandardMaterial({
      color: 0x7e5432,
      roughness: 0.72,
      metalness: 0.04,
      flatShading: true,
    });
    own.push(oakMat, oakDarkMat);
    group.userData.ownedMaterials = own;

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.06, 10), oakMat);
    seat.position.y = 0.55;
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 8), oakDarkMat);
    apron.position.y = 0.5;
    group.add(seat, apron);

    const legGeo = new THREE.BoxGeometry(0.052, 0.54, 0.052);
    for (const [lx, lz, rx, rz] of [
      [-0.14, -0.14, 0.07, -0.07],
      [0.14, -0.14, 0.07, 0.07],
      [-0.14, 0.14, -0.07, -0.07],
      [0.14, 0.14, -0.07, 0.07],
    ]) {
      const leg = new THREE.Mesh(legGeo, oakDarkMat);
      leg.position.set(lx, 0.27, lz);
      leg.rotation.set(rx, 0, rz);
      group.add(leg);
    }
    const rung1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.032), oakMat);
    rung1.position.set(0, 0.19, -0.14);
    const rung2 = rung1.clone();
    rung2.position.z = 0.14;
    const rung3 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.3), oakMat);
    rung3.position.set(-0.14, 0.19, 0);
    const rung4 = rung3.clone();
    rung4.position.x = 0.14;
    group.add(rung1, rung2, rung3, rung4);
    addContactShadow(group, 0.34, mats);
  } else if (kind === 'plato_sushi') {
    // Glossy white glass plate with 5 detailed maki/nigiri sushi pieces
    const own: THREE.Material[] = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    const glassPlateMat = new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.94,
    });
    const noriMat = new THREE.MeshStandardMaterial({
      color: 0x18261e,
      roughness: 0.78,
      metalness: 0.04,
      flatShading: true,
    });
    const riceMat = new THREE.MeshStandardMaterial({
      color: 0xf7f5ee,
      roughness: 0.85,
      metalness: 0.01,
    });
    const salmonMat = new THREE.MeshStandardMaterial({
      color: 0xeb6e44,
      roughness: 0.32,
      metalness: 0.04,
    });
    const avocadoMat = new THREE.MeshStandardMaterial({
      color: 0x6ea84f,
      roughness: 0.55,
      metalness: 0.02,
    });
    own.push(glassPlateMat, noriMat, riceMat, salmonMat, avocadoMat);
    group.userData.ownedMaterials = own;

    const plateBase = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.025, 16), glassPlateMat);
    plateBase.position.y = 0.014;
    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.012, 8, 20), glassPlateMat);
    plateRim.rotation.x = Math.PI / 2;
    plateRim.position.y = 0.026;
    group.add(plateBase, plateRim);

    const rolls: Array<[number, number]> = [
      [-0.085, -0.04], [0, -0.055], [0.085, -0.04], [-0.045, 0.055], [0.05, 0.055],
    ];
    for (const [rx, rz] of rolls) {
      const nori = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.044, 10), noriMat);
      nori.position.set(rx, 0.046, rz);
      const rice = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.048, 10), riceMat);
      rice.position.set(rx, 0.047, rz);
      const salmon = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.052, 8), salmonMat);
      salmon.position.set(rx - 0.005, 0.048, rz);
      const avo = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.051, 7), avocadoMat);
      avo.position.set(rx + 0.009, 0.048, rz + 0.004);
      group.add(nori, rice, salmon, avo);
    }
  } else if (kind === 'plato_sushi_pan') {
    // White glass plate with sushi wrapped in golden baked bread ("sushi envuelto en pan para hornear")
    const own: THREE.Material[] = (group.userData.ownedMaterials as THREE.Material[] | undefined) ?? [];
    const glassPlateMat = new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.94,
    });
    const breadCrustMat = new THREE.MeshStandardMaterial({
      color: 0xd99442,
      roughness: 0.62,
      metalness: 0.03,
      flatShading: true,
    });
    const breadGlazeMat = new THREE.MeshStandardMaterial({
      color: 0xba6f24,
      roughness: 0.45,
      metalness: 0.06,
      flatShading: true,
    });
    const noriMat = new THREE.MeshStandardMaterial({
      color: 0x1c2b21,
      roughness: 0.8,
    });
    const salmonMat = new THREE.MeshStandardMaterial({
      color: 0xe87042,
      roughness: 0.35,
    });
    own.push(glassPlateMat, breadCrustMat, breadGlazeMat, noriMat, salmonMat);
    group.userData.ownedMaterials = own;

    const plateBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.025, 16), glassPlateMat);
    plateBase.position.y = 0.014;
    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.012, 8, 20), glassPlateMat);
    plateRim.rotation.x = Math.PI / 2;
    plateRim.position.y = 0.026;
    group.add(plateBase, plateRim);

    // Two golden baked bread-wrapped sushi parcels with scored crust & visible sushi ends
    for (const rz of [-0.055, 0.055]) {
      const loaf = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.24, 9), breadCrustMat);
      loaf.rotation.z = Math.PI / 2;
      loaf.scale.set(1, 1, 0.85);
      loaf.position.set(0, 0.064, rz);
      const score1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.078), breadGlazeMat);
      score1.position.set(-0.05, 0.11, rz);
      score1.rotation.y = 0.35;
      const score2 = score1.clone();
      score2.position.x = 0.04;
      const endL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.015, 8), noriMat);
      endL.rotation.z = Math.PI / 2;
      endL.position.set(-0.122, 0.064, rz);
      const endR = endL.clone();
      endR.position.x = 0.122;
      const fillL = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 7), salmonMat);
      fillL.rotation.z = Math.PI / 2;
      fillL.position.set(-0.124, 0.064, rz);
      const fillR = fillL.clone();
      fillR.position.x = 0.124;
      group.add(loaf, score1, score2, endL, endR, fillL, fillR);
    }
  } else {
    // portal
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 1.6), mats.stoneTrim);
    step.position.y = 0.175;
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.1, 0.85), pickPrimary(mats.stoneDark));
    jambL.position.set(-1.65, 2.25, 0);
    const jambR = jambL.clone();
    jambR.position.set(1.65, 2.25, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.14, 10, 28), mats.metalBronze);
    ring.position.set(0, 2.45, 0);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.05, 8, 24), mats.emissiveEmerald);
    innerRing.position.set(0, 2.45, 0);
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), mats.portalVeil);
    veil.position.set(0, 2.45, 0);
    veil.userData.portalVeil = true;
    const crownStone = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mats.emissiveViolet);
    crownStone.position.set(0, 4.45, 0);
    crownStone.userData.floatAccent = true;
    group.add(step, jambL, jambR, ring, innerRing, veil, crownStone);
    addContactShadow(group, 2.5, mats);
  }

  group.traverse((child) => {
    if (
      child instanceof THREE.Mesh &&
      child.material !== mats.contactShadow &&
      child.material !== mats.portalVeil &&
      child.material !== mats.waterSurface
    ) {
      child.castShadow = castShadow;
      child.receiveShadow = true;
    }
  });

  return group;
}

/**
 * Cleanly disposes any cloned geometries or custom override materials attached to a built object group.
 */
export function disposeProceduralObjectGroup(group: THREE.Object3D): void {
  const owned = group.userData.ownedMaterials as THREE.Material[] | undefined;
  if (owned) {
    for (const mat of owned) mat.dispose();
  }
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
}

/**
 * Stylized low-poly Dream Walker avatar visible in 3rd-person camera mode.
 * Bottom-center grounded at y = 0.
 */
export function buildDreamWalkerAvatar(mats: SharedMaterialSet, castShadow: boolean): THREE.Group {
  const avatar = new THREE.Group();

  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.32, 8), mats.avatarCloak);
  cloak.position.y = 0.72;
  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.24, 8), mats.metalBronze);
  shoulders.position.y = 1.28;
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mats.stoneTrim);
  head.position.y = 1.62;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 18), mats.emissiveEmerald);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 1.94;
  halo.userData.floatAccent = true;

  avatar.add(cloak, shoulders, head, halo);
  addContactShadow(avatar, 0.65, mats);

  avatar.traverse((child) => {
    if (child instanceof THREE.Mesh && child.material !== mats.contactShadow) {
      child.castShadow = castShadow;
      child.receiveShadow = true;
    }
  });

  return avatar;
}
