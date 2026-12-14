import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BookmarkCheck,
  BookmarkPlus,
  DoorOpen,
  FlaskConical,
  Maximize2,
  Minimize2,
  Pause,
  RefreshCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  AudioMixSettings,
  CameraFramingPreset,
  CapturedFrameRef,
  DirectorCameraBookmark,
  DreamExperienceEvent,
  DreamExperienceMode,
  DreamPhysicsConfig,
  DreamWeatherType,
  EditableObjectKind,
  ExplorerBiome,
  ExplorerLightingPreset,
  ExplorerPlacedObject,
  ExplorerSceneState,
  ExplorerSessionSnapshot,
  GraphicsQuality,
  MemoryItem,
  PointOfInterest,
  SoundscapeType,
  TerrainProfile,
} from '../types/oniria';
import { generateId } from '../utils/dreamLogic';
import { getGraphicsProfileConfig } from '../utils/experienceLogic';
import { audioEngine } from '../utils/audioEngine';
import { synthesizeNeuralClip, voiceEngine } from '../utils/voiceEngine';
import { retimeEventsForAudio } from '../engine2d/voiceAdapter';
import { useImmersiveFullscreen } from '../hooks/useImmersiveFullscreen';
import {
  DEFAULT_DREAM_PHYSICS,
  DEFAULT_TERRAIN_PROFILE,
  createHistoryStack,
  hydrateSceneState,
  pushHistoryState,
  redoHistoryState,
  snapToGrid,
  undoHistoryState,
} from '../engine3d/dreamWorldValidator';
import {
  createLivingDreamTestScenario,
  evaluateLivingDreamAtTime,
  getExperienceDuration,
  validateAndSanitizeDreamExperience,
} from '../engine3d/livingDreamEngine';
import {
  SUSHI_SCENE_ID,
  createSushiRestaurantScene,
} from '../engine3d/sushiRestaurantDream';
import {
  updateHumanCharacterRig,
  type HumanCharacterRig,
} from '../engine3d/humanCharacterEngine';
import { updateAnimalRig, type AnimalRig } from '../engine3d/animalEngine';
import {
  buildCollidersFromObjects,
  checkPortalTrigger,
  evaluateCameraPath,
  findNearbyDoor,
  getDefaultBiomeObjects,
  getSupportElevationAt,
  groundHeightAt,
  resolvePlayerMovement,
  stepVerticalPhysics,
} from '../engine3d/worldMath';
import {
  OBJECT_KIND_LABELS,
  buildDreamWalkerAvatar,
  buildProceduralObject,
  createProceduralSurfaceTextures,
  createSharedMaterials,
  disposeProceduralObjectGroup,
  type SharedMaterialSet,
} from '../engine3d/proceduralModels';
import { ExplorerDock, type ExplorerDockTab } from './explorer3d/ExplorerDock';
import { ExplorerPauseModal } from './explorer3d/ExplorerPauseModal';
import { EventTimelineBar } from './explorer3d/EventTimelineBar';

interface DreamExplorer3DViewProps {
  savedScenes: ExplorerSceneState[];
  memories?: MemoryItem[];
  initialSceneId?: string | null;
  initialPresetScene?: ExplorerSceneState | null;
  sushiDreamSaved?: boolean;
  graphicsQuality?: GraphicsQuality;
  reducedEffects?: boolean;
  cameraSensitivity?: number;
  maxActiveActors?: number;
  audioMix?: AudioMixSettings;
  aiConsentGranted?: boolean;
  sessionRef?: React.MutableRefObject<ExplorerSessionSnapshot | null>;
  onChangeGraphicsQuality?: (quality: GraphicsQuality) => void;
  onChangeCameraSensitivity?: (sensitivity: number) => void;
  onChangeAudioMix?: (mix: AudioMixSettings) => void;
  onFullscreenChange?: (active: boolean) => void;
  onSaveScene: (scene: ExplorerSceneState) => Promise<void>;
  onSaveSushiDreamToArchive?: () => Promise<void>;
  onOpenDirectorWithScene?: (sceneId: string, dreamId?: string) => void;
}

const BIOME_LABELS: Record<ExplorerBiome, string> = {
  santuario_niebla: 'Santuario de Niebla',
  lago_esmeralda: 'Lago Esmeralda',
  ciudad_arcos: 'Ciudad de Arcos',
};

const LIGHTING_CONFIGS: Record<
  ExplorerLightingPreset,
  {
    skyHex: number;
    keyHex: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimHex: number;
  }
> = {
  medianoche_violeta: {
    skyHex: 0x090c1a,
    keyHex: 0xc4b5fd,
    keyIntensity: 2.0,
    hemiSky: 0x4c1d95,
    hemiGround: 0x0b2226,
    hemiIntensity: 1.05,
    rimHex: 0x34d399,
  },
  alba_esmeralda: {
    skyHex: 0x0a1c22,
    keyHex: 0xfef3c7,
    keyIntensity: 2.25,
    hemiSky: 0x10b981,
    hemiGround: 0x0d1424,
    hemiIntensity: 1.15,
    rimHex: 0xa78bfa,
  },
  eclipse_profundo: {
    skyHex: 0x05060c,
    keyHex: 0x818cf8,
    keyIntensity: 1.55,
    hemiSky: 0x1e1b4b,
    hemiGround: 0x071216,
    hemiIntensity: 0.9,
    rimHex: 0x10b981,
  },
  atardecer_ambar: {
    skyHex: 0x1a1118,
    keyHex: 0xfdba74,
    keyIntensity: 2.2,
    hemiSky: 0x7c2d12,
    hemiGround: 0x171426,
    hemiIntensity: 1.0,
    rimHex: 0xc084fc,
  },
  niebla_lunar: {
    skyHex: 0x0e1424,
    keyHex: 0xe2e8f0,
    keyIntensity: 1.85,
    hemiSky: 0x334155,
    hemiGround: 0x0f172a,
    hemiIntensity: 1.12,
    rimHex: 0x38bdf8,
  },
  interior_brillante: {
    skyHex: 0xf1f5f9,
    keyHex: 0xffffff,
    keyIntensity: 2.35,
    hemiSky: 0xffffff,
    hemiGround: 0xe2e8f0,
    hemiIntensity: 1.55,
    rimHex: 0xfef9c3,
  },
};

// Pre-allocated scratch math helpers (zero per-frame GC allocations)
const _camDesired = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _tintColor = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _skyA = new THREE.Color();
const _skyB = new THREE.Color(0x131129);
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _actorPosScratch = new THREE.Vector3();
const _lookAtPosScratch = new THREE.Vector3();

const DEFAULT_LOCAL_AUDIO_MIX: AudioMixSettings = {
  voices: 0.9,
  ambient: 0.6,
  music: 0.5,
  sfx: 0.75,
  reverb: 0.35,
};

export const DreamExplorer3DView: React.FC<DreamExplorer3DViewProps> = ({
  savedScenes,
  memories = [],
  initialSceneId,
  initialPresetScene = null,
  sushiDreamSaved = false,
  graphicsQuality = 'medium',
  reducedEffects = false,
  cameraSensitivity = 1.0,
  maxActiveActors = 8,
  audioMix = DEFAULT_LOCAL_AUDIO_MIX,
  aiConsentGranted = false,
  sessionRef,
  onChangeGraphicsQuality,
  onChangeCameraSensitivity,
  onChangeAudioMix,
  onFullscreenChange,
  onSaveScene,
  onSaveSushiDreamToArchive,
  onOpenDirectorWithScene,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const initialHydrated = useMemo(() => {
    if (initialPresetScene) return hydrateSceneState(initialPresetScene);
    const byId = initialSceneId ? savedScenes.find((s) => s.id === initialSceneId) : undefined;
    if (byId) return hydrateSceneState(byId);
    const snap = sessionRef?.current;
    if (snap && snap.objects && snap.objects.length > 0) {
      return hydrateSceneState({
        id: snap.sceneId ?? generateId('scn3d'),
        name: snap.sceneName ?? `Escenario ${BIOME_LABELS[snap.biome]}`,
        dreamId: snap.dreamId,
        biome: snap.biome,
        lightingPreset: snap.lightingPreset,
        weather: snap.weather,
        fogDensity: snap.fogDensity,
        terrain: snap.terrain,
        physics: snap.physics,
        sunElevation: snap.sunElevation,
        ambientLightIntensity: snap.ambientLightIntensity,
        objects: snap.objects,
        cameraBookmarks: snap.cameraBookmarks,
        pointsOfInterest: snap.pointsOfInterest,
        capturedFrames: snap.capturedFrames,
        worldSummary: snap.worldSummary,
        provenance: snap.provenance,
        events: snap.events,
        defaultExperienceMode: snap.experienceMode,
        isTestScenario: snap.isTestScenario,
        updatedAt: new Date().toISOString(),
      });
    }
    if (savedScenes[0]) return hydrateSceneState(savedScenes[0]);
    return hydrateSceneState({
      id: generateId('scn3d'),
      name: 'Santuario de Niebla',
      biome: 'santuario_niebla',
      fogDensity: 0.02,
      lightingPreset: 'medianoche_violeta',
      objects: getDefaultBiomeObjects('santuario_niebla'),
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const [sceneId, setSceneId] = useState<string>(initialHydrated.id);
  const [sceneName, setSceneName] = useState<string>(initialHydrated.name);
  const [linkedDreamId, setLinkedDreamId] = useState<string | undefined>(initialHydrated.dreamId);
  const [worldSummary, setWorldSummary] = useState<string | undefined>(initialHydrated.worldSummary);
  const [worldProvenance, setWorldProvenance] = useState(initialHydrated.provenance);
  const [biome, setBiome] = useState<ExplorerBiome>(initialHydrated.biome);
  const [lightingPreset, setLightingPreset] = useState<ExplorerLightingPreset>(
    initialHydrated.lightingPreset
  );
  const [weather, setWeather] = useState<DreamWeatherType>(initialHydrated.weather ?? 'despejado');
  const [fogDensity, setFogDensity] = useState<number>(initialHydrated.fogDensity);
  const [sunElevation, setSunElevation] = useState<number>(initialHydrated.sunElevation ?? 0.72);
  const [terrain, setTerrain] = useState<TerrainProfile>(
    initialHydrated.terrain ?? DEFAULT_TERRAIN_PROFILE
  );
  const [physics, setPhysics] = useState<DreamPhysicsConfig>(
    initialHydrated.physics ?? DEFAULT_DREAM_PHYSICS
  );
  const [cameraMode, setCameraMode] = useState<'third' | 'first'>(
    initialHydrated.initialCameraMode ?? sessionRef?.current?.cameraMode ?? 'third'
  );
  const [firstPersonSeated, setFirstPersonSeated] = useState<boolean>(
    Boolean(initialHydrated.firstPersonSeated)
  );
  const [localSensitivity, setLocalSensitivity] = useState<number>(cameraSensitivity);
  const [history, setHistory] = useState(() => createHistoryStack(initialHydrated.objects));
  const objects = history.present;

  // v0.4 Living Dreams timeline, audio & voice state
  const [events, setEvents] = useState<DreamExperienceEvent[]>(initialHydrated.events ?? []);
  const [isTestScenario, setIsTestScenario] = useState<boolean>(
    Boolean(initialHydrated.isTestScenario)
  );
  const [experienceMode, setExperienceMode] = useState<DreamExperienceMode>(
    initialPresetScene?.defaultExperienceMode ??
      sessionRef?.current?.experienceMode ??
      initialHydrated.defaultExperienceMode ??
      ((initialHydrated.events?.length ?? 0) > 0 ? 'recreacion_interactiva' : 'exploracion_libre')
  );
  const [timelinePlaying, setTimelinePlaying] = useState<boolean>(
    Boolean(initialPresetScene && (initialPresetScene.events?.length ?? 0) > 0)
  );
  const [timelineTime, setTimelineTime] = useState<number>(
    initialPresetScene ? 0 : (sessionRef?.current?.timelineTime ?? 0)
  );
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [activeDialogueUI, setActiveDialogueUI] = useState<{
    speakerActorId: string;
    speakerName: string;
    text: string;
    disclosureLabel: string;
  } | null>(null);
  const [activeSpecialLabelUI, setActiveSpecialLabelUI] = useState<string | null>(null);
  const [wakeFadeOpacity, setWakeFadeOpacity] = useState<number>(0);
  const [savingSushiDream, setSavingSushiDream] = useState<boolean>(false);
  const [pendingPromptUI, setPendingPromptUI] = useState<{
    eventId: string;
    label: string;
  } | null>(null);
  const [localAudioMix, setLocalAudioMix] = useState<AudioMixSettings>(audioMix);
  const [soundscapeType, setSoundscapeType] = useState<SoundscapeType>('silencio');
  const [voicesEnabled, setVoicesEnabled] = useState<boolean>(true);
  const [contextLossCounter, setContextLossCounter] = useState<number>(0);

  const experienceDuration = useMemo(() => getExperienceDuration(events), [events]);

  const [selectedObjId, setSelectedObjId] = useState<string | null>(null);
  const [gridSnap, setGridSnap] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<ExplorerDockTab>('explore');
  const [pauseOpen, setPauseOpen] = useState(false);
  const [ambientOn, setAmbientOn] = useState(false);
  const [footstepsOn, setFootstepsOn] = useState(true);
  const [nearbyDoor, setNearbyDoor] = useState<ExplorerPlacedObject | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Cinema Director bridge state
  const [activeFraming, setActiveFraming] = useState<CameraFramingPreset>('cine_35mm');
  const [activeFov, setActiveFov] = useState<number>(58);
  const [cameraBookmarks, setCameraBookmarks] = useState<DirectorCameraBookmark[]>(
    initialHydrated.cameraBookmarks ?? []
  );
  const [pointsOfInterest, setPointsOfInterest] = useState<PointOfInterest[]>(
    initialHydrated.pointsOfInterest ?? []
  );
  const [capturedFrames, setCapturedFrames] = useState<CapturedFrameRef[]>(
    initialHydrated.capturedFrames ?? []
  );
  const [tourPlaying, setTourPlaying] = useState(false);

  const { isFullscreen, isFallbackImmersive, toggleFullscreen, exitFullscreen } =
    useImmersiveFullscreen(stageRef, onFullscreenChange);

  useEffect(() => {
    setLocalAudioMix(audioMix);
    audioEngine.setAudioMix(audioMix);
  }, [audioMix]);

  const showNotice = useCallback((msg: string, ms = 3000) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), ms);
  }, []);

  // Load requested scene if initialSceneId or initialPresetScene changes externally
  useEffect(() => {
    if (initialPresetScene && initialPresetScene.id !== sceneId) {
      loadSceneIntoWorkspace(initialPresetScene);
      if ((initialPresetScene.events?.length ?? 0) > 0) {
        setTimelinePlaying(true);
      }
      return;
    }
    if (!initialSceneId) return;
    const match = savedScenes.find((s) => s.id === initialSceneId);
    if (match && match.id !== sceneId) {
      loadSceneIntoWorkspace(match);
    }
  }, [initialSceneId, initialPresetScene, savedScenes]);

  const loadSceneIntoWorkspace = useCallback((rawScene: ExplorerSceneState) => {
    const s = hydrateSceneState(rawScene);
    voiceEngine.stop();
    setSceneId(s.id);
    setSceneName(s.name);
    setLinkedDreamId(s.dreamId);
    setWorldSummary(s.worldSummary);
    setWorldProvenance(s.provenance);
    setBiome(s.biome);
    setLightingPreset(s.lightingPreset);
    setWeather(s.weather ?? 'despejado');
    setFogDensity(s.fogDensity);
    setSunElevation(s.sunElevation ?? 0.72);
    setTerrain(s.terrain ?? DEFAULT_TERRAIN_PROFILE);
    setPhysics(s.physics ?? DEFAULT_DREAM_PHYSICS);
    setCameraMode(s.initialCameraMode ?? 'third');
    setFirstPersonSeated(Boolean(s.firstPersonSeated));
    setHistory(createHistoryStack(s.objects));
    setEvents(s.events ?? []);
    setIsTestScenario(Boolean(s.isTestScenario));
    setExperienceMode(
      s.defaultExperienceMode ??
        ((s.events?.length ?? 0) > 0 ? 'recreacion_interactiva' : 'exploracion_libre')
    );
    setTimelinePlaying(false);
    setTimelineTime(0);
    timelineRef.current.time = 0;
    triggeredEventIdsRef.current.clear();
    lastSpokenEventRef.current = null;
    lastCueEventRef.current = null;
    setActiveDialogueUI(null);
    setActiveSpecialLabelUI(null);
    setWakeFadeOpacity(0);
    setPendingPromptUI(null);
    setCameraBookmarks(s.cameraBookmarks ?? []);
    setPointsOfInterest(s.pointsOfInterest ?? []);
    setCapturedFrames(s.capturedFrames ?? []);
    setSelectedObjId(null);
    setTourPlaying(false);
    if (s.initialPlayerPose) {
      playerRef.current.x = s.initialPlayerPose.x;
      playerRef.current.y = s.initialPlayerPose.y ?? 0;
      playerRef.current.vy = 0;
      playerRef.current.z = s.initialPlayerPose.z;
      playerRef.current.yaw = s.initialPlayerPose.yaw;
      playerRef.current.pitch = s.initialPlayerPose.pitch ?? -0.06;
    } else {
      playerRef.current.x = s.isTestScenario ? -1.4 : 0;
      playerRef.current.y = 0;
      playerRef.current.vy = 0;
      playerRef.current.z = s.isTestScenario ? 8.8 : 12;
      playerRef.current.yaw = s.isTestScenario ? -0.18 : 0;
      playerRef.current.pitch = -0.06;
    }
    playerRef.current.portalCooldown = 2.0;
    cameraSnapPendingRef.current = true;
    poseSnapPendingRef.current = true;
  }, []);

  const handleLaunchTestScenario = useCallback(() => {
    const testScene = createLivingDreamTestScenario();
    loadSceneIntoWorkspace(testScene);
    setTimelinePlaying(true);
    showNotice('Escenario de Pruebas · Living Dreams activo (no se guarda en tu diario).', 3600);
  }, [loadSceneIntoWorkspace, showNotice]);

  const handleLaunchSushiDream = useCallback(() => {
    const sushiScene = createSushiRestaurantScene();
    loadSceneIntoWorkspace(sushiScene);
    setTimelinePlaying(true);
    showNotice('«El restaurante de sushi» · 20 ene 2025 activo en primera persona.', 3600);
  }, [loadSceneIntoWorkspace, showNotice]);

  // Helper to commit object mutations into Undo/Redo history
  const commitObjects = useCallback((updater: (prev: ExplorerPlacedObject[]) => ExplorerPlacedObject[]) => {
    setHistory((h) => pushHistoryState(h, updater(h.present)));
  }, []);

  const timelineRef = useRef({
    time: initialPresetScene ? 0 : (sessionRef?.current?.timelineTime ?? 0),
  });
  const triggeredEventIdsRef = useRef<Set<string>>(new Set());
  const lastSpokenEventRef = useRef<string | null>(null);
  const lastCueEventRef = useRef<string | null>(null);

  // Refs bridging React state into the single-mount Three.js loop
  const stateRef = useRef({
    sceneId,
    sceneName,
    linkedDreamId,
    worldSummary,
    worldProvenance,
    biome,
    lightingPreset,
    weather,
    fogDensity,
    sunElevation,
    terrain,
    physics,
    cameraMode,
    firstPersonSeated,
    localSensitivity,
    objects,
    events,
    experienceDuration,
    experienceMode,
    timelinePlaying,
    playbackSpeed,
    isTestScenario,
    maxActiveActors,
    localAudioMix,
    voicesEnabled,
    aiConsentGranted,
    selectedObjId,
    graphicsQuality,
    reducedEffects,
    footstepsOn,
    pauseOpen,
    activeFov,
    cameraBookmarks,
    pointsOfInterest,
    capturedFrames,
    tourPlaying,
    isFullscreen,
  });
  stateRef.current = {
    sceneId,
    sceneName,
    linkedDreamId,
    worldSummary,
    worldProvenance,
    biome,
    lightingPreset,
    weather,
    fogDensity,
    sunElevation,
    terrain,
    physics,
    cameraMode,
    firstPersonSeated,
    localSensitivity,
    objects,
    events,
    experienceDuration,
    experienceMode,
    timelinePlaying,
    playbackSpeed,
    isTestScenario,
    maxActiveActors,
    localAudioMix,
    voicesEnabled,
    aiConsentGranted,
    selectedObjId,
    graphicsQuality,
    reducedEffects,
    footstepsOn,
    pauseOpen,
    activeFov,
    cameraBookmarks,
    pointsOfInterest,
    capturedFrames,
    tourPlaying,
    isFullscreen,
  };

  // Player kinematic state (restores seamlessly across orientation & view switches)
  const playerRef = useRef({
    x: initialHydrated.initialPlayerPose?.x ?? sessionRef?.current?.playerX ?? 0,
    y: initialHydrated.initialPlayerPose?.y ?? sessionRef?.current?.playerY ?? 0,
    vy: 0,
    z: initialHydrated.initialPlayerPose?.z ?? sessionRef?.current?.playerZ ?? 12,
    yaw: initialHydrated.initialPlayerPose?.yaw ?? sessionRef?.current?.playerYaw ?? 0,
    pitch: initialHydrated.initialPlayerPose?.pitch ?? sessionRef?.current?.playerPitch ?? -0.06,
    portalCooldown: 0,
    stepDistance: 0,
    tourTime: 0,
  });

  const inputRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    jumpQueued: false,
    joyX: 0,
    joyY: 0,
  });

  // Three.js imperative hooks
  const rebuildWorldRef = useRef<(() => void) | null>(null);
  const updateAtmosphereRef = useRef<(() => void) | null>(null);
  const updateQualityRef = useRef<(() => void) | null>(null);
  const updateSurfaceTextureRef = useRef<(() => void) | null>(null);
  const captureCanvasRef = useRef<(() => string | null) | null>(null);
  const pickObjectRef = useRef<((clientX: number, clientY: number) => void) | null>(null);
  const syncRenderRef = useRef<(() => void) | null>(null);
  const cameraSnapPendingRef = useRef<boolean>(true);
  const poseSnapPendingRef = useRef<boolean>(true);

  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const lookDragRef = useRef<{ x: number; y: number; startX: number; startY: number; id: number } | null>(null);

  const buildCurrentSceneState = useCallback((): ExplorerSceneState => {
    const s = stateRef.current;
    return {
      id: s.sceneId,
      name: s.sceneName.trim() || `Escenario ${BIOME_LABELS[s.biome]}`,
      dreamId: s.linkedDreamId,
      biome: s.biome,
      fogDensity: s.fogDensity,
      lightingPreset: s.lightingPreset,
      weather: s.weather,
      terrain: s.terrain,
      physics: s.physics,
      sunElevation: s.sunElevation,
      worldSummary: s.worldSummary,
      provenance: s.worldProvenance ?? 'confirmed_memory',
      objects: s.objects,
      events: s.events,
      experienceDuration: s.experienceDuration,
      defaultExperienceMode: s.experienceMode,
      isTestScenario: s.isTestScenario,
      cameraBookmarks: s.cameraBookmarks,
      pointsOfInterest: s.pointsOfInterest,
      capturedFrames: s.capturedFrames,
      updatedAt: new Date().toISOString(),
    };
  }, []);

  // Debounced auto-save when user edits objects, events, terrain, weather, or physics (strictly skipped for Test Scenario)
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (stateRef.current.isTestScenario) return;
    const timer = window.setTimeout(async () => {
      if (stateRef.current.isTestScenario) return;
      try {
        await onSaveScene(buildCurrentSceneState());
        setAutoSaveStatus('Guardado auto');
      } catch {
        // Ignore silent auto-save failure
      }
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [
    objects,
    events,
    terrain,
    weather,
    physics,
    lightingPreset,
    fogDensity,
    cameraBookmarks,
    pointsOfInterest,
    capturedFrames,
    isTestScenario,
  ]);

  const handleToggleDoor = useCallback(
    (door: ExplorerPlacedObject) => {
      const opening = !door.isOpen;
      audioEngine.playDoorSound(opening);
      commitObjects((prev) =>
        prev.map((o) => (o.id === door.id ? { ...o, isOpen: opening } : o))
      );
      showNotice(opening ? `Puerta «${door.label}» abierta.` : `Puerta «${door.label}» cerrada.`, 1800);
    },
    [commitObjects, showNotice]
  );
  const toggleDoorRef = useRef(handleToggleDoor);
  toggleDoorRef.current = handleToggleDoor;

  const handlePortalTravel = useCallback(
    (portal: ExplorerPlacedObject) => {
      audioEngine.playPortalChime();
      if (portal.targetSceneId) {
        const dest = savedScenes.find((s) => s.id === portal.targetSceneId);
        if (dest) {
          loadSceneIntoWorkspace(dest);
          showNotice(`Has atravesado «${portal.label}» hacia ${dest.name}.`);
          return;
        }
      }
      const target = portal.targetBiome ?? 'santuario_niebla';
      setBiome(target);
      setSceneName(`Escenario ${BIOME_LABELS[target]}`);
      setHistory(createHistoryStack(getDefaultBiomeObjects(target)));
      setSelectedObjId(null);
      playerRef.current.x = 0;
      playerRef.current.y = 0;
      playerRef.current.vy = 0;
      playerRef.current.z = 12;
      playerRef.current.yaw = 0;
      playerRef.current.portalCooldown = 2.6;
      showNotice(`Has atravesado «${portal.label}» hacia ${BIOME_LABELS[target]}.`);
    },
    [loadSceneIntoWorkspace, savedScenes, showNotice]
  );
  const portalTravelRef = useRef(handlePortalTravel);
  portalTravelRef.current = handlePortalTravel;

  // Mount Three.js engine ONCE (never tears down on React UI or fullscreen changes)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const initialProfile = getGraphicsProfileConfig(
      stateRef.current.graphicsQuality,
      isSoftwareGl,
      stateRef.current.reducedEffects
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: initialProfile.antialias,
        powerPreference:
          stateRef.current.graphicsQuality === 'low' ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglError('WebGL no está disponible en este dispositivo o navegador.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initialProfile.maxPixelRatio));
    renderer.shadowMap.enabled = initialProfile.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 520);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'oniria-3d-canvas');
    renderer.domElement.setAttribute('data-quality', stateRef.current.graphicsQuality);
    renderer.domElement.setAttribute('data-player-z', playerRef.current.z.toFixed(2));
    renderer.domElement.setAttribute('data-player-y', playerRef.current.y.toFixed(2));

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('El contexto 3D se suspendió temporalmente.');
    };
    const handleContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      stateRef.current.activeFov,
      (container.clientWidth || 800) / (container.clientHeight || 520),
      0.15,
      200
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = initialProfile.environmentIntensity;
    pmrem.dispose();

    const p0 = playerRef.current;
    const initCur = stateRef.current;
    const initCue =
      initCur.experienceMode === 'cinematografico' ? initCur.events[0]?.cameraCue : undefined;
    if (initCue) {
      camera.position.set(initCue.x, initCue.y, initCue.z);
      camera.lookAt(initCue.lookAtX, initCue.lookAtY, initCue.lookAtZ);
    } else if (initCur.cameraMode === 'first') {
      const eyeY = initCur.firstPersonSeated ? 1.24 : 1.68;
      camera.position.set(p0.x, p0.y + eyeY, p0.z);
      camera.lookAt(
        p0.x - Math.sin(p0.yaw) * 8,
        p0.y + eyeY + Math.sin(p0.pitch) * 8,
        p0.z - Math.cos(p0.yaw) * 8
      );
    } else {
      camera.position.set(p0.x + Math.sin(p0.yaw) * 6.2, 3.1, p0.z + Math.cos(p0.yaw) * 6.2);
      camera.lookAt(p0.x - Math.sin(p0.yaw) * 3.5, 1.8, p0.z - Math.cos(p0.yaw) * 3.5);
    }

    // 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x4c1d95, 0x0b2226, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xc4b5fd, 2.0);
    keyLight.position.set(22, 34, 18);
    keyLight.castShadow = initialProfile.shadowsEnabled;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 115;
    const d = 36;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 0.9);
    rimLight.position.set(-24, 16, -28);
    scene.add(rimLight);

    // Bright interior ceiling fill lights (active for interior_brillante scenes)
    const interiorLightA = new THREE.PointLight(0xfffdf8, 0, 15, 1.5);
    interiorLightA.position.set(-1.9, 3.15, -0.2);
    const interiorLightB = new THREE.PointLight(0xffffff, 0, 15, 1.5);
    interiorLightB.position.set(1.7, 3.15, 0.4);
    scene.add(interiorLightA, interiorLightB);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let groundTextures = createProceduralSurfaceTextures(
      stateRef.current.terrain.surfaceType,
      maxAniso
    );
    const mats: SharedMaterialSet = createSharedMaterials();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: groundTextures.map,
      bumpMap: groundTextures.bumpMap,
      bumpScale: 0.16,
      roughness: 0.94,
      metalness: 0.03,
      envMapIntensity: 0.18,
    });

    const worldGroup = new THREE.Group();
    const objectsGroup = new THREE.Group();
    scene.add(worldGroup);
    scene.add(objectsGroup);

    // Reflective water plane
    const waterGeo = new THREE.PlaneGeometry(240, 240, 1, 1);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x071d26,
      emissive: 0x04121b,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.35,
      envMapIntensity: 0.32,
      transparent: true,
      opacity: 0.86,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = stateRef.current.terrain.waterLevel;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Instanced starlight / weather particles (rain, ash, motes)
    const moteCount = 120;
    const moteGeo = new THREE.OctahedronGeometry(0.1, 0);
    const moteMat = new THREE.MeshBasicMaterial({ color: 0xd8b4fe });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    motes.frustumCulled = false;
    const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
      x: Math.sin(i * 12.9898) * 38,
      y: 1.5 + ((i * 7.3) % 14),
      z: Math.cos(i * 78.233) * 38,
      speed: 0.45 + (i % 5) * 0.16,
      phase: i * 0.7,
    }));
    for (let i = 0; i < moteCount; i++) {
      _tintColor.setHex(i % 2 === 0 ? 0xa78bfa : 0x34d399);
      motes.setColorAt(i, _tintColor);
    }
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
    scene.add(motes);

    // Localized Dream Fog patches (InstancedMesh enabled by Dream Physics)
    const fogCloudCount = 18;
    const fogCloudGeo = new THREE.DodecahedronGeometry(2.6, 1);
    const fogCloudMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d95,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.22,
      roughness: 1,
      depthWrite: false,
    });
    const fogClouds = new THREE.InstancedMesh(fogCloudGeo, fogCloudMat, fogCloudCount);
    fogClouds.frustumCulled = false;
    fogClouds.visible = false;
    scene.add(fogClouds);

    const avatar = buildDreamWalkerAvatar(mats, initialProfile.shadowsEnabled);
    scene.add(avatar);

    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 1.98, 28),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.visible = false;
    scene.add(selectionRing);

    let terrainMesh: THREE.Mesh | null = null;
    let perimeterTrunks: THREE.InstancedMesh | null = null;
    let perimeterCrownsLower: THREE.InstancedMesh | null = null;
    let perimeterCrownsUpper: THREE.InstancedMesh | null = null;

    const floatingAccents: THREE.Object3D[] = [];
    const portalVeils: THREE.Mesh[] = [];
    const flickerMeshes: THREE.Mesh[] = [];
    const objectMeshMap = new Map<string, { group: THREE.Group; item: ExplorerPlacedObject; baseY: number }>();

    const updateSurfaceTexture = () => {
      const nextTex = createProceduralSurfaceTextures(
        stateRef.current.terrain.surfaceType,
        maxAniso
      );
      groundTextures.map.dispose();
      groundTextures.bumpMap.dispose();
      groundTextures = nextTex;
      groundMat.map = nextTex.map;
      groundMat.bumpMap = nextTex.bumpMap;
      groundMat.needsUpdate = true;
    };

    const updateAtmosphere = () => {
      const cur = stateRef.current;
      const cfg = LIGHTING_CONFIGS[cur.lightingPreset];
      const isInteriorRoom = cur.objects.some((o) => o.kind === 'restaurante_interior');
      const isBrightInterior = cur.lightingPreset === 'interior_brillante';
      scene.background = new THREE.Color(cfg.skyHex);
      const weatherFogBoost =
        cur.weather === 'niebla_densa' ? 0.016 : cur.weather === 'tormenta' ? 0.01 : 0;
      scene.fog = new THREE.FogExp2(cfg.skyHex, Math.min(0.065, cur.fogDensity + weatherFogBoost));
      keyLight.color.setHex(cfg.keyHex);
      keyLight.intensity = cur.weather === 'tormenta' ? cfg.keyIntensity * 0.72 : cfg.keyIntensity;
      const elev = cur.sunElevation;
      keyLight.position.set(Math.cos(elev) * 32, Math.max(8, Math.sin(elev) * 44), 18);
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      hemiLight.intensity = cfg.hemiIntensity;
      rimLight.color.setHex(cfg.rimHex);
      interiorLightA.intensity = isBrightInterior ? 11.5 : 0;
      interiorLightB.intensity = isBrightInterior ? 11.5 : 0;
      groundMat.roughness = cur.terrain.surfaceType === 'ceramic' ? 0.36 : 0.94;
      groundMat.bumpScale = cur.terrain.surfaceType === 'ceramic' ? 0.035 : 0.16;
      groundMat.envMapIntensity = cur.terrain.surfaceType === 'ceramic' ? 0.35 : 0.18;
      groundMat.needsUpdate = true;
      waterMesh.position.y = cur.terrain.waterLevel;
      waterMesh.visible = !isInteriorRoom;
      fogClouds.visible = cur.physics.localizedFog && !cur.reducedEffects && !isInteriorRoom;
      if (isInteriorRoom) {
        motes.visible = false;
      }
    };

    const rebuildWorld = () => {
      if (terrainMesh) {
        worldGroup.remove(terrainMesh);
        terrainMesh.geometry.dispose();
        terrainMesh = null;
      }
      for (const inst of [perimeterTrunks, perimeterCrownsLower, perimeterCrownsUpper]) {
        if (inst) {
          worldGroup.remove(inst);
          inst.geometry.dispose();
        }
      }
      perimeterTrunks = null;
      perimeterCrownsLower = null;
      perimeterCrownsUpper = null;

      const cur = stateRef.current;
      const isInteriorRoom = cur.objects.some((o) => o.kind === 'restaurante_interior');
      const segs = cur.graphicsQuality === 'low' ? 32 : 48;
      const terrainGeo = new THREE.PlaneGeometry(140, 140, segs, segs);
      terrainGeo.rotateX(-Math.PI / 2);
      const posAttr = terrainGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        posAttr.setY(i, groundHeightAt(vx, vz, cur.biome, cur.terrain));
      }
      terrainGeo.computeVertexNormals();
      terrainMesh = new THREE.Mesh(terrainGeo, groundMat);
      terrainMesh.receiveShadow = true;
      worldGroup.add(terrainMesh);

      // Perimeter cypress grove via coordinated InstancedMeshes (omitted inside enclosed interior rooms)
      if (!isInteriorRoom) {
        const rimCount = cur.graphicsQuality === 'low' ? 28 : 48;
        const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 2.8, 6);
        trunkGeo.translate(0, 1.4, 0);
        const lowerGeo = new THREE.ConeGeometry(1.9, 3.8, 7);
        lowerGeo.translate(0, 4.0, 0);
        const upperGeo = new THREE.ConeGeometry(1.25, 3.4, 7);
        upperGeo.translate(0, 6.2, 0);

        perimeterTrunks = new THREE.InstancedMesh(trunkGeo, mats.woodDark, rimCount);
        perimeterCrownsLower = new THREE.InstancedMesh(lowerGeo, mats.foliageDeep, rimCount);
        perimeterCrownsUpper = new THREE.InstancedMesh(upperGeo, mats.foliageMist, rimCount);

        for (let i = 0; i < rimCount; i++) {
          const angle = (i / rimCount) * Math.PI * 2;
          const r = 44 + (i % 3) * 4.2;
          const px = Math.cos(angle) * r;
          const pz = Math.sin(angle) * r;
          const py = groundHeightAt(px, pz, cur.biome, cur.terrain) - 0.25;
          const s = 0.88 + ((i * 19) % 28) / 100;
          const sy = s * (0.92 + (i % 4) * 0.12);
          _dummy.position.set(px, py, pz);
          _dummy.rotation.set(0, angle, 0);
          _dummy.scale.set(s, sy, s);
          _dummy.updateMatrix();
          perimeterTrunks.setMatrixAt(i, _dummy.matrix);
          perimeterCrownsLower.setMatrixAt(i, _dummy.matrix);
          perimeterCrownsUpper.setMatrixAt(i, _dummy.matrix);

          _tintColor.setHex(i % 2 === 0 ? 0x133c39 : 0x1b2747);
          perimeterCrownsLower.setColorAt(i, _tintColor);
          _tintColor.setHex(i % 2 === 0 ? 0x1d5b54 : 0x2a3560);
          perimeterCrownsUpper.setColorAt(i, _tintColor);
        }
        for (const inst of [perimeterTrunks, perimeterCrownsLower, perimeterCrownsUpper]) {
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.computeBoundingSphere();
          worldGroup.add(inst);
        }
      }

      // Dispose & rebuild placed objects
      while (objectsGroup.children.length > 0) {
        const child = objectsGroup.children[0];
        objectsGroup.remove(child);
        disposeProceduralObjectGroup(child);
      }
      floatingAccents.length = 0;
      portalVeils.length = 0;
      flickerMeshes.length = 0;
      objectMeshMap.clear();

      const shadows = getGraphicsProfileConfig(
        cur.graphicsQuality,
        isSoftwareGl,
        cur.reducedEffects
      ).shadowsEnabled;

      for (const item of cur.objects) {
        const meshGroup = buildProceduralObject(item, mats, shadows);
        const baseY = groundHeightAt(item.x, item.z, cur.biome, cur.terrain) + (item.y ?? 0);
        meshGroup.position.set(item.x, baseY, item.z);
        meshGroup.rotation.y = item.rotationY;
        meshGroup.scale.set(
          item.scale * (item.scaleX ?? 1),
          item.scale * (item.scaleY ?? 1),
          item.scale * (item.scaleZ ?? 1)
        );
        meshGroup.userData.objectId = item.id;
        meshGroup.traverse((child) => {
          child.userData.objectId = item.id;
          if (child.userData.floatAccent) {
            child.userData.baseY = child.position.y;
            floatingAccents.push(child);
          }
          if (child.userData.portalVeil && (child as THREE.Mesh).isMesh) {
            portalVeils.push(child as THREE.Mesh);
          }
          if (child.userData.flickerBulb && (child as THREE.Mesh).isMesh) {
            flickerMeshes.push(child as THREE.Mesh);
          }
        });
        objectsGroup.add(meshGroup);
        objectMeshMap.set(item.id, { group: meshGroup, item, baseY });
      }

      updateAtmosphere();
      poseSnapPendingRef.current = true;
    };

    const updateQuality = () => {
      const profile = getGraphicsProfileConfig(
        stateRef.current.graphicsQuality,
        isSoftwareGl,
        stateRef.current.reducedEffects
      );
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio));
      renderer.shadowMap.enabled = profile.shadowsEnabled;
      keyLight.castShadow = profile.shadowsEnabled;
      scene.environmentIntensity = profile.environmentIntensity;
      const isInteriorRoom = stateRef.current.objects.some((o) => o.kind === 'restaurante_interior');
      motes.count = Math.min(moteCount, Math.max(profile.moteCount, stateRef.current.weather === 'lluvia' ? 60 : profile.moteCount));
      motes.visible =
        !isInteriorRoom &&
        (profile.moteCount > 0 || stateRef.current.weather === 'lluvia' || stateRef.current.weather === 'tormenta');
      renderer.domElement.setAttribute('data-quality', profile.quality);
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      renderer.setSize(w, h);
    };

    // High-res frame capture for Cinema Director (calls renderer.render right before toDataURL)
    captureCanvasRef.current = () => {
      try {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    // Click-to-select raycasting against placed objects
    pickObjectRef.current = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(objectsGroup.children, true);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.objectId as string | undefined;
        if (hitId) {
          setSelectedObjId(hitId);
        }
      }
    };

    rebuildWorldRef.current = rebuildWorld;
    updateAtmosphereRef.current = updateAtmosphere;
    updateQualityRef.current = updateQuality;
    updateSurfaceTextureRef.current = updateSurfaceTexture;

    rebuildWorld();
    updateQuality();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Keyboard listeners on window
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp') inputRef.current.forward = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') inputRef.current.backward = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') inputRef.current.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') inputRef.current.right = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inputRef.current.sprint = true;
      if (e.code === 'Space') {
        e.preventDefault();
        inputRef.current.jumpQueued = true;
      }
      if (e.code === 'KeyE') {
        const door = findNearbyDoor(
          { x: playerRef.current.x, z: playerRef.current.z },
          stateRef.current.objects
        );
        if (door) toggleDoorRef.current(door);
      }
      if (e.code === 'KeyH') setDockCollapsed((c) => !c);
      if (e.code === 'Escape' && stateRef.current.isFullscreen) {
        setPauseOpen((p) => !p);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') inputRef.current.forward = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') inputRef.current.backward = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') inputRef.current.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') inputRef.current.right = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inputRef.current.sprint = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let frameId = 0;
    let disposed = false;
    let isViewportVisible = true;
    let loopRunning = false;
    let lastTime = performance.now();
    let lastDoorCheck = 0;
    let lastTimelineUiSync = 0;
    let lastAppliedLighting: ExplorerLightingPreset | null = null;
    let lastAppliedFog = -1;

    const shouldRender = () =>
      !disposed && !document.hidden && (isViewportVisible || stateRef.current.isFullscreen);

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth || 800;
      const h = container.clientHeight || window.innerHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync =
        typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 90);
        return;
      }
      gl.flush();
      const poll = () => {
        if (!shouldRender()) {
          gl.deleteSync(sync);
          loopRunning = false;
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const stepAndRenderFrame = (dtOverride?: number) => {
      const now = performance.now();
      const dt =
        dtOverride !== undefined ? dtOverride : Math.min(0.08, Math.max(0, (now - lastTime) / 1000));
      if (dtOverride === undefined) {
        lastTime = now;
      }
      const elapsed = now * 0.001;

      const cur = stateRef.current;
      const player = playerRef.current;
      const inp = inputRef.current;

      if (!cur.pauseOpen) {
        // Horizontal movement with sprint + collisions
        const moveZ = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0) - inp.joyY;
        const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0) + inp.joyX;
        const isMoving = Math.abs(moveZ) > 0.02 || Math.abs(moveX) > 0.02;

        if (isMoving && !cur.tourPlaying) {
          const speed = inp.sprint ? 11.4 : 7.4;
          const len = Math.min(1, Math.hypot(moveX, moveZ));
          const mag = Math.max(0.001, Math.hypot(moveX, moveZ));
          const normX = moveX / mag;
          const normZ = moveZ / mag;

          const forwardX = -Math.sin(player.yaw);
          const forwardZ = -Math.cos(player.yaw);
          const rightX = Math.cos(player.yaw);
          const rightZ = -Math.sin(player.yaw);

          const prevX = player.x;
          const prevZ = player.z;
          const desiredX = player.x + (forwardX * normZ + rightX * normX) * speed * len * dt;
          const desiredZ = player.z + (forwardZ * normZ + rightZ * normX) * speed * len * dt;

          const colliders = buildCollidersFromObjects(cur.objects);
          const resolved = resolvePlayerMovement({ x: desiredX, z: desiredZ }, 0.65, colliders);
          player.x = resolved.x;
          player.z = resolved.z;

          const stepped = Math.hypot(player.x - prevX, player.z - prevZ);
          player.stepDistance += stepped;
        }

        // Walkable surface & stair climbing + vertical jump / reduced gravity / float physics
        const support = getSupportElevationAt(
          player.x,
          player.z,
          cur.biome,
          cur.objects,
          cur.terrain
        );
        const vert = stepVerticalPhysics({
          y: player.y,
          vy: player.vy,
          supportY: support.elevation,
          jumpRequested: inp.jumpQueued,
          reducedGravity: cur.physics.reducedGravity,
          floating: cur.physics.floating,
          dt,
        });
        inp.jumpQueued = false;
        player.y = vert.y;
        player.vy = vert.vy;

        // Procedural surface-aware footstep SFX when grounded & moving
        const strideLen = inp.sprint ? 2.4 : 2.1;
        if (vert.grounded && player.stepDistance >= strideLen) {
          player.stepDistance = 0;
          if (cur.footstepsOn) {
            audioEngine.playFootstep(support.surface, inp.sprint);
          }
        }

        // Periodic nearby door check (throttled ~5Hz so React HUD stays fast)
        if (now - lastDoorCheck > 200) {
          lastDoorCheck = now;
          const near = findNearbyDoor({ x: player.x, z: player.z }, cur.objects);
          setNearbyDoor((prev) => (prev?.id === near?.id && prev?.isOpen === near?.isOpen ? prev : near));
        }

        // Portal check
        if (player.portalCooldown > 0) {
          player.portalCooldown = Math.max(0, player.portalCooldown - dt);
        } else if (cur.physics.portalsEnabled) {
          const hitPortal = checkPortalTrigger({ x: player.x, z: player.z }, cur.objects);
          if (hitPortal) {
            portalTravelRef.current(hitPortal);
          }
        }
      }

      // Advance Living Dreams timeline when playing (deterministic time source)
      if (!cur.pauseOpen && cur.timelinePlaying && cur.experienceMode !== 'exploracion_libre') {
        timelineRef.current.time += dt * cur.playbackSpeed;
        if (timelineRef.current.time >= cur.experienceDuration) {
          timelineRef.current.time = cur.experienceDuration;
          setTimelinePlaying(false);
          voiceEngine.stop();
        }
      }

      const evalScene: ExplorerSceneState = {
        id: cur.sceneId,
        name: cur.sceneName,
        biome: cur.biome,
        fogDensity: cur.fogDensity,
        lightingPreset: cur.lightingPreset,
        weather: cur.weather,
        terrain: cur.terrain,
        physics: cur.physics,
        objects: cur.objects,
        events: cur.events,
        experienceDuration: cur.experienceDuration,
        defaultExperienceMode: cur.experienceMode,
        isTestScenario: cur.isTestScenario,
        updatedAt: '',
      };

      const livingSnap = evaluateLivingDreamAtTime(evalScene, timelineRef.current.time, {
        mode: cur.experienceMode,
        playerPos: { x: player.x, z: player.z },
        triggeredEventIds: triggeredEventIdsRef.current,
      });

      // Keep spatial audio listener synced with player/camera
      audioEngine.updateListener(player.x, player.y + 1.6, player.z, player.yaw);

      // Apply dynamic lighting / fog overrides from active or completed timeline events
      const effLighting = livingSnap.ambientOverride.lightingPreset ?? cur.lightingPreset;
      const effWeather = livingSnap.ambientOverride.weather ?? cur.weather;
      const effFogBase = livingSnap.ambientOverride.fogDensity ?? cur.fogDensity;
      if (effLighting !== lastAppliedLighting || Math.abs(effFogBase - lastAppliedFog) > 0.0005) {
        lastAppliedLighting = effLighting;
        lastAppliedFog = effFogBase;
        const cfg = LIGHTING_CONFIGS[effLighting];
        scene.background = new THREE.Color(cfg.skyHex);
        const weatherFogBoost =
          effWeather === 'niebla_densa' ? 0.016 : effWeather === 'tormenta' ? 0.01 : 0;
        scene.fog = new THREE.FogExp2(cfg.skyHex, Math.min(0.065, effFogBase + weatherFogBoost));
        keyLight.color.setHex(cfg.keyHex);
        keyLight.intensity = effWeather === 'tormenta' ? cfg.keyIntensity * 0.72 : cfg.keyIntensity;
        hemiLight.color.setHex(cfg.hemiSky);
        hemiLight.groundColor.setHex(cfg.hemiGround);
        hemiLight.intensity = cfg.hemiIntensity;
        rimLight.color.setHex(cfg.rimHex);
        interiorLightA.intensity = effLighting === 'interior_brillante' ? 11.5 : 0;
        interiorLightB.intensity = effLighting === 'interior_brillante' ? 11.5 : 0;
      }

      // Trigger spatial SFX cues once per active event entry
      const primaryActiveEv = livingSnap.activeEvents[livingSnap.activeEvents.length - 1];
      if (primaryActiveEv && lastCueEventRef.current !== primaryActiveEv.id) {
        lastCueEventRef.current = primaryActiveEv.id;
        const cue = livingSnap.ambientOverride.soundCue;
        const firstActor = primaryActiveEv.actorIds[0]
          ? livingSnap.actors[primaryActiveEv.actorIds[0]]
          : undefined;
        const srcPt = firstActor ? { x: firstActor.x, y: firstActor.y + 1, z: firstActor.z } : undefined;
        if (cue === 'animal' && livingSnap.ambientOverride.animalSoundSpecies) {
          audioEngine.playAnimalSound(livingSnap.ambientOverride.animalSoundSpecies, srcPt);
        } else if (cue === 'portal') {
          audioEngine.playPortalChime(srcPt);
        } else if (cue === 'pasos' && cur.footstepsOn) {
          audioEngine.playFootstep(cur.terrain.surfaceType, false, srcPt);
        } else if (cue === 'puerta') {
          audioEngine.playDoorSound(true, srcPt);
        } else if (primaryActiveEv.specialEffect && primaryActiveEv.specialEffect.type !== 'ninguno') {
          audioEngine.playDreamShiftCue(srcPt);
        }
      } else if (!primaryActiveEv) {
        lastCueEventRef.current = null;
      }

      // Trigger synthetic voice synthesis strictly for the single active speaker
      if (livingSnap.activeDialogue && cur.experienceMode !== 'exploracion_libre') {
        const dlg = livingSnap.activeDialogue;
        const spkActor = livingSnap.actors[dlg.speakerActorId];
        const spkObj = cur.objects.find((o) => o.id === dlg.speakerActorId);
        const voiceProf = dlg.voiceProfile ?? spkObj?.characterMeta?.voiceIdentity;
        if (cur.timelinePlaying && cur.voicesEnabled && lastSpokenEventRef.current !== dlg.eventId) {
          lastSpokenEventRef.current = dlg.eventId;
          const spatial = audioEngine.computeSpatialGainAndPan(
            spkActor ? { x: spkActor.x, y: spkActor.y + 1.5, z: spkActor.z } : undefined
          );
          // FER Neural Voice Engine runs on-device: no network or external consent required.
          const useNeural = voiceProf?.engine !== 'local_browser';
          const speakPayload = {
            utteranceKey: `${cur.sceneId}_${dlg.eventId}`,
            speakerActorId: dlg.speakerActorId,
            speakerName: dlg.speakerName,
            text: dlg.text,
            profile: voiceProf,
            emotionOverride: dlg.emotion,
            channelVolume: cur.localAudioMix.voices,
            distanceAttenuation: spatial.gain,
          };
          if (useNeural) {
            void voiceEngine
              .speakDialogueNeural({ ...speakPayload, fallbackToLocal: true })
              .catch(() => {
                // Local fallback already handled inside speakDialogueNeural
              });
          } else {
            voiceEngine.speakDialogue(speakPayload);
          }
        }
      } else if (lastSpokenEventRef.current !== null) {
        lastSpokenEventRef.current = null;
        voiceEngine.stop();
      }

      // Throttled React UI sync (~8Hz) for timeline scrubber, subtitle & disclosure banner
      if (now - lastTimelineUiSync > 125) {
        lastTimelineUiSync = now;
        const tRounded = Number(timelineRef.current.time.toFixed(1));
        setTimelineTime((prev) => (Math.abs(prev - tRounded) >= 0.1 ? tRounded : prev));

        if (livingSnap.activeDialogue) {
          const dlg = livingSnap.activeDialogue;
          const spkObj = cur.objects.find((o) => o.id === dlg.speakerActorId);
          const prof = dlg.voiceProfile ?? spkObj?.characterMeta?.voiceIdentity;
          const disclosure =
            prof?.disclosureLabel ||
            (prof?.isRealPersonRecreation
              ? prof.authorizationConfirmed
                ? 'Recreación vocal sintética autorizada'
                : 'Voz sintética genérica (sin autorización)'
              : 'Recreación vocal sintética');
          setActiveDialogueUI((prev) =>
            prev?.speakerActorId === dlg.speakerActorId && prev?.text === dlg.text
              ? prev
              : {
                  speakerActorId: dlg.speakerActorId,
                  speakerName: dlg.speakerName,
                  text: dlg.text,
                  disclosureLabel: disclosure,
                }
          );
        } else {
          setActiveDialogueUI((prev) => (prev === null ? prev : null));
        }

        setActiveSpecialLabelUI((prev) =>
          prev === livingSnap.activeSpecialLabel ? prev : livingSnap.activeSpecialLabel
        );
        const wakeRounded = Number(livingSnap.wakeFadeOpacity.toFixed(2));
        setWakeFadeOpacity((prev) => (Math.abs(prev - wakeRounded) > 0.01 ? wakeRounded : prev));
        setPendingPromptUI((prev) =>
          prev?.eventId === livingSnap.pendingProximityPrompt?.eventId
            ? prev
            : livingSnap.pendingProximityPrompt
        );
      }

      // Avatar positioning
      avatar.position.set(player.x, player.y, player.z);
      avatar.rotation.y = player.yaw + Math.PI;
      avatar.visible =
        cur.cameraMode === 'third' && !cur.tourPlaying && cur.experienceMode !== 'cinematografico';

      // Camera: Cinematic Mode Cue OR Automated Cinema Tour OR Player 1st/3rd Person
      const snapCam = cameraSnapPendingRef.current;
      const dampFactor = snapCam ? 1 : 1 - Math.exp(-8 * dt);
      let targetFov = cur.activeFov;

      if (cur.experienceMode === 'cinematografico' && livingSnap.activeCameraCue) {
        const cue = livingSnap.activeCameraCue;
        _camDesired.set(cue.x, cue.y, cue.z);
        camera.position.lerp(_camDesired, dampFactor);
        _lookTarget.set(cue.lookAtX, cue.lookAtY, cue.lookAtZ);
        camera.lookAt(_lookTarget);
        targetFov = cue.fov ?? 46;
      } else if (cur.tourPlaying && cur.cameraBookmarks.length >= 2) {
        player.tourTime = (player.tourTime + dt * 0.08) % 1;
        const tourPose = evaluateCameraPath(cur.cameraBookmarks, player.tourTime);
        if (tourPose) {
          _camDesired.set(tourPose.x, tourPose.y, tourPose.z);
          camera.position.lerp(_camDesired, dampFactor);
          _lookTarget.set(
            tourPose.x - Math.sin(tourPose.yaw) * Math.cos(tourPose.pitch) * 10,
            tourPose.y + Math.sin(tourPose.pitch) * 10,
            tourPose.z - Math.cos(tourPose.yaw) * Math.cos(tourPose.pitch) * 10
          );
          camera.lookAt(_lookTarget);
          targetFov = tourPose.fov;
        }
      } else if (cur.cameraMode === 'first') {
        const seatedEye =
          cur.firstPersonSeated && Math.hypot(player.x, player.z - 1.35) < 1.15 ? 1.24 : 1.68;
        _camDesired.set(player.x, player.y + seatedEye, player.z);
        camera.position.lerp(_camDesired, dampFactor);
        _lookTarget.set(
          player.x - Math.sin(player.yaw) * Math.cos(player.pitch) * 8,
          player.y + seatedEye + Math.sin(player.pitch) * 8,
          player.z - Math.cos(player.yaw) * Math.cos(player.pitch) * 8
        );
        camera.lookAt(_lookTarget);
      } else {
        const camDist = 6.2;
        const desiredCamX = player.x + Math.sin(player.yaw) * camDist;
        const desiredCamZ = player.z + Math.cos(player.yaw) * camDist;
        const camGround = Math.max(
          cur.terrain.waterLevel + 0.5,
          groundHeightAt(desiredCamX, desiredCamZ, cur.biome, cur.terrain)
        );
        const desiredCamY = Math.max(camGround + 1.4, player.y + 2.9 - player.pitch * 4.5);
        _camDesired.set(desiredCamX, desiredCamY, desiredCamZ);
        camera.position.lerp(_camDesired, dampFactor);
        _lookTarget.set(
          player.x - Math.sin(player.yaw) * 3.5,
          player.y + 1.5,
          player.z - Math.cos(player.yaw) * 3.5
        );
        camera.lookAt(_lookTarget);
      }
      if (snapCam) cameraSnapPendingRef.current = false;

      // Dream Physics: Optional subtle visual distortion (dream FOV breathing)
      const distortionOffset = cur.physics.visualDistortion ? Math.sin(elapsed * 1.1) * 4.5 : 0;
      const desiredFov = Math.max(26, Math.min(92, targetFov + distortionOffset));
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, 0.12);
        camera.updateProjectionMatrix();
      }

      // Update camera frustum once per frame for off-screen actor animation culling
      camera.updateMatrixWorld();
      _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreenMatrix);

      // Dream Physics: Progressive atmosphere shift
      if (cur.physics.progressiveAtmosphere && scene.fog instanceof THREE.FogExp2) {
        const cfg = LIGHTING_CONFIGS[effLighting];
        _skyA.setHex(cfg.skyHex);
        const blend = (Math.sin(elapsed * 0.22) + 1) * 0.28;
        _skyA.lerp(_skyB, blend);
        scene.background = _skyA;
        scene.fog.color.copy(_skyA);
      }

      // Dream Physics + Living Dreams Articulated Human/Animal Rigs (with frustum culling, LOD & actor cap)
      let objIdx = 0;
      let simulatedActorsCount = 0;
      const actorBudget = Math.max(2, Math.min(16, cur.maxActiveActors));
      const nowMs = Date.now();
      const snapPose = poseSnapPendingRef.current;

      objectMeshMap.forEach(({ group, item, baseY }) => {
        objIdx++;
        const actorRig = group.userData.actorRig as HumanCharacterRig | AnimalRig | undefined;

        if (actorRig) {
          const evalActor = livingSnap.actors[item.id];
          const ax = evalActor ? evalActor.x : item.x;
          const az = evalActor ? evalActor.z : item.z;
          const groundY = groundHeightAt(ax, az, cur.biome, cur.terrain);
          const ay =
            groundY +
            (evalActor ? evalActor.y + evalActor.floatingOffset : item.y ?? 0) +
            (cur.physics.floating || item.floating ? Math.sin(elapsed * 1.4 + objIdx) * 0.35 : 0);

          group.position.set(ax, ay, az);
          group.rotation.y = evalActor ? evalActor.rotationY : item.rotationY;
          group.visible = evalActor ? evalActor.visible : true;

          // Distance LOD + frustum culling + maxActiveActors budget
          _actorPosScratch.set(ax, ay + 1.0, az);
          const distToCam = camera.position.distanceTo(_actorPosScratch);
          const inView = snapPose || _frustum.containsPoint(_actorPosScratch) || distToCam < 6.5;

          if (group.visible && inView && simulatedActorsCount < actorBudget) {
            simulatedActorsCount++;

            let lookTargetVec: THREE.Vector3 | null = null;
            if (evalActor?.lookAtActorId && livingSnap.actors[evalActor.lookAtActorId]) {
              const targetA = livingSnap.actors[evalActor.lookAtActorId];
              _lookAtPosScratch.set(
                targetA.x,
                groundHeightAt(targetA.x, targetA.z, cur.biome, cur.terrain) + 1.45,
                targetA.z
              );
              lookTargetVec = _lookAtPosScratch;
            }

            if (actorRig.kind === 'human') {
              // Resolve chair / wooden stool seat height if seated on a seat object
              let seatHeight: number | undefined;
              if (evalActor?.seatObjectId) {
                const seatObj = cur.objects.find((o) => o.id === evalActor.seatObjectId);
                if (seatObj) {
                  seatHeight = (seatObj.kind === 'banco_madera' ? 0.58 : 0.48) * seatObj.scale;
                }
              }

              // Strict single-speaker mouth sync: ONLY the active speaker moves their mouth!
              let mouthLevel = 0;
              if (evalActor?.isSpeaking) {
                const engineMouth = voiceEngine.getMouthOpenLevel(item.id, nowMs);
                const fallbackSyllable =
                  Math.abs(Math.sin(elapsed * 13.5)) * 0.58 +
                  Math.abs(Math.sin(elapsed * 7.8)) * 0.32;
                mouthLevel = engineMouth > 0.02 ? engineMouth : fallbackSyllable;
              }

              updateHumanCharacterRig(actorRig, {
                dt,
                elapsed,
                animation:
                  (evalActor?.animation as Parameters<typeof updateHumanCharacterRig>[1]['animation']) ??
                  item.characterMeta?.animation ??
                  'respirar',
                moveSpeed: evalActor?.movingSpeed ?? 0,
                mouthOpenLevel: mouthLevel,
                lookAtWorldPos: lookTargetVec,
                seatHeight,
                opacity: evalActor?.opacity ?? 1,
                lodLow: distToCam > 16 || cur.graphicsQuality === 'low',
                snap: snapPose,
              });
            } else {
              updateAnimalRig(actorRig, {
                dt,
                elapsed,
                behavior:
                  (evalActor?.animation as Parameters<typeof updateAnimalRig>[1]['behavior']) ??
                  item.characterMeta?.animalBehavior ??
                  'observar',
                moveSpeed: evalActor?.movingSpeed ?? 0,
                lookAtWorldPos: lookTargetVec,
                opacity: evalActor?.opacity ?? 1,
              });
            }
          }
          return;
        }

        // Standard non-actor world objects: check carriedProps, timeline doorStates & objectVisibility
        let carrierActorId: string | null = null;
        for (const [actorId, carriedObjId] of Object.entries(livingSnap.carriedProps)) {
          if (carriedObjId === item.id) {
            carrierActorId = actorId;
            break;
          }
        }

        if (carrierActorId && livingSnap.actors[carrierActorId]) {
          const carrier = livingSnap.actors[carrierActorId];
          const cGround = groundHeightAt(carrier.x, carrier.z, cur.biome, cur.terrain);
          const forwardOffset = 0.44;
          group.position.set(
            carrier.x + Math.sin(carrier.rotationY) * forwardOffset,
            cGround + carrier.y + 1.04,
            carrier.z + Math.cos(carrier.rotationY) * forwardOffset
          );
          group.rotation.y = carrier.rotationY;
        } else {
          group.position.x = item.x;
          group.position.z = item.z;
          group.rotation.y = item.rotationY;
          if (cur.physics.floating || item.floating) {
            group.position.y =
              baseY + Math.sin(elapsed * 1.4 + objIdx) * 0.35 + (item.floating ? 0.5 : 0);
          } else {
            group.position.y = baseY;
          }
        }

        // Smoothly animate hinged doors controlled by timeline events or manual toggle
        if (item.kind === 'puerta') {
          const timelineDoorOpen = livingSnap.doorStates[item.id];
          const targetOpen = timelineDoorOpen !== undefined ? timelineDoorOpen : Boolean(item.isOpen);
          const targetAngle = targetOpen ? -Math.PI * 0.48 : 0;
          group.children.forEach((child) => {
            if (child.userData.doorPivot) {
              child.rotation.y = snapPose
                ? targetAngle
                : THREE.MathUtils.lerp(
                    child.rotation.y,
                    targetAngle,
                    1 - Math.exp(-7 * dt)
                  );
            }
          });
        }

        const transformMul = livingSnap.spaceTransformScale;
        if (cur.physics.scaleShifts || transformMul !== 1) {
          const pulse =
            (cur.physics.scaleShifts ? 1 + Math.sin(elapsed * 0.9 + objIdx * 0.6) * 0.07 : 1) *
            transformMul;
          group.scale.set(
            item.scale * (item.scaleX ?? 1) * pulse,
            item.scale * (item.scaleY ?? 1) * pulse,
            item.scale * (item.scaleZ ?? 1) * pulse
          );
        }

        const timelineVis = livingSnap.objectVisibility[item.id];
        if (timelineVis === false) {
          group.visible = false;
        } else if (cur.physics.phasingObjects && (item.phasing || objIdx % 5 === 0)) {
          const phaseVal = Math.sin(elapsed * 1.2 + objIdx * 1.7);
          group.visible = phaseVal > -0.25;
        } else {
          group.visible = true;
        }
      });

      // Dream Physics: Flickering lights, lightning flash & portal highlight
      if (cur.physics.flickeringLights || effWeather === 'tormenta' || livingSnap.activePortalHighlight) {
        const flicker =
          effWeather === 'tormenta' && Math.sin(elapsed * 17.3) > 0.96
            ? 2.8
            : 0.72 + Math.abs(Math.sin(elapsed * 13.7)) * 0.65;
        mats.emissiveWarm.emissiveIntensity = flicker;
        mats.emissiveViolet.emissiveIntensity =
          (livingSnap.activePortalHighlight ? 1.85 : 0.85) + Math.abs(Math.cos(elapsed * 9.3)) * 0.55;
      } else {
        mats.emissiveWarm.emissiveIntensity = 1.25;
        mats.emissiveViolet.emissiveIntensity = 1.35;
      }

      // Dream Physics: Localized fog clouds drift
      if (fogClouds.visible) {
        for (let i = 0; i < fogCloudCount; i++) {
          const ang = (i / fogCloudCount) * Math.PI * 2 + elapsed * 0.04;
          const r = 9 + (i % 4) * 7.5;
          _dummy.position.set(
            Math.cos(ang) * r,
            1.2 + Math.sin(elapsed * 0.5 + i) * 0.4,
            Math.sin(ang) * r
          );
          _dummy.rotation.set(0, elapsed * 0.1 + i, 0);
          _dummy.scale.set(1.6, 0.55, 1.4);
          _dummy.updateMatrix();
          fogClouds.setMatrixAt(i, _dummy.matrix);
        }
        fogClouds.instanceMatrix.needsUpdate = true;
      }

      // Accents, portal veils & weather/starlight particles
      for (let i = 0; i < floatingAccents.length; i++) {
        const obj = floatingAccents[i];
        obj.rotation.y += dt * 0.9;
        obj.position.y = (obj.userData.baseY as number) + Math.sin(elapsed * 2 + i) * 0.14;
      }
      for (let i = 0; i < portalVeils.length; i++) {
        portalVeils[i].rotation.z += dt * (livingSnap.activePortalHighlight ? 1.6 : 0.45);
      }

      const isRain = effWeather === 'lluvia' || effWeather === 'tormenta';
      const isAsh = effWeather === 'ceniza';
      for (let i = 0; i < motes.count; i++) {
        const m = moteSeeds[i];
        if (isRain) {
          const dropY = 14 - ((elapsed * 14 * m.speed + m.y) % 14);
          _dummy.position.set(m.x, dropY, m.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(0.25, 3.6, 0.25);
        } else if (isAsh) {
          const fallY = 12 - ((elapsed * 1.8 * m.speed + m.y) % 12);
          _dummy.position.set(m.x + Math.sin(elapsed + m.phase) * 1.4, fallY, m.z);
          _dummy.rotation.set(elapsed, elapsed * 0.5, 0);
          _dummy.scale.setScalar(0.8);
        } else {
          _dummy.position.set(
            m.x + Math.sin(elapsed * 0.25 + m.phase) * 0.9,
            m.y + Math.sin(elapsed * m.speed + m.phase) * 0.7,
            m.z
          );
          _dummy.rotation.set(elapsed * 0.4, elapsed * 0.6, 0);
          _dummy.scale.setScalar(1);
        }
        _dummy.updateMatrix();
        motes.setMatrixAt(i, _dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      // Selection ring
      const selObj = cur.selectedObjId
        ? cur.objects.find((o) => o.id === cur.selectedObjId)
        : null;
      if (selObj) {
        const selEval = livingSnap.actors[selObj.id];
        const sx = selEval ? selEval.x : selObj.x;
        const sz = selEval ? selEval.z : selObj.z;
        selectionRing.visible = true;
        selectionRing.position.set(
          sx,
          groundHeightAt(sx, sz, cur.biome, cur.terrain) + (selObj.y ?? 0) + 0.07,
          sz
        );
        selectionRing.scale.setScalar(selObj.scale);
      } else {
        selectionRing.visible = false;
      }

      // Persist live state to sessionRef for rotation / view continuity
      if (sessionRef) {
        sessionRef.current = {
          sceneId: cur.sceneId,
          sceneName: cur.sceneName,
          dreamId: cur.linkedDreamId,
          biome: cur.biome,
          lightingPreset: cur.lightingPreset,
          weather: cur.weather,
          fogDensity: cur.fogDensity,
          terrain: cur.terrain,
          physics: cur.physics,
          sunElevation: cur.sunElevation,
          cameraMode: cur.cameraMode,
          playerX: player.x,
          playerY: player.y,
          playerZ: player.z,
          playerYaw: player.yaw,
          playerPitch: player.pitch,
          isFullscreen: cur.isFullscreen,
          objects: cur.objects,
          events: cur.events,
          experienceMode: cur.experienceMode,
          timelineTime: timelineRef.current.time,
          isTestScenario: cur.isTestScenario,
          cameraBookmarks: cur.cameraBookmarks,
          pointsOfInterest: cur.pointsOfInterest,
          capturedFrames: cur.capturedFrames,
          worldSummary: cur.worldSummary,
          provenance: cur.worldProvenance,
        };
      }
      renderer.domElement.setAttribute('data-player-z', player.z.toFixed(2));
      renderer.domElement.setAttribute('data-player-y', player.y.toFixed(2));
      renderer.domElement.setAttribute('data-fullscreen', cur.isFullscreen ? 'true' : 'false');
      renderer.domElement.setAttribute('data-timeline-time', timelineRef.current.time.toFixed(2));
      renderer.domElement.setAttribute('data-experience-mode', cur.experienceMode);
      renderer.domElement.setAttribute(
        'data-active-speaker',
        livingSnap.activeDialogue?.speakerActorId ?? ''
      );
      renderer.domElement.setAttribute(
        'data-test-scenario',
        cur.isTestScenario ? 'true' : 'false'
      );

      if (snapPose) poseSnapPendingRef.current = false;

      renderer.render(scene, camera);
    };

    const tick = () => {
      if (!shouldRender()) {
        loopRunning = false;
        return;
      }
      loopRunning = true;
      stepAndRenderFrame();

      if (!shouldRender()) {
        loopRunning = false;
        return;
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const resumeIfNeeded = () => {
      if (shouldRender() && !loopRunning) {
        lastTime = performance.now();
        tick();
      }
    };

    syncRenderRef.current = () => {
      if (disposed) return;
      const cur = stateRef.current;
      renderer.domElement.setAttribute('data-timeline-time', timelineRef.current.time.toFixed(2));
      renderer.domElement.setAttribute('data-experience-mode', cur.experienceMode);
      renderer.domElement.setAttribute('data-test-scenario', cur.isTestScenario ? 'true' : 'false');
      if (!loopRunning && shouldRender()) {
        lastTime = performance.now();
        tick();
      } else if (!disposed) {
        stepAndRenderFrame(0);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        loopRunning = false;
      } else {
        resumeIfNeeded();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const interObs =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isViewportVisible =
                stateRef.current.isFullscreen || entries.some((entry) => entry.isIntersecting);
              if (!shouldRender()) {
                cancelAnimationFrame(frameId);
                clearTimeout(frameId);
                loopRunning = false;
              } else {
                resumeIfNeeded();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    interObs?.observe(container);

    tick();

    return () => {
      disposed = true;
      loopRunning = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      interObs?.disconnect();
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      while (objectsGroup.children.length > 0) {
        const child = objectsGroup.children[0];
        objectsGroup.remove(child);
        disposeProceduralObjectGroup(child);
      }
      if (terrainMesh) terrainMesh.geometry.dispose();
      for (const inst of [perimeterTrunks, perimeterCrownsLower, perimeterCrownsUpper]) {
        if (inst) inst.geometry.dispose();
      }
      selectionRing.geometry.dispose();
      (selectionRing.material as THREE.Material).dispose();
      fogCloudGeo.dispose();
      fogCloudMat.dispose();
      envTarget.dispose();
      groundTextures.map.dispose();
      groundTextures.bumpMap.dispose();
      groundMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      renderer.dispose();
      audioEngine.stop();
      voiceEngine.stop();
    };
  }, [contextLossCounter]);

  // Reactive scene sync hooks
  useEffect(() => {
    rebuildWorldRef.current?.();
    syncRenderRef.current?.();
  }, [biome, objects, terrain.roughness, terrain.hillScale]);

  useEffect(() => {
    updateSurfaceTextureRef.current?.();
  }, [terrain.surfaceType]);

  useEffect(() => {
    updateAtmosphereRef.current?.();
  }, [lightingPreset, weather, fogDensity, sunElevation, terrain.waterLevel, physics.localizedFog]);

  useEffect(() => {
    updateQualityRef.current?.();
  }, [graphicsQuality, reducedEffects, weather]);

  useEffect(() => {
    syncRenderRef.current?.();
  }, [isTestScenario, experienceMode, timelineTime, events]);

  // Editor handlers
  const handleAddObjectInFront = (kind: EditableObjectKind) => {
    const p = playerRef.current;
    const dist = 5.5;
    const rawX = p.x - Math.sin(p.yaw) * dist;
    const rawZ = p.z - Math.cos(p.yaw) * dist;
    const x = snapToGrid(rawX, gridSnap);
    const z = snapToGrid(rawZ, gridSnap);
    const otherBiomes = (['santuario_niebla', 'lago_esmeralda', 'ciudad_arcos'] as ExplorerBiome[]).filter(
      (b) => b !== biome
    );

    const item: ExplorerPlacedObject = {
      id: generateId('obj'),
      kind,
      label: `${OBJECT_KIND_LABELS[kind]} ${objects.length + 1}`,
      x,
      y: 0,
      z,
      rotationY: Number(p.yaw.toFixed(2)),
      scale: 1,
      origin: 'recalled',
      isOpen: kind === 'puerta' ? false : undefined,
      targetBiome: kind === 'portal' ? otherBiomes[0] : undefined,
    };
    commitObjects((prev) => [...prev, item]);
    setSelectedObjId(item.id);
  };

  const handleUpdateSelected = (patch: Partial<ExplorerPlacedObject>) => {
    if (!selectedObjId) return;
    commitObjects((prev) => prev.map((o) => (o.id === selectedObjId ? { ...o, ...patch } : o)));
  };

  const handleNudgeSelected = (dx: number, dy: number, dz: number) => {
    if (!selectedObjId) return;
    commitObjects((prev) =>
      prev.map((o) =>
        o.id === selectedObjId
          ? {
              ...o,
              x: snapToGrid(Math.max(-40, Math.min(40, o.x + dx)), gridSnap),
              y: Number(Math.max(-2, Math.min(16, (o.y ?? 0) + dy)).toFixed(2)),
              z: snapToGrid(Math.max(-40, Math.min(40, o.z + dz)), gridSnap),
            }
          : o
      )
    );
  };

  const handleDuplicateSelected = () => {
    const sel = objects.find((o) => o.id === selectedObjId);
    if (!sel) return;
    const copy: ExplorerPlacedObject = {
      ...sel,
      id: generateId('obj'),
      label: `${sel.label} (copia)`,
      x: snapToGrid(Math.min(40, sel.x + (gridSnap || 2.0)), gridSnap),
    };
    commitObjects((prev) => [...prev, copy]);
    setSelectedObjId(copy.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedObjId) return;
    commitObjects((prev) => prev.filter((o) => o.id !== selectedObjId));
    setSelectedObjId(null);
  };

  const handlePlaceMemoryActor = (mem: MemoryItem) => {
    const p = playerRef.current;
    const dist = 4.6;
    const x = snapToGrid(p.x - Math.sin(p.yaw) * dist, gridSnap);
    const z = snapToGrid(p.z - Math.cos(p.yaw) * dist, gridSnap);
    const isHuman = mem.category === 'personas';
    const item: ExplorerPlacedObject = {
      id: generateId(isHuman ? 'actor' : 'animal'),
      kind: isHuman ? 'personaje' : 'animal',
      label: mem.name,
      x,
      y: 0,
      z,
      rotationY: Number((p.yaw + Math.PI).toFixed(2)),
      scale: 1,
      origin: 'recalled',
      characterMeta: {
        role: mem.description.slice(0, 44) || mem.name,
        stance: 'idle',
        animationTrack: isHuman ? 'living_dreams_v04' : 'animal_v04',
        linkedMemoryId: mem.id,
        humanProfile: isHuman ? mem.characterProfile : undefined,
        animation: isHuman ? 'respirar' : undefined,
        animalProfile: !isHuman ? mem.animalProfile : undefined,
        animalBehavior: !isHuman ? mem.animalProfile?.defaultBehavior ?? 'observar' : undefined,
        voiceIdentity: mem.voiceIdentity,
      },
    };
    commitObjects((prev) => [...prev, item]);
    setSelectedObjId(item.id);
    showNotice(`«${mem.name}» incorporado desde tu Biblioteca de Recuerdos.`);
  };

  // Event Director handlers (inline edits without regenerating the scene)
  const handleSeekTimeline = (nextTime: number) => {
    const clamped = Math.max(0, Math.min(experienceDuration, nextTime));
    timelineRef.current.time = clamped;
    setTimelineTime(clamped);
    lastSpokenEventRef.current = null;
    lastCueEventRef.current = null;
    cameraSnapPendingRef.current = true;
    poseSnapPendingRef.current = true;
    voiceEngine.stop();
  };

  const handleToggleTimelinePlay = () => {
    if (experienceMode === 'exploracion_libre') {
      setExperienceMode('recreacion_interactiva');
    }
    setTimelinePlaying((prev) => {
      if (prev) {
        voiceEngine.stop();
        return false;
      }
      if (timelineRef.current.time >= experienceDuration - 0.1) {
        timelineRef.current.time = 0;
        setTimelineTime(0);
        lastSpokenEventRef.current = null;
      }
      return true;
    });
  };

  const handleResetTimeline = () => {
    setTimelinePlaying(false);
    timelineRef.current.time = 0;
    setTimelineTime(0);
    triggeredEventIdsRef.current.clear();
    lastSpokenEventRef.current = null;
    lastCueEventRef.current = null;
    cameraSnapPendingRef.current = true;
    poseSnapPendingRef.current = true;
    voiceEngine.stop();
  };

  const handleStepEvent = (dir: -1 | 1) => {
    if (events.length === 0) return;
    const sorted = [...events].sort((a, b) => a.startTime - b.startTime);
    const curT = timelineRef.current.time;
    if (dir > 0) {
      const next = sorted.find((e) => e.startTime > curT + 0.25) ?? sorted[0];
      handleSeekTimeline(next.startTime + 0.1);
    } else {
      const prevList = sorted.filter((e) => e.startTime < curT - 0.6);
      const prev = prevList[prevList.length - 1] ?? sorted[0];
      handleSeekTimeline(prev.startTime + 0.1);
    }
  };

  const [neuralVoicesStatus, setNeuralVoicesStatus] = useState<string | null>(null);
  const handlePrepareNeuralVoices = async () => {
    const withDialogue = events.filter((e) => e.enabled !== false && e.dialogue?.text?.trim());
    if (withDialogue.length === 0) {
      setNeuralVoicesStatus('Esta escena no tiene diálogos.');
      return;
    }
    const durations = new Map<string, number>();
    const substituted = new Set<string>();
    try {
      for (let i = 0; i < withDialogue.length; i++) {
        const ev = withDialogue[i];
        const dlg = ev.dialogue!;
        setNeuralVoicesStatus(`Generando voz ${i + 1}/${withDialogue.length}…`);
        const spk = objects.find((o) => o.id === dlg.speakerActorId);
        const clip = await synthesizeNeuralClip({
          text: dlg.text,
          profile: dlg.voiceProfile ?? spk?.characterMeta?.voiceIdentity,
          speakerName: dlg.speakerName,
          emotionOverride: dlg.emotion,
        });
        URL.revokeObjectURL(clip.url); // stays in the local cache; playback reuses it instantly
        durations.set(ev.id, clip.duration);
        if (clip.substituted) substituted.add(dlg.speakerName);
      }
      const retimed = retimeEventsForAudio(events, durations, 0.6);
      setEvents(retimed.events);
      setNeuralVoicesStatus(
        `${withDialogue.length} diálogo(s) listos en caché local; la línea temporal se ajustó al audio real.` +
          (substituted.size ? ` Sin voz propia instalada: ${[...substituted].join(', ')} (se usó otra identidad).` : '')
      );
    } catch (err) {
      setNeuralVoicesStatus(err instanceof Error ? err.message : 'No se pudieron preparar las voces.');
    }
  };

  const handleUpdateEvent = (eventId: string, patch: Partial<DreamExperienceEvent>) => {
    setEvents((prev) => prev.map((ev) => (ev.id === eventId ? { ...ev, ...patch } : ev)));
  };

  const handleAddEvent = () => {
    const actors = objects.filter((o) => o.kind === 'personaje' || o.kind === 'animal');
    const lastEnd = events.reduce((max, e) => Math.max(max, e.startTime + e.duration), 0);
    const newEv: DreamExperienceEvent = {
      id: generateId('ev'),
      sceneName: `Escena ${events.length + 1}`,
      title: `Evento ${events.length + 1}`,
      startTime: Number(lastEnd.toFixed(1)),
      duration: 5,
      enabled: true,
      actorIds: actors.slice(0, 2).map((a) => a.id),
      animations: actors[0]
        ? { [actors[0].id]: actors[0].kind === 'animal' ? 'observar' : 'saludar' }
        : undefined,
      provenance: 'completed_detail',
    };
    setEvents((prev) => [...prev, newEv]);
    showNotice(`Evento «${newEv.title}» añadido a la línea temporal.`);
  };

  const handleDeleteEvent = (eventId: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
  };

  const handleSaveCurrentScene = async () => {
    if (stateRef.current.isTestScenario) {
      showNotice(
        'El Escenario de Pruebas es independiente y nunca se guarda en tu archivo personal.',
        3400
      );
      return;
    }
    const rec = buildCurrentSceneState();
    await onSaveScene(rec);
    setAutoSaveStatus('Guardado');
    showNotice('Escenario 3D guardado en IndexedDB.');
  };

  const handleExportSceneJSON = () => {
    const payload = buildCurrentSceneState();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-mundo-3d-${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Escenario 3D exportado en JSON.');
  };

  const handleImportSceneJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ''));
        const res = validateAndSanitizeDreamExperience(parsed, {
          fallbackName: file.name.replace(/\.json$/i, ''),
        });
        if (!res.valid || !res.scene) {
          showNotice(res.error || 'Archivo JSON de escenario inválido.', 4000);
          return;
        }
        loadSceneIntoWorkspace(res.scene);
        await onSaveScene(res.scene);
        showNotice(`Experiencia «${res.scene.name}» importada y validada.`);
      } catch {
        showNotice('No se pudo leer el archivo JSON.', 3500);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Cinema Bridge handlers
  const handleAddCameraBookmark = () => {
    const p = playerRef.current;
    const bm: DirectorCameraBookmark = {
      id: generateId('cam'),
      name: `Cámara ${cameraBookmarks.length + 1}`,
      x: Number(p.x.toFixed(2)),
      y: Number((p.y + (cameraMode === 'first' ? 1.68 : 2.9)).toFixed(2)),
      z: Number(p.z.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      pitch: Number(p.pitch.toFixed(3)),
      fov: activeFov,
      framingPreset: activeFraming,
      createdAt: new Date().toISOString(),
    };
    setCameraBookmarks((prev) => [...prev, bm]);
    showNotice(`${bm.name} guardada (${activeFov}°).`);
  };

  const handleAddPOI = () => {
    const p = playerRef.current;
    const poi: PointOfInterest = {
      id: generateId('poi'),
      name: `Punto ${pointsOfInterest.length + 1}`,
      x: Number(p.x.toFixed(2)),
      y: Number((p.y + 1.5).toFixed(2)),
      z: Number(p.z.toFixed(2)),
      note: `Encuadre desde ${sceneName}`,
    };
    setPointsOfInterest((prev) => [...prev, poi]);
    showNotice(`Punto de interés «${poi.name}» registrado.`);
  };

  const handleCaptureFrame = async () => {
    const dataUrl = captureCanvasRef.current?.();
    if (!dataUrl) {
      showNotice('No se pudo capturar el fotograma 3D.');
      return;
    }
    const frame: CapturedFrameRef = {
      id: generateId('frm'),
      sceneId,
      sceneName,
      cameraName: `Encuadre ${capturedFrames.length + 1} (${activeFraming.replace('_', ' ')})`,
      dataUrl,
      framingNote: `Lente ${activeFov}° · ${BIOME_LABELS[biome]} · ${lightingPreset.replace('_', ' ')}`,
      capturedAt: new Date().toISOString(),
    };
    const nextFrames = [frame, ...capturedFrames].slice(0, 12);
    setCapturedFrames(nextFrames);
    if (!stateRef.current.isTestScenario) {
      await onSaveScene({ ...buildCurrentSceneState(), capturedFrames: nextFrames });
    }
    showNotice('Fotograma 3D capturado.');
  };

  const handleDownloadFrame = (frame: CapturedFrameRef) => {
    const a = document.createElement('a');
    a.href = frame.dataUrl;
    a.download = `oniria-frame-${frame.id}.png`;
    a.click();
  };

  const handleSendToDirector = async () => {
    if (stateRef.current.isTestScenario) return;
    const current = buildCurrentSceneState();
    await onSaveScene(current);
    onOpenDirectorWithScene?.(current.id, current.dreamId);
  };

  const handleChangeSoundscape = (nextType: SoundscapeType) => {
    setSoundscapeType(nextType);
    if (nextType === 'silencio') {
      audioEngine.stop();
      setAmbientOn(false);
    } else {
      audioEngine.setVolume(0.32);
      audioEngine.setAudioMix(localAudioMix);
      audioEngine.start(nextType);
      setAmbientOn(true);
    }
  };

  const toggleAmbientSound = () => {
    if (ambientOn) {
      handleChangeSoundscape('silencio');
    } else {
      handleChangeSoundscape(
        weather === 'lluvia' || weather === 'tormenta' ? 'lluvia' : 'dron_armonic'
      );
    }
  };

  const handleChangeAudioMixLocal = (patch: Partial<AudioMixSettings>) => {
    const next = { ...localAudioMix, ...patch };
    setLocalAudioMix(next);
    audioEngine.setAudioMix(next);
    onChangeAudioMix?.(next);
  };

  const handleChangeSensitivity = (val: number) => {
    setLocalSensitivity(val);
    onChangeCameraSensitivity?.(val);
  };

  // Drag-to-look & click-to-select handlers
  const onLookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select, label')) return;
    lookDragRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      id: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onLookPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookDragRef.current || lookDragRef.current.id !== e.pointerId) return;
    const dx = e.clientX - lookDragRef.current.x;
    const dy = e.clientY - lookDragRef.current.y;
    lookDragRef.current.x = e.clientX;
    lookDragRef.current.y = e.clientY;
    const sens = localSensitivity;
    playerRef.current.yaw -= dx * 0.0055 * sens;
    playerRef.current.pitch = Math.max(
      -0.62,
      Math.min(0.5, playerRef.current.pitch - dy * 0.004 * sens)
    );
  };
  const onLookPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookDragRef.current && lookDragRef.current.id === e.pointerId) {
      const moved = Math.hypot(
        e.clientX - lookDragRef.current.startX,
        e.clientY - lookDragRef.current.startY
      );
      if (moved < 6) {
        pickObjectRef.current?.(e.clientX, e.clientY);
      }
    }
    lookDragRef.current = null;
  };

  // Virtual touch joystick handlers
  const onJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      id: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current || joyOriginRef.current.id !== e.pointerId) return;
    const maxR = 34;
    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const nx = dist > 0 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 0 ? (dy / dist) * (clamped / maxR) : 0;
    inputRef.current.joyX = nx;
    inputRef.current.joyY = ny;
    setJoyKnob({ x: nx * maxR, y: ny * maxR });
  };
  const onJoyPointerUp = () => {
    joyOriginRef.current = null;
    inputRef.current.joyX = 0;
    inputRef.current.joyY = 0;
    setJoyKnob({ x: 0, y: 0 });
  };

  const selectedObj = objects.find((o) => o.id === selectedObjId) ?? null;
  const recalledCount = objects.filter((o) => o.origin !== 'completed').length;
  const completedCount = objects.length - recalledCount;

  return (
    <div className={isFullscreen ? '' : 'space-y-3 pb-4'}>
      <div
        ref={stageRef}
        data-immersive-fullscreen={isFullscreen ? 'true' : 'false'}
        onPointerDown={onLookPointerDown}
        onPointerMove={onLookPointerMove}
        onPointerUp={onLookPointerUp}
        onPointerCancel={onLookPointerUp}
        className={
          isFullscreen
            ? `fixed inset-0 z-50 h-dvh w-dvw overflow-hidden bg-[#06070d] select-none touch-none ${
                isFallbackImmersive ? 'pt-safe pb-safe pl-safe pr-safe' : ''
              }`
            : 'relative h-[56vh] min-h-[360px] max-h-[540px] w-full overflow-hidden rounded-2xl border border-slate-800/80 bg-[#06070d] select-none touch-none'
        }
      >
        {/* Dedicated Empty WebGL Mount Container */}
        <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

        {webglError && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#06070d]/95 p-6 text-center">
            <div className="max-w-md space-y-3">
              <h2 className="font-editorial text-2xl text-white">Explorador 3D en recuperación</h2>
              <p className="text-xs text-slate-400">{webglError}</p>
              <button
                type="button"
                onClick={() => {
                  setWebglError(null);
                  setContextLossCounter((c) => c + 1);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-4 py-2 text-xs font-medium text-emerald-100 hover:bg-emerald-500/30"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Reiniciar motor 3D
              </button>
            </div>
          </div>
        )}

        {/* Top-Left Minimal HUD Badge (solid dark surface, zero backdrop-filter over WebGL) */}
        <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[52%] rounded-xl border border-slate-700/70 bg-[#06070d]/88 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-editorial text-base font-semibold text-white">{sceneName}</span>
            {isTestScenario ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/50 bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-200">
                <FlaskConical className="h-3 w-3" aria-hidden="true" />
                Escenario independiente (sin guardar en diario)
              </span>
            ) : (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-emerald-300">{recalledCount} recordados</span>
                {completedCount > 0 && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-violet-300">{completedCount} completados</span>
                  </>
                )}
              </>
            )}
          </div>
          {!isFullscreen && (
            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
              {worldSummary || 'WASD / Joystick · Espacio saltar · Shift correr · Clic para seleccionar'}
            </p>
          )}
        </div>

        {/* Top-Right Compact Save-to-Journal, Fullscreen & Pause Controls (Quick-exit always accessible) */}
        <div
          className="absolute right-3 top-3 z-20 flex items-center gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {sceneId === SUSHI_SCENE_ID && onSaveSushiDreamToArchive && (
            <button
              type="button"
              data-testid="explorer-save-sushi-dream"
              disabled={sushiDreamSaved || savingSushiDream}
              onClick={async () => {
                setSavingSushiDream(true);
                try {
                  await onSaveSushiDreamToArchive();
                  showNotice('«El restaurante de sushi» guardado en tu Diario y Biblioteca.', 3600);
                } finally {
                  setSavingSushiDream(false);
                }
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium ${
                sushiDreamSaved
                  ? 'border-emerald-400/60 bg-[#06070d]/88 text-emerald-200'
                  : 'border-emerald-400/80 bg-emerald-600/90 text-white hover:bg-emerald-500'
              }`}
            >
              {sushiDreamSaved ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">En tu Diario</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {savingSushiDream ? 'Guardando…' : 'Guardar en mi Diario'}
                  </span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPauseOpen(true)}
            aria-label="Abrir menú de pausa"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#06070d]/88 px-3 text-xs font-medium text-slate-200 hover:border-violet-400 hover:text-white"
          >
            <Pause className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
            <span className="hidden sm:inline">Pausa</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Entrar en pantalla completa'}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-[#06070d]/88 px-3 text-xs font-medium text-slate-200 hover:border-emerald-400 hover:text-white"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span>Salir</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span className="hidden sm:inline">Pantalla completa</span>
              </>
            )}
          </button>
        </div>

        {/* Gentle white wake-up fade overlay for «despertar» dream endings */}
        {wakeFadeOpacity > 0.01 && (
          <div
            data-testid="dream-wake-fade"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 bg-[#f8fafc] transition-opacity duration-150"
            style={{ opacity: Math.min(0.92, wakeFadeOpacity) }}
          />
        )}

        {/* Transient Notifications */}
        {notice && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-xl border border-emerald-400/50 bg-[#06070d]/94 px-4 py-2 text-xs text-emerald-200"
          >
            {notice}
          </div>
        )}

        {/* Active Dream Phenomenon Indicator */}
        {activeSpecialLabelUI && (
          <div className="pointer-events-none absolute right-3 top-[118px] z-10 rounded-xl border border-violet-400/50 bg-[#06070d]/92 px-3 py-1.5 text-[11px] font-medium text-violet-200 sm:top-16">
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
            {activeSpecialLabelUI}
          </div>
        )}

        {/* Active Dialogue Subtitle & Transparent Vocal Synthesis Disclosure */}
        {activeDialogueUI && (
          <div
            data-testid="living-dream-subtitle"
            data-active-speaker={activeDialogueUI.speakerActorId}
            className={`pointer-events-none absolute left-1/2 z-20 w-[min(90vw,540px)] -translate-x-1/2 rounded-xl border border-slate-600/80 bg-[#06070d]/94 px-4 py-2.5 text-center ${
              isFullscreen && events.length > 0 ? 'bottom-32' : 'bottom-4'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-emerald-300">
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeDialogueUI.speakerName}</span>
            </div>
            <p className="mt-1 text-sm leading-snug text-white">{activeDialogueUI.text}</p>
            <p className="mt-1 text-[10px] text-slate-400">{activeDialogueUI.disclosureLabel}</p>
          </div>
        )}

        {/* Contextual Proximity Event Prompt */}
        {pendingPromptUI && (
          <div
            className="absolute left-1/2 top-28 z-20 -translate-x-1/2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                triggeredEventIdsRef.current.add(pendingPromptUI.eventId);
                setPendingPromptUI(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-violet-400/70 bg-[#06070d]/92 px-4 text-xs font-semibold text-violet-100 hover:bg-violet-500/20"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {pendingPromptUI.label}
            </button>
          </div>
        )}

        {/* Contextual Door Interaction Prompt */}
        {nearbyDoor && (
          <div
            className="absolute left-1/2 top-28 z-20 -translate-x-1/2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => handleToggleDoor(nearbyDoor)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-amber-400/60 bg-[#06070d]/92 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <DoorOpen className="h-4 w-4" aria-hidden="true" />
              {nearbyDoor.isOpen ? 'Cerrar' : 'Abrir'} «{nearbyDoor.label}» [E]
            </button>
          </div>
        )}

        {/* Virtual Touch Joystick & Action Controls (Auto-hidden during Fullscreen Cinematic Playback) */}
        {!(isFullscreen && experienceMode === 'cinematografico') && (
          <>
            <div
              aria-label="Control táctil de movimiento"
              onPointerDown={onJoyPointerDown}
              onPointerMove={onJoyPointerMove}
              onPointerUp={onJoyPointerUp}
              onPointerCancel={onJoyPointerUp}
              className={`absolute left-4 z-10 flex h-24 w-24 items-center justify-center rounded-full border border-slate-600/60 bg-[#0b1020]/75 ${
                isFullscreen && events.length > 0 ? 'bottom-24' : 'bottom-4'
              }`}
            >
              <div
                className="h-10 w-10 rounded-full border border-violet-300/70 bg-violet-500/45"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>

            <div
              className={`absolute right-4 z-10 flex flex-col gap-2 ${
                isFullscreen && events.length > 0 ? 'bottom-24' : 'bottom-4'
              }`}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  inputRef.current.jumpQueued = true;
                }}
                aria-label="Saltar"
                className="min-h-[42px] min-w-[68px] rounded-xl border border-slate-600/70 bg-[#0b1020]/82 px-3 text-xs font-medium text-slate-100 active:bg-violet-600/40"
              >
                Saltar
              </button>
              <button
                type="button"
                onPointerDown={() => {
                  inputRef.current.sprint = true;
                }}
                onPointerUp={() => {
                  inputRef.current.sprint = false;
                }}
                onPointerLeave={() => {
                  inputRef.current.sprint = false;
                }}
                aria-label="Correr"
                className="min-h-[42px] min-w-[68px] rounded-xl border border-slate-600/70 bg-[#0b1020]/82 px-3 text-xs font-medium text-slate-200 active:bg-emerald-600/40"
              >
                Correr
              </button>
            </div>
          </>
        )}

        {/* Fullscreen Compact Timeline Bar (shown when events exist in fullscreen) */}
        {isFullscreen && events.length > 0 && (
          <div className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
            <EventTimelineBar
              events={events}
              currentTime={timelineTime}
              totalDuration={experienceDuration}
              playing={timelinePlaying}
              speed={playbackSpeed}
              mode={experienceMode}
              isFullscreen
              onTogglePlay={handleToggleTimelinePlay}
              onReset={handleResetTimeline}
              onSeek={handleSeekTimeline}
              onStepPrev={() => handleStepEvent(-1)}
              onStepNext={() => handleStepEvent(1)}
              onCycleSpeed={() => setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 0.5 : 1))}
              onChangeMode={(m) => {
                setExperienceMode(m);
                if (m === 'exploracion_libre') {
                  setTimelinePlaying(false);
                  voiceEngine.stop();
                }
              }}
            />
          </div>
        )}

        {/* Floating Pause Menu (accessible in both Fullscreen & Normal mode) */}
        <ExplorerPauseModal
          open={pauseOpen}
          sceneName={sceneName}
          isFullscreen={isFullscreen}
          cameraMode={cameraMode}
          cameraSensitivity={localSensitivity}
          graphicsQuality={graphicsQuality}
          ambientOn={ambientOn}
          footstepsOn={footstepsOn}
          onResume={() => setPauseOpen(false)}
          onToggleCameraMode={() => setCameraMode((m) => (m === 'third' ? 'first' : 'third'))}
          onChangeSensitivity={handleChangeSensitivity}
          onChangeGraphicsQuality={onChangeGraphicsQuality}
          onToggleAmbient={toggleAmbientSound}
          onToggleFootsteps={() => setFootstepsOn((f) => !f)}
          onSaveScene={handleSaveCurrentScene}
          onExitFullscreen={() => {
            setPauseOpen(false);
            exitFullscreen();
          }}
        />
      </div>

      {/* Outside-Canvas Living Dreams Event Timeline Bar (always accessible in standard view) */}
      {!isFullscreen && (
        <EventTimelineBar
          events={events}
          currentTime={timelineTime}
          totalDuration={experienceDuration}
          playing={timelinePlaying}
          speed={playbackSpeed}
          mode={experienceMode}
          onTogglePlay={handleToggleTimelinePlay}
          onReset={handleResetTimeline}
          onSeek={handleSeekTimeline}
          onStepPrev={() => handleStepEvent(-1)}
          onStepNext={() => handleStepEvent(1)}
          onCycleSpeed={() => setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 0.5 : 1))}
          onChangeMode={(m) => {
            setExperienceMode(m);
            if (m === 'exploracion_libre') {
              setTimelinePlaying(false);
              voiceEngine.stop();
            }
          }}
        />
      )}

      {/* Unified Collapsible Control Dock cleanly stacked below the 3D stage (never overlaps canvas HUD) */}
      {!isFullscreen && (
        <ExplorerDock
          dockCollapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          cameraMode={cameraMode}
          onToggleCameraMode={() => setCameraMode((m) => (m === 'third' ? 'first' : 'third'))}
          ambientOn={ambientOn}
          onToggleAmbient={toggleAmbientSound}
          onSaveScene={handleSaveCurrentScene}
          autoSaveStatus={autoSaveStatus}
          sceneName={sceneName}
          onChangeSceneName={setSceneName}
          biome={biome}
          onSelectBiome={(b) => {
            voiceEngine.stop();
            setIsTestScenario(false);
            setBiome(b);
            setSceneName(`Escenario ${BIOME_LABELS[b]}`);
            setHistory(createHistoryStack(getDefaultBiomeObjects(b)));
            setEvents([]);
            setTimelinePlaying(false);
            setTimelineTime(0);
            timelineRef.current.time = 0;
            setSelectedObjId(null);
            playerRef.current.x = 0;
            playerRef.current.y = 0;
            playerRef.current.z = 12;
            playerRef.current.yaw = 0;
          }}
          savedScenes={savedScenes}
          activeSceneId={sceneId}
          onLoadSavedScene={loadSceneIntoWorkspace}
          cameraSensitivity={localSensitivity}
          onChangeSensitivity={handleChangeSensitivity}
          isTestScenario={isTestScenario}
          onLaunchTestScenario={handleLaunchTestScenario}
          isSushiDreamActive={sceneId === SUSHI_SCENE_ID}
          onLaunchSushiDream={handleLaunchSushiDream}
          experienceMode={experienceMode}
          onChangeExperienceMode={(m) => {
            setExperienceMode(m);
            if (m === 'exploracion_libre') {
              setTimelinePlaying(false);
              voiceEngine.stop();
            }
          }}
          events={events}
          currentTime={timelineTime}
          onSelectEventTime={handleSeekTimeline}
          onUpdateEvent={handleUpdateEvent}
          onAddEvent={handleAddEvent}
          onDeleteEvent={handleDeleteEvent}
          objects={objects}
          selectedObj={selectedObj}
          onSelectObject={setSelectedObjId}
          onAddObject={handleAddObjectInFront}
          memories={memories}
          onPlaceMemoryActor={handlePlaceMemoryActor}
          onUpdateSelected={handleUpdateSelected}
          onNudgeSelected={handleNudgeSelected}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={handleDeleteSelected}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={() => setHistory((h) => undoHistoryState(h))}
          onRedo={() => setHistory((h) => redoHistoryState(h))}
          gridSnap={gridSnap}
          onCycleGridSnap={() => setGridSnap((g) => (g === 0 ? 0.5 : g === 0.5 ? 1 : 0))}
          onExportJSON={handleExportSceneJSON}
          onImportJSON={handleImportSceneJSON}
          lightingPreset={lightingPreset}
          onChangeLighting={setLightingPreset}
          weather={weather}
          onChangeWeather={setWeather}
          fogDensity={fogDensity}
          onChangeFogDensity={setFogDensity}
          sunElevation={sunElevation}
          onChangeSunElevation={setSunElevation}
          terrain={terrain}
          onChangeTerrain={(patch) => setTerrain((prev) => ({ ...prev, ...patch }))}
          graphicsQuality={graphicsQuality}
          onChangeGraphicsQuality={onChangeGraphicsQuality}
          physics={physics}
          onTogglePhysics={(key) => setPhysics((prev) => ({ ...prev, [key]: !prev[key] }))}
          audioMix={localAudioMix}
          onChangeAudioMix={handleChangeAudioMixLocal}
          soundscapeType={soundscapeType}
          onChangeSoundscape={handleChangeSoundscape}
          voicesEnabled={voicesEnabled}
          onPrepareNeuralVoices={() => void handlePrepareNeuralVoices()}
          neuralVoicesStatus={neuralVoicesStatus}
          onToggleVoices={() => {
            setVoicesEnabled((v) => {
              if (v) voiceEngine.stop();
              return !v;
            });
          }}
          activeFraming={activeFraming}
          onSelectFraming={(preset, fov) => {
            setActiveFraming(preset);
            setActiveFov(fov);
          }}
          cameraBookmarks={cameraBookmarks}
          pointsOfInterest={pointsOfInterest}
          capturedFrames={capturedFrames}
          tourPlaying={tourPlaying}
          onAddCameraBookmark={handleAddCameraBookmark}
          onJumpToCamera={(cam) => {
            setTourPlaying(false);
            playerRef.current.x = cam.x;
            playerRef.current.y = Math.max(0, cam.y - 1.68);
            playerRef.current.z = cam.z;
            playerRef.current.yaw = cam.yaw;
            playerRef.current.pitch = cam.pitch;
            setActiveFov(cam.fov);
            setActiveFraming(cam.framingPreset);
            showNotice(`Encuadre «${cam.name}» activo.`);
          }}
          onDeleteCamera={(id) =>
            setCameraBookmarks((prev) => prev.filter((c) => c.id !== id))
          }
          onAddPOI={handleAddPOI}
          onToggleTour={() => {
            setTourPlaying((t) => !t);
            playerRef.current.tourTime = 0;
          }}
          onCaptureFrame={handleCaptureFrame}
          onDownloadFrame={handleDownloadFrame}
          onSendToDirector={onOpenDirectorWithScene ? handleSendToDirector : undefined}
        />
      )}
    </div>
  );
};
