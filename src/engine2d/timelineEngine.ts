import type { ExplorerSceneState, MemoryItem } from '../types/oniria';
import type {
  CartoonAnimationId,
  CartoonAspectRatio,
  CartoonCameraKeyframe,
  CartoonCameraShot,
  CartoonCharacterProfile,
  CartoonExpressionId,
  CartoonLightingMood,
  CartoonMissingAsset,
  CartoonPerspective,
  CartoonProduction,
  CartoonPropKind,
  CartoonPropState,
  CartoonSceneId,
  CartoonTimelineEvent,
  EvaluatedCartoonActor,
  EvaluatedCartoonCamera,
  EvaluatedCartoonFrame,
} from './types';
import { clamp, easeInOutCubic, lerp } from './skeleton';
import { depthScaleAt, getSceneSeat, getSceneSpec, STAGE_HEIGHT, STAGE_WIDTH } from './sceneRenderer';
import { CHARACTER_FPS, stepTime } from './toonStyle';
import { resolveActorViseme } from './voiceAdapter';

const VALID_SCENES = new Set<CartoonSceneId>([
  'restaurante',
  'habitacion',
  'sala',
  'cocina',
  'corredor',
  'patio',
  'calle',
  'naturaleza',
]);

const VALID_MOODS = new Set<CartoonLightingMood>([
  'calido_restaurante',
  'noche_onirica',
  'amanecer_suave',
  'atardecer_dorado',
  'luz_dia',
  'penumbra_azul',
]);

const VALID_ANIMATIONS = new Set<CartoonAnimationId>([
  'reposo',
  'respiracion',
  'parpadeo',
  'caminar',
  'girar',
  'sentarse',
  'levantarse',
  'conversar',
  'senalar',
  'cruzar_brazos',
  'sujetar_objeto',
  'entregar_objeto',
]);

const ONE_SHOT_ANIMATIONS = new Set<CartoonAnimationId>(['sentarse', 'levantarse', 'girar']);

const VALID_EXPRESSIONS = new Set<CartoonExpressionId>([
  'neutral',
  'feliz',
  'triste',
  'enojado',
  'asustado',
  'sorprendido',
  'confundido',
  'preocupado',
  'cansado',
  'risa',
]);

const VALID_PERSPECTIVES = new Set<CartoonPerspective>([
  'frontal',
  'tres_cuartos',
  'lateral',
  'trasera',
]);

const VALID_SHOTS = new Set<CartoonCameraShot>([
  'plano_general',
  'plano_medio',
  'primer_plano',
  'primerisimo_primer_plano',
]);

const VALID_PROPS = new Set<CartoonPropKind>([
  'plato_comida',
  'plato_vacio',
  'taza',
  'libro',
  'linterna',
  'bolsa',
]);

export function defaultZoomForShot(shot: CartoonCameraShot): number {
  switch (shot) {
    case 'plano_general':
      return 1.0;
    case 'plano_medio':
      return 1.38;
    case 'primer_plano':
      return 2.05;
    case 'primerisimo_primer_plano':
      return 2.85;
  }
}

/**
 * Deterministic timeline evaluator for ONIRIA v0.5.0 Dream Cartoon.
 * Supports forward playback, reverse scrubbing, and exact random-access frame seeking
 * with zero accumulated drift!
 */
export interface CartoonEvaluateOptions {
  /**
   * Character pose rate. Actors, props and lip sync are sampled at this rate ("on twos" = 12)
   * while the camera, subtitles and lighting stay continuous. Use 0 for fully smooth motion.
   */
  characterFps?: number;
}

export function evaluateCartoonAtTime(
  production: CartoonProduction,
  rawTime: number,
  options: CartoonEvaluateOptions = {}
): EvaluatedCartoonFrame {
  const duration = Math.max(1, production.duration);
  const time = clamp(rawTime, 0, duration);
  const fps = options.characterFps ?? CHARACTER_FPS;
  const poseTime = fps > 0 ? Math.min(time, stepTime(time, fps)) : time;

  const smooth = evaluateCartoonState(production, time);
  const posed = poseTime === time ? smooth : evaluateCartoonState(production, poseTime);

  // The camera follows the continuous actors so it never stutters on the 12 fps poses
  const camera = evaluateCameraTrack(production.cameraTrack, smooth.actors, time, production.sceneId);

  return {
    time: poseTime,
    duration,
    sceneId: production.sceneId,
    lightingMood: smooth.lightingMood,
    actors: posed.actors,
    props: posed.props,
    camera,
    activeEvent: smooth.activeEvent,
    activeDialogue: smooth.activeDialogue,
    windStrength:
      production.sceneId === 'naturaleza' || production.sceneId === 'calle' || production.sceneId === 'patio'
        ? 0.65
        : 0.14,
  };
}

interface EvaluatedCartoonState {
  actors: EvaluatedCartoonActor[];
  props: CartoonPropState[];
  lightingMood: CartoonLightingMood;
  activeEvent: CartoonTimelineEvent | null;
  activeDialogue: EvaluatedCartoonFrame['activeDialogue'];
}

function evaluateCartoonState(production: CartoonProduction, time: number): EvaluatedCartoonState {
  const sceneSpec = getSceneSpec(production.sceneId);
  const sortedEvents = [...production.events].sort((a, b) => a.startTime - b.startTime);

  // Start from clean initial states
  const actorStateMap = new Map<
    string,
    {
      profile: CartoonCharacterProfile;
      x: number;
      y: number;
      velocityX: number;
      distanceWalked: number;
      facing: 1 | -1;
      perspective: CartoonPerspective;
      animation: CartoonAnimationId;
      animationProgress: number;
      animationSpeed: number;
      animationIntensity: number;
      expression: CartoonExpressionId;
      lookAtTarget: string | { x: number; y: number } | null;
      seatId: string | null;
      /** Already sitting on `seatId` (so a new 'sentarse' beat just holds the pose). */
      seatedReady: boolean;
    }
  >();

  for (const profile of production.characters) {
    const init = production.initialActorStates[profile.id];
    const seat = getSceneSeat(production.sceneId, init?.seatId ?? null);
    actorStateMap.set(profile.id, {
      profile,
      x: seat ? seat.x : (init?.x ?? 540),
      y: init?.y ?? sceneSpec.groundY,
      velocityX: 0,
      distanceWalked: 0,
      facing: init?.facing ?? 1,
      perspective: init?.perspective ?? profile.defaultPerspective,
      animation: init?.animation ?? 'reposo',
      animationProgress: 0,
      animationSpeed: 1,
      animationIntensity: 1,
      expression: init?.expression ?? profile.defaultExpression,
      lookAtTarget: null,
      seatId: init?.seatId ?? null,
      seatedReady: Boolean(seat) && init?.animation !== 'levantarse',
    });
  }

  // Mutable working props
  const propMap = new Map<string, CartoonPropState>();
  for (const p of production.props) {
    propMap.set(p.id, { ...p });
  }

  let lightingMood: CartoonLightingMood = production.lightingMood;
  let activeEvent: CartoonTimelineEvent | null = null;
  let activeDialogue: EvaluatedCartoonFrame['activeDialogue'] = null;

  // Replay all events whose startTime <= time deterministically
  for (const ev of sortedEvents) {
    if (time < ev.startTime) break;
    const evDur = Math.max(0.05, ev.duration);
    const localT = clamp(time - ev.startTime, 0, evDur);
    const progress = clamp(localT / evDur, 0, 1);
    const isActiveNow = time >= ev.startTime && time <= ev.startTime + evDur;

    if (isActiveNow) {
      activeEvent = ev;
    }
    if (ev.lightingMood) {
      lightingMood = ev.lightingMood;
    }

    // Apply seat assignments first
    if (ev.seatIds) {
      for (const [actorId, seatId] of Object.entries(ev.seatIds)) {
        const st = actorStateMap.get(actorId);
        if (!st) continue;
        if ((seatId ?? null) !== st.seatId) st.seatedReady = false;
        st.seatId = seatId ?? null;
      }
    }

    // Apply explicit starting teleport positions if specified
    if (ev.positions) {
      for (const [actorId, pos] of Object.entries(ev.positions)) {
        const st = actorStateMap.get(actorId);
        if (!st) continue;
        st.x = pos.x;
        st.y = pos.y;
      }
    }

    // Apply smooth destinations (with exact non-sliding distanceWalked accumulation!)
    if (ev.destinations) {
      for (const [actorId, dest] of Object.entries(ev.destinations)) {
        const st = actorStateMap.get(actorId);
        if (!st) continue;
        const startX = st.x;
        const startY = st.y;
        const eased = easeInOutCubic(progress);
        const nextX = lerp(startX, dest.x, eased);
        const nextY = lerp(startY, dest.y, eased);
        const deltaX = dest.x - startX;
        st.distanceWalked += Math.abs(nextX - startX);
        if (isActiveNow && progress > 0 && progress < 1) {
          // Derivative of cubic easeInOut for velocityX
          const deriv = 6 * progress * (1 - progress);
          st.velocityX = (deltaX / evDur) * deriv;
        } else {
          st.velocityX = 0;
        }
        st.x = nextX;
        st.y = nextY;
        if (Math.abs(deltaX) > 4 && !ev.facing?.[actorId]) {
          st.facing = deltaX >= 0 ? 1 : -1;
        }
      }
    }

    if (ev.facing) {
      for (const [actorId, face] of Object.entries(ev.facing)) {
        const st = actorStateMap.get(actorId);
        if (st) st.facing = face;
      }
    }

    if (ev.perspectives) {
      for (const [actorId, persp] of Object.entries(ev.perspectives)) {
        const st = actorStateMap.get(actorId);
        if (st) st.perspective = persp;
      }
    }

    if (ev.expressions) {
      for (const [actorId, expr] of Object.entries(ev.expressions)) {
        const st = actorStateMap.get(actorId);
        if (st) st.expression = expr;
      }
    }

    if (ev.lookAtTargets) {
      for (const [actorId, target] of Object.entries(ev.lookAtTargets)) {
        const st = actorStateMap.get(actorId);
        if (st) st.lookAtTarget = target;
      }
    }

    if (ev.animations) {
      for (const [actorId, anim] of Object.entries(ev.animations)) {
        const st = actorStateMap.get(actorId);
        if (!st) continue;
        // One-shot moves (sitting down, standing up, turning) that are simply continued by the
        // next beat must not restart — otherwise a seated actor would stand and sit again.
        const continued =
          (st.animation === anim && ONE_SHOT_ANIMATIONS.has(anim) && st.animationProgress >= 0.999) ||
          (anim === 'sentarse' && st.seatedReady && st.seatId !== null);
        st.animation = anim;
        st.animationProgress = continued ? 1 : progress;
        if (anim === 'sentarse' && st.seatId !== null && st.animationProgress >= 0.999) st.seatedReady = true;
        if (anim === 'levantarse' || anim === 'caminar') st.seatedReady = false;
        st.animationSpeed = ev.animationSpeed ?? 1;
        st.animationIntensity = ev.animationIntensity ?? 1;
      }
    }

    if (ev.propUpdates) {
      for (const [propId, upd] of Object.entries(ev.propUpdates)) {
        const pr = propMap.get(propId);
        if (!pr) continue;
        if (upd.visible !== undefined) pr.visible = upd.visible;
        if (upd.carrierActorId !== undefined) pr.carrierActorId = upd.carrierActorId;
        if (upd.x !== undefined && upd.y !== undefined) {
          // Smoothly slide prop when uncarried & moving
          pr.x = lerp(pr.x, upd.x, easeInOutCubic(progress));
          pr.y = lerp(pr.y, upd.y, easeInOutCubic(progress));
        } else {
          if (upd.x !== undefined) pr.x = upd.x;
          if (upd.y !== undefined) pr.y = upd.y;
        }
      }
    }

    // Active dialogue cue (strictly owned by a single speaker!)
    if (isActiveNow && ev.dialogue) {
      activeDialogue = {
        ...ev.dialogue,
        eventId: ev.id,
        progress,
      };
    }
  }

  // Finalize actors: resolve gaze target coords, seat height, held props, and single-speaker viseme!
  const actors: EvaluatedCartoonActor[] = [];
  for (const [actorId, st] of actorStateMap.entries()) {
    const seat = getSceneSeat(production.sceneId, st.seatId);
    const seatY = seat ? seat.seatHeight : null;

    // Resolve gaze target in world space
    let gazeTarget: { x: number; y: number } | null = null;
    if (st.lookAtTarget) {
      if (typeof st.lookAtTarget === 'string') {
        const other = actorStateMap.get(st.lookAtTarget);
        if (other) {
          gazeTarget = { x: other.x, y: other.y - 205 * depthScaleAt(production.sceneId, other.y) };
        }
      } else {
        gazeTarget = st.lookAtTarget;
      }
    }

    // Check if carrying any prop
    let heldPropId: string | null = null;
    for (const pr of propMap.values()) {
      if (pr.visible && pr.carrierActorId === actorId) {
        heldPropId = pr.id;
        break;
      }
    }

    // Strict single-speaker viseme sync
    const activeDur = activeEvent?.duration ?? 2;
    const localDialogueT = activeEvent ? time - activeEvent.startTime : -1;
    const viseme = resolveActorViseme(
      actorId,
      activeDialogue,
      localDialogueT,
      activeDur
    );

    actors.push({
      id: actorId,
      profile: st.profile,
      x: st.x,
      y: st.y,
      velocityX: st.velocityX,
      distanceWalked: st.distanceWalked,
      facing: st.facing,
      perspective: st.perspective,
      animation: st.animation,
      animationProgress: st.animationProgress,
      animationSpeed: st.animationSpeed,
      animationIntensity: st.animationIntensity,
      expression: st.expression,
      gazeTarget,
      viseme,
      isSpeaking: Boolean(activeDialogue && activeDialogue.speakerActorId === actorId),
      seatY,
      seatId: st.seatId,
      heldPropId,
      handTarget: null,
    });
  }

  return {
    actors,
    props: Array.from(propMap.values()),
    lightingMood,
    activeEvent,
    activeDialogue,
  };
}

function evaluateCameraTrack(
  track: CartoonCameraKeyframe[],
  actors: EvaluatedCartoonActor[],
  time: number,
  sceneId: CartoonSceneId
): EvaluatedCartoonCamera {
  if (!track || track.length === 0) {
    return {
      focusX: STAGE_WIDTH * 0.5,
      focusY: STAGE_HEIGHT * 0.52,
      zoom: 1,
      shot: 'plano_general',
      label: 'Plano general',
    };
  }

  const sorted = [...track].sort((a, b) => a.startTime - b.startTime);
  let active = sorted[0];
  for (const kf of sorted) {
    if (time >= kf.startTime) {
      active = kf;
    } else {
      break;
    }
  }

  const dur = Math.max(0.05, active.duration);
  const t = easeInOutCubic(clamp((time - active.startTime) / dur, 0, 1));
  const baseZoom = active.zoom ?? defaultZoomForShot(active.shot);
  const endZoom = active.endZoom ?? baseZoom;

  let focusX = lerp(active.focusX, active.endFocusX ?? active.focusX, t);
  let focusY = lerp(active.focusY, active.endFocusY ?? active.focusY, t);

  if (active.followActorId) {
    const target = actors.find((a) => a.id === active.followActorId);
    if (target) {
      const depth = depthScaleAt(sceneId, target.y);
      const lift = active.shot === 'primer_plano' || active.shot === 'primerisimo_primer_plano' ? 205 : 150;
      focusX = lerp(focusX, target.x, 0.72);
      focusY = lerp(focusY, target.y - lift * depth, 0.72);
    }
  }

  return {
    focusX: clamp(focusX, 180, STAGE_WIDTH - 180),
    focusY: clamp(focusY, 160, STAGE_HEIGHT - 140),
    zoom: clamp(lerp(baseZoom, endZoom, t), 0.85, 3.2),
    shot: active.shot,
    label: active.label || active.shot.replace(/_/g, ' '),
  };
}

// ============================================================================
// STRICT ALLOWLIST SANITIZER FOR "DREAM TO CARTOON" DIRECTOR OUTPUT (local or imported JSON)
// ============================================================================

/** Depth on the floor (2.5D): between just in front of the back wall and the front edge. */
function sanitizeFloorY(raw: unknown, spec: { groundY: number; wallBaseY: number }): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return spec.groundY;
  return clamp(raw, spec.wallBaseY + 12, 690);
}

export function validateAndSanitizeCartoonProduction(
  raw: unknown,
  options: {
    dreamId?: string;
    fallbackTitle: string;
    availableCharacters: CartoonCharacterProfile[];
    defaultAspectRatio?: CartoonAspectRatio;
  }
): CartoonProduction {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const now = new Date().toISOString();

  const rawScene = typeof obj.sceneId === 'string' ? (obj.sceneId as CartoonSceneId) : 'restaurante';
  const sceneId: CartoonSceneId = VALID_SCENES.has(rawScene) ? rawScene : 'restaurante';
  const sceneSpec = getSceneSpec(sceneId);

  const rawMood = typeof obj.lightingMood === 'string' ? (obj.lightingMood as CartoonLightingMood) : sceneSpec.defaultMood;
  const lightingMood: CartoonLightingMood = VALID_MOODS.has(rawMood) ? rawMood : sceneSpec.defaultMood;

  const missingAssets: CartoonMissingAsset[] = [];
  if (typeof obj.sceneId === 'string' && !VALID_SCENES.has(rawScene)) {
    missingAssets.push({
      kind: 'scene',
      name: obj.sceneId,
      reason: 'Escenario no disponible aún en la biblioteca 2D.',
      suggestedFallback: sceneId,
      status: 'pending',
    });
  }

  if (Array.isArray(obj.missingAssets)) {
    for (const ma of obj.missingAssets) {
      if (!ma || typeof ma !== 'object') continue;
      const m = ma as Record<string, unknown>;
      const kind = m.kind === 'character' || m.kind === 'scene' || m.kind === 'prop' ? m.kind : 'prop';
      const name = typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 80) : 'Recurso pendiente';
      missingAssets.push({
        kind,
        name,
        reason: typeof m.reason === 'string' ? m.reason.slice(0, 160) : 'No existe todavía en la biblioteca 2D.',
        suggestedFallback: typeof m.suggestedFallback === 'string' ? m.suggestedFallback.slice(0, 80) : 'Sustituto temporal',
        status: 'pending',
      });
    }
  }

  // Select characters from available library (strictly using valid profiles)
  const requestedCastIds = Array.isArray(obj.characterIds)
    ? obj.characterIds.filter((x): x is string => typeof x === 'string')
    : [];
  let cast: CartoonCharacterProfile[] = [];
  for (const id of requestedCastIds) {
    const match = options.availableCharacters.find(
      (c) => c.id === id || c.name.toLowerCase() === id.toLowerCase()
    );
    if (match && !cast.some((c) => c.id === match.id)) {
      cast.push(match);
    }
  }
  if (cast.length === 0) {
    cast = options.availableCharacters.slice(0, Math.min(3, options.availableCharacters.length));
  }
  const castIdSet = new Set(cast.map((c) => c.id));

  // Initial actor placements
  const initialActorStates: CartoonProduction['initialActorStates'] = {};
  const rawInit = (obj.initialActorStates && typeof obj.initialActorStates === 'object'
    ? obj.initialActorStates
    : {}) as Record<string, Record<string, unknown>>;

  cast.forEach((ch, idx) => {
    const st = rawInit[ch.id] ?? {};
    const defaultX = clamp(360 + idx * 240, 180, 1100);
    const persp = typeof st.perspective === 'string' && VALID_PERSPECTIVES.has(st.perspective as CartoonPerspective)
      ? (st.perspective as CartoonPerspective)
      : ch.defaultPerspective;
    const anim = typeof st.animation === 'string' && VALID_ANIMATIONS.has(st.animation as CartoonAnimationId)
      ? (st.animation as CartoonAnimationId)
      : 'reposo';
    const expr = typeof st.expression === 'string' && VALID_EXPRESSIONS.has(st.expression as CartoonExpressionId)
      ? (st.expression as CartoonExpressionId)
      : ch.defaultExpression;
    initialActorStates[ch.id] = {
      x: typeof st.x === 'number' && Number.isFinite(st.x) ? clamp(st.x, 120, 1160) : defaultX,
      y: sanitizeFloorY(st.y, sceneSpec),
      facing: st.facing === -1 ? -1 : 1,
      perspective: persp,
      animation: anim,
      expression: expr,
      seatId: typeof st.seatId === 'string' && getSceneSeat(sceneId, st.seatId) ? st.seatId : null,
    };
  });

  // Props
  const props: CartoonPropState[] = [];
  if (Array.isArray(obj.props)) {
    for (let i = 0; i < Math.min(8, obj.props.length); i++) {
      const rp = obj.props[i] as Record<string, unknown>;
      if (!rp || typeof rp !== 'object') continue;
      const kind = typeof rp.kind === 'string' && VALID_PROPS.has(rp.kind as CartoonPropKind)
        ? (rp.kind as CartoonPropKind)
        : 'plato_comida';
      props.push({
        id: typeof rp.id === 'string' && rp.id.trim() ? rp.id.trim().slice(0, 40) : `prop_${i + 1}`,
        kind,
        label: typeof rp.label === 'string' ? rp.label.slice(0, 60) : kind.replace(/_/g, ' '),
        x: typeof rp.x === 'number' && Number.isFinite(rp.x) ? clamp(rp.x, 80, 1200) : 540,
        y: typeof rp.y === 'number' && Number.isFinite(rp.y) ? clamp(rp.y, 260, 620) : sceneSpec.groundY - 120,
        visible: rp.visible !== false,
        carrierActorId:
          typeof rp.carrierActorId === 'string' && castIdSet.has(rp.carrierActorId)
            ? rp.carrierActorId
            : null,
      });
    }
  }

  // Events
  const events: CartoonTimelineEvent[] = [];
  if (Array.isArray(obj.events)) {
    let fallbackCursor = 0;
    for (let i = 0; i < Math.min(18, obj.events.length); i++) {
      const re = obj.events[i] as Record<string, unknown>;
      if (!re || typeof re !== 'object') continue;
      const startTime =
        typeof re.startTime === 'number' && Number.isFinite(re.startTime)
          ? clamp(re.startTime, 0, 120)
          : fallbackCursor;
      const duration =
        typeof re.duration === 'number' && Number.isFinite(re.duration)
          ? clamp(re.duration, 0.8, 12)
          : 2.5;
      fallbackCursor = startTime + duration;

      const animations: Record<string, CartoonAnimationId> = {};
      if (re.animations && typeof re.animations === 'object') {
        for (const [k, v] of Object.entries(re.animations as Record<string, unknown>)) {
          if (castIdSet.has(k) && typeof v === 'string' && VALID_ANIMATIONS.has(v as CartoonAnimationId)) {
            animations[k] = v as CartoonAnimationId;
          }
        }
      }

      const expressions: Record<string, CartoonExpressionId> = {};
      if (re.expressions && typeof re.expressions === 'object') {
        for (const [k, v] of Object.entries(re.expressions as Record<string, unknown>)) {
          if (castIdSet.has(k) && typeof v === 'string' && VALID_EXPRESSIONS.has(v as CartoonExpressionId)) {
            expressions[k] = v as CartoonExpressionId;
          }
        }
      }

      const perspectives: Record<string, CartoonPerspective> = {};
      if (re.perspectives && typeof re.perspectives === 'object') {
        for (const [k, v] of Object.entries(re.perspectives as Record<string, unknown>)) {
          if (castIdSet.has(k) && typeof v === 'string' && VALID_PERSPECTIVES.has(v as CartoonPerspective)) {
            perspectives[k] = v as CartoonPerspective;
          }
        }
      }

      const destinations: Record<string, { x: number; y: number }> = {};
      if (re.destinations && typeof re.destinations === 'object') {
        for (const [k, v] of Object.entries(re.destinations as Record<string, unknown>)) {
          if (castIdSet.has(k) && v && typeof v === 'object') {
            const p = v as Record<string, unknown>;
            if (typeof p.x === 'number' && Number.isFinite(p.x)) {
              destinations[k] = { x: clamp(p.x, 120, 1160), y: sanitizeFloorY(p.y, sceneSpec) };
            }
          }
        }
      }

      const seatIds: Record<string, string | null> = {};
      if (re.seatIds && typeof re.seatIds === 'object') {
        for (const [k, v] of Object.entries(re.seatIds as Record<string, unknown>)) {
          if (!castIdSet.has(k)) continue;
          seatIds[k] = typeof v === 'string' && getSceneSeat(sceneId, v) ? v : null;
        }
      }

      let dialogue: CartoonTimelineEvent['dialogue'];
      if (re.dialogue && typeof re.dialogue === 'object') {
        const d = re.dialogue as Record<string, unknown>;
        const spId = typeof d.speakerActorId === 'string' && castIdSet.has(d.speakerActorId)
          ? d.speakerActorId
          : cast[0]?.id;
        const spName =
          cast.find((c) => c.id === spId)?.name ??
          (typeof d.speakerName === 'string' ? d.speakerName.slice(0, 40) : 'Personaje');
        if (spId && typeof d.text === 'string' && d.text.trim()) {
          dialogue = {
            speakerActorId: spId,
            speakerName: spName,
            text: d.text.trim().slice(0, 220),
          };
        }
      }

      events.push({
        id: `ev_${i + 1}`,
        title: typeof re.title === 'string' && re.title.trim() ? re.title.trim().slice(0, 80) : `Escena ${i + 1}`,
        startTime,
        duration,
        actorIds: cast.map((c) => c.id),
        animations,
        expressions,
        perspectives,
        destinations: Object.keys(destinations).length > 0 ? destinations : undefined,
        seatIds: Object.keys(seatIds).length > 0 ? seatIds : undefined,
        dialogue,
        provenance:
          re.provenance === 'confirmed_memory' || re.provenance === 'fictional'
            ? re.provenance
            : 'ai_inference',
      });
    }
  }

  // Camera keyframes
  const cameraTrack: CartoonCameraKeyframe[] = [];
  if (Array.isArray(obj.cameraTrack)) {
    for (const rk of obj.cameraTrack) {
      if (!rk || typeof rk !== 'object') continue;
      const k = rk as Record<string, unknown>;
      const shot = typeof k.shot === 'string' && VALID_SHOTS.has(k.shot as CartoonCameraShot)
        ? (k.shot as CartoonCameraShot)
        : 'plano_general';
      cameraTrack.push({
        startTime: typeof k.startTime === 'number' && Number.isFinite(k.startTime) ? clamp(k.startTime, 0, 120) : 0,
        duration: typeof k.duration === 'number' && Number.isFinite(k.duration) ? clamp(k.duration, 0.6, 15) : 3,
        shot,
        focusX: typeof k.focusX === 'number' && Number.isFinite(k.focusX) ? clamp(k.focusX, 180, 1100) : 640,
        focusY: typeof k.focusY === 'number' && Number.isFinite(k.focusY) ? clamp(k.focusY, 180, 560) : 400,
        endFocusX: typeof k.endFocusX === 'number' && Number.isFinite(k.endFocusX) ? clamp(k.endFocusX, 180, 1100) : undefined,
        endFocusY: typeof k.endFocusY === 'number' && Number.isFinite(k.endFocusY) ? clamp(k.endFocusY, 180, 560) : undefined,
        zoom: typeof k.zoom === 'number' && Number.isFinite(k.zoom) ? clamp(k.zoom, 0.9, 3.0) : defaultZoomForShot(shot),
        endZoom: typeof k.endZoom === 'number' && Number.isFinite(k.endZoom) ? clamp(k.endZoom, 0.9, 3.0) : undefined,
        followActorId: typeof k.followActorId === 'string' && castIdSet.has(k.followActorId) ? k.followActorId : undefined,
        label: typeof k.label === 'string' ? k.label.slice(0, 60) : undefined,
      });
    }
  }

  const maxEventEnd = events.reduce((acc, ev) => Math.max(acc, ev.startTime + ev.duration), 0);
  const totalDuration = clamp(
    typeof obj.duration === 'number' && Number.isFinite(obj.duration) ? Math.max(obj.duration, maxEventEnd) : Math.max(10, maxEventEnd),
    4,
    90
  );

  if (cameraTrack.length === 0) {
    cameraTrack.push({
      startTime: 0,
      duration: totalDuration,
      shot: 'plano_general',
      focusX: 640,
      focusY: 420,
      zoom: 1.0,
      label: 'Plano general',
    });
  }

  return {
    id: `cartoon_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 90) : options.fallbackTitle,
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim().slice(0, 320)
        : 'Dirección cinematográfica 2D generada a partir del sueño.',
    dreamId: options.dreamId,
    sceneId,
    lightingMood,
    aspectRatio: options.defaultAspectRatio ?? '16:9',
    duration: totalDuration,
    isDemo: false,
    provenance: 'ai_inference',
    characters: cast,
    initialActorStates,
    props,
    events,
    cameraTrack,
    missingAssets,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Adapts an existing v0.4 Living Dreams 3D scene (`ExplorerSceneState`) into a 2D Cartoon
 * production without modifying or deleting the original 3D world.
 */
export function adaptLivingDreamToCartoon(
  scene3d: ExplorerSceneState,
  availableCharacters: CartoonCharacterProfile[],
  _memories?: MemoryItem[]
): CartoonProduction {
  const sceneName = scene3d.name || 'Escena 3D';
  const sceneSummary = scene3d.worldSummary || '';
  const titleLower = `${sceneName} ${sceneSummary}`.toLowerCase();
  let sceneId: CartoonSceneId = 'habitacion';
  if (/restaurante|sushi|comedor|cocina/.test(titleLower)) sceneId = 'restaurante';
  else if (/calle|ciudad|avenida/.test(titleLower)) sceneId = 'calle';
  else if (/bosque|árbol|naturaleza|montaña/.test(titleLower)) sceneId = 'naturaleza';
  else if (/patio|jardín/.test(titleLower)) sceneId = 'patio';
  else if (/pasillo|corredor/.test(titleLower)) sceneId = 'corredor';
  else if (/sala/.test(titleLower)) sceneId = 'sala';

  const spec = getSceneSpec(sceneId);
  const cast = availableCharacters.slice(0, Math.min(3, availableCharacters.length));
  const sourceEvents = scene3d.events ?? [];

  const events: CartoonTimelineEvent[] = [];
  if (sourceEvents.length > 0) {
    let cursor = 0;
    for (let i = 0; i < sourceEvents.length; i++) {
      const ev3d = sourceEvents[i];
      const dur = clamp(ev3d.duration || 2.8, 1.5, 6);
      const speaker = cast[i % Math.max(1, cast.length)];
      events.push({
        id: `adapt_ev_${i + 1}`,
        title: ev3d.title,
        startTime: cursor,
        duration: dur,
        actorIds: cast.map((c) => c.id),
        animations: speaker
          ? { [speaker.id]: ev3d.dialogue ? 'conversar' : 'reposo' }
          : undefined,
        expressions: speaker ? { [speaker.id]: 'sorprendido' } : undefined,
        dialogue:
          ev3d.dialogue && speaker
            ? {
                speakerActorId: speaker.id,
                speakerName: ev3d.dialogue.speakerName || speaker.name,
                text: ev3d.dialogue.text,
              }
            : undefined,
        provenance: ev3d.provenance === 'completed_detail' ? 'ai_inference' : ev3d.provenance,
      });
      cursor += dur;
    }
  }

  return validateAndSanitizeCartoonProduction(
    {
      title: `${sceneName} (2D Cartoon)`,
      summary: sceneSummary || `Adaptación 2D no destructiva de «${sceneName}».`,
      sceneId,
      lightingMood: spec.defaultMood,
      characterIds: cast.map((c) => c.id),
      events,
    },
    {
      dreamId: scene3d.dreamId,
      fallbackTitle: `${sceneName} (2D)`,
      availableCharacters: cast,
    }
  );
}
