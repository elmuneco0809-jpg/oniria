import type {
  DreamRecord,
  ExplorerSceneState,
  HumanAppearanceProfile,
  MemoryItem,
  VoiceIdentityProfile,
} from '../types/oniria';
import { DEFAULT_DREAM_PHYSICS } from './dreamWorldValidator';

export const SUSHI_DREAM_ID = 'drm_el_restaurante_de_sushi_20250120';
export const SUSHI_SCENE_ID = 'scn3d_el_restaurante_de_sushi_20250120';
export const SUSHI_MEM_SISTER_ID = 'mem_hermana_sushi_2025';
export const SUSHI_MEM_CHEF_ID = 'mem_hombre_coreano_sushi_2025';
export const SUSHI_MEM_PLACE_ID = 'mem_restaurante_sushi_2025';

export const SUSHI_DREAM_ORIGINAL_NARRATIVE = `Me encontraba en lo que parecía ser un establecimiento de comida rápida, sentado sobre un banco de madera. El suelo era de vitropiso blanco con algunas manchas de color café claro. Las paredes estaban pintadas de blanco.

Mi hermana estaba sentada junto a la pared, cruzada de brazos. Llevaba un pantalón de mezclilla remangado y una camiseta con el diseño de un lobo sobre un fondo morado.

—Hola, ¿qué va a llevar?

Volteé y observé a un hombre coreano de piel pálida. Llevaba una camiseta blanca y un mandil. Sin embargo, no le respondí.

El hombre se dirigió hacia una puerta y, poco después, regresó con un plato de vidrio blanco que contenía sushi.

—¿Qué es esta madre? ¡Tráigamela cocida! —exclamé.

Mi hermana se acercó corriendo y se sentó a mi lado, sobre otro banco de madera.

—Si no lo quieres, dámelo a mí —dijo.

No le respondí y el hombre se retiró. Cuando regresó, traía el sushi envuelto en pan para hornear.

—¡Esto sí se ve rico!

Entonces desperté.

Recuerdo precisamente que todo el sueño transcurrió en primera persona. El establecimiento tenía varias luces que permitían apreciar los detalles del entorno.`;

export const SISTER_HUMAN_PROFILE: HumanAppearanceProfile = {
  apparentAge: 'joven',
  heightMeters: 1.62,
  bodyBuild: 'delgado',
  proportions: 'natural',
  facialTraits: 'expresivo',
  skinTone: '#d8ad8e',
  eyeColor: '#3a271c',
  hairStyle: 'largo',
  hairColor: '#1f1714',
  clothingStyle: 'camiseta_lobo',
  clothingColor: '#6d28d9',
  pantsColor: '#3b5b84',
  pantsStyle: 'mezclilla_remangado',
  footwear: 'tenis',
  footwearColor: '#e5e7eb',
  accessory: 'ninguno',
};

export const KOREAN_MAN_HUMAN_PROFILE: HumanAppearanceProfile = {
  apparentAge: 'adulto',
  heightMeters: 1.74,
  bodyBuild: 'medio',
  proportions: 'natural',
  facialTraits: 'sereno',
  skinTone: '#f4dfd0',
  eyeColor: '#1c1817',
  hairStyle: 'corto',
  hairColor: '#151518',
  clothingStyle: 'camiseta_mandil',
  clothingColor: '#f8fafc',
  pantsColor: '#1f2937',
  footwear: 'zapatos',
  footwearColor: '#18181b',
  accessory: 'ninguno',
};

export const SISTER_VOICE_PROFILE: VoiceIdentityProfile = {
  language: 'es-MX',
  accent: 'Español mexicano',
  rate: 1.04,
  pitch: 1.18,
  volume: 0.9,
  emotion: 'alegre',
  isRealPersonRecreation: true,
  authorizationConfirmed: false,
  disclosureLabel: 'Recreación vocal sintética (requiere tu autorización explícita)',
};

export const KOREAN_MAN_VOICE_PROFILE: VoiceIdentityProfile = {
  language: 'es-MX',
  accent: 'Español neutral',
  rate: 0.95,
  pitch: 0.92,
  volume: 0.88,
  emotion: 'sereno',
  isRealPersonRecreation: false,
  authorizationConfirmed: true,
  disclosureLabel: 'Recreación vocal sintética',
};

export function createSushiDreamMemories(): MemoryItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: SUSHI_MEM_SISTER_ID,
      name: 'Mi hermana',
      category: 'personas',
      description:
        'Apareció sentada junto a la pared blanca con los brazos cruzados; luego corrió a sentarse a mi lado sobre otro banco de madera.',
      visualContinuityNotes:
        'Pantalón de mezclilla remangado, camiseta morada con diseño de lobo al frente y tenis claros.',
      referenceImages: [],
      provenance: 'confirmed_memory',
      characterProfile: { ...SISTER_HUMAN_PROFILE },
      voiceIdentity: { ...SISTER_VOICE_PROFILE },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: SUSHI_MEM_CHEF_ID,
      name: 'Hombre coreano del restaurante',
      category: 'personas',
      description:
        'Atendía el establecimiento de comida rápida. Entró por una puerta y trajo primero sushi en plato de vidrio blanco y después sushi envuelto en pan para hornear.',
      visualContinuityNotes:
        'Piel pálida, cabello corto oscuro, camiseta blanca y mandil oscuro de cocina.',
      referenceImages: [],
      provenance: 'confirmed_memory',
      characterProfile: { ...KOREAN_MAN_HUMAN_PROFILE },
      voiceIdentity: { ...KOREAN_MAN_VOICE_PROFILE },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: SUSHI_MEM_PLACE_ID,
      name: 'Restaurante de comida rápida (sushi)',
      category: 'casas',
      description:
        'Local muy iluminado con varias luces superiores, paredes pintadas de blanco, bancos de madera y vitropiso blanco con algunas manchas café claro.',
      visualContinuityNotes:
        'Luz blanca uniforme que deja ver todos los detalles, puerta trasera de cocina y mostrador claro.',
      referenceImages: [],
      provenance: 'confirmed_memory',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSushiDreamRecord(): DreamRecord {
  const now = new Date().toISOString();
  return {
    id: SUSHI_DREAM_ID,
    title: 'El restaurante de sushi',
    date: '2025-01-20',
    classification: 'normal',
    originalNarrative: SUSHI_DREAM_ORIGINAL_NARRATIVE,
    correctedNarrative: SUSHI_DREAM_ORIGINAL_NARRATIVE,
    fragments: [
      'Todo el sueño transcurrió en primera persona, sentado sobre un banco de madera.',
      'El establecimiento tenía varias luces que permitían apreciar los detalles del entorno.',
    ],
    memoryIds: [SUSHI_MEM_SISTER_ID, SUSHI_MEM_CHEF_ID, SUSHI_MEM_PLACE_ID],
    events: [
      'Sentado en un banco de madera en un local de comida rápida con paredes blancas y vitropiso blanco.',
      'Mi hermana sentada junto a la pared, cruzada de brazos, con mezclilla remangada y camiseta morada de lobo.',
      'Un hombre coreano de piel pálida con camiseta blanca y mandil pregunta: «Hola, ¿qué va a llevar?»',
      'Trae un plato de vidrio blanco con sushi; exclamo «¿Qué es esta madre? ¡Tráigamela cocida!»',
      'Mi hermana corre, se sienta a mi lado en otro banco de madera y dice: «Si no lo quieres, dámelo a mí».',
      'El hombre regresa con el sushi envuelto en pan para hornear; digo «¡Esto sí se ve rico!» y despierto.',
    ],
    emotions: ['Sorpresa', 'Humor', 'Curiosidad'],
    emotionalIntensity: 6,
    clarityLevel: 9,
    fearLevel: 1,
    referenceImages: [],
    provenance: 'confirmed_memory',
    disturbingFlag: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Full 3D Living Dream reconstruction of «El restaurante de sushi» (20 de enero de 2025).
 * Experienced in seated first-person perspective with bright interior lighting,
 * white painted walls, white ceramic vitropiso floor with light-brown stains,
 * wooden stools, functional kitchen door, wolf-shirt sister, aproned Korean man,
 * and both sushi plates (raw & baked bread-wrapped).
 */
export function createSushiRestaurantScene(): ExplorerSceneState {
  return {
    id: SUSHI_SCENE_ID,
    name: 'El restaurante de sushi · 20 ene 2025',
    dreamId: SUSHI_DREAM_ID,
    biome: 'santuario_niebla',
    fogDensity: 0.002,
    lightingPreset: 'interior_brillante',
    weather: 'despejado',
    sunElevation: 1.28,
    ambientLightIntensity: 1.35,
    terrain: {
      roughness: 0,
      hillScale: 1,
      waterLevel: -1.8,
      surfaceType: 'ceramic',
    },
    physics: { ...DEFAULT_DREAM_PHYSICS, portalsEnabled: false },
    worldSummary:
      'Reconstrucción en primera persona del sueño del 20 de enero de 2025: local de comida rápida muy iluminado, paredes blancas, vitropiso blanco con manchas café claro, bancos de madera, tu hermana y el hombre coreano.',
    provenance: 'confirmed_memory',
    defaultExperienceMode: 'cinematografico',
    experienceDuration: 38,
    isTestScenario: false,
    initialCameraMode: 'first',
    firstPersonSeated: true,
    initialPlayerPose: {
      x: 0.0,
      y: 0,
      z: 1.35,
      yaw: 0.25,
      pitch: -0.05,
    },
    objects: [
      {
        id: 'room_restaurante',
        kind: 'restaurante_interior',
        label: 'Establecimiento de comida rápida (paredes blancas y luces)',
        x: 0,
        y: 0,
        z: 0,
        rotationY: 0,
        scale: 1,
        origin: 'recalled',
      },
      {
        id: 'door_cocina',
        kind: 'puerta',
        label: 'Puerta hacia la cocina',
        x: 1.65,
        y: 0,
        z: -3.76,
        rotationY: 0,
        scale: 1,
        isOpen: false,
        colorHex: '#cfd6df',
        origin: 'recalled',
      },
      {
        id: 'counter_servicio',
        kind: 'mostrador',
        label: 'Mostrador de comida rápida',
        x: -0.35,
        y: 0,
        z: -0.75,
        rotationY: 0,
        scale: 1,
        origin: 'completed',
      },
      {
        id: 'banco_yo',
        kind: 'banco_madera',
        label: 'Tu banco de madera',
        x: 0.0,
        y: 0,
        z: 1.35,
        rotationY: 0,
        scale: 1,
        origin: 'recalled',
      },
      {
        id: 'banco_hermana_lado',
        kind: 'banco_madera',
        label: 'Banco de madera junto a ti',
        x: -1.05,
        y: 0,
        z: 1.35,
        rotationY: 0,
        scale: 1,
        origin: 'recalled',
      },
      {
        id: 'banco_hermana_pared',
        kind: 'banco_madera',
        label: 'Banco junto a la pared blanca',
        x: -3.75,
        y: 0,
        z: 0.35,
        rotationY: 0,
        scale: 1,
        origin: 'recalled',
      },
      {
        id: 'banco_extra',
        kind: 'banco_madera',
        label: 'Banco de madera adicional',
        x: 1.15,
        y: 0,
        z: 1.35,
        rotationY: 0,
        scale: 1,
        origin: 'completed',
      },
      {
        id: 'prop_plato_sushi',
        kind: 'plato_sushi',
        label: 'Plato de vidrio blanco con sushi',
        x: 0.0,
        y: 0.96,
        z: -0.45,
        rotationY: 0,
        scale: 1.18,
        origin: 'recalled',
      },
      {
        id: 'prop_plato_sushi_pan',
        kind: 'plato_sushi_pan',
        label: 'Sushi envuelto en pan para hornear',
        x: 0.0,
        y: 0.96,
        z: -0.45,
        rotationY: 0,
        scale: 1.18,
        origin: 'recalled',
      },
      {
        id: 'actor_hermana',
        kind: 'personaje',
        label: 'Mi hermana',
        x: -3.75,
        y: 0,
        z: 0.35,
        rotationY: 0.92,
        scale: 1,
        origin: 'recalled',
        characterMeta: {
          role: 'Mi hermana (camiseta morada de lobo y mezclilla remangada)',
          stance: 'seated',
          animationTrack: 'sushi_dream_v04',
          linkedMemoryId: SUSHI_MEM_SISTER_ID,
          humanProfile: { ...SISTER_HUMAN_PROFILE },
          animation: 'brazos_cruzados',
          voiceIdentity: { ...SISTER_VOICE_PROFILE },
        },
      },
      {
        id: 'actor_coreano',
        kind: 'personaje',
        label: 'Hombre coreano',
        x: 0.72,
        y: 0,
        z: -1.75,
        rotationY: -0.25,
        scale: 1,
        origin: 'recalled',
        characterMeta: {
          role: 'Hombre coreano (piel pálida, camiseta blanca y mandil)',
          stance: 'idle',
          animationTrack: 'sushi_dream_v04',
          linkedMemoryId: SUSHI_MEM_CHEF_ID,
          humanProfile: { ...KOREAN_MAN_HUMAN_PROFILE },
          animation: 'respirar',
          voiceIdentity: { ...KOREAN_MAN_VOICE_PROFILE },
        },
      },
    ],
    events: [
      {
        id: 'sushi_ev_1_establecimiento',
        sceneName: 'Acto I · El establecimiento',
        title: 'Sentado en el banco de madera · Tu hermana junto a la pared',
        startTime: 0,
        duration: 4.5,
        enabled: true,
        actorIds: ['actor_hermana', 'actor_coreano'],
        initialPositions: {
          actor_hermana: { x: -3.75, y: 0, z: 0.35, rotationY: 0.92 },
          actor_coreano: { x: 0.72, y: 0, z: -1.75, rotationY: -0.25 },
        },
        animations: {
          actor_hermana: 'brazos_cruzados',
          actor_coreano: 'respirar',
        },
        seatObjectId: 'banco_hermana_pared',
        objectVisibility: {
          prop_plato_sushi: false,
          prop_plato_sushi_pan: false,
        },
        doorStates: { door_cocina: false },
        carriedProps: { actor_coreano: null },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: -3.4,
          lookAtY: 1.05,
          lookAtZ: 0.35,
          fov: 60,
          label: '1ª persona · Miras a tu hermana junto a la pared blanca',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_2_saludo',
        sceneName: 'Acto II · El saludo',
        title: 'Volteas hacia el hombre coreano: «Hola, ¿qué va a llevar?»',
        startTime: 4.5,
        duration: 4.5,
        enabled: true,
        actorIds: ['actor_coreano', 'actor_hermana'],
        animations: {
          actor_coreano: 'conversar',
          actor_hermana: 'brazos_cruzados',
        },
        seatObjectId: 'banco_hermana_pared',
        dialogue: {
          speakerActorId: 'actor_coreano',
          speakerName: 'Hombre coreano',
          text: 'Hola, ¿qué va a llevar?',
          emotion: 'sereno',
          voiceProfile: { ...KOREAN_MAN_VOICE_PROFILE },
        },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: 0.65,
          lookAtY: 1.46,
          lookAtZ: -1.75,
          fov: 56,
          label: '1ª persona · Volteas a ver al hombre coreano',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_3_va_puerta',
        sceneName: 'Acto III · Hacia la puerta',
        title: 'Sin respuesta, el hombre camina hacia la puerta',
        startTime: 9.0,
        duration: 3.5,
        enabled: true,
        actorIds: ['actor_coreano'],
        initialPositions: {
          actor_coreano: { x: 0.72, y: 0, z: -1.75, rotationY: 2.7 },
        },
        destinations: {
          actor_coreano: { x: 1.65, y: 0, z: -4.45, rotationY: Math.PI },
        },
        animations: {
          actor_coreano: 'caminar',
        },
        doorStates: { door_cocina: true },
        ambientEffects: { soundCue: 'puerta' },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: 1.45,
          lookAtY: 1.35,
          lookAtZ: -3.5,
          fov: 58,
          label: '1ª persona · Observas cómo cruza la puerta',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_4_trae_sushi',
        sceneName: 'Acto III · El plato de sushi',
        title: 'Regresa con un plato de vidrio blanco con sushi',
        startTime: 12.5,
        duration: 4.0,
        enabled: true,
        actorIds: ['actor_coreano'],
        initialPositions: {
          actor_coreano: { x: 1.65, y: 0, z: -4.45, rotationY: 0 },
        },
        destinations: {
          actor_coreano: { x: 0.2, y: 0, z: -1.55, rotationY: -0.1 },
        },
        animations: {
          actor_coreano: 'manipular',
        },
        objectVisibility: {
          prop_plato_sushi: true,
          prop_plato_sushi_pan: false,
        },
        carriedProps: {
          actor_coreano: 'prop_plato_sushi',
        },
        doorStates: { door_cocina: true },
        ambientEffects: { soundCue: 'pasos' },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: 0.45,
          lookAtY: 1.2,
          lookAtZ: -1.6,
          fov: 56,
          label: '1ª persona · Regresa trayendo el plato de sushi',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_5_exclamacion',
        sceneName: 'Acto IV · Tu reacción',
        title: '«¿Qué es esta madre? ¡Tráigamela cocida!»',
        startTime: 16.5,
        duration: 4.0,
        enabled: true,
        actorIds: ['actor_coreano'],
        animations: {
          actor_coreano: 'mirar',
        },
        doorStates: { door_cocina: false },
        objectVisibility: {
          prop_plato_sushi: true,
          prop_plato_sushi_pan: false,
        },
        carriedProps: {
          actor_coreano: null,
        },
        dialogue: {
          speakerActorId: 'sonador',
          speakerName: 'Tú (primera persona)',
          text: '¿Qué es esta madre? ¡Tráigamela cocida!',
          emotion: 'tenso',
        },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: 0.0,
          lookAtY: 1.0,
          lookAtZ: -0.5,
          fov: 52,
          label: '1ª persona · Miras el plato de sushi en el mostrador',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_6_hermana_corre',
        sceneName: 'Acto V · Tu hermana se acerca',
        title: 'Tu hermana corre desde la pared hacia el banco a tu lado',
        startTime: 20.5,
        duration: 3.0,
        enabled: true,
        actorIds: ['actor_hermana'],
        initialPositions: {
          actor_hermana: { x: -3.75, y: 0, z: 0.35, rotationY: 1.2 },
        },
        destinations: {
          actor_hermana: { x: -1.05, y: 0, z: 1.35, rotationY: 1.35 },
        },
        animations: {
          actor_hermana: 'correr',
        },
        ambientEffects: { soundCue: 'pasos' },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: -1.8,
          lookAtY: 1.18,
          lookAtZ: 1.05,
          fov: 58,
          label: '1ª persona · Tu hermana viene corriendo',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_7_hermana_habla',
        sceneName: 'Acto V · A tu lado',
        title: 'Se sienta en el banco junto a ti: «Si no lo quieres, dámelo a mí»',
        startTime: 23.5,
        duration: 3.5,
        enabled: true,
        actorIds: ['actor_hermana'],
        initialPositions: {
          actor_hermana: { x: -1.05, y: 0, z: 1.35, rotationY: 1.45 },
        },
        animations: {
          actor_hermana: 'conversar',
        },
        seatObjectId: 'banco_hermana_lado',
        dialogue: {
          speakerActorId: 'actor_hermana',
          speakerName: 'Mi hermana',
          text: 'Si no lo quieres, dámelo a mí',
          emotion: 'alegre',
          voiceProfile: { ...SISTER_VOICE_PROFILE },
        },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: -1.05,
          lookAtY: 1.12,
          lookAtZ: 1.35,
          fov: 62,
          label: '1ª persona · Volteas a tu hermana sentada a tu lado',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_8_coreano_se_retira',
        sceneName: 'Acto VI · El hombre se retira',
        title: 'No respondes y el hombre se lleva el sushi por la puerta',
        startTime: 27.0,
        duration: 3.5,
        enabled: true,
        actorIds: ['actor_coreano', 'actor_hermana'],
        initialPositions: {
          actor_coreano: { x: 0.2, y: 0, z: -1.55, rotationY: 2.8 },
          actor_hermana: { x: -1.05, y: 0, z: 1.35, rotationY: 0.35 },
        },
        destinations: {
          actor_coreano: { x: 1.65, y: 0, z: -4.45, rotationY: Math.PI },
        },
        animations: {
          actor_coreano: 'manipular',
          actor_hermana: 'sentarse',
        },
        seatObjectId: 'banco_hermana_lado',
        carriedProps: {
          actor_coreano: 'prop_plato_sushi',
        },
        doorStates: { door_cocina: true },
        ambientEffects: { soundCue: 'puerta' },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: 1.15,
          lookAtY: 1.32,
          lookAtZ: -3.2,
          fov: 58,
          label: '1ª persona · El hombre se retira hacia la cocina',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_9_sushi_pan',
        sceneName: 'Acto VI · Pan para hornear',
        title: 'Regresa con el sushi envuelto en pan para hornear',
        startTime: 30.5,
        duration: 3.7,
        enabled: true,
        actorIds: ['actor_coreano', 'actor_hermana'],
        initialPositions: {
          actor_coreano: { x: 1.65, y: 0, z: -4.45, rotationY: 0 },
          actor_hermana: { x: -1.05, y: 0, z: 1.35, rotationY: 0.35 },
        },
        destinations: {
          actor_coreano: { x: 0.2, y: 0, z: -1.55, rotationY: -0.1 },
        },
        animations: {
          actor_coreano: 'manipular',
          actor_hermana: 'sentarse',
        },
        seatObjectId: 'banco_hermana_lado',
        objectVisibility: {
          prop_plato_sushi: false,
          prop_plato_sushi_pan: true,
        },
        carriedProps: {
          actor_coreano: 'prop_plato_sushi_pan',
        },
        doorStates: { door_cocina: true },
        ambientEffects: { soundCue: 'pasos' },
        cameraCue: {
          x: 0.0,
          y: 1.24,
          z: 1.35,
          lookAtX: 0.3,
          lookAtY: 1.18,
          lookAtZ: -1.45,
          fov: 55,
          label: '1ª persona · Trae el sushi envuelto en pan para hornear',
        },
        provenance: 'confirmed_memory',
      },
      {
        id: 'sushi_ev_10_despertar',
        sceneName: 'Acto VII · Despertar',
        title: '«¡Esto sí se ve rico!» — Despiertas',
        startTime: 34.2,
        duration: 3.8,
        enabled: true,
        actorIds: ['actor_coreano', 'actor_hermana'],
        animations: {
          actor_coreano: 'respirar',
          actor_hermana: 'sentarse',
        },
        seatObjectId: 'banco_hermana_lado',
        doorStates: { door_cocina: false },
        objectVisibility: {
          prop_plato_sushi: false,
          prop_plato_sushi_pan: true,
        },
        carriedProps: {
          actor_coreano: null,
        },
        dialogue: {
          speakerActorId: 'sonador',
          speakerName: 'Tú (primera persona)',
          text: '¡Esto sí se ve rico!',
          emotion: 'alegre',
        },
        specialEffect: {
          type: 'despertar',
          note: 'Despertar del sueño',
        },
        cameraCue: {
          x: 0.0,
          y: 1.22,
          z: 1.35,
          lookAtX: 0.0,
          lookAtY: 1.0,
          lookAtZ: -0.45,
          fov: 48,
          label: '1ª persona · Primer plano al sushi envuelto en pan antes de despertar',
        },
        provenance: 'confirmed_memory',
      },
    ],
    cameraBookmarks: [
      {
        id: 'cam_sushi_1p',
        name: '1ª persona en el banco',
        x: 0,
        y: 1.24,
        z: 1.35,
        yaw: 0.25,
        pitch: -0.05,
        fov: 58,
        framingPreset: 'cine_35mm',
        createdAt: '2025-01-20T08:00:00.000Z',
      },
      {
        id: 'cam_sushi_hermana',
        name: 'Plano a tu hermana en la pared',
        x: -1.4,
        y: 1.3,
        z: 1.6,
        yaw: 1.05,
        pitch: -0.06,
        fov: 45,
        framingPreset: 'retrato_50mm',
        createdAt: '2025-01-20T08:01:00.000Z',
      },
      {
        id: 'cam_sushi_plato',
        name: 'Detalle del plato en el mostrador',
        x: 0.0,
        y: 1.35,
        z: 0.35,
        yaw: 0,
        pitch: -0.38,
        fov: 40,
        framingPreset: 'retrato_50mm',
        createdAt: '2025-01-20T08:02:00.000Z',
      },
    ],
    pointsOfInterest: [
      {
        id: 'poi_sushi_hermana',
        name: 'Tu hermana junto a la pared',
        x: -3.75,
        y: 1.0,
        z: 0.35,
        note: 'Camiseta morada de lobo, mezclilla remangada, brazos cruzados',
      },
      {
        id: 'poi_sushi_mostrador',
        name: 'Mostrador y plato de vidrio blanco',
        x: 0,
        y: 1.0,
        z: -0.45,
        note: 'Sushi crudo → sushi envuelto en pan para hornear',
      },
    ],
    capturedFrames: [],
    updatedAt: new Date().toISOString(),
  };
}
