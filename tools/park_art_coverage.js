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

module.exports = { pack, delivered, report };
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
  }
}
