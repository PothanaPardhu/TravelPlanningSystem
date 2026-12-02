const store = new Map();
let hits = 0;
let misses = 0;

export function getCache(key) {
  const entry = store.get(key);
  if (!entry) {
    misses += 1;
    return null;
  }
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    misses += 1;
    return null;
  }
  hits += 1;
  return entry.value;
}

export function setCache(key, value, ttlMs = 1000 * 60 * 30) {
  if (store.size > 500) {
    const firstKey = store.keys().next().value;
    if (firstKey) store.delete(firstKey);
  }
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
    createdAt: Date.now(),
  });
}

export function clearCache() {
  store.clear();
  hits = 0;
  misses = 0;
}

export function getCacheStats() {
  return {
    entries: store.size,
    hits,
    misses,
    hitRate: hits + misses > 0 ? Math.round((hits / (hits + misses)) * 100) : 0,
  };
}
