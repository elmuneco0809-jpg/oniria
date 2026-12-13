import type {
  AlternativeReconstruction,
  CinemaProduction,
  DreamCollection,
  DreamFusionProject,
  DreamRecord,
  ExplorerSceneState,
  MemoryItem,
  NarrationRecord,
  OniriaBackupPayload,
  OniriaSettings,
} from '../types/oniria';
import type { CartoonCharacterProfile, CartoonProduction } from '../engine2d/types';

import { hydrateOniriaSettings } from '../utils/experienceLogic';

const DB_NAME = 'oniria_dream_archive_v01';
const DB_VERSION = 3;

export const DEFAULT_SETTINGS: OniriaSettings = {
  id: 'user_preferences',
  aiConsentGranted: false,
  hideDisturbingContent: false,
  reducedIntensity: false,
  nightModeDim: false,
  graphicsQuality: 'medium',
  reducedEffects: false,
  experienceModePreference: 'auto',
  compressPhotos: true,
  cameraSensitivity: 1.0,
  maxActiveActors: 8,
  audioMix: {
    voices: 0.9,
    ambient: 0.65,
    music: 0.45,
    sfx: 0.75,
    reverb: 0.35,
  },
  automation: {
    defaultTier: 'smart_processing',
    autoCorrect: true,
    autoExtractEntities: true,
    autoDetectConnections: true,
    showOptionalInterpretations: true,
    defaultDreamerName: '',
    customCategories: [],
  },
};

type StoreName =
  | 'dreams'
  | 'memories'
  | 'productions'
  | 'narrations'
  | 'reconstructions'
  | 'scenes3d'
  | 'cartoonCharacters'
  | 'cartoonProductions'
  | 'collections'
  | 'fusions'
  | 'settings';

const ALL_STORES: StoreName[] = [
  'dreams',
  'memories',
  'productions',
  'narrations',
  'reconstructions',
  'scenes3d',
  'cartoonCharacters',
  'cartoonProductions',
  'collections',
  'fusions',
  'settings',
];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      // Non-destructive migration: only create stores that do not exist yet
      for (const store of ALL_STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir la base de datos local de ONIRIA.'));
  });

  return dbPromise;
}

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB();
  if (!db.objectStoreNames.contains(storeName)) return [];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T extends { id: string }>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: StoreName, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllOniriaData(): Promise<{
  dreams: DreamRecord[];
  memories: MemoryItem[];
  productions: CinemaProduction[];
  narrations: NarrationRecord[];
  reconstructions: AlternativeReconstruction[];
  scenes3d: ExplorerSceneState[];
  cartoonCharacters: CartoonCharacterProfile[];
  cartoonProductions: CartoonProduction[];
  collections: DreamCollection[];
  fusions: DreamFusionProject[];
  settings: OniriaSettings;
}> {
  const [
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
    settingsList,
  ] = await Promise.all([
    getAllFromStore<DreamRecord>('dreams'),
    getAllFromStore<MemoryItem>('memories'),
    getAllFromStore<CinemaProduction>('productions'),
    getAllFromStore<NarrationRecord>('narrations'),
    getAllFromStore<AlternativeReconstruction>('reconstructions'),
    getAllFromStore<ExplorerSceneState>('scenes3d'),
    getAllFromStore<CartoonCharacterProfile>('cartoonCharacters'),
    getAllFromStore<CartoonProduction>('cartoonProductions'),
    getAllFromStore<DreamCollection>('collections'),
    getAllFromStore<DreamFusionProject>('fusions'),
    getAllFromStore<OniriaSettings>('settings'),
  ]);

  dreams.sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  memories.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  productions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  narrations.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  reconstructions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  scenes3d.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  cartoonCharacters.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  cartoonProductions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  collections.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  fusions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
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
    settings: hydrateOniriaSettings(settingsList[0], DEFAULT_SETTINGS),
  };
}

export const dbApi = {
  saveDream: (dream: DreamRecord) => putInStore('dreams', dream),
  deleteDream: (id: string) => deleteFromStore('dreams', id),

  saveMemory: (memory: MemoryItem) => putInStore('memories', memory),
  deleteMemory: (id: string) => deleteFromStore('memories', id),

  saveProduction: (prod: CinemaProduction) => putInStore('productions', prod),
  deleteProduction: (id: string) => deleteFromStore('productions', id),

  saveNarration: (narration: NarrationRecord) => putInStore('narrations', narration),
  deleteNarration: (id: string) => deleteFromStore('narrations', id),

  saveReconstruction: (rec: AlternativeReconstruction) => putInStore('reconstructions', rec),
  deleteReconstruction: (id: string) => deleteFromStore('reconstructions', id),

  saveScene3D: (scene: ExplorerSceneState) => putInStore('scenes3d', scene),
  deleteScene3D: (id: string) => deleteFromStore('scenes3d', id),

  saveCartoonCharacter: (char: CartoonCharacterProfile) => putInStore('cartoonCharacters', char),
  deleteCartoonCharacter: (id: string) => deleteFromStore('cartoonCharacters', id),

  saveCartoonProduction: (prod: CartoonProduction) => putInStore('cartoonProductions', prod),
  deleteCartoonProduction: (id: string) => deleteFromStore('cartoonProductions', id),

  saveCollection: (col: DreamCollection) => putInStore('collections', col),
  deleteCollection: (id: string) => deleteFromStore('collections', id),

  saveFusion: (fusion: DreamFusionProject) => putInStore('fusions', fusion),
  deleteFusion: (id: string) => deleteFromStore('fusions', id),

  saveSettings: (settings: OniriaSettings) => putInStore('settings', settings),

  async clearAllData(): Promise<void> {
    const db = await openDB();
    await Promise.all(
      ALL_STORES.map(
        (storeName) =>
          new Promise<void>((resolve, reject) => {
            if (!db.objectStoreNames.contains(storeName)) {
              resolve();
              return;
            }
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          })
      )
    );
  },

  async importFullBackup(payload: OniriaBackupPayload): Promise<void> {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ALL_STORES, 'readwrite');
      for (const d of payload.dreams) tx.objectStore('dreams').put(d);
      for (const m of payload.memories) tx.objectStore('memories').put(m);
      for (const p of payload.productions) tx.objectStore('productions').put(p);
      for (const n of payload.narrations) tx.objectStore('narrations').put(n);
      for (const r of payload.reconstructions) tx.objectStore('reconstructions').put(r);
      for (const s of payload.scenes3d) tx.objectStore('scenes3d').put(s);
      for (const c of payload.cartoonCharacters ?? []) tx.objectStore('cartoonCharacters').put(c);
      for (const cp of payload.cartoonProductions ?? []) tx.objectStore('cartoonProductions').put(cp);
      for (const col of payload.collections ?? []) tx.objectStore('collections').put(col);
      for (const f of payload.fusions ?? []) tx.objectStore('fusions').put(f);
      if (payload.settings) tx.objectStore('settings').put(payload.settings);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
