/* Dev lab: staff, seasons and conservation spotlights (design doc 18).
 * DEVELOPMENT PAGE ONLY: no-op without G.ParkDev (like the other dev-*.js files), inside the `dev:begin` / `dev:end` block of dev-park.html. */
(() => {
  if (!window.G || !G.ParkDev) return;

  const P = () => G.Park;
  const WC = () => P().WildConfig;

  /** Every migrant dex exists in its biome pool. */
  function selfCheck() {
    const bad = [];
    for (const s of P().SeasonsConfig.SEASONS)
      for (const biome of Object.keys(s.migrants))
        for (const d of s.migrants[biome]) {
          const pool = WC().poolOf(biome);
          if (!pool || !pool.entries.some((e) => e.dex === d)) bad.push(`${s.id}/${biome}/${d}`);
        }
    return { ok: !bad.length, bad };
  }

  G.ParkDev.staffEvents = { selfCheck };
})();
