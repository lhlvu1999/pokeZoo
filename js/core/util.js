/* ============ util.js — shared helpers ============ */
window.G = window.G || {};

/** Height at which projectiles and effects fly above the ground plane. */
G.LIFT = 18;

/**
 * Canvas fonts. The pixel font is kept for big titles and numbers; small text (labels,
 * names, notices) uses a plain system sans because pixel glyphs below ~18 px are hard to read.
 * G.FONT.of(size) picks the right family for a given size.
 */
G.FONT = {
  pixel: 'Pixelify,"Segoe UI",system-ui,sans-serif',
  sans: 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif',
  of(size) { return size >= 18 ? this.pixel : this.sans; }
};

G.U = {
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  /*
   * Anything coming from OTHER players (ranking, profiles, reports) is cleaned
   * with these when read, before using it anywhere (18-10-2026: someone
   * put code in the "level" of their ranking row and it ran in the
   * browser of whoever opened it). A number is always a number and a text
   * is always text (and it's escaped when rendered).
   */
  int(v, max = 1e12) { return Number.isFinite(+v) && +v > 0 ? Math.min(max, Math.floor(+v)) : 0; },
  str(v, max = 64) { return typeof v === 'string' ? v.slice(0, max) : ''; },
  list(v, max = 50) { return Array.isArray(v) ? v.slice(0, max) : []; },
  lerp(a, b, t) { return a + (b - a) * t; },
  rand(a, b) { return a + Math.random() * (b - a); },
  randInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },

  /** Picks n distinct elements at random. */
  pickN(arr, n) {
    const c = arr.slice();
    const out = [];
    while (out.length < n && c.length) out.push(c.splice(Math.floor(Math.random() * c.length), 1)[0]);
    return out;
  },

  dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
  dist2(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; },

  /** Normalizes a vector; returns [0,0] if it's zero. */
  norm(x, y) { const m = Math.hypot(x, y); return m > 1e-6 ? [x / m, y / m] : [0, 0]; },

  /** Framerate-independent interpolation. */
  damp(a, b, rate, dt) { return b + (a - b) * Math.exp(-rate * dt); },

  /** Deterministic 2D hash -> [0,1). So the map is always generated the same. */
  hash(x, y, seed = 0) {
    // All in 32-bit integers with Math.imul: it's the most-called function
    // when baking the map, and this way V8 never leaves the fast path.
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  },

  /** "3:07" from seconds. */
  mmss(s) {
    const m = Math.floor(s / 60);
    return m + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  },

  /** Pokémon type colors (for projectiles, tags and effects). */
  TYPE_COLOR: {
    normal: '#b0a99f', fire: '#ff7b3d', water: '#4b9bff', grass: '#5fcb6a',
    electric: '#ffd33d', ice: '#7fe0e0', fighting: '#e0533d', poison: '#b45ec4',
    ground: '#d6b25c', flying: '#9bb8ff', psychic: '#ff5f9e', bug: '#a3c43d',
    rock: '#bfa96b', ghost: '#7a6bc4', dragon: '#6b58ff', dark: '#6b5c52',
    steel: '#a8b8c4', fairy: '#ff9ed8'
  },

  TYPE_NAME: {
    normal: 'Normal', fire: 'Fire', water: 'Water', grass: 'Grass',
    electric: 'Electric', ice: 'Ice', fighting: 'Fighting', poison: 'Poison',
    ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug',
    rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark',
    steel: 'Steel', fairy: 'Fairy'
  }
};
