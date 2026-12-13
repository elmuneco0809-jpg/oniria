import type { ProvenanceType, VoiceIdentityProfile } from '../types/oniria';

export type CartoonAgeGroup =
  | 'nino'
  | 'adolescente'
  | 'adulto_joven'
  | 'adulto'
  | 'adulto_mayor';

export type CartoonBuildType = 'delgada' | 'media' | 'atletica' | 'robusta' | 'corpulenta';

export type CartoonBodyDistribution =
  | 'equilibrada'
  | 'hombros_anchos'
  | 'cadera_ancha'
  | 'torso_largo'
  | 'piernas_largas';

export type CartoonHeadShape = 'ovalada' | 'redondeada' | 'angulosa' | 'corazon' | 'alargada';

export type CartoonHairStyle =
  | 'corto'
  | 'largo'
  | 'lacio'
  | 'ondulado'
  | 'rizado'
  | 'muy_rizado'
  | 'recogido'
  | 'coletas'
  | 'trenzas'
  | 'rapado'
  | 'calvicie'
  | 'canas';

export type CartoonTopClothing =
  | 'camiseta'
  | 'camiseta_estampada'
  | 'camisa'
  | 'sudadera'
  | 'abrigo'
  | 'vestido'
  | 'uniforme'
  | 'pijama';

export type CartoonBottomClothing =
  | 'pantalon'
  | 'mezclilla'
  | 'shorts'
  | 'falda'
  | 'pijama'
  | 'ninguno';

export type CartoonOuterLayer = 'ninguno' | 'mandil' | 'chamarra' | 'bufanda';

export type CartoonFootwear = 'tenis' | 'zapatos' | 'botas' | 'sandalias' | 'descalzo';

export type CartoonAccessory = 'ninguno' | 'lentes' | 'aretes' | 'collar' | 'gorra' | 'reloj';

export type CartoonPrintPattern =
  | 'ninguno'
  | 'lobo'
  | 'estrellas'
  | 'rayas'
  | 'botanico'
  | 'emblema';

export type CartoonClothingFit = 'ajustado' | 'regular' | 'holgado';

export type CartoonPerspective = 'frontal' | 'tres_cuartos' | 'lateral' | 'trasera';

export type CartoonAnimationId =
  | 'reposo'
  | 'respiracion'
  | 'parpadeo'
  | 'caminar'
  | 'girar'
  | 'sentarse'
  | 'levantarse'
  | 'conversar'
  | 'senalar'
  | 'cruzar_brazos'
  | 'sujetar_objeto'
  | 'entregar_objeto';

export type CartoonExpressionId =
  | 'neutral'
  | 'feliz'
  | 'triste'
  | 'enojado'
  | 'asustado'
  | 'sorprendido'
  | 'confundido'
  | 'preocupado'
  | 'cansado'
  | 'risa';

export type CartoonViseme = 'rest' | 'A' | 'E' | 'I' | 'O' | 'U' | 'MBP' | 'FV' | 'CONS';

export type CartoonSceneId =
  | 'restaurante'
  | 'habitacion'
  | 'sala'
  | 'cocina'
  | 'corredor'
  | 'patio'
  | 'calle'
  | 'naturaleza';

export type CartoonLightingMood =
  | 'calido_restaurante'
  | 'noche_onirica'
  | 'amanecer_suave'
  | 'atardecer_dorado'
  | 'luz_dia'
  | 'penumbra_azul';

export type CartoonCameraShot =
  | 'plano_general'
  | 'plano_medio'
  | 'primer_plano'
  | 'primerisimo_primer_plano';

export type CartoonAspectRatio = '16:9' | '9:16';

export type CartoonPropKind = 'plato_comida' | 'plato_vacio' | 'taza' | 'libro' | 'linterna' | 'bolsa';

export interface CartoonBodyProportions {
  heightScale: number; // 0.72 - 1.18
  shoulderWidth: number; // 0.8 - 1.25
  waistWidth: number; // 0.78 - 1.3
  legLength: number; // 0.85 - 1.18
  armLength: number; // 0.88 - 1.14
}

export interface CartoonFacialConfig {
  headShape: CartoonHeadShape;
  eyeColor: string;
  eyeSize: number; // 0.85 - 1.2
  eyebrowThickness: number; // 0.75 - 1.35
  noseStyle: 'suave' | 'definida' | 'pequena' | 'aguilena';
  freckles?: boolean;
  blushIntensity?: number; // 0 - 1
  facialHair?: 'ninguno' | 'barba_corta' | 'bigote';
}

export interface CartoonWardrobeConfig {
  top: CartoonTopClothing;
  topColor: string;
  topSecondaryColor: string;
  printPattern: CartoonPrintPattern;
  sleeveLength: 'corta' | 'media' | 'larga';
  fit: CartoonClothingFit;
  bottom: CartoonBottomClothing;
  bottomColor: string;
  rolledCuffs?: boolean;
  outerLayer: CartoonOuterLayer;
  outerColor: string;
  footwear: CartoonFootwear;
  footwearColor: string;
  accessory: CartoonAccessory;
  accessoryColor: string;
}

export interface CartoonCharacterProfile {
  id: string;
  name: string;
  role?: string;
  linkedMemoryId?: string;
  ageGroup: CartoonAgeGroup;
  build: CartoonBuildType;
  distribution: CartoonBodyDistribution;
  skinTone: string;
  hairStyle: CartoonHairStyle;
  hairColor: string;
  hairHighlightColor?: string;
  proportions: CartoonBodyProportions;
  face: CartoonFacialConfig;
  wardrobe: CartoonWardrobeConfig;
  voiceIdentity?: VoiceIdentityProfile;
  defaultPerspective: CartoonPerspective;
  defaultExpression: CartoonExpressionId;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartoonPropState {
  id: string;
  kind: CartoonPropKind;
  label: string;
  x: number; // world stage X (0..1280)
  y: number; // world stage Y (0..720)
  visible: boolean;
  carrierActorId?: string | null;
  scale?: number;
}

export interface CartoonCameraKeyframe {
  startTime: number;
  duration: number;
  shot: CartoonCameraShot;
  focusX: number; // world X (0..1280)
  focusY: number; // world Y (0..720)
  endFocusX?: number;
  endFocusY?: number;
  zoom?: number;
  endZoom?: number;
  followActorId?: string;
  label?: string;
}

export interface CartoonPhonemeMark {
  time: number; // seconds relative to line start
  duration: number;
  viseme: CartoonViseme;
}

export interface CartoonDialogueCue {
  speakerActorId: string;
  speakerName: string;
  text: string;
  audioUrl?: string;
  phonemes?: CartoonPhonemeMark[];
}

export interface CartoonTimelineEvent {
  id: string;
  title: string;
  startTime: number;
  duration: number;
  actorIds: string[];
  positions?: Record<string, { x: number; y: number }>;
  destinations?: Record<string, { x: number; y: number }>;
  perspectives?: Record<string, CartoonPerspective>;
  facing?: Record<string, 1 | -1>;
  animations?: Record<string, CartoonAnimationId>;
  animationSpeed?: number;
  animationIntensity?: number;
  expressions?: Record<string, CartoonExpressionId>;
  lookAtTargets?: Record<string, string | { x: number; y: number }>;
  seatIds?: Record<string, string | null>;
  propUpdates?: Record<
    string,
    { visible?: boolean; x?: number; y?: number; carrierActorId?: string | null }
  >;
  dialogue?: CartoonDialogueCue;
  lightingMood?: CartoonLightingMood;
  provenance: 'confirmed_memory' | 'ai_inference' | 'fictional';
}

export interface CartoonMissingAsset {
  kind: 'character' | 'scene' | 'prop';
  name: string;
  reason: string;
  suggestedFallback: string;
  status: 'pending' | 'resolved';
}

export interface CartoonProduction {
  id: string;
  title: string;
  summary: string;
  dreamId?: string;
  sceneId: CartoonSceneId;
  lightingMood: CartoonLightingMood;
  aspectRatio: CartoonAspectRatio;
  duration: number;
  isDemo?: boolean;
  provenance: ProvenanceType;
  characters: CartoonCharacterProfile[];
  initialActorStates: Record<
    string,
    {
      x: number;
      y: number;
      facing: 1 | -1;
      perspective: CartoonPerspective;
      animation: CartoonAnimationId;
      expression: CartoonExpressionId;
      seatId?: string | null;
    }
  >;
  props: CartoonPropState[];
  events: CartoonTimelineEvent[];
  cameraTrack: CartoonCameraKeyframe[];
  missingAssets?: CartoonMissingAsset[];
  createdAt: string;
  updatedAt: string;
}

export interface EvaluatedCartoonActor {
  id: string;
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
  gazeTarget: { x: number; y: number } | null;
  viseme: CartoonViseme;
  isSpeaking: boolean;
  seatY: number | null;
  seatId: string | null;
  heldPropId: string | null;
  handTarget: { x: number; y: number } | null;
}

export interface EvaluatedCartoonCamera {
  focusX: number;
  focusY: number;
  zoom: number;
  shot: CartoonCameraShot;
  label: string;
}

export interface EvaluatedCartoonFrame {
  time: number;
  duration: number;
  sceneId: CartoonSceneId;
  lightingMood: CartoonLightingMood;
  actors: EvaluatedCartoonActor[];
  props: CartoonPropState[];
  camera: EvaluatedCartoonCamera;
  activeEvent: CartoonTimelineEvent | null;
  activeDialogue: (CartoonDialogueCue & { eventId: string; progress: number }) | null;
  windStrength: number;
}
