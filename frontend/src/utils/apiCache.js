/**
 * Lightweight user-scoped in-memory API cache with:
 * - Fresh TTL (instant return, 0 network calls)
 * - Stale-While-Revalidate (instant cached UI + silent background refresh)
 * - In-flight promise deduplication (prevents duplicate concurrent calls)
 * - Prefix-based invalidation on mutations & full clear on auth change
 */

const DEFAULT_FRESH_MS = 30 * 1000; // 30s: serve instantly without re-fetching
const DEFAULT_STALE_MS = 5 * 60 * 1000; // 5m: serve cached UI immediately and refresh in background

const cacheStore = new Map();
const inFlightRequests = new Map();
const subscribers = new Map();

function getActiveUserScope() {
  if (typeof localStorage === 'undefined') return 'anon';
  try {
    const rawUser = localStorage.getItem('learningroom_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.id) return `u:${parsed.id}`;
      if (parsed?.email) return `e:${parsed.email}`;
    }
    const token = localStorage.getItem('learningroom_token');
    if (token) return `t:${token.slice(-16)}`;
  } catch {
    // Ignore storage parse errors
  }
  return 'anon';
}

function scopedKey(key) {
  return `${getActiveUserScope()}::${key}`;
}

function notifySubscribers(fullKey, data) {
  const listeners = subscribers.get(fullKey);
  if (!listeners) return;
  listeners.forEach((cb) => {
    try {
      cb(data);
    } catch {
      // Ignore subscriber callback errors
    }
  });
}

/**
 * Synchronously peeks at valid cached data (fresh or within stale window) for instant initial state.
 */
export function peekCachedData(key, staleMs = DEFAULT_STALE_MS) {
  const fullKey = scopedKey(key);
  const entry = cacheStore.get(fullKey);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > staleMs) {
    cacheStore.delete(fullKey);
    return undefined;
  }
  return entry.data;
}

/**
 * Stores data directly in cache and notifies subscribers.
 */
export function setCachedData(key, data) {
  const fullKey = scopedKey(key);
  cacheStore.set(fullKey, {
    data,
    fetchedAt: Date.now(),
  });
  notifySubscribers(fullKey, data);
}

/**
 * Subscribes to background revalidation updates for a cache key.
 */
export function subscribeCacheKey(key, callback) {
  const fullKey = scopedKey(key);
  if (!subscribers.has(fullKey)) {
    subscribers.set(fullKey, new Set());
  }
  subscribers.get(fullKey).add(callback);
  return () => {
    const set = subscribers.get(fullKey);
    if (set) {
      set.delete(callback);
      if (set.size === 0) subscribers.delete(fullKey);
    }
  };
}

/**
 * Fetches via cache with deduplication and optional stale-while-revalidate.
 */
export async function cachedFetch(
  key,
  fetcher,
  { freshMs = DEFAULT_FRESH_MS, staleMs = DEFAULT_STALE_MS, force = false } = {}
) {
  const fullKey = scopedKey(key);
  const now = Date.now();
  const entry = cacheStore.get(fullKey);

  if (!force && entry) {
    const age = now - entry.fetchedAt;
    if (age <= freshMs) {
      return entry.data;
    }

    if (age <= staleMs) {
      // Trigger silent background revalidation if not already in flight
      if (!inFlightRequests.has(fullKey)) {
        const bgPromise = Promise.resolve()
          .then(() => fetcher())
          .then((freshData) => {
            cacheStore.set(fullKey, { data: freshData, fetchedAt: Date.now() });
            notifySubscribers(fullKey, freshData);
            return freshData;
          })
          .catch(() => {
            // Keep serving stale data silently if background refresh fails
          })
          .finally(() => {
            inFlightRequests.delete(fullKey);
          });
        inFlightRequests.set(fullKey, bgPromise);
      }
      return entry.data;
    }
  }

  // Deduplicate concurrent identical requests
  if (inFlightRequests.has(fullKey)) {
    return inFlightRequests.get(fullKey);
  }

  const requestPromise = Promise.resolve()
    .then(() => fetcher())
    .then((data) => {
      cacheStore.set(fullKey, { data, fetchedAt: Date.now() });
      notifySubscribers(fullKey, data);
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(fullKey);
    });

  inFlightRequests.set(fullKey, requestPromise);
  return requestPromise;
}

/**
 * Invalidates all cache entries matching a logical key prefix (across all scopes).
 */
export function invalidateCachePrefix(prefix) {
  const marker = `::${prefix}`;
  for (const fullKey of cacheStore.keys()) {
    if (fullKey.includes(marker)) {
      cacheStore.delete(fullKey);
    }
  }
}

/**
 * Clears all cached responses and in-flight tracking (e.g. on logout / session change).
 */
export function clearAllCache() {
  cacheStore.clear();
  inFlightRequests.clear();
}
