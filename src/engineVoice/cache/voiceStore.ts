/**
 * FER NEURAL VOICE ENGINE — local persistence (IndexedDB, Safari compatible).
 *
 * Uses its OWN database ("fer-neural-voice") so the ONIRIA archive database and its
 * migrations are never touched. Stores:
 *   packs     installed voice packages (manifest + file Blobs)
 *   audio     generated audio cache (WAV Blob + timings + visemes), keyed by request hash
 *   profiles  voice profiles (FER Voice Studio) and character assignments
 *   kv        small settings (lexicon, narrator bookmarks, preferences)
 */
import type { FerVoicePackManifest, SentenceTiming, VitsInferenceParams, VoicePostEffects } from '../core/types';
import type { VisemeMark } from '../synchronization/visemeSync';

const DB_NAME = 'fer-neural-voice';
const DB_VERSION = 1;

export interface StoredPack {
  id: string;
  manifest: FerVoicePackManifest;
  installedAt: string;
  totalBytes: number;
  files: Record<string, Blob>;
}

export interface CachedAudio {
  key: string;
  voiceId: string;
  textPreview: string;
  createdAt: string;
  duration: number;
  sampleRate: number;
  wav: Blob;
  sentences: SentenceTiming[];
  visemes: VisemeMark[];
  inference: VitsInferenceParams;
  post: VoicePostEffects;
  bytes: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function openVoiceDb(): Promise<IDBDatabase> {
  if (!hasIndexedDb()) return Promise.reject(new Error('IndexedDB no disponible en este entorno.'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Additive-only migrations: never delete stores or data.
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('audio')) {
        const s = db.createObjectStore('audio', { keyPath: 'key' });
        s.createIndex('voiceId', 'voiceId', { unique: false });
        s.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('profiles')) db.createObjectStore('profiles', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('No se pudo abrir la base de voces.'));
    };
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openVoiceDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        let result: T;
        const req = fn(s);
        if (req) req.onsuccess = () => (result = req.result);
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error ?? new Error('Transacción cancelada (¿almacenamiento lleno?).'));
      })
  );
}

/**
 * Upper bound for the generated-audio cache (≈45 min of 22 kHz mono speech). Voice packs are
 * not counted: they are only removed when the user uninstalls them.
 */
export const AUDIO_CACHE_MAX_BYTES = 120 * 1024 * 1024;

/** Pure: which cached clips to delete (oldest first) to fit under `maxBytes`. */
export function selectAudioEvictions(
  entries: Array<{ key: string; createdAt: string; bytes: number }>,
  maxBytes: number
): string[] {
  let total = entries.reduce((n, e) => n + (Number.isFinite(e.bytes) ? e.bytes : 0), 0);
  if (total <= maxBytes) return [];
  const out: string[] = [];
  for (const e of [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (total <= maxBytes) break;
    out.push(e.key);
    total -= Number.isFinite(e.bytes) ? e.bytes : 0;
  }
  return out;
}

/** Deletes the oldest cached clips until the audio cache fits the limit. Returns deleted count. */
async function pruneAudio(maxBytes = AUDIO_CACHE_MAX_BYTES): Promise<number> {
  const db = await openVoiceDb();
  const meta = await new Promise<Array<{ key: string; createdAt: string; bytes: number }>>((resolve, reject) => {
    const rows: Array<{ key: string; createdAt: string; bytes: number }> = [];
    const req = db.transaction('audio', 'readonly').objectStore('audio').openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        resolve(rows);
        return;
      }
      const v = cursor.value as CachedAudio;
      rows.push({ key: v.key, createdAt: v.createdAt, bytes: v.bytes });
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
  const victims = selectAudioEvictions(meta, maxBytes);
  if (!victims.length) return 0;
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction('audio', 'readwrite');
    const store = t.objectStore('audio');
    for (const key of victims) store.delete(key);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  return victims.length;
}

export const voiceStore = {
  getPack: (id: string) => tx<StoredPack | undefined>('packs', 'readonly', (s) => s.get(id)),
  listPacks: () => tx<StoredPack[]>('packs', 'readonly', (s) => s.getAll()),
  putPack: (pack: StoredPack) => tx<IDBValidKey>('packs', 'readwrite', (s) => s.put(pack)),
  deletePack: (id: string) => tx<undefined>('packs', 'readwrite', (s) => s.delete(id)),

  getAudio: (key: string) => tx<CachedAudio | undefined>('audio', 'readonly', (s) => s.get(key)),
  putAudio: (entry: CachedAudio) => tx<IDBValidKey>('audio', 'readwrite', (s) => s.put(entry)),
  listAudio: () => tx<CachedAudio[]>('audio', 'readonly', (s) => s.getAll()),
  deleteAudio: (key: string) => tx<undefined>('audio', 'readwrite', (s) => s.delete(key)),
  clearAudio: () => tx<undefined>('audio', 'readwrite', (s) => s.clear()),
  pruneAudio,

  getProfile: <T>(id: string) => tx<T | undefined>('profiles', 'readonly', (s) => s.get(id)),
  listProfiles: <T>() => tx<T[]>('profiles', 'readonly', (s) => s.getAll()),
  putProfile: <T extends { id: string }>(p: T) => tx<IDBValidKey>('profiles', 'readwrite', (s) => s.put(p)),
  deleteProfile: (id: string) => tx<undefined>('profiles', 'readwrite', (s) => s.delete(id)),

  getKv: <T>(key: string) => tx<T | undefined>('kv', 'readonly', (s) => s.get(key)),
  putKv: <T>(key: string, value: T) => tx<IDBValidKey>('kv', 'readwrite', (s) => s.put(value, key)),
};

/** Asks the browser to keep voice data even under storage pressure (best effort, Safari 17+). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      if (await navigator.storage.persisted?.()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* ignore */
  }
  return false;
}

export async function estimateStorage(): Promise<{ usage: number; quota: number; persisted: boolean } | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
    const e = await navigator.storage.estimate();
    const persisted = (await navigator.storage.persisted?.()) ?? false;
    return { usage: e.usage ?? 0, quota: e.quota ?? 0, persisted };
  } catch {
    return null;
  }
}

/** Stable cache key for a synthesis request (FNV-1a over the canonical JSON). */
export function hashSynthesisKey(parts: unknown): string {
  const s = JSON.stringify(parts);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `a${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}${s.length.toString(16)}`;
}
