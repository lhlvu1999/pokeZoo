#!/usr/bin/env node
/* Dev check of the wild Pokémon of the Pokemon Park expeditions (js/park/wild-config.js + wild.js).
 * For every species of G.DEX it says whether it can be
 *   direct     caught in the wild: it is in the pool of an OPEN biome (Meadow, Forest, Lake, Cave)
 *   evolution  reached by evolving a species that can be caught (any distance)
 *   closed     only in the pool of a closed biome (Power Garden, Cold Reserve), or evolved from one
 *   none       out of reach for now, with the reason (legendary, ultra-beast, paradox, not pooled)
 *
 *   node tools/wild_coverage.js                  one line per species + the summary
 *   node tools/wild_coverage.js --summary        only the figures (per biome and tier, per status, what is out of reach and why)
 *   node tools/wild_coverage.js --status=none    only the species with that status (direct | evolution | closed | none)
 *   node tools/wild_coverage.js --json           the whole report as JSON
 */
const fx = require("../tests/park-fixtures.cjs");
const G = fx.boot();
const W = G.Park.Wild,
  WC = G.Park.WildConfig;
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const status = (args.find((a) => a.startsWith("--status=")) || "").slice(9);

const cov = W.coverage();
const pad = (s, n) => String(s).padEnd(n);

if (flag("--json")) {
  console.log(JSON.stringify(cov, null, 1));
  process.exit(0);
}

if (!flag("--summary")) {
  for (const r of cov.rows) {
    if (status && r.status !== status) continue;
    const where = r.biomes
      .map((b) => {
        const e = WC.poolOf(b).entries.find((x) => x.dex === r.dex);
        return `${b}:${e.tier}${e.when ? "[" + (e.when.weather || e.when.time) + "]" : ""}${e.rank > 1 ? "@r" + e.rank : ""}`;
      })
      .join(" ");
    console.log(
      `#${String(r.dex).padStart(4, "0")} ${pad(r.name, 14)} ${pad(r.status, 9)} ${r.why || where}`,
    );
  }
  console.log("");
}

console.log("--- Wild Pokémon coverage ---");
console.log("per biome (species per tier):");
for (const b of [...WC.OPEN, ...WC.CLOSED]) {
  const p = WC.poolOf(b);
  const cond = p.entries.filter((e) => e.when).length;
  console.log(
    `  ${pad(b, 7)} ${p.open ? "open  " : "closed"} ${String(p.entries.length).padStart(3)} species  ` +
      WC.TIERS.map((t) => `${WC.TIER[t].label} ${p.count[t]}`).join(", ") +
      `  (${cond} with a condition)`,
  );
}
const c = cov.count;
console.log(`catchable directly:   ${c.direct}`);
console.log(`reachable by evolving: ${c.evolution}`);
console.log(`closed biomes only:   ${c.closed}`);
console.log(`neither:              ${c.none}  (of ${cov.rows.length})`);
const why = {};
for (const r of cov.rows)
  if (r.status === "none") why[r.why] = (why[r.why] || 0) + 1;
console.log(
  "  not obtainable because: " +
    Object.entries(why)
      .map(([k, n]) => `${k} ${n}`)
      .join(", "),
);
const left = cov.rows.filter((r) => r.why === "not pooled");
const byType = {};
for (const r of left) {
  const t = G.DEX_BY[r.dex].types[0];
  byType[t] = (byType[t] || 0) + 1;
}
console.log(
  "  not pooled, by first type: " +
    Object.entries(byType)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(", "),
);
