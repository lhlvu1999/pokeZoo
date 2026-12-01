/* Bundles the Pokémon Park page for release, independently from the main game.
 *   node tools/build_park.js            (or: node tools/build.js --park, which also builds the game)
 *
 * - dev-park.html is the "source" page: it loads each script separately. EDIT dev-park.html,
 *   not park.html.
 * - park.html is generated from it, replacing the script block with js/park.min.js (hash in the URL).
 * - park-version.json holds that hash: js/park/updater.js checks it so players move to a new
 *   version by themselves, exactly like version.json does for the main game. The two games
 *   have separate bundles and fingerprints, so publishing one never forces a reload of the other.
 * - The hand-made art (assets/park/) is not bundled: the page keeps a <script src="assets/park/manifest.js?v=..."> tag (a plain script,
 *   so the page also works opened by double-click). The build refuses to run when the manifests are stale (node tools/prepare_park_art.js
 *   fixes it). A release must publish assets/park/ready/ (+ ready/1x/), manifest.js and manifest.json with the raw assets/park/<group>/ files.
 * Same protections as tools/build.js: the code is wrapped (G is not reachable from the console),
 * minified and obfuscated. --expose skips the wrapping and obfuscation (for tests).
 */
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const BEGIN = '<!-- scripts:begin -->',
  END = '<!-- scripts:end -->';
// DEV MODE (js/park/dev*.js, js/ui/park-dev-ui.js, css/park-dev.css) lives in dev-park.html between these two markers and is NEVER
// part of the release: stripDev() removes the block, and build() refuses to go on if anything dev is still in the page or the bundle.
const DEV_BEGIN = '<!-- dev:begin -->',
  DEV_END = '<!-- dev:end -->';
const DEV_FILE = /(^|\/)(park-dev[^/]*|dev|dev-[^/]+)\.(js|css)$/; // any dev script or style (js/explore/dev.js is its own test page, never listed)
const DEV_TEXT = /G\.ParkDev|ParkDevData|pk\.dev\.|park-dev\.css|dev-park\.html\?dev/;

/** The page without its dev block. Exactly one block is expected (none would mean the guard has nothing to strip: say so). */
function stripDev(html) {
  const a = html.indexOf(DEV_BEGIN),
    b = html.indexOf(DEV_END);
  if (a < 0 || b < a) throw new Error('dev-park.html is missing the ' + DEV_BEGIN + ' / ' + DEV_END + ' markers around the dev scripts');
  if (html.indexOf(DEV_BEGIN, a + 1) >= 0 || html.indexOf(DEV_END, b + 1) >= 0) throw new Error('dev-park.html must have exactly one dev block');
  return html.slice(0, a) + html.slice(b + DEV_END.length).replace(/^[ \t]*\r?\n/, '');
}
// js/explore/*: the real-time expedition module, loaded in this order (never dev.js: that is its own test page).
const EXPLORE = ['config', 'hazard-art', 'rng', 'mapgen', 'status', 'traversal', 'supplies', 'hazards', 'camps', 'abilities', 'team', 'wild', 'objectives', 'session', 'markers', 'hud', 'render'].map(f => `js/explore/${f}.js`);
const STYLES = ['css/style.css', 'css/park.css', 'css/explore.css'];

function build({ expose = false, force = false, minify = true, root = ROOT } = {}) {
  const ROOT = root; // (a test builds a copy of the repository in a temporary folder)
  const dev = stripDev(fs.readFileSync(path.join(ROOT, 'dev-park.html'), 'utf8'));
  if (DEV_TEXT.test(dev)) throw new Error('dev-park.html still mentions dev mode outside its dev block: it would reach park.html');
  const i = dev.indexOf(BEGIN),
    j = dev.indexOf(END);
  if (i < 0 || j < 0) throw new Error('dev-park.html is missing the ' + BEGIN + ' / ' + END + ' markers');
  const files = [...dev.slice(i, j + END.length).matchAll(/<script[^>]*src="(js\/[^"]+\.js)"/g)].map(m => m[1]);
  // Load-order guard: the data files must come before the rules and scenes that read them at start-up
  // (biomes feed economy, habitats, map and park; map reads G.Tiles; the evolution data feeds the species
  // profiles and the evolution rules). A wrong order is a blank page.
  const before = [
    ['js/data/pokedex.js', 'js/data/evolutions.js'],
    ['js/data/evolutions.js', 'js/data/evolution-rules.js'],
    ['js/data/evolution-rules.js', 'js/park/species-park.js'],
    // Eggs: the generated data and the numbers before the rules; the rules before the page (park.js reads Nursery and Traits when it runs).
    ['js/data/breeding.js', 'js/park/breeding.js'],
    ['js/park/breeding-config.js', 'js/park/breeding.js'],
    ['js/park/breeding-config.js', 'js/park/nursery.js'],
    ['js/park/nursery.js', 'js/ui/park-nursery-ui.js'],
    ['js/park/egg-art.js', 'js/ui/park-nursery-ui.js'],
    ['js/ui/park-nursery-ui.js', 'js/ui/park-ui.js'],
    ['js/park/evolution-config.js', 'js/park/species-park.js'],
    ['js/park/park.js', 'js/park/evolution.js'],
    ['js/park/evolution.js', 'js/ui/park-ui.js'],
    ['js/ui/park-evo-ui.js', 'js/ui/park-ui.js'],
    ['js/park/species-park.js', 'js/park/biomes.js'],
    ['js/park/biomes.js', 'js/park/economy.js'],
    ['js/park/biomes.js', 'js/park/habitats.js'],
    ['js/park/biomes.js', 'js/park/map.js'],
    // The park size tables come before everything that reads them at start-up, and the camera needs the sprite scale.
    ['js/park/biomes.js', 'js/park/size-config.js'],
    ['js/park/size-config.js', 'js/park/map.js'],
    ['js/park/size-config.js', 'js/park/habitats.js'],
    ['js/park/size-config.js', 'js/park/park.js'],
    ['js/core/sprites.js', 'js/park/view.js'],
    ['js/park/view.js', 'js/ui/park-ui.js'],
    ['js/park/habitats.js', 'js/park/park.js'],
    // The edit mode: its numbers before its rules and sprites, and everything before the screens that use it.
    ['js/park/decor-config.js', 'js/park/decor.js'],
    ['js/park/decor-config.js', 'js/park/decor-art.js'],
    ['js/park/art-reduce.js', 'js/park/art.js'],
    ['js/park/art.js', 'js/park/decor-art.js'],
    ['js/park/building-art.js', 'js/ui/park-ui.js'],
    // The art loader, then the names-to-art helpers the screens call (both before the screens).
    ['js/park/art.js', 'js/park/art-ui.js'],
    ['js/park/art-ui.js', 'js/ui/park-ui.js'],
    ['js/park/decor-art.js', 'js/park/decor.js'],
    ['js/park/decor.js', 'js/ui/park-edit-ui.js'],
    ['js/ui/park-edit-ui.js', 'js/ui/park-ui.js'],
    ['js/world/tiles.js', 'js/park/map.js'],
    // Engine pieces the real-time expedition reuses: settings before touch and the effects, vfx before fx.
    ['js/core/settings.js', 'js/core/touch.js'],
    ['js/core/settings.js', 'js/entities/fx.js'],
    ['js/core/input.js', 'js/core/touch.js'],
    ['js/entities/vfx.js', 'js/entities/fx.js'],
    // The module in its documented order, then the host that drives it.
    ...EXPLORE.slice(1).map((f, i) => [EXPLORE[i], f]),
    ['js/core/camera.js', 'js/explore/render.js'],
    ['js/core/touch.js', 'js/explore/hud.js'],
    ['js/explore/render.js', 'js/park/explore-host.js'],
    ['js/park/expedition.js', 'js/park/explore-host.js'],
    ['js/park/explore-host.js', 'js/ui/park-ui.js'],
    ['js/park/catch.js', 'js/ui/park-ui.js'],
    // The ball tiers and the catch tables come before everything that reads them (park.js sanitizes with them).
    ['js/park/economy.js', 'js/park/balls.js'],
    ['js/park/balls.js', 'js/park/park.js'],
    ['js/park/catch-config.js', 'js/park/park.js'],
    ['js/park/catch-config.js', 'js/park/catch.js'],
    ['js/park/balls.js', 'js/park/expedition.js'],
    // The wild pools and their per-trip selection come before everything that reads them (a call, never at start-up, but a missing file is a crash).
    ['js/park/wild-config.js', 'js/park/wild.js'],
    // The shiny numbers and rules come before everything that rolls, settles or shows a shiny (called at run time, but a missing file is a crash).
    ['js/park/shiny-config.js', 'js/park/shiny.js'],
    ['js/park/shiny.js', 'js/park/wild.js'],
    ['js/park/shiny-fx.js', 'js/park/residents.js'],
    ['js/park/shiny-fx.js', 'js/ui/park-ui.js'],
    ['js/park/shiny.js', 'js/park/expedition.js'],
    ['js/park/shiny.js', 'js/park/park.js'],
    ['js/park/shiny.js', 'js/ui/park-ui.js'],
    ['js/park/wild.js', 'js/park/expedition.js'],
    ['js/park/wild.js', 'js/park/catch.js'],
    ['js/park/wild.js', 'js/park/dex.js'],
    ['js/park/wild.js', 'js/ui/park-ui.js'],
    ['js/park/catch.js', 'js/park/catch-help.js'],
    ['js/park/catch-help.js', 'js/ui/park-ui.js'],
    // The Pokédex: tables, then rules (they read the species, evolution and biome data when called), then its screens.
    ['js/park/dex-config.js', 'js/park/dex.js'],
    ['js/park/dex.js', 'js/ui/park-dex-ui.js'],
    ['js/ui/park-dex-ui.js', 'js/ui/park-ui.js'],
    // The Bag's tables and rules come before everything that reads them (park.js sanitizes with them, expedition.js packs them);
    // the Storage rules before the screens; both screens before the page that routes their clicks.
    ['js/park/bag-config.js', 'js/park/bag.js'],
    ['js/park/bag.js', 'js/park/park.js'],
    ['js/park/bag.js', 'js/park/expedition.js'],
    ['js/park/park.js', 'js/park/storage.js'],
    ['js/park/storage.js', 'js/ui/park-store-ui.js'],
    ['js/park/bag.js', 'js/ui/park-bag-ui.js'],
    ['js/ui/park-store-ui.js', 'js/ui/park-ui.js'],
    ['js/ui/park-bag-ui.js', 'js/ui/park-ui.js'],
    // Sound: the game's engine first (the director asks it for the first track at load), then the numbers, the effect recipes, the cries
    // (they use the recipes' seeded generator), the scores, then the director, before the screens and the walk host that call it.
    ['js/core/audio.js', 'js/park/audio.js'],
    ['js/park/audio-config.js', 'js/park/sfx.js'],
    ['js/park/audio-config.js', 'js/park/cries.js'],
    ['js/park/sfx.js', 'js/park/cries.js'],
    ['js/park/audio-config.js', 'js/park/music.js'],
    ['js/park/sfx.js', 'js/park/audio.js'],
    ['js/park/cries.js', 'js/park/audio.js'],
    ['js/park/music.js', 'js/park/audio.js'],
    ['js/core/util.js', 'js/core/i18n.js'],
    ['js/core/i18n.js', 'js/ui/park-ui.js'],
    ['js/park/audio.js', 'js/ui/park-ui.js'],
    ['js/park/audio.js', 'js/ui/park-edit-ui.js'],
    ['js/park/audio.js', 'js/ui/park-evo-ui.js'],
    ['js/park/audio.js', 'js/park/explore-host.js'],
    // The Survivor link: its numbers, then the pure rules, then the park's side (after the rules it uses), then its screens before the page.
    ['js/link/link-config.js', 'js/link/link.js'],
    ['js/link/link.js', 'js/link/link-park.js'],
    ['js/core/db.js', 'js/link/link.js'],
    ['js/park/storage.js', 'js/link/link-park.js'],
    ['js/park/dex.js', 'js/link/link-park.js'],
    ['js/link/link-park.js', 'js/ui/park-link-ui.js'],
    ['js/ui/park-link-ui.js', 'js/ui/park-ui.js'],
    // The Shiny Sign card and the shiny lines of the report, before the page that draws them.
    ['js/park/shiny.js', 'js/ui/park-shiny-ui.js'],
    ['js/ui/park-shiny-ui.js', 'js/ui/park-ui.js'],
    // The visitor requests: the numbers, the rules (they read the habitats, decoration, nursery and evolution rules when called), then the screens before the page.
    ['js/park/requests-config.js', 'js/park/requests.js'],
    ['js/park/requests.js', 'js/ui/park-requests-ui.js'],
    ['js/ui/park-requests-ui.js', 'js/ui/park-ui.js'],
    // The research tree: its table, then its rules (read by the habitats, the park, the storage, the requests, the walk host and the screens), then its screen before the page.
    ['js/park/research-config.js', 'js/park/research.js'],
    ['js/park/economy.js', 'js/park/research.js'],
    ['js/park/research.js', 'js/park/habitats.js'],
    ['js/park/research.js', 'js/park/park.js'],
    ['js/park/research.js', 'js/ui/park-research-ui.js'],
    ['js/ui/park-research-ui.js', 'js/ui/park-ui.js'],
    // The legend trails: the table before the decoration catalog (it sells the shrines) and the rules, the rules before the walk host and the screens, the popup before the page.
    ['js/park/decor-config.js', 'js/park/legends-config.js'],
    ['js/park/legends-config.js', 'js/park/legends.js'],
    ['js/park/legends.js', 'js/park/expedition.js'],
    ['js/park/legends.js', 'js/park/explore-host.js'],
    ['js/park/legends.js', 'js/ui/park-legends-ui.js'],
    ['js/ui/park-legends-ui.js', 'js/ui/park-ui.js'],
    // Friendship and the favourite partner: the numbers and the words, the pure choice of a line, the rules (the park, the storage, the walk host and the screens call them), the bubbles, then the screens before the page.
    ['js/park/bond-config.js', 'js/park/dialogue.js'],
    ['js/park/dialogue-config.js', 'js/park/dialogue.js'],
    ['js/park/bond-config.js', 'js/park/partner.js'],
    ['js/park/dialogue.js', 'js/park/talk.js'],
    ['js/park/partner.js', 'js/park/talk.js'],
    ['js/park/partner.js', 'js/park/park.js'],
    ['js/park/talk.js', 'js/park/park.js'],
    ['js/park/talk.js', 'js/park/explore-host.js'],
    ['js/park/partner.js', 'js/park/explore-host.js'],
    ['js/park/bubbles.js', 'js/park/residents.js'],
    ['js/park/partner.js', 'js/park/residents.js'],
    ['js/park/talk.js', 'js/ui/park-bond-ui.js'],
    ['js/ui/park-bond-ui.js', 'js/ui/park-ui.js'],
    // The land policy and the four last buildings: the switch before the size table that reads it, the numbers before the buildings that read them,
    // the rules before the systems that call them (crafting, releases, the visitor board) and the park save that repairs them, the screens last.
    ['js/park/land-policy.js', 'js/park/size-config.js'],
    ['js/park/facilities-config.js', 'js/park/habitats.js'],
    ['js/park/habitats.js', 'js/park/facilities.js'],
    // The evolution achievements' sources: the numbers, then the rules (evolution.js, catch.js and facilities.js call them), then the screens.
    ['js/park/milestones-config.js', 'js/park/milestones.js'],
    ['js/park/milestones.js', 'js/park/evolution.js'],
    ['js/park/milestones.js', 'js/park/facilities.js'],
    ['js/park/milestones.js', 'js/ui/park-milestones-ui.js'],
    ['js/ui/park-milestones-ui.js', 'js/ui/park-ui.js'],
    ['js/park/facilities.js', 'js/park/park.js'],
    ['js/park/facilities.js', 'js/ui/park-facilities-ui.js'],
    ['js/ui/park-facilities-ui.js', 'js/ui/park-ui.js'],
    // The trainer card: the numbers, then the rules (the park save repairs and merges through them), then the screens before the page.
    ['js/park/clock.js', 'js/park/goals.js'],
    ['js/park/goals-config.js', 'js/park/goals.js'],
    ['js/park/goals.js', 'js/park/park.js'],
    ['js/park/goals.js', 'js/ui/park-goals-ui.js'],
    ['js/park/projects-config.js', 'js/park/projects.js'],
    ['js/park/projects.js', 'js/park/park.js'],
    ['js/park/projects.js', 'js/park/trainer.js'],
    ['js/park/projects.js', 'js/ui/park-projects-ui.js'],
    ['js/ui/park-projects-ui.js', 'js/ui/park-ui.js'],
    ['js/ui/park-goals-ui.js', 'js/ui/park-ui.js'],
    ['js/park/trainer-config.js', 'js/park/trainer.js'],
    ['js/park/signing.js', 'js/park/trainer.js'],
    ['js/park/trainer.js', 'js/park/park.js'],
    ['js/park/trainer.js', 'js/ui/park-trainer-ui.js'],
    ['js/park/trainer.js', 'js/park/published.js'],
    ['js/park/published.js', 'js/ui/park-trainer-ui.js'],
    ['js/ui/park-trainer-ui.js', 'js/ui/park-ui.js'],
    ['js/link/link.js', 'js/ui/park-ui.js']
  ];
  const leaked = files.find(f => DEV_FILE.test(f));
  if (leaked) throw new Error(`${leaked} is a dev-mode file and must sit inside the dev block of dev-park.html (it is not part of a release)`);
  for (const [a, b] of before) {
    if (!files.includes(a) || !files.includes(b)) throw new Error(`dev-park.html must load ${a} and ${b}`);
    if (files.indexOf(a) > files.indexOf(b)) throw new Error(`dev-park.html must load ${a} before ${b}`);
  }

  let joined = files.map(f => `/* ${f} */\n` + fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  if (DEV_TEXT.test(joined)) throw new Error('the bundle contains dev-mode code (G.ParkDev...): a script outside the dev block mentions it');
  if (!expose) {
    const WIN_G = 'window.G = window.G || {};';
    if (!joined.includes(WIN_G)) throw new Error('util.js no longer creates G as expected: review build_park.js');
    joined = '(() => {\n' + joined.replace(WIN_G, 'var G = {};') + '\n})();\n';
  }
  const tmp = path.join(ROOT, 'tools', 'cache', 'park.js');
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, joined);
  const outJs = path.join(ROOT, 'js', 'park.min.js');
  if (!minify) {
    fs.writeFileSync(outJs, joined); // tests only: the bundle as it is, no terser (nothing to download)
  }
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx',
    shell = process.platform === 'win32';
  if (minify)
    execFileSync(
      npx,
      ['--yes', 'terser@5', tmp, '--compress', 'passes=1', '--mangle', '--comments', 'false', '--ecma', '2020', '-o', outJs],
      { stdio: 'inherit', shell }
    );
  if (!expose && minify) {
    execFileSync(
      npx,
      [
        '--yes',
        'javascript-obfuscator@4.1.1',
        outJs,
        '--output',
        outJs,
        '--compact',
        'true',
        '--self-defending',
        'true',
        '--seed',
        '7',
        '--string-array',
        'true',
        '--string-array-encoding',
        'base64',
        '--string-array-threshold',
        '0.1',
        '--identifier-names-generator',
        'hexadecimal',
        '--rename-globals',
        'false',
        '--transform-object-keys',
        'false',
        '--split-strings',
        'false',
        '--control-flow-flattening',
        'false',
        '--dead-code-injection',
        'false',
        '--unicode-escape-sequence',
        'false',
        '--target',
        'browser'
      ],
      { stdio: 'inherit', shell }
    );
  }
  const min = fs.readFileSync(outJs);
  const css = crypto.createHash('sha1');
  for (const f of STYLES) css.update(fs.readFileSync(path.join(ROOT, f)));
  // The player's language: locales.js (a plain script of the head) loads js/lang/<language>.js and js/lang/park-<language>.js (written by
  // tools/build_langs.js, which tools/build.js runs first; tests/park-i18n.test.cjs checks they are current). Their fingerprint is part of the
  // version, so a new translation reaches players like new code.
  for (const l of ['fr', 'it', 'pt-BR', 'zh-Hans', 'zh-Hant'])
    if (!fs.existsSync(path.join(ROOT, 'js', 'lang', `park-${l}.js`))) throw new Error(`js/lang/park-${l}.js is missing: run node tools/build_langs.js`);
  const langHash = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'js', 'core', 'locales.js')));
  for (const f of fs.readdirSync(path.join(ROOT, 'js', 'lang')).sort()) langHash.update(fs.readFileSync(path.join(ROOT, 'js', 'lang', f)));
  const langV = langHash.digest('hex').slice(0, 10);
  // The fingerprint covers code, styles and translations: a style-only or text-only change is also a new version.
  const hash = crypto.createHash('sha1').update(min).update(css.digest()).update(langV).digest('hex').slice(0, 10);

  let html = dev.slice(0, i) + `<script defer src="js/park.min.js?v=${hash}"></script>` + dev.slice(j + END.length);
  for (const f of STYLES) {
    const tag = `<link rel="stylesheet" href="${f}">`;
    if (!dev.includes(tag)) throw new Error('dev-park.html does not load ' + tag + ': review build_park.js');
    html = html.replace(
      tag,
      `<link rel="stylesheet" href="${f}?v=${crypto
        .createHash('sha1')
        .update(fs.readFileSync(path.join(ROOT, f)))
        .digest('hex')
        .slice(0, 10)}">`
    );
  }
  const LOC = '<script src="js/core/locales.js" data-park></script>';
  if (!html.includes(LOC)) throw new Error('dev-park.html must load ' + LOC + ' in its head: review build_park.js');
  html = html.replace(LOC, `<script src="js/core/locales.js?v=${langV}" data-park></script>`);
  // The hand-made art: assets/park/manifest.js (a plain script, so the page also works opened by double-click) is NOT part of the
  // bundle; the page keeps its tag, versioned. The build refuses a stale or missing manifest, because the page would then show
  // the wrong art (or request files that are gone). Upload with the release: assets/park/ready/, manifest.js, manifest.json (and
  // the raw files of assets/park/<group>/, which the page falls back to over http).
  const artDir = path.join(ROOT, 'assets', 'park'),
    MANIFEST_TAG = /<script src="assets\/park\/manifest\.js(?:\?v=[A-Za-z0-9]+)?"><\/script>/; // (the source page carries a versioned tag since make_park_manifest.js writes it)
  if (MANIFEST_TAG.test(html) && fs.existsSync(artDir)) {
    const m = require('./make_park_manifest').build(artDir, false);
    if (m.stale.length) throw new Error(`assets/park/${m.stale.join(', assets/park/')} is missing or out of date: run node tools/prepare_park_art.js`);
    const mv = crypto.createHash('sha1').update(fs.readFileSync(path.join(artDir, 'manifest.js'))).digest('hex').slice(0, 10);
    html = html.replace(MANIFEST_TAG, `<script src="assets/park/manifest.js?v=${mv}"></script>`);
    console.log(`art: ${m.payload.files.length} files listed, ${Object.keys(m.payload.ready).length} prepared (upload assets/park/ready/, manifest.js, manifest.json)`);
  }
  // The PokéSurvivor link of the Account popup points at the published game (dev-park.html points at dev.html).
  html = html.replace('<meta name="ps-survivor" content="dev.html">', '<meta name="ps-survivor" content="index.html">');
  html = html.replace(
    /<!-- dev-park\.html: source page[\s\S]*?-->/,
    '<!-- GENERATED from dev-park.html by tools/build_park.js: do not edit by hand (edit dev-park.html). -->'
  );
  fs.writeFileSync(path.join(ROOT, 'park.html'), html);
  fs.writeFileSync(
    path.join(ROOT, 'park-version.json'),
    JSON.stringify(Object.assign({ v: hash, at: new Date().toISOString() }, force ? { force: true } : {})) + '\n'
  );
  console.log(
    `${expose ? '[UNPROTECTED, tests only] ' : ''}ok: park: ${files.length} scripts · ${(joined.length / 1024).toFixed(0)} KB -> ${(min.length / 1024).toFixed(0)} KB (park.min.js?v=${hash})`
  );
  return hash;
}

module.exports = { build };
if (require.main === module) build({ expose: process.argv.includes('--expose'), force: process.argv.includes('--force') });
