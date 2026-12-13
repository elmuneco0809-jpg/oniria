import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  Shield,
  Smartphone,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import type {
  AlternativeReconstruction,
  AutomationTier,
  CinemaProduction,
  DreamCollection,
  DreamFusionProject,
  DreamRecord,
  ExperienceMode,
  ExperienceModePreference,
  ExplorerSceneState,
  GraphicsQuality,
  MemoryItem,
  NarrationRecord,
  OniriaBackupPayload,
  OniriaSettings,
} from '../types/oniria';
import { buildBackupPayload, validateBackupPayload } from '../utils/dreamLogic';
import { getGraphicsProfileConfig } from '../utils/experienceLogic';
import { aiClient, type AIStatusResponse, type VoiceStatusResponse } from '../services/aiClient';

interface PrivacyBackupViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  productions: CinemaProduction[];
  narrations: NarrationRecord[];
  reconstructions: AlternativeReconstruction[];
  scenes3d: ExplorerSceneState[];
  cartoonCharacters?: import('../engine2d/types').CartoonCharacterProfile[];
  cartoonProductions?: import('../engine2d/types').CartoonProduction[];
  collections?: DreamCollection[];
  fusions?: DreamFusionProject[];
  settings: OniriaSettings;
  isOnline: boolean;
  isLandscape: boolean;
  experienceMode: ExperienceMode;
  storagePersisted: boolean | null;
  pwaInstall: {
    isInstallable: boolean;
    isInstalled: boolean;
    isIOS: boolean;
    install: () => Promise<boolean>;
  };
  onUpdateSettings: (patch: Partial<OniriaSettings>) => Promise<void>;
  onImportBackup: (payload: OniriaBackupPayload) => Promise<void>;
  onClearAllData: () => Promise<void>;
}

const QUALITY_OPTIONS: GraphicsQuality[] = ['low', 'medium', 'high'];

const MODE_OPTIONS: Array<{
  id: ExperienceModePreference;
  label: string;
  desc: string;
}> = [
  { id: 'auto', label: 'Automático', desc: 'Vertical → Journal · Horizontal → Studio' },
  { id: 'journal', label: 'Dream Journal', desc: 'Fijar interfaz vertical minimalista' },
  { id: 'studio', label: 'Dream Studio', desc: 'Fijar barra lateral de estudio' },
];

export const PrivacyBackupView: React.FC<PrivacyBackupViewProps> = ({
  dreams,
  memories,
  productions,
  narrations,
  reconstructions,
  scenes3d,
  cartoonCharacters = [],
  cartoonProductions = [],
  collections = [],
  fusions = [],
  settings,
  isOnline,
  isLandscape,
  experienceMode,
  storagePersisted,
  pwaInstall,
  onUpdateSettings,
  onImportBackup,
  onClearAllData,
}) => {
  const [aiStatus, setAiStatus] = useState<AIStatusResponse | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatusResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');

  const automation = settings.automation ?? {
    defaultTier: 'smart_processing' as AutomationTier,
    autoCorrect: true,
    autoExtractEntities: true,
    autoDetectConnections: true,
    showOptionalInterpretations: false,
    defaultDreamerName: '',
    customCategories: [],
  };

  const updateAutomation = (patch: Partial<typeof automation>) =>
    onUpdateSettings({ automation: { ...automation, ...patch } });

  const { isInstallable, isInstalled, isIOS, install } = pwaInstall;
  const activeGraphics = getGraphicsProfileConfig(
    settings.graphicsQuality,
    false,
    settings.reducedEffects
  );

  useEffect(() => {
    if (!isOnline) {
      setAiStatus(null);
      return;
    }
    aiClient
      .getStatus()
      .then(setAiStatus)
      .catch(() => setAiStatus(null));
    aiClient
      .getVoiceStatus()
      .then(setVoiceStatus)
      .catch(() => setVoiceStatus(null));
  }, [isOnline]);

  const totalPhotos =
    dreams.reduce((acc, d) => acc + d.referenceImages.length, 0) +
    memories.reduce((acc, m) => acc + m.referenceImages.length, 0);

  const handleExportFullJSON = () => {
    const payload = buildBackupPayload({
      dreams,
      memories,
      productions,
      narrations,
      reconstructions,
      scenes3d,
      cartoonCharacters,
      cartoonProductions,
      collections,
      fusions,
      settings,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-respaldo-completo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Respaldo completo exportado en formato JSON (incluye colecciones, fusiones y fotografías).');
    setErrorMessage(null);
  };

  const handleExportArchivalMarkdown = () => {
    const lines: string[] = [
      '# ARCHIVO ONÍRICO — ONIRIA v0.5.1',
      `Exportado: ${new Date().toISOString()}`,
      `Total de sueños: ${dreams.length} · Recuerdos permanentes: ${memories.length}`,
      '',
    ];
    for (const d of dreams) {
      lines.push(`## ${d.title}`);
      lines.push(`- Fecha: ${d.date || 'Sin fecha especificada'}`);
      lines.push(`- Nivel: ${d.entryLevel ?? 'sueno_completo'} · Clasificación: ${d.classification}`);
      const allCats = [
        ...(d.primaryCategory ? [d.primaryCategory] : []),
        ...(d.secondaryCategories ?? []),
      ];
      if (allCats.length > 0) {
        lines.push(`- Categorías: ${allCats.join(', ')}`);
      }
      lines.push('', '### Relato original (inmutable)', d.originalNarrative, '');
      if (d.correctedNarrative) {
        lines.push('### Relato corregido', d.correctedNarrative, '');
      }
      if (d.userExtensions && d.userExtensions.length > 0) {
        lines.push('### Ampliaciones posteriores');
        for (const ext of d.userExtensions) {
          lines.push(`- [${ext.addedAt.slice(0, 10)}] ${ext.text}`);
        }
        lines.push('');
      }
      lines.push('---', '');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-archivo-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Archivo legible exportado en formato Markdown (.md).');
    setErrorMessage(null);
  };

  const handleExportPhotosBackup = () => {
    const photoBundle = {
      app: 'ONIRIA',
      type: 'photo_backup',
      exportedAt: new Date().toISOString(),
      dreamPhotos: dreams.flatMap((d) =>
        d.referenceImages.map((img) => ({ dreamTitle: d.title, date: d.date, ...img }))
      ),
      memoryPhotos: memories.flatMap((m) =>
        m.referenceImages.map((img) => ({ memoryName: m.name, category: m.category, ...img }))
      ),
    };
    const blob = new Blob([JSON.stringify(photoBundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oniria-fotografias-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Respaldo de ${totalPhotos} fotografías exportado correctamente.`);
    setErrorMessage(null);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ''));
        const check = validateBackupPayload(parsed);
        if (!check.valid || !check.payload) {
          setErrorMessage(check.error || 'Respaldo inválido.');
          return;
        }
        await onImportBackup(check.payload);
        setErrorMessage(null);
        setStatusMessage(
          `Respaldo importado: ${check.payload.dreams.length} sueños y ${check.payload.memories.length} recuerdos restaurados.`
        );
      } catch {
        setErrorMessage('No se pudo leer el archivo JSON. Verifica que no esté dañado.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleWipeAll = async () => {
    await onClearAllData();
    setConfirmWipe(false);
    setStatusMessage('Todos los datos locales de ONIRIA han sido eliminados por completo.');
    setErrorMessage(null);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="border-b border-slate-800/70 pb-4">
        <p className="text-[11px] font-medium tracking-[0.2em] text-emerald-300/90">
          ONIRIA v0.5.1 · DREAM INTELLIGENCE
        </p>
        <h1 className="mt-1 font-editorial text-4xl font-semibold text-white">
          Perfil, Rendimiento y Privacidad
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Protocolo de procesamiento onírico, interfaz adaptativa, calidad gráfica móvil,
          instalación PWA y soberanía total sobre tu archivo local.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200"
        >
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      {/* Dual Experience & Graphics Profiles */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Adaptive Dual Experience Preference */}
        <div className="rounded-2xl border border-slate-700/35 oniria-glass p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-violet-300" aria-hidden="true" />
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Experiencia Dual
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {isLandscape ? 'Horizontal' : 'Vertical'} ·{' '}
              {experienceMode === 'studio' ? 'Dream Studio' : 'Dream Journal'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Modo de interfaz">
            {MODE_OPTIONS.map((opt) => {
              const selected = settings.experienceModePreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onUpdateSettings({ experienceModePreference: opt.id })}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-violet-400/70 bg-violet-600/25 text-white'
                      : 'border-slate-800 bg-[#06070d]/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-400">
            {MODE_OPTIONS.find((m) => m.id === settings.experienceModePreference)?.desc}. Al girar
            el dispositivo se conserva tu borrador, narración y posición 3D.
          </p>
        </div>

        {/* Mobile Graphics Quality & Effects */}
        <div className="rounded-2xl border border-slate-700/35 oniria-glass p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <h2 className="font-editorial text-2xl font-semibold text-white">
                Calidad gráfica y rendimiento
              </h2>
            </div>
            <span className="font-mono text-[11px] text-emerald-300">
              Perfil {activeGraphics.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Perfil gráfico">
            {QUALITY_OPTIONS.map((q) => {
              const cfg = getGraphicsProfileConfig(q);
              const selected = settings.graphicsQuality === q;
              return (
                <button
                  key={q}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onUpdateSettings({ graphicsQuality: q })}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-emerald-400/70 bg-emerald-600/20 text-emerald-100'
                      : 'border-slate-800 bg-[#06070d]/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-400">{activeGraphics.description}</p>

          <div className="space-y-2.5 border-t border-slate-800/70 pt-3">
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>Reducir efectos visuales (sin desenfoque ni partículas)</span>
              <input
                type="checkbox"
                checked={settings.reducedEffects}
                onChange={(e) => onUpdateSettings({ reducedEffects: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>Reducir brillo e intensidad visual nocturna</span>
              <input
                type="checkbox"
                checked={settings.reducedIntensity}
                onChange={(e) => onUpdateSettings({ reducedIntensity: e.target.checked })}
                className="h-4 w-4 accent-violet-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>Ocultar contenido marcado como perturbador</span>
              <input
                type="checkbox"
                checked={settings.hideDisturbingContent}
                onChange={(e) => onUpdateSettings({ hideDisturbingContent: e.target.checked })}
                className="h-4 w-4 accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>Comprimir fotografías al adjuntar (optimizado iPhone/Safari)</span>
              <input
                type="checkbox"
                checked={settings.compressPhotos ?? true}
                onChange={(e) => onUpdateSettings({ compressPhotos: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>
                Sensibilidad de cámara 3D ({(settings.cameraSensitivity ?? 1).toFixed(1)}×)
              </span>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={settings.cameraSensitivity ?? 1}
                onChange={(e) =>
                  onUpdateSettings({ cameraSensitivity: Number(e.target.value) })
                }
                className="w-28 accent-violet-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>
                Límite simultáneo de actores animados ({settings.maxActiveActors ?? 8})
              </span>
              <input
                type="range"
                min={2}
                max={16}
                step={1}
                value={settings.maxActiveActors ?? 8}
                onChange={(e) =>
                  onUpdateSettings({ maxActiveActors: Number(e.target.value) })
                }
                className="w-28 accent-emerald-500"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Storage Overview */}
      <section className="grid grid-cols-3 gap-3 lg:grid-cols-6">
        {[
          { label: 'Sueños', value: dreams.length },
          { label: 'Recuerdos', value: memories.length },
          { label: 'Fotos', value: totalPhotos },
          { label: 'Guiones', value: productions.length },
          { label: 'Narraciones', value: narrations.length },
          { label: 'Escenas 3D', value: scenes3d.length },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-700/35 oniria-glass p-3.5"
          >
            <p className="text-[11px] text-slate-400">{stat.label}</p>
            <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Backup & AI Transparency */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-700/35 oniria-glass p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-2xl font-semibold text-white">
              Respaldos locales
            </h2>
            <span className="font-mono text-[11px] text-slate-400">
              {storagePersisted === true
                ? 'Persistencia protegida'
                : 'IndexedDB local'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Exporta o restaura tu universo completo en JSON incluyendo colecciones, Dream Fusion,
            fotografías, personajes 2D Cartoon y producciones animadas, perfiles 3D, guiones,
            narraciones y escenas 3D. Compatible con respaldos v0.1 hasta v0.5.1.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportFullJSON}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Exportar respaldo (JSON)
            </button>
            <button
              type="button"
              onClick={handleExportArchivalMarkdown}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#06070d]/80 px-4 text-xs font-medium text-slate-200 hover:border-violet-400"
            >
              <Download className="h-4 w-4 text-violet-300" aria-hidden="true" />
              Archivo legible (.md)
            </button>
            <button
              type="button"
              onClick={handleExportPhotosBackup}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#06070d]/80 px-4 text-xs font-medium text-slate-200 hover:border-emerald-400"
            >
              <ImageIcon className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              Fotografías ({totalPhotos})
            </button>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-[#06070d]/80 px-4 text-xs font-medium text-slate-200 hover:border-violet-400">
              <Upload className="h-4 w-4 text-violet-300" aria-hidden="true" />
              <span>Importar JSON</span>
              <input type="file" accept=".json" onChange={handleImportJSON} className="sr-only" />
            </label>
          </div>
        </div>

        {/* AI Privacy & External Service Transparency */}
        <div className="rounded-2xl border border-slate-700/35 oniria-glass p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <h2 className="font-editorial text-2xl font-semibold text-white">
              Privacidad e IA (Gemini)
            </h2>
          </div>

          <div className="space-y-2 text-xs leading-relaxed text-slate-300">
            <p>
              Estado:{' '}
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Sin conexión (Gemini requiere red; tu archivo local opera offline)
                </span>
              ) : aiStatus?.configured ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Conectado ({aiStatus.model})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Pendiente de clave en el entorno del servidor
                </span>
              )}
            </p>
            <p className="text-slate-400">
              Las claves residen solo en el servidor. Nunca se envía texto sin tu autorización
              explícita y jamás se modifica tu relato original.
            </p>
            {aiStatus?.protocolLoaded && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-200">
                Protocolo permanente activo: <strong>DREAM_PROCESSING_PROTOCOL.md</strong> (v
                {aiStatus.protocolVersion ?? '0.5.1'})
              </p>
            )}
            <p className="rounded-lg border border-slate-800 bg-[#06070d]/70 p-2.5 text-[11px] text-slate-300">
              <strong className="text-violet-200">Motor de voz neuronal:</strong>{' '}
              {voiceStatus
                ? `${voiceStatus.provider}${voiceStatus.supportsVoiceDesign ? ' · Diseño de voz y diálogo dual activos' : ''}. ${voiceStatus.disclosure}`
                : 'Google Gemini Neural TTS + respaldo local Web Speech API. Los diálogos se etiquetan siempre como recreación vocal sintética.'}
            </p>
          </div>

          <div className="border-t border-slate-800/70 pt-3">
            <label className="flex items-center justify-between gap-4 text-xs text-slate-200">
              <span>Autorizar envío puntual a Gemini cuando yo lo solicite</span>
              <input
                type="checkbox"
                checked={settings.aiConsentGranted}
                onChange={(e) => onUpdateSettings({ aiConsentGranted: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Dream Intelligence Automation Preferences (v0.5.1) */}
      <section className="rounded-2xl border border-slate-700/35 oniria-glass p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-white">
              Automatización de Dream Intelligence
            </h2>
            <p className="text-xs text-slate-400">
              Configura qué pasos ejecuta ONIRIA por defecto al recibir un nuevo sueño.
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-300">Nivel predeterminado de procesamiento</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'quick_record', label: 'Solo archivo local' },
                  { id: 'smart_processing', label: 'Procesamiento IA' },
                  { id: 'full_production', label: 'Procesar + 2D' },
                ] as Array<{ id: AutomationTier; label: string }>
              ).map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => updateAutomation({ defaultTier: tier.id })}
                  className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                    automation.defaultTier === tier.id
                      ? 'border-violet-400/70 bg-violet-600/25 text-white'
                      : 'border-slate-800 bg-[#06070d]/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center justify-between gap-3 text-xs text-slate-200">
                <span>Corregir ortografía y redacción conservando el relato original</span>
                <input
                  type="checkbox"
                  checked={automation.autoCorrect}
                  onChange={(e) => updateAutomation({ autoCorrect: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-slate-200">
                <span>Extraer entidades (personajes, lugares, objetos) automáticamente</span>
                <input
                  type="checkbox"
                  checked={automation.autoExtractEntities}
                  onChange={(e) => updateAutomation({ autoExtractEntities: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-slate-200">
                <span>Detectar conexiones con sueños anteriores</span>
                <input
                  type="checkbox"
                  checked={automation.autoDetectConnections}
                  onChange={(e) => updateAutomation({ autoDetectConnections: e.target.checked })}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-xs text-slate-200">
                <span>Permitir lecturas interpretativas opcionales (nunca diagnósticas)</span>
                <input
                  type="checkbox"
                  checked={automation.showOptionalInterpretations}
                  onChange={(e) =>
                    updateAutomation({ showOptionalInterpretations: e.target.checked })
                  }
                  className="h-4 w-4 accent-violet-500"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="dreamer-name-pref" className="block text-xs font-medium text-slate-300">
                Nombre del soñador / protagonista en guiones (opcional)
              </label>
              <input
                id="dreamer-name-pref"
                type="text"
                value={automation.defaultDreamerName ?? ''}
                onChange={(e) => updateAutomation({ defaultDreamerName: e.target.value })}
                placeholder="Ej. Fer"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-700/80 bg-[#06070d] px-3.5 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-300">Categorías personalizadas</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategoryInput}
                  onChange={(e) => setNewCategoryInput(e.target.value)}
                  placeholder="Añadir categoría propia…"
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newCategoryInput.trim();
                    if (!clean) return;
                    const existing = automation.customCategories ?? [];
                    if (!existing.includes(clean)) {
                      updateAutomation({ customCategories: [...existing, clean] });
                    }
                    setNewCategoryInput('');
                  }}
                  className="min-h-[40px] rounded-xl bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  Añadir
                </button>
              </div>
              {(automation.customCategories ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(automation.customCategories ?? []).map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      {cat}
                      <button
                        type="button"
                        aria-label={`Quitar categoría ${cat}`}
                        onClick={() =>
                          updateAutomation({
                            customCategories: (automation.customCategories ?? []).filter(
                              (c) => c !== cat
                            ),
                          })
                        }
                        className="text-slate-400 hover:text-rose-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PWA Installation (iPhone / Safari & Desktop) + Complete Data Wipe */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-700/35 oniria-glass p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-violet-300" aria-hidden="true" />
            <h2 className="font-editorial text-2xl font-semibold text-white">
              App instalable (PWA / iPhone)
            </h2>
          </div>

          {isInstalled ? (
            <p className="text-xs text-emerald-300">
              ONIRIA está ejecutándose en modo standalone como aplicación instalada.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-400">
                Instala ONIRIA en tu pantalla de inicio para pantalla completa sin barras del
                navegador, áreas seguras del iPhone y acceso local sin conexión.
              </p>
              <div className="flex flex-wrap gap-2.5">
                {isInstallable && (
                  <button
                    type="button"
                    onClick={install}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Instalar ONIRIA
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowIOSGuide((s) => !s)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#06070d]/80 px-4 text-xs font-medium text-slate-200 hover:border-violet-400"
                >
                  {isIOS ? 'Cómo instalar en Safari (iPhone)' : 'Guía para iPhone y Safari'}
                </button>
              </div>
              {showIOSGuide && (
                <ol className="list-decimal space-y-1.5 rounded-xl border border-slate-800 bg-[#06070d]/90 p-4 pl-8 text-xs text-slate-300">
                  <li>Abre ONIRIA en Safari desde tu iPhone o iPad.</li>
                  <li>Pulsa el botón <strong>Compartir</strong> en la barra inferior de Safari.</li>
                  <li>Elige <strong>Agregar a pantalla de inicio</strong> y confirma con <strong>Agregar</strong>.</li>
                  <li>Abre el icono de ONIRIA: en vertical usarás Dream Journal y al girar en horizontal pasarás a Dream Studio.</li>
                </ol>
              )}
            </div>
          )}
        </div>

        {/* Complete Data Wipe */}
        <div className="rounded-2xl border border-rose-500/25 oniria-glass p-5 space-y-4">
          <h2 className="font-editorial text-2xl font-semibold text-rose-200">
            Eliminación completa de datos
          </h2>
          <p className="text-xs leading-relaxed text-slate-400">
            Borra permanentemente todos los sueños, fichas, fotografías, guiones, narraciones y
            escenas 3D en IndexedDB. Exporta primero un respaldo JSON si deseas conservar una copia.
          </p>
          {confirmWipe ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleWipeAll}
                className="min-h-[44px] rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Confirmar borrado total irreversible
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="min-h-[44px] rounded-xl border border-slate-700 px-4 text-xs text-slate-300"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 text-xs font-semibold text-rose-200 hover:bg-rose-900/40"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Eliminar todos los datos locales
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
