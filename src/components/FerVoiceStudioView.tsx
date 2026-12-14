import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  BookA,
  Download,
  HardDrive,
  Loader2,
  Mic,
  Package,
  Play,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import type { MemoryItem, VoiceIdentityProfile } from '../types/oniria';
import { ferNeuralVoiceEngine, type EngineStatus } from '../engineVoice/core/ferNeuralVoiceEngine';
import type { FerVoicePackManifest, PerformanceStyle, VitsInferenceParams } from '../engineVoice/core/types';
import { PERFORMANCE_PRESETS, getPerformancePreset } from '../engineVoice/prosody/performance';
import type { IdentityAvailability } from '../engineVoice/voices/identityCatalog';
import { voiceStore, type CachedAudio, type StoredPack } from '../engineVoice/cache/voiceStore';
import type { SpanishDialect } from '../engineVoice/normalization/spanishNormalizer';
import {
  FER_RECORDING_PROMPTS,
  RECOMMENDED_MINUTES,
  buildDatasetZip,
  type DatasetConsent,
} from '../engineVoice/training/datasetExport';
import { DATASET_SAMPLE_RATE, recordingToMonoWav } from '../engineVoice/training/recordingTools';
import { getGlobalLexicon, setGlobalLexicon, type PronunciationEntry } from '../utils/voiceEngine';
import { normalizeVoiceProfile } from '../utils/voiceCatalog';
import type { FerVoiceProfileRecord } from '../utils/ferVoiceBackupSchema';

interface FerVoiceStudioViewProps {
  memories: MemoryItem[];
  onSaveMemory: (memory: MemoryItem) => Promise<void>;
}

type StudioTab = 'voces' | 'probar' | 'perfiles' | 'pronunciacion' | 'propia';


interface DatasetClipRecord {
  id: string;
  prompt: string;
  wav: Blob;
  durationSec: number;
  createdAt: string;
}

interface OwnVoiceDataset {
  consent: DatasetConsent | null;
  dialect: SpanishDialect;
  clips: DatasetClipRecord[];
}

const DATASET_KEY = 'own-voice-dataset';

const DIALECTS: Array<{ id: SpanishDialect; label: string }> = [
  { id: 'es_MX', label: 'México' },
  { id: 'es_MX_michoacan', label: 'Michoacán' },
  { id: 'es_AR', label: 'Argentina (rioplatense)' },
  { id: 'es_CO', label: 'Colombia' },
  { id: 'es_419', label: 'Latinoamérica neutro' },
];

const SAMPLE_TEXT =
  'Anoche soñé que caminaba por Pátzcuaro a las 11:45 p. m. ¿Te acuerdas del faro? ¡Qué chingón se veía con la neblina! Tenía $1,250 pesos en la bolsa y el 2 de noviembre de 2026 en la mente.';

const fmtMB = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

interface TestResult {
  url: string;
  wav: Blob;
  identityName: string;
  duration: number;
  inferenceMs: number;
  fromCache: boolean;
  inference: VitsInferenceParams;
  post: { gain: number; pitchSemitones: number; whisper: number };
}

interface VoiceControls {
  identityId: string;
  style: PerformanceStyle;
  speed: number;
  dialect: SpanishDialect;
  pitchSemitones: number;
  gain: number;
  whisper: number;
  useCustomInference: boolean;
  inference: VitsInferenceParams;
  sentenceSilence: number;
}

const defaultControls = (identityId = 'mateo'): VoiceControls => ({
  identityId,
  style: 'conversacion',
  speed: 1,
  dialect: 'es_MX',
  pitchSemitones: 0,
  gain: 1,
  whisper: 0,
  useCustomInference: false,
  inference: { lengthScale: 1, noiseScale: 0.667, noiseW: 0.8 },
  sentenceSilence: 0.3,
});

export const FerVoiceStudioView: React.FC<FerVoiceStudioViewProps> = ({ memories, onSaveMemory }) => {
  const [tab, setTab] = useState<StudioTab>('voces');
  const [packs, setPacks] = useState<StoredPack[]>([]);
  const [identities, setIdentities] = useState<IdentityAvailability[]>([]);
  const [serverPacks, setServerPacks] = useState<Array<{ file: string; url: string; bytes: number }> | null>(null);
  const [installing, setInstalling] = useState<string | null>(null);
  const [installPct, setInstallPct] = useState<number>(0);
  const [pendingFile, setPendingFile] = useState<{ file: File; manifest: FerVoicePackManifest } | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>(ferNeuralVoiceEngine.getStatus());
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [cacheInfo, setCacheInfo] = useState<{ count: number; bytes: number }>({ count: 0, bytes: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Test & compare
  const [text, setText] = useState(SAMPLE_TEXT);
  const [controlsA, setControlsA] = useState<VoiceControls>(defaultControls('mateo'));
  const [controlsB, setControlsB] = useState<VoiceControls>(defaultControls('elena'));
  const [compareMode, setCompareMode] = useState(false);
  const [resultA, setResultA] = useState<TestResult | null>(null);
  const [resultB, setResultB] = useState<TestResult | null>(null);
  const [synthBusy, setSynthBusy] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Profiles
  const [profiles, setProfiles] = useState<FerVoiceProfileRecord[]>([]);
  const [profileName, setProfileName] = useState('');
  const [assignTarget, setAssignTarget] = useState<Record<string, string>>({});

  // Lexicon
  const [lexicon, setLexicon] = useState<PronunciationEntry[]>([]);
  const [newWord, setNewWord] = useState('');
  const [newRespelling, setNewRespelling] = useState('');

  // Own voice dataset
  const [dataset, setDataset] = useState<OwnVoiceDataset>({ consent: null, dialect: 'es_MX', clips: [] });
  const [consentDraft, setConsentDraft] = useState({ speakerName: '', own: false, synthetic: false, note: '' });
  const [promptIndex, setPromptIndex] = useState(0);
  const [customPrompt, setCustomPrompt] = useState('');
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const characters = useMemo(
    () => memories.filter((m) => m.category === 'personas' || m.category === 'entidades' || m.category === 'animales'),
    [memories]
  );

  const refresh = async () => {
    const [p, ids, st, audio] = await Promise.all([
      ferNeuralVoiceEngine.listInstalledPacks(),
      ferNeuralVoiceEngine.listIdentities(),
      ferNeuralVoiceEngine.storageEstimate().catch(() => null),
      ferNeuralVoiceEngine.listCachedAudio(),
    ]);
    setPacks(p);
    setIdentities(ids);
    setStorage(st);
    setCacheInfo({ count: audio.length, bytes: audio.reduce((n: number, a: CachedAudio) => n + (a.bytes ?? 0), 0) });
  };

  useEffect(() => {
    void refresh();
    const unsub = ferNeuralVoiceEngine.subscribe(setEngineStatus);
    // Same-origin list of packs hosted next to the app (never a third-party server).
    // Relative to the app's base path, so it also works under a subfolder (GitHub Pages).
    const voicesIndex = new URL(`${import.meta.env.BASE_URL}voices/index.json`, window.location.href);
    fetch(voicesIndex.href, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) =>
        setServerPacks(
          j && Array.isArray(j.packs)
            ? j.packs.map((p: { url: string }) => ({ ...p, url: new URL(p.url, voicesIndex).href }))
            : []
        )
      )
      .catch(() => setServerPacks([]));
    void voiceStore
      .listProfiles<FerVoiceProfileRecord>()
      .then((list) => setProfiles(list.filter((x) => x.kind === 'fer-voice-profile')))
      .catch(() => undefined);
    void getGlobalLexicon().then(setLexicon);
    void voiceStore
      .getKv<OwnVoiceDataset>(DATASET_KEY)
      .then((d) => {
        if (d) setDataset(d);
      })
      .catch(() => undefined);
    return () => {
      unsub();
      abortRef.current?.abort();
    };
  }, []);

  const installedIds = new Set(packs.map((p) => p.id));
  // Packs published next to the app (dev server voice-packs/ or GitHub Pages voices/), by pack id.
  const serverPackFor = (packId: string | null) =>
    packId ? (serverPacks?.find((sp) => sp.file === `${packId}.ferVoice`) ?? null) : null;
  const identityNameForPack = (packId: string) =>
    identities.find((x) => x.identity.basePackId === packId)?.identity.name ?? null;

  // ---------- install ----------
  const installFromServer = async (url: string) => {
    setError(null);
    setInstalling(url);
    setInstallPct(0);
    try {
      const pack = await ferNeuralVoiceEngine.installPackFromSameOrigin(url, (loaded, total) =>
        setInstallPct(total ? Math.round((loaded / total) * 100) : 0)
      );
      setNotice(`Voz «${pack.manifest.name}» instalada y verificada (${fmtMB(pack.totalBytes)}). Funciona sin internet.`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo instalar el paquete.');
    } finally {
      setInstalling(null);
    }
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      // Only the header is read here; nothing is executed.
      const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
      const manifest = ferNeuralVoiceEngine.previewPack(head);
      setPendingFile({ file, manifest });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'El archivo no es un paquete .ferVoice válido.');
    }
  };

  const confirmInstallFile = async () => {
    if (!pendingFile) return;
    setInstalling(pendingFile.file.name);
    setError(null);
    try {
      const pack = await ferNeuralVoiceEngine.installPackFromFile(pendingFile.file);
      setNotice(`Voz «${pack.manifest.name}» instalada y verificada (sumas SHA-256 correctas).`);
      setPendingFile(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo instalar el paquete.');
    } finally {
      setInstalling(null);
    }
  };

  const uninstall = async (id: string) => {
    if (!window.confirm('¿Desinstalar esta voz? Podrás volver a instalarla desde su archivo .ferVoice.')) return;
    await ferNeuralVoiceEngine.uninstallPack(id);
    setNotice('Voz desinstalada de este dispositivo.');
    await refresh();
  };

  // ---------- synthesis ----------
  const runSynthesis = async (c: VoiceControls, signal: AbortSignal): Promise<TestResult> => {
    const identity = identities.find((x) => x.identity.id === c.identityId);
    if (!identity?.identity.basePackId) throw new Error('Esa identidad todavía no tiene modelo neuronal.');
    if (!identity.available) throw new Error(`Instala primero la voz ${identity.identity.name}.`);
    const lex = await getGlobalLexicon();
    const out = await ferNeuralVoiceEngine.synthesize(
      identity.identity.basePackId,
      {
        text,
        voiceId: identity.identity.basePackId,
        dialect: c.dialect,
        speed: c.speed,
        style: c.style,
        sentenceSilence: c.sentenceSilence,
        inference: c.useCustomInference ? c.inference : undefined,
        post: { pitchSemitones: c.pitchSemitones, gain: c.gain, whisper: c.whisper },
        lexicon: lex.length ? lex : undefined,
      },
      { signal }
    );
    return {
      url: out.url,
      wav: out.wav,
      identityName: identity.identity.name,
      duration: out.duration,
      inferenceMs: out.inferenceMs,
      fromCache: out.fromCache,
      inference: out.inference,
      post: out.post,
    };
  };

  const handleGenerate = async () => {
    if (!text.trim()) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setError(null);
    try {
      setSynthBusy('A');
      if (resultA) URL.revokeObjectURL(resultA.url);
      const a = await runSynthesis(controlsA, ctrl.signal);
      setResultA(a);
      if (compareMode) {
        setSynthBusy('B');
        if (resultB) URL.revokeObjectURL(resultB.url);
        setResultB(await runSynthesis(controlsB, ctrl.signal));
      }
      await refresh();
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError' && (err as Error)?.name !== 'SynthesisCancelledError') {
        setError(err instanceof Error ? err.message : 'No se pudo generar la voz.');
      }
    } finally {
      setSynthBusy(null);
    }
  };

  const downloadWav = (r: TestResult, label: string) => {
    const a = document.createElement('a');
    a.href = r.url;
    a.download = `fer-${label.toLowerCase()}-${Date.now()}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // ---------- profiles ----------
  const saveProfile = async (c: VoiceControls) => {
    const name = profileName.trim() || `${identities.find((x) => x.identity.id === c.identityId)?.identity.name ?? 'Voz'} · ${getPerformancePreset(c.style).label}`;
    const now = new Date().toISOString();
    const rec: FerVoiceProfileRecord = {
      id: uid(),
      kind: 'fer-voice-profile',
      name,
      identityId: c.identityId,
      style: c.style,
      speed: c.speed,
      dialect: c.dialect,
      pitchSemitones: c.pitchSemitones,
      gain: c.gain,
      whisper: c.whisper,
      inference: c.useCustomInference ? c.inference : undefined,
      sentenceSilence: c.sentenceSilence,
      createdAt: now,
      updatedAt: now,
    };
    await voiceStore.putProfile(rec);
    setProfiles((prev) => [...prev, rec]);
    setProfileName('');
    setNotice(`Perfil «${name}» guardado en este dispositivo.`);
  };

  const deleteProfile = async (id: string) => {
    await voiceStore.deleteProfile(id);
    setProfiles((prev) => prev.filter((p) => p.id !== id));
  };

  const loadProfile = (p: FerVoiceProfileRecord) => {
    setControlsA({
      identityId: p.identityId,
      style: p.style,
      speed: p.speed,
      dialect: p.dialect,
      pitchSemitones: p.pitchSemitones,
      gain: p.gain,
      whisper: p.whisper,
      useCustomInference: Boolean(p.inference),
      inference: { lengthScale: 1, noiseScale: 0.667, noiseW: 0.8, ...(p.inference ?? {}) },
      sentenceSilence: p.sentenceSilence ?? 0.3,
    });
    setTab('probar');
  };

  const assignProfile = async (p: FerVoiceProfileRecord) => {
    const memId = assignTarget[p.id];
    const mem = memories.find((m) => m.id === memId);
    if (!mem) return;
    const base = normalizeVoiceProfile(mem.voiceIdentity);
    const updated: VoiceIdentityProfile = {
      ...base,
      engine: 'fer_neural',
      ferVoiceId: p.identityId,
      ferStyle: p.style,
      rate: p.speed,
      pitch: Math.round(Math.pow(2, p.pitchSemitones / 12) * 100) / 100,
      dialect: p.dialect,
      ferInference: p.inference,
      ferProfileName: p.name,
    };
    await onSaveMemory({ ...mem, voiceIdentity: updated, updatedAt: new Date().toISOString() });
    setNotice(`Perfil «${p.name}» asignado a ${mem.name}. Se usará en 2D, 3D y diálogos.`);
  };

  // ---------- lexicon ----------
  const addLexiconEntry = async () => {
    if (!newWord.trim() || !newRespelling.trim()) return;
    const next = [...lexicon.filter((e) => e.word.toLowerCase() !== newWord.trim().toLowerCase()), { word: newWord.trim(), respelling: newRespelling.trim() }];
    await setGlobalLexicon(next);
    setLexicon(await getGlobalLexicon());
    setNewWord('');
    setNewRespelling('');
  };

  const removeLexiconEntry = async (word: string) => {
    await setGlobalLexicon(lexicon.filter((e) => e.word !== word));
    setLexicon(await getGlobalLexicon());
  };

  // ---------- own voice dataset ----------
  const saveDataset = async (next: OwnVoiceDataset) => {
    setDataset(next);
    await voiceStore.putKv(DATASET_KEY, next);
  };

  const acceptConsent = async () => {
    if (!consentDraft.speakerName.trim() || !consentDraft.own || !consentDraft.synthetic) {
      setError('Completa el consentimiento: nombre, voz propia o autorizada y uso sintético entendido.');
      return;
    }
    setError(null);
    await saveDataset({
      ...dataset,
      consent: {
        speakerName: consentDraft.speakerName.trim(),
        isOwnVoiceOrAuthorized: true,
        understandsSyntheticUse: true,
        authorizationNote: consentDraft.note.trim() || undefined,
        acceptedAt: new Date().toISOString(),
      },
    });
  };

  const currentPrompt = customPrompt.trim() || FER_RECORDING_PROMPTS[promptIndex % FER_RECORDING_PROMPTS.length];

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador no permite grabar audio aquí.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      const promptAtStart = currentPrompt;
      rec.ondataavailable = (ev) => ev.data.size > 0 && chunks.push(ev.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        try {
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/mp4' });
          const { wav, durationSec, peak } = await recordingToMonoWav(blob, DATASET_SAMPLE_RATE);
          if (durationSec < 0.6) throw new Error('La grabación es demasiado corta.');
          const clip: DatasetClipRecord = {
            id: uid(),
            prompt: promptAtStart,
            wav: new Blob([wav as unknown as BlobPart], { type: 'audio/wav' }),
            durationSec,
            createdAt: new Date().toISOString(),
          };
          await saveDataset({ ...dataset, clips: [...dataset.clips, clip] });
          setNotice(
            peak > 0.98
              ? 'Grabación guardada, pero parece saturada: aléjate un poco del micrófono.'
              : 'Grabación guardada en tu dispositivo.'
          );
          setCustomPrompt('');
          setPromptIndex((i) => i + 1);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'No se pudo procesar la grabación.');
        }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
      setError(null);
    } catch {
      setError('No se pudo acceder al micrófono.');
    }
  };

  const exportDataset = async () => {
    try {
      const clips = await Promise.all(
        dataset.clips.map(async (c) => ({
          id: c.id,
          text: c.prompt,
          wav: new Uint8Array(await c.wav.arrayBuffer()),
          durationSec: c.durationSec,
        }))
      );
      const { zip, manifest } = buildDatasetZip({
        clips,
        consent: dataset.consent as DatasetConsent,
        dialect: dataset.dialect,
        sampleRate: DATASET_SAMPLE_RATE,
      });
      const url = URL.createObjectURL(new Blob([zip as unknown as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `fer-voice-dataset-${manifest.speaker.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setNotice(`Dataset exportado: ${manifest.clipCount} clips, ${(manifest.totalSeconds / 60).toFixed(1)} min.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo exportar el dataset.');
    }
  };

  const datasetMinutes = dataset.clips.reduce((n, c) => n + c.durationSec, 0) / 60;

  // ---------- render helpers ----------
  const tabBtn = (id: StudioTab, label: string, Icon: React.FC<{ className?: string }>) => (
    <button
      key={id}
      type="button"
      onClick={() => setTab(id)}
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
        tab === id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
      }`}
    >
      <Icon className="h-3.5 w-3.5" /> {label}
    </button>
  );

  // Render functions (not inner components) so sliders and audio players keep their state.
  const renderControls = (c: VoiceControls, set: (c: VoiceControls) => void, label: string) => {
    const preset = getPerformancePreset(c.style);
    return (
      <div className="space-y-3 rounded-xl border border-slate-800 bg-[#06070d] p-3">
        <p className="text-xs font-semibold text-slate-200">{label}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-[11px] text-slate-300">
            Identidad
            <select
              value={c.identityId}
              onChange={(e) => set({ ...c, identityId: e.target.value, dialect: identities.find((x) => x.identity.id === e.target.value)?.identity.dialect ?? c.dialect })}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#0b1020] px-2 text-xs text-white"
            >
              {identities.map((x) => (
                <option key={x.identity.id} value={x.identity.id} disabled={!x.available}>
                  {x.identity.name} {x.available ? '' : x.identity.basePackId ? '(no instalada)' : '(pendiente)'}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-slate-300">
            Normalización
            <select
              value={c.dialect}
              onChange={(e) => set({ ...c, dialect: e.target.value as SpanishDialect })}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#0b1020] px-2 text-xs text-white"
            >
              {DIALECTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-slate-300 sm:col-span-2">
            Dirección vocal
            <select
              value={c.style}
              onChange={(e) => {
                const st = e.target.value as PerformanceStyle;
                set({ ...c, style: st, sentenceSilence: getPerformancePreset(st).sentenceSilence, gain: getPerformancePreset(st).post.gain ?? 1, whisper: getPerformancePreset(st).post.whisper ?? 0 });
              }}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#0b1020] px-2 text-xs text-white"
            >
              {PERFORMANCE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[10px] text-slate-500">
              {preset.support === 'prosodia_real'
                ? 'Usa solo parámetros reales del modelo. '
                : preset.support === 'prosodia_y_efecto'
                  ? 'Parámetros del modelo + efecto posterior. '
                  : 'Aproximación limitada. '}
              {preset.limitation}
            </span>
          </label>
        </div>

        <fieldset className="space-y-2 rounded-lg border border-emerald-500/20 p-2">
          <legend className="px-1 text-[10px] font-semibold text-emerald-300">Parámetros de inferencia (modelo neuronal)</legend>
          <label className="block text-[11px] text-slate-300">
            Velocidad {c.speed.toFixed(2)}x
            <input type="range" min={0.5} max={2} step={0.05} value={c.speed} onChange={(e) => set({ ...c, speed: Number(e.target.value) })} className="w-full accent-emerald-500" />
          </label>
          <label className="block text-[11px] text-slate-300">
            Pausa entre frases {c.sentenceSilence.toFixed(2)} s
            <input type="range" min={0} max={1.5} step={0.05} value={c.sentenceSilence} onChange={(e) => set({ ...c, sentenceSilence: Number(e.target.value) })} className="w-full accent-emerald-500" />
          </label>
          <label className="flex items-center gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={c.useCustomInference} onChange={(e) => set({ ...c, useCustomInference: e.target.checked })} className="accent-emerald-500" />
            Ajuste fino (length / noise / noise_w)
          </label>
          {c.useCustomInference && (
            <div className="grid grid-cols-3 gap-2">
              {(['lengthScale', 'noiseScale', 'noiseW'] as const).map((k) => (
                <label key={k} className="text-[10px] text-slate-400">
                  {k === 'lengthScale' ? 'Duración' : k === 'noiseScale' ? 'Expresividad' : 'Variación rítmica'} {c.inference[k].toFixed(2)}
                  <input
                    type="range"
                    min={k === 'lengthScale' ? 0.5 : 0}
                    max={k === 'lengthScale' ? 2 : 1.2}
                    step={0.01}
                    value={c.inference[k]}
                    onChange={(e) => set({ ...c, inference: { ...c.inference, [k]: Number(e.target.value) } })}
                    className="w-full accent-emerald-500"
                  />
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-2 rounded-lg border border-amber-500/20 p-2">
          <legend className="px-1 text-[10px] font-semibold text-amber-300">Efectos posteriores (se aplican al audio, no cambian la voz)</legend>
          <label className="block text-[11px] text-slate-300">
            Tono {c.pitchSemitones > 0 ? '+' : ''}
            {c.pitchSemitones} semitonos
            <input type="range" min={-6} max={6} step={0.5} value={c.pitchSemitones} onChange={(e) => set({ ...c, pitchSemitones: Number(e.target.value) })} className="w-full accent-amber-500" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-slate-300">
              Intensidad (ganancia) {c.gain.toFixed(2)}
              <input type="range" min={0.2} max={1.6} step={0.05} value={c.gain} onChange={(e) => set({ ...c, gain: Number(e.target.value) })} className="w-full accent-amber-500" />
            </label>
            <label className="text-[11px] text-slate-300">
              Susurro {c.whisper.toFixed(2)}
              <input type="range" min={0} max={1} step={0.05} value={c.whisper} onChange={(e) => set({ ...c, whisper: Number(e.target.value) })} className="w-full accent-amber-500" />
            </label>
          </div>
          <p className="text-[10px] text-slate-500">Cambiar el tono no crea otra identidad: es la misma voz transpuesta.</p>
        </fieldset>
      </div>
    );
  };

  const renderResult = (r: TestResult, label: string) => (
    <div className="space-y-2 rounded-xl border border-violet-500/30 bg-violet-950/10 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-violet-100">
          {label}: {r.identityName}
        </p>
        <button type="button" onClick={() => downloadWav(r, r.identityName)} className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-violet-400/40 px-2 text-[11px] text-violet-100">
          <Download className="h-3.5 w-3.5" /> WAV
        </button>
      </div>
      <audio controls src={r.url} className="h-9 w-full" />
      <p className="font-mono text-[10px] text-slate-400">
        Inferencia neuronal real · {r.duration.toFixed(1)} s de audio ·{' '}
        {r.fromCache ? 'desde caché local' : `${(r.inferenceMs / 1000).toFixed(2)} s de cálculo (RTF ${(r.inferenceMs / 1000 / Math.max(0.01, r.duration)).toFixed(2)})`}
        {' · '}length {r.inference.lengthScale.toFixed(2)} · noise {r.inference.noiseScale.toFixed(2)} · noise_w {r.inference.noiseW.toFixed(2)} · tono {r.post.pitchSemitones} st
      </p>
    </div>
  );

  return (
    <div className="space-y-5 pb-10">
      <header className="flex flex-col gap-2 border-b border-slate-800/80 pb-4">
        <h1 className="font-editorial text-4xl font-semibold text-white">FER Voice Studio</h1>
        <p className="text-sm text-slate-400">
          Voces neuronales que se generan en tu dispositivo con el FER Neural Voice Engine (Piper/VITS en ONNX/WASM).
          Sin servicios externos: una vez instaladas, funcionan sin internet.
        </p>
        <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
          <span className="rounded-full border border-slate-700 px-2.5 py-1">
            Motor: {ferNeuralVoiceEngine.isSupported() ? 'compatible' : 'no compatible con este navegador'}
          </span>
          <span className="rounded-full border border-slate-700 px-2.5 py-1">
            Modelo en memoria: {engineStatus.loadedPackId ?? 'ninguno'}
            {engineStatus.lastLoadMs ? ` (carga ${(engineStatus.lastLoadMs / 1000).toFixed(1)} s)` : ''}
          </span>
          {storage && (
            <span className="rounded-full border border-slate-700 px-2.5 py-1">
              Almacenamiento: {fmtMB(storage.usage)} de {fmtMB(storage.quota)} {storage.persisted ? '· persistente' : '· no persistente'}
            </span>
          )}
          {engineStatus.loadedPackId && (
            <button type="button" onClick={() => void ferNeuralVoiceEngine.unload()} className="rounded-full border border-slate-700 px-2.5 py-1 hover:text-white">
              Liberar memoria
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0b1020] p-1">
        {tabBtn('voces', 'Voces', Package)}
        {tabBtn('probar', 'Probar y comparar', Play)}
        {tabBtn('perfiles', 'Perfiles y personajes', UserRound)}
        {tabBtn('pronunciacion', 'Pronunciación', BookA)}
        {tabBtn('propia', 'Tu propia voz', Mic)}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {tab === 'voces' && packs.length === 0 && (
        <div className="rounded-2xl border border-violet-500/40 bg-violet-950/25 px-4 py-3 text-xs text-violet-100">
          <p className="font-semibold">Para empezar, instala una voz</p>
          {serverPacks && serverPacks.length > 0 ? (
            <p className="mt-1 text-violet-200/90">
              Toca <strong>Instalar</strong> en MATEO o ELENA aquí abajo. Se descarga una sola vez (unos 60 MB, mejor con
              Wi-Fi) y después habla sin internet.
            </p>
          ) : serverPacks ? (
            <p className="mt-1 text-violet-200/90">
              Esta copia de la app no publica voces: usa <strong>Elegir archivo .ferVoice</strong> (más abajo) con un paquete
              guardado en Archivos.
            </p>
          ) : (
            <p className="mt-1 text-violet-200/90">Buscando voces publicadas junto a la app…</p>
          )}
        </div>
      )}

      {tab === 'voces' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-4">
            <h2 className="text-sm font-semibold text-white">Identidades FER</h2>
            {identities.map((x) => (
              <div key={x.identity.id} className="rounded-xl border border-slate-800 bg-[#06070d] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-100">
                    {x.identity.name} <span className="text-[11px] font-normal text-slate-400">· {x.identity.accentLabel}</span>
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${
                      x.available
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : x.identity.basePackId
                          ? 'bg-slate-700/40 text-slate-300'
                          : 'bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {x.available ? 'Disponible' : x.identity.basePackId ? 'No instalada' : 'Pendiente'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{x.identity.description}</p>
                {(() => {
                  if (x.available) return null;
                  const sp = serverPackFor(x.identity.basePackId);
                  if (!sp) {
                    return (
                      <p className="mt-1 text-[10px] text-slate-500">
                        {x.identity.basePackId && serverPacks
                          ? `No se publica junto a la app: instálala con «Elegir archivo .ferVoice» (${x.identity.basePackId}.ferVoice).`
                          : x.reason}
                      </p>
                    );
                  }
                  return (
                    <button
                      type="button"
                      disabled={Boolean(installing)}
                      onClick={() => void installFromServer(sp.url)}
                      aria-label={`Instalar la voz ${x.identity.name}`}
                      className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {installing === sp.url ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Descargando… {installPct}%
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" /> Instalar · {fmtMB(sp.bytes)}
                        </>
                      )}
                    </button>
                  );
                })()}
              </div>
            ))}
          </section>

          <section className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <HardDrive className="h-4 w-4 text-violet-300" /> Paquetes instalados ({packs.length})
              </h2>
              {packs.length === 0 && <p className="text-xs text-slate-500">Aún no hay voces instaladas en este dispositivo.</p>}
              {packs.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-800 bg-[#06070d] p-3 text-[11px] text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-100">{p.manifest.name}</p>
                    <button type="button" aria-label={`Desinstalar ${p.manifest.name}`} onClick={() => void uninstall(p.id)} className="p-2 text-slate-500 hover:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p>
                    {fmtMB(p.totalBytes)} · {p.manifest.sampleRate} Hz · calidad {p.manifest.quality} · {p.manifest.architecture}
                  </p>
                  <p className="text-slate-500">
                    Modelo: {p.manifest.license.model} · datos: {p.manifest.license.dataset} · {p.manifest.provenance.sourceModel}
                  </p>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                <span>
                  Caché de audio: {cacheInfo.count} clips · {fmtMB(cacheInfo.bytes)}
                </span>
                {cacheInfo.count > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await ferNeuralVoiceEngine.clearAudioCache();
                      await refresh();
                    }}
                    className="rounded-lg border border-slate-700 px-2 py-1 hover:text-white"
                  >
                    Vaciar caché
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Upload className="h-4 w-4 text-violet-300" /> Instalar voces
              </h2>
              <p className="text-[11px] text-slate-400">
                Los paquetes .ferVoice contienen solo datos (modelo ONNX, configuración, licencia). Se verifican con SHA-256 y
                nunca se ejecuta código incluido en ellos. Instálalos con Wi-Fi: después funcionan sin conexión.
              </p>
              {serverPacks === null && <p className="text-[11px] text-slate-500">Buscando paquetes publicados junto a la app…</p>}
              {serverPacks && serverPacks.length === 0 && (
                <p className="text-[11px] text-slate-500">
                  Este servidor no publica paquetes. Puedes instalar un archivo .ferVoice desde Archivos.
                </p>
              )}
              {serverPacks?.map((sp) => {
                const id = sp.file.replace(/\.ferVoice$/, '');
                const installed = installedIds.has(id);
                return (
                  <div key={sp.file} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06070d] p-2.5 text-[11px]">
                    <span className="truncate text-slate-200">
                      {identityNameForPack(id) ? `${identityNameForPack(id)} · ` : ''}
                      {id} · {fmtMB(sp.bytes)}
                      {sp.bytes > 90 * 1024 * 1024 ? ' · pesado (experimental en iPhone)' : ''}
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(installing) || installed}
                      onClick={() => void installFromServer(sp.url)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-violet-400/40 px-2.5 text-violet-100 disabled:opacity-40"
                    >
                      {installing === sp.url ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> {installPct}%
                        </>
                      ) : installed ? (
                        'Instalada'
                      ) : (
                        'Instalar'
                      )}
                    </button>
                  </div>
                );
              })}
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-slate-700 px-3 text-xs text-slate-200 hover:border-violet-400">
                <Package className="h-4 w-4" /> Elegir archivo .ferVoice
                <input type="file" accept=".ferVoice,application/octet-stream" className="hidden" onChange={(e) => void onPickFile(e)} />
              </label>
              {pendingFile && (
                <div className="space-y-2 rounded-xl border border-violet-500/40 bg-violet-950/20 p-3 text-[11px] text-slate-200">
                  <p className="text-xs font-semibold">{pendingFile.manifest.name}</p>
                  <p>{pendingFile.manifest.description}</p>
                  <p>
                    {fmtMB(pendingFile.file.size)} · {pendingFile.manifest.accentLabel} · {pendingFile.manifest.sampleRate} Hz
                  </p>
                  <p>
                    Licencia del modelo: <strong>{pendingFile.manifest.license.model}</strong> · datos: {pendingFile.manifest.license.dataset}
                  </p>
                  <p className="text-slate-400">{pendingFile.manifest.license.attribution}
                  </p>
                  <p className="text-slate-400">
                    Origen: {pendingFile.manifest.provenance.sourceModel} · entrenado por {pendingFile.manifest.provenance.trainedBy}
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void confirmInstallFile()} disabled={Boolean(installing)} className="min-h-[36px] rounded-lg bg-violet-600 px-3 font-semibold text-white disabled:opacity-40">
                      {installing ? 'Verificando…' : 'Verificar e instalar'}
                    </button>
                    <button type="button" onClick={() => setPendingFile(null)} className="min-h-[36px] rounded-lg border border-slate-700 px-3">
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'probar' && (
        <section className="space-y-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={3000}
            aria-label="Texto de prueba"
            className="w-full rounded-xl border border-slate-800 bg-[#06070d] p-4 text-sm text-slate-100"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={compareMode} onChange={(e) => setCompareMode(e.target.checked)} className="accent-violet-500" />
            Comparar dos voces o configuraciones (A/B)
          </label>
          <div className={`grid gap-4 ${compareMode ? 'lg:grid-cols-2' : ''}`}>
            <div className="space-y-3">
              {renderControls(controlsA, setControlsA, 'Voz A')}
              {resultA && renderResult(resultA, 'A')}
            </div>
            {compareMode && (
              <div className="space-y-3">
                {renderControls(controlsB, setControlsB, 'Voz B')}
                {resultB && renderResult(resultB, 'B')}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={Boolean(synthBusy) || !text.trim()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white disabled:opacity-40"
            >
              {synthBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <AudioLines className="h-4 w-4" />}
              {synthBusy ? `Generando ${synthBusy}…` : compareMode ? 'Generar A y B' : 'Generar voz'}
            </button>
            {synthBusy && (
              <button type="button" onClick={() => abortRef.current?.abort()} className="min-h-[44px] rounded-xl border border-slate-700 px-3 text-xs text-slate-300">
                Cancelar
              </button>
            )}
            <input
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Nombre del perfil (opcional)"
              className="min-h-[44px] flex-1 rounded-xl border border-slate-800 bg-[#06070d] px-3 text-xs text-slate-200"
            />
            <button type="button" onClick={() => void saveProfile(controlsA)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-400/40 px-3 text-xs text-emerald-100">
              <Save className="h-4 w-4" /> Guardar perfil A
            </button>
          </div>
        </section>
      )}

      {tab === 'perfiles' && (
        <section className="space-y-3">
          {profiles.length === 0 && (
            <p className="text-xs text-slate-500">Guarda un perfil desde «Probar y comparar» para asignarlo a tus personajes.</p>
          )}
          {profiles.map((p) => (
            <div key={p.id} className="space-y-2 rounded-xl border border-slate-800 bg-[#0b1020] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-100">{p.name}</p>
                <div className="flex gap-1">
                  <button type="button" onClick={() => loadProfile(p)} className="min-h-[34px] rounded-lg border border-slate-700 px-2 text-[11px] text-slate-200">
                    Editar / probar
                  </button>
                  <button type="button" aria-label={`Eliminar perfil ${p.name}`} onClick={() => void deleteProfile(p.id)} className="p-2 text-slate-500 hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                {identities.find((x) => x.identity.id === p.identityId)?.identity.name ?? p.identityId} · {getPerformancePreset(p.style).label} · {p.speed.toFixed(2)}x ·
                tono {p.pitchSemitones} st · {DIALECTS.find((d) => d.id === p.dialect)?.label}
              </p>
              {characters.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={assignTarget[p.id] ?? ''}
                    onChange={(e) => setAssignTarget((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    className="min-h-[36px] rounded-lg border border-slate-700 bg-[#06070d] px-2 text-xs text-slate-200"
                  >
                    <option value="">Elegir personaje…</option>
                    {characters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.voiceIdentity?.ferProfileName ? ` (actual: ${m.voiceIdentity.ferProfileName})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!assignTarget[p.id]}
                    onClick={() => void assignProfile(p)}
                    className="min-h-[36px] rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Asignar voz
                  </button>
                </div>
              ) : (
                <p className="text-[10px] text-slate-500">Crea personajes en la Biblioteca para asignarles voces.</p>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === 'pronunciacion' && (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-4">
          <p className="text-xs text-slate-400">
            Enseña al motor cómo decir nombres propios, apodos o palabras locales. Escribe cómo suena en español (por ejemplo
            «Xóchitl» → «Sóchitl», «Haneul» → «Janéul»). Se aplica a todas las voces y no censura ninguna palabra.
          </p>
          <div className="flex flex-wrap gap-2">
            <input value={newWord} onChange={(e) => setNewWord(e.target.value)} placeholder="Palabra" className="min-h-[40px] flex-1 rounded-lg border border-slate-700 bg-[#06070d] px-3 text-xs text-white" />
            <input value={newRespelling} onChange={(e) => setNewRespelling(e.target.value)} placeholder="Se pronuncia como…" className="min-h-[40px] flex-1 rounded-lg border border-slate-700 bg-[#06070d] px-3 text-xs text-white" />
            <button type="button" onClick={() => void addLexiconEntry()} className="min-h-[40px] rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white">
              Añadir
            </button>
          </div>
          {lexicon.map((e) => (
            <div key={e.word} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#06070d] px-3 py-2 text-xs text-slate-200">
              <span>
                {e.word} → <strong>{e.respelling ?? e.ipa}</strong>
              </span>
              <button type="button" aria-label={`Quitar ${e.word}`} onClick={() => void removeLexiconEntry(e.word)} className="p-1 text-slate-500 hover:text-rose-300">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </section>
      )}

      {tab === 'propia' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/15 p-4 text-xs text-amber-100/90">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4" /> Crea el material para entrenar TU voz
            </p>
            <p className="mt-1">
              Aquí organizas grabaciones y las exportas en formato LJSpeech. El entrenamiento neuronal no se hace en Safari ni
              en el iPhone: necesita una computadora con GPU (ver VOICE_TRAINING_GUIDE.md). Solo graba tu propia voz o la de
              alguien que te autorizó por escrito. ONIRIA no clona voces de personas reales sin autorización.
            </p>
          </div>

          {!dataset.consent ? (
            <div className="space-y-2 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-4 text-xs text-slate-200">
              <p className="font-semibold">Consentimiento</p>
              <input value={consentDraft.speakerName} onChange={(e) => setConsentDraft({ ...consentDraft, speakerName: e.target.value })} placeholder="Nombre de quien graba" className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-3" />
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={consentDraft.own} onChange={(e) => setConsentDraft({ ...consentDraft, own: e.target.checked })} className="mt-0.5 accent-violet-500" />
                Es mi propia voz, o tengo autorización explícita y por escrito de la persona que graba.
              </label>
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={consentDraft.synthetic} onChange={(e) => setConsentDraft({ ...consentDraft, synthetic: e.target.checked })} className="mt-0.5 accent-violet-500" />
                La persona sabe que con estas grabaciones se creará una voz sintética.
              </label>
              <input value={consentDraft.note} onChange={(e) => setConsentDraft({ ...consentDraft, note: e.target.value })} placeholder="Nota de autorización (opcional: quién, cuándo, dónde se guarda)" className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#06070d] px-3" />
              <button type="button" onClick={() => void acceptConsent()} className="min-h-[40px] rounded-lg bg-violet-600 px-4 font-semibold text-white">
                Registrar consentimiento
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#0b1020]/90 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span>
                  Hablante: <strong>{dataset.consent.speakerName}</strong> · {dataset.clips.length} clips ·{' '}
                  {datasetMinutes.toFixed(1)} min (mínimo recomendado {RECOMMENDED_MINUTES.minimum} min, ideal {RECOMMENDED_MINUTES.good}+)
                </span>
                <select
                  value={dataset.dialect}
                  onChange={(e) => void saveDataset({ ...dataset, dialect: e.target.value as SpanishDialect })}
                  className="min-h-[36px] rounded-lg border border-slate-700 bg-[#06070d] px-2 text-xs"
                >
                  {DIALECTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (datasetMinutes / RECOMMENDED_MINUTES.minimum) * 100)}%` }} />
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#06070d] p-3">
                <p className="text-[11px] text-slate-500">Lee en voz alta, con naturalidad, en un lugar silencioso:</p>
                <p className="mt-1 font-editorial text-xl text-slate-100">{currentPrompt}</p>
                <input value={customPrompt} onChange={(e) => setCustomPrompt(e.target.value)} placeholder="O escribe tu propia frase" className="mt-2 min-h-[38px] w-full rounded-lg border border-slate-800 bg-[#0b1020] px-3 text-xs text-slate-200" />
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleRecording()}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-semibold ${recording ? 'bg-rose-600 text-white' : 'bg-violet-600 text-white'}`}
                  >
                    <Mic className="h-4 w-4" /> {recording ? 'Detener y guardar' : 'Grabar'}
                  </button>
                  <button type="button" onClick={() => setPromptIndex((i) => i + 1)} className="min-h-[44px] rounded-xl border border-slate-700 px-3 text-xs text-slate-300">
                    Otra frase
                  </button>
                </div>
              </div>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {dataset.clips.map((c, i) => (
                  <ClipRow
                    key={c.id}
                    index={i}
                    clip={c}
                    onDelete={() => void saveDataset({ ...dataset, clips: dataset.clips.filter((x) => x.id !== c.id) })}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void exportDataset()}
                  disabled={dataset.clips.length === 0}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white disabled:opacity-40"
                >
                  <Download className="h-4 w-4" /> Exportar dataset (.zip)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('¿Borrar el consentimiento y todas las grabaciones del dataset en este dispositivo?')) {
                      void saveDataset({ consent: null, dialect: dataset.dialect, clips: [] });
                    }
                  }}
                  className="min-h-[44px] rounded-xl border border-rose-500/40 px-3 text-xs text-rose-200"
                >
                  Borrar dataset
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

const ClipRow: React.FC<{ index: number; clip: DatasetClipRecord; onDelete: () => void }> = ({ index, clip, onDelete }) => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(clip.wav);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [clip.wav]);
  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#06070d] px-2 py-1.5 text-[11px] text-slate-300">
      <span className="w-8 shrink-0 font-mono text-slate-500">{index + 1}</span>
      <span className="min-w-0 flex-1 truncate">{clip.prompt}</span>
      <span className="shrink-0 font-mono text-slate-500">{clip.durationSec.toFixed(1)} s</span>
      {url && <audio controls src={url} className="h-8 w-36 shrink-0" />}
      <button type="button" aria-label="Eliminar grabación" onClick={onDelete} className="p-1 text-slate-500 hover:text-rose-300">
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
