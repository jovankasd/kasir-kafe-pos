interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 60_000;
const store = new Map<string, CacheEntry<unknown>>();

export function getClientCache<T>(
  key: string,
  nowMs: number = Date.now()
): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (nowMs > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setClientCache<T>(
  key: string,
  value: T,
  ttlMs: number = DEFAULT_TTL_MS,
  nowMs: number = Date.now()
): void {
  store.set(key, {
    value,
    expiresAt: nowMs + ttlMs,
  });
}

export function invalidateClientCachePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export function clearClientCache(): void {
  store.clear();
}
