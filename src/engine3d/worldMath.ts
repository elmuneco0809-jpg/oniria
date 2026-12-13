import type {
  DirectorCameraBookmark,
  EditableObjectKind,
  ExplorerBiome,
  ExplorerPlacedObject,
  SurfaceMaterialType,
  TerrainProfile,
} from '../types/oniria';
import { DEFAULT_TERRAIN_PROFILE } from './dreamWorldValidator';

export interface Vec2 {
  x: number;
  z: number;
}

export interface CylinderObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export const WORLD_PLAYABLE_RADIUS = 46;
export const WATER_LEVEL = -0.35;

/**
 * Deterministic terrain height function shared by terrain mesh, prop grounding,
 * collision math, and unit tests. Keeps central spawn plaza flat and honors
 * configurable TerrainProfile roughness & hill scale.
 */
export function groundHeightAt(
  x: number,
  z: number,
  biome: ExplorerBiome,
  terrain?: TerrainProfile
): number {
  const t = terrain ?? DEFAULT_TERRAIN_PROFILE;
  const dist = Math.hypot(x, z);
  const plazaFlat = Math.max(0, Math.min(1, (dist - 8) / 14));
  const freq = Math.max(0.4, Math.min(2.0, t.hillScale));
  const amp = Math.max(0, Math.min(2.0, t.roughness));

  let h = 0;
  if (biome === 'santuario_niebla') {
    const hills =
      Math.sin(x * 0.08 * freq) * Math.cos(z * 0.08 * freq) * 1.15 * amp +
      Math.sin((x + z) * 0.045 * freq) * 0.65 * amp;
    const basinRim = dist > 36 ? Math.pow((dist - 36) / 12, 1.8) * 2.4 : 0;
    h = hills * plazaFlat + basinRim;
  } else if (biome === 'lago_esmeralda') {
    const shoreWave =
      (Math.sin(x * 0.09 * freq) * 0.45 + Math.cos(z * 0.09 * freq) * 0.45) * amp;
    const islandDrop =
      dist > 16 && dist < 34 ? -0.78 * Math.sin(((dist - 16) / 18) * Math.PI) : 0;
    const outerCliff = dist > 38 ? (dist - 38) * 0.35 : 0;
    h = shoreWave * plazaFlat + islandDrop + outerCliff;
  } else {
    // ciudad_arcos: stepped architectural terraces
    const terrace =
      Math.round((Math.sin(x * 0.06 * freq) + Math.cos(z * 0.06 * freq)) * 1.5) * 0.45 * amp;
    const rim = dist > 38 ? (dist - 38) * 0.3 : 0;
    h = terrace * plazaFlat + rim;
  }

  return Number(h.toFixed(4));
}

export function getObstacleRadiusForKind(kind: EditableObjectKind, scale: number): number {
  const base: Record<EditableObjectKind, number> = {
    arco: 0.9,
    pabellon: 2.8,
    arbol: 0.75,
    monolito: 1.0,
    linterna: 0.45,
    portal: 0.65,
    casa_rural: 3.1,
    casa_urbana: 3.4,
    corredor: 0.5, // Walkable interior; handled via side columns
    patio: 0.4, // Walkable courtyard; handled via outer walls
    habitacion: 0.4, // Walkable interior; handled via 3 walls
    cocina: 0.4, // Walkable interior; counters along rear
    escalera: 0, // Walkable ramp!
    puerta: 0.5, // Handled via jambs + conditional closed leaf
    ventana: 1.2,
    edificio_abandonado: 3.6,
    construccion_incompleta: 2.9,
    arbol_frondoso: 0.9,
    arbusto: 0.65,
    pasto: 0, // Walk-through ground foliage
    montana: 5.5,
    rio: 0, // Walkable shallow dream water
    lago: 0, // Walkable shallow dream water
    silla: 0.55,
    mesa: 1.1,
    cama: 1.45,
    mueble: 1.0,
    vehiculo: 2.1,
    lampara: 0.45,
    electrodomestico: 0.75,
    cerca: 0.5, // Handled via linear fence posts
    personaje: 0.55,
    animal: 0.6,
    restaurante_interior: 0, // Walkable interior room; bounded by outer wall colliders
    mostrador: 0.65,
    banco_madera: 0.42,
    plato_sushi: 0,
    plato_sushi_pan: 0,
  };
  return (base[kind] ?? 0.8) * scale;
}

/**
 * Expands placed objects into accurate physical colliders:
 * - Archways & portals leave center walkways open.
 * - Functional hinged doors (`puerta`) block the center ONLY when closed (`!isOpen`) and let the player pass when open.
 * - Walkable structures (`escalera`, `patio`, `corredor`, `habitacion`, `cocina`, `pasto`, `rio`, `lago`) avoid blocking walkable paths.
 */
export function buildCollidersFromObjects(objects: ExplorerPlacedObject[]): CylinderObstacle[] {
  const colliders: CylinderObstacle[] = [];

  for (const obj of objects) {
    const s = obj.scale;
    const cos = Math.cos(obj.rotationY);
    const sin = Math.sin(obj.rotationY);

    if (
      obj.kind === 'pasto' ||
      obj.kind === 'rio' ||
      obj.kind === 'lago' ||
      obj.kind === 'escalera' ||
      obj.kind === 'plato_sushi' ||
      obj.kind === 'plato_sushi_pan'
    ) {
      // Walkable or pass-through surfaces / tabletop props
      continue;
    }

    if (obj.kind === 'arco') {
      const halfSpan = 2.15 * s;
      colliders.push(
        { id: `${obj.id}_left`, x: obj.x - cos * halfSpan, z: obj.z + sin * halfSpan, radius: 0.65 * s },
        { id: `${obj.id}_right`, x: obj.x + cos * halfSpan, z: obj.z - sin * halfSpan, radius: 0.65 * s }
      );
    } else if (obj.kind === 'portal') {
      const halfSpan = 1.65 * s;
      colliders.push(
        { id: `${obj.id}_jambL`, x: obj.x - cos * halfSpan, z: obj.z + sin * halfSpan, radius: 0.45 * s },
        { id: `${obj.id}_jambR`, x: obj.x + cos * halfSpan, z: obj.z - sin * halfSpan, radius: 0.45 * s }
      );
    } else if (obj.kind === 'puerta') {
      const halfSpan = 1.1 * s;
      colliders.push(
        { id: `${obj.id}_jambL`, x: obj.x - cos * halfSpan, z: obj.z + sin * halfSpan, radius: 0.28 * s },
        { id: `${obj.id}_jambR`, x: obj.x + cos * halfSpan, z: obj.z - sin * halfSpan, radius: 0.28 * s }
      );
      if (!obj.isOpen) {
        // Closed door blocks passage cleanly through the middle
        colliders.push({
          id: `${obj.id}_leaf`,
          x: obj.x,
          z: obj.z,
          radius: 0.72 * s,
        });
      }
    } else if (obj.kind === 'corredor') {
      // Two rows of side pillars leaving a wide walkable corridor down the Z axis
      for (const side of [-1, 1]) {
        for (const dz of [-3.2, 0, 3.2]) {
          const lx = side * 2.4 * s;
          const lz = dz * s;
          colliders.push({
            id: `${obj.id}_col_${side}_${dz}`,
            x: obj.x + lx * cos + lz * sin,
            z: obj.z - lx * sin + lz * cos,
            radius: 0.42 * s,
          });
        }
      }
    } else if (obj.kind === 'patio') {
      // Four corner piers leaving wide open entries on all sides
      for (const sx of [-3.4, 3.4]) {
        for (const sz of [-3.4, 3.4]) {
          const lx = sx * s;
          const lz = sz * s;
          colliders.push({
            id: `${obj.id}_pier_${sx}_${sz}`,
            x: obj.x + lx * cos + lz * sin,
            z: obj.z - lx * sin + lz * cos,
            radius: 0.55 * s,
          });
        }
      }
    } else if (obj.kind === 'habitacion' || obj.kind === 'cocina') {
      // Back & side wall anchor points; front (+Z local) stays completely open to walk inside
      const wallPts: Array<[number, number]> = [
        [-2.8, -2.8],
        [0, -2.8],
        [2.8, -2.8],
        [-2.8, 0],
        [2.8, 0],
      ];
      for (let i = 0; i < wallPts.length; i++) {
        const lx = wallPts[i][0] * s;
        const lz = wallPts[i][1] * s;
        colliders.push({
          id: `${obj.id}_wall_${i}`,
          x: obj.x + lx * cos + lz * sin,
          z: obj.z - lx * sin + lz * cos,
          radius: 0.65 * s,
        });
      }
    } else if (obj.kind === 'restaurante_interior') {
      // Walkable interior room (9m wide x 8m deep); bound outer walls leaving doorway at back-right open
      const wallPts: Array<[number, number]> = [
        [-4.5, -3.8], [-2.5, -3.8], [-0.5, -3.8], [3.6, -3.8],
        [-4.5, -2.0], [-4.5, 0], [-4.5, 2.0], [-4.5, 3.8],
        [4.5, -2.0], [4.5, 0], [4.5, 2.0], [4.5, 3.8],
        [-2.5, 4.1], [0, 4.1], [2.5, 4.1],
      ];
      for (let i = 0; i < wallPts.length; i++) {
        const lx = wallPts[i][0] * s;
        const lz = wallPts[i][1] * s;
        colliders.push({
          id: `${obj.id}_rwall_${i}`,
          x: obj.x + lx * cos + lz * sin,
          z: obj.z - lx * sin + lz * cos,
          radius: 0.55 * s,
        });
      }
    } else if (obj.kind === 'mostrador') {
      for (const lx of [-1.6, -0.55, 0.55, 1.6]) {
        const px = lx * s;
        colliders.push({
          id: `${obj.id}_cnt_${lx}`,
          x: obj.x + px * cos,
          z: obj.z - px * sin,
          radius: 0.52 * s,
        });
      }
    } else if (obj.kind === 'cerca') {
      for (const lx of [-1.8, 0, 1.8]) {
        const px = lx * s;
        colliders.push({
          id: `${obj.id}_post_${lx}`,
          x: obj.x + px * cos,
          z: obj.z - px * sin,
          radius: 0.35 * s,
        });
      }
    } else {
      const r = getObstacleRadiusForKind(obj.kind, s);
      if (r > 0) {
        colliders.push({
          id: obj.id,
          x: obj.x,
          z: obj.z,
          radius: r,
        });
      }
    }
  }
  return colliders;
}

/**
 * Computes the walkable support elevation and acoustic surface material at (x, z),
 * including smooth stair-climbing elevation on `escalera` objects and water/wood floor detection.
 */
export function getSupportElevationAt(
  x: number,
  z: number,
  biome: ExplorerBiome,
  objects: ExplorerPlacedObject[],
  terrain?: TerrainProfile
): { elevation: number; surface: SurfaceMaterialType; onStairs: boolean } {
  const t = terrain ?? DEFAULT_TERRAIN_PROFILE;
  const baseGround = groundHeightAt(x, z, biome, t);
  let elevation = baseGround;
  let surface: SurfaceMaterialType =
    baseGround <= t.waterLevel + 0.08 ? 'water' : t.surfaceType;
  let onStairs = false;

  if (elevation < t.waterLevel + 0.06) {
    elevation = t.waterLevel + 0.06;
    surface = 'water';
  }

  for (const obj of objects) {
    const s = obj.scale;
    const dx = x - obj.x;
    const dz = z - obj.z;
    // Transform world delta into object local space (inverse rotationY)
    const cos = Math.cos(-obj.rotationY);
    const sin = Math.sin(-obj.rotationY);
    const lx = dx * cos + dz * sin;
    const lz = -dx * sin + dz * cos;
    const objBaseY = groundHeightAt(obj.x, obj.z, biome, t) + (obj.y ?? 0);

    if (obj.kind === 'escalera') {
      // Stair footprint: width 2.6*s (X in [-1.3s, 1.3s]), depth 4.6*s (Z in [-2.3s, 2.3s])
      // Steps rise from +2.3s (bottom, y=0) to -2.3s (top, y=2.6*s)
      const halfW = 1.4 * s;
      const halfD = 2.4 * s;
      if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfD) {
        const progress = Math.max(0, Math.min(1, (halfD - lz) / (halfD * 2)));
        const stairY = objBaseY + progress * 2.6 * s;
        if (stairY >= elevation - 0.1) {
          elevation = stairY;
          surface = obj.materialPreset === 'madera' ? 'wood' : 'stone';
          onStairs = true;
        }
      }
    } else if (obj.kind === 'habitacion' || obj.kind === 'cocina') {
      const half = 3.0 * s;
      if (Math.abs(lx) <= half && Math.abs(lz) <= half) {
        const floorY = objBaseY + 0.14 * s;
        if (floorY > elevation) {
          elevation = floorY;
          surface = obj.kind === 'cocina' ? 'stone' : 'wood';
        }
      }
    } else if (obj.kind === 'corredor') {
      if (Math.abs(lx) <= 2.4 * s && Math.abs(lz) <= 4.2 * s) {
        const floorY = objBaseY + 0.12 * s;
        if (floorY > elevation) {
          elevation = floorY;
          surface = 'stone';
        }
      }
    } else if (obj.kind === 'patio') {
      if (Math.abs(lx) <= 3.6 * s && Math.abs(lz) <= 3.6 * s) {
        const floorY = objBaseY + 0.1 * s;
        if (floorY > elevation) {
          elevation = floorY;
          surface = 'stone';
        }
      }
    } else if (obj.kind === 'rio') {
      if (Math.abs(lx) <= 2.4 * s && Math.abs(lz) <= 6.2 * s) {
        surface = 'water';
      }
    } else if (obj.kind === 'lago') {
      if (Math.hypot(lx, lz) <= 5.2 * s) {
        surface = 'water';
      }
    } else if (obj.kind === 'pasto') {
      if (Math.hypot(lx, lz) <= 2.2 * s && surface !== 'water') {
        surface = 'grass';
      }
    }
  }

  return { elevation: Number(elevation.toFixed(4)), surface, onStairs };
}

/**
 * Pure vertical physics step supporting normal jump, reduced dream gravity, and soft floating.
 */
export function stepVerticalPhysics(params: {
  y: number;
  vy: number;
  supportY: number;
  jumpRequested: boolean;
  reducedGravity: boolean;
  floating: boolean;
  dt: number;
}): { y: number; vy: number; grounded: boolean } {
  const { supportY, jumpRequested, reducedGravity, floating, dt } = params;
  let y = params.y;
  let vy = params.vy;
  const groundedBefore = y <= supportY + 0.08 && vy <= 0.05;

  if (jumpRequested && groundedBefore) {
    vy = reducedGravity ? 7.8 : 6.8;
  }

  const gravity = reducedGravity ? 6.4 : 18.5;
  vy -= gravity * dt;

  // Soft dream floating cushions fall velocity
  if (floating && vy < -1.8) {
    vy = -1.8;
  }

  y += vy * dt;

  let grounded = false;
  if (y <= supportY) {
    y = supportY;
    vy = 0;
    grounded = true;
  }

  return { y: Number(y.toFixed(4)), vy: Number(vy.toFixed(4)), grounded };
}

/**
 * Finds the nearest interactive door (`puerta`) within interaction range.
 */
export function findNearbyDoor(
  pos: Vec2,
  objects: ExplorerPlacedObject[],
  maxDist = 3.2
): ExplorerPlacedObject | null {
  let nearest: ExplorerPlacedObject | null = null;
  let bestDist = maxDist;
  for (const obj of objects) {
    if (obj.kind !== 'puerta') continue;
    const d = Math.hypot(pos.x - obj.x, pos.z - obj.z);
    if (d <= bestDist * Math.max(1, obj.scale)) {
      bestDist = d;
      nearest = obj;
    }
  }
  return nearest;
}

/**
 * Evaluates a smooth looping cinematic camera tour across saved bookmarks (0 <= t <= 1).
 */
export function evaluateCameraPath(
  bookmarks: DirectorCameraBookmark[],
  t: number
): { x: number; y: number; z: number; yaw: number; pitch: number; fov: number } | null {
  if (bookmarks.length === 0) return null;
  if (bookmarks.length === 1) {
    const b = bookmarks[0];
    return { x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, fov: b.fov };
  }
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * (bookmarks.length - 1);
  const idx = Math.min(bookmarks.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  // Smoothstep easing for cinematic camera moves
  const s = localT * localT * (3 - 2 * localT);
  const a = bookmarks[idx];
  const b = bookmarks[idx + 1];

  // Shortest-angle yaw interpolation
  let dyaw = b.yaw - a.yaw;
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;

  return {
    x: a.x + (b.x - a.x) * s,
    y: a.y + (b.y - a.y) * s,
    z: a.z + (b.z - a.z) * s,
    yaw: a.yaw + dyaw * s,
    pitch: a.pitch + (b.pitch - a.pitch) * s,
    fov: a.fov + (b.fov - a.fov) * s,
  };
}

/**
 * Resolves 2D circle-vs-circle collisions with smooth sliding and world perimeter clamping.
 */
export function resolvePlayerMovement(
  desired: Vec2,
  playerRadius: number,
  obstacles: CylinderObstacle[],
  worldRadius = WORLD_PLAYABLE_RADIUS
): { x: number; z: number; collided: boolean } {
  let x = desired.x;
  let z = desired.z;
  let collided = false;

  for (let pass = 0; pass < 2; pass++) {
    for (const obs of obstacles) {
      const dx = x - obs.x;
      const dz = z - obs.z;
      const distSq = dx * dx + dz * dz;
      const minDist = playerRadius + obs.radius;
      if (distSq < minDist * minDist) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = minDist - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          x += minDist;
        }
      }
    }
  }

  const distFromOrigin = Math.hypot(x, z);
  const maxR = worldRadius - playerRadius;
  if (distFromOrigin > maxR && distFromOrigin > 0.0001) {
    collided = true;
    const scale = maxR / distFromOrigin;
    x *= scale;
    z *= scale;
  }

  return { x, z, collided };
}

/**
 * Checks whether the player entered an active dream portal zone.
 */
export function checkPortalTrigger(
  pos: Vec2,
  objects: ExplorerPlacedObject[],
  triggerRadius = 1.45
): ExplorerPlacedObject | null {
  for (const obj of objects) {
    if (obj.kind !== 'portal' || (!obj.targetBiome && !obj.targetSceneId)) continue;
    const d = Math.hypot(pos.x - obj.x, pos.z - obj.z);
    if (d <= triggerRadius * obj.scale) {
      return obj;
    }
  }
  return null;
}

/**
 * Default handcrafted architectural layout for each dream realm.
 * Player spawns at (0, 12) facing -Z toward the central landmark archway & sanctuary.
 */
export function getDefaultBiomeObjects(biome: ExplorerBiome): ExplorerPlacedObject[] {
  if (biome === 'santuario_niebla') {
    return [
      { id: 'sn_arch_1', kind: 'arco', label: 'Arco del Umbral', x: 0, z: 2, rotationY: 0, scale: 1.25, origin: 'recalled' },
      { id: 'sn_pav_1', kind: 'pabellon', label: 'Pabellón Central', x: 0, z: -11, rotationY: 0, scale: 1.1, origin: 'recalled' },
      { id: 'sn_stair_1', kind: 'escalera', label: 'Escalinata del Mirador', x: -6.5, z: 2.5, rotationY: 0, scale: 1.0, origin: 'completed' },
      { id: 'sn_door_1', kind: 'puerta', label: 'Puerta del Umbral', x: 6.5, z: 2.5, rotationY: 0, scale: 1.05, isOpen: false, origin: 'recalled' },
      { id: 'sn_mono_1', kind: 'monolito', label: 'Monolito Oeste', x: -10.5, z: -4, rotationY: 0.4, scale: 1.05, origin: 'completed' },
      { id: 'sn_mono_2', kind: 'monolito', label: 'Monolito Este', x: 10.5, z: -4, rotationY: -0.4, scale: 1.05, origin: 'completed' },
      { id: 'sn_lant_1', kind: 'linterna', label: 'Linterna de Senda I', x: -4.2, z: 6.5, rotationY: 0, scale: 1, origin: 'completed' },
      { id: 'sn_lant_2', kind: 'linterna', label: 'Linterna de Senda II', x: 4.2, z: 6.5, rotationY: 0, scale: 1, origin: 'completed' },
      { id: 'sn_tree_1', kind: 'arbol', label: 'Ciprés de Niebla I', x: -12, z: 5, rotationY: 0.7, scale: 1.15, origin: 'completed' },
      { id: 'sn_tree_2', kind: 'arbol_frondoso', label: 'Árbol Nocturno II', x: 12.5, z: 4, rotationY: 1.8, scale: 1.05, origin: 'completed' },
      {
        id: 'sn_portal_lake',
        kind: 'portal',
        label: 'Portal al Lago Esmeralda',
        x: -10,
        z: -13,
        rotationY: 0.55,
        scale: 1,
        targetBiome: 'lago_esmeralda',
        origin: 'completed',
      },
      {
        id: 'sn_portal_city',
        kind: 'portal',
        label: 'Portal a Ciudad de Arcos',
        x: 10,
        z: -13,
        rotationY: -0.55,
        scale: 1,
        targetBiome: 'ciudad_arcos',
        origin: 'completed',
      },
    ];
  }

  if (biome === 'lago_esmeralda') {
    return [
      { id: 'le_arch_1', kind: 'arco', label: 'Arco de la Orilla', x: 0, z: -3, rotationY: 0, scale: 1.15, origin: 'recalled' },
      { id: 'le_house_1', kind: 'casa_rural', label: 'Casa de la Ribera', x: -10, z: 2, rotationY: 0.65, scale: 1.0, origin: 'recalled' },
      { id: 'le_mono_1', kind: 'monolito', label: 'Obelisco del Agua', x: 0, z: -15, rotationY: 0.2, scale: 1.35, origin: 'completed' },
      { id: 'le_lant_1', kind: 'linterna', label: 'Faro del Muelle I', x: -3.8, z: 3, rotationY: 0, scale: 1, origin: 'completed' },
      { id: 'le_lant_2', kind: 'linterna', label: 'Faro del Muelle II', x: 3.8, z: 3, rotationY: 0, scale: 1, origin: 'completed' },
      { id: 'le_tree_1', kind: 'arbol_frondoso', label: 'Sauce Nocturno I', x: -9, z: -6, rotationY: 1.1, scale: 1.2, origin: 'completed' },
      { id: 'le_tree_2', kind: 'arbol', label: 'Sauce Nocturno II', x: 9.5, z: -5, rotationY: 2.3, scale: 1.1, origin: 'completed' },
      {
        id: 'le_portal_sanc',
        kind: 'portal',
        label: 'Portal al Santuario de Niebla',
        x: -10,
        z: -12,
        rotationY: 0.6,
        scale: 1,
        targetBiome: 'santuario_niebla',
        origin: 'completed',
      },
      {
        id: 'le_portal_city',
        kind: 'portal',
        label: 'Portal a Ciudad de Arcos',
        x: 10,
        z: -12,
        rotationY: -0.6,
        scale: 1,
        targetBiome: 'ciudad_arcos',
        origin: 'completed',
      },
    ];
  }

  // ciudad_arcos
  return [
    { id: 'ca_arch_1', kind: 'arco', label: 'Gran Pórtico I', x: 0, z: 0, rotationY: 0, scale: 1.3, origin: 'recalled' },
    { id: 'ca_arch_2', kind: 'arco', label: 'Gran Pórtico II', x: 0, z: -11, rotationY: 0, scale: 1.3, origin: 'recalled' },
    { id: 'ca_urb_1', kind: 'casa_urbana', label: 'Edificio del Mirador', x: -13, z: -8, rotationY: 0.45, scale: 1.05, origin: 'recalled' },
    { id: 'ca_aband_1', kind: 'edificio_abandonado', label: 'Torre Inconclusa', x: 13, z: -8, rotationY: -0.45, scale: 1.0, origin: 'completed' },
    { id: 'ca_car_1', kind: 'vehiculo', label: 'Sedán Detenido', x: -6.5, z: 5, rotationY: 0.25, scale: 1.0, origin: 'recalled' },
    { id: 'ca_lant_1', kind: 'linterna', label: 'Linterna de Calzada I', x: -4.8, z: 5, rotationY: 0, scale: 1, origin: 'completed' },
    { id: 'ca_lant_2', kind: 'linterna', label: 'Linterna de Calzada II', x: 4.8, z: 5, rotationY: 0, scale: 1, origin: 'completed' },
    {
      id: 'ca_portal_sanc',
      kind: 'portal',
      label: 'Portal al Santuario de Niebla',
      x: 0,
      z: -24,
      rotationY: 0,
      scale: 1.1,
      targetBiome: 'santuario_niebla',
      origin: 'completed',
    },
  ];
}
