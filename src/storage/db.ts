import type {AppBackupData, AudioPreset, SessionRecord, UserPreferences} from '../types';
import {BUILT_IN_PRESETS, DEFAULT_PREFERENCES} from '../core/presets';
import {generateInitialSeedSessions} from '../core/seedData';

const DB_NAME = 'neurowave_studio_db';
const DB_VERSION = 1;

const STORE_PRESETS = 'presets';
const STORE_SESSIONS = 'sessions';
const STORE_PREFERENCES = 'preferences';
const PREF_KEY = 'user_preferences';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PRESETS)) {
        db.createObjectStore(STORE_PRESETS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_PREFERENCES)) {
        db.createObjectStore(STORE_PREFERENCES);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

function txRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request error'));
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export interface HydratedStudioData {
  presets: AudioPreset[];
  sessions: SessionRecord[];
  preferences: UserPreferences;
}

export async function loadStudioData(): Promise<HydratedStudioData> {
  const db = await openDb();
  const tx = db.transaction([STORE_PRESETS, STORE_SESSIONS, STORE_PREFERENCES], 'readonly');

  const [storedPresets, storedSessions, storedPrefs] = await Promise.all([
    txRequest<AudioPreset[]>(tx.objectStore(STORE_PRESETS).getAll()),
    txRequest<SessionRecord[]>(tx.objectStore(STORE_SESSIONS).getAll()),
    txRequest<UserPreferences | undefined>(tx.objectStore(STORE_PREFERENCES).get(PREF_KEY)),
  ]);

  if (!storedPrefs) {
    // First-ever launch: seed built-in presets, deterministic sample sessions, and default preferences
    const initialPrefs: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      seeded: true,
    };
    const initialPresets = [...BUILT_IN_PRESETS];
    const initialSessions = generateInitialSeedSessions();

    const writeTx = db.transaction([STORE_PRESETS, STORE_SESSIONS, STORE_PREFERENCES], 'readwrite');
    const pStore = writeTx.objectStore(STORE_PRESETS);
    for (const p of initialPresets) pStore.put(p);

    const sStore = writeTx.objectStore(STORE_SESSIONS);
    for (const s of initialSessions) sStore.put(s);

    writeTx.objectStore(STORE_PREFERENCES).put(initialPrefs, PREF_KEY);
    await txComplete(writeTx);

    return {
      presets: initialPresets,
      sessions: initialSessions.sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
      preferences: initialPrefs,
    };
  }

  // Merge defaults for forward compatibility
  const mergedPrefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...storedPrefs,
    timerSettings: {
      ...DEFAULT_PREFERENCES.timerSettings,
      ...(storedPrefs.timerSettings ?? {}),
    },
    lastGeneratorState: {
      ...DEFAULT_PREFERENCES.lastGeneratorState,
      ...(storedPrefs.lastGeneratorState ?? {}),
      ambientMix: {
        ...DEFAULT_PREFERENCES.lastGeneratorState.ambientMix,
        ...(storedPrefs.lastGeneratorState?.ambientMix ?? {}),
      },
    },
  };

  return {
    presets: storedPresets.length > 0 ? storedPresets : [...BUILT_IN_PRESETS],
    sessions: storedSessions.sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    preferences: mergedPrefs,
  };
}

export async function putPreset(preset: AudioPreset): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PRESETS, 'readwrite');
  tx.objectStore(STORE_PRESETS).put(preset);
  await txComplete(tx);
}

export async function removePreset(presetId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PRESETS, 'readwrite');
  tx.objectStore(STORE_PRESETS).delete(presetId);
  await txComplete(tx);
}

export async function putSession(session: SessionRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  tx.objectStore(STORE_SESSIONS).put(session);
  await txComplete(tx);
}

export async function removeSession(sessionId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_SESSIONS, 'readwrite');
  tx.objectStore(STORE_SESSIONS).delete(sessionId);
  await txComplete(tx);
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PREFERENCES, 'readwrite');
  tx.objectStore(STORE_PREFERENCES).put(prefs, PREF_KEY);
  await txComplete(tx);
}

export async function importBackupToDb(backup: AppBackupData): Promise<HydratedStudioData> {
  const db = await openDb();
  const tx = db.transaction([STORE_PRESETS, STORE_SESSIONS, STORE_PREFERENCES], 'readwrite');

  const pStore = tx.objectStore(STORE_PRESETS);
  const sStore = tx.objectStore(STORE_SESSIONS);
  const prefStore = tx.objectStore(STORE_PREFERENCES);

  pStore.clear();
  sStore.clear();
  prefStore.clear();

  for (const p of backup.presets) pStore.put(p);
  for (const s of backup.sessions) sStore.put(s);

  const normalizedPrefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    ...backup.preferences,
    seeded: true,
  };
  prefStore.put(normalizedPrefs, PREF_KEY);
  await txComplete(tx);

  return {
    presets: backup.presets,
    sessions: [...backup.sessions].sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    preferences: normalizedPrefs,
  };
}

export async function resetAllStudioData(): Promise<HydratedStudioData> {
  const db = await openDb();
  const tx = db.transaction([STORE_PRESETS, STORE_SESSIONS, STORE_PREFERENCES], 'readwrite');

  const pStore = tx.objectStore(STORE_PRESETS);
  const sStore = tx.objectStore(STORE_SESSIONS);
  const prefStore = tx.objectStore(STORE_PREFERENCES);

  pStore.clear();
  sStore.clear();
  prefStore.clear();

  const freshPresets = [...BUILT_IN_PRESETS];
  for (const p of freshPresets) pStore.put(p);

  const freshPrefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    seeded: true,
  };
  prefStore.put(freshPrefs, PREF_KEY);
  await txComplete(tx);

  return {
    presets: freshPresets,
    sessions: [],
    preferences: freshPrefs,
  };
}
