import React, { useRef, useState } from 'react';
import { AlertTriangle, Check, FileUp, Loader2, ShieldAlert, X } from 'lucide-react';
import type { DreamEntryLevel, DreamRecord, OniriaSettings } from '../types/oniria';
import {
  BulkImportCandidate,
  BulkImportParseResult,
  computeDreamContentHash,
  ENTRY_LEVEL_LABELS,
  mapCategoriesToLegacyClassification,
  parseMultiDreamDocument,
} from '../utils/dreamIntelligence';
import { generateId } from '../utils/dreamLogic';

interface BulkDreamImportModalProps {
  existingDreams: DreamRecord[];
  settings: OniriaSettings;
  onImportDreams: (records: DreamRecord[]) => Promise<void>;
  onClose: () => void;
}

export const BulkDreamImportModal: React.FC<BulkDreamImportModalProps> = ({
  existingDreams,
  settings,
  onImportDreams,
  onClose,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pastedText, setPastedText] = useState('');
  const [parseResult, setParseResult] = useState<BulkImportParseResult | null>(null);
  const [candidates, setCandidates] = useState<BulkImportCandidate[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);

  const runParse = (raw: string, filename: string) => {
    const res = parseMultiDreamDocument(raw, filename, existingDreams);
    setParseResult(res);
    setCandidates(res.candidates);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runParse(reader.result, file.name);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const updateCandidate = (id: string, patch: Partial<BulkImportCandidate>) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const selectedList = candidates.filter((c) => c.selected);

  const handleConfirmImport = async () => {
    if (selectedList.length === 0) return;
    setImporting(true);
    const now = new Date().toISOString();
    let nextNum = existingDreams.reduce((max, d) => Math.max(max, d.recordNumber ?? 0), 0) + 1;
    const fallbackDate = now.slice(0, 10);

    const built: DreamRecord[] = [];
    for (let i = 0; i < selectedList.length; i += 1) {
      const c = selectedList[i];
      const finalDate = c.date || fallbackDate;
      built.push({
        id: generateId('drm'),
        recordNumber: nextNum++,
        title: c.title.trim() || `Sueño importado (${finalDate})`,
        date: finalDate,
        recordedTime: c.recordedTime,
        importedAt: now,
        dreamerName: settings.automation?.defaultDreamerName || undefined,
        entryLevel: c.entryLevel,
        classification: mapCategoriesToLegacyClassification('normal', [], c.entryLevel),
        primaryCategory: 'normal',
        secondaryCategories: [],
        originalNarrative: c.originalNarrative,
        correctedNarrative: c.originalNarrative,
        fragments: [],
        memoryIds: [],
        events: [],
        emotions: [],
        emotionalIntensity: c.entryLevel === 'sin_recuerdo' ? 1 : 5,
        clarityLevel: c.entryLevel === 'sin_recuerdo' ? 1 : 6,
        fearLevel: 1,
        referenceImages: [],
        provenance: 'confirmed_memory',
        disturbingFlag: false,
        versionHistory: [
          {
            id: generateId('ver'),
            timestamp: now,
            versionType: 'original',
            description: `Importado desde «${parseResult?.sourceFilename ?? 'documento'}» conservando fecha original (${finalDate}).`,
            provenance: 'original_memory',
          },
        ],
        contentHash: computeDreamContentHash(c.originalNarrative),
        sourceInputMethod: 'importacion',
        createdAt: now,
        updatedAt: now,
      });
      setProgress(Math.round(((i + 1) / selectedList.length) * 100));
    }

    await onImportDreams(built);
    setImporting(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importador masivo de sueños"
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl text-slate-100">
              Importador masivo seguro (.txt · .md · .json)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Separa múltiples sueños, conserva fechas históricas, detecta duplicados y excluye contenido ajeno al diario
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importador"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-700 bg-slate-950/60 flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* File picker + paste box */}
        {!parseResult ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white flex items-center gap-2"
              >
                <FileUp className="w-4 h-4" />
                Seleccionar archivo (.txt, .md, .json)
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.json,text/plain,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs text-slate-400 block">
                O pega aquí un documento con varios sueños (separados por «---», títulos o fechas):
              </label>
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                rows={7}
                placeholder={`Fecha: 20 de enero de 2025\nTítulo: Ejemplo histórico\nRelato del primer sueño...\n---\nFecha: 2025-02-04\nHoy no recuerdo nada de lo que soñé.`}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={!pastedText.trim()}
                onClick={() => runParse(pastedText, 'texto-pegado.txt')}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-xs text-emerald-100 disabled:opacity-45"
              >
                Analizar documento localmente
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300">
                Archivo: <strong className="text-slate-100">{parseResult.sourceFilename}</strong> ·{' '}
                {candidates.length} sueño(s) detectado(s) · {parseResult.excludedItems.length} bloque(s) excluido(s)
              </span>
              <button
                type="button"
                onClick={() => {
                  setParseResult(null);
                  setCandidates([]);
                }}
                className="text-violet-300 hover:underline"
              >
                Cargar otro archivo
              </button>
            </div>

            {parseResult.warnings.map((w) => (
              <div
                key={w}
                className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-3 text-xs text-amber-100 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}

            {/* Editable candidate preview */}
            <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
              {candidates.map((cand) => (
                <div
                  key={cand.id}
                  className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                    cand.isDuplicate
                      ? 'border-amber-400/40 bg-amber-950/20'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cand.selected}
                        onChange={(e) => updateCandidate(cand.id, { selected: e.target.checked })}
                        className="w-4 h-4 accent-violet-500"
                      />
                      <span className="font-medium text-slate-100">
                        {cand.isDuplicate
                          ? `Posible duplicado${cand.duplicateOfTitle ? ` de «${cand.duplicateOfTitle}»` : ''}`
                          : 'Listo para importar'}
                      </span>
                    </label>
                    <span className="text-slate-400 tabular-nums">
                      {cand.dateKnown ? `Fecha original: ${cand.date}` : 'Sin fecha en documento'}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-2">
                    <input
                      value={cand.title}
                      onChange={(e) => updateCandidate(cand.id, { title: e.target.value })}
                      className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-100"
                      placeholder="Título"
                    />
                    <input
                      type="date"
                      value={cand.date}
                      onChange={(e) =>
                        updateCandidate(cand.id, { date: e.target.value, dateKnown: Boolean(e.target.value) })
                      }
                      className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-100 tabular-nums"
                    />
                    <select
                      value={cand.entryLevel}
                      onChange={(e) =>
                        updateCandidate(cand.id, { entryLevel: e.target.value as DreamEntryLevel })
                      }
                      className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-100"
                    >
                      {(Object.keys(ENTRY_LEVEL_LABELS) as DreamEntryLevel[]).map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {ENTRY_LEVEL_LABELS[lvl]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="text-slate-300 line-clamp-2 whitespace-pre-wrap">
                    {cand.originalNarrative}
                  </p>
                </div>
              ))}
            </div>

            {/* Excluded non-dream blocks */}
            {parseResult.excludedItems.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1.5 text-xs">
                <p className="font-medium text-slate-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
                  Bloques excluidos automáticamente ({parseResult.excludedItems.length})
                </p>
                {parseResult.excludedItems.map((ex) => (
                  <p key={ex.id} className="text-slate-400">
                    · {ex.reason} («{ex.excerpt.slice(0, 80)}…»)
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <span className="text-xs text-slate-400 tabular-nums">
                Seleccionados: {selectedList.length} de {candidates.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 text-xs text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={importing || selectedList.length === 0}
                  onClick={() => void handleConfirmImport()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-xs font-medium text-white flex items-center gap-1.5"
                >
                  {importing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Importando {progress}%…
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Importar {selectedList.length} registro(s)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
