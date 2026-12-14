import type {
  AnimalBehaviorType,
  AnimalProfile,
  AnimalSpecies,
  DreamEventAmbientEffect,
  DreamEventCameraCue,
  DreamEventDialogue,
  DreamEventProvenance,
  DreamEventSpecialEffect,
  DreamEventTrigger,
  DreamExperienceEvent,
  DreamExperienceMode,
  DreamSpecialPhenomenon,
  DreamWeatherType,
  EventActorTransform,
  ExplorerLightingPreset,
  ExplorerPlacedObject,
  ExplorerSceneState,
  HumanAnimationType,
  HumanAppearanceProfile,
  VoiceEmotion,
  VoiceIdentityProfile,
} from '../types/oniria';
import {
  ALLOWED_LIGHTING_PRESETS,
  ALLOWED_WEATHER_TYPES,
  DEFAULT_DREAM_PHYSICS,
  DEFAULT_TERRAIN_PROFILE,
  validateAndSanitizeDreamWorld,
} from './dreamWorldValidator';
import { DEFAULT_HUMAN_PROFILE } from './humanCharacterEngine';
import { ANIMAL_SPECIES_DEFAULTS } from './animalEngine';
import { DEFAULT_VOICE_IDENTITY } from '../utils/voiceCatalog';

export const ALLOWED_HUMAN_ANIMATIONS: HumanAnimationType[] = [
  'idle',
  'respirar',
  'parpadear',
  'mirar',
  'caminar',
  'correr',
  'sentarse',
  'levantarse',
  'acostarse',
  'girar',
  'senalar',
  'saludar',
  'abrazar',
  'conversar',
  'llorar',
  'reir',
  'manipular',
  'brazos_cruzados',
];

export const HUMAN_ANIMATION_LABELS: Record<HumanAnimationType, string> = {
  idle: 'En reposo',
  respirar: 'Respiración',
  parpadear: 'Parpadeo',
  mirar: 'Mirar alrededor',
  caminar: 'Caminar',
  correr: 'Correr',
  sentarse: 'Sentarse',
  levantarse: 'Levantarse',
  acostarse: 'Acostarse',
  girar: 'Girar',
  senalar: 'Señalar',
  saludar: 'Saludar',
  abrazar: 'Abrazar',
  conversar: 'Conversar',
  llorar: 'Llorar',
  reir: 'Reír',
  manipular: 'Manipular objeto',
  brazos_cruzados: 'Brazos cruzados',
};

export const ALLOWED_ANIMAL_SPECIES: AnimalSpecies[] = [
  'gato',
  'perro',
  'gallina',
  'loro',
  'caballo',
  'vaca',
  'ave_pequena',
];

export const ALLOWED_ANIMAL_BEHAVIORS: AnimalBehaviorType[] = [
  'caminar',
  'correr',
  'descansar',
  'comer',
  'observar',
  'reaccionar',
  'seguir',
  'alejarse',
];

export const ALLOWED_SPECIAL_PHENOMENA: DreamSpecialPhenomenon[] = [
  'ninguno',
  'aparecer',
  'desaparecer',
  'cambio_apariencia',
  'cambio_ambiente',
  'flotacion',
  'gravedad_baja',
  'transformacion_espacio',
  'portal',
  'salto_tiempo',
  'cambio_luz',
  'despertar',
];

export const SPECIAL_PHENOMENON_LABELS: Record<DreamSpecialPhenomenon, string> = {
  ninguno: 'Ninguno',
  aparecer: 'Aparición gradual',
  desaparecer: 'Desaparición en niebla',
  cambio_apariencia: 'Cambio de apariencia',
  cambio_ambiente: 'Cambio de atmósfera',
  flotacion: 'Flotación onírica',
  gravedad_baja: 'Gravedad reducida',
  transformacion_espacio: 'Transformación del espacio',
  portal: 'Activación de portal',
  salto_tiempo: 'Salto temporal',
  cambio_luz: 'Cambio de iluminación',
  despertar: 'Despertar del sueño',
};

const ALLOWED_VOICE_EMOTIONS: VoiceEmotion[] = [
  'neutral',
  'sereno',
  'nostalgico',
  'alegre',
  'triste',
  'tenso',
  'susurro',
  'enojo',
  'sorpresa',
  'cansancio',
];

const ALLOWED_SOUND_CUES = new Set([
  'ninguno',
  'pasos',
  'puerta',
  'viento',
  'lluvia',
  'portal',
  'animal',
  'susurro',
]);

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(3))));
}

function sanitizeText(value: unknown, fallback: string, maxLen = 220): string {
  if (typeof value !== 'string') return fallback;
  const clean = value.replace(/[<>]/g, '').trim();
  return clean ? clean.slice(0, maxLen) : fallback;
}

function sanitizeHexColor(value: unknown, fallback?: string): string | undefined {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export interface EvaluatedActorState {
  actorId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  animation: HumanAnimationType | AnimalBehaviorType;
  opacity: number;
  visible: boolean;
  floatingOffset: number;
  seatObjectId?: string;
  lookAtActorId?: string;
  appearanceTintHex?: string;
  isSpeaking: boolean;
  movingSpeed: number;
}

export interface LivingDreamSnapshot {
  time: number;
  totalDuration: number;
  activeEvents: DreamExperienceEvent[];
  actors: Record<string, EvaluatedActorState>;
  activeDialogue: {
    eventId: string;
    speakerActorId: string;
    speakerName: string;
    text: string;
    emotion: VoiceEmotion;
    voiceProfile?: VoiceIdentityProfile;
  } | null;
  activeCameraCue: DreamEventCameraCue | null;
  ambientOverride: {
    lightingPreset?: ExplorerLightingPreset;
    weather?: DreamWeatherType;
    fogDensity?: number;
    soundCue?: DreamEventAmbientEffect['soundCue'];
    animalSoundSpecies?: AnimalSpecies;
    ambientNote?: string;
  };
  lowGravityActive: boolean;
  spaceTransformScale: number;
  activePortalHighlight: boolean;
  activeSpecialLabel: string | null;
  pendingProximityPrompt: { eventId: string; label: string } | null;
  objectVisibility: Record<string, boolean>;
  doorStates: Record<string, boolean>;
  carriedProps: Record<string, string>;
  wakeFadeOpacity: number;
}

export function getExperienceDuration(events: DreamExperienceEvent[]): number {
  if (!events.length) return 30;
  let maxEnd = 12;
  for (const ev of events) {
    if (ev.enabled === false) continue;
    const end = Math.max(0, ev.startTime) + Math.max(1, ev.duration);
    if (end > maxEnd) maxEnd = end;
  }
  return Number(Math.max(10, maxEnd).toFixed(2));
}

function isEventTriggered(
  ev: DreamExperienceEvent,
  mode: DreamExperienceMode,
  playerPos?: { x: number; z: number },
  triggeredEventIds?: Set<string>
): boolean {
  if (ev.enabled === false) return false;
  if (mode === 'exploracion_libre') return false;
  if (!ev.triggerCondition || ev.triggerCondition.type === 'time') return true;
  if (mode === 'cinematografico') return true; // Cinematic mode always plays full choreography
  if (triggeredEventIds?.has(ev.id)) return true;

  if (ev.triggerCondition.type === 'proximity' && playerPos) {
    const tx = ev.triggerCondition.targetX ?? 0;
    const tz = ev.triggerCondition.targetZ ?? 0;
    const radius = ev.triggerCondition.radius ?? 5.5;
    const dist = Math.hypot(playerPos.x - tx, playerPos.z - tz);
    return dist <= radius;
  }
  return false;
}

/**
 * Pure, deterministic evaluator for a Living Dream timeline at arbitrary time `t`.
 * Supports scrubbing forward and backward cleanly without accumulating drift.
 */
export function evaluateLivingDreamAtTime(
  scene: ExplorerSceneState,
  time: number,
  options?: {
    mode?: DreamExperienceMode;
    playerPos?: { x: number; z: number };
    triggeredEventIds?: Set<string>;
  }
): LivingDreamSnapshot {
  const mode = options?.mode ?? scene.defaultExperienceMode ?? 'recreacion_interactiva';
  const rawEvents = (scene.events ?? []).filter((e) => e.enabled !== false);
  const sortedEvents = [...rawEvents].sort((a, b) => a.startTime - b.startTime);
  const totalDuration = scene.experienceDuration ?? getExperienceDuration(sortedEvents);
  const clampedTime = Math.max(0, Math.min(totalDuration, Number.isFinite(time) ? time : 0));

  // Seed every actor (personaje / animal) from base scene objects
  const actors: Record<string, EvaluatedActorState> = {};
  for (const obj of scene.objects) {
    if (obj.kind === 'personaje' || obj.kind === 'animal') {
      const defaultAnim: HumanAnimationType | AnimalBehaviorType =
        obj.kind === 'animal'
          ? obj.characterMeta?.animalBehavior ?? obj.characterMeta?.animalProfile?.defaultBehavior ?? 'observar'
          : obj.characterMeta?.animation ?? 'respirar';
      actors[obj.id] = {
        actorId: obj.id,
        x: obj.x,
        y: obj.y ?? 0,
        z: obj.z,
        rotationY: obj.rotationY,
        animation: defaultAnim,
        opacity: 1,
        visible: true,
        floatingOffset: 0,
        seatObjectId: undefined,
        lookAtActorId: undefined,
        appearanceTintHex: undefined,
        isSpeaking: false,
        movingSpeed: 0,
      };
    }
  }

  const activeEvents: DreamExperienceEvent[] = [];
  let activeDialogue: LivingDreamSnapshot['activeDialogue'] = null;
  let activeCameraCue: DreamEventCameraCue | null = null;
  const ambientOverride: LivingDreamSnapshot['ambientOverride'] = {};
  let lowGravityActive = Boolean(scene.physics?.reducedGravity);
  let spaceTransformScale = 1;
  let activePortalHighlight = false;
  let activeSpecialLabel: string | null = null;
  let pendingProximityPrompt: LivingDreamSnapshot['pendingProximityPrompt'] = null;
  const objectVisibility: Record<string, boolean> = {};
  const doorStates: Record<string, boolean> = {};
  const carriedProps: Record<string, string> = {};
  let wakeFadeOpacity = 0;

  if (mode === 'exploracion_libre') {
    return {
      time: clampedTime,
      totalDuration,
      activeEvents,
      actors,
      activeDialogue,
      activeCameraCue,
      ambientOverride,
      lowGravityActive,
      spaceTransformScale,
      activePortalHighlight,
      activeSpecialLabel,
      pendingProximityPrompt,
      objectVisibility,
      doorStates,
      carriedProps,
      wakeFadeOpacity,
    };
  }

  // Deterministic forward replay from t = 0 up to clampedTime
  for (const ev of sortedEvents) {
    const start = Math.max(0, ev.startTime);
    const dur = Math.max(0.5, ev.duration);
    const end = start + dur;

    if (clampedTime < start) {
      // Future event: if it's an "aparecer" event, keep target actor hidden before it starts
      if (ev.specialEffect?.type === 'aparecer') {
        const targets = ev.specialEffect.targetActorIds?.length
          ? ev.specialEffect.targetActorIds
          : ev.actorIds;
        for (const id of targets) {
          if (actors[id]) {
            actors[id].opacity = 0;
            actors[id].visible = false;
          }
        }
      }
      continue;
    }

    const triggered = isEventTriggered(ev, mode, options?.playerPos, options?.triggeredEventIds);
    if (!triggered) {
      if (clampedTime >= start && clampedTime <= end + 4 && ev.triggerCondition?.promptLabel) {
        pendingProximityPrompt = {
          eventId: ev.id,
          label: ev.triggerCondition.promptLabel,
        };
      }
      continue;
    }

    const isActiveNow = clampedTime >= start && clampedTime <= end;
    const progress = isActiveNow ? smoothstep((clampedTime - start) / dur) : 1;

    if (isActiveNow) {
      activeEvents.push(ev);
    }

    // Update each actor participating in the event
    for (const actorId of ev.actorIds) {
      const actor = actors[actorId];
      if (!actor) continue;

      const initPos = ev.initialPositions?.[actorId];
      const destPos = ev.destinations?.[actorId];

      const startX = initPos ? initPos.x : actor.x;
      const startY = initPos?.y ?? actor.y;
      const startZ = initPos ? initPos.z : actor.z;
      const startRot = initPos?.rotationY ?? actor.rotationY;

      if (destPos) {
        const dx = destPos.x - startX;
        const dz = destPos.z - startZ;
        const dist = Math.hypot(dx, dz);

        actor.x = Number((startX + dx * progress).toFixed(3));
        actor.y = Number((startY + ((destPos.y ?? startY) - startY) * progress).toFixed(3));
        actor.z = Number((startZ + dz * progress).toFixed(3));

        if (isActiveNow && dist > 0.08 && progress < 0.99) {
          const travelYaw = Math.atan2(dx, dz);
          actor.rotationY = Number(
            lerpAngle(startRot, destPos.rotationY ?? travelYaw, Math.min(1, progress * 1.4)).toFixed(3)
          );
          actor.movingSpeed = Number((dist / dur).toFixed(3));
        } else {
          actor.rotationY = Number((destPos.rotationY ?? (dist > 0.08 ? Math.atan2(dx, dz) : startRot)).toFixed(3));
          actor.movingSpeed = 0;
        }
      } else if (initPos) {
        actor.x = startX;
        actor.y = startY;
        actor.z = startZ;
        actor.rotationY = startRot;
        actor.movingSpeed = 0;
      }

      const evAnim = ev.animations?.[actorId];
      if (isActiveNow && evAnim) {
        actor.animation = evAnim;
      } else if (!isActiveNow && evAnim) {
        // Persist static postures after event completion; settle locomotion to calm idle
        if (
          evAnim === 'sentarse' ||
          evAnim === 'brazos_cruzados' ||
          evAnim === 'acostarse' ||
          evAnim === 'descansar'
        ) {
          actor.animation = evAnim;
        } else if (evAnim === 'caminar' || evAnim === 'correr') {
          const isAnimal = scene.objects.find((o) => o.id === actorId)?.kind === 'animal';
          actor.animation = isAnimal ? 'observar' : 'respirar';
        }
      }

      if (ev.seatObjectId) {
        const seatObj = scene.objects.find((o) => o.id === ev.seatObjectId);
        const nearSeat =
          !seatObj || Math.hypot(actor.x - seatObj.x, actor.z - seatObj.z) < 1.35;
        if (
          nearSeat &&
          (actor.animation === 'sentarse' ||
            actor.animation === 'brazos_cruzados' ||
            actor.animation === 'conversar' ||
            evAnim === 'sentarse' ||
            evAnim === 'brazos_cruzados')
        ) {
          actor.seatObjectId = ev.seatObjectId;
        }
      }
      if (evAnim === 'levantarse' || evAnim === 'caminar' || evAnim === 'correr') {
        actor.seatObjectId = undefined;
      }

      if (isActiveNow && ev.lookAtActorId && ev.lookAtActorId !== actorId) {
        actor.lookAtActorId = ev.lookAtActorId;
      } else if (!isActiveNow && actor.lookAtActorId === ev.lookAtActorId) {
        actor.lookAtActorId = undefined;
      }
    }

    // Deterministic prop visibility, hinged door states, and carried props
    if (ev.objectVisibility) {
      for (const [objId, vis] of Object.entries(ev.objectVisibility)) {
        objectVisibility[objId] = Boolean(vis);
      }
    }
    if (ev.doorStates) {
      for (const [doorId, open] of Object.entries(ev.doorStates)) {
        doorStates[doorId] = Boolean(open);
      }
    }
    if (ev.carriedProps) {
      for (const [aId, propId] of Object.entries(ev.carriedProps)) {
        if (propId) {
          carriedProps[aId] = propId;
        } else {
          delete carriedProps[aId];
        }
      }
    }

    // Apply ambient effects progressively (persisting lighting/weather changes across subsequent events)
    if (ev.ambientEffects) {
      if (ev.ambientEffects.lightingPreset) {
        ambientOverride.lightingPreset = ev.ambientEffects.lightingPreset;
      }
      if (ev.ambientEffects.weather) {
        ambientOverride.weather = ev.ambientEffects.weather;
      }
      if (typeof ev.ambientEffects.fogDensity === 'number') {
        ambientOverride.fogDensity = ev.ambientEffects.fogDensity;
      }
      if (isActiveNow) {
        if (ev.ambientEffects.soundCue && ev.ambientEffects.soundCue !== 'ninguno') {
          ambientOverride.soundCue = ev.ambientEffects.soundCue;
          ambientOverride.animalSoundSpecies = ev.ambientEffects.animalSoundSpecies;
        }
        if (ev.ambientEffects.ambientNote) {
          ambientOverride.ambientNote = ev.ambientEffects.ambientNote;
        }
      }
    }

    // Special dream phenomena
    if (ev.specialEffect && ev.specialEffect.type !== 'ninguno') {
      const fx = ev.specialEffect;
      const targets = fx.targetActorIds?.length ? fx.targetActorIds : ev.actorIds;
      const intensity = fx.intensity ?? 1;

      if (fx.type === 'aparecer') {
        for (const id of targets) {
          if (actors[id]) {
            actors[id].opacity = Number(progress.toFixed(3));
            actors[id].visible = progress > 0.02;
          }
        }
      } else if (fx.type === 'desaparecer') {
        for (const id of targets) {
          if (actors[id]) {
            const op = Number((1 - progress).toFixed(3));
            actors[id].opacity = op;
            actors[id].visible = op > 0.02;
          }
        }
      } else if (fx.type === 'flotacion' && isActiveNow) {
        const wave = Math.sin(progress * Math.PI) * (0.75 * intensity);
        for (const id of targets) {
          if (actors[id]) {
            actors[id].floatingOffset = Number(wave.toFixed(3));
          }
        }
      } else if (fx.type === 'gravedad_baja' && isActiveNow) {
        lowGravityActive = true;
      } else if (fx.type === 'cambio_apariencia') {
        for (const id of targets) {
          if (actors[id] && fx.colorHex) {
            actors[id].appearanceTintHex = fx.colorHex;
          }
        }
      } else if (fx.type === 'transformacion_espacio' && isActiveNow) {
        spaceTransformScale = Number((1 + Math.sin(progress * Math.PI) * 0.14 * intensity).toFixed(3));
      } else if (fx.type === 'portal' && isActiveNow) {
        activePortalHighlight = true;
      } else if (fx.type === 'despertar') {
        // Gentle luminous wake-up fade near the end of the dream
        const fadeStart = 0.52;
        const fadeT = Math.max(0, Math.min(1, (progress - fadeStart) / (1 - fadeStart)));
        wakeFadeOpacity = Number((fadeT * fadeT).toFixed(3));
      }

      if (isActiveNow) {
        activeSpecialLabel = fx.note || SPECIAL_PHENOMENON_LABELS[fx.type];
      }
    }

    // Active dialogue (strictly single active speaker for mouth synchronization)
    if (isActiveNow && ev.dialogue && ev.dialogue.text.trim()) {
      activeDialogue = {
        eventId: ev.id,
        speakerActorId: ev.dialogue.speakerActorId,
        speakerName: ev.dialogue.speakerName,
        text: ev.dialogue.text,
        emotion: ev.dialogue.emotion ?? 'sereno',
        voiceProfile: ev.dialogue.voiceProfile,
      };
    }

    // Active camera cue (used in cinematic mode)
    if (isActiveNow && ev.cameraCue) {
      activeCameraCue = ev.cameraCue;
    }
  }

  // Mark ONLY the active speaker as speaking
  if (activeDialogue && actors[activeDialogue.speakerActorId]) {
    actors[activeDialogue.speakerActorId].isSpeaking = true;
  }

  return {
    time: clampedTime,
    totalDuration,
    activeEvents,
    actors,
    activeDialogue,
    activeCameraCue,
    ambientOverride,
    lowGravityActive,
    spaceTransformScale,
    activePortalHighlight,
    activeSpecialLabel,
    pendingProximityPrompt,
    objectVisibility,
    doorStates,
    carriedProps,
    wakeFadeOpacity,
  };
}

function sanitizeTransform(raw: unknown): EventActorTransform | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return {
    x: clampNum(r.x, -40, 40, 0),
    y: r.y !== undefined ? clampNum(r.y, -2, 16, 0) : undefined,
    z: clampNum(r.z, -40, 40, 0),
    rotationY: r.rotationY !== undefined ? clampNum(r.rotationY, -Math.PI * 2, Math.PI * 2, 0) : undefined,
  };
}

export function sanitizeDreamExperienceEvent(
  raw: unknown,
  idx: number,
  validActorIds: Set<string>,
  validObjectIds: Set<string>
): DreamExperienceEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const rawActorIds = Array.isArray(r.actorIds) ? r.actorIds : [];
  const actorIds = rawActorIds
    .map((id) => sanitizeText(id, '', 48))
    .filter((id) => id && (validActorIds.size === 0 || validActorIds.has(id)));

  const initialPositions: Record<string, EventActorTransform> = {};
  if (r.initialPositions && typeof r.initialPositions === 'object') {
    for (const [k, v] of Object.entries(r.initialPositions as Record<string, unknown>)) {
      const cleanId = sanitizeText(k, '', 48);
      if (!cleanId) continue;
      const tr = sanitizeTransform(v);
      if (tr) initialPositions[cleanId] = tr;
    }
  }

  const destinations: Record<string, EventActorTransform> = {};
  if (r.destinations && typeof r.destinations === 'object') {
    for (const [k, v] of Object.entries(r.destinations as Record<string, unknown>)) {
      const cleanId = sanitizeText(k, '', 48);
      if (!cleanId) continue;
      const tr = sanitizeTransform(v);
      if (tr) destinations[cleanId] = tr;
    }
  }

  const animations: Record<string, HumanAnimationType | AnimalBehaviorType> = {};
  if (r.animations && typeof r.animations === 'object') {
    for (const [k, v] of Object.entries(r.animations as Record<string, unknown>)) {
      const cleanId = sanitizeText(k, '', 48);
      if (!cleanId || typeof v !== 'string') continue;
      const val = v.trim().toLowerCase();
      if (ALLOWED_HUMAN_ANIMATIONS.includes(val as HumanAnimationType)) {
        animations[cleanId] = val as HumanAnimationType;
      } else if (ALLOWED_ANIMAL_BEHAVIORS.includes(val as AnimalBehaviorType)) {
        animations[cleanId] = val as AnimalBehaviorType;
      }
    }
  }

  let dialogue: DreamEventDialogue | undefined;
  if (r.dialogue && typeof r.dialogue === 'object') {
    const d = r.dialogue as Record<string, unknown>;
    const text = sanitizeText(d.text, '', 260);
    const speakerActorId = sanitizeText(d.speakerActorId, actorIds[0] ?? '', 48);
    if (text && speakerActorId) {
      const emotion =
        typeof d.emotion === 'string' && ALLOWED_VOICE_EMOTIONS.includes(d.emotion as VoiceEmotion)
          ? (d.emotion as VoiceEmotion)
          : 'sereno';
      dialogue = {
        speakerActorId,
        speakerName: sanitizeText(d.speakerName, speakerActorId, 48),
        text,
        emotion,
      };
    }
  }

  let ambientEffects: DreamEventAmbientEffect | undefined;
  if (r.ambientEffects && typeof r.ambientEffects === 'object') {
    const a = r.ambientEffects as Record<string, unknown>;
    const lightingPreset =
      typeof a.lightingPreset === 'string' &&
      ALLOWED_LIGHTING_PRESETS.includes(a.lightingPreset as ExplorerLightingPreset)
        ? (a.lightingPreset as ExplorerLightingPreset)
        : undefined;
    const weather =
      typeof a.weather === 'string' && ALLOWED_WEATHER_TYPES.includes(a.weather as DreamWeatherType)
        ? (a.weather as DreamWeatherType)
        : undefined;
    const soundCue =
      typeof a.soundCue === 'string' && ALLOWED_SOUND_CUES.has(a.soundCue)
        ? (a.soundCue as DreamEventAmbientEffect['soundCue'])
        : undefined;
    const animalSoundSpecies =
      typeof a.animalSoundSpecies === 'string' &&
      ALLOWED_ANIMAL_SPECIES.includes(a.animalSoundSpecies as AnimalSpecies)
        ? (a.animalSoundSpecies as AnimalSpecies)
        : undefined;
    ambientEffects = {
      lightingPreset,
      weather,
      fogDensity: a.fogDensity !== undefined ? clampNum(a.fogDensity, 0.005, 0.06, 0.02) : undefined,
      soundCue,
      animalSoundSpecies,
      ambientNote: sanitizeText(a.ambientNote, '', 140) || undefined,
    };
  }

  let cameraCue: DreamEventCameraCue | undefined;
  if (r.cameraCue && typeof r.cameraCue === 'object') {
    const c = r.cameraCue as Record<string, unknown>;
    cameraCue = {
      x: clampNum(c.x, -42, 42, 0),
      y: clampNum(c.y, 0.8, 22, 2.6),
      z: clampNum(c.z, -42, 42, 10),
      lookAtX: clampNum(c.lookAtX, -42, 42, 0),
      lookAtY: clampNum(c.lookAtY, 0.2, 14, 1.4),
      lookAtZ: clampNum(c.lookAtZ, -42, 42, 0),
      fov: c.fov !== undefined ? clampNum(c.fov, 26, 85, 50) : 50,
      label: sanitizeText(c.label, '', 60) || undefined,
    };
  }

  let specialEffect: DreamEventSpecialEffect | undefined;
  if (r.specialEffect && typeof r.specialEffect === 'object') {
    const s = r.specialEffect as Record<string, unknown>;
    const fxType =
      typeof s.type === 'string' && ALLOWED_SPECIAL_PHENOMENA.includes(s.type as DreamSpecialPhenomenon)
        ? (s.type as DreamSpecialPhenomenon)
        : 'ninguno';
    if (fxType !== 'ninguno') {
      specialEffect = {
        type: fxType,
        targetActorIds: Array.isArray(s.targetActorIds)
          ? s.targetActorIds.map((id) => sanitizeText(id, '', 48)).filter(Boolean)
          : undefined,
        intensity: clampNum(s.intensity, 0.2, 2.5, 1),
        colorHex: sanitizeHexColor(s.colorHex),
        note: sanitizeText(s.note, '', 120) || undefined,
      };
    }
  }

  let triggerCondition: DreamEventTrigger | undefined;
  if (r.triggerCondition && typeof r.triggerCondition === 'object') {
    const t = r.triggerCondition as Record<string, unknown>;
    const tType =
      t.type === 'proximity' || t.type === 'interaction' || t.type === 'time' ? t.type : 'time';
    triggerCondition = {
      type: tType,
      targetX: t.targetX !== undefined ? clampNum(t.targetX, -40, 40, 0) : undefined,
      targetZ: t.targetZ !== undefined ? clampNum(t.targetZ, -40, 40, 0) : undefined,
      radius: t.radius !== undefined ? clampNum(t.radius, 1.5, 20, 5.5) : undefined,
      promptLabel: sanitizeText(t.promptLabel, '', 96) || undefined,
    };
  }

  const provenance: DreamEventProvenance =
    r.provenance === 'confirmed_memory' || r.provenance === 'fictional'
      ? r.provenance
      : 'completed_detail';

  const seatObjId = sanitizeText(r.seatObjectId, '', 48);
  const lookAtId = sanitizeText(r.lookAtActorId, '', 48);

  return {
    id: sanitizeText(r.id, `ev_${idx + 1}`, 48),
    sceneName: sanitizeText(r.sceneName, `Escena ${idx + 1}`, 64),
    title: sanitizeText(r.title, `Evento onírico ${idx + 1}`, 84),
    startTime: clampNum(r.startTime, 0, 600, idx * 5),
    duration: clampNum(r.duration, 1, 90, 5),
    enabled: r.enabled !== false,
    actorIds,
    initialPositions: Object.keys(initialPositions).length > 0 ? initialPositions : undefined,
    destinations: Object.keys(destinations).length > 0 ? destinations : undefined,
    animations: Object.keys(animations).length > 0 ? animations : undefined,
    seatObjectId: seatObjId && (validObjectIds.size === 0 || validObjectIds.has(seatObjId)) ? seatObjId : undefined,
    lookAtActorId: lookAtId && (validActorIds.size === 0 || validActorIds.has(lookAtId)) ? lookAtId : undefined,
    dialogue,
    suggestedEmotions: Array.isArray(r.suggestedEmotions)
      ? r.suggestedEmotions.slice(0, 5).map((e) => sanitizeText(e, '', 32)).filter(Boolean)
      : undefined,
    interactions: Array.isArray(r.interactions)
      ? r.interactions.slice(0, 5).map((e) => sanitizeText(e, '', 80)).filter(Boolean)
      : undefined,
    ambientEffects,
    cameraCue,
    specialEffect,
    triggerCondition,
    provenance,
  };
}

/**
 * Validates and sanitizes the dual Dream-to-Experience JSON payload (`world` + `events`)
 * generated by ONIRIA Local Intelligence or imported from file, strictly preventing arbitrary code execution.
 */
export function validateAndSanitizeDreamExperience(
  raw: unknown,
  options?: { dreamId?: string; fallbackName?: string }
): { valid: boolean; error?: string; scene?: ExplorerSceneState } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'La experiencia onírica JSON no es un objeto válido.' };
  }
  const obj = raw as Record<string, unknown>;
  const rawWorld = obj.world && typeof obj.world === 'object' ? obj.world : obj;
  const worldResult = validateAndSanitizeDreamWorld(rawWorld, {
    dreamId: options?.dreamId,
    fallbackName: options?.fallbackName || 'Experiencia onírica viva',
    provenance: 'ai_inference',
  });

  if (!worldResult.valid || !worldResult.scene) {
    return worldResult;
  }

  const validActorIds = new Set(
    worldResult.scene.objects
      .filter((o) => o.kind === 'personaje' || o.kind === 'animal')
      .map((o) => o.id)
  );
  const validObjectIds = new Set(worldResult.scene.objects.map((o) => o.id));

  const rawEvents = Array.isArray(obj.events) ? obj.events : [];
  const events: DreamExperienceEvent[] = [];
  const seenEventIds = new Set<string>();

  for (let i = 0; i < Math.min(rawEvents.length, 40); i++) {
    const parsed = sanitizeDreamExperienceEvent(rawEvents[i], i, validActorIds, validObjectIds);
    if (parsed) {
      let id = parsed.id;
      while (seenEventIds.has(id)) {
        id = `${parsed.id}_${i}`;
      }
      seenEventIds.add(id);
      events.push({ ...parsed, id });
    }
  }

  events.sort((a, b) => a.startTime - b.startTime);

  const defaultExperienceMode: DreamExperienceMode =
    obj.defaultExperienceMode === 'exploracion_libre' ||
    obj.defaultExperienceMode === 'cinematografico' ||
    obj.defaultExperienceMode === 'recreacion_interactiva'
      ? obj.defaultExperienceMode
      : events.length > 0
        ? 'recreacion_interactiva'
        : 'exploracion_libre';

  return {
    valid: true,
    scene: {
      ...worldResult.scene,
      events,
      experienceDuration: getExperienceDuration(events),
      defaultExperienceMode,
    },
  };
}

/**
 * Independent built-in Living Dreams Test Scenario (`isTestScenario: true`).
 * Never saved to the user's personal dream journal or archive.
 * Verifies: walking, turning, chair sitting IK, standing, waving, dialogue with single-speaker lip sync,
 * spatial cat movement & reaction, lighting/atmosphere transitions, and dream phenomena.
 */
export function createLivingDreamTestScenario(): ExplorerSceneState {
  const elenaProfile: HumanAppearanceProfile = {
    ...DEFAULT_HUMAN_PROFILE,
    apparentAge: 'joven',
    heightMeters: 1.66,
    bodyBuild: 'delgado',
    proportions: 'estilizado',
    facialTraits: 'expresivo',
    skinTone: '#e8c4a6',
    eyeColor: '#2a5f6b',
    hairStyle: 'ondulado',
    hairColor: '#2d1c16',
    clothingStyle: 'abrigo',
    clothingColor: '#4a3d73',
    pantsColor: '#1f2638',
    footwear: 'botas',
    footwearColor: '#2a221d',
    accessory: 'bufanda',
  };

  const mateoProfile: HumanAppearanceProfile = {
    ...DEFAULT_HUMAN_PROFILE,
    apparentAge: 'adulto',
    heightMeters: 1.79,
    bodyBuild: 'atletico',
    proportions: 'natural',
    facialTraits: 'sereno',
    skinTone: '#d9b18f',
    eyeColor: '#3f5232',
    hairStyle: 'corto',
    hairColor: '#231b17',
    clothingStyle: 'casual',
    clothingColor: '#255e55',
    pantsColor: '#232836',
    footwear: 'zapatos',
    footwearColor: '#2c2420',
    accessory: 'lentes',
  };

  const nubeCatProfile: AnimalProfile = {
    ...ANIMAL_SPECIES_DEFAULTS.gato,
    primaryColor: '#d9d5df',
    secondaryColor: '#6f6b82',
    eyeColor: '#56e39f',
    sizeScale: 1.05,
    defaultBehavior: 'observar',
  };

  const elenaVoice: VoiceIdentityProfile = {
    ...DEFAULT_VOICE_IDENTITY,
    language: 'es-MX',
    accent: 'Latinoamérica',
    rate: 0.94,
    pitch: 1.12,
    volume: 0.92,
    emotion: 'sereno',
    disclosureLabel: 'Recreación vocal sintética (escenario de pruebas)',
  };

  const mateoVoice: VoiceIdentityProfile = {
    ...DEFAULT_VOICE_IDENTITY,
    language: 'es-MX',
    accent: 'Latinoamérica',
    rate: 0.9,
    pitch: 0.86,
    volume: 0.92,
    emotion: 'nostalgico',
    disclosureLabel: 'Recreación vocal sintética (escenario de pruebas)',
  };

  const objects: ExplorerPlacedObject[] = [
    // Architecture: Rural House, Corridor, Courtyard & Functional Door
    {
      id: 'test_casa_rural',
      kind: 'casa_rural',
      label: 'Casa rural de prueba',
      x: 0,
      y: 0,
      z: -10.5,
      rotationY: 0,
      scale: 1.15,
      materialPreset: 'madera',
      origin: 'completed',
    },
    {
      id: 'test_corredor',
      kind: 'corredor',
      label: 'Corredor cubierto',
      x: 0,
      y: 0,
      z: -3.2,
      rotationY: 0,
      scale: 1.0,
      materialPreset: 'piedra',
      origin: 'completed',
    },
    {
      id: 'test_patio',
      kind: 'patio',
      label: 'Patio de encuentros',
      x: 0,
      y: 0,
      z: 3.4,
      rotationY: 0,
      scale: 1.15,
      materialPreset: 'piedra',
      origin: 'completed',
    },
    {
      id: 'test_puerta',
      kind: 'puerta',
      label: 'Puerta del corredor',
      x: 0,
      y: 0,
      z: -6.4,
      rotationY: 0,
      scale: 1.0,
      materialPreset: 'madera',
      isOpen: true,
      origin: 'completed',
    },
    // Furniture: Chair & Table in the courtyard
    {
      id: 'test_mesa',
      kind: 'mesa',
      label: 'Mesa de madera',
      x: 1.6,
      y: 0,
      z: 2.2,
      rotationY: 0,
      scale: 1.0,
      materialPreset: 'madera',
      origin: 'completed',
    },
    {
      id: 'test_silla',
      kind: 'silla',
      label: 'Silla del patio',
      x: 0.4,
      y: 0,
      z: 2.2,
      rotationY: Math.PI * 0.5,
      scale: 1.0,
      materialPreset: 'madera',
      origin: 'completed',
    },
    {
      id: 'test_linterna_izq',
      kind: 'linterna',
      label: 'Farol del corredor',
      x: -3.8,
      y: 0,
      z: 1.2,
      rotationY: 0,
      scale: 1.05,
      flickering: true,
      origin: 'completed',
    },
    {
      id: 'test_linterna_der',
      kind: 'linterna',
      label: 'Farol del patio',
      x: 4.1,
      y: 0,
      z: 4.8,
      rotationY: 0,
      scale: 1.05,
      origin: 'completed',
    },
    {
      id: 'test_arbol_1',
      kind: 'arbol_frondoso',
      label: 'Árbol del patio',
      x: -7.5,
      y: 0,
      z: 3.5,
      rotationY: 0.4,
      scale: 1.1,
      origin: 'completed',
    },
    {
      id: 'test_portal',
      kind: 'portal',
      label: 'Portal de prueba',
      x: 7.4,
      y: 0,
      z: -1.5,
      rotationY: -0.5,
      scale: 1.0,
      targetBiome: 'lago_esmeralda',
      origin: 'completed',
    },
    // Articulated Actors: Elena, Mateo, and Nube (cat)
    {
      id: 'actor_elena',
      kind: 'personaje',
      label: 'Elena',
      x: -3.4,
      y: 0,
      z: -3.6,
      rotationY: 0.3,
      scale: 1.0,
      origin: 'completed',
      characterMeta: {
        role: 'Caminante del corredor',
        stance: 'walking',
        animationTrack: 'living_dreams_v04',
        humanProfile: elenaProfile,
        animation: 'respirar',
        voiceIdentity: elenaVoice,
      },
    },
    {
      id: 'actor_mateo',
      kind: 'personaje',
      label: 'Mateo',
      x: 3.1,
      y: 0,
      z: 3.6,
      rotationY: -Math.PI * 0.65,
      scale: 1.0,
      origin: 'completed',
      characterMeta: {
        role: 'Anfitrión del patio',
        stance: 'idle',
        animationTrack: 'living_dreams_v04',
        humanProfile: mateoProfile,
        animation: 'respirar',
        voiceIdentity: mateoVoice,
      },
    },
    {
      id: 'actor_nube',
      kind: 'animal',
      label: 'Nube (Gato)',
      x: -3.2,
      y: 0,
      z: 5.2,
      rotationY: 0.9,
      scale: 1.0,
      origin: 'completed',
      characterMeta: {
        role: 'Gato del patio',
        stance: 'idle',
        animationTrack: 'animal_v04',
        animalProfile: nubeCatProfile,
        animalBehavior: 'observar',
      },
    },
  ];

  const events: DreamExperienceEvent[] = [
    {
      id: 'ev_test_01_walk',
      sceneName: 'Acto I · El corredor',
      title: 'Elena cruza el corredor hacia el patio',
      startTime: 0,
      duration: 6,
      actorIds: ['actor_elena', 'actor_mateo', 'actor_nube'],
      initialPositions: {
        actor_elena: { x: -2.2, z: -4.2, rotationY: 0.28 },
        actor_mateo: { x: 3.1, z: 3.6, rotationY: -2.2 },
        actor_nube: { x: -3.2, z: 5.2, rotationY: 1.0 },
      },
      destinations: {
        actor_elena: { x: 0.1, z: 1.9, rotationY: 0.9 },
        actor_nube: { x: -1.4, z: 3.8, rotationY: 0.8 },
      },
      animations: {
        actor_elena: 'caminar',
        actor_mateo: 'mirar',
        actor_nube: 'caminar',
      },
      lookAtActorId: 'actor_elena',
      ambientEffects: {
        lightingPreset: 'medianoche_violeta',
        weather: 'despejado',
        fogDensity: 0.017,
        soundCue: 'pasos',
        ambientNote: 'Pasos suaves resonando sobre el corredor de piedra.',
      },
      cameraCue: {
        x: -4.6,
        y: 2.3,
        z: 6.4,
        lookAtX: 0.0,
        lookAtY: 1.35,
        lookAtZ: 0.2,
        fov: 48,
        label: 'Plano general del corredor',
      },
      provenance: 'fictional',
    },
    {
      id: 'ev_test_02_sit_wave',
      sceneName: 'Acto II · Encuentro en la mesa',
      title: 'Elena se sienta en la silla y Mateo la saluda',
      startTime: 6,
      duration: 5.5,
      actorIds: ['actor_elena', 'actor_mateo', 'actor_nube'],
      destinations: {
        actor_elena: { x: 0.4, z: 2.2, rotationY: Math.PI * 0.5 },
        actor_mateo: { x: 2.7, z: 2.6, rotationY: -Math.PI * 0.55 },
        actor_nube: { x: -0.7, z: 3.1, rotationY: 0.5 },
      },
      animations: {
        actor_elena: 'sentarse',
        actor_mateo: 'saludar',
        actor_nube: 'observar',
      },
      seatObjectId: 'test_silla',
      lookAtActorId: 'actor_elena',
      ambientEffects: {
        soundCue: 'viento',
        ambientNote: 'Elena toma asiento junto a la mesa mientras Mateo la saluda.',
      },
      cameraCue: {
        x: 1.4,
        y: 1.9,
        z: 6.2,
        lookAtX: 1.2,
        lookAtY: 1.15,
        lookAtZ: 2.2,
        fov: 44,
        label: 'Plano medio mesa y silla',
      },
      provenance: 'fictional',
    },
    {
      id: 'ev_test_03_dialogue_elena',
      sceneName: 'Acto II · Conversación',
      title: 'Elena habla desde la silla',
      startTime: 11.5,
      duration: 5.5,
      actorIds: ['actor_elena', 'actor_mateo', 'actor_nube'],
      animations: {
        actor_elena: 'sentarse',
        actor_mateo: 'mirar',
        actor_nube: 'descansar',
      },
      seatObjectId: 'test_silla',
      lookAtActorId: 'actor_mateo',
      dialogue: {
        speakerActorId: 'actor_elena',
        speakerName: 'Elena',
        text: 'Este patio siempre cambia de luz justo cuando el gato cruza cerca de los faroles.',
        emotion: 'sereno',
        voiceProfile: elenaVoice,
      },
      cameraCue: {
        x: 3.1,
        y: 1.75,
        z: 4.5,
        lookAtX: 0.45,
        lookAtY: 1.12,
        lookAtZ: 2.2,
        fov: 40,
        label: 'Plano de Elena hablando',
      },
      provenance: 'fictional',
    },
    {
      id: 'ev_test_04_dialogue_mateo_cat',
      sceneName: 'Acto III · Respuesta y reacción animal',
      title: 'Mateo responde y Nube reacciona caminando al centro',
      startTime: 17,
      duration: 6,
      actorIds: ['actor_elena', 'actor_mateo', 'actor_nube'],
      destinations: {
        actor_nube: { x: 1.1, z: 3.5, rotationY: -0.4 },
      },
      animations: {
        actor_elena: 'sentarse',
        actor_mateo: 'conversar',
        actor_nube: 'reaccionar',
      },
      seatObjectId: 'test_silla',
      lookAtActorId: 'actor_elena',
      dialogue: {
        speakerActorId: 'actor_mateo',
        speakerName: 'Mateo',
        text: 'Lo noto cada vez que regresamos. Mira cómo Nube siente el cambio de atmósfera.',
        emotion: 'nostalgico',
        voiceProfile: mateoVoice,
      },
      ambientEffects: {
        lightingPreset: 'alba_esmeralda',
        fogDensity: 0.022,
        soundCue: 'animal',
        animalSoundSpecies: 'gato',
        ambientNote: 'Maullido espacial de Nube mientras la luz vira al alba esmeralda.',
      },
      cameraCue: {
        x: -1.8,
        y: 1.85,
        z: 5.8,
        lookAtX: 2.1,
        lookAtY: 1.35,
        lookAtZ: 2.8,
        fov: 42,
        label: 'Contraplano Mateo y Nube',
      },
      provenance: 'fictional',
    },
    {
      id: 'ev_test_05_stand_turn',
      sceneName: 'Acto IV · Transición onírica',
      title: 'Elena se levanta, gira y señala el portal',
      startTime: 23,
      duration: 6,
      actorIds: ['actor_elena', 'actor_mateo', 'actor_nube'],
      destinations: {
        actor_elena: { x: 1.1, z: 1.1, rotationY: 1.25 },
        actor_mateo: { x: 2.9, z: 1.6, rotationY: 1.05 },
        actor_nube: { x: 2.4, z: 2.9, rotationY: 0.9 },
      },
      animations: {
        actor_elena: 'senalar',
        actor_mateo: 'girar',
        actor_nube: 'seguir',
      },
      ambientEffects: {
        lightingPreset: 'niebla_lunar',
        weather: 'niebla_densa',
        fogDensity: 0.029,
        soundCue: 'portal',
        ambientNote: 'La neblina lunar envuelve el patio y el portal comienza a vibrar.',
      },
      specialEffect: {
        type: 'portal',
        targetActorIds: ['actor_elena'],
        intensity: 1.1,
        note: 'Activación luminosa del portal del patio',
      },
      cameraCue: {
        x: -2.2,
        y: 2.15,
        z: 5.4,
        lookAtX: 3.4,
        lookAtY: 1.4,
        lookAtZ: 0.2,
        fov: 50,
        label: 'Plano hacia el portal',
      },
      provenance: 'fictional',
    },
    {
      id: 'ev_test_06_dream_float',
      sceneName: 'Acto V · Fenómeno onírico',
      title: 'Flotación suave y despedida bajo luz ámbar',
      startTime: 29,
      duration: 7,
      actorIds: ['actor_elena', 'actor_mateo', 'actor_nube'],
      animations: {
        actor_elena: 'saludar',
        actor_mateo: 'reir',
        actor_nube: 'observar',
      },
      dialogue: {
        speakerActorId: 'actor_elena',
        speakerName: 'Elena',
        text: 'Puedes pausar, retroceder la línea temporal o caminar libremente por todo el patio.',
        emotion: 'alegre',
        voiceProfile: elenaVoice,
      },
      ambientEffects: {
        lightingPreset: 'atardecer_ambar',
        weather: 'despejado',
        fogDensity: 0.015,
        soundCue: 'viento',
        ambientNote: 'Brisa cálida con fenómeno de flotación onírica.',
      },
      specialEffect: {
        type: 'flotacion',
        targetActorIds: ['actor_elena'],
        intensity: 0.85,
        note: 'Flotación onírica controlada',
      },
      cameraCue: {
        x: 0.4,
        y: 2.5,
        z: 7.4,
        lookAtX: 1.6,
        lookAtY: 1.5,
        lookAtZ: 1.2,
        fov: 48,
        label: 'Plano final de verificación',
      },
      provenance: 'fictional',
    },
  ];

  return {
    id: 'oniria_v04_living_dreams_test_scenario',
    name: 'Escenario de Pruebas · Living Dreams',
    biome: 'santuario_niebla',
    fogDensity: 0.017,
    lightingPreset: 'medianoche_violeta',
    weather: 'despejado',
    terrain: {
      ...DEFAULT_TERRAIN_PROFILE,
      roughness: 0.45,
      hillScale: 0.55,
      surfaceType: 'stone',
    },
    physics: {
      ...DEFAULT_DREAM_PHYSICS,
      flickeringLights: true,
      portalsEnabled: true,
    },
    sunElevation: 0.72,
    ambientLightIntensity: 1.12,
    worldSummary:
      'Escenario independiente de pruebas para validar personajes articulados, silla con IK, conversación con labios sincronizados únicamente en el hablante activo, comportamiento felino, iluminación dinámica y fenómenos oníricos. No se guarda en tu diario personal.',
    provenance: 'fictional',
    objects,
    events,
    experienceDuration: getExperienceDuration(events),
    defaultExperienceMode: 'recreacion_interactiva',
    isTestScenario: true,
    pointsOfInterest: [
      { id: 'poi_corredor', name: 'Corredor de entrada', x: 0, y: 1.7, z: -2.2, note: 'Punto de partida de Elena' },
      { id: 'poi_mesa', name: 'Mesa y silla', x: 1.2, y: 1.4, z: 2.2, note: 'Encuentro y diálogo' },
      { id: 'poi_portal', name: 'Portal del patio', x: 7.4, y: 1.8, z: -1.5, note: 'Activación final' },
    ],
    cameraBookmarks: [
      {
        id: 'cam_test_wide',
        name: 'Plano general patio',
        x: -4.2,
        y: 2.5,
        z: 8.6,
        yaw: -0.45,
        pitch: -0.1,
        fov: 50,
        framingPreset: 'cine_35mm',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'cam_test_mesa',
        name: 'Mesa y diálogo',
        x: 2.4,
        y: 1.8,
        z: 5.8,
        yaw: 0.25,
        pitch: -0.08,
        fov: 42,
        framingPreset: 'retrato_50mm',
        createdAt: new Date().toISOString(),
      },
    ],
    capturedFrames: [],
    updatedAt: new Date().toISOString(),
  };
}
