/* ============ explore/rng.js — seeded random numbers ============
 * Everything random in an expedition comes from one of these generators, never Math.random:
 * the map from a throwaway generator seeded by (seed, biome, size); the run from a generator
 * whose 32-bit state is saved with the run (session.rng), so a reload continues the exact same future.
 * mulberry32: tiny, fast, good enough for gameplay.
 */
G.Explore = G.Explore || {};
G.Explore.Rng = (() => {
  /** Generator with a saveable state. next() -> [0,1). */
  function make(seed) {
    let a = seed >>> 0;
    const r = {
      next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      get state() {
        return a;
      },
      set state(v) {
        a = v >>> 0;
      },
      range(lo, hi) {
        return lo + r.next() * (hi - lo);
      },
      int(lo, hi) {
        return lo + Math.floor(r.next() * (hi - lo + 1));
      }, // inclusive
      pick(arr) {
        return arr[Math.floor(r.next() * arr.length)];
      },
      chance(p) {
        return r.next() < p;
      },
      /** Weighted pick from { key: weight } or [{ w }] -> key / element. */
      weighted(table) {
        const isArr = Array.isArray(table);
        const ents = isArr
          ? table.map((e, i) => [i, e.w || 1])
          : Object.entries(table);
        let tot = 0;
        for (const e of ents) tot += e[1];
        let x = r.next() * tot;
        for (const e of ents) {
          x -= e[1];
          if (x <= 0) return isArr ? table[e[0]] : e[0];
        }
        const last = ents[ents.length - 1];
        return isArr ? table[last[0]] : last[0];
      },
      shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(r.next() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
      },
    };
    return r;
  }

  /** Mixes several integers (and strings) into one 32-bit seed. */
  function mix(...parts) {
    let h = 2166136261 >>> 0;
    for (const p of parts) {
      const s = String(p);
      for (let i = 0; i < s.length; i++)
        h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
      h = Math.imul(h ^ 0x9e3779b9, 2246822519) >>> 0;
    }
    return h >>> 0;
  }

  return { make, mix };
})();
