#!/usr/bin/env node
/* Coverage of the hand-made art in assets/park/ against the pack of docs/ART_PROMPTS.md (sections 5 to 8).
 *
 *   node tools/park_art_coverage.js           report: delivered, MISSING, EXTRA (delivered but not in the pack), wrong sizes
 *   node tools/park_art_coverage.js --json    the same as JSON (what tests/park-art.test.cjs reads)
 *
 * A file is "wrong sized" when its pixel size is not a whole multiple (1x, 2x, 4x, 8x...) of the cell the pack gives for it:
 * js/park/art.js reduces any such file to the same picture, but a file of another shape would be drawn squashed.
 * Sizes are read from the PNG header (no image library needed). Nothing is written.
 *
 * It also checks the PREPARED copies of assets/park/ready/ (made by tools/prepare_park_art.js): every delivered file must have its
 * 2x picture (ready/<group>/<id>.png, cell x 2) and, except for scenes/, its 1x picture (ready/1x/..., cell x 1); "no ready" lists
 * the files without one (the page then reduces the raw file itself, which it cannot do from file://), "ready wrong size" those whose
 * size is not the cell x resolution (stale: run node tools/prepare_park_art.js), "ready orphan" copies whose raw file is gone.
 */
const fs = require("fs");
const path = require("path");
const DIR = path.join(__dirname, "..", "assets", "park");

const words = (s) => s.split(" ");
const abc = (base) => ["a", "b", "c"].map((v) => `${base}-${v}`);
const pair = (list, a, b) => list.flatMap((i) => [`${i}-${a}`, `${i}-${b}`]);

/** The pack: group -> [{ id, cell: [w, h] }] (the cell in art pixels, docs/ART_PROMPTS.md section 3). */
function pack() {
  const out = {
    icons: [],
    items: [],
    biomes: [],
    tiles: [],
    props: [],
    buildings: [],
    scenes: [],
    fx: [],
  };
  const add = (g, ids, cell) => ids.forEach((id) => out[g].push({ id, cell }));
  add(
    "icons",
    words(
      "park residents team expedition evolve workshop pokedex edit parks achievements account help info lock close alert check sparkle",
    ),
    [16, 16],
  );
  add(
    "icons",
    words(
      "role-battler role-scout role-healer role-gatherer role-charmer pers-curious pers-calm pers-energetic pers-shy pers-protective temper-timid temper-curious temper-aggressive temper-territorial",
    ),
    [16, 16],
  );
  add(
    "icons",
    words(
      "st-burn st-poison st-slow st-soaked st-tired w-clear w-rain w-storm w-fog w-heat w-chill",
    ),
    [16, 16],
  );
  add(
    "icons",
    words(
      "res-research res-reputation res-herbs res-ore res-wood res-medicine res-bait res-tool res-stamina res-friendship res-steps res-clue res-sighting res-coin",
    ),
    [16, 16],
  );
  add(
    "icons",
    words(
      "ab-spot ab-soothe ab-forage ab-calm ab-power ach-trade ach-move ach-party ach-story",
    ),
    [16, 16],
  );
  // The Bag and Storage icons (section 11) and the rescue / sighting markers of the walk (section 12.4), delivered later.
  add("icons", words("bag storage mark-injured mark-rescued mark-sighting mark-objective mark-gate mark-landmark mark-leader"), [16, 16]);
  add("biomes", words("meadow forest lake cave power cold"), [24, 24]);
  add("items", words("ball-poke ball-great ball-ultra ball-master"), [24, 24]);
  add(
    "items",
    words(
      "fire_stone water_stone thunder_stone leaf_stone moon_stone sun_stone shiny_stone dusk_stone dawn_stone ice_stone oval_stone black_augurite peat_block " +
        "kings_rock metal_coat dragon_scale up_grade dubious_disc electirizer magmarizer protector reaper_cloth razor_claw razor_fang prism_scale deep_sea_tooth deep_sea_scale " +
        "sweet_apple tart_apple syrupy_apple sweet whipped_dream metal_alloy " +
        "cracked_pot chipped_pot masterpiece_teacup unremarkable_teacup auspicious_armor malicious_armor galarica_cuff galarica_wreath scroll_of_darkness scroll_of_waters",
    ),
    [24, 24],
  );
  add(
    "tiles",
    pair(
      words("bramble vines boulder block dirtwall gap deepwater gate"),
      "closed",
      "open",
    ),
    [16, 16],
  );
  for (const b of words("tree-oak tree-pine tree-berry tree-dead tree-frost"))
    add("props", abc(b), [32, 48]);
  for (const b of words("bush-round bush-flower rock-large rock-crystal"))
    add("props", abc(b), [24, 24]);
  for (const b of words(
    "rock-small flower-red flower-yellow flower-blue mushroom lily",
  ))
    add("props", abc(b), [16, 16]);
  for (const b of words("reed stalagmite")) add("props", abc(b), [16, 24]);
  add("props", abc("snowdrift"), [24, 16]);
  add(
    "props",
    words(
      "fence-post fence-rail fence-corner fence-gate path-dirt path-stone path-wood",
    ),
    [16, 16],
  );
  add("props", words("pond-small camp-lit camp-out"), [32, 32]);
  add(
    "props",
    words(
      "bench lamp sign feeder trough shelter nest toy-ball seesaw heater generator statue",
    ),
    [24, 24],
  );
  add(
    "props",
    pair(["site-berries", "site-ore", "site-wood", "site-cache"], "", "").length
      ? []
      : [],
    [24, 24],
  );
  add(
    "props",
    words(
      "site-berries-ripe site-berries-picked site-ore-full site-ore-mined site-wood-full site-wood-gathered site-cache-closed site-cache-open",
    ),
    [24, 24],
  );
  add(
    "props",
    words("site-herbs-ripe site-herbs-picked"),
    [16, 16],
  );
  // The only fx/ file of the pack that is asked for by name so far: an animated sparkle, 4 frames of 16 x 16 in one row.
  add("fx", ["hidden-glint"], [64, 16]);
  add("props", words("gate-return-open gate-start"), [32, 48]);
  add(
    "buildings",
    words(
      "welcome-center berry-garden care-center workshop research-lab nursery training-yard conservation-office trade-station",
    ).flatMap((i) => [i, i + "-construction"]),
    [48, 48],
  );
  add("scenes", words("meadow forest lake cave power cold"), [256, 96]);
  return out;
}

/** What is on disk: group -> { id: [w, h] } (pixels, read from each PNG header). */
function delivered() {
  const out = {};
  for (const g of fs.readdirSync(DIR)) {
    const d = path.join(DIR, g);
    if (g === "ready" || !fs.statSync(d).isDirectory()) continue; // ready/ holds prepared copies (tools/prepare_park_art.js)
    out[g] = {};
    for (const f of fs.readdirSync(d)) {
      if (!/\.png$/.test(f)) continue;
      const b = fs.readFileSync(path.join(d, f));
      out[g][f.slice(0, -4)] = [b.readUInt32BE(16), b.readUInt32BE(20)];
    }
  }
  return out;
}

/** The prepared copies on disk: "group/id@res" -> [w, h] (pixels, from each PNG header). */
function preparedFiles() {
  const out = {};
  for (const res of [1, 2]) {
    const root = path.join(DIR, "ready", res === 1 ? "1x" : "");
    if (!fs.existsSync(root)) continue;
    for (const g of fs.readdirSync(root)) {
      const d = path.join(root, g);
      if (g === "1x" || !fs.statSync(d).isDirectory()) continue;
      for (const f of fs.readdirSync(d))
        if (/\.png$/.test(f)) {
          const b = fs.readFileSync(path.join(d, f));
          out[`${g}/${f.slice(0, -4)}@${res}`] = [b.readUInt32BE(16), b.readUInt32BE(20)];
        }
    }
  }
  return out;
}

function report() {
  const want = pack(),
    have = delivered(),
    ready = preparedFiles(),
    r = { expected: 0, delivered: 0, missing: [], extra: [], wrongSize: [], noReady: [], readyWrongSize: [], readyOrphan: [] };
  for (const g of Object.keys(want)) {
    const ids = new Set();
    for (const { id, cell } of want[g]) {
      r.expected++;
      ids.add(id);
      const px = have[g] && have[g][id];
      if (!px) r.missing.push(`${g}/${id}`);
      else {
        r.delivered++;
        const k = px[0] / cell[0];
        if (!Number.isInteger(k) || px[1] !== cell[1] * k)
          r.wrongSize.push(
            `${g}/${id}: ${px[0]}x${px[1]} is not a multiple of ${cell[0]}x${cell[1]}`,
          );
        // its prepared copies: 2x always, 1x except for the backdrops of scenes/
        for (const res of g === "scenes" ? [2] : [1, 2]) {
          const rp = ready[`${g}/${id}@${res}`];
          if (!rp) r.noReady.push(`${g}/${id}@${res}x`);
          else if (rp[0] !== cell[0] * res || rp[1] !== cell[1] * res)
            r.readyWrongSize.push(`${g}/${id}@${res}x: ${rp[0]}x${rp[1]}, expected ${cell[0] * res}x${cell[1] * res}`);
        }
      }
    }
    for (const id of Object.keys(have[g] || {}))
      if (!ids.has(id)) r.extra.push(`${g}/${id}`);
  }
  for (const g of Object.keys(have))
    if (!want[g])
      for (const id of Object.keys(have[g])) r.extra.push(`${g}/${id}`);
  for (const k of Object.keys(ready)) {
    const [file, res] = k.split("@"),
      [g, id] = file.split("/");
    if (!(have[g] && have[g][id])) r.readyOrphan.push(`${file}@${res}x`);
  }
  return r;
}

/**
 * STEP 2 (docs/ART_PROMPTS.md section 13): the art of the six biomes opened or added by step 2 that is NOT delivered yet. It is kept apart
 * from `report().missing` on purpose: every one of these has a code-drawn fallback (emblem = the type glyph, backdrop = a gradient with
 * silhouettes, landmark and decoration = code-drawn pictures), so a missing file is a to-do, never a gap. Power Garden and Cold Reserve
 * already have their emblem and backdrop (`report()` checks those); what they lack is listed here too.
 * → { group: [{ id, cell }] } of what is not on disk, and `total` of all the asked ids.
 */
function pending() {
  const have = delivered(),
    out = {},
    all = { biomes: [], scenes: [], props: [] };
  const NEW = words("swamp highland coast desert");
  for (const b of NEW) {
    all.biomes.push({ id: b, cell: [24, 24] });
    all.scenes.push({ id: b, cell: [256, 96] });
  }
  // the landmarks of the six biomes (two states each; sizes of section 13.4)
  const LM = { pylon: [32, 48], obelisk: [32, 48], heart_mangrove: [48, 64], sky_cairn: [32, 48], tide_arch: [48, 48], sun_ruin: [48, 48] };
  for (const [id, cell] of Object.entries(LM)) all.props.push({ id: `lm-${id}`, cell }, { id: `lm-${id}-done`, cell });
  // the decoration of one biome (section 13.5): [id, cell, variants?]
  const DECOR = [
    ["tesla-coil", [24, 40]], ["pylon", [24, 48]], ["ice-pillar", [24, 40]], ["igloo", [32, 32]],
    ["tree-mangrove", [32, 48], 1], ["mangrove-root", [24, 20], 1], ["reed-cattail", [16, 24], 1], ["bush-fern", [20, 16], 1], ["lamp-bog", [24, 24]], ["mud-wallow", [32, 32]],
    ["rock-pillar", [24, 40], 1], ["rock-cairn", [16, 24], 1], ["flower-alpine", [16, 16], 1], ["climbing-wall", [32, 24]], ["wind-banner", [16, 32]], ["hot-spring", [32, 32]],
    ["tree-palm", [32, 48], 1], ["driftwood", [24, 16], 1], ["shells", [16, 16], 1], ["beach-umbrella", [24, 32]], ["tide-pool", [32, 32]], ["beacon", [16, 40]],
    ["tree-cactus", [32, 48], 1], ["bush-cactus", [24, 24], 1], ["rock-sandstone", [24, 40], 1], ["bones", [16, 16], 1], ["tumbleweed", [16, 16], 1], ["shade-awning", [32, 32]],
  ];
  for (const [id, cell, v] of DECOR) for (const n of v ? abc(id) : [id]) all.props.push({ id: n, cell });
  let total = 0;
  for (const g of Object.keys(all)) {
    out[g] = all[g].filter((e) => !(have[g] && have[g][e.id]));
    total += all[g].length;
  }
  out.total = total;
  return out;
}

/**
 * STEP 3 (docs/ART_PROMPTS.md section 14): the art of the eggs, the hatch flash and the trait icons that is NOT delivered yet. Every one has a
 * code-drawn fallback (js/park/egg-art.js), so a missing file is a to-do, never a gap. → { group: [{ id, cell }] } of what is not on disk, and `total`.
 */
function eggs() {
  const have = delivered(),
    all = { props: [], fx: [{ id: "fx-hatch", cell: [256, 32] }], icons: [] };
  const TYPES = words("normal fire water grass electric ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy");
  for (const t of TYPES) all.props.push({ id: `egg-${t}`, cell: [24, 24] });
  for (const id of ["egg-mystery", "egg-crack-1", "egg-crack-2", "egg-crack-3"]) all.props.push({ id, cell: [24, 24] });
  for (const id of ["icon-egg", ...words("quick_bond keen_scout swift_recovery green_thumb bright_mind sunny_mood").map((t) => "trait-" + t)]) all.icons.push({ id, cell: [16, 16] });
  const out = { total: 0 };
  for (const g of Object.keys(all)) {
    out[g] = all[g].filter((e) => !(have[g] && have[g][e.id]));
    out.total += all[g].length;
  }
  return out;
}

/**
 * STEP 4 (docs/ART_PROMPTS.md section 15): the art of the shiny encounters that is NOT delivered yet: the sparkle and reveal sheets, the star
 * icon and the catch badge. Every one has a code-drawn fallback (js/park/shiny-fx.js, the star of js/ui/icons.js), so a missing file is a to-do,
 * never a gap. → { group: [{ id, cell }] } of what is not on disk, and `total`.
 */
function shinies() {
  const have = delivered(),
    all = {
      fx: [
        { id: "fx-shiny-glint", cell: [192, 32] }, // 6 frames of 32 x 32
        { id: "fx-shiny-reveal", cell: [256, 32] }, // 8 frames of 32 x 32
      ],
      icons: [{ id: "icon-shiny", cell: [16, 16] }],
      items: [{ id: "badge-shiny", cell: [24, 24] }],
    };
  const out = { total: 0 };
  for (const g of Object.keys(all)) {
    out[g] = all[g].filter((e) => !(have[g] && have[g][e.id]));
    out.total += all[g].length;
  }
  return out;
}

/**
 * STEP 5 (docs/ART_PROMPTS.md section 16): the art of the research tree that is NOT delivered yet: one 16 x 16 icon per branch (the Research Lab's
 * own building art, buildings/research-lab and research-lab-construction, is already in the pack). Every icon has a code-drawn fallback
 * (js/park/art-ui.js), so a missing file is a to-do, never a gap. → { group: [{ id, cell }] } of what is not on disk, and `total`.
 */
function research() {
  const have = delivered(),
    all = { icons: words("research-habitat research-field research-care research-ops").map((id) => ({ id, cell: [16, 16] })) };
  const out = { total: 0 };
  for (const g of Object.keys(all)) {
    out[g] = all[g].filter((e) => !(have[g] && have[g][e.id]));
    out.total += all[g].length;
  }
  return out;
}

/**
 * STEP 6 (docs/ART_PROMPTS.md section 17): the art of the legend trails that is NOT delivered yet: the ten Guardian shrines (props, 48 x 48), the
 * aura strip (fx, 256 x 32), the crown icon and the seven clue icons (icons, 16 x 16). Every one has a code-drawn fallback, so a missing file is a to-do,
 * never a gap. The ids come from the tables of the game (the shrines from decor-config.js, the clues from legends-config.js).
 * → { group: [{ id, cell }] } of what is not on disk, and `total`.
 */
function legends() {
  const have = delivered(),
    G = loadGame();
  const all = {
    props: G.DecorConfig.SHRINE.biomes.map((b) => ({ id: G.DecorConfig.SHRINE.idOf(b), cell: [48, 48] })),
    fx: [{ id: "fx-guardian-aura", cell: [256, 32] }],
    icons: ["icon-legend", ...G.LegendsConfig.CLUES.kinds.map((k) => "clue-" + k.id)].map((id) => ({ id, cell: [16, 16] })),
  };
  const out = { total: 0 };
  for (const g of Object.keys(all)) {
    out[g] = all[g].filter((e) => !(have[g] && have[g][e.id]));
    out.total += all[g].length;
  }
  return out;
}

/**
 * STEP 7 (docs/ART_PROMPTS.md section 18): the optional art of the favourite partner: one 16 x 16 icon, `icons/mark-partner`, the heart over the partner's head
 * (js/park/bubbles.js draws a code-drawn heart until it is delivered). → { icons: [{ id, cell }] } of what is not on disk, and `total`.
 */
function partner() {
  const have = delivered(),
    all = { icons: [{ id: "mark-partner", cell: [16, 16] }] };
  const out = { total: 0 };
  for (const g of Object.keys(all)) {
    out[g] = all[g].filter((e) => !(have[g] && have[g][e.id]));
    out.total += all[g].length;
  }
  return out;
}

/** The two tables of the legend trails read headless (no DOM): the decoration catalog and the trail table. */
function loadGame() {
  const vm = require("vm"),
    sb = { console };
  sb.window = sb;
  vm.createContext(sb);
  for (const f of ["js/core/util.js", "js/park/decor-config.js", "js/park/legends-config.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), sb, { filename: f });
  return vm.runInContext("G.Park", sb);
}

module.exports = { pack, delivered, report, pending, eggs, shinies, research, legends, partner };
if (require.main === module) {
  const r = report();
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 1));
  else {
    console.log(`pack: ${r.expected} ids, delivered ${r.delivered}`);
    console.log(
      `missing (${r.missing.length}): ${r.missing.join(", ") || "none"}`,
    );
    console.log(
      `extra, not in the pack (${r.extra.length}): ${r.extra.join(", ") || "none"}`,
    );
    console.log(
      `wrong size (${r.wrongSize.length}): ${r.wrongSize.join("; ") || "none"}`,
    );
    console.log(
      `no prepared copy in ready/ (${r.noReady.length}): ${r.noReady.slice(0, 10).join(", ") || "none"}${r.noReady.length > 10 ? ", ..." : ""}${r.noReady.length ? "  -> node tools/prepare_park_art.js" : ""}`,
    );
    console.log(
      `prepared copy of the wrong size (${r.readyWrongSize.length}): ${r.readyWrongSize.join("; ") || "none"}; orphans (${r.readyOrphan.length}): ${r.readyOrphan.join(", ") || "none"}`,
    );
    console.log(
      "not in the pack at all: the fx group (docs/ART_PROMPTS.md section 8) and the hazard animations (7.2) have no files yet.",
    );
    const eg = eggs();
    console.log(
      `step 3 art (eggs) not delivered yet (code-drawn until then; docs/ART_PROMPTS.md section 14): ${Object.keys(eg).filter((g) => g !== "total").reduce((n, g) => n + eg[g].length, 0)} of ${eg.total} ids`,
    );
    const sh = shinies();
    console.log(
      `step 4 art (shiny encounters) not delivered yet (code-drawn until then; docs/ART_PROMPTS.md section 15): ${Object.keys(sh).filter((g) => g !== "total").reduce((n, g) => n + sh[g].length, 0)} of ${sh.total} ids`,
    );
    const rs = research();
    console.log(
      `step 5 art (research tree) not delivered yet (code-drawn until then; docs/ART_PROMPTS.md section 16): ${rs.icons.length} of ${rs.total} ids`,
    );
    const lg = legends();
    console.log(
      `step 6 art (legend trails) not delivered yet (code-drawn until then; docs/ART_PROMPTS.md section 17): ${lg.props.length + lg.fx.length + lg.icons.length} of ${lg.total} ids`,
    );
    const pt = partner();
    console.log(
      `step 7 art (favourite partner, optional) not delivered yet (a code-drawn heart until then; docs/ART_PROMPTS.md section 18): ${pt.icons.length} of ${pt.total} ids`,
    );
    const pe = pending();
    console.log(
      `step 2 art not delivered yet (code-drawn until then; docs/ART_PROMPTS.md section 13): ${Object.keys(pe).filter((g) => g !== "total").reduce((n, g) => n + pe[g].length, 0)} of ${pe.total} ids: ` +
        Object.keys(pe).filter((g) => g !== "total").map((g) => `${g} ${pe[g].length}`).join(", "),
    );
  }
}
