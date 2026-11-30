import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_PREFIX = '@mosaic_cache_v1/';
const OFFLINE_QUEUE_KEY = '@mosaic_offline_queue_v1';

export interface CachedEntry<T> {
  data: T;
  cachedAt: string;
}

export interface QueuedRoutineLog {
  idempotencyKey: string; // `${routine_id}:${logged_date}`
  routine_id: string;
  logged_date: string;
  status: 'completed' | 'skipped';
  skip_reason?: string;
  notes?: string;
  queuedAt: string;
}

export async function saveCachedData<T>(key: string, data: T): Promise<void> {
  try {
    const entry: CachedEntry<T> = {
      data,
      cachedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or serialization errors gracefully
  }
}

export async function getCachedData<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as CachedEntry<T>;
  } catch {
    return null;
  }
}

export async function removeCachedData(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    // Ignore removal errors
  }
}

export async function clearAllCachedData(): Promise<void> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const cacheKeys = allKeys.filter((k) => k.startsWith(CACHE_PREFIX) || k === OFFLINE_QUEUE_KEY);
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Queue only safe, idempotent routine completion logs keyed by (routine_id, logged_date)
 * so repeated offline taps overwrite rather than creating duplicate logs.
 */
export async function enqueueIdempotentRoutineLog(
  log: Omit<QueuedRoutineLog, 'idempotencyKey' | 'queuedAt'>
): Promise<QueuedRoutineLog[]> {
  const idempotencyKey = `${log.routine_id}:${log.logged_date}`;
  const existing = await getQueuedRoutineLogs();
  const filtered = existing.filter((item) => item.idempotencyKey !== idempotencyKey);
  const next: QueuedRoutineLog[] = [
    ...filtered,
    {
      ...log,
      idempotencyKey,
      queuedAt: new Date().toISOString(),
    },
  ];
  try {
    await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  return next;
}

export async function getQueuedRoutineLogs(): Promise<QueuedRoutineLog[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function setQueuedRoutineLogs(items: QueuedRoutineLog[]): Promise<void> {
  try {
    if (items.length === 0) {
      await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore
  }
}
