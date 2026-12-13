import type {
  ContinuityBible,
  DreamRecord,
  MemoryCategory,
  MemoryItem,
  NarratorSettings,
  ProvenanceType,
  SceneDuration,
} from '../types/oniria';

export interface AIStatusResponse {
  configured: boolean;
  model: string;
  transcribeModel?: string;
  protocolLoaded?: boolean;
  protocolVersion?: string;
  provider: string;
  privacyNotice: string;
}

export interface ProcessDreamResponse {
  provenance: 'ai_inference';
  protocolVersion: string;
  result: import('../utils/dreamIntelligence').SanitizedDreamIntelligence;
}

export interface TranscribeAudioResponse {
  provenance: 'original_memory';
  model: string;
  transcript: string;
}

export interface SemanticSearchResponse {
  provenance: 'ai_inference';
  matches: Array<{ dreamId: string; reason: string }>;
}

export interface DreamFusionResponse {
  provenance: 'fictional';
  result: {
    title: string;
    combinedNarrative: string;
    creativeNotes: string;
  };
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
    cinematicProposal?: {
      logline: string;
      visualAtmosphere: string;
      cameraApproach: string;
      soundDirection: string;
    };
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
  result: {
    title: string;
    story: string;
    pacingNotes: string;
  };
}

export interface ReconstructAltResponse {
  provenance: 'fictional';
  result: {
    title: string;
    modifiedNarrative: string;
    changesSummary: string;
    suggestedDialogue: string;
  };
}

export interface VoiceStatusResponse {
  localWebSpeechSupported: boolean;
  externalConnectorConfigured: boolean;
  neuralConfigured?: boolean;
  fastModel?: string;
  designModel?: string;
  supportsVoiceDesign?: boolean;
  supportsDualSpeaker?: boolean;
  voices?: Array<{
    id: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    label: string;
    timbre: string;
    description: string;
    recommendedFor: string;
  }>;
  provider: string;
  disclosure: string;
}

export interface SynthesizeVoiceRequest {
  text?: string;
  voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  stylePrompt?: string;
  emotion?: import('../types/oniria').VoiceEmotion;
  language?: string;
  rate?: number;
  pitch?: number;
  mode?: 'fast' | 'design';
  useVoiceDesign?: boolean;
  dualSpeaker?: {
    speakers: [
      { speaker: string; voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' },
      { speaker: string; voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' },
    ];
    lines: Array<{ speaker: string; text: string; style?: string }>;
  };
}

export interface SynthesizeVoiceResponse {
  audioBase64: string;
  mimeType: string;
  modelUsed: string;
  mode: 'fast' | 'design';
  voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  disclosure: string;
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'Sin conexión a internet. Las funciones de Gemini requieren conexión; puedes seguir escribiendo y guardando tu archivo localmente.'
    );
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error del servidor (${res.status})`);
  }
  return data as T;
}

export const aiClient = {
  async getStatus(): Promise<AIStatusResponse> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('Sin conexión a internet.');
    }
    const res = await fetch('/api/ai/status');
    if (!res.ok) {
      throw new Error('No se pudo verificar el estado del servidor de IA.');
    }
    return res.json();
  },

  async getVoiceStatus(): Promise<VoiceStatusResponse> {
    const res = await fetch('/api/voice/status');
    if (!res.ok) {
      throw new Error('No se pudo consultar el estado de síntesis vocal.');
    }
    return res.json();
  },

  synthesizeVoice(payload: SynthesizeVoiceRequest, signal?: AbortSignal) {
    return postJson<SynthesizeVoiceResponse>('/api/voice/synthesize', payload, signal);
  },

  analyzeDream(payload: {
    originalNarrative: string;
    fragments: string[];
    existingEntities: string[];
    priorDreams?: Array<{ title: string; date: string; excerpt: string }>;
    classification: string;
  }) {
    return postJson<AnalyzeDreamResponse>('/api/ai/analyze-dream', payload);
  },

  compareDreams(dreams: DreamRecord[]) {
    return postJson<CompareDreamsResponse>('/api/ai/compare-dreams', { dreams });
  },

  generateDirectorScript(payload: {
    dream: DreamRecord;
    memories: MemoryItem[];
    defaultDuration: SceneDuration;
    visualStyle: string;
  }) {
    return postJson<DirectorScriptResponse>('/api/ai/director-script', payload);
  },

  generateNarratorStory(payload: { dreams: DreamRecord[]; settings: NarratorSettings }) {
    return postJson<NarratorStoryResponse>('/api/ai/narrator-story', payload);
  },

  reconstructAlternative(payload: {
    originalNarrative: string;
    instructions: string;
    lightingMood: string;
    removedElements: string[];
    restoredCharacters: string[];
  }) {
    return postJson<ReconstructAltResponse>('/api/ai/reconstruct-alt', payload);
  },

  generateDreamWorld(payload: { dream: DreamRecord; memories: MemoryItem[] }) {
    return postJson<{ provenance: 'ai_inference'; scene: import('../types/oniria').ExplorerSceneState }>(
      '/api/ai/dream-to-world',
      payload
    );
  },

  generateDreamExperience(payload: { dream: DreamRecord; memories: MemoryItem[] }) {
    return postJson<{ provenance: 'ai_inference'; scene: import('../types/oniria').ExplorerSceneState }>(
      '/api/ai/dream-to-experience',
      payload
    );
  },

  generateDreamCartoon(payload: {
    dream: DreamRecord;
    characters: import('../engine2d/types').CartoonCharacterProfile[];
    aspectRatio?: import('../engine2d/types').CartoonAspectRatio;
  }) {
    return postJson<{
      provenance: 'ai_inference';
      production: import('../engine2d/types').CartoonProduction;
    }>('/api/ai/dream-to-cartoon', payload);
  },

  processDream(
    payload: {
      originalNarrative: string;
      explicitEntryLevel?: import('../types/oniria').DreamEntryLevel;
      date?: string;
      existingMemories?: Array<{
        id: string;
        name: string;
        category: MemoryCategory;
        description?: string;
        nicknames?: string[];
      }>;
      priorDreams?: Array<{ title: string; date: string; excerpt: string }>;
      referenceImages?: Array<{ name: string; dataUrl: string }>;
      customCategories?: string[];
      includeOptionalInterpretation?: boolean;
    },
    signal?: AbortSignal
  ) {
    return postJson<ProcessDreamResponse>('/api/ai/process-dream', payload, signal);
  },

  transcribeAudio(payload: { audioDataUrl: string; mimeType?: string }, signal?: AbortSignal) {
    return postJson<TranscribeAudioResponse>('/api/ai/transcribe-audio', payload, signal);
  },

  semanticSearch(
    payload: {
      query: string;
      dreams: Array<{ id: string; title: string; date: string; excerpt: string; categories?: string[] }>;
    },
    signal?: AbortSignal
  ) {
    return postJson<SemanticSearchResponse>('/api/ai/semantic-search', payload, signal);
  },

  generateDreamFusion(
    payload: {
      dreams: Array<{ title: string; date: string; narrative: string }>;
      format: 'historia' | 'guion' | 'base_2d';
      creativeDirection?: string;
    },
    signal?: AbortSignal
  ) {
    return postJson<DreamFusionResponse>('/api/ai/dream-fusion', payload, signal);
  },
};
