import type {
  DreamCategoryTag,
  DreamClassification,
  DreamConnectionLink,
  DreamEntryLevel,
  DreamExtractedEntity,
  DreamFusionProject,
  DreamNarrativeDecomposition,
  DreamPerspective,
  DreamProvenanceTier,
  DreamRecord,
  DreamUserExtension,
  DreamVersionEntry,
  EntityOriginType,
  MemoryCategory,
  MemoryItem,
} from '../types/oniria';
import { generateId, MEMORY_CATEGORIES, safeUpdateDream } from './dreamLogic';

export const ENTRY_LEVEL_LABELS: Record<DreamEntryLevel, string> = {
  fragmento_pequeno: 'Fragmento pequeño',
  fragmento: 'Fragmento',
  sueno_completo: 'Sueño completo',
  sin_recuerdo: 'Sin recuerdo',
};

export const ENTRY_LEVEL_TEMPLATES: Record<DreamEntryLevel, string> = {
  fragmento_pequeno: 'Fragmento pequeño de lo que soñé hoy: ',
  fragmento: 'Fragmento de lo que soñé hoy: ',
  sueno_completo: 'Sueño del día de hoy: ',
  sin_recuerdo: 'Hoy no recuerdo nada de lo que soñé.',
};

export const PROVENANCE_TIER_LABELS: Record<DreamProvenanceTier, string> = {
  original_memory: 'Recuerdo original',
  linguistic_correction: 'Corrección lingüística',
  inference: 'Inferencia',
  interpretation: 'Interpretación opcional',
  fiction: 'Ficción / Expansión creativa',
};

export const BASE_DREAM_CATEGORIES: Array<{ id: DreamCategoryTag; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'pesadilla', label: 'Pesadilla' },
  { id: 'lucido', label: 'Lúcido' },
  { id: 'recurrente', label: 'Recurrente' },
  { id: 'continuo', label: 'Continuo' },
  { id: 'fragmentado', label: 'Fragmentado' },
  { id: 'surrealista', label: 'Surrealista' },
  { id: 'realista', label: 'Realista' },
  { id: 'terror', label: 'Terror' },
  { id: 'familiar', label: 'Familiar' },
  { id: 'social', label: 'Social' },
  { id: 'escuela_trabajo', label: 'Escuela / Trabajo' },
  { id: 'animales', label: 'Animales' },
  { id: 'lugares_conocidos', label: 'Lugares conocidos' },
  { id: 'lugares_desconocidos', label: 'Lugares desconocidos' },
  { id: 'aventura', label: 'Aventura' },
  { id: 'humor', label: 'Humor' },
  { id: 'nostalgico', label: 'Nostálgico' },
  { id: 'perturbador', label: 'Perturbador' },
  { id: 'cotidiano', label: 'Cotidiano' },
  { id: 'ciencia_ficcion', label: 'Ciencia ficción' },
  { id: 'fantasia', label: 'Fantasía' },
];

const CATEGORY_LABEL_MAP = new Map<string, string>(
  BASE_DREAM_CATEGORIES.map((item) => [item.id, item.label])
);

export function getCategoryLabel(cat: string): string {
  return (
    CATEGORY_LABEL_MAP.get(cat) ??
    cat
      .replace(/[_-]+/g, ' ')
      .replace(/^\w/, (c) => c.toUpperCase())
  );
}

/** Deterministic FNV-1a hash to skip redundant AI processing on unchanged dreams. */
export function computeDreamContentHash(
  rawText: string,
  fragments: string[] = [],
  extensions: DreamUserExtension[] = []
): string {
  const payload = [
    rawText.trim().replace(/\s+/g, ' '),
    ...fragments.map((f) => f.trim()).filter(Boolean),
    ...extensions.map((e) => `${e.addedAt}:${e.text.trim()}`),
  ].join('\n|\n');
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWordSet(text: string): Set<string> {
  const tokens = normalizeForMatch(text)
    .split(' ')
    .filter((w) => w.length >= 3);
  return new Set(tokens);
}

export function textSimilarityScore(a: string, b: string): number {
  const na = normalizeForMatch(a);
  const nb = normalizeForMatch(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const setA = getWordSet(na);
  const setB = getWordSet(nb);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

const NO_RECALL_PATTERNS = [
  /hoy\s+no\s+recuerdo\s+nada\s+de\s+lo\s+que\s+sone/i,
  /^no\s+recuerdo\s+(nada\s+de\s+)?(lo\s+que\s+sone|mi\s+sueno|ningun\s+sueno)/i,
  /^sin\s+recuerdo(\s+onirico)?$/i,
];

export function isNoRecallText(text: string): boolean {
  const normalized = normalizeForMatch(text);
  if (!normalized) return false;
  return NO_RECALL_PATTERNS.some((re) => re.test(normalized));
}

export function detectEntryLevelLocal(
  text: string,
  explicitChoice?: DreamEntryLevel
): DreamEntryLevel {
  if (explicitChoice) return explicitChoice;
  const trimmed = text.trim();
  if (!trimmed || isNoRecallText(trimmed)) {
    return 'sin_recuerdo';
  }
  const normalized = normalizeForMatch(trimmed);
  if (normalized.startsWith('fragmento pequeno de lo que sone')) {
    return 'fragmento_pequeno';
  }
  if (normalized.startsWith('fragmento de lo que sone')) {
    return 'fragmento';
  }
  if (normalized.startsWith('sueno del dia de hoy')) {
    return 'sueno_completo';
  }
  const words = normalized.split(' ').filter(Boolean);
  const sentences = trimmed.split(/[.!?\n]+/).filter((s) => s.trim().length > 4);
  if (words.length <= 28 || sentences.length <= 1) {
    return 'fragmento_pequeno';
  }
  if (words.length <= 95 || sentences.length <= 3) {
    return 'fragmento';
  }
  return 'sueno_completo';
}

export interface IncomingIntentDetection {
  intent: 'no_recall' | 'duplicate' | 'extension_candidate' | 'new_dream';
  targetDreamId?: string;
  targetDreamTitle?: string;
  similarity: number;
  reason: string;
}

const EXTENSION_CUES = [
  /olvide\s+(agregar|anadir|poner|escribir|contar)/i,
  /me\s+acorde\s+de\s+(otro|mas|algo)/i,
  /ampliacion(\s+del\s+sueno)?/i,
  /en\s+el\s+sueno\s+(de\s+hoy|anterior|de\s+ayer|del\s+\d)/i,
  /corrijo\s+(un\s+detalle|el\s+sueno|lo\s+de)/i,
  /tambien\s+paso\s+en\s+ese\s+sueno/i,
];

function stripHeaderMetadataLines(text: string): string {
  const lines = text.split(/\r?\n/);
  let idx = 0;
  while (idx < lines.length) {
    const line = lines[idx].trim();
    if (
      !line ||
      /^(t[íi]tulo|fecha|hora|etiquetas|categor[íi]a)\s*:/i.test(line) ||
      /^#{1,4}\s+/.test(line)
    ) {
      idx += 1;
    } else {
      break;
    }
  }
  const body = lines.slice(idx).join('\n').trim();
  return body || text.trim();
}

export function detectIncomingIntent(
  rawText: string,
  date: string,
  existingDreams: DreamRecord[]
): IncomingIntentDetection {
  const trimmed = rawText.trim();
  if (!trimmed || isNoRecallText(trimmed)) {
    return {
      intent: 'no_recall',
      similarity: 0,
      reason: 'Registro explícito de día sin recuerdo onírico.',
    };
  }

  const normalizedIncoming = normalizeForMatch(trimmed);
  const bodyIncoming = stripHeaderMetadataLines(trimmed);

  // 1. Check duplicate against existing dreams (raw and header-stripped)
  let bestSim = 0;
  let bestDream: DreamRecord | null = null;
  for (const dream of existingDreams) {
    const bodyExisting = stripHeaderMetadataLines(dream.originalNarrative);
    const simOrig = Math.max(
      textSimilarityScore(trimmed, dream.originalNarrative),
      textSimilarityScore(bodyIncoming, bodyExisting)
    );
    const simCorr = dream.correctedNarrative
      ? Math.max(
          textSimilarityScore(trimmed, dream.correctedNarrative),
          textSimilarityScore(bodyIncoming, stripHeaderMetadataLines(dream.correctedNarrative))
        )
      : 0;
    const sim = Math.max(simOrig, simCorr);
    if (sim > bestSim) {
      bestSim = sim;
      bestDream = dream;
    }
  }

  if (bestDream && bestSim >= 0.78) {
    return {
      intent: 'duplicate',
      targetDreamId: bestDream.id,
      targetDreamTitle: bestDream.title,
      similarity: Number(bestSim.toFixed(2)),
      reason: `Coincidencia muy alta (${Math.round(bestSim * 100)}%) con el registro «${bestDream.title}» (${bestDream.date}).`,
    };
  }

  // 2. Check explicit extension/correction cues or moderate overlap on same date
  const hasExtensionCue = EXTENSION_CUES.some((re) => re.test(normalizedIncoming));
  const sameDateDream = existingDreams.find((d) => d.date === date && d.entryLevel !== 'sin_recuerdo');

  if (hasExtensionCue) {
    const candidate = bestDream && bestSim >= 0.18 ? bestDream : sameDateDream ?? existingDreams[0];
    if (candidate) {
      return {
        intent: 'extension_candidate',
        targetDreamId: candidate.id,
        targetDreamTitle: candidate.title,
        similarity: Number(bestSim.toFixed(2)),
        reason: `El texto incluye indicadores de ampliación o corrección que podrían complementar «${candidate.title}».`,
      };
    }
  }

  if (bestDream && bestSim >= 0.45 && bestDream.date === date) {
    return {
      intent: 'extension_candidate',
      targetDreamId: bestDream.id,
      targetDreamTitle: bestDream.title,
      similarity: Number(bestSim.toFixed(2)),
      reason: `Comparte la misma fecha (${date}) y detalles clave con «${bestDream.title}».`,
    };
  }

  return {
    intent: 'new_dream',
    similarity: Number(bestSim.toFixed(2)),
    reason: 'Se detectó como un sueño nuevo independiente.',
  };
}

export function mapCategoriesToLegacyClassification(
  primaryCategory: DreamCategoryTag | undefined,
  secondaryCategories: DreamCategoryTag[] = [],
  entryLevel?: DreamEntryLevel
): DreamClassification {
  const all = new Set<string>([
    ...(primaryCategory ? [primaryCategory] : []),
    ...secondaryCategories,
  ]);
  if (all.has('pesadilla')) return 'pesadilla';
  if (all.has('lucido')) return 'lucido';
  if (all.has('recurrente') || all.has('continuo')) return 'recurrente';
  if (entryLevel === 'fragmento_pequeno' || entryLevel === 'fragmento') return 'fragmentado';
  return 'normal';
}

export function appendUserExtension(
  dream: DreamRecord,
  extensionText: string,
  sourceQuestion?: string
): DreamRecord {
  const clean = extensionText.trim();
  if (!clean) return dream;
  const now = new Date().toISOString();
  const nextExtension: DreamUserExtension = {
    id: generateId('ext'),
    addedAt: now,
    text: clean,
    sourceQuestion: sourceQuestion?.trim() || undefined,
    provenance: 'original_memory',
  };
  const nextExtensions = [...(dream.userExtensions ?? []), nextExtension];
  const historyEntry: DreamVersionEntry = {
    id: generateId('ver'),
    timestamp: now,
    versionType: 'user_extension',
    description: sourceQuestion
      ? `Ampliación del usuario respondiendo: «${sourceQuestion.slice(0, 72)}»`
      : 'Ampliación fechada añadida por el usuario sin modificar el relato original.',
    provenance: 'original_memory',
  };
  return safeUpdateDream(
    dream,
    {
      userExtensions: nextExtensions,
      versionHistory: [...(dream.versionHistory ?? []), historyEntry],
      contentHash: computeDreamContentHash(dream.originalNarrative, dream.fragments, nextExtensions),
    },
    false
  );
}

export function recordVersionHistory(
  dream: DreamRecord,
  versionType: DreamVersionEntry['versionType'],
  description: string,
  provenance: DreamProvenanceTier
): DreamVersionEntry[] {
  const entry: DreamVersionEntry = {
    id: generateId('ver'),
    timestamp: new Date().toISOString(),
    versionType,
    description,
    provenance,
  };
  return [...(dream.versionHistory ?? []), entry];
}

// --- Multi-dream document parsing (TXT / MD / JSON) ---

const SPANISH_MONTHS: Record<string, string> = {
  enero: '01',
  febrero: '02',
  marzo: '03',
  abril: '04',
  mayo: '05',
  junio: '06',
  julio: '07',
  agosto: '08',
  septiembre: '09',
  setiembre: '09',
  octubre: '10',
  noviembre: '11',
  diciembre: '12',
};

export function extractDateFromText(text: string): { date: string | null; time: string | null } {
  const isoMatch = text.match(/\b(19\d{2}|20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
  let date: string | null = null;
  if (isoMatch) {
    date = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  if (!date) {
    const esMatch = text.match(
      /\b([0-2]?\d|3[01])\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:de|del)\s+(19\d{2}|20\d{2})\b/i
    );
    if (esMatch) {
      const month = SPANISH_MONTHS[esMatch[2].toLowerCase()];
      if (month) {
        date = `${esMatch[3]}-${month}-${esMatch[1].padStart(2, '0')}`;
      }
    }
  }

  if (!date) {
    const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](19\d{2}|20\d{2})\b/);
    if (dmyMatch) {
      date = `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
    }
  }

  const timeMatch = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const time = timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : null;

  return { date, time };
}

export interface BulkImportCandidate {
  id: string;
  title: string;
  date: string;
  dateKnown: boolean;
  recordedTime?: string;
  entryLevel: DreamEntryLevel;
  originalNarrative: string;
  isDuplicate: boolean;
  duplicateOfDreamId?: string;
  duplicateOfTitle?: string;
  selected: boolean;
}

export interface BulkImportExcludedItem {
  id: string;
  excerpt: string;
  reason: string;
}

export interface BulkImportParseResult {
  sourceFilename: string;
  candidates: BulkImportCandidate[];
  excludedItems: BulkImportExcludedItem[];
  warnings: string[];
}

function detectNonDreamReason(block: string): string | null {
  const trimmed = block.trim();
  if (trimmed.length < 10) {
    return 'Bloque demasiado corto sin relato identificable.';
  }
  if (/^\s*(import\s+|export\s+|const\s+|function\s+|SELECT\s+|<!DOCTYPE|<html|\{[^{}]*"version")/i.test(trimmed)) {
    return 'Parece código fuente o configuración técnica, no un relato onírico.';
  }
  const chatLines = trimmed
    .split(/\r?\n/)
    .filter((l) => /^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}.*-\s+[^:]+:/.test(l.trim()));
  if (chatLines.length >= 2 && !/so[ñn][éeo]|pesadilla|despert[ée]/i.test(trimmed)) {
    return 'Parece una conversación privada de mensajería sin registro de sueño.';
  }
  if (/^(lista\s+de\s+compras|pendientes\s+del\s+trabajo|recordatorio\s+de\s+pago|contrase[ñn]as?:)/i.test(trimmed)) {
    return 'Nota administrativa o lista personal ajena al diario de sueños.';
  }
  return null;
}

export function parseMultiDreamDocument(
  rawText: string,
  filename: string,
  existingDreams: DreamRecord[] = []
): BulkImportParseResult {
  const candidates: BulkImportCandidate[] = [];
  const excludedItems: BulkImportExcludedItem[] = [];
  const warnings: string[] = [];
  const seenHashes = new Set<string>();

  const registerCandidate = (
    rawNarrative: string,
    titleHint: string,
    dateHint: string | null,
    timeHint: string | null,
    explicitLevel?: DreamEntryLevel
  ) => {
    const cleanNarrative = rawNarrative.trim();
    if (!cleanNarrative) return;

    const nonDreamReason = isNoRecallText(cleanNarrative) ? null : detectNonDreamReason(cleanNarrative);
    if (nonDreamReason) {
      excludedItems.push({
        id: generateId('exc'),
        excerpt: cleanNarrative.slice(0, 140),
        reason: nonDreamReason,
      });
      return;
    }

    const level = detectEntryLevelLocal(cleanNarrative, explicitLevel);
    const extracted = extractDateFromText(cleanNarrative);
    const resolvedDate = dateHint || extracted.date || '';
    const resolvedTime = timeHint || extracted.time || undefined;
    const hash = computeDreamContentHash(stripHeaderMetadataLines(cleanNarrative));

    let isDuplicate = seenHashes.has(hash);
    let duplicateOfDreamId: string | undefined;
    let duplicateOfTitle: string | undefined;

    if (!isDuplicate) {
      const match = detectIncomingIntent(cleanNarrative, resolvedDate, existingDreams);
      if (match.intent === 'duplicate' && match.targetDreamId) {
        isDuplicate = true;
        duplicateOfDreamId = match.targetDreamId;
        duplicateOfTitle = match.targetDreamTitle;
      }
    }
    seenHashes.add(hash);

    const fallbackTitle =
      level === 'sin_recuerdo'
        ? `Sin recuerdo (${resolvedDate || 'fecha por confirmar'})`
        : titleHint ||
          cleanNarrative
            .replace(/^(t[íi]tulo:|fecha:|fragmento[^:]*:|sue[ñn]o\s+del\s+d[íi]a\s+de\s+hoy:)\s*/gim, '')
            .split(/[.!?\n]/)[0]
            .trim()
            .slice(0, 56) ||
          'Sueño importado';

    candidates.push({
      id: generateId('imp'),
      title: fallbackTitle,
      date: resolvedDate,
      dateKnown: Boolean(resolvedDate),
      recordedTime: resolvedTime,
      entryLevel: level,
      originalNarrative: cleanNarrative,
      isDuplicate,
      duplicateOfDreamId,
      duplicateOfTitle,
      selected: !isDuplicate,
    });
  };

  // Attempt JSON structured import first
  const trimmedAll = rawText.trim();
  if (trimmedAll.startsWith('{') || trimmedAll.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmedAll);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.dreams)
          ? parsed.dreams
          : typeof parsed?.originalNarrative === 'string'
            ? [parsed]
            : null;
      if (list) {
        for (const item of list) {
          if (!item || typeof item !== 'object') continue;
          const narrative =
            typeof item.originalNarrative === 'string'
              ? item.originalNarrative
              : typeof item.text === 'string'
                ? item.text
                : typeof item.narrative === 'string'
                  ? item.narrative
                  : '';
          if (!narrative.trim()) continue;
          const dateStr =
            typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : null;
          const timeStr =
            typeof item.recordedTime === 'string' && /^\d{2}:\d{2}$/.test(item.recordedTime)
              ? item.recordedTime
              : null;
          registerCandidate(
            narrative,
            typeof item.title === 'string' ? item.title.trim() : '',
            dateStr,
            timeStr,
            item.entryLevel
          );
        }
        return { sourceFilename: filename, candidates, excludedItems, warnings };
      }
    } catch {
      // Fall through to plain text/markdown parser
    }
  }

  // Split plain text / markdown into sections by separators, markdown headings, or explicit date/title lines
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const blocks: Array<{ title: string; date: string | null; time: string | null; lines: string[] }> = [];
  let current: { title: string; date: string | null; time: string | null; lines: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const body = current.lines.join('\n').trim();
    if (body) blocks.push(current);
    current = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^[-=*_]{3,}$/.test(trimmed)) {
      flush();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    const titlePrefixMatch = trimmed.match(/^t[íi]tulo\s*:\s*(.+)$/i);
    const datePrefixMatch = trimmed.match(/^fecha\s*:\s*(.+)$/i);
    const standaloneDate =
      !datePrefixMatch && !titlePrefixMatch && trimmed.length <= 42 && !/[.!?].{8,}/.test(trimmed)
        ? extractDateFromText(trimmed)
        : { date: null, time: null };

    const hasNonHeaderContent =
      current !== null &&
      current.lines.some((l) => {
        const t = l.trim();
        return t.length > 0 && !/^(t[íi]tulo|fecha|hora)\s*:/i.test(t);
      });

    const startsNewBlock =
      Boolean(headingMatch) ||
      (Boolean(titlePrefixMatch) && hasNonHeaderContent) ||
      (Boolean(datePrefixMatch) && hasNonHeaderContent) ||
      (Boolean(standaloneDate.date) && hasNonHeaderContent);

    if (startsNewBlock) {
      flush();
    }

    if (!current) {
      current = { title: '', date: null, time: null, lines: [] };
    }

    if (headingMatch) {
      const hText = headingMatch[1].trim();
      const d = extractDateFromText(hText);
      if (d.date && !current.date) current.date = d.date;
      if (d.time && !current.time) current.time = d.time;
      if (!current.title) current.title = hText;
      continue;
    }

    if (titlePrefixMatch) {
      current.title = titlePrefixMatch[1].trim();
      current.lines.push(rawLine);
      continue;
    }

    if (datePrefixMatch) {
      const d = extractDateFromText(datePrefixMatch[1]);
      if (d.date) current.date = d.date;
      if (d.time) current.time = d.time;
      current.lines.push(rawLine);
      continue;
    }

    if (standaloneDate.date && current.lines.length === 0) {
      current.date = standaloneDate.date;
      current.time = standaloneDate.time;
      continue;
    }

    current.lines.push(rawLine);
  }
  flush();

  if (blocks.length === 0 && trimmedAll) {
    const d = extractDateFromText(trimmedAll);
    registerCandidate(trimmedAll, '', d.date, d.time);
  } else {
    for (const block of blocks) {
      registerCandidate(block.lines.join('\n'), block.title, block.date, block.time);
    }
  }

  const missingDates = candidates.filter((c) => !c.dateKnown).length;
  if (missingDates > 0) {
    warnings.push(
      `${missingDates} registro(s) no especificaban fecha en el documento; ONIRIA no inventó fechas y te permite asignarlas antes de importar.`
    );
  }

  return { sourceFilename: filename, candidates, excludedItems, warnings };
}

// --- Strict Sanitizer & Guardrails for Dream Intelligence Output (local or imported JSON) ---

export interface SanitizedDreamIntelligence {
  entryLevel: DreamEntryLevel;
  suggestedTitle: string;
  alternativeTitles: string[];
  primaryCategory: DreamCategoryTag;
  secondaryCategories: DreamCategoryTag[];
  correctedNarrative: string;
  organizedFragments: string;
  narrativeAdaptation: string;
  screenplayDraft: string;
  events: string[];
  explicitEmotions: string[];
  suggestedEmotions: string[];
  extractedEntities: DreamExtractedEntity[];
  pendingEntityConfirmations: DreamExtractedEntity[];
  recurringMatches: string[];
  priorDreamConnections: Array<{
    dreamTitle: string;
    status: 'confirmed' | 'suggested';
    connectionNote: string;
  }>;
  decomposition: DreamNarrativeDecomposition;
  cinematicProposal?: {
    logline: string;
    visualAtmosphere: string;
    cameraApproach: string;
    soundDirection: string;
  };
  followUpQuestions: string[];
  optionalInterpretation?: string;
  fearLevelSuggested: number;
  emotionalIntensitySuggested: number;
  clarityLevelSuggested: number;
  protocolVersion: string;
  disclaimer: string;
}

const FEAR_CUES =
  /\b(miedo|terror|panico|p[aá]nico|angustia|aterrad|asustad|pesadilla|me\s+persegu[ií]a|amenaza|peligro|horror|espanto|escalofr[ií]o|morir|asesin)\b/i;

const LUCID_CUES =
  /\b(me\s+di\s+cuenta\s+(de\s+)?que\s+(estaba\s+so[ñn]ando|era\s+un\s+sue[ñn]o)|sab[ií]a\s+que\s+(estaba\s+so[ñn]ando|era\s+un\s+sue[ñn]o)|supe\s+que\s+so[ñn]aba|sue[ñn]o\s+l[úu]cido|control[ée]\s+el\s+sue[ñn]o\s+sabiendo|estoy\s+so[ñn]ando)\b/i;

const AMBIGUOUS_CUES =
  /\b(creo\s+que\s+era|parec[ií]a|se\s+parec[ií]a|tal\s+vez\s+era|como\s+si\s+fuera|no\s+estoy\s+seguro|no\s+recuerdo\s+si\s+era)\b/i;

const FORBIDDEN_CLAIMS_RE =
  /(diagn[óo]stic[oa]|trastorno\s+cl[íi]nico|predice\s+el\s+futuro|premonici[óo]n\s+real|significa\s+con\s+certeza|\b\d{1,3}\s*%\s*(de\s+)?(ansiedad|miedo|estr[ée]s|tristeza|alegr[íi]a|culpa))/gi;

function stripHtmlAndDangerous(input: unknown, maxLen = 12000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .trim()
    .slice(0, maxLen);
}

function cleanStringArray(arr: unknown, maxItems = 24, maxLen = 240): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const clean = stripHtmlAndDangerous(item, maxLen).replace(FORBIDDEN_CLAIMS_RE, '').trim();
    if (!clean) continue;
    const key = normalizeForMatch(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

const ALLOWED_CATEGORY_SET = new Set<string>(BASE_DREAM_CATEGORIES.map((c) => c.id));
const ALLOWED_MEMORY_CAT_SET = new Set<string>(MEMORY_CATEGORIES);

export function sanitizeDreamIntelligenceResult(
  raw: unknown,
  context: {
    originalNarrative: string;
    explicitEntryLevel?: DreamEntryLevel;
    existingMemories?: MemoryItem[];
    customCategories?: string[];
  }
): SanitizedDreamIntelligence {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const orig = context.originalNarrative.trim();
  const normOrig = normalizeForMatch(orig);
  const customSet = new Set((context.customCategories ?? []).map((c) => c.trim()).filter(Boolean));

  const validLevel = (v: unknown): DreamEntryLevel => {
    if (context.explicitEntryLevel) return context.explicitEntryLevel;
    if (v === 'fragmento_pequeno' || v === 'fragmento' || v === 'sueno_completo' || v === 'sin_recuerdo') {
      return v;
    }
    return detectEntryLevelLocal(orig);
  };
  const entryLevel = validLevel(obj.entryLevel);

  // Strict nightmare & lucidity guardrails grounded in original text
  const rawDecomp = (obj.decomposition && typeof obj.decomposition === 'object'
    ? obj.decomposition
    : {}) as Record<string, unknown>;
  const hasRealFearInText = FEAR_CUES.test(orig) || FEAR_CUES.test(normOrig);
  const hasRealLucidityInText = LUCID_CUES.test(orig) || LUCID_CUES.test(normOrig);

  const normalizeCat = (c: unknown): DreamCategoryTag | null => {
    if (typeof c !== 'string') return null;
    const trimmed = c.trim();
    if (!trimmed) return null;
    if (ALLOWED_CATEGORY_SET.has(trimmed) || customSet.has(trimmed)) return trimmed;
    const lower = trimmed.toLowerCase().replace(/\s+/g, '_');
    if (ALLOWED_CATEGORY_SET.has(lower)) return lower;
    return null;
  };

  let primaryCategory: DreamCategoryTag = normalizeCat(obj.primaryCategory) ?? 'normal';
  let secondaryCategories: DreamCategoryTag[] = Array.isArray(obj.secondaryCategories)
    ? obj.secondaryCategories.map(normalizeCat).filter((c): c is DreamCategoryTag => Boolean(c))
    : [];

  // Guardrail 1: NEVER mark pesadilla/terror unless real fear/threat/anguish exists in the dream
  if (!hasRealFearInText) {
    if (primaryCategory === 'pesadilla' || primaryCategory === 'terror') {
      primaryCategory = secondaryCategories.find((c) => c !== 'pesadilla' && c !== 'terror') ?? 'surrealista';
    }
    secondaryCategories = secondaryCategories.filter((c) => c !== 'pesadilla' && c !== 'terror');
  }

  // Guardrail 2: NEVER mark lucido unless dreamer explicitly realized they were dreaming
  if (!hasRealLucidityInText) {
    if (primaryCategory === 'lucido') {
      primaryCategory = secondaryCategories.find((c) => c !== 'lucido') ?? 'realista';
    }
    secondaryCategories = secondaryCategories.filter((c) => c !== 'lucido');
  }

  secondaryCategories = Array.from(new Set(secondaryCategories)).filter((c) => c !== primaryCategory);

  const memoryList = context.existingMemories ?? [];
  const extractedEntities: DreamExtractedEntity[] = [];
  const pendingEntityConfirmations: DreamExtractedEntity[] = [];

  if (Array.isArray(obj.extractedEntities)) {
    for (const rawEnt of obj.extractedEntities.slice(0, 20)) {
      if (!rawEnt || typeof rawEnt !== 'object') continue;
      const e = rawEnt as Record<string, unknown>;
      const name = stripHtmlAndDangerous(e.name, 90);
      if (!name) continue;
      const cat =
        typeof e.category === 'string' && ALLOWED_MEMORY_CAT_SET.has(e.category)
          ? (e.category as MemoryCategory)
          : 'objetos';
      const description = stripHtmlAndDangerous(e.description, 320);
      const originRaw = e.entityOrigin;
      const entityOrigin: EntityOriginType =
        originRaw === 'real' || originRaw === 'desconocido' || originRaw === 'ficticio' || originRaw === 'ambiguo'
          ? originRaw
          : AMBIGUOUS_CUES.test(description)
            ? 'ambiguo'
            : 'desconocido';
      const variationNote = stripHtmlAndDangerous(e.variationNote, 240) || undefined;

      const normName = normalizeForMatch(name);
      const exactMatch = memoryList.find(
        (m) =>
          normalizeForMatch(m.name) === normName ||
          (m.nicknames ?? []).some((nick) => normalizeForMatch(nick) === normName)
      );

      const requiresConfirmation =
        Boolean(e.requiresConfirmation) || entityOrigin === 'ambiguo' || AMBIGUOUS_CUES.test(description);

      const entity: DreamExtractedEntity = {
        name,
        category: cat,
        description,
        entityOrigin,
        requiresConfirmation,
        variationNote,
        matchedMemoryId: exactMatch?.id,
      };
      extractedEntities.push(entity);
      if (requiresConfirmation) {
        pendingEntityConfirmations.push(entity);
      }
    }
  }

  const rawDialogues = Array.isArray(rawDecomp.dialogues) ? rawDecomp.dialogues : [];
  const dialogues = rawDialogues
    .slice(0, 24)
    .map((d) => {
      if (!d || typeof d !== 'object') return null;
      const item = d as Record<string, unknown>;
      const text = stripHtmlAndDangerous(item.text, 400);
      if (!text) return null;
      return {
        speaker: stripHtmlAndDangerous(item.speaker, 80) || 'Voz en el sueño',
        text,
        tone: stripHtmlAndDangerous(item.tone, 60) || undefined,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const perspRaw = rawDecomp.perspective;
  const perspective: DreamPerspective =
    perspRaw === 'primera_persona' ||
    perspRaw === 'tercera_persona' ||
    perspRaw === 'mixta' ||
    perspRaw === 'no_especificada'
      ? perspRaw
      : /\b(yo|me\s+|mi\s+|estaba|volte[ée]|despert[ée])\b/i.test(orig)
        ? 'primera_persona'
        : 'no_especificada';

  const decomposition: DreamNarrativeDecomposition = {
    scenes: cleanStringArray(rawDecomp.scenes, 12, 220),
    locations: cleanStringArray(rawDecomp.locations, 12, 120),
    characters: cleanStringArray(rawDecomp.characters, 16, 120),
    animals: cleanStringArray(rawDecomp.animals, 12, 120),
    keyObjects: cleanStringArray(rawDecomp.keyObjects, 16, 120),
    dialogues,
    phenomena: cleanStringArray(rawDecomp.phenomena, 12, 180),
    perspective,
    perspectiveShifts: cleanStringArray(rawDecomp.perspectiveShifts, 8, 180),
    sceneJumps: cleanStringArray(rawDecomp.sceneJumps, 8, 180),
    falseAwakening: Boolean(rawDecomp.falseAwakening),
    preAwakeningMoment: stripHtmlAndDangerous(rawDecomp.preAwakeningMoment, 240) || undefined,
    lucidityConfirmed: hasRealLucidityInText,
    nightmareConfirmed: hasRealFearInText && (primaryCategory === 'pesadilla' || secondaryCategories.includes('pesadilla')),
  };

  const rawConns = Array.isArray(obj.priorDreamConnections) ? obj.priorDreamConnections : [];
  const priorDreamConnections = rawConns
    .slice(0, 8)
    .map((c) => {
      if (!c || typeof c !== 'object') return null;
      const item = c as Record<string, unknown>;
      const dreamTitle = stripHtmlAndDangerous(item.dreamTitle, 120);
      const connectionNote = stripHtmlAndDangerous(item.connectionNote, 260);
      if (!dreamTitle || !connectionNote) return null;
      return {
        dreamTitle,
        status: (item.status === 'confirmed' ? 'confirmed' : 'suggested') as 'confirmed' | 'suggested',
        connectionNote,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const rawCine =
    obj.cinematicProposal && typeof obj.cinematicProposal === 'object'
      ? (obj.cinematicProposal as Record<string, unknown>)
      : null;

  const cinematicProposal = rawCine
    ? {
        logline: stripHtmlAndDangerous(rawCine.logline, 260),
        visualAtmosphere: stripHtmlAndDangerous(rawCine.visualAtmosphere, 240),
        cameraApproach: stripHtmlAndDangerous(rawCine.cameraApproach, 240),
        soundDirection: stripHtmlAndDangerous(rawCine.soundDirection, 240),
      }
    : undefined;

  const rawInterpretation = stripHtmlAndDangerous(obj.optionalInterpretation, 700)
    .replace(FORBIDDEN_CLAIMS_RE, '')
    .trim();

  const clamp1to10 = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(1, Math.min(10, Math.round(v))) : fb;

  const corrected = stripHtmlAndDangerous(obj.correctedNarrative, 14000) || orig;
  const suggestedTitle =
    stripHtmlAndDangerous(obj.suggestedTitle, 90) ||
    (entryLevel === 'sin_recuerdo' ? 'Día sin recuerdo onírico' : orig.split(/[.!?\n]/)[0].slice(0, 60));

  return {
    entryLevel,
    suggestedTitle,
    alternativeTitles: cleanStringArray(obj.alternativeTitles, 3, 90).filter((t) => t !== suggestedTitle),
    primaryCategory,
    secondaryCategories,
    correctedNarrative: corrected,
    organizedFragments: stripHtmlAndDangerous(obj.organizedFragments, 6000),
    narrativeAdaptation: stripHtmlAndDangerous(obj.narrativeAdaptation || obj.narrativeReconstruction, 12000),
    screenplayDraft: stripHtmlAndDangerous(obj.screenplayDraft, 12000),
    events: cleanStringArray(obj.events, 16, 200),
    explicitEmotions: cleanStringArray(obj.explicitEmotions, 10, 60),
    suggestedEmotions: cleanStringArray(obj.suggestedEmotions || obj.emotions, 10, 60),
    extractedEntities,
    pendingEntityConfirmations,
    recurringMatches: cleanStringArray(obj.recurringMatches, 16, 90),
    priorDreamConnections,
    decomposition,
    cinematicProposal,
    followUpQuestions: cleanStringArray(obj.followUpQuestions, 4, 220),
    optionalInterpretation: rawInterpretation || undefined,
    fearLevelSuggested: hasRealFearInText ? clamp1to10(obj.fearLevelSuggested, 6) : Math.min(3, clamp1to10(obj.fearLevelSuggested, 1)),
    emotionalIntensitySuggested: clamp1to10(obj.emotionalIntensitySuggested, 5),
    clarityLevelSuggested: clamp1to10(obj.clarityLevelSuggested, entryLevel === 'sueno_completo' ? 8 : 5),
    protocolVersion: '0.5.1',
    disclaimer:
      'Procesado bajo el protocolo permanente ONIRIA v0.5.1. Se distingue recuerdo original, corrección lingüística, inferencia, interpretación opcional y ficción. Nunca constituye diagnóstico clínico ni predicción.',
  };
}

// --- Cross-Dream Connection Engine (Confirmed vs Suggested with concrete reasons) ---

export function computeCrossDreamConnections(
  targetDream: DreamRecord,
  allDreams: DreamRecord[],
  memories: MemoryItem[]
): DreamConnectionLink[] {
  if (targetDream.entryLevel === 'sin_recuerdo') return [];
  const memoryMap = new Map(memories.map((m) => [m.id, m]));
  const targetMemSet = new Set(targetDream.memoryIds);
  const targetCatSet = new Set<string>([
    ...(targetDream.primaryCategory ? [targetDream.primaryCategory] : []),
    ...(targetDream.secondaryCategories ?? []),
  ]);
  const targetEmotionSet = new Set(
    [...targetDream.emotions, ...(targetDream.explicitEmotions ?? [])].map((e) => normalizeForMatch(e)).filter(Boolean)
  );

  const links: DreamConnectionLink[] = [];
  const now = new Date().toISOString();

  for (const other of allDreams) {
    if (other.id === targetDream.id || other.entryLevel === 'sin_recuerdo') continue;

    const sharedMemoryIds = other.memoryIds.filter((id) => targetMemSet.has(id));
    const reasons: string[] = [];

    if (sharedMemoryIds.length > 0) {
      const names = sharedMemoryIds
        .map((id) => memoryMap.get(id)?.name)
        .filter((n): n is string => Boolean(n));
      reasons.push(`Comparten recuerdos vinculados: ${names.join(', ')}.`);
    }

    const otherCats = [
      ...(other.primaryCategory ? [other.primaryCategory] : []),
      ...(other.secondaryCategories ?? []),
    ].filter((c) => c !== 'normal' && targetCatSet.has(c));

    if (otherCats.length > 0) {
      reasons.push(`Categorías en común: ${otherCats.map(getCategoryLabel).join(', ')}.`);
    }

    const sharedEmotions = [...other.emotions, ...(other.explicitEmotions ?? [])].filter((e) =>
      targetEmotionSet.has(normalizeForMatch(e))
    );
    if (sharedEmotions.length > 0) {
      reasons.push(`Tono emocional compartido: ${Array.from(new Set(sharedEmotions)).slice(0, 3).join(', ')}.`);
    }

    const sim = textSimilarityScore(
      targetDream.correctedNarrative || targetDream.originalNarrative,
      other.correctedNarrative || other.originalNarrative
    );
    if (sim >= 0.16) {
      reasons.push(`Similitud léxica/temática entre relatos (${Math.round(sim * 100)}%).`);
    }

    if (reasons.length === 0) continue;

    const status: 'confirmed' | 'suggested' = sharedMemoryIds.length > 0 ? 'confirmed' : 'suggested';
    links.push({
      id: `conn_${targetDream.id}_${other.id}`,
      targetDreamId: other.id,
      targetDreamTitle: other.title,
      status,
      reasons,
      sharedMemoryIds,
      createdAt: now,
    });
  }

  return links.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'confirmed' ? -1 : 1;
    return b.reasons.length - a.reasons.length;
  });
}

// --- Real-Data Statistics Engine (Distinguishing No-Recall Days vs Unrecorded Days) ---

export interface DetailedArchiveStats {
  rangeStart: string | null;
  rangeEnd: string | null;
  totalEntries: number;
  recordedDreamCount: number;
  noRecallDayCount: number;
  unrecordedCalendarDays: number;
  spanCalendarDays: number;
  entryLevelCounts: Record<DreamEntryLevel, number>;
  categoryCounts: Array<{ category: string; label: string; count: number }>;
  monthlyDistribution: Array<{ month: string; dreams: number; noRecall: number }>;
  clarityEvolution: Array<{ date: string; clarity: number; intensity: number; title: string }>;
  topCharacters: Array<{ memory: MemoryItem; count: number }>;
  topLocations: Array<{ memory: MemoryItem; count: number }>;
  topAnimals: Array<{ memory: MemoryItem; count: number }>;
  topEmotions: Array<{ emotion: string; count: number }>;
  avgClarity: number;
  avgIntensity: number;
  nightmareCount: number;
  lucidCount: number;
}

export function computeDetailedStatistics(
  dreams: DreamRecord[],
  memories: MemoryItem[],
  rangeStart?: string,
  rangeEnd?: string
): DetailedArchiveStats {
  const filtered = dreams.filter((d) => {
    if (rangeStart && d.date < rangeStart) return false;
    if (rangeEnd && d.date > rangeEnd) return false;
    return true;
  });

  const entryLevelCounts: Record<DreamEntryLevel, number> = {
    fragmento_pequeno: 0,
    fragmento: 0,
    sueno_completo: 0,
    sin_recuerdo: 0,
  };

  const catMap = new Map<string, number>();
  const monthMap = new Map<string, { dreams: number; noRecall: number }>();
  const memCount = new Map<string, number>();
  const emotionMap = new Map<string, number>();
  const uniqueDates = new Set<string>();

  let claritySum = 0;
  let intensitySum = 0;
  let recordedDreamCount = 0;
  let nightmareCount = 0;
  let lucidCount = 0;

  const clarityEvolution: DetailedArchiveStats['clarityEvolution'] = [];

  const sortedAsc = [...filtered].sort((a, b) => a.date.localeCompare(b.date));

  for (const d of sortedAsc) {
    const level: DreamEntryLevel = d.entryLevel ?? detectEntryLevelLocal(d.originalNarrative);
    entryLevelCounts[level] = (entryLevelCounts[level] ?? 0) + 1;
    if (d.date) uniqueDates.add(d.date);

    const monthKey = d.date ? d.date.slice(0, 7) : 'sin-fecha';
    const mEntry = monthMap.get(monthKey) ?? { dreams: 0, noRecall: 0 };

    if (level === 'sin_recuerdo') {
      mEntry.noRecall += 1;
      monthMap.set(monthKey, mEntry);
      continue;
    }

    recordedDreamCount += 1;
    mEntry.dreams += 1;
    monthMap.set(monthKey, mEntry);

    claritySum += d.clarityLevel;
    intensitySum += d.emotionalIntensity;
    clarityEvolution.push({
      date: d.date,
      clarity: d.clarityLevel,
      intensity: d.emotionalIntensity,
      title: d.title,
    });

    const cats = new Set<string>([
      d.primaryCategory || d.classification,
      ...(d.secondaryCategories ?? []),
    ]);
    for (const c of cats) {
      if (!c) continue;
      catMap.set(c, (catMap.get(c) ?? 0) + 1);
    }
    if (cats.has('pesadilla') || d.classification === 'pesadilla') nightmareCount += 1;
    if (cats.has('lucido') || d.classification === 'lucido' || d.isLucidConfirmed) lucidCount += 1;

    for (const mId of d.memoryIds) {
      memCount.set(mId, (memCount.get(mId) ?? 0) + 1);
    }

    const allEmotions = Array.from(
      new Set([...(d.explicitEmotions ?? []), ...d.emotions].map((e) => e.trim()).filter(Boolean))
    );
    for (const emo of allEmotions) {
      const key = emo.toLowerCase();
      emotionMap.set(key, (emotionMap.get(key) ?? 0) + 1);
    }
  }

  // Span calendar days vs unrecorded days
  let spanCalendarDays = 0;
  let unrecordedCalendarDays = 0;
  const effectiveStart = rangeStart || (sortedAsc[0]?.date ?? null);
  const effectiveEnd = rangeEnd || (sortedAsc[sortedAsc.length - 1]?.date ?? null);
  if (effectiveStart && effectiveEnd && effectiveEnd >= effectiveStart) {
    const startMs = Date.parse(`${effectiveStart}T00:00:00Z`);
    const endMs = Date.parse(`${effectiveEnd}T00:00:00Z`);
    if (Number.isFinite(startMs) && Number.isFinite(endMs)) {
      spanCalendarDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
      unrecordedCalendarDays = Math.max(0, spanCalendarDays - uniqueDates.size);
    }
  }

  const rankMemories = (categories: MemoryCategory[]) =>
    memories
      .filter((m) => categories.includes(m.category) && (memCount.get(m.id) ?? 0) > 0)
      .map((memory) => ({ memory, count: memCount.get(memory.id) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.memory.name.localeCompare(b.memory.name, 'es'))
      .slice(0, 6);

  return {
    rangeStart: effectiveStart,
    rangeEnd: effectiveEnd,
    totalEntries: filtered.length,
    recordedDreamCount,
    noRecallDayCount: entryLevelCounts.sin_recuerdo,
    unrecordedCalendarDays,
    spanCalendarDays,
    entryLevelCounts,
    categoryCounts: Array.from(catMap.entries())
      .map(([category, count]) => ({ category, label: getCategoryLabel(category), count }))
      .sort((a, b) => b.count - a.count),
    monthlyDistribution: Array.from(monthMap.entries())
      .map(([month, v]) => ({ month, ...v }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    clarityEvolution,
    topCharacters: rankMemories(['personas', 'entidades']),
    topLocations: rankMemories(['casas', 'ciudades', 'naturaleza']),
    topAnimals: rankMemories(['animales']),
    topEmotions: Array.from(emotionMap.entries())
      .map(([emotion, count]) => ({ emotion, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    avgClarity: recordedDreamCount > 0 ? Number((claritySum / recordedDreamCount).toFixed(1)) : 0,
    avgIntensity: recordedDreamCount > 0 ? Number((intensitySum / recordedDreamCount).toFixed(1)) : 0,
    nightmareCount,
    lucidCount,
  };
}

// --- Authorized Memory Merge (Non-destructive consolidation of duplicate entities) ---

export function mergeDuplicateMemories(
  primary: MemoryItem,
  duplicate: MemoryItem,
  dreams: DreamRecord[]
): { mergedMemory: MemoryItem; updatedDreams: DreamRecord[] } {
  const now = new Date().toISOString();
  const mergedNicknames = Array.from(
    new Set([
      ...(primary.nicknames ?? []),
      ...(duplicate.nicknames ?? []),
      ...(duplicate.name.toLowerCase() !== primary.name.toLowerCase() ? [duplicate.name] : []),
    ])
  );

  const mergedVariations = [...(primary.dreamVariations ?? [])];
  for (const v of duplicate.dreamVariations ?? []) {
    if (!mergedVariations.some((x) => x.dreamId === v.dreamId && x.variationNote === v.variationNote)) {
      mergedVariations.push(v);
    }
  }

  const mergedImages = [...primary.referenceImages];
  for (const img of duplicate.referenceImages) {
    if (!mergedImages.some((x) => x.id === img.id || x.dataUrl === img.dataUrl)) {
      mergedImages.push(img);
    }
  }

  const mergedMemory: MemoryItem = {
    ...primary,
    description:
      primary.description && duplicate.description && !primary.description.includes(duplicate.description)
        ? `${primary.description}\n${duplicate.description}`
        : primary.description || duplicate.description,
    visualContinuityNotes:
      primary.visualContinuityNotes &&
      duplicate.visualContinuityNotes &&
      !primary.visualContinuityNotes.includes(duplicate.visualContinuityNotes)
        ? `${primary.visualContinuityNotes}\n${duplicate.visualContinuityNotes}`
        : primary.visualContinuityNotes || duplicate.visualContinuityNotes,
    nicknames: mergedNicknames,
    relationship: primary.relationship || duplicate.relationship,
    physicalDescription: primary.physicalDescription || duplicate.physicalDescription,
    spatialLayout: primary.spatialLayout || duplicate.spatialLayout,
    furnitureNotes: primary.furnitureNotes || duplicate.furnitureNotes,
    architectureNotes: primary.architectureNotes || duplicate.architectureNotes,
    referenceImages: mergedImages,
    dreamVariations: mergedVariations,
    characterProfile: primary.characterProfile ?? duplicate.characterProfile,
    animalProfile: primary.animalProfile ?? duplicate.animalProfile,
    voiceIdentity: primary.voiceIdentity ?? duplicate.voiceIdentity,
    cartoonCharacter: primary.cartoonCharacter ?? duplicate.cartoonCharacter,
    updatedAt: now,
  };

  const updatedDreams: DreamRecord[] = [];
  for (const dream of dreams) {
    const hasDup = dream.memoryIds.includes(duplicate.id);
    const hasDupVar = Boolean(dream.memoryVariations?.[duplicate.id]);
    if (!hasDup && !hasDupVar) continue;

    const nextMemoryIds = Array.from(
      new Set(dream.memoryIds.map((id) => (id === duplicate.id ? primary.id : id)))
    );
    const nextVariations = dream.memoryVariations ? { ...dream.memoryVariations } : undefined;
    if (nextVariations && nextVariations[duplicate.id]) {
      nextVariations[primary.id] = nextVariations[primary.id]
        ? `${nextVariations[primary.id]} · ${nextVariations[duplicate.id]}`
        : nextVariations[duplicate.id];
      delete nextVariations[duplicate.id];
    }

    updatedDreams.push(
      safeUpdateDream(
        dream,
        {
          memoryIds: nextMemoryIds,
          memoryVariations: nextVariations,
        },
        false
      )
    );
  }

  return { mergedMemory, updatedDreams };
}

// --- Dream Fusion Builder (Always fictional & traceable to source dreams) ---

export function createDreamFusionProject(params: {
  title: string;
  format: DreamFusionProject['format'];
  sourceDreams: DreamRecord[];
  combinedNarrative: string;
  creativeNotes?: string;
}): DreamFusionProject {
  const now = new Date().toISOString();
  return {
    id: generateId('fusion'),
    title: params.title.trim() || 'Fusión creativa de sueños',
    format: params.format,
    provenance: 'fictional',
    sourceDreamIds: params.sourceDreams.map((d) => d.id),
    sourceFragments: params.sourceDreams.map((d) => ({
      dreamId: d.id,
      dreamTitle: d.title,
      dreamDate: d.date,
      excerpt: (d.correctedNarrative || d.originalNarrative).slice(0, 220),
    })),
    combinedNarrative: params.combinedNarrative.trim(),
    creativeNotes:
      params.creativeNotes?.trim() ||
      'Obra creativa ficticia generada combinando fragmentos de múltiples recuerdos sin alterar los sueños originales.',
    createdAt: now,
    updatedAt: now,
  };
}
