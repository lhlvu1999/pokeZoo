#!/usr/bin/env node
/* Dev check of the wild Pokémon of the Pokemon Park expeditions (js/park/wild-config.js + wild.js).
 * For every species of G.DEX it says whether it can be
 *   direct     caught in the wild: it is in the pool of an OPEN biome (all ten: starter four, Power Garden and Cold Reserve, then
 *              Swamp, Highland, Coast and Desert)
 *   evolution  reached by evolving a species that can be caught (any distance; `blocked` = only through an achievement the park
 *              cannot give yet)
 *   closed     (none now) only in the pool of a biome that is defined but not open, or evolved from one
 *   planned    (none now) only in the pool of a staged future biome, or evolved from one
 *   excluded   legendary / ultra-beast / paradox: never pooled on purpose
 *   none       an ordinary species no pool lists (what is still out of reach)
 *
 *   node tools/wild_coverage.js                  one line per species + the summary
 *   node tools/wild_coverage.js --summary        only the figures: pools per biome and tier, the statuses, the types, what is left
 *   node tools/wild_coverage.js --status=planned only the species with that status (direct | evolution | closed | planned | excluded | none)
 *   node tools/wild_coverage.js --planned        what each advanced / new biome hosts that no earlier biome does (species that live only there)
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
const num = (s, n = 4) => String(s).padStart(n);
const kindOf = (b) => ["starter", "advanced", "new"][WC.PROFILES[b].group - 1];
const typeOf = (dex) => G.DEX_BY[dex].types[0];
const name = (dex) => G.DEX_BY[dex].name;
const ordinary = cov.rows.filter((r) => r.status !== "excluded");
const obtainable = cov.count.direct + cov.count.evolution;

// Species that ONLY a closed or planned biome lists, and which of those no earlier biome of a later group lists either.
const openSet = new Set(
  WC.WAVES[0].flatMap((b) => WC.poolOf(b).entries.map((e) => e.dex)),
);
const listedBy = (dex, group) =>
  group.filter((b) => WC.poolOf(b).entries.some((e) => e.dex === dex));
const unique = (b, earlier) =>
  WC.poolOf(b).entries.filter(
    (e) =>
      !openSet.has(e.dex) &&
      !earlier.some((x) => WC.poolOf(x).entries.some((y) => y.dex === e.dex)),
  );
// For the report: what each biome adds that no biome before it (in generation order) lists.
const adds = {};
WC.ALL.forEach(
  (b, i) =>
    (adds[b] = unique(
      b,
      WC.ALL.slice(0, i).filter((x) => !WC.WAVES[0].includes(x)),
    )),
);

if (flag("--json")) {
  console.log(
    JSON.stringify(
      {
        count: cov.count,
        obtainable,
        biomes: Object.fromEntries(
          WC.ALL.map((b) => [
            b,
            {
              kind: kindOf(b),
              species: WC.poolOf(b).entries.length,
              count: WC.poolOf(b).count,
              adds: adds[b].map((e) => e.dex),
            },
          ]),
        ),
        rows: cov.rows,
      },
      null,
      1,
    ),
  );
  return; // (a top-level return: the output of a pipe is flushed before the process ends)
}

if (flag("--planned")) {
  console.log(
    "--- What the advanced and new biomes host (species the starter four and the biomes before them do not list) ---",
  );
  for (const b of [...WC.WAVES[1], ...WC.WAVES[2]]) {
    const es = adds[b];
    const byType = {};
    for (const e of es)
      byType[typeOf(e.dex)] = (byType[typeOf(e.dex)] || 0) + 1;
    console.log(
      `\n${b} (${kindOf(b)}): ${es.length} species of its ${WC.poolOf(b).entries.length}; by first type: ` +
        Object.entries(byType)
          .sort((a, c) => c[1] - a[1])
          .map(([k, n]) => `${k} ${n}`)
          .join(", "),
    );
    console.log("  " + es.map((e) => name(e.dex)).join(", "));
  }
  return; // (a top-level return: the output of a pipe is flushed before the process ends)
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
      `#${String(r.dex).padStart(4, "0")} ${pad(r.name, 14)} ${pad(r.status, 9)} ${r.why || where}${r.blocked ? " (evolution blocked by an achievement the park cannot give yet)" : ""}`,
    );
  }
  console.log("");
}

console.log("--- Wild Pokémon coverage ---");
console.log("per biome (species per tier / quota):");
for (const b of WC.ALL) {
  const p = WC.poolOf(b);
  const cond = p.entries.filter((e) => e.when).length;
  console.log(
    `  ${pad(b, 9)} ${pad(kindOf(b), 9)} ${num(p.entries.length, 3)} species  ` +
      WC.TIERS.map(
        (t) => `${WC.TIER[t].label} ${p.count[t]}/${WC.quotaOf(b, t)}`,
      ).join(", ") +
      `  (${cond} with a condition, ${adds[b].length} listed by no earlier biome)`,
  );
}
const c = cov.count;
console.log(`catchable directly:    ${c.direct}`);
console.log(
  `reachable by evolving: ${c.evolution}${cov.rows.some((r) => r.blocked) ? ` (${cov.rows.filter((r) => r.blocked).length} only through an achievement not available yet)` : ""}`,
);
console.log(
  `OBTAINABLE (open biomes): ${obtainable} of ${ordinary.length} ordinary species (${((100 * obtainable) / ordinary.length).toFixed(1)}%), ${cov.rows.length} in the Pokédex`,
);
console.log(`excluded on purpose:   ${c.excluded}`);
console.log(`in no pool at all:     ${c.none}`);
const why = {};
for (const r of cov.rows) if (r.why) why[r.why] = (why[r.why] || 0) + 1;
console.log(
  "  not obtainable now because: " +
    Object.entries(why)
      .map(([k, n]) => `${k} ${n}`)
      .join(", "),
);

// By type: how many species of each type exist, are obtainable, and live in each biome.
const types = [...new Set(G.DEX.flatMap((d) => d.types))];
console.log(
  "\nby type (any of its two types): total / obtainable now / direct, then species per biome (starter: meadow-cave, advanced: power-cold, new: the rest):",
);
console.log(
  `  ${pad("type", 9)} total obt direct  ${WC.ALL.map((b) => num(b.slice(0, 5), 6)).join("")}`,
);
const st = Object.fromEntries(cov.rows.map((r) => [r.dex, r.status]));
for (const t of types) {
  const all = ordinary.filter((r) => G.DEX_BY[r.dex].types.includes(t));
  const obt = all.filter(
    (r) => st[r.dex] === "direct" || st[r.dex] === "evolution",
  ).length;
  const dir = all.filter((r) => st[r.dex] === "direct").length;
  const per = (b) =>
    WC.poolOf(b).entries.filter((e) => G.DEX_BY[e.dex].types.includes(t))
      .length;
  console.log(
    `  ${pad(t, 9)} ${num(all.length, 5)} ${num(obt, 3)} ${num(dir, 6)}  ${WC.ALL.map((b) => num(per(b), 6)).join("")}`,
  );
}

// What is still out of reach (no pool lists it and nothing evolves into it), by type.
const left = cov.rows.filter(
  (r) => r.status === "closed" || r.status === "planned" || r.status === "none",
);
const byType = {};
for (const r of left) byType[typeOf(r.dex)] = (byType[typeOf(r.dex)] || 0) + 1;
console.log(
  `\nstill out of reach (${left.length}), by first type: ` +
    Object.entries(byType)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(", "),
);
console.log(
  "(run with --planned to list what each advanced and new biome hosts that no earlier one does)",
);
