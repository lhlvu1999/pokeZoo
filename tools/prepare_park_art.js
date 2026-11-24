#!/usr/bin/env node
/* Prepares the hand-made art of assets/park/ for the page: reduces each delivered 8x picture ONCE, here, so that the browser
 * never has to read pixels. (A page opened by double-click, file://, cannot: a canvas that drew a file: image is tainted and
 * getImageData throws. Over http the same reduction also works at runtime, but the prepared file is smaller and instant.)
 *
 *   node tools/prepare_park_art.js            reduces every raw file into assets/park/ready/ and refreshes the manifests
 *   node tools/prepare_park_art.js --check    writes nothing: reports raw files whose prepared copy is missing or out of date
 *                                             (exit code 1 when any is), and the PNGs it cannot read
 *   node tools/make_park_manifest.js          only the manifests (assets/park/manifest.js and manifest.json), nothing reduced
 *
 * Output (the files the page loads; commit them, and publish assets/park/ready/ together with manifest.js and manifest.json):
 *   assets/park/ready/<group>/<id>.png       2 reduced pixels per art pixel: what the map and the big icons draw (1 px = 1 screen px)
 *   assets/park/ready/1x/<group>/<id>.png    1 reduced pixel per art pixel: small DOM icons and the HUD (not made for scenes/)
 * and in the manifests, for each of them, its size and the box of its visible pixels, which is all the loader needs to centre it.
 *
 * It runs the SAME code as the browser: js/park/art.js (cell sizes per asset, `Art.reduceRaw`) over js/park/art-reduce.js
 * (the reduction itself: most common colour per block, chroma-key removal, despeckle), loaded into a small sandbox.
 * No npm dependencies: the PNG reader/writer is tools/lib/png.js (8-bit gray, gray+alpha, RGB, RGBA and palette without
 * interlacing; anything else is reported by name and skipped, the rest still runs). Re-running changes nothing unless a raw
 * picture changed (the encoder is deterministic). The raw files are never modified.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const png = require("./lib/png");
const manifest = require("./make_park_manifest");
const ROOT = path.join(__dirname, "..");
const DIR = path.join(ROOT, "assets", "park");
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
/** Groups that only need the 2x picture (the catch-scene backdrops are only ever drawn big). */
const ONLY_2X = ["scenes"];

/** js/park/art.js in a sandbox (it only needs G): the loader's own size table and reduction. */
function loadArt() {
  const ctx = { console, Math, Promise, G: { Park: {}, Sprites: { PX: 2 } } };
  vm.createContext(ctx);
  for (const f of ["decor-config", "art-reduce", "art"])
    vm.runInContext(
      fs.readFileSync(path.join(ROOT, "js", "park", f + ".js"), "utf8"),
      ctx,
      { filename: f + ".js" },
    );
  return ctx.G.Park.Art;
}

const kb = (n) => (n / 1024).toFixed(0) + " KB";
const mb = (n) => (n / 1048576).toFixed(2) + " MB";

function main() {
  const check = process.argv.includes("--check");
  const Art = loadArt();
  const stat = { raw: 0, r2: 0, r1: 0, files: 0, written: 0, stale: [] };
  const bad = [];
  for (const g of GROUPS) {
    const d = path.join(DIR, g);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).sort()) {
      if (!/^[A-Za-z0-9_-]+\.png$/.test(f)) continue;
      const id = f.slice(0, -4),
        buf = fs.readFileSync(path.join(d, f));
      stat.raw += buf.length;
      stat.files++;
      let im;
      try {
        im = png.decode(buf);
      } catch (e) {
        bad.push(`${g}/${f}: ${e.message}`);
        continue;
      }
      for (const res of ONLY_2X.includes(g) ? [2] : [1, 2]) {
        const r = Art.reduceRaw(g, id, im.data, im.w, im.h, res),
          out = png.encode({ w: r.w, h: r.h, data: r.data }),
          dir = path.join(DIR, "ready", res === 1 ? "1x" : "", g),
          file = path.join(dir, f);
        stat[res === 1 ? "r1" : "r2"] += out.length;
        if (!fs.existsSync(file) || !fs.readFileSync(file).equals(out)) {
          stat.stale.push(`${res === 1 ? "ready/1x/" : "ready/"}${g}/${f}`);
          if (!check) {
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(file, out);
            stat.written++;
          }
        }
      }
    }
  }
  // Prepared files whose raw file is gone are removed (the manifest never lists them).
  if (!check)
    for (const res of [1, 2])
      for (const g of GROUPS) {
        const d = path.join(DIR, "ready", res === 1 ? "1x" : "", g);
        if (fs.existsSync(d))
          for (const f of fs.readdirSync(d))
            if (/\.png$/.test(f) && !fs.existsSync(path.join(DIR, g, f)))
              fs.unlinkSync(path.join(d, f));
      }

  const ready = stat.r1 + stat.r2;
  console.log(
    `${stat.files} raw file(s) read: ${mb(stat.raw)} (${kb(stat.raw)})`,
  );
  console.log(
    `prepared: 2x ${mb(stat.r2)} + 1x ${mb(stat.r1)} = ${mb(ready)}; the page loads only the 2x set for the map (${mb(stat.r2)}), i.e. ${((100 * stat.r2) / stat.raw).toFixed(1)}% of the raw size`,
  );
  if (bad.length)
    console.log(
      `NOT READ (${bad.length}): the loader keeps using the raw file where it can, else the code-drawn sprite:\n  ${bad.join("\n  ")}`,
    );
  if (check) {
    console.log(
      stat.stale.length
        ? `OUT OF DATE (${stat.stale.length}): ${stat.stale.slice(0, 8).join(", ")}${stat.stale.length > 8 ? ", ..." : ""}\nrun: node tools/prepare_park_art.js`
        : "every prepared file is up to date",
    );
    process.exit(stat.stale.length || bad.length ? 1 : 0);
  }
  console.log(
    `${stat.written} file(s) written, ${stat.stale.length - stat.written} unchanged`,
  );
  const m = manifest.build();
  const tagged = manifest.tagPages(path.join(__dirname, ".."), manifest.outputs(m.payload)["manifest.js"]); // the versioned manifest tag of the dev pages
  console.log(
    `manifests: ${m.payload.files.length} listed, ${Object.keys(m.payload.ready).length} prepared, ver ${m.payload.ver || "(none)"}${m.stale.length ? " (rewritten)" : " (unchanged)"}${tagged.length ? `; manifest tag updated in ${tagged.join(", ")}` : ""}`,
  );
  if (bad.length) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { loadArt };
