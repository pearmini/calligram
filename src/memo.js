/**
 * Memoises on the arguments, keeping the most recently used entries and no more.
 *
 * An unbounded cache leaks whenever the key is derived from something that moves — a path
 * rebuilt each frame, text that counts up — because every frame mints a key that will never be
 * asked for again. A single slot avoids that but is worse than no cache at all for a scene with
 * several shapes: the map demo lays out fifty states per render, so each call evicts the one
 * before it and every lookup misses while still paying to build the key.
 *
 * Holding the last `limit` entries covers both: a scene of a few dozen shapes re-renders
 * entirely from cache, while anything that moves evicts in bounded memory. A Map iterates in
 * insertion order, so deleting and reinserting on a hit is all the bookkeeping an LRU needs.
 */
export function useMemo(fn, limit = 64) {
  const cache = new Map();

  const memoized = (...args) => {
    const key = JSON.stringify(args);
    if (cache.has(key)) {
      const value = cache.get(key);
      cache.delete(key);
      cache.set(key, value);
      return value;
    }
    const value = fn(...args);
    cache.set(key, value);
    if (cache.size > limit) cache.delete(cache.keys().next().value);
    return value;
  };

  const clear = () => cache.clear();
  return [memoized, clear];
}
