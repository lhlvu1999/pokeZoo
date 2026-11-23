#!/usr/bin/env node
/* Turns docs/ART_PROMPTS.md into one ready-to-paste prompt per asset.
 *
 *   node tools/gen_art_prompts.js                 write art-prompts/index.html (searchable page, copy buttons)
 *   node tools/gen_art_prompts.js --list          list every asset id with its size and file
 *   node tools/gen_art_prompts.js ball-poke       print the prompt of one asset (pipe it: | pbcopy)
 *   node tools/gen_art_prompts.js --group icons   print every prompt of a folder (icons, items, tiles, ...)
 *   node tools/gen_art_prompts.js --todo          only assets whose PNG is not under assets/park/ yet
 *   node tools/gen_art_prompts.js --biome Forest  ground biome used by the obstacle tiles (default Meadow)
 *
 * The markdown stays the single source of truth: edit docs/ART_PROMPTS.md (tables, templates,
 * master style block) and run this again. Nothing here is shipped to players (art-prompts/ is
 * git-ignored), and no dependency is needed.
 */
const fs = require("fs"),
  path = require("path");

const ROOT = path.join(__dirname, "..");
const DOC = path.join(ROOT, "docs", "ART_PROMPTS.md");
const ASSETS = path.join(ROOT, "assets", "park");
const OUT_DIR = path.join(ROOT, "art-prompts");

// ---------- CLI ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const OPTION_VALUES = new Set([opt("--group"), opt("--biome"), opt("--from")].filter(Boolean));
const idsRequested = argv.filter(
  (a) => !a.startsWith("--") && !OPTION_VALUES.has(a),
);
const DEFAULT_BIOME = opt("--biome", "Meadow");

const BIOME_NAMES = {
  meadow: "Meadow",
  forest: "Forest",
  lake: "Lake",
  cave: "Cave",
  power: "Power Garden",
  cold: "Cold Reserve",
  swamp: "Swamp",
  highland: "Highland",
  coast: "Coast",
  desert: "Desert",
};
const SCALE = 8; // "generate at" factor from the doc's section 3 (scene backdrops use 4)

// ---------- markdown parsing ----------
const md = fs.readFileSync(DOC, "utf8").replace(/\r\n/g, "\n");

/** Splits the document into sections keyed by their leading number ("6.1", "7.4", "8", ...). */
function splitSections(text) {
  const sections = {};
  let key = null;
  for (const line of text.split("\n")) {
    const h = /^#{2,3}\s+(\d+(?:\.\d+)?)\.?\s/.exec(line);
    if (h) {
      key = h[1];
      sections[key] = [];
    }
    if (key) sections[key].push(line);
  }
  return Object.fromEntries(
    Object.entries(sections).map(([k, v]) => [k, v.join("\n")]),
  );
}

const codeBlocks = (text) =>
  [...text.matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1].trim());

/** Every pipe table in `text` as an array of {header(lowercase): cell} rows. */
function tables(text) {
  const out = [];
  let block = [];
  const flush = () => {
    if (block.length >= 3) {
      const cells = (l) =>
        l
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const head = cells(block[0]).map((h) => h.toLowerCase());
      out.push(
        block.slice(2).map((l) => {
          const c = cells(l);
          return Object.fromEntries(head.map((h, i) => [h, c[i] || ""]));
        }),
      );
    }
    block = [];
  };
  for (const line of text.split("\n")) {
    if (line.trim().startsWith("|")) block.push(line);
    else flush();
  }
  flush();
  return out;
}

const backticked = (cell) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
const sizeIn = (text) => {
  const m = /(\d+)\s*x\s*(\d+)/i.exec(text || "");
  return m ? [Number(m[1]), Number(m[2])] : null;
};

const sections = splitSections(md);
const need = (key) => {
  if (!sections[key])
    throw new Error(`docs/ART_PROMPTS.md: section ${key} not found`);
  return sections[key];
};

// Master style block and negative prompt come from section 2, so they are never duplicated here.
const sec2 = need("2");
const MASTER = codeBlocks(sec2)[0];
const NEGATIVE = (/Negative prompt[^`]*`([^`]+)`/.exec(sec2) || [])[1];
if (!MASTER || !NEGATIVE)
  throw new Error(
    "docs/ART_PROMPTS.md: master style block or negative prompt missing in section 2",
  );

const TEMPLATES = {
  icon: codeBlocks(need("6.1"))[0],
  emblem: codeBlocks(need("6.2"))[0],
  ball: codeBlocks(need("6.9"))[0],
  item: codeBlocks(need("6.10"))[0],
  tile: codeBlocks(need("7.1"))[0],
  building: codeBlocks(need("7.5"))[0],
  scene: codeBlocks(need("8"))[0],
};

// Groups the doc gives no template for: kept here, in the same words and shape as the doc's ones.
TEMPLATES.prop =
  "{MASTER STYLE BLOCK} A {W}x{H} pixel art map object: {SUBJECT}. Standing on the ground, the base touches the bottom row and is centered horizontally, slight 3/4 top-down view.";
TEMPLATES.seamless =
  "{MASTER STYLE BLOCK} A {W}x{H} pixel art top-down map tile: {SUBJECT}. Seamless on all four edges, it must tile 3 x 3 without a visible seam.";
TEMPLATES.strip =
  "{MASTER STYLE BLOCK} A pixel art animation strip of {FRAMES} frames laid out side by side in a single row, left to right, each frame exactly {W}x{H} (the whole strip is {SW}x{H}): {SUBJECT}. The same palette and the same anchor position in every frame, a smooth loop, transparent background.";

// ---------- asset building ----------
/** @type {Array<{id:string, group:string, section:string, folder:string, w:number, h:number, frames:number, scale:number, note:string, prompt:string}>} */
const assets = [];

function fill(template, vars) {
  const text = template
    .replace(/\{MASTER STYLE BLOCK\}/g, MASTER)
    .replace(/\{(\w+)\}/g, (all, k) => (k in vars ? String(vars[k]) : all));
  const leftover = /\{[A-Z ]+\}/.exec(text);
  if (leftover)
    throw new Error(
      `unfilled placeholder ${leftover[0]} in: ${template.slice(0, 60)}...`,
    );
  return text;
}

/**
 * Adds one asset. `template` is a TEMPLATES key; with `frames` > 1 the strip template wraps the
 * subject (the doc says animated frames go side by side in one row).
 */
function add({
  id,
  group,
  section,
  folder,
  size,
  subject,
  template,
  frames = 1,
  vars = {},
  scale = SCALE,
  note = "",
  object = null, // several files that are the same object (states, variants) share this key
  label = "", // what makes this file different from its siblings ("open", "variant B", ...)
  cellText = subject, // description used when the siblings are merged into one sheet prompt
}) {
  // The doc sometimes names a file with its folder ("fx/hidden-glint"): the prefix wins.
  if (id.includes("/")) [folder, id] = [id.split("/")[0], id.split("/").slice(1).join("/")];
  const [w, h] = size;
  const animated = frames > 1;
  const base = {
    SUBJECT: subject,
    W: w,
    H: h,
    FRAMES: frames,
    SW: w * frames,
    BIOME: DEFAULT_BIOME,
    ...vars,
  };
  const prompt = fill(animated ? TEMPLATES.strip : TEMPLATES[template], base);
  assets.push({
    id,
    group,
    section,
    folder,
    w: w * frames,
    h,
    cellW: w,
    frames,
    scale,
    note,
    prompt,
    template,
    object,
    label,
    cellText,
  });
}

// 6.1 navigation icons and the other 16x16 icon sets, which the doc says use the same template.
const ICON_SECTIONS = ["6.1", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8"];
for (const key of ICON_SECTIONS) {
  const title = need(key)
    .split("\n")[0]
    .replace(/^#+\s+[\d.]+\s*/, "");
  for (const table of tables(need(key))) {
    for (const row of table) {
      add({
        id: backticked(row.id)[0],
        group: title,
        section: key,
        folder: "icons",
        size: [16, 16],
        subject: row.subject,
        template: "icon",
      });
    }
  }
}

// Newer icon tables use the same 16x16 icon template: the Bag/Storage icons of section 11 and the
// rescue/sighting markers of 12.4. Their rows may mention frames ("2 frames pulsing"): the static
// icon is the first frame, so that wording is dropped from the prompt.
const NEW_ICON_TABLES = [
  { section: "11", group: "New icons: Bag and Storage" },
  { section: "12.4", group: "Rescue and sighting markers" },
];
for (const { section, group } of NEW_ICON_TABLES) {
  for (const table of tables(need(section))) {
    if (!table[0] || !("id" in table[0]) || !("subject" in table[0])) continue; // other tables of the section
    for (const row of table) {
      add({
        id: backticked(row.id)[0],
        group,
        section,
        folder: "icons",
        size: [16, 16],
        subject: row.subject.replace(/,?\s*(gently pulsing\s*)?\(?\d+ frames\)?( bobbing)?/, ""),
        template: "icon",
        note: /\d+ frames/.test(row.subject) ? "The doc wants 2 frames; this is the single static icon (frame 1)." : "",
      });
    }
  }
}

// 6.2 biome emblems: the template has a {BIOME} slot and the table gives the scene inside the medal.
for (const row of tables(need("6.2"))[0]) {
  const id = backticked(row.id)[0];
  const biome = BIOME_NAMES[id] || id;
  add({
    id,
    group: "Biome emblems",
    section: "6.2",
    folder: "biomes",
    size: [24, 24],
    subject: row["scene inside the medal"],
    template: "emblem",
    vars: { BIOME: biome },
  });
  const last = assets[assets.length - 1];
  last.prompt = last.prompt.replace(
    /small landscape scene inside it/,
    `small landscape scene inside it: ${row["scene inside the medal"]}`,
  );
}

// 6.9 balls and their animations (the animation bullets carry the frame count and cell size).
for (const row of tables(need("6.9"))[0]) {
  add({
    id: backticked(row.id)[0],
    group: "Balls",
    section: "6.9",
    folder: "items",
    size: [24, 24],
    subject: row.subject,
    template: "ball",
  });
}
{
  const sec = need("6.9");
  const cell = sizeIn((/16 x 16 per frame/.exec(sec) || [""])[0]) || [16, 16];
  for (const m of sec.matchAll(/^- `([^`]+)`: (\d+) frames of (.+?)\.?$/gm)) {
    add({
      id: m[1],
      group: "Ball animations",
      section: "6.9",
      folder: "fx",
      size: cell,
      frames: Number(m[2]),
      subject: `a classic red-topped, white-bottomed capture sphere, ${m[3]}`,
      template: "strip",
    });
  }
}

// 6.10 evolution items (several tables, one per subgroup).
for (const table of tables(need("6.10"))) {
  for (const row of table) {
    add({
      id: backticked(row.id)[0],
      group: "Evolution items",
      section: "6.10",
      folder: "items",
      size: [24, 24],
      subject: row.subject,
      template: "item",
    });
  }
}

// 7.1 obstacles: a closed and an open state per row.
for (const row of tables(need("7.1"))[0]) {
  const id = backticked(row.id)[0];
  const closed = row.closed;
  const open = row["open (after it is cleared)"];
  for (const [state, text, other] of [
    ["closed", closed, open],
    ["open", open, closed],
  ]) {
    add({
      id: `${id}-${state}`,
      group: "Obstacles",
      section: "7.1",
      folder: "tiles",
      size: [16, 16],
      subject: text,
      template: "tile",
      object: id,
      label: state,
      note: `Pair with ${id}-${state === "closed" ? "open" : "closed"} (${other}): same size and base position.`,
    });
  }
}

// 7.2 hazards: 4 looping frames in one row.
for (const row of tables(need("7.2"))[0]) {
  add({
    id: backticked(row.id)[0],
    group: "Hazards",
    section: "7.2",
    folder: "tiles",
    size: [16, 16],
    frames: 4,
    subject: row.subject,
    template: "strip",
  });
}

// 7.3 resource sites, camp and gates: the "States" column lists the suffixes (or "animated"/"single").
for (const row of tables(need("7.3"))[0]) {
  const id = backticked(row.id)[0];
  const size = sizeIn(row.cell);
  const states = backticked(row.states).map((s) => s.replace(/^-/, ""));
  const frames = Number((/(\d+) frames/.exec(row.subject) || [])[1] || 1);
  const subject = row.subject.replace(/,?\s*\d+ frames/, "");
  if (!states.length) {
    add({
      id,
      group: "Sites, camp and gates",
      section: "7.3",
      folder: "props",
      size,
      frames,
      subject,
      template: "prop",
    });
    continue;
  }
  for (const state of states) {
    add({
      id: `${id}-${state}`,
      group: "Sites, camp and gates",
      section: "7.3",
      folder: "props",
      size,
      subject: `${subject}, shown in its "${state}" state`,
      template: "prop",
      object: states.length > 1 ? id : null,
      label: state,
      cellText: subject,
      note:
        states.length > 1
          ? `Keep the same size and base position as the other state(s): ${states.join(", ")}.`
          : "",
    });
  }
}

// 7.4 decoration: variants -a/-b/-c for the first table, furniture (several ids per cell) in the second.
{
  const [decor, furniture] = tables(need("7.4"));
  for (const row of decor) {
    const id = backticked(row["id (variants `-a`, `-b`, `-c`)"])[0];
    const size = sizeIn(row.size);
    for (const v of ["a", "b", "c"]) {
      add({
        id: `${id}-${v}`,
        group: "Park decoration",
        section: "7.4",
        folder: "props",
        size,
        subject: `${row.subject} (variant ${v.toUpperCase()} of three: same palette, but a clearly different silhouette from the other variants), found in: ${row.biome}`,
        template: "prop",
        object: id,
        label: `variant ${v.toUpperCase()}`,
        cellText: `${row.subject}, found in: ${row.biome}`,
      });
    }
  }
  for (const row of furniture) {
    const cell = Object.values(row)[0];
    const ids = backticked(cell).filter((s) => /^[a-z][a-z0-9-]*$/.test(s));
    const size = sizeIn(cell) || [24, 24];
    const seamless = /seamless/i.test(cell);
    for (const id of ids) {
      add({
        id,
        group: "Park furniture",
        section: "7.4",
        folder: "props",
        size,
        subject:
          ids.length > 1
            ? `a ${id.replace(/-/g, " ")} piece, part of this set: ${row.subject}`
            : row.subject,
        template: seamless ? "seamless" : "prop",
      });
    }
  }
}

// 7.5 buildings: each also needs a -construction version.
for (const row of tables(need("7.5"))[0]) {
  const id = backticked(row.id)[0];
  add({
    id,
    group: "Buildings",
    section: "7.5",
    folder: "buildings",
    size: [48, 48],
    subject: row.subject,
    template: "building",
    object: id,
    label: "finished",
  });
  add({
    id: `${id}-construction`,
    group: "Buildings (under construction)",
    section: "7.5",
    folder: "buildings",
    size: [48, 48],
    subject: `the same building as "${row.subject}", but still under construction: wooden scaffolding, a half-built roof, a pile of planks and bricks, no door yet`,
    template: "building",
    object: id,
    label: "under construction",
    cellText: `the same building, but still under construction: wooden scaffolding, a half-built roof, a pile of planks and bricks, no door yet`,
    note: `Same size, outline style and base position as ${id}.`,
  });
}

// 8 effects (one row can list several ids that share the subject) and scene backdrops.
for (const row of tables(need("8"))[0]) {
  const size = sizeIn(row.size);
  const frames = Number(row.frames);
  for (const id of backticked(row.id)) {
    add({
      id,
      group: "Effects",
      section: "8",
      folder: "fx",
      size,
      frames,
      subject: row.subject,
      template: "strip",
    });
  }
}
for (const m of need("8").matchAll(/`scenes\/(\w+)\.png`/g)) {
  const id = m[1];
  add({
    id,
    group: "Scene backdrops",
    section: "8",
    folder: "scenes",
    size: [256, 96],
    scale: 4,
    subject: "",
    template: "scene",
    vars: { BIOME: BIOME_NAMES[id] || id },
  });
}

// 13 New biomes (step 2): emblems and backdrops of the four new biomes, the landmarks, the decoration of one biome each and the new hazards.
{
  const [emblems, backdrops, landmarks, decor, singles, hazards] = ["13.2", "13.3", "13.4", "13.5", "13.5", "13.6"].map((k, i) =>
    tables(need(k))[i === 4 ? 1 : 0],
  );
  for (const row of emblems) {
    const id = backticked(row.id)[0];
    add({ id, group: "New biomes: emblems", section: "13.2", folder: "biomes", size: [24, 24], subject: row["scene inside the medal"], template: "emblem", vars: { BIOME: BIOME_NAMES[id] || id } });
    const last = assets[assets.length - 1];
    last.prompt = last.prompt.replace(/small landscape scene inside it/, `small landscape scene inside it: ${row["scene inside the medal"]}`);
  }
  for (const row of backdrops) {
    const id = backticked(row.id)[0];
    add({ id, group: "New biomes: backdrops", section: "13.3", folder: "scenes", size: [256, 96], scale: 4, subject: "", template: "scene", vars: { BIOME: BIOME_NAMES[id] || id } });
    assets[assets.length - 1].prompt += ` The distance and the ground: ${row["distance (two parallax layers) and the ground strip"]}.`;
  }
  for (const row of landmarks) {
    const [base, done] = backticked(row.id);
    const size = sizeIn(row.size);
    for (const [id, text, state] of [[base, row.subject.replace(/; done:.*$/, ""), "idle"], [done, `${row.subject.replace(/; done:.*$/, "")}, after the team surveyed it: ${(/; done: (.*)$/.exec(row.subject) || [])[1]}`, "done"]]) {
      add({
        id,
        group: "New biomes: landmarks",
        section: "13.4",
        folder: "props",
        size,
        subject: `a landmark of a Pokemon sanctuary expedition, a special, slightly mystical place with a small glowing detail: ${text}`,
        template: "prop",
        object: base,
        label: state,
        cellText: text,
        note: "Same size and base position as its other state (-done).",
      });
    }
  }
  for (const row of decor) {
    const id = backticked(row["id (variants `-a`, `-b`, `-c`)"])[0];
    const size = sizeIn(row.size);
    for (const v of ["a", "b", "c"])
      add({
        id: `${id}-${v}`,
        group: "New biomes: decoration",
        section: "13.5",
        folder: "props",
        size,
        subject: `${row.subject} (variant ${v.toUpperCase()} of three: same palette, but a clearly different silhouette from the other variants), found in: ${row.biome}`,
        template: "prop",
        object: id,
        label: `variant ${v.toUpperCase()}`,
        cellText: `${row.subject}, found in: ${row.biome}`,
      });
  }
  for (const row of singles) {
    const cell = Object.values(row)[0];
    const id = backticked(cell)[0];
    add({ id, group: "New biomes: furniture and terrain items", section: "13.5", folder: "props", size: sizeIn(cell) || [24, 24], subject: row.subject, template: "prop" });
  }
  for (const row of hazards)
    add({ id: backticked(row.id)[0], group: "New biomes: hazards", section: "13.6", folder: "tiles", size: [16, 16], frames: 4, subject: row.subject, template: "strip" });
}

// 14 Eggs, the Nursery and traits (step 3): the typed eggs, the mystery egg and its cracks, the hatch flash and the icons.
{
  TEMPLATES.egg = codeBlocks(need("14.2"))[0];
  for (const row of tables(need("14.2"))[0]) {
    const id = backticked(row.id)[0];
    add({ id, group: "Eggs: by type", section: "14.2", folder: "props", size: [24, 24], subject: row.subject, template: "egg", vars: { TYPE: id.replace(/^egg-/, "") } });
  }
  for (const row of tables(need("14.3"))[0]) {
    const id = backticked(row.id)[0];
    add({ id, group: "Eggs: mystery and cracks", section: "14.3", folder: "props", size: [24, 24], subject: row.subject, template: "egg", vars: { TYPE: "neutral" } });
  }
  for (const row of tables(need("14.4"))[0])
    add({ id: backticked(row.id)[0], group: "Eggs: hatch flash", section: "14.4", folder: "fx", size: [32, 32], frames: 8, subject: row.subject, template: "strip" });
  for (const row of tables(need("14.5"))[0])
    add({ id: backticked(row.id)[0], group: "Eggs: icons", section: "14.5", folder: "icons", size: [16, 16], subject: row.subject, template: "icon" });
}

// ---------- output helpers ----------
const fileOf = (a) => `${a.folder}/${a.id}.png`;
/** Every PNG an entry stands for: one file, or all the files of a merged sheet. */
const filesOf = (a) => (a.members ? a.members.map(fileOf) : [fileOf(a)]);
const isDone = (a) =>
  filesOf(a).every((f) => fs.existsSync(path.join(ASSETS, f)));
const specOf = (a) => {
  const cell = a.members
    ? `${a.members.length} cells of ${a.cellW}x${a.h}`
    : a.frames > 1
      ? `${a.frames} frames of ${a.cellW}x${a.h}`
      : `${a.w}x${a.h}`;
  const kind = a.members ? "sheet " : "";
  return `${kind}${a.w}x${a.h} px (${cell}); generate at ${a.w * a.scale}x${a.h * a.scale} and reduce with nearest-neighbor`;
};

// Duplicate ids would silently overwrite each other in the page and the CLI.
{
  const seen = new Set();
  for (const a of assets) {
    const key = fileOf(a);
    if (seen.has(key)) throw new Error(`duplicate asset ${key}`);
    seen.add(key);
  }
}

// ---------- one prompt per object ----------
// States and variants of the same object (bramble closed/open, oak A/B/C, a building and its
// construction site, ...) are asked for as ONE sprite sheet, so the AI keeps them consistent.
// `--separate` brings back one prompt per file.
const KIND = {
  tile: () =>
    `a top-down map tile on a ${DEFAULT_BIOME} ground colour, seamless, readable at 32x32`,
  prop: () =>
    "a map object standing on the ground, its base touches the bottom row and is centered horizontally, slight 3/4 top-down view",
  building: () =>
    "a top-down 3/4 view building, a small cozy sanctuary with a visible door facing the viewer and the roof in the upper half",
};
const noDot = (t) => t.replace(/\.$/, "");

function mergeSheet(members) {
  const [first] = members;
  const n = members.length;
  if (!KIND[first.template])
    throw new Error(`cannot merge template ${first.template}`);
  if (members.some((m) => m.cellW !== first.cellW || m.h !== first.h))
    throw new Error(`${first.object}: members have different sizes`);
  const texts = members.map((m) => noDot(m.cellText));
  const labels = members.map((m) => m.label);
  const sameText = texts.every((t) => t === texts[0]);
  const variants = labels.every((l) => l.startsWith("variant"));
  let cells;
  if (sameText && variants) {
    // Variants: same thing drawn differently so the park does not look repeated.
    cells = `The subject of every cell: ${texts[0]}. The ${n} cells are ${n} different variants (${labels.join(", ")}): same palette, but a clearly different silhouette in each.`;
  } else if (sameText) {
    // States: the same object, only its state changes.
    cells = members
      .map(
        (m, i) =>
          `Cell ${i + 1}: ${texts[i]}, shown in its "${m.label}" state.`,
      )
      .join(" ");
  } else {
    cells = members
      .map((m, i) => `Cell ${i + 1} (${m.label}): ${texts[i]}.`)
      .join(" ");
  }
  const prompt =
    `${MASTER} A pixel art sprite sheet with ${n} versions of the same object, ${KIND[first.template]()}. ` +
    `The ${n} cells sit side by side in a single row, left to right, each exactly ${first.cellW}x${first.h} ` +
    `(the whole sheet is ${first.cellW * n}x${first.h}), no gaps and no labels, with the same size, outline style, palette and base position in every cell. ${cells}`;
  return {
    id: first.object,
    group: first.group,
    section: first.section,
    folder: first.folder,
    w: first.cellW * n,
    h: first.h,
    cellW: first.cellW,
    frames: 1,
    scale: first.scale,
    members,
    note: `One sheet, then save each cell as its own file, left to right: ${members.map((m) => `${fileOf(m)} (${m.label})`).join(", ")}.`,
    prompt,
  };
}

function mergeObjects(list) {
  const byObject = new Map();
  for (const a of list) {
    if (!a.object) continue;
    const key = `${a.folder}/${a.object}`;
    if (!byObject.has(key)) byObject.set(key, []);
    byObject.get(key).push(a);
  }
  const done = new Set();
  const out = [];
  for (const a of list) {
    const key = a.object && `${a.folder}/${a.object}`;
    const members = key && byObject.get(key);
    if (!members || members.length < 2) out.push(a);
    else if (!done.has(key)) {
      done.add(key);
      out.push(mergeSheet(members));
    }
  }
  return out;
}

const entries = flag("--separate") ? assets : mergeObjects(assets);

// ---------- CLI modes ----------
let selected = entries;
if (flag("--todo")) selected = selected.filter((a) => !isDone(a));
if (opt("--group"))
  selected = selected.filter((a) => a.folder === opt("--group"));

// --json: the work list for the image generator (tools/art_postprocess.py finishes each result).
// --from <id> starts at that entry; --animated also includes animation strips (the AI draws those badly).
if (flag("--json")) {
  const nearestAspect = (w, h) => {
    const r = w / h;
    return r >= 1.6
      ? "16:9"
      : r >= 1.15
        ? "4:3"
        : r > 0.85
          ? "1:1"
          : r > 0.6
            ? "3:4"
            : "9:16";
  };
  const forProvider = (text, opaque) =>
    text
      // The image provider rejects franchise names: describe the look instead.
      .replace(
        /in the style of Pokemon Mystery Dungeon \(Explorers of Sky\) menu and dungeon art/g,
        "in a retro 16-bit console RPG style",
      )
      .replace(/Pokemon Mystery Dungeon/g, "retro 16-bit RPG")
      .replace(/Pokemon/g, "creature")
      .replace(/(on a |, )?transparent background/g, opaque ? "" : " on the flat magenta #ff00ff background")
      .replace(
        /no background \(transparent\)/g,
        opaque
          ? "a full scene"
          : "the background is one perfectly flat solid pure magenta color #ff00ff with nothing else on it, no shadow on it",
      ) +
    " Very simple bold shapes, few details, chunky large visible pixels, no text.";
  let list = entries.filter((a) => !opt("--group") || a.folder === opt("--group"));
  if (opt("--from")) {
    const i = list.findIndex(
      (a) =>
        a.id === opt("--from") ||
        filesOf(a).some((f) => f.includes(`/${opt("--from")}.png`)),
    );
    if (i < 0) throw new Error(`--from: unknown asset ${opt("--from")}`);
    list = list.slice(i);
  }
  if (flag("--todo")) list = list.filter((a) => !isDone(a));
  const rows = list
    .map((a) => {
      const files = filesOf(a).map((f) => f.replace(/\.png$/, ""));
      const frames = a.frames || 1;
      const cells = a.members ? a.members.length : 1;
      const cellW = a.members ? a.cellW : a.cellW; // width of ONE cell, or of one animation frame
      const animated = frames > 1;
      const opaque = a.folder === "scenes";
      const size = animated ? `${cellW * frames}x${a.h}` : `${cellW}x${a.h}`;
      return {
        id: a.id,
        out: files.join(","),
        size,
        scale: a.scale,
        align: ["props", "buildings"].includes(a.folder) ? "bottom" : "center",
        opaque,
        animated,
        aspect: nearestAspect(cellW * cells * (animated ? frames : 1), a.h),
        rawName: `raw-${a.folder}-${a.id}.png`,
        imagePrompt: forProvider(a.prompt, opaque),
      };
    })
    .filter((r) => flag("--animated") || !r.animated);
  console.log(JSON.stringify(rows, null, 1));
  process.exit(0);
}

if (flag("--list")) {
  for (const a of selected)
    console.log(
      `${isDone(a) ? "[x]" : "[ ]"} ${(a.members ? `${a.folder}/${a.id} (sheet)` : fileOf(a)).padEnd(44)} ${a.w}x${a.h}${a.frames > 1 ? ` (${a.frames}f)` : ""}`,
    );
  console.log(
    `\n${selected.length} prompts, ${selected.filter(isDone).length} delivered`,
  );
  process.exit(0);
}

if (idsRequested.length) {
  for (const id of idsRequested) {
    const bare = id.replace(/\.png$/, "");
    const a =
      entries.find((x) => x.id === bare) ||
      entries.find((x) =>
        filesOf(x).some((f) => f.replace(/\.png$/, "") === bare),
      ) ||
      entries.find((x) => x.members?.some((m) => m.id === bare));
    if (!a) {
      console.error(`unknown asset "${id}" (try --list)`);
      process.exit(1);
    }
    console.log(a.prompt);
    if (a.note) console.log(`\n(${a.note})`);
    console.log(`\nNegative prompt: ${NEGATIVE}`);
    console.error(`# ${filesOf(a).join(", ")}: ${specOf(a)}`);
  }
  process.exit(0);
}

if (opt("--group")) {
  for (const a of selected) {
    console.log(`### ${filesOf(a).join(", ")}  (${specOf(a)})\n${a.prompt}\n`);
  }
  console.log(`Negative prompt: ${NEGATIVE}`);
  process.exit(0);
}

// ---------- HTML page ----------
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const byGroup = new Map();
for (const a of selected) {
  if (!byGroup.has(a.group)) byGroup.set(a.group, []);
  byGroup.get(a.group).push(a);
}

const cards = [...byGroup.entries()]
  .map(([group, list]) => {
    const body = list
      .map(
        (a) => `
    <article class="card${isDone(a) ? " done" : ""}" data-search="${esc(`${a.id} ${filesOf(a).join(" ")} ${a.group} ${a.prompt}`.toLowerCase())}">
      <header>
        <b>${esc(a.id)}</b>
        <span class="file">${esc(
          filesOf(a)
            .map((f) => `assets/park/${f}`)
            .join("  "),
        )}</span>
        <span class="badge">${isDone(a) ? "delivered" : "todo"}</span>
      </header>
      <p class="spec">${esc(specOf(a))}</p>
      <pre class="prompt">${esc(a.prompt)}</pre>
      ${a.note ? `<p class="note">${esc(a.note)}</p>` : ""}
      <div class="actions">
        <button data-copy="prompt">Copy prompt</button>
        <button data-copy="negative">Copy negative prompt</button>
      </div>
    </article>`,
      )
      .join("");
    return `<section><h2>${esc(group)} <small>${list.length}</small></h2>${body}</section>`;
  })
  .join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Pokemon Park: art prompts</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body{font:14px/1.4 system-ui,sans-serif;background:#10162b;color:#e8eefc;margin:0;padding:16px 24px 64px}
  h1{margin:0 0 4px} h2{margin:32px 0 8px;border-bottom:2px solid #2c519f;padding-bottom:4px} h2 small{color:#8fa6dd;font-weight:400}
  .bar{position:sticky;top:0;background:#10162bee;padding:8px 0;display:flex;gap:12px;align-items:center;z-index:2}
  .bar input[type=search]{flex:1;max-width:420px;padding:6px 10px;border-radius:6px;border:1px solid #2c519f;background:#1a3170;color:#fff}
  .card{background:#1a2750;border:1px solid #2c519f;border-radius:8px;padding:10px 12px;margin:8px 0}
  .card.done{opacity:.55} .card header{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
  .card b{color:#ffd23f;font-size:15px} .file{color:#9fd8ff;font-family:ui-monospace,monospace;font-size:12px}
  .badge{margin-left:auto;font-size:11px;padding:1px 8px;border-radius:10px;background:#ff5f6d;color:#1b1528}
  .done .badge{background:#5fe08a}
  .spec,.note{margin:4px 0;color:#9bb0e0;font-size:12px} .note{color:#ffd23f}
  pre{white-space:pre-wrap;word-break:break-word;background:#0c1124;border-radius:6px;padding:8px;margin:6px 0;font:12px/1.45 ui-monospace,monospace;user-select:all}
  button{background:#2c519f;color:#fff;border:1px solid #fff4;border-radius:6px;padding:5px 10px;cursor:pointer}
  button:hover{background:#3a64c4} button.ok{background:#3aa864}
  .hidden{display:none}
</style></head><body>
<h1>Pokemon Park: art prompts</h1>
<p>Generated from <code>docs/ART_PROMPTS.md</code>: ${selected.length} prompts, ${selected.filter(isDone).length} delivered. Objects with several states or variants are one sheet prompt. Each prompt already includes the master style block. Save the result as <code>assets/park/&lt;file&gt;</code>, then re-run <code>node tools/gen_art_prompts.js</code> to mark it delivered.</p>
<div class="bar">
  <input id="q" type="search" placeholder="Filter: id, group or words in the prompt">
  <label><input id="hideDone" type="checkbox"> hide delivered</label>
  <span id="count"></span>
</div>
${cards}
<script>
  const NEGATIVE = ${JSON.stringify(NEGATIVE)};
  const q = document.getElementById('q'), hideDone = document.getElementById('hideDone'), count = document.getElementById('count');
  function applyFilter() {
    const term = q.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('.card').forEach((c) => {
      const hide = (term && !c.dataset.search.includes(term)) || (hideDone.checked && c.classList.contains('done'));
      c.classList.toggle('hidden', hide);
      if (!hide) shown++;
    });
    document.querySelectorAll('section').forEach((s) => s.classList.toggle('hidden', !s.querySelector('.card:not(.hidden)')));
    count.textContent = shown + ' shown';
  }
  q.addEventListener('input', applyFilter);
  hideDone.addEventListener('change', applyFilter);
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      document.execCommand('copy'); t.remove();
    }
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-copy]');
    if (!b) return;
    const text = b.dataset.copy === 'negative' ? NEGATIVE : b.closest('.card').querySelector('.prompt').textContent;
    await copy(text);
    const old = b.textContent; b.textContent = 'Copied'; b.classList.add('ok');
    setTimeout(() => { b.textContent = old; b.classList.remove('ok'); }, 1200);
  });
  applyFilter();
</script></body></html>
`;

fs.mkdirSync(OUT_DIR, { recursive: true });
const outFile = path.join(OUT_DIR, "index.html");
fs.writeFileSync(outFile, html);
console.log(
  `${selected.length} prompts (${selected.filter(isDone).length} already delivered) -> ${path.relative(ROOT, outFile)}`,
);
