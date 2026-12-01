// Bounded in-memory cache with in-flight deduplication for API route handlers
// Stores data with TTL to avoid duplicate calls to GitHub API and prevent rate limiting

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 200;
const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function pruneCache(now: number): void {
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(k);
    }
  }
  while (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

export async function getCached<T>(
  key: string,
  ttlSeconds: number,
  fetchFn: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const cached = memoryCache.get(key) as CacheEntry<T> | undefined;

  if (cached && cached.expiresAt > now) {
    // Refresh insertion order for LRU behavior
    memoryCache.delete(key);
    memoryCache.set(key, cached);
    return cached.data;
  }

  if (cached) {
    memoryCache.delete(key);
  }

  const pending = inFlightRequests.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const promise = fetchFn()
    .then((data) => {
      const completedAt = Date.now();
      pruneCache(completedAt);
      memoryCache.set(key, {
        data,
        expiresAt: completedAt + ttlSeconds * 1000,
      });
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

export const CACHE_TIMES = {
  REPOS: 60,       // 60 seconds
  REPO_STATS: 60,  // 60 seconds
  PRS: 60,         // 60 seconds
  ISSUES: 60,      // 60 seconds
  COMMITS: 180,    // 3 minutes
  USER: 300,       // 5 minutes
  STALE: 120,      // 2 minutes
};
