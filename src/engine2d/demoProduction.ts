import type { CartoonCharacterProfile, CartoonProduction } from './types';
import { getSceneSpec } from './sceneRenderer';

/**
 * ONIRIA v0.5.0 — THREE SIGNATURE ORIGINAL CHARACTERS (Artistic Benchmark Cast)
 * Strictly designed as distinct, recognizable characters in ONIRIA Cartoon Style
 * for technical inspection and the First Artistic Demonstration.
 */
export function createSignatureCharacters(): CartoonCharacterProfile[] {
  const stamp = '2026-01-01T00:00:00.000Z';

  // PERSONAJE A — Tomás: Joven hombre delgado, cabello largo y rizado, vestimenta casual, rostro expresivo
  const personajeA: CartoonCharacterProfile = {
    id: 'demo_personaje_a',
    name: 'Tomás (Personaje A)',
    role: 'Joven protagonista · Cabello largo rizado',
    ageGroup: 'adulto_joven',
    build: 'delgada',
    distribution: 'piernas_largas',
    skinTone: '#e8c1a0',
    hairStyle: 'rizado',
    hairColor: '#2d211d',
    hairHighlightColor: '#5c433a',
    proportions: {
      heightScale: 1.0,
      shoulderWidth: 0.94,
      waistWidth: 0.88,
      legLength: 1.05,
      armLength: 1.02,
    },
    face: {
      headShape: 'alargada',
      eyeColor: '#5b4230',
      eyeSize: 1.05,
      eyebrowThickness: 1.08,
      noseStyle: 'definida',
      freckles: false,
      blushIntensity: 0.24,
      facialHair: 'ninguno',
    },
    wardrobe: {
      top: 'sudadera',
      topColor: '#355c7d',
      topSecondaryColor: '#e8d9c0',
      printPattern: 'ninguno',
      sleeveLength: 'larga',
      fit: 'regular',
      bottom: 'pantalon',
      bottomColor: '#2b2d3b',
      rolledCuffs: false,
      outerLayer: 'ninguno',
      outerColor: '#2e3a4d',
      footwear: 'tenis',
      footwearColor: '#c94c4c',
      accessory: 'ninguno',
      accessoryColor: '#d9b56c',
    },
    defaultPerspective: 'tres_cuartos',
    defaultExpression: 'neutral',
    notes: 'Personaje A de referencia artística ONIRIA v0.5.0.',
    createdAt: stamp,
    updatedAt: stamp,
  };

  // PERSONAJE B — Valeria: Mujer adulta, cabello largo ondulado, camiseta estampada morada con lobo, pantalón mezclilla remangado
  const personajeB: CartoonCharacterProfile = {
    id: 'demo_personaje_b',
    name: 'Valeria (Personaje B)',
    role: 'Mujer adulta · Camiseta estampada y mezclilla',
    ageGroup: 'adulto',
    build: 'media',
    distribution: 'cadera_ancha',
    skinTone: '#e3b896',
    hairStyle: 'ondulado',
    hairColor: '#3b241c',
    hairHighlightColor: '#7a4f3e',
    proportions: {
      heightScale: 0.96,
      shoulderWidth: 0.92,
      waistWidth: 0.88,
      legLength: 1.02,
      armLength: 0.98,
    },
    face: {
      headShape: 'corazon',
      eyeColor: '#3e6259',
      eyeSize: 1.08,
      eyebrowThickness: 0.92,
      noseStyle: 'suave',
      freckles: true,
      blushIntensity: 0.34,
      facialHair: 'ninguno',
    },
    wardrobe: {
      top: 'camiseta_estampada',
      topColor: '#5c3c8a',
      topSecondaryColor: '#e6d8ff',
      printPattern: 'lobo',
      sleeveLength: 'corta',
      fit: 'regular',
      bottom: 'mezclilla',
      bottomColor: '#3b5a8a',
      rolledCuffs: true,
      outerLayer: 'ninguno',
      outerColor: '#4c3e5e',
      footwear: 'tenis',
      footwearColor: '#2a2e3f',
      accessory: 'aretes',
      accessoryColor: '#f0c46c',
    },
    defaultPerspective: 'tres_cuartos',
    defaultExpression: 'feliz',
    notes: 'Personaje B de referencia artística ONIRIA v0.5.0.',
    createdAt: stamp,
    updatedAt: stamp,
  };

  // PERSONAJE C — Haneul: Hombre adulto, cabello corto, camiseta blanca y mandil de cocina
  const personajeC: CartoonCharacterProfile = {
    id: 'demo_personaje_c',
    name: 'Haneul (Personaje C)',
    role: 'Cocinero · Camiseta blanca y mandil',
    ageGroup: 'adulto',
    build: 'atletica',
    distribution: 'hombros_anchos',
    skinTone: '#f2d8c4',
    hairStyle: 'corto',
    hairColor: '#1d1c26',
    hairHighlightColor: '#43465c',
    proportions: {
      heightScale: 1.04,
      shoulderWidth: 1.1,
      waistWidth: 0.98,
      legLength: 1.0,
      armLength: 1.02,
    },
    face: {
      headShape: 'angulosa',
      eyeColor: '#23202a',
      eyeSize: 0.92,
      eyebrowThickness: 1.18,
      noseStyle: 'definida',
      freckles: false,
      blushIntensity: 0.14,
      facialHair: 'ninguno',
    },
    wardrobe: {
      top: 'camiseta',
      topColor: '#f4f2ec',
      topSecondaryColor: '#d9d5cc',
      printPattern: 'ninguno',
      sleeveLength: 'corta',
      fit: 'regular',
      bottom: 'pantalon',
      bottomColor: '#262b38',
      rolledCuffs: false,
      outerLayer: 'mandil',
      outerColor: '#2b475c',
      footwear: 'zapatos',
      footwearColor: '#242126',
      accessory: 'reloj',
      accessoryColor: '#8d99ad',
    },
    defaultPerspective: 'tres_cuartos',
    defaultExpression: 'neutral',
    notes: 'Personaje C de referencia artística ONIRIA v0.5.0.',
    createdAt: stamp,
    updatedAt: stamp,
  };

  return [personajeA, personajeB, personajeC];
}

export function createDefaultCartoonCharacter(name = 'Nuevo personaje 2D', linkedMemoryId?: string): CartoonCharacterProfile {
  const now = new Date().toISOString();
  return {
    id: `char2d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    role: 'Personaje personalizado',
    linkedMemoryId,
    ageGroup: 'adulto_joven',
    build: 'media',
    distribution: 'equilibrada',
    skinTone: '#e6be9c',
    hairStyle: 'corto',
    hairColor: '#2b201d',
    proportions: {
      heightScale: 1.0,
      shoulderWidth: 1.0,
      waistWidth: 1.0,
      legLength: 1.0,
      armLength: 1.0,
    },
    face: {
      headShape: 'ovalada',
      eyeColor: '#4c3a2b',
      eyeSize: 1.0,
      eyebrowThickness: 1.0,
      noseStyle: 'suave',
      freckles: false,
      blushIntensity: 0.22,
      facialHair: 'ninguno',
    },
    wardrobe: {
      top: 'camiseta',
      topColor: '#4c5b8a',
      topSecondaryColor: '#dce3f5',
      printPattern: 'ninguno',
      sleeveLength: 'corta',
      fit: 'regular',
      bottom: 'mezclilla',
      bottomColor: '#364d75',
      rolledCuffs: false,
      outerLayer: 'ninguno',
      outerColor: '#2f3e52',
      footwear: 'tenis',
      footwearColor: '#2e3342',
      accessory: 'ninguno',
      accessoryColor: '#d9b56c',
    },
    defaultPerspective: 'tres_cuartos',
    defaultExpression: 'neutral',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * FIRST ARTISTIC DEMONSTRATION — ONIRIA v0.5.0 (13.5 seconds)
 *
 * Strictly tagged `isDemo: true` (technical/artistic showcase, NOT an official version of any personal dream).
 * Choreographed beats:
 *   0.0s – 3.0s: Chef Haneul walks out from the right kitchen door carrying a steaming dish (non-sliding stride!).
 *   3.0s – 5.2s: Haneul steps to the counter and hands the dish smoothly over toward Tomás with polite greeting.
 *   5.2s – 7.4s: Cinematic close-up push on Tomás reacting with unmistakable surprise & raised eyebrows.
 *   7.4s – 10.2s: Valeria walks gracefully from the left side across the floor and sits cleanly on the wooden stool next to Tomás.
 *   10.2s – 13.5s: Valeria smiles & speaks playfully while Tomás turns toward her; both exchange expressive glances as camera pulls to warm medium two-shot.
 */
export function createArtisticDemoProduction(): CartoonProduction {
  const [tomas, valeria, haneul] = createSignatureCharacters();
  const spec = getSceneSpec('restaurante');
  const groundY = spec.groundY;
  const now = '2026-01-01T00:00:00.000Z';

  return {
    id: 'demo_artistic_v050',
    title: 'Demostración artística ONIRIA 2D — Restaurante',
    summary:
      'Escena demostrativa de 13.5 s en estilo ONIRIA Toon 2.5D para evaluar anatomía estilizada, caminata sin deslizamiento, entrega de objetos, asiento preciso, expresiones faciales y cámara cinematográfica. No modifica ni sustituye sueños reales del diario.',
    sceneId: 'restaurante',
    lightingMood: 'calido_restaurante',
    aspectRatio: '16:9',
    duration: 13.5,
    isDemo: true,
    provenance: 'fictional',
    characters: [tomas, valeria, haneul],
    initialActorStates: {
      [tomas.id]: {
        x: 525,
        y: groundY,
        facing: 1,
        perspective: 'tres_cuartos',
        animation: 'sentarse',
        expression: 'neutral',
        seatId: 'banco_2',
      },
      [valeria.id]: {
        x: 215,
        y: groundY + 66,
        facing: 1,
        perspective: 'tres_cuartos',
        animation: 'cruzar_brazos',
        expression: 'neutral',
        seatId: null,
      },
      [haneul.id]: {
        x: 1045,
        y: groundY - 30,
        facing: -1,
        perspective: 'lateral',
        animation: 'sujetar_objeto',
        expression: 'feliz',
        seatId: null,
      },
    },
    props: [
      {
        id: 'plato_demo',
        kind: 'plato_comida',
        label: 'Plato recién servido',
        x: 960,
        y: groundY - 122,
        visible: true,
        carrierActorId: haneul.id,
        scale: 1.08,
      },
    ],
    events: [
      {
        id: 'demo_beat_1',
        title: 'Entrada del cocinero con el plato',
        startTime: 0,
        duration: 3.0,
        actorIds: [haneul.id, tomas.id, valeria.id],
        destinations: {
          [haneul.id]: { x: 742, y: groundY + 12 },
        },
        perspectives: {
          [haneul.id]: 'tres_cuartos',
          [tomas.id]: 'tres_cuartos',
          [valeria.id]: 'tres_cuartos',
        },
        facing: {
          [haneul.id]: -1,
          [tomas.id]: 1,
          [valeria.id]: 1,
        },
        animations: {
          [haneul.id]: 'sujetar_objeto',
          [tomas.id]: 'sentarse',
          [valeria.id]: 'cruzar_brazos',
        },
        expressions: {
          [haneul.id]: 'feliz',
          [tomas.id]: 'neutral',
          [valeria.id]: 'neutral',
        },
        lookAtTargets: {
          [haneul.id]: tomas.id,
          [tomas.id]: haneul.id,
          [valeria.id]: haneul.id,
        },
        seatIds: {
          [tomas.id]: 'banco_2',
        },
        provenance: 'fictional',
      },
      {
        id: 'demo_beat_2',
        title: 'Entrega del plato frente a la barra',
        startTime: 3.0,
        duration: 2.2,
        actorIds: [haneul.id, tomas.id],
        animations: {
          [haneul.id]: 'entregar_objeto',
          [tomas.id]: 'sentarse',
        },
        expressions: {
          [haneul.id]: 'feliz',
          [tomas.id]: 'confundido',
        },
        lookAtTargets: {
          [haneul.id]: tomas.id,
          [tomas.id]: haneul.id,
        },
        propUpdates: {
          plato_demo: {
            visible: true,
            carrierActorId: haneul.id,
            x: 618,
            y: 404,
          },
        },
        dialogue: {
          speakerActorId: haneul.id,
          speakerName: 'Haneul',
          text: 'Aquí tiene su plato recién preparado.',
        },
        provenance: 'fictional',
      },
      {
        id: 'demo_beat_3',
        title: 'Reacción de sorpresa en primer plano',
        startTime: 5.2,
        duration: 2.2,
        actorIds: [tomas.id, haneul.id],
        perspectives: {
          [tomas.id]: 'tres_cuartos',
          [haneul.id]: 'tres_cuartos',
        },
        animations: {
          [tomas.id]: 'conversar',
          [haneul.id]: 'reposo',
        },
        expressions: {
          [tomas.id]: 'sorprendido',
          [haneul.id]: 'neutral',
        },
        lookAtTargets: {
          [tomas.id]: { x: 604, y: 404 },
          [haneul.id]: tomas.id,
        },
        propUpdates: {
          plato_demo: {
            visible: true,
            carrierActorId: null,
            x: 604,
            y: 404,
          },
        },
        dialogue: {
          speakerActorId: tomas.id,
          speakerName: 'Tomás',
          text: '¿En serio esto es lo que pedí?',
        },
        provenance: 'fictional',
      },
      {
        id: 'demo_beat_4',
        title: 'Valeria camina hacia el banco contiguo',
        startTime: 7.4,
        duration: 2.2,
        actorIds: [valeria.id, haneul.id, tomas.id],
        destinations: {
          [valeria.id]: { x: 375, y: groundY },
          [haneul.id]: { x: 905, y: groundY - 14 },
        },
        facing: {
          [valeria.id]: 1,
          [haneul.id]: 1,
          [tomas.id]: -1,
        },
        perspectives: {
          [valeria.id]: 'lateral',
          [haneul.id]: 'tres_cuartos',
          [tomas.id]: 'tres_cuartos',
        },
        animations: {
          [valeria.id]: 'caminar',
          [haneul.id]: 'caminar',
          [tomas.id]: 'sentarse',
        },
        expressions: {
          [valeria.id]: 'feliz',
          [tomas.id]: 'confundido',
          [haneul.id]: 'neutral',
        },
        lookAtTargets: {
          [valeria.id]: tomas.id,
          [tomas.id]: valeria.id,
        },
        provenance: 'fictional',
      },
      {
        id: 'demo_beat_5',
        title: 'Valeria se sienta junto a Tomás',
        startTime: 9.6,
        duration: 1.3,
        actorIds: [valeria.id, tomas.id, haneul.id],
        perspectives: {
          [valeria.id]: 'tres_cuartos',
          [tomas.id]: 'tres_cuartos',
          [haneul.id]: 'tres_cuartos',
        },
        facing: {
          [valeria.id]: 1,
          [tomas.id]: -1,
          [haneul.id]: -1,
        },
        seatIds: {
          [valeria.id]: 'banco_1',
          [tomas.id]: 'banco_2',
        },
        animations: {
          [valeria.id]: 'sentarse',
          [tomas.id]: 'sentarse',
          [haneul.id]: 'reposo',
        },
        expressions: {
          [valeria.id]: 'feliz',
          [tomas.id]: 'sorprendido',
        },
        lookAtTargets: {
          [valeria.id]: tomas.id,
          [tomas.id]: valeria.id,
        },
        provenance: 'fictional',
      },
      {
        id: 'demo_beat_6',
        title: 'Intercambio de miradas y sonrisa cómplice',
        startTime: 10.9,
        duration: 2.6,
        actorIds: [valeria.id, tomas.id],
        animations: {
          [valeria.id]: 'conversar',
          [tomas.id]: 'sentarse',
        },
        expressions: {
          [valeria.id]: 'risa',
          [tomas.id]: 'feliz',
        },
        lookAtTargets: {
          [valeria.id]: tomas.id,
          [tomas.id]: valeria.id,
        },
        dialogue: {
          speakerActorId: valeria.id,
          speakerName: 'Valeria',
          text: 'Si no lo quieres, yo me lo como con gusto.',
        },
        provenance: 'fictional',
      },
    ],
    cameraTrack: [
      {
        startTime: 0,
        duration: 3.0,
        shot: 'plano_general',
        focusX: 670,
        focusY: 420,
        endFocusX: 635,
        endFocusY: 420,
        zoom: 1.0,
        endZoom: 1.08,
        label: 'Plano general · Entrada',
      },
      {
        startTime: 3.0,
        duration: 2.2,
        shot: 'plano_medio',
        focusX: 640,
        focusY: 420,
        endFocusX: 625,
        endFocusY: 410,
        zoom: 1.32,
        endZoom: 1.46,
        label: 'Plano medio · Entrega',
      },
      {
        startTime: 5.2,
        duration: 2.2,
        shot: 'primer_plano',
        focusX: 540,
        focusY: 388,
        endFocusX: 528,
        endFocusY: 382,
        zoom: 1.92,
        endZoom: 2.15,
        label: 'Primer plano · Sorpresa',
      },
      {
        startTime: 7.4,
        duration: 3.5,
        shot: 'plano_medio',
        focusX: 430,
        focusY: 425,
        endFocusX: 465,
        endFocusY: 416,
        zoom: 1.24,
        endZoom: 1.38,
        label: 'Travelling · Acercamiento',
      },
      {
        startTime: 10.9,
        duration: 2.6,
        shot: 'plano_medio',
        focusX: 455,
        focusY: 405,
        endFocusX: 462,
        endFocusY: 398,
        zoom: 1.56,
        endZoom: 1.72,
        label: 'Dos planos · Miradas',
      },
    ],
    missingAssets: [],
    createdAt: now,
    updatedAt: now,
  };
}
