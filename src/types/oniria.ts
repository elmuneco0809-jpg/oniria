import type { CartoonCharacterProfile, CartoonProduction } from '../engine2d/types';

export type DreamClassification =
  | 'normal'
  | 'pesadilla'
  | 'lucido'
  | 'recurrente'
  | 'fragmentado';

export type ProvenanceType = 'confirmed_memory' | 'ai_inference' | 'fictional';

export type MemoryCategory =
  | 'personas'
  | 'animales'
  | 'casas'
  | 'ciudades'
  | 'naturaleza'
  | 'objetos'
  | 'entidades'
  | 'fenomenos'
  | 'emociones';

export type SceneDuration = 5 | 8 | 10 | 15;

export interface ReferenceImage {
  id: string;
  name: string;
  dataUrl: string;
  caption?: string;
  addedAt: string;
}

/** v0.5.3 — original voice recording kept with the dream (never sent anywhere). */
export interface DreamVoiceNote {
  id: string;
  name: string;
  mimeType: string;
  /** data: URL of the original recording, stored locally in IndexedDB and in backups. */
  dataUrl: string;
  durationSec?: number;
  addedAt: string;
  /** Manual transcription typed by the user, if any. */
  manualTranscript?: string;
}

export interface DreamAIConnection {
  dreamTitle: string;
  connectionNote: string;
}

export interface DreamAICinematicProposal {
  logline: string;
  visualAtmosphere: string;
  cameraApproach: string;
  soundDirection: string;
}

export type DreamEntryLevel =
  | 'fragmento_pequeno'
  | 'fragmento'
  | 'sueno_completo'
  | 'sin_recuerdo';

export type DreamProvenanceTier =
  | 'original_memory'
  | 'linguistic_correction'
  | 'inference'
  | 'interpretation'
  | 'fiction';

export type DreamCategoryTag =
  | 'normal'
  | 'pesadilla'
  | 'lucido'
  | 'recurrente'
  | 'continuo'
  | 'fragmentado'
  | 'surrealista'
  | 'realista'
  | 'terror'
  | 'familiar'
  | 'social'
  | 'escuela_trabajo'
  | 'animales'
  | 'lugares_conocidos'
  | 'lugares_desconocidos'
  | 'aventura'
  | 'humor'
  | 'nostalgico'
  | 'perturbador'
  | 'cotidiano'
  | 'ciencia_ficcion'
  | 'fantasia'
  | (string & {});

export type DreamPerspective = 'primera_persona' | 'tercera_persona' | 'mixta' | 'no_especificada';

export type EntityOriginType = 'real' | 'desconocido' | 'ficticio' | 'ambiguo';

export interface DreamUserExtension {
  id: string;
  addedAt: string;
  text: string;
  sourceQuestion?: string;
  provenance: 'original_memory';
}

export interface DreamVersionEntry {
  id: string;
  timestamp: string;
  versionType:
    | 'original'
    | 'corrected'
    | 'user_extension'
    | 'narrative_adaptation'
    | 'screenplay'
    | 'alternative_reconstruction'
    | 'metadata_edit';
  description: string;
  provenance: DreamProvenanceTier;
}

export interface DreamExtractedEntity {
  name: string;
  category: MemoryCategory;
  description: string;
  entityOrigin?: EntityOriginType;
  requiresConfirmation?: boolean;
  variationNote?: string;
  matchedMemoryId?: string;
}

export interface DreamDialogueLine {
  speaker: string;
  text: string;
  tone?: string;
}

export interface DreamNarrativeDecomposition {
  scenes: string[];
  locations: string[];
  characters: string[];
  animals: string[];
  keyObjects: string[];
  dialogues: DreamDialogueLine[];
  phenomena: string[];
  perspective: DreamPerspective;
  perspectiveShifts: string[];
  sceneJumps: string[];
  falseAwakening: boolean;
  preAwakeningMoment?: string;
  lucidityConfirmed: boolean;
  nightmareConfirmed: boolean;
}

export interface DreamEmotionalMoments {
  duringDream?: string;
  onWaking?: string;
  onRecallingLater?: string;
}

export interface DreamConnectionLink {
  id: string;
  targetDreamId: string;
  targetDreamTitle: string;
  status: 'confirmed' | 'suggested';
  reasons: string[];
  sharedMemoryIds?: string[];
  createdAt: string;
}

export interface DreamAIAnalysis {
  suggestedTitle?: string;
  alternativeTitles?: string[];
  organizedFragments?: string;
  narrativeReconstruction?: string;
  screenplayDraft?: string;
  recurringMatches: string[];
  priorDreamConnections?: DreamAIConnection[];
  cinematicProposal?: DreamAICinematicProposal;
  followUpQuestions: string[];
  optionalInterpretation?: string;
  explicitEmotions?: string[];
  suggestedEmotions?: string[];
  extractedEntities?: DreamExtractedEntity[];
  pendingEntityConfirmations?: DreamExtractedEntity[];
  decomposition?: DreamNarrativeDecomposition;
  protocolVersion?: string;
  disclaimer: string;
  analyzedAt: string;
}

export interface DreamRecord {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD (historical dream date, preserved on import)
  classification: DreamClassification;
  /** Immutable original record captured by the user — never auto-overwritten by AI. */
  originalNarrative: string;
  correctedNarrative: string;
  fragments: string[];
  /** Linked MemoryItem IDs */
  memoryIds: string[];
  events: string[];
  emotions: string[];
  emotionalIntensity: number; // 1-10
  clarityLevel: number; // 1-10
  fearLevel: number; // 1-10
  referenceImages: ReferenceImage[];
  /** v0.5.3 optional original voice notes (backward compatible). */
  voiceNotes?: DreamVoiceNote[];
  provenance: 'confirmed_memory';
  disturbingFlag: boolean;
  aiAnalysis?: DreamAIAnalysis;
  createdAt: string;
  updatedAt: string;

  // --- v0.5.1 Dream Intelligence optional extensions (100% backward compatible) ---
  recordNumber?: number;
  recordedTime?: string; // HH:mm (only if known; never fabricated)
  importedAt?: string;
  dreamerName?: string;
  entryLevel?: DreamEntryLevel;
  primaryCategory?: DreamCategoryTag;
  secondaryCategories?: DreamCategoryTag[];
  alternativeTitles?: string[];
  userExtensions?: DreamUserExtension[];
  narrativeAdaptation?: string;
  screenplay?: string;
  versionHistory?: DreamVersionEntry[];
  decomposition?: DreamNarrativeDecomposition;
  explicitEmotions?: string[];
  suggestedEmotions?: string[];
  emotionalMoments?: DreamEmotionalMoments;
  perspective?: DreamPerspective;
  isLucidConfirmed?: boolean;
  isFavorite?: boolean;
  collectionIds?: string[];
  connections?: DreamConnectionLink[];
  contentHash?: string;
  sourceInputMethod?: 'texto' | 'voz' | 'audio' | 'imagen' | 'importacion';
  memoryVariations?: Record<string, string>; // memoryId -> how it varied in this dream
}

export type ApparentAgeGroup = 'nino' | 'joven' | 'adulto' | 'mayor';
export type BodyBuildType = 'delgado' | 'medio' | 'atletico' | 'robusto';
export type AnatomicalProportionStyle = 'estilizado' | 'natural' | 'esbelto';
export type FacialTraitStyle = 'suave' | 'marcado' | 'expresivo' | 'sereno';
export type HairStyleType = 'corto' | 'largo' | 'lacio' | 'ondulado' | 'rizado' | 'rapado';
export type ClothingStyleType =
  | 'casual'
  | 'abrigo'
  | 'vestido'
  | 'formal'
  | 'tunica'
  | 'camiseta_lobo'
  | 'camiseta_mandil';
export type FootwearStyleType = 'zapatos' | 'botas' | 'tenis' | 'descalzo';
export type AccessoryStyleType = 'ninguno' | 'lentes' | 'bufanda' | 'sombrero' | 'collar' | 'bolso';

export interface HumanAppearanceProfile {
  apparentAge: ApparentAgeGroup;
  heightMeters: number; // 1.15 - 2.05
  bodyBuild: BodyBuildType;
  proportions: AnatomicalProportionStyle;
  facialTraits: FacialTraitStyle;
  skinTone: string;
  eyeColor: string;
  hairStyle: HairStyleType;
  hairColor: string;
  clothingStyle: ClothingStyleType;
  clothingColor: string;
  pantsColor: string;
  /** Optional rolled-up denim cuff style */
  pantsStyle?: 'regular' | 'mezclilla_remangado';
  footwear: FootwearStyleType;
  footwearColor: string;
  accessory: AccessoryStyleType;
}

export type HumanAnimationType =
  | 'idle'
  | 'respirar'
  | 'parpadear'
  | 'mirar'
  | 'caminar'
  | 'correr'
  | 'sentarse'
  | 'levantarse'
  | 'acostarse'
  | 'girar'
  | 'senalar'
  | 'saludar'
  | 'abrazar'
  | 'conversar'
  | 'llorar'
  | 'reir'
  | 'manipular'
  | 'brazos_cruzados';

export type AnimalSpecies =
  | 'gato'
  | 'perro'
  | 'gallina'
  | 'loro'
  | 'caballo'
  | 'vaca'
  | 'ave_pequena';

export type AnimalBehaviorType =
  | 'caminar'
  | 'correr'
  | 'descansar'
  | 'comer'
  | 'observar'
  | 'reaccionar'
  | 'seguir'
  | 'alejarse';

export interface AnimalProfile {
  species: AnimalSpecies;
  primaryColor: string;
  secondaryColor: string;
  eyeColor: string;
  sizeScale: number; // 0.7 - 1.4
  defaultBehavior: AnimalBehaviorType;
}

export type VoiceEmotion =
  | 'neutral'
  | 'sereno'
  | 'nostalgico'
  | 'alegre'
  | 'triste'
  | 'tenso'
  | 'susurro'
  | 'enojo'
  | 'sorpresa'
  | 'cansancio';

export interface VoiceIdentityProfile {
  language: string;
  accent: string;
  rate: number;
  pitch: number;
  volume: number;
  emotion: VoiceEmotion;
  /**
   * 'fer_neural'    → FER Neural Voice Engine (real on-device neural inference).
   * 'local_browser' → the device's system voice (Web Speech). NOT neural, NOT a FER identity.
   * 'gemini_neural' → legacy v0.5.2 value, read as 'fer_neural' (no data is rewritten).
   */
  engine?: 'fer_neural' | 'local_browser' | 'gemini_neural';
  /** FER identity id (mateo, elena, valentina, …). Empty → chosen automatically. */
  ferVoiceId?: string;
  /** FER performance style override (narracion_tranquila, susurro, …). */
  ferStyle?: string;
  /** Spanish dialect used by the text normalizer (es_MX, es_MX_michoacan, es_AR, es_CO, es_419). */
  dialect?: string;
  /** Custom pronunciations applied before phonemization. */
  pronunciations?: Array<{ word: string; respelling?: string; ipa?: string }>;
  /** Optional explicit model parameters (real Piper/VITS inputs) set in FER Voice Studio. */
  ferInference?: { lengthScale?: number; noiseScale?: number; noiseW?: number };
  /** Name of the FER Voice Studio profile this voice came from (informative). */
  ferProfileName?: string;
  /** @deprecated v0.5.2 Gemini voice. Only read to migrate old profiles (see LEGACY_GEMINI_TO_FER). */
  geminiVoiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  /** Free-form direction notes for the character's voice (kept from v0.5.2; informative only). */
  voiceDesignStyle?: string;
  /** @deprecated v0.5.2 Gemini Voice Design toggle. Ignored. */
  useVoiceDesign?: boolean;
  isRealPersonRecreation?: boolean;
  authorizationConfirmed?: boolean;
  disclosureLabel?: string;
}

export type DreamExperienceMode =
  | 'exploracion_libre'
  | 'recreacion_interactiva'
  | 'cinematografico';

export type DreamEventProvenance = 'confirmed_memory' | 'completed_detail' | 'fictional';

export type DreamEventTriggerType = 'time' | 'proximity' | 'interaction';

export type DreamSpecialPhenomenon =
  | 'ninguno'
  | 'aparecer'
  | 'desaparecer'
  | 'cambio_apariencia'
  | 'cambio_ambiente'
  | 'flotacion'
  | 'gravedad_baja'
  | 'transformacion_espacio'
  | 'portal'
  | 'salto_tiempo'
  | 'cambio_luz'
  | 'despertar';

export interface EventActorTransform {
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
}

export interface DreamEventDialogue {
  speakerActorId: string;
  speakerName: string;
  text: string;
  emotion?: VoiceEmotion;
  voiceProfile?: VoiceIdentityProfile;
}

export interface DreamEventAmbientEffect {
  lightingPreset?: ExplorerLightingPreset;
  weather?: DreamWeatherType;
  fogDensity?: number;
  soundCue?: 'ninguno' | 'pasos' | 'puerta' | 'viento' | 'lluvia' | 'portal' | 'animal' | 'susurro';
  animalSoundSpecies?: AnimalSpecies;
  ambientNote?: string;
}

export interface DreamEventCameraCue {
  x: number;
  y: number;
  z: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  fov?: number;
  label?: string;
}

export interface DreamEventSpecialEffect {
  type: DreamSpecialPhenomenon;
  targetActorIds?: string[];
  intensity?: number;
  colorHex?: string;
  note?: string;
}

export interface DreamEventTrigger {
  type: DreamEventTriggerType;
  targetX?: number;
  targetZ?: number;
  radius?: number;
  promptLabel?: string;
}

export interface DreamExperienceEvent {
  id: string;
  sceneName: string;
  title: string;
  startTime: number;
  duration: number;
  enabled?: boolean;
  actorIds: string[];
  initialPositions?: Record<string, EventActorTransform>;
  destinations?: Record<string, EventActorTransform>;
  animations?: Record<string, HumanAnimationType | AnimalBehaviorType>;
  seatObjectId?: string;
  lookAtActorId?: string;
  /** Optional prop visibility overrides keyed by objectId */
  objectVisibility?: Record<string, boolean>;
  /** Optional hinged door open/closed states keyed by objectId */
  doorStates?: Record<string, boolean>;
  /** Optional carried prop attachment keyed by actorId -> objectId */
  carriedProps?: Record<string, string | null>;
  dialogue?: DreamEventDialogue;
  suggestedEmotions?: string[];
  interactions?: string[];
  ambientEffects?: DreamEventAmbientEffect;
  cameraCue?: DreamEventCameraCue;
  specialEffect?: DreamEventSpecialEffect;
  triggerCondition?: DreamEventTrigger;
  provenance: DreamEventProvenance;
}

export interface AudioMixSettings {
  voices: number;
  ambient: number;
  music: number;
  sfx: number;
  reverb: number;
}

export interface MemoryDreamVariation {
  dreamId: string;
  dreamTitle: string;
  dreamDate: string;
  variationNote: string;
  recordedAt: string;
}

export interface MemoryItem {
  id: string;
  name: string;
  category: MemoryCategory;
  description: string;
  visualContinuityNotes: string;
  referenceImages: ReferenceImage[];
  provenance: ProvenanceType;
  /** v0.4 reusable 3D human character appearance when category === 'personas' */
  characterProfile?: HumanAppearanceProfile;
  /** v0.4 reusable 3D animal appearance when category === 'animales' */
  animalProfile?: AnimalProfile;
  /** v0.4 reusable synthetic voice identity for dreams */
  voiceIdentity?: VoiceIdentityProfile;
  /** v0.5 reusable 2D ONIRIA Cartoon character linked to this person (preserves 3D characterProfile) */
  cartoonCharacter?: CartoonCharacterProfile;
  // --- v0.5.1 Permanent Memory extensions ---
  entityOrigin?: EntityOriginType;
  nicknames?: string[];
  relationship?: string;
  physicalDescription?: string;
  spatialLayout?: string;
  furnitureNotes?: string;
  architectureNotes?: string;
  dreamVariations?: MemoryDreamVariation[];
  createdAt: string;
  updatedAt: string;
}

export interface ContinuityBible {
  characterTraits: string;
  architectureAndSpaces: string;
  lightingAndPalette: string;
  spatialContinuity: string;
}

export interface CinemaScene {
  id: string;
  sceneNumber: number;
  title: string;
  durationSeconds: SceneDuration;
  storyboardFrame: string;
  visualReferences: string;
  characterDirection: string;
  dialogue: string;
  gestures: string;
  cameraMovement: string;
  lighting: string;
  musicCue: string;
  sfxCue: string;
  continuityNote: string;
  externalPrompt: string;
  /** Optional 3D camera bookmark linked from ONIRIA Dream Walker */
  linkedCameraId?: string;
  /** Optional captured 3D reference frame data URL */
  capturedFrameDataUrl?: string;
}

export interface CapturedFrameRef {
  id: string;
  sceneId: string;
  sceneName: string;
  cameraName: string;
  dataUrl: string;
  framingNote: string;
  capturedAt: string;
}

export interface CinemaProduction {
  id: string;
  dreamId: string;
  title: string;
  visualStyle: string;
  screenplaySummary: string;
  continuityBible: ContinuityBible;
  scenes: CinemaScene[];
  provenance: ProvenanceType;
  /** Linked 3D ExplorerSceneState ID (v0.3) */
  linkedScene3DId?: string;
  /** Exported visual frames from the 3D Explorer (v0.3) */
  visualReferenceFrames?: CapturedFrameRef[];
  createdAt: string;
  updatedAt: string;
}

export type SoundscapeType = 'silencio' | 'lluvia' | 'brisa_cosmica' | 'dron_armonic';

export interface NarratorSettings {
  duration: 'corto' | 'medio' | 'extenso';
  readingSpeed: number; // 0.6 to 1.4
  genre: string;
  emotionalIntensity: number; // 1-10
  creativity: number; // 1-10
  pov: 'first' | 'third';
  selectedCharacters: string[];
  soundscape: SoundscapeType;
}

export interface NarrationBookmark {
  id: string;
  chapterIndex: number;
  seconds: number;
  label: string;
  createdAt: string;
}

export interface NarrationRecord {
  id: string;
  title: string;
  sourceDreamIds: string[];
  content: string;
  pacingNotes?: string;
  settings: NarratorSettings;
  progressCharIndex: number;
  provenance: ProvenanceType;
  createdAt: string;
  updatedAt: string;
  // --- v0.5.3 optional (backward compatible) ---
  progressChapterIndex?: number;
  progressSeconds?: number;
  bookmarks?: NarrationBookmark[];
  voice?: {
    mode: 'fer_neural' | 'local_browser';
    identityId?: string;
    style?: string;
    presetId?: string;
  };
}

export interface AlternativeReconstruction {
  id: string;
  sourceDreamId: string;
  title: string;
  /** Permanently locked as fictional content */
  provenance: 'fictional';
  modifiedNarrative: string;
  changesSummary: string;
  lightingMood: string;
  removedElements: string[];
  restoredCharacters: string[];
  fictionalDialogue: string;
  intensityLevel: number; // 1-10
  createdAt: string;
  updatedAt: string;
}

export type ExplorerBiome = 'santuario_niebla' | 'lago_esmeralda' | 'ciudad_arcos';
export type ExplorerLightingPreset =
  | 'medianoche_violeta'
  | 'alba_esmeralda'
  | 'eclipse_profundo'
  | 'atardecer_ambar'
  | 'niebla_lunar'
  | 'interior_brillante';

export type DreamWeatherType =
  | 'despejado'
  | 'niebla_densa'
  | 'lluvia'
  | 'ceniza'
  | 'tormenta';

export type SurfaceMaterialType =
  | 'stone'
  | 'grass'
  | 'dirt'
  | 'wood'
  | 'water'
  | 'metal'
  | 'ceramic';

export type MaterialPresetId =
  | 'piedra'
  | 'madera'
  | 'metal'
  | 'hormigon'
  | 'cristal'
  | 'vegetacion'
  | 'tela'
  | 'emisivo';

export type EditableObjectKind =
  // Original v0.1/v0.2 landmarks (preserved for full backward compatibility)
  | 'arco'
  | 'pabellon'
  | 'arbol'
  | 'monolito'
  | 'linterna'
  | 'portal'
  // Expanded v0.3 Architecture
  | 'casa_rural'
  | 'casa_urbana'
  | 'corredor'
  | 'patio'
  | 'habitacion'
  | 'cocina'
  | 'escalera'
  | 'puerta'
  | 'ventana'
  | 'edificio_abandonado'
  | 'construccion_incompleta'
  // Expanded v0.3 Nature
  | 'arbol_frondoso'
  | 'arbusto'
  | 'pasto'
  | 'montana'
  | 'rio'
  | 'lago'
  // Expanded v0.3 Objects & Actors (animation-ready)
  | 'silla'
  | 'mesa'
  | 'cama'
  | 'mueble'
  | 'vehiculo'
  | 'lampara'
  | 'electrodomestico'
  | 'cerca'
  | 'personaje'
  | 'animal'
  // Expanded v0.4.1 Interior & Food Props
  | 'restaurante_interior'
  | 'mostrador'
  | 'banco_madera'
  | 'plato_sushi'
  | 'plato_sushi_pan';

export type WorldElementOrigin = 'recalled' | 'completed';

export interface CharacterAnimationMeta {
  role?: string;
  stance?: 'idle' | 'seated' | 'walking';
  animationTrack?: string;
  // v0.4 Living Dreams articulated actor extensions
  linkedMemoryId?: string;
  humanProfile?: HumanAppearanceProfile;
  animation?: HumanAnimationType;
  animalProfile?: AnimalProfile;
  animalBehavior?: AnimalBehaviorType;
  voiceIdentity?: VoiceIdentityProfile;
}

export interface ExplorerPlacedObject {
  id: string;
  kind: EditableObjectKind;
  label: string;
  x: number;
  y?: number;
  z: number;
  rotationY: number;
  scale: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  materialPreset?: MaterialPresetId;
  colorHex?: string;
  roughness?: number;
  metalness?: number;
  /** Differentiates elements remembered from the dream vs added to complete the world */
  origin?: WorldElementOrigin;
  /** Functional hinged door open/closed state */
  isOpen?: boolean;
  /** Dream physics flags */
  floating?: boolean;
  phasing?: boolean;
  flickering?: boolean;
  /** Portal destinations (biome or another saved 3D scene) */
  targetBiome?: ExplorerBiome;
  targetSceneId?: string;
  /** Animation-ready character metadata for future ONIRIA updates */
  characterMeta?: CharacterAnimationMeta;
}

export interface TerrainProfile {
  roughness: number; // 0 to 2
  hillScale: number; // 0.4 to 2.0
  waterLevel: number; // -1.8 to 1.2
  surfaceType: SurfaceMaterialType;
}

export interface DreamPhysicsConfig {
  reducedGravity: boolean;
  floating: boolean;
  scaleShifts: boolean;
  localizedFog: boolean;
  phasingObjects: boolean;
  flickeringLights: boolean;
  portalsEnabled: boolean;
  progressiveAtmosphere: boolean;
  visualDistortion: boolean;
}

export type CameraFramingPreset =
  | 'gran_angular'
  | 'cine_35mm'
  | 'retrato_50mm'
  | 'tele_85mm';

export interface DirectorCameraBookmark {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
  framingPreset: CameraFramingPreset;
  createdAt: string;
}

export interface PointOfInterest {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  note: string;
}

export interface ExplorerSceneState {
  id: string;
  name: string;
  dreamId?: string;
  biome: ExplorerBiome;
  fogDensity: number; // 0.005 to 0.06
  lightingPreset: ExplorerLightingPreset;
  objects: ExplorerPlacedObject[];
  updatedAt: string;
  // v0.3 Dream Walker extensions (all optional for full v0.1/v0.2 backward compatibility)
  weather?: DreamWeatherType;
  terrain?: TerrainProfile;
  physics?: DreamPhysicsConfig;
  sunElevation?: number; // 0.15 to 1.4
  ambientLightIntensity?: number; // 0.4 to 2.0
  worldSummary?: string;
  provenance?: ProvenanceType;
  cameraBookmarks?: DirectorCameraBookmark[];
  pointsOfInterest?: PointOfInterest[];
  capturedFrames?: CapturedFrameRef[];
  // v0.4 Living Dreams timeline & test isolation extensions
  events?: DreamExperienceEvent[];
  experienceDuration?: number;
  defaultExperienceMode?: DreamExperienceMode;
  isTestScenario?: boolean;
  /** Optional first-person seated spawn & camera defaults */
  initialCameraMode?: 'first' | 'third';
  firstPersonSeated?: boolean;
  initialPlayerPose?: { x: number; y?: number; z: number; yaw: number; pitch: number };
}

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ExperienceMode = 'journal' | 'studio';
export type ExperienceModePreference = 'auto' | 'journal' | 'studio';

export interface ExplorerSessionSnapshot {
  sceneId?: string;
  sceneName?: string;
  dreamId?: string;
  biome: ExplorerBiome;
  lightingPreset: ExplorerLightingPreset;
  weather?: DreamWeatherType;
  fogDensity: number;
  terrain?: TerrainProfile;
  physics?: DreamPhysicsConfig;
  sunElevation?: number;
  ambientLightIntensity?: number;
  cameraMode: 'third' | 'first';
  playerX: number;
  playerY?: number;
  playerZ: number;
  playerYaw: number;
  playerPitch: number;
  isFullscreen?: boolean;
  objects?: ExplorerPlacedObject[];
  cameraBookmarks?: DirectorCameraBookmark[];
  pointsOfInterest?: PointOfInterest[];
  capturedFrames?: CapturedFrameRef[];
  worldSummary?: string;
  provenance?: ProvenanceType;
  events?: DreamExperienceEvent[];
  experienceMode?: DreamExperienceMode;
  timelineTime?: number;
  isTestScenario?: boolean;
}

export type AutomationTier = 'quick_record' | 'smart_processing' | 'full_production';

export interface DreamAutomationSettings {
  defaultTier: AutomationTier;
  autoCorrect: boolean;
  autoExtractEntities: boolean;
  autoDetectConnections: boolean;
  showOptionalInterpretations: boolean;
  defaultDreamerName: string;
  customCategories: string[];
}

export interface DreamCollection {
  id: string;
  name: string;
  description: string;
  color: string;
  dreamIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DreamFusionSourceFragment {
  dreamId: string;
  dreamTitle: string;
  dreamDate: string;
  excerpt: string;
}

export interface DreamFusionProject {
  id: string;
  title: string;
  format: 'historia' | 'guion' | 'base_2d';
  /** Permanently locked as creative/fictional work */
  provenance: 'fictional';
  sourceDreamIds: string[];
  sourceFragments: DreamFusionSourceFragment[];
  combinedNarrative: string;
  creativeNotes: string;
  linkedCartoonProductionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OniriaSettings {
  id: 'user_preferences';
  aiConsentGranted: boolean;
  hideDisturbingContent: boolean;
  reducedIntensity: boolean;
  nightModeDim: boolean;
  graphicsQuality: GraphicsQuality;
  reducedEffects: boolean;
  experienceModePreference: ExperienceModePreference;
  compressPhotos?: boolean;
  cameraSensitivity?: number;
  /** v0.4 actor simulation budget for mobile/iPhone optimization */
  maxActiveActors?: number;
  /** v0.4 independent spatial audio channel gains */
  audioMix?: AudioMixSettings;
  /** v0.5.1 Dream Intelligence automation & archival preferences */
  automation?: DreamAutomationSettings;
}

export interface OniriaBackupPayload {
  schemaVersion: '0.1' | '0.2' | '0.3' | '0.4' | '0.5' | '0.5.1' | '0.5.3';
  app: 'ONIRIA';
  exportedAt: string;
  dreams: DreamRecord[];
  memories: MemoryItem[];
  productions: CinemaProduction[];
  narrations: NarrationRecord[];
  reconstructions: AlternativeReconstruction[];
  scenes3d: ExplorerSceneState[];
  /** v0.5 Dream Cartoon 2D characters & productions (optional for v0.1-v0.4 compatibility) */
  cartoonCharacters?: CartoonCharacterProfile[];
  cartoonProductions?: CartoonProduction[];
  /** v0.5.1 Dream Intelligence collections & Dream Fusion creative projects */
  collections?: DreamCollection[];
  fusions?: DreamFusionProject[];
  /** v0.5.3 FER Voice Studio profiles and custom pronunciations (voice packs are not included). */
  ferVoice?: import('../utils/ferVoiceBackupSchema').FerVoiceBackupSection;
  settings: OniriaSettings;
}

export type AppView =
  | 'home'
  | 'journal'
  | 'library'
  | 'atlas'
  | 'director'
  | 'narrator'
  | 'explorer3d'
  | 'cartoon2d'
  | 'fusion'
  | 'reconstructions'
  | 'voicestudio'
  | 'privacy';
