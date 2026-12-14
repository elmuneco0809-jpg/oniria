/**
 * ONIRIA Local Intelligence service — drop-in replacement for the former Gemini `aiClient`.
 *
 * Same method names and response shapes the UI already uses, but every call runs locally in
 * the browser (no fetch, no API keys, works offline). Results are rule-based organization
 * of the user's own text and must never be presented as generative AI.
 */
import type {
  ContinuityBible,
  DreamRecord,
  MemoryCategory,
  MemoryItem,
  NarratorSettings,
  ProvenanceType,
  SceneDuration,
  ExplorerSceneState,
} from '../types/oniria';
import type { CartoonAspectRatio, CartoonCharacterProfile, CartoonProduction } from '../engine2d/types';
import {
  sanitizeDreamIntelligenceResult,
  type SanitizedDreamIntelligence,
} from '../utils/dreamIntelligence';
import { analyzeDreamLocally, LOCAL_PROTOCOL_LABEL, processDreamLocally } from '../localIntelligence/dreamProcessor';
import {
  compareDreamsLocally,
  directorScriptLocally,
  dreamFusionLocally,
  dreamToCartoonLocally,
  dreamToExperienceLocally,
  dreamToWorldLocally,
  narratorStoryLocally,
  reconstructAlternativeLocally,
  semanticSearchLocally,
} from '../localIntelligence/producers';
import { validateAndSanitizeDreamWorld } from '../engine3d/dreamWorldValidator';
import { validateAndSanitizeDreamExperience } from '../engine3d/livingDreamEngine';
import { validateAndSanitizeCartoonProduction } from '../engine2d/timelineEngine';

export interface AIStatusResponse {
  configured: boolean;
  model: string;
  protocolLoaded?: boolean;
  protocolVersion?: string;
  provider: string;
  privacyNotice: string;
}

export interface ProcessDreamResponse {
  provenance: 'ai_inference';
  protocolVersion: string;
  result: SanitizedDreamIntelligence;
}

export interface SemanticSearchResponse {
  provenance: 'ai_inference';
  matches: Array<{ dreamId: string; reason: string }>;
}

export interface DreamFusionResponse {
  provenance: 'fictional';
  result: { title: string; combinedNarrative: string; creativeNotes: string };
}

export interface AnalyzeDreamResponse {
  provenance: 'ai_inference';
  disclaimer: string;
  result: {
    suggestedTitle: string;
    correctedNarrative: string;
    organizedFragments: string;
    narrativeReconstruction: string;
    events: string[];
    emotions: string[];
    extractedEntities: Array<{ name: string; category: MemoryCategory; description: string }>;
    recurringMatches: string[];
    priorDreamConnections?: Array<{ dreamTitle: string; connectionNote: string }>;
    cinematicProposal?: { logline: string; visualAtmosphere: string; cameraApproach: string; soundDirection: string };
    followUpQuestions: string[];
  };
}

export interface CompareDreamsResponse {
  provenance: 'ai_inference';
  disclaimer: string;
  result: {
    overview: string;
    sharedElements: string[];
    atmosphericContrasts: string[];
    narrativeConnections: string[];
    reflectionPrompts: string[];
  };
}

export interface DirectorScriptResponse {
  provenance: 'ai_inference';
  result: {
    screenplaySummary: string;
    continuityBible: ContinuityBible;
    scenes: Array<{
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
    }>;
  };
}

export interface NarratorStoryResponse {
  provenance: ProvenanceType;
  result: { title: string; story: string; pacingNotes: string };
}

export interface ReconstructAltResponse {
  provenance: 'fictional';
  result: { title: string; modifiedNarrative: string; changesSummary: string; suggestedDialogue: string };
}

export const LOCAL_INTELLIGENCE_NOTICE =
  'ONIRIA Local Intelligence trabaja dentro de tu dispositivo con reglas lingüísticas y diccionarios. No envía tus sueños a ningún servicio, no requiere internet ni claves, y no es un modelo generativo: organiza y detecta, pero no inventa ni interpreta.';

/** Runs synchronous local work after yielding a frame so the UI can show progress. */
function local<T>(fn: () => T, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      if (signal?.aborted) {
        reject(new DOMException('Cancelado', 'AbortError'));
        return;
      }
      try {
        resolve(fn());
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(run, 0));
    else setTimeout(run, 0);
  });
}

export const localIntelligence = {
  async getStatus(): Promise<AIStatusResponse> {
    return {
      configured: true,
      model: LOCAL_PROTOCOL_LABEL,
      protocolLoaded: true,
      protocolVersion: '0.5.3-local',
      provider: 'ONIRIA Local Intelligence (en el dispositivo)',
      privacyNotice: LOCAL_INTELLIGENCE_NOTICE,
    };
  },

  analyzeDream(payload: {
    originalNarrative: string;
    fragments: string[];
    existingEntities: string[];
    priorDreams?: Array<{ title: string; date: string; excerpt: string }>;
    classification: string;
  }): Promise<AnalyzeDreamResponse> {
    return local(() => {
      const text = [payload.originalNarrative, ...payload.fragments].filter((s) => s?.trim()).join('\n\n');
      const r = processDreamLocally({
        originalNarrative: text,
        priorDreams: payload.priorDreams,
        existingMemories: payload.existingEntities.map((name, i) => ({ id: `ent_${i}`, name, category: 'personas' as MemoryCategory })),
      });
      return {
        provenance: 'ai_inference' as const,
        disclaimer: r.disclaimer,
        result: {
          suggestedTitle: r.suggestedTitle,
          correctedNarrative: r.correctedNarrative,
          organizedFragments: r.organizedFragments,
          narrativeReconstruction: '',
          events: r.events,
          emotions: r.explicitEmotions,
          extractedEntities: r.extractedEntities.map((e) => ({ name: e.name, category: e.category, description: e.description })),
          recurringMatches: r.recurringMatches,
          priorDreamConnections: r.priorDreamConnections.map((c) => ({ dreamTitle: c.dreamTitle, connectionNote: c.connectionNote })),
          followUpQuestions: r.followUpQuestions,
        },
      };
    });
  },

  compareDreams(dreams: DreamRecord[]): Promise<CompareDreamsResponse> {
    return local(() => compareDreamsLocally(dreams));
  },

  generateDirectorScript(payload: {
    dream: DreamRecord;
    memories: MemoryItem[];
    defaultDuration: SceneDuration;
    visualStyle: string;
  }): Promise<DirectorScriptResponse> {
    return local(() => directorScriptLocally(payload));
  },

  generateNarratorStory(payload: { dreams: DreamRecord[]; settings: NarratorSettings }): Promise<NarratorStoryResponse> {
    return local(() => narratorStoryLocally(payload));
  },

  reconstructAlternative(payload: {
    originalNarrative: string;
    instructions: string;
    lightingMood: string;
    removedElements: string[];
    restoredCharacters: string[];
  }): Promise<ReconstructAltResponse> {
    return local(() => reconstructAlternativeLocally(payload));
  },

  generateDreamWorld(payload: { dream: DreamRecord; memories: MemoryItem[] }) {
    return local(() => dreamToWorldLocally(payload));
  },

  generateDreamExperience(payload: { dream: DreamRecord; memories: MemoryItem[] }) {
    return local(() => dreamToExperienceLocally(payload));
  },

  generateDreamCartoon(payload: {
    dream: DreamRecord;
    characters: CartoonCharacterProfile[];
    aspectRatio?: CartoonAspectRatio;
  }): Promise<{ provenance: 'ai_inference'; production: CartoonProduction }> {
    return local(() => dreamToCartoonLocally(payload));
  },

  processDream(
    payload: {
      originalNarrative: string;
      explicitEntryLevel?: import('../types/oniria').DreamEntryLevel;
      date?: string;
      existingMemories?: Array<{ id: string; name: string; category: MemoryCategory; description?: string; nicknames?: string[] }>;
      priorDreams?: Array<{ title: string; date: string; excerpt: string }>;
      referenceImages?: Array<{ name: string; dataUrl: string }>;
      customCategories?: string[];
      includeOptionalInterpretation?: boolean;
    },
    signal?: AbortSignal
  ): Promise<ProcessDreamResponse> {
    return local(
      () => ({
        provenance: 'ai_inference' as const,
        protocolVersion: '0.5.3-local',
        result: processDreamLocally(payload),
      }),
      signal
    );
  },

  /**
   * Local neural speech recognition is not bundled yet (see OFFLINE_ARCHITECTURE.md).
   * The recording is always kept so the user can transcribe it manually.
   */
  async transcribeAudio(_payload: { audioDataUrl: string; mimeType?: string }, _signal?: AbortSignal): Promise<never> {
    throw new Error(
      'La transcripción automática local todavía no está disponible. Tu grabación se conservó: escúchala y escribe el texto, o usa el dictado del teclado de tu iPhone.'
    );
  },

  semanticSearch(
    payload: { query: string; dreams: Array<{ id: string; title: string; date: string; excerpt: string; categories?: string[] }> },
    signal?: AbortSignal
  ): Promise<SemanticSearchResponse> {
    return local(() => semanticSearchLocally(payload), signal);
  },

  generateDreamFusion(
    payload: { dreams: Array<{ title: string; date: string; narrative: string }>; format: 'historia' | 'guion' | 'base_2d'; creativeDirection?: string },
    signal?: AbortSignal
  ): Promise<DreamFusionResponse> {
    return local(() => dreamFusionLocally(payload), signal);
  },
};

// ------------------------------------------------------------------ manual JSON imports

/**
 * A ready-to-edit JSON in the exact shape `importPreparedJson('dream_processing', …)` accepts,
 * pre-filled with the local analysis of the given narrative. Generated on the device.
 */
export function dreamProcessingTemplate(originalNarrative: string): string {
  const local = processDreamLocally({ originalNarrative: originalNarrative || 'Escribe aquí tu relato.' });
  const { protocolVersion: _v, disclaimer: _d, ...editable } = local;
  void _v;
  void _d;
  return JSON.stringify(
    {
      _instrucciones:
        'Edita los campos y vuelve a importar este archivo en ONIRIA con el MISMO relato. Las categorías, emociones y orígenes se validan contra listas cerradas; lo que no coincida se descarta.',
      ...editable,
    },
    null,
    2
  );
}

export type PreparedJsonKind = 'dream_processing' | 'world_3d' | 'experience_3d' | 'cartoon_2d';

/**
 * Validates a JSON result prepared by the user or by an external tool they chose to use
 * independently. ONIRIA never sends data to those tools; it only reads what the user imports.
 */
export function importPreparedJson(
  kind: PreparedJsonKind,
  jsonText: string,
  context: {
    originalNarrative?: string;
    dreamId?: string;
    dreamTitle?: string;
    characters?: CartoonCharacterProfile[];
  } = {}
):
  | { kind: 'dream_processing'; result: SanitizedDreamIntelligence }
  | { kind: 'world_3d' | 'experience_3d'; scene: ExplorerSceneState }
  | { kind: 'cartoon_2d'; production: CartoonProduction } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('El archivo no contiene JSON válido.');
  }
  switch (kind) {
    case 'dream_processing': {
      if (!context.originalNarrative) throw new Error('Falta el relato original para validar la importación.');
      const result = sanitizeDreamIntelligenceResult(raw, { originalNarrative: context.originalNarrative });
      return {
        kind,
        result: {
          ...result,
          protocolVersion: '0.5.3-import',
          disclaimer: 'Resultado importado manualmente desde un JSON preparado fuera de ONIRIA. Validado con las reglas del protocolo; revisa antes de aceptar.',
        },
      };
    }
    case 'world_3d': {
      const v = validateAndSanitizeDreamWorld(raw, { dreamId: context.dreamId, fallbackName: `Mundo 3D importado: ${context.dreamTitle ?? ''}`, provenance: 'ai_inference' });
      if (!v.valid || !v.scene) throw new Error(v.error || 'Estructura 3D inválida.');
      return { kind, scene: v.scene };
    }
    case 'experience_3d': {
      const v = validateAndSanitizeDreamExperience(raw, { dreamId: context.dreamId, fallbackName: `Experiencia importada: ${context.dreamTitle ?? ''}` });
      if (!v.valid || !v.scene) throw new Error(v.error || 'Experiencia 3D inválida.');
      return { kind, scene: v.scene };
    }
    case 'cartoon_2d': {
      const production = validateAndSanitizeCartoonProduction(raw, {
        dreamId: context.dreamId,
        fallbackTitle: `Caricatura importada: ${context.dreamTitle ?? ''}`,
        availableCharacters: context.characters ?? [],
      });
      return { kind, production };
    }
  }
}
