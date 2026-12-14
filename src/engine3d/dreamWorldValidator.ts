import type {
  CameraFramingPreset,
  DirectorCameraBookmark,
  DreamPhysicsConfig,
  DreamWeatherType,
  EditableObjectKind,
  ExplorerBiome,
  ExplorerLightingPreset,
  ExplorerPlacedObject,
  ExplorerSceneState,
  MaterialPresetId,
  PointOfInterest,
  SurfaceMaterialType,
  TerrainProfile,
  WorldElementOrigin,
} from '../types/oniria';

export const ALLOWED_BIOMES: ExplorerBiome[] = [
  'santuario_niebla',
  'lago_esmeralda',
  'ciudad_arcos',
];

export const ALLOWED_LIGHTING_PRESETS: ExplorerLightingPreset[] = [
  'medianoche_violeta',
  'alba_esmeralda',
  'eclipse_profundo',
  'atardecer_ambar',
  'niebla_lunar',
  'interior_brillante',
];

export const ALLOWED_WEATHER_TYPES: DreamWeatherType[] = [
  'despejado',
  'niebla_densa',
  'lluvia',
  'ceniza',
  'tormenta',
];

export const ALLOWED_SURFACES: SurfaceMaterialType[] = [
  'stone',
  'grass',
  'dirt',
  'wood',
  'water',
  'metal',
  'ceramic',
];

export const ALLOWED_MATERIAL_PRESETS: MaterialPresetId[] = [
  'piedra',
  'madera',
  'metal',
  'hormigon',
  'cristal',
  'vegetacion',
  'tela',
  'emisivo',
];

export const ALLOWED_OBJECT_KINDS: EditableObjectKind[] = [
  'arco',
  'pabellon',
  'arbol',
  'monolito',
  'linterna',
  'portal',
  'casa_rural',
  'casa_urbana',
  'corredor',
  'patio',
  'habitacion',
  'cocina',
  'escalera',
  'puerta',
  'ventana',
  'edificio_abandonado',
  'construccion_incompleta',
  'arbol_frondoso',
  'arbusto',
  'pasto',
  'montana',
  'rio',
  'lago',
  'silla',
  'mesa',
  'cama',
  'mueble',
  'vehiculo',
  'lampara',
  'electrodomestico',
  'cerca',
  'personaje',
  'animal',
  'restaurante_interior',
  'mostrador',
  'banco_madera',
  'plato_sushi',
  'plato_sushi_pan',
];

export const DEFAULT_TERRAIN_PROFILE: TerrainProfile = {
  roughness: 1.0,
  hillScale: 1.0,
  waterLevel: -0.35,
  surfaceType: 'stone',
};

export const DEFAULT_DREAM_PHYSICS: DreamPhysicsConfig = {
  reducedGravity: false,
  floating: false,
  scaleShifts: false,
  localizedFog: false,
  phasingObjects: false,
  flickeringLights: false,
  portalsEnabled: true,
  progressiveAtmosphere: false,
  visualDistortion: false,
};

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(3))));
}

function sanitizeText(value: unknown, fallback: string, maxLen = 120): string {
  if (typeof value !== 'string') return fallback;
  const clean = value.replace(/[<>]/g, '').trim();
  return clean ? clean.slice(0, maxLen) : fallback;
}

function sanitizeHexColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : undefined;
}

function normalizeObjectKind(rawKind: unknown): EditableObjectKind {
  if (typeof rawKind === 'string') {
    const k = rawKind.trim().toLowerCase() as EditableObjectKind;
    if (ALLOWED_OBJECT_KINDS.includes(k)) return k;
    // Graceful synonym mapping for imported / locally generated JSON
    if (k.includes('rural') || k.includes('cabana') || k.includes('cottage')) return 'casa_rural';
    if (k.includes('urbana') || k.includes('casa') || k.includes('house')) return 'casa_urbana';
    if (k.includes('corredor') || k.includes('pasillo') || k.includes('hall')) return 'corredor';
    if (k.includes('patio') || k.includes('courtyard')) return 'patio';
    if (k.includes('habitacion') || k.includes('cuarto') || k.includes('room')) return 'habitacion';
    if (k.includes('cocina') || k.includes('kitchen')) return 'cocina';
    if (k.includes('escalera') || k.includes('stair')) return 'escalera';
    if (k.includes('puerta') || k.includes('door')) return 'puerta';
    if (k.includes('ventana') || k.includes('window')) return 'ventana';
    if (k.includes('abandonad') || k.includes('ruina')) return 'edificio_abandonado';
    if (k.includes('incomplet') || k.includes('obra')) return 'construccion_incompleta';
    if (k.includes('frondoso') || k.includes('roble')) return 'arbol_frondoso';
    if (k.includes('arbol') || k.includes('tree')) return 'arbol';
    if (k.includes('arbusto') || k.includes('bush')) return 'arbusto';
    if (k.includes('pasto') || k.includes('hierba') || k.includes('grass')) return 'pasto';
    if (k.includes('montan') || k.includes('cerro')) return 'montana';
    if (k.includes('rio') || k.includes('river')) return 'rio';
    if (k.includes('lago') || k.includes('lake')) return 'lago';
    if (k.includes('silla') || k.includes('chair')) return 'silla';
    if (k.includes('mesa') || k.includes('table')) return 'mesa';
    if (k.includes('cama') || k.includes('bed')) return 'cama';
    if (k.includes('mueble') || k.includes('armario') || k.includes('estante')) return 'mueble';
    if (k.includes('vehiculo') || k.includes('auto') || k.includes('coche') || k.includes('car')) return 'vehiculo';
    if (k.includes('lampara') || k.includes('lamp')) return 'lampara';
    if (k.includes('electro') || k.includes('nevera') || k.includes('tele')) return 'electrodomestico';
    if (k.includes('cerca') || k.includes('valla') || k.includes('fence')) return 'cerca';
    if (k.includes('person') || k.includes('figura') || k.includes('human')) return 'personaje';
    if (k.includes('animal') || k.includes('perro') || k.includes('lobo') || k.includes('gato')) return 'animal';
    if (k.includes('portal')) return 'portal';
    if (k.includes('linterna') || k.includes('farol')) return 'linterna';
    if (k.includes('pabellon') || k.includes('templo')) return 'pabellon';
    if (k.includes('arco')) return 'arco';
  }
  return 'monolito';
}

export function sanitizePlacedObject(raw: unknown, idx: number): ExplorerPlacedObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const kind = normalizeObjectKind(o.kind);
  const origin: WorldElementOrigin = o.origin === 'completed' ? 'completed' : 'recalled';

  const id = sanitizeText(o.id, `obj_${Date.now().toString(36)}_${idx}`, 48);
  const label = sanitizeText(o.label, `${kind.replace(/_/g, ' ')} ${idx + 1}`, 64);

  const materialPreset =
    typeof o.materialPreset === 'string' &&
    ALLOWED_MATERIAL_PRESETS.includes(o.materialPreset as MaterialPresetId)
      ? (o.materialPreset as MaterialPresetId)
      : undefined;

  const targetBiome =
    typeof o.targetBiome === 'string' && ALLOWED_BIOMES.includes(o.targetBiome as ExplorerBiome)
      ? (o.targetBiome as ExplorerBiome)
      : kind === 'portal'
        ? 'santuario_niebla'
        : undefined;

  return {
    id,
    kind,
    label,
    x: clampNum(o.x, -40, 40, ((idx % 5) - 2) * 5),
    y: o.y !== undefined ? clampNum(o.y, -2, 16, 0) : 0,
    z: clampNum(o.z, -40, 40, -6 - Math.floor(idx / 5) * 6),
    rotationY: clampNum(o.rotationY, -Math.PI * 2, Math.PI * 2, 0),
    scale: clampNum(o.scale, 0.35, 3.2, 1),
    scaleX: o.scaleX !== undefined ? clampNum(o.scaleX, 0.35, 3.5, 1) : undefined,
    scaleY: o.scaleY !== undefined ? clampNum(o.scaleY, 0.35, 3.5, 1) : undefined,
    scaleZ: o.scaleZ !== undefined ? clampNum(o.scaleZ, 0.35, 3.5, 1) : undefined,
    materialPreset,
    colorHex: sanitizeHexColor(o.colorHex),
    roughness: o.roughness !== undefined ? clampNum(o.roughness, 0.05, 1, 0.72) : undefined,
    metalness: o.metalness !== undefined ? clampNum(o.metalness, 0, 1, 0.1) : undefined,
    origin,
    isOpen: Boolean(o.isOpen),
    floating: Boolean(o.floating),
    phasing: Boolean(o.phasing),
    flickering: Boolean(o.flickering),
    targetBiome,
    targetSceneId: typeof o.targetSceneId === 'string' ? sanitizeText(o.targetSceneId, '', 64) || undefined : undefined,
    characterMeta:
      kind === 'personaje' || kind === 'animal'
        ? (() => {
            const cm = (o.characterMeta && typeof o.characterMeta === 'object'
              ? o.characterMeta
              : {}) as Record<string, unknown>;
            return {
              role: sanitizeText(cm.role, label, 48),
              stance:
                cm.stance === 'seated' || cm.stance === 'walking' || cm.stance === 'idle'
                  ? cm.stance
                  : 'idle',
              animationTrack: sanitizeText(cm.animationTrack, 'living_dreams_v04', 48),
              linkedMemoryId:
                typeof cm.linkedMemoryId === 'string'
                  ? sanitizeText(cm.linkedMemoryId, '', 64) || undefined
                  : undefined,
              humanProfile:
                kind === 'personaje' && cm.humanProfile && typeof cm.humanProfile === 'object'
                  ? (cm.humanProfile as ExplorerPlacedObject['characterMeta'] extends infer T
                      ? T extends { humanProfile?: infer H }
                        ? H
                        : never
                      : never)
                  : undefined,
              animation:
                kind === 'personaje' && typeof cm.animation === 'string'
                  ? (sanitizeText(cm.animation, 'respirar', 24) as NonNullable<
                      ExplorerPlacedObject['characterMeta']
                    >['animation'])
                  : undefined,
              animalProfile:
                kind === 'animal' && cm.animalProfile && typeof cm.animalProfile === 'object'
                  ? (cm.animalProfile as NonNullable<
                      ExplorerPlacedObject['characterMeta']
                    >['animalProfile'])
                  : undefined,
              animalBehavior:
                kind === 'animal' && typeof cm.animalBehavior === 'string'
                  ? (sanitizeText(cm.animalBehavior, 'observar', 24) as NonNullable<
                      ExplorerPlacedObject['characterMeta']
                    >['animalBehavior'])
                  : undefined,
              voiceIdentity:
                cm.voiceIdentity && typeof cm.voiceIdentity === 'object'
                  ? (cm.voiceIdentity as NonNullable<
                      ExplorerPlacedObject['characterMeta']
                    >['voiceIdentity'])
                  : undefined,
            };
          })()
        : undefined,
  };
}

/**
 * Strictly validates and sanitizes a JSON Dream-to-World payload from ONIRIA Local Intelligence or a user-imported JSON file
 * into an ExplorerSceneState that Three.js can interpret safely without executing arbitrary code.
 */
export function validateAndSanitizeDreamWorld(
  raw: unknown,
  options?: { dreamId?: string; fallbackName?: string; provenance?: 'confirmed_memory' | 'ai_inference' | 'fictional' }
): { valid: boolean; error?: string; scene?: ExplorerSceneState } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'El escenario JSON no contiene un objeto válido.' };
  }
  const obj = raw as Record<string, unknown>;

  const rawObjects = Array.isArray(obj.objects) ? obj.objects : [];
  const objects: ExplorerPlacedObject[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < Math.min(rawObjects.length, 64); i++) {
    const parsed = sanitizePlacedObject(rawObjects[i], i);
    if (parsed) {
      let uniqueId = parsed.id;
      while (seenIds.has(uniqueId)) {
        uniqueId = `${parsed.id}_${i}`;
      }
      seenIds.add(uniqueId);
      objects.push({ ...parsed, id: uniqueId });
    }
  }

  if (objects.length === 0) {
    return {
      valid: false,
      error: 'El escenario JSON no contiene elementos 3D reconocibles para construir.',
    };
  }

  const biome: ExplorerBiome =
    typeof obj.biome === 'string' && ALLOWED_BIOMES.includes(obj.biome as ExplorerBiome)
      ? (obj.biome as ExplorerBiome)
      : 'santuario_niebla';

  const lightingPreset: ExplorerLightingPreset =
    typeof obj.lightingPreset === 'string' &&
    ALLOWED_LIGHTING_PRESETS.includes(obj.lightingPreset as ExplorerLightingPreset)
      ? (obj.lightingPreset as ExplorerLightingPreset)
      : 'medianoche_violeta';

  const weather: DreamWeatherType =
    typeof obj.weather === 'string' && ALLOWED_WEATHER_TYPES.includes(obj.weather as DreamWeatherType)
      ? (obj.weather as DreamWeatherType)
      : 'despejado';

  const rawTerrain = (obj.terrain && typeof obj.terrain === 'object' ? obj.terrain : {}) as Record<string, unknown>;
  const terrain: TerrainProfile = {
    roughness: clampNum(rawTerrain.roughness, 0, 2, DEFAULT_TERRAIN_PROFILE.roughness),
    hillScale: clampNum(rawTerrain.hillScale, 0.4, 2, DEFAULT_TERRAIN_PROFILE.hillScale),
    waterLevel: clampNum(rawTerrain.waterLevel, -1.8, 1.2, DEFAULT_TERRAIN_PROFILE.waterLevel),
    surfaceType:
      typeof rawTerrain.surfaceType === 'string' &&
      ALLOWED_SURFACES.includes(rawTerrain.surfaceType as SurfaceMaterialType)
        ? (rawTerrain.surfaceType as SurfaceMaterialType)
        : DEFAULT_TERRAIN_PROFILE.surfaceType,
  };

  const rawPhysics = (obj.physics && typeof obj.physics === 'object' ? obj.physics : {}) as Record<string, unknown>;
  const physics: DreamPhysicsConfig = {
    reducedGravity: Boolean(rawPhysics.reducedGravity),
    floating: Boolean(rawPhysics.floating),
    scaleShifts: Boolean(rawPhysics.scaleShifts),
    localizedFog: Boolean(rawPhysics.localizedFog),
    phasingObjects: Boolean(rawPhysics.phasingObjects),
    flickeringLights: Boolean(rawPhysics.flickeringLights),
    portalsEnabled: rawPhysics.portalsEnabled !== false,
    progressiveAtmosphere: Boolean(rawPhysics.progressiveAtmosphere),
    visualDistortion: Boolean(rawPhysics.visualDistortion),
  };

  const rawPois = Array.isArray(obj.pointsOfInterest) ? obj.pointsOfInterest : [];
  const pointsOfInterest: PointOfInterest[] = rawPois.slice(0, 16).map((p, idx) => {
    const rec = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
    return {
      id: sanitizeText(rec.id, `poi_${idx + 1}`, 48),
      name: sanitizeText(rec.name, `Punto de interés ${idx + 1}`, 64),
      x: clampNum(rec.x, -40, 40, 0),
      y: clampNum(rec.y, 0, 20, 1.8),
      z: clampNum(rec.z, -40, 40, 0),
      note: sanitizeText(rec.note, '', 180),
    };
  });

  const rawCams = Array.isArray(obj.cameraBookmarks) ? obj.cameraBookmarks : [];
  const allowedFraming: CameraFramingPreset[] = ['gran_angular', 'cine_35mm', 'retrato_50mm', 'tele_85mm'];
  const cameraBookmarks: DirectorCameraBookmark[] = rawCams.slice(0, 16).map((c, idx) => {
    const rec = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    return {
      id: sanitizeText(rec.id, `cam_${idx + 1}`, 48),
      name: sanitizeText(rec.name, `Cámara ${idx + 1}`, 64),
      x: clampNum(rec.x, -44, 44, 0),
      y: clampNum(rec.y, 0.5, 28, 3.2),
      z: clampNum(rec.z, -44, 44, 12),
      yaw: clampNum(rec.yaw, -Math.PI * 2, Math.PI * 2, 0),
      pitch: clampNum(rec.pitch, -1.2, 1.2, -0.08),
      fov: clampNum(rec.fov, 24, 95, 52),
      framingPreset:
        typeof rec.framingPreset === 'string' &&
        allowedFraming.includes(rec.framingPreset as CameraFramingPreset)
          ? (rec.framingPreset as CameraFramingPreset)
          : 'cine_35mm',
      createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(),
    };
  });

  const scene: ExplorerSceneState = {
    id: sanitizeText(obj.id, `scn3d_${Date.now().toString(36)}`, 64),
    name: sanitizeText(
      obj.name ?? obj.sceneName,
      options?.fallbackName || 'Escenario onírico reconstruido',
      84
    ),
    dreamId: options?.dreamId ?? (typeof obj.dreamId === 'string' ? obj.dreamId : undefined),
    biome,
    fogDensity: clampNum(obj.fogDensity, 0.005, 0.06, 0.02),
    lightingPreset,
    weather,
    terrain,
    physics,
    sunElevation: clampNum(obj.sunElevation, 0.15, 1.4, 0.72),
    ambientLightIntensity: clampNum(obj.ambientLightIntensity, 0.4, 2.0, 1.05),
    worldSummary: sanitizeText(obj.worldSummary, '', 360) || undefined,
    provenance: options?.provenance ?? (obj.provenance === 'confirmed_memory' || obj.provenance === 'fictional' ? obj.provenance : 'ai_inference'),
    objects,
    pointsOfInterest,
    cameraBookmarks,
    capturedFrames: Array.isArray(obj.capturedFrames) ? obj.capturedFrames.slice(0, 12) : [],
    updatedAt: new Date().toISOString(),
  };

  return { valid: true, scene };
}

/**
 * Upgrades legacy v0.1 / v0.2 ExplorerSceneState records seamlessly with v0.3 defaults.
 */
export function hydrateSceneState(scene: ExplorerSceneState): ExplorerSceneState {
  const events = Array.isArray(scene.events) ? scene.events : [];
  return {
    ...scene,
    weather: scene.weather ?? 'despejado',
    terrain: { ...DEFAULT_TERRAIN_PROFILE, ...(scene.terrain ?? {}) },
    physics: { ...DEFAULT_DREAM_PHYSICS, ...(scene.physics ?? {}) },
    sunElevation: scene.sunElevation ?? 0.72,
    ambientLightIntensity: scene.ambientLightIntensity ?? 1.05,
    cameraBookmarks: scene.cameraBookmarks ?? [],
    pointsOfInterest: scene.pointsOfInterest ?? [],
    capturedFrames: scene.capturedFrames ?? [],
    events,
    experienceDuration: scene.experienceDuration ?? (events.length > 0 ? 30 : 20),
    defaultExperienceMode:
      scene.defaultExperienceMode ?? (events.length > 0 ? 'recreacion_interactiva' : 'exploracion_libre'),
    isTestScenario: Boolean(scene.isTestScenario),
  };
}

/**
 * Optional grid snapping helper for the 3D Reconstruction Editor.
 */
export function snapToGrid(value: number, step: number): number {
  if (step <= 0) return Number(value.toFixed(2));
  return Number((Math.round(value / step) * step).toFixed(2));
}

export interface EditorHistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistoryStack<T>(initial: T): EditorHistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistoryState<T>(
  stack: EditorHistoryStack<T>,
  next: T,
  maxPast = 30
): EditorHistoryStack<T> {
  const past = [...stack.past, stack.present];
  if (past.length > maxPast) {
    past.shift();
  }
  return { past, present: next, future: [] };
}

export function undoHistoryState<T>(stack: EditorHistoryStack<T>): EditorHistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistoryState<T>(stack: EditorHistoryStack<T>): EditorHistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}
