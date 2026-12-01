#!/usr/bin/env node
/* Lists the hand-made art delivered under assets/park/ for js/park/art.js, in two files with the same content:
 *
 *   assets/park/manifest.js    a plain script that sets window.PS_PARK_ART. dev-park.html and park.html load it with a <script> tag,
 *                              which works on a page opened by double-click (file://), where the browser refuses to fetch a .json
 *   assets/park/manifest.json  the same data, fetched over http only when the script is absent
 *
 *   { "v": 1, "ver": "<fingerprint of the prepared files and the cries>",
 *     "cries": { "25": "ogg" },                                       only when assets/park/cries/<dex>.ogg|mp3 recordings exist (js/park/cries.js)
 *     "files": ["props/tree-oak-a.png", ...],                         the raw delivered files
 *     "ready": { "props/tree-oak-a": { "1": [w, h, x0, y0, x1, y1], "2": [...] } } }   the prepared files of assets/park/ready/:
 *                                                                      size of each (px) and the box of its visible pixels
 *
 *   node tools/make_park_manifest.js            writes both files with every <group>/<id>.png found (and its ready/ copies)
 *   node tools/make_park_manifest.js --check    only reports (what would be listed, files that are not part of the pack, and whether
 *                                               the manifests on disk are up to date; exit code 1 when they are not)
 *
 * Only listed files are ever requested by the game, so a missing file never causes a 404 and the code-drawn sprite is used.
 * Run it after dropping PNGs into assets/park/ (groups: props, icons, items, buildings, tiles, fx, scenes, biomes: see
 * docs/ART_PROMPTS.md section 5). The prepared files come from `node tools/prepare_park_art.js`, which runs this tool at its end,
 * so normally that one command is all that is needed. Nothing else needs to change.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const png = require("./lib/png");
const ART = path.join(__dirname, "..", "js", "park", "art-reduce.js");
const GROUPS = [
  "props",
  "icons",
  "items",
  "buildings",
  "tiles",
  "fx",
  "scenes",
  "biomes",
];
const RES = [1, 2];
/** Folder of a prepared picture: ready/<group>/ (2 pixels per art pixel) or ready/1x/<group>/ (1 pixel). */
const readyDir = (root, group, res) =>
  path.join(root, "ready", res === 1 ? "1x" : "", group);

/** Everything the manifests say, read from the files on disk of `dir` (assets/park). */
function collect(dir) {
  const { boundsOf } = require(ART);
  const files = [];
  const ignored = [];
  for (const g of GROUPS) {
    const d = path.join(dir, g);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).sort()) {
      if (/^[A-Za-z0-9_-]+\.png$/.test(f)) files.push(`${g}/${f}`);
      else ignored.push(`${g}/${f}`);
    }
  }
  const ready = {};
  const orphans = [];
  const hash = crypto.createHash("sha1");
  // Optional recordings of the species' cries (assets/park/cries/<dex>.ogg or .mp3): listed by species, a missing one is never requested.
  const cries = {};
  const criesDir = path.join(dir, "cries");
  if (fs.existsSync(criesDir))
    for (const f of fs.readdirSync(criesDir).sort()) {
      const m = /^(\d{1,4})\.(ogg|mp3)$/.exec(f);
      if (!m || +m[1] < 1) ignored.push(`cries/${f}`);
      else if (!cries[+m[1]] || m[2] === "ogg") {
        cries[+m[1]] = m[2]; // both formats of one species: the .ogg is the one that is listed
        hash.update(`cries/${f}:`).update(fs.readFileSync(path.join(criesDir, f)));
      }
    }
  for (const f of files) {
    const key = f.replace(/\.png$/, "");
    const [g, id] = key.split("/");
    for (const res of RES) {
      const file = path.join(readyDir(dir, g, res), id + ".png");
      if (!fs.existsSync(file)) continue;
      const buf = fs.readFileSync(file);
      const im = png.decode(buf);
      const b = boundsOf(im.data, im.w, im.h);
      (ready[key] = ready[key] || {})[res] = b
        ? [im.w, im.h, b.x0, b.y0, b.x1, b.y1]
        : [im.w, im.h];
      hash.update(`${key}@${res}:`).update(buf);
    }
  }
  // prepared files whose raw file is gone
  for (const res of RES)
    for (const g of GROUPS) {
      const d = readyDir(dir, g, res);
      if (fs.existsSync(d))
        for (const f of fs.readdirSync(d))
          if (/\.png$/.test(f) && !files.includes(`${g}/${f}`))
            orphans.push(`ready/${res === 1 ? "1x/" : ""}${g}/${f}`);
    }
  const ver = Object.keys(ready).length || Object.keys(cries).length ? hash.digest("hex").slice(0, 10) : "";
  return { payload: { v: 1, ver, files, ready, ...(Object.keys(cries).length ? { cries } : {}) }, ignored, orphans };
}

/** The payload as text: one line per file and per prepared picture, so a change shows up well in a diff. */
function format(p) {
  const lines = [
    "{",
    ` "v": ${p.v},`,
    ` "ver": ${JSON.stringify(p.ver)},`,
    ' "files": [',
  ];
  lines.push(
    p.files.map((f) => `  ${JSON.stringify(f)}`).join(",\n"),
    " ],",
    ' "ready": {',
  );
  lines.push(
    Object.keys(p.ready)
      .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(p.ready[k])}`)
      .join(",\n"),
    p.cries ? " }," : " }",
  );
  if (p.cries) lines.push(' "cries": ' + JSON.stringify(p.cries));
  lines.push("}");
  return lines.join("\n");
}

/** The two files' exact text for a payload. */
const outputs = (p) => ({
  "manifest.json": format(p) + "\n",
  "manifest.js": `/* GENERATED by tools/make_park_manifest.js: do not edit. The list of the hand-made art of assets/park/ (read by js/park/art.js).\n * A plain script so that a page opened by double-click (file://) can read it: browsers refuse to fetch manifest.json there. */\nwindow.PS_PARK_ART = ${format(p)};\n`,
});

/** Builds (and writes, unless `write` is false) both manifests of `dir`. → { payload, ignored, orphans, stale: [names of files that differ] } */
function build(
  dir = path.join(__dirname, "..", "assets", "park"),
  write = true,
) {
  const r = collect(dir);
  const out = outputs(r.payload);
  const stale = Object.keys(out).filter(
    (n) =>
      !fs.existsSync(path.join(dir, n)) ||
      fs.readFileSync(path.join(dir, n), "utf8") !== out[n],
  );
  if (write) for (const n of stale) fs.writeFileSync(path.join(dir, n), out[n]);
  return Object.assign(r, { stale });
}

/**
 * The pages that load the manifest as a plain script. Their tag carries the fingerprint of manifest.js (`?v=<10 hex>`), so a browser that
 * cached an OLDER manifest.js (a dev server sends no cache headers: the browser reuses a file for hours) asks for the new one the moment
 * the art changes, instead of silently drawing the art that was delivered later in code. The release build tags park.html the same way.
 */
const PAGES = ["dev-park.html", "dev-explore.html"];
const TAG_RE = /<script src="assets\/park\/manifest\.js(?:\?v=[A-Za-z0-9]+)?"><\/script>/;
const fingerprint = (manifestJs) => require("crypto").createHash("sha1").update(manifestJs).digest("hex").slice(0, 10);
/** Writes (or, with write = false, only checks) the versioned tag in each page. → the pages whose tag was missing or out of date. */
function tagPages(root, manifestJs, write = true) {
  const want = `<script src="assets/park/manifest.js?v=${fingerprint(manifestJs)}"></script>`;
  const stale = [];
  for (const page of PAGES) {
    const f = path.join(root, page);
    if (!fs.existsSync(f)) continue;
    const html = fs.readFileSync(f, "utf8");
    if (!TAG_RE.test(html) || html.match(TAG_RE)[0] === want) continue;
    stale.push(page);
    if (write) fs.writeFileSync(f, html.replace(TAG_RE, want));
  }
  return stale;
}

module.exports = { build, collect, format, outputs, tagPages, fingerprint, PAGES, TAG_RE };

if (require.main === module) {
  const check = process.argv.includes("--check");
  const r = build(undefined, !check);
  const root = path.join(__dirname, "..");
  const manifestJs = outputs(r.payload)["manifest.js"];
  const pages = tagPages(root, manifestJs, !check);
  if (check) r.stale.push(...pages.map((p) => `${p} (manifest.js tag)`));
  const n = r.payload.files.length,
    nr = Object.keys(r.payload.ready).length;
  const extra = `${r.ignored.length ? `; ignored (not a plain <id>.png): ${r.ignored.join(", ")}` : ""}${r.orphans.length ? `; prepared files without a raw file: ${r.orphans.join(", ")}` : ""}`;
  if (check) {
    console.log(
      `${n} delivered file(s) would be listed, ${nr} with prepared copies${extra}`,
    );
    console.log(
      r.stale.length
        ? `STALE (run node tools/make_park_manifest.js): ${r.stale.join(", ")}`
        : "assets/park/manifest.js and manifest.json are up to date",
    );
    if (nr < n)
      console.log(
        `${n - nr} file(s) have no prepared copy yet (run node tools/prepare_park_art.js)`,
      );
    process.exit(r.stale.length ? 1 : 0);
  }
  console.log(
    `assets/park/manifest.js + manifest.json: ${n} file(s) listed, ${nr} prepared${r.stale.length ? "" : " (unchanged)"}${pages.length ? `; versioned tag written in ${pages.join(", ")}` : ""}${extra}`,
  );
}
