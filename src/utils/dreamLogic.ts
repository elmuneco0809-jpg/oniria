import type {
  AlternativeReconstruction,
  CinemaProduction,
  DreamClassification,
  DreamCollection,
  DreamFusionProject,
  DreamRecord,
  ExplorerSceneState,
  MemoryCategory,
  MemoryItem,
  NarrationRecord,
  OniriaBackupPayload,
  OniriaSettings,
} from '../types/oniria';
import type { CartoonCharacterProfile, CartoonProduction } from '../engine2d/types';
import { sanitizeFerVoiceSection, type FerVoiceBackupSection } from './ferVoiceBackupSchema';

export const CLASSIFICATION_LABELS: Record<DreamClassification, string> = {
  normal: 'Normal',
  pesadilla: 'Pesadilla',
  lucido: 'Lúcido',
  recurrente: 'Recurrente',
  fragmentado: 'Fragmentado',
};

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  personas: 'Personas',
  animales: 'Animales',
  casas: 'Casas',
  ciudades: 'Ciudades',
  naturaleza: 'Naturaleza',
  objetos: 'Objetos',
  entidades: 'Entidades',
  fenomenos: 'Fenómenos',
  emociones: 'Emociones',
};

export const MEMORY_CATEGORIES: MemoryCategory[] = [
  'personas',
  'animales',
  'casas',
  'ciudades',
  'naturaleza',
  'objetos',
  'entidades',
  'fenomenos',
  'emociones',
];

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Updates a DreamRecord while enforcing the core ONIRIA invariant:
 * the original narrative is NEVER silently overwritten during AI edits or normal updates
 * unless the user explicitly passes allowOriginalEdit = true.
 */
export function safeUpdateDream(
  existing: DreamRecord,
  patch: Partial<DreamRecord>,
  allowOriginalEdit = false
): DreamRecord {
  const nextOriginal =
    allowOriginalEdit && typeof patch.originalNarrative === 'string' && patch.originalNarrative.trim()
      ? patch.originalNarrative
      : existing.originalNarrative;

  return {
    ...existing,
    ...patch,
    id: existing.id,
    provenance: 'confirmed_memory',
    originalNarrative: nextOriginal,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Duplicates a dream into a permanently-tagged fictional Alternative Reconstruction
 * without mutating the source dream.
 */
export function createAlternativeFromDream(
  source: DreamRecord,
  overrides?: Partial<Omit<AlternativeReconstruction, 'id' | 'sourceDreamId' | 'provenance'>>
): AlternativeReconstruction {
  const now = new Date().toISOString();
  return {
    id: generateId('rec'),
    sourceDreamId: source.id,
    title: overrides?.title?.trim() || `${source.title} (Versión alternativa)`,
    provenance: 'fictional',
    modifiedNarrative: overrides?.modifiedNarrative ?? (source.correctedNarrative || source.originalNarrative),
    changesSummary: overrides?.changesSummary ?? 'Duplicado inicial listo para reescribir sin alterar el recuerdo original.',
    lightingMood: overrides?.lightingMood ?? 'Alba esmeralda serena',
    removedElements: overrides?.removedElements ?? [],
    restoredCharacters: overrides?.restoredCharacters ?? [],
    fictionalDialogue: overrides?.fictionalDialogue ?? '',
    intensityLevel: overrides?.intensityLevel ?? Math.min(source.emotionalIntensity, 5),
    createdAt: now,
    updatedAt: now,
  };
}

export interface ArchiveStatistics {
  totalDreams: number;
  totalMemories: number;
  totalProductions: number;
  totalReconstructions: number;
  classificationCounts: Record<DreamClassification, number>;
  avgClarity: number;
  avgEmotionalIntensity: number;
  avgFear: number;
  topRecurringMemories: Array<{ memory: MemoryItem; appearances: number }>;
  dominantMood: 'calm' | 'lucid' | 'intense' | 'nocturnal';
}

export function computeArchiveStatistics(
  dreams: DreamRecord[],
  memories: MemoryItem[],
  productions: CinemaProduction[] = [],
  reconstructions: AlternativeReconstruction[] = []
): ArchiveStatistics {
  const classificationCounts: Record<DreamClassification, number> = {
    normal: 0,
    pesadilla: 0,
    lucido: 0,
    recurrente: 0,
    fragmentado: 0,
  };

  let claritySum = 0;
  let intensitySum = 0;
  let fearSum = 0;
  const memoryFrequency = new Map<string, number>();

  for (const dream of dreams) {
    classificationCounts[dream.classification] =
      (classificationCounts[dream.classification] ?? 0) + 1;
    claritySum += dream.clarityLevel;
    intensitySum += dream.emotionalIntensity;
    fearSum += dream.fearLevel;
    for (const memId of dream.memoryIds) {
      memoryFrequency.set(memId, (memoryFrequency.get(memId) ?? 0) + 1);
    }
  }

  const count = dreams.length;
  const avgClarity = count > 0 ? Number((claritySum / count).toFixed(1)) : 0;
  const avgEmotionalIntensity = count > 0 ? Number((intensitySum / count).toFixed(1)) : 0;
  const avgFear = count > 0 ? Number((fearSum / count).toFixed(1)) : 0;

  const topRecurringMemories = memories
    .map((memory) => ({
      memory,
      appearances: memoryFrequency.get(memory.id) ?? 0,
    }))
    .filter((entry) => entry.appearances > 0)
    .sort((a, b) => b.appearances - a.appearances || a.memory.name.localeCompare(b.memory.name, 'es'))
    .slice(0, 6);

  let dominantMood: ArchiveStatistics['dominantMood'] = 'nocturnal';
  if (count > 0) {
    if (classificationCounts.lucido >= Math.max(1, count * 0.35)) {
      dominantMood = 'lucid';
    } else if (avgFear >= 6 || classificationCounts.pesadilla >= count * 0.4) {
      dominantMood = 'intense';
    } else {
      dominantMood = 'calm';
    }
  }

  return {
    totalDreams: count,
    totalMemories: memories.length,
    totalProductions: productions.length,
    totalReconstructions: reconstructions.length,
    classificationCounts,
    avgClarity,
    avgEmotionalIntensity,
    avgFear,
    topRecurringMemories,
    dominantMood,
  };
}

export function getMemoryAppearances(memoryId: string, dreams: DreamRecord[]): DreamRecord[] {
  return dreams.filter((d) => d.memoryIds.includes(memoryId));
}

export interface AtlasNode {
  id: string;
  label: string;
  nodeType: 'dream' | 'memory' | 'event';
  category: string;
  weight: number;
  isRecurring: boolean;
  x: number;
  y: number;
  refId: string;
}

export interface AtlasEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  status?: 'confirmed' | 'suggested';
  reasons?: string[];
}

export interface AtlasGraph {
  nodes: AtlasNode[];
  edges: AtlasEdge[];
}

export function buildDreamAtlasGraph(
  dreams: DreamRecord[],
  memories: MemoryItem[],
  categoryFilter: 'all' | 'dream' | 'event' | MemoryCategory = 'all'
): AtlasGraph {
  const nodes: AtlasNode[] = [];
  const edges: AtlasEdge[] = [];
  const memoryMap = new Map(memories.map((m) => [m.id, m]));
  const memoryCount = new Map<string, number>();

  for (const d of dreams) {
    for (const mId of d.memoryIds) {
      memoryCount.set(mId, (memoryCount.get(mId) ?? 0) + 1);
    }
  }

  const centerX = 480;
  const centerY = 300;
  const dreamRadius = Math.max(120, Math.min(210, 90 + dreams.length * 14));

  const includedDreamIds = new Set<string>();
  const includedMemoryIds = new Set<string>();

  dreams.forEach((dream, i) => {
    const angle = (i / Math.max(1, dreams.length)) * Math.PI * 2 - Math.PI / 2;
    const nodeId = `dream:${dream.id}`;
    includedDreamIds.add(dream.id);
    nodes.push({
      id: nodeId,
      label: dream.title,
      nodeType: 'dream',
      category: dream.classification,
      weight: 1 + dream.memoryIds.length * 0.3,
      isRecurring: dream.classification === 'recurrente',
      x: centerX + Math.cos(angle) * dreamRadius,
      y: centerY + Math.sin(angle) * (dreamRadius * 0.72),
      refId: dream.id,
    });
  });

  // Add memories linked to dreams (or matching filter)
  const relevantMemories = memories.filter((m) => {
    if (categoryFilter === 'all') return true;
    if (categoryFilter === 'dream' || categoryFilter === 'event') return false;
    return m.category === categoryFilter;
  });

  relevantMemories.forEach((mem, i) => {
    const appearances = memoryCount.get(mem.id) ?? 0;
    const angle = (i / Math.max(1, relevantMemories.length)) * Math.PI * 2 + 0.35;
    const ring = appearances >= 2 ? 75 : 275;
    const nodeId = `memory:${mem.id}`;
    includedMemoryIds.add(mem.id);
    nodes.push({
      id: nodeId,
      label: mem.name,
      nodeType: 'memory',
      category: mem.category,
      weight: 1 + appearances * 0.5,
      isRecurring: appearances >= 2,
      x: centerX + Math.cos(angle) * ring,
      y: centerY + Math.sin(angle) * (ring * 0.78),
      refId: mem.id,
    });
  });

  // Connect dreams to memories
  for (const dream of dreams) {
    if (!includedDreamIds.has(dream.id)) continue;
    for (const mId of dream.memoryIds) {
      if (includedMemoryIds.has(mId) && memoryMap.has(mId)) {
        const mem = memoryMap.get(mId)!;
        edges.push({
          id: `edge:${dream.id}:${mId}`,
          source: `dream:${dream.id}`,
          target: `memory:${mId}`,
          relation: mem.category,
          status: 'confirmed',
          reasons: [`Elemento vinculado directamente: ${mem.name} (${mem.category}).`],
        });
      }
    }

    // Add dream-to-dream connections (confirmed vs suggested) when target dream is visible
    for (const conn of dream.connections ?? []) {
      if (!includedDreamIds.has(conn.targetDreamId)) continue;
      const pairKey = [dream.id, conn.targetDreamId].sort().join('__');
      const edgeId = `edge:dreamlink:${pairKey}`;
      if (!edges.some((e) => e.id === edgeId)) {
        edges.push({
          id: edgeId,
          source: `dream:${dream.id}`,
          target: `dream:${conn.targetDreamId}`,
          relation: conn.status === 'confirmed' ? 'conexión confirmada' : 'similitud sugerida',
          status: conn.status,
          reasons: conn.reasons,
        });
      }
    }

    // Add key events when filter allows
    if (categoryFilter === 'all' || categoryFilter === 'event') {
      dream.events.slice(0, 3).forEach((ev, idx) => {
        const clean = ev.trim();
        if (!clean) return;
        const evId = `event:${dream.id}:${idx}`;
        const dreamNode = nodes.find((n) => n.id === `dream:${dream.id}`);
        const baseAngle = idx * 1.1 + 0.5;
        nodes.push({
          id: evId,
          label: clean.length > 34 ? `${clean.slice(0, 34)}…` : clean,
          nodeType: 'event',
          category: 'acontecimiento',
          weight: 0.85,
          isRecurring: false,
          x: (dreamNode?.x ?? centerX) + Math.cos(baseAngle) * 86,
          y: (dreamNode?.y ?? centerY) + Math.sin(baseAngle) * 68,
          refId: dream.id,
        });
        edges.push({
          id: `edge:${dream.id}:ev:${idx}`,
          source: `dream:${dream.id}`,
          target: evId,
          relation: 'acontecimiento',
          status: 'confirmed',
          reasons: [`Acontecimiento registrado en «${dream.title}».`],
        });
      });
    }
  }

  return { nodes, edges };
}

export function buildBackupPayload(data: {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  productions: CinemaProduction[];
  narrations: NarrationRecord[];
  reconstructions: AlternativeReconstruction[];
  scenes3d: ExplorerSceneState[];
  cartoonCharacters?: CartoonCharacterProfile[];
  cartoonProductions?: CartoonProduction[];
  collections?: DreamCollection[];
  fusions?: DreamFusionProject[];
  ferVoice?: FerVoiceBackupSection;
  settings: OniriaSettings;
}): OniriaBackupPayload {
  return {
    schemaVersion: '0.5.3',
    app: 'ONIRIA',
    exportedAt: new Date().toISOString(),
    cartoonCharacters: data.cartoonCharacters ?? [],
    cartoonProductions: data.cartoonProductions ?? [],
    collections: data.collections ?? [],
    fusions: data.fusions ?? [],
    ...data,
  };
}

export function validateBackupPayload(raw: unknown): {
  valid: boolean;
  error?: string;
  payload?: OniriaBackupPayload;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'El archivo no contiene un objeto JSON válido.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'ONIRIA' || !Array.isArray(obj.dreams) || !Array.isArray(obj.memories)) {
    return {
      valid: false,
      error: 'El archivo no coincide con el formato de respaldo oficial de ONIRIA.',
    };
  }
  const rawSettings = (obj.settings as Partial<OniriaSettings> | undefined) ?? {};
  const schemaVersion =
    obj.schemaVersion === '0.1' ||
    obj.schemaVersion === '0.2' ||
    obj.schemaVersion === '0.3' ||
    obj.schemaVersion === '0.4' ||
    obj.schemaVersion === '0.5' ||
    obj.schemaVersion === '0.5.1' ||
    obj.schemaVersion === '0.5.3'
      ? obj.schemaVersion
      : '0.5.3';
  const clamp01 = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fb;
  const rawMix = rawSettings.audioMix;

  return {
    valid: true,
    payload: {
      schemaVersion,
      app: 'ONIRIA',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      dreams: obj.dreams as DreamRecord[],
      memories: obj.memories as MemoryItem[],
      productions: Array.isArray(obj.productions) ? (obj.productions as CinemaProduction[]) : [],
      narrations: Array.isArray(obj.narrations) ? (obj.narrations as NarrationRecord[]) : [],
      reconstructions: Array.isArray(obj.reconstructions)
        ? (obj.reconstructions as AlternativeReconstruction[])
        : [],
      scenes3d: Array.isArray(obj.scenes3d) ? (obj.scenes3d as ExplorerSceneState[]) : [],
      cartoonCharacters: Array.isArray(obj.cartoonCharacters)
        ? (obj.cartoonCharacters as CartoonCharacterProfile[])
        : [],
      cartoonProductions: Array.isArray(obj.cartoonProductions)
        ? (obj.cartoonProductions as CartoonProduction[])
        : [],
      collections: Array.isArray(obj.collections) ? (obj.collections as DreamCollection[]) : [],
      fusions: Array.isArray(obj.fusions) ? (obj.fusions as DreamFusionProject[]) : [],
      ferVoice: sanitizeFerVoiceSection(obj.ferVoice) ?? undefined,
      settings: {
        id: 'user_preferences',
        aiConsentGranted: Boolean(rawSettings.aiConsentGranted),
        hideDisturbingContent: Boolean(rawSettings.hideDisturbingContent),
        reducedIntensity: Boolean(rawSettings.reducedIntensity),
        nightModeDim: Boolean(rawSettings.nightModeDim),
        graphicsQuality:
          rawSettings.graphicsQuality === 'low' ||
          rawSettings.graphicsQuality === 'medium' ||
          rawSettings.graphicsQuality === 'high'
            ? rawSettings.graphicsQuality
            : 'medium',
        reducedEffects: Boolean(rawSettings.reducedEffects),
        experienceModePreference:
          rawSettings.experienceModePreference === 'auto' ||
          rawSettings.experienceModePreference === 'journal' ||
          rawSettings.experienceModePreference === 'studio'
            ? rawSettings.experienceModePreference
            : 'auto',
        compressPhotos: rawSettings.compressPhotos !== undefined ? Boolean(rawSettings.compressPhotos) : true,
        cameraSensitivity:
          typeof rawSettings.cameraSensitivity === 'number' && Number.isFinite(rawSettings.cameraSensitivity)
            ? Math.max(0.4, Math.min(2.2, rawSettings.cameraSensitivity))
            : 1.0,
        maxActiveActors:
          typeof rawSettings.maxActiveActors === 'number' && Number.isFinite(rawSettings.maxActiveActors)
            ? Math.max(2, Math.min(16, Math.round(rawSettings.maxActiveActors)))
            : 8,
        audioMix: {
          voices: clamp01(rawMix?.voices, 0.9),
          ambient: clamp01(rawMix?.ambient, 0.65),
          music: clamp01(rawMix?.music, 0.45),
          sfx: clamp01(rawMix?.sfx, 0.75),
          reverb: clamp01(rawMix?.reverb, 0.35),
        },
        automation: rawSettings.automation,
      },
    },
  };
}

export function parseImportedDreamText(filename: string, text: string): {
  title: string;
  originalNarrative: string;
  date: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && typeof parsed.originalNarrative === 'string') {
      return {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : filename.replace(/\.[^.]+$/, ''),
        originalNarrative: parsed.originalNarrative,
        date: typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : today,
      };
    }
  } catch {
    // Not JSON — parse as plain text / markdown
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const firstHeading = lines.find((l) => l.startsWith('#'));
  const title = firstHeading
    ? firstHeading.replace(/^#+\s*/, '').trim()
    : filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Sueño importado';

  return {
    title,
    originalNarrative: text.trim(),
    date: today,
  };
}
