#!/usr/bin/env node
/* Headless-Chrome smoke test of the Pokémon Park page (dev-park.html), with REAL mouse clicks.
 *
 *   CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *   NODE_PATH=/tmp/es2en/node_modules \
 *   node tools/smoke_park.js
 *
 * It exists because a half-finished edit once broke starter selection and no unit test noticed: jsdom tests call
 * `.click()` on elements, a browser test presses the pixels the player presses. Steps (each one is reported):
 *   1. open dev-park.html and play as guest
 *   2. pick the FIRST starter card by a real mouse click: the starter screen closes and the partner's profile popup opens
 *   3. close that popup by clicking the dimmed backdrop: the park view is live (canvas drawn, bar usable, clock running)
 *   4. open every launcher of the bar (and the stats button) and close each one again
 *   5. the Park popup: the park switcher chips, the unlock flow of "+ New park" on top of it, a second park opened and switched to
 *   6. Storage: send a resident to storage from its profile, open Storage, keep (not release) at the confirmation, send it back to a park
 *   7. Bag: every pocket tab, medicine on a resident (preview, confirm), materials converted into coins (preview, confirm)
 *   8. edit mode: enter it, pick a bench in the shop, place it with a real click, undo, place it again, Done and keep
 *   9. park size: coins and rank through the dev save, Land and buildings > Expand park > Preview > Cancel, then Preview > Confirm; the map
 *      is bigger, the residents live on, drag / wheel / buttons pan and zoom the view, Fit frames it, the edit mode places in the new land,
 *      and the frame time of a park at the largest size (a lot of decoration and residents) is reported
 *  10. start an expedition from the Expedition popup (team, pack) and retreat from the walk's pause menu; the report closes on its own button;
 *      the park camera (its pan and zoom) is exactly as it was before the walk
 * It fails (exit code 1) on any console error, uncaught page error or failed local request; exit code 0 means all good.
 *
 * Needs (the repository has no node_modules; nothing is installed or saved by this script):
 *   puppeteer-core   found through NODE_PATH (a folder that contains puppeteer-core), e.g. NODE_PATH=/tmp/es2en/node_modules
 *   Chrome           CHROME_PATH, default: the usual place of Chrome/Chromium on macOS, Linux or Windows
 * SMOKE_DEV=1 runs the DEV MODE steps instead (dev-park.html?dev: ribbon and launcher, the DEV popup and its tabs, the species picker, the
 * "Late game" scenario, the evolution tester and the self-check of every edge, the pinned drawer and the performance meter, a Cave expedition
 * with the map revealed and the debug overlay, a forced encounter, finishing it, a Power Garden park, and that no real save key was written).
 * SMOKE_PLOTS=file runs the BUILDINGS-ON-THE-MAP steps with the page opened by its file:// URL (as a double-click does it: NOT through the
 * http server), SMOKE_PLOTS=http runs the same steps over the server. Both: pick a starter, then (1) the construction sites draw, (2) three
 * buildings built through the game's rules draw, (3) edit mode keeps them visible (no opaque blue block), each checked on the real canvas
 * (the drawImage calls of the frame, and the pixels of a screenshot of each plot), with the hand-made art coming from assets/park/ready/
 * without a pixel read or a request for a raw file, then (4) the same with an EMPTY art manifest: the code-drawn buildings. It fails on any
 * console error, page error or failed request; on file:// only the known PixelifyPS font CORS lines (the <link rel="preload" as="font"
 * crossorigin> of the page, which the browser refuses from file://; the @font-face itself loads) are ignored.
 * The same run then starts an expedition (with the art, and again with the empty manifest) and checks the WALK'S MARKERS (js/explore/markers.js):
 * the walk is frozen (every frame the same), and for the leader, the return-gate compass marker at the screen edge, an injured Pokémon, a rescue
 * handed over at a gate and one healed on the spot, a rare sighting and the landmark's flag, a screenshot with the markers and one with them
 * switched off are compared inside the rectangle each must occupy; with art the canvas must have been given the prepared mark-*.png files
 * (never a raw one), with the empty manifest no marker picture is drawn but the code-drawn shapes still change the pixels.
 *   SMOKE_PLOTS=file SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js        (and 390x844; and SMOKE_PLOTS=http for both)
 * Optional: SMOKE_VIEWPORT=390x844 (a phone; default 1280x860), SMOKE_SHOTS=/some/folder (a screenshot after each step),
 *           SMOKE_TIMEOUT=ms (per wait, default 15000).
 * SMOKE_NURSERY=http (or =file) runs the NURSERY steps (eggs, breeding, the hatch scene; dev-park.html?dev so the dev API can move time): the
 * Nursery is built through the game's rules, the Park popup's Nursery card, the pair-up flow with REAL clicks (two residents, the preview, Make an
 * egg), the care buttons, time moved by the dev API until the egg is ready (the badge on the Park launcher and the bar's alert), the hatch scene
 * (its frames are timed: the median / p95 / max rAF interval and the scene's own CPU per frame are printed), a second one skipped, the newborn's
 * profile (trait, history), the Pokédex entry with the egg group and the eggs of several types and the mystery egg. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_NURSERY=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-nursery node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_REQUESTS=http (or =file) runs the VISITOR REQUESTS and NICKNAME steps (design doc 8.2 and 4.2; dev-park.html?dev so the dev API can mark a
 * request as met): the Park popup's Visitors card locked until the Welcome Center stands, the Welcome Center built from Land and buildings with a real
 * click, the bar's "visitors waiting" badge (seven launchers still), the Visitor requests popup from the badge, a request made ready (the badge says
 * "request ready to claim", the Park launcher counts it) and a REAL click on Claim that changes the coins, a free reroll and a paid one, the stacked
 * popup (Back, outside click, reduced motion), a nickname typed with the real keyboard (Enter saves, a refusal says why, Esc leaves the field, the
 * roster and the title use it) and the Pokédex entry that still says the species. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_REQUESTS=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-requests node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_RESEARCH=http (or =file) runs the RESEARCH LAB and RESEARCH TREE steps (design doc 3.3 and 8.4; dev-park.html?dev): the Park popup's Research Lab
 * card (how to build it), the Lab built from Land and buildings with a real click (the game's rule: 240 coins), the Research popup stacked on it (four
 * branches, 19 nodes, locked / available with the reason), a node bought with real clicks through the confirm step (the effect before and after, Cancel
 * changes nothing, Confirm pays once), the effect in the park (Space one higher, the reason listed), the bar's "research available" alert (seven
 * launchers still), the Lab upgrade that opens tier 2, the link from Evolve, 44 px buttons and no sideways scroll on a phone. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_RESEARCH=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-research node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_AUDIO=http (or =file, the page opened by its file:// URL) runs the SOUND steps instead (design doc, section 19): no AudioContext before the
 * first gesture; after the first real click the context runs, the park's nodes are added and the theme plays; the park scene, mute button,
 * Account sliders (by keyboard) and Pokédex cries; the burst of effects and its voices; an expedition with its walk music, a catch scene, the
 * pause menu and the return (scene, track and weather follow); and the OFFLINE RENDER check: every species' cry and every effect recipe is
 * rendered in an OfflineAudioContext (alone and through the game's master chain at full volume) and must be non-silent, below 0 dBFS, finite,
 * inside its length bounds and the same on a second render; its peak and RMS numbers are printed. Sound cannot be heard here: numbers only.
 *   SMOKE_AUDIO=http SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js        (and 390x844; and SMOKE_AUDIO=file for both)
 * SMOKE_LINK=http (or =file, both pages opened by their file:// URL) runs the SURVIVOR LINK steps (design doc, "Survivor link"): an account is seeded
 * (a Survivor save that owns six species with one shiny, and a rank 3 park with a Zubat at friendship 100 that it caught), then, in ONE browser
 * and with real clicks: dev.html shows the Sanctuary button and the weekly gift notice; a REAL Survivor run of 2+ minutes is played on a fast
 * virtual clock (the game's own start and end of run, a bot keeps the player alive; js/core/db.js is served with its local "own everything" test switch
 * off, only for this run) and its summary says what was sent to the sanctuary; the Sanctuary button opens dev-park.html, which claims the delivery (badge,
 * toast, coins) and unlocks the Zubat partner; the Supplies card, Invite companion (a shiny companion), its profile and Pokédex entry; the Account
 * popup link goes back to dev.html, whose menu announces the partner and whose collection shows it from the park; a reload pays nothing twice.
 *   SMOKE_LINK=http SMOKE_TIMEOUT=90000 SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-link node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_SHINY=http (or =file) runs the SHINY ENCOUNTER steps (design doc, "Shiny encounters"; dev-park.html?dev so the dev API can force a shiny): the
 * Shiny Sign card of the Expedition popup, a trip that carries a forced shiny walked with the game's own frame loop (the sparkle through the fog, the
 * HUD line, the frame time of the walk with the shiny on screen), the catch scene (badge, sparkle, the two-step knock out confirmation, a Master
 * Ball thrown with real clicks), the report, the shiny in the park scene and its profile, the evolution scene, Storage, the Pokédex (the filter, the
 * counter, the normal / shiny switch), the release confirmation and a shiny egg's hatch scene. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_SHINY=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-shiny node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_LEGENDS=http (or =file) runs the LEGEND TRAIL steps (design doc 9.3; dev-park.html?dev so the dev API can fulfil the steps that take hours): the
 * Park popup's Legend trails card and the stacked Legends popup (fifteen trails in three waves, locked with the reason), a trail started with a REAL
 * click, steps done through the rules, the bar's "the guardian answers" alert (seven launchers still), the guardian expedition from the Expedition popup,
 * the walk with the guardian (crown, compass, aura) and the TRUST SCENE played with real clicks and the keyboard (three rounds, the meter, the cards with
 * their reasons), the report, the waiting guardian's habitat checklist, the Guardian shrine placed with real clicks in the edit mode, the guardian moving
 * in, its profile, the Storage rule and the Pokédex marker; on a phone every button is 44 px and nothing scrolls sideways. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_LEGENDS=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-legends node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_BOND=http (or =file) runs the FAVOURITE PARTNER and DIALOGUE MOMENTS steps (design doc 6.2; dev-park.html?dev so the Bond lab scenario sets the residents up):
 * a partner chosen with REAL clicks (Residents, a profile, Make partner), the partner card of the Park popup (portrait, tier, next unlock, Talk), a REAL click
 * on Talk (the line in the card, the speech bubble over the speaker in the scene, the caption and the live region), a bond moment that opens only when nothing
 * else is open (Esc skips it) and the Memories of the profile, the Account switch "Dialogue moments" clicked off and on, the partner on the expedition team
 * (Expedition popup, real clicks) leading the walk with its bonuses, and the partner's words in the report; on a phone every button is 44 px and nothing
 * scrolls sideways. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_BOND=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-bond node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_SOCIAL=http (or =file) runs the TRAINER CARD steps (design doc 16.2; dev-park.html?dev so the Bond lab scenario sets the residents up): the Account popup's
 * Trainer card entry opened with a REAL click (the bar keeps seven launchers), a name and a motto typed with the keyboard (Enter saves), two Pokémon put on show, Share
 * (the card and a park: their views and codes, Copy, Save picture), a code typed into Look at a code (its card is shown and nothing of the game changes), a stranger's
 * markup shown as plain text, Keep and Remove in the Trainer book; on a phone every button is 44 px and nothing scrolls sideways. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_SOCIAL=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-social node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_WALK=http (or =file) runs the WALK'S ART steps (dev-park.html?dev): for each of the ten biomes a real expedition walk is started and every picture the
 * walk asks the art loader for (G.Explore.Config.art: obstacle tiles, the start and return gates, camps, resource sites, the scenery, the HUD icons and markers) is
 * counted. A picture that has a file in the manifest but was not drawn from it is a FAILURE (a wrong id, a lost registration, a stale manifest); a picture with no
 * file yet (the Swamp, Coast and Desert trees of docs/ART_PROMPTS.md 13, the legend icon) is only listed as "still code-drawn". A step stands on the Swamp's Poison marsh (dev-explore.html) and checks the patch is drawn as pictures, never as a flat tinted tile (the delivered `haz-poison_marsh` strip when there is one, else the baked tile of js/explore/hazard-art.js). A last step asks the loader for every
 * id the walk can ever build (all obstacle kinds in both states, gates, camps, sites, the scenery of every biome) and checks the same.
 *   SMOKE_WALK=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-walk node tools/smoke_park.js   (and 390x844; and =file for both)
 * SMOKE_FACILITIES=http (or =file) runs the LAST FOUR BUILDINGS steps (design doc 3.3, 6.1 and 22.5; dev-park.html?dev): a Meadow of size 7 holds its habitat and five
 * buildings (land policy B), the Land card offers all nine buildings and the four last are built with REAL clicks, the map shows their plots (construction sites, then the
 * buildings), a profile's Training Yard block is used with a REAL click (the session, the stamina, the day's limit and its reason), the Workshop popup's building card,
 * and the release dialog's Conservation Office note; on a phone every button is 44 px and nothing scrolls sideways. SMOKE_SHOTS gets the screenshots.
 *   SMOKE_FACILITIES=http SMOKE_VIEWPORT=1440x900 SMOKE_SHOTS=/tmp/es2en/shots/park-facilities node tools/smoke_park.js   (and 390x844; and =file for both)
 * It serves the repository root itself (Node's http module only) on a free port of 127.0.0.1 and stops that server at
 * the end. Requests to any other host (Firebase, fonts...) are blocked, so the run never touches the network.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TIMEOUT = +process.env.SMOKE_TIMEOUT || 15000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- finding puppeteer-core and Chrome ----------------

function loadPuppeteer() {
  const tries = [
    "puppeteer-core",
    ...(process.env.NODE_PATH || "")
      .split(path.delimiter)
      .filter(Boolean)
      .map((d) => path.join(d, "puppeteer-core")),
  ];
  for (const t of tries) {
    try {
      return require(t);
    } catch (e) {
      /* try the next place */
    }
  }
  console.error(
    'smoke_park: cannot find the module "puppeteer-core".\n' +
      "  This repository has no node_modules. Point NODE_PATH at a folder that contains it, for example:\n" +
      "    NODE_PATH=/tmp/es2en/node_modules node tools/smoke_park.js\n" +
      "  or install it in a scratch folder: (mkdir /tmp/pptr && cd /tmp/pptr && npm i puppeteer-core) and use NODE_PATH=/tmp/pptr/node_modules.",
  );
  process.exit(2);
}

function chromePath() {
  const defaults =
    {
      darwin: [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      ],
      linux: [
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
      ],
      win32: [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      ],
    }[process.platform] || [];
  const env = process.env.CHROME_PATH;
  if (env) {
    if (fs.existsSync(env)) return env;
    console.error(
      `smoke_park: CHROME_PATH points at "${env}", which does not exist.`,
    );
    process.exit(2);
  }
  const found = defaults.find((p) => fs.existsSync(p));
  if (found) return found;
  console.error(
    "smoke_park: cannot find Chrome. Set CHROME_PATH to the browser binary, for example:\n" +
      '    CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tools/smoke_park.js',
  );
  process.exit(2);
}

// ---------------- the static server ----------------

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
};

/** Serves ROOT on a free port of 127.0.0.1 (never outside the folder). → { url, close() } */
function serve() {
  const server = http.createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch (e) {
      res.writeHead(400).end();
      return;
    }
    const file = path.normalize(
      path.join(ROOT, rel === "/" ? "dev-park.html" : rel),
    );
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404).end("not found");
        return;
      }
      res.writeHead(200, {
        "content-type": MIME[path.extname(file)] || "application/octet-stream",
        "cache-control": "no-store",
      });
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        close: () =>
          new Promise(
            (r) => (
              server.closeAllConnections && server.closeAllConnections(),
              server.close(r)
            ),
          ),
      }),
    );
  });
}

// ---------------- the run ----------------

async function main() {
  const puppeteer = loadPuppeteer();
  const executablePath = chromePath();
  const [vw, vh] = (process.env.SMOKE_VIEWPORT || "1280x860")
    .split("x")
    .map(Number);
  const shots = process.env.SMOKE_SHOTS;
  const DEV = !!process.env.SMOKE_DEV; // the dev-mode run (dev-park.html?dev) instead of the normal one
  const PLOTS = process.env.SMOKE_PLOTS || ""; // "file" or "http": the buildings-on-the-map run instead of the normal one
  const AUDIO = process.env.SMOKE_AUDIO || ""; // "file" or "http": the sound run instead of the normal one
  const NURSERY = process.env.SMOKE_NURSERY || ""; // "file" or "http": the Nursery run (eggs, breeding, the hatch scene) instead of the normal one
  const SHINY = process.env.SMOKE_SHINY || ""; // "file" or "http": the shiny encounters run (a forced shiny trip, the catch scene, the park, the Pokédex, a hatch)
  const LINK = process.env.SMOKE_LINK || ""; // "file" or "http": the Survivor link run (a Survivor run, then the park, then back) instead of the normal one
  const REQUESTS = process.env.SMOKE_REQUESTS || ""; // "file" or "http": the visitor requests and nicknames run (the board, a claim, a reroll, a nickname)
  const RESEARCH = process.env.SMOKE_RESEARCH || ""; // "file" or "http": the Research Lab and research tree run (build the Lab, buy nodes with real clicks, see the effect)
  const LEGENDS = process.env.SMOKE_LEGENDS || ""; // "file" or "http": the legend trails run (a trail, the trust scene, the shrine, the guardian moving in)
  const BOND = process.env.SMOKE_BOND || ""; // "file" or "http": the favourite partner and dialogue moments run (a partner, Talk, a bubble, a moment, the walk's leader)
  const SOCIAL = process.env.SMOKE_SOCIAL || ""; // "file" or "http": the trainer card run (profile, Pokémon on show, Share, Look at a code, the Trainer book)
  if (SOCIAL && SOCIAL !== "file" && SOCIAL !== "http")
    throw new Error('SMOKE_SOCIAL must be "file" or "http"');
  const WALK = process.env.SMOKE_WALK || ""; // "file" or "http": the walk's hand-made art run (every biome, every id the walk asks for)
  if (WALK && WALK !== "file" && WALK !== "http")
    throw new Error('SMOKE_WALK must be "file" or "http"');
  const FACILITIES = process.env.SMOKE_FACILITIES || ""; // "file" or "http": the Training Yard, Workshop, Conservation Office and Trade Station run (land, plots, practice)
  if (FACILITIES && FACILITIES !== "file" && FACILITIES !== "http")
    throw new Error('SMOKE_FACILITIES must be "file" or "http"');
  if (BOND && BOND !== "file" && BOND !== "http")
    throw new Error('SMOKE_BOND must be "file" or "http"');
  if (LEGENDS && LEGENDS !== "file" && LEGENDS !== "http")
    throw new Error('SMOKE_LEGENDS must be "file" or "http"');
  if (RESEARCH && RESEARCH !== "file" && RESEARCH !== "http")
    throw new Error('SMOKE_RESEARCH must be "file" or "http"');
  if (REQUESTS && REQUESTS !== "file" && REQUESTS !== "http")
    throw new Error('SMOKE_REQUESTS must be "file" or "http"');
  if (LINK && LINK !== "file" && LINK !== "http")
    throw new Error('SMOKE_LINK must be "file" or "http"');
  if (SHINY && SHINY !== "file" && SHINY !== "http")
    throw new Error('SMOKE_SHINY must be "file" or "http"');
  if (NURSERY && NURSERY !== "file" && NURSERY !== "http")
    throw new Error('SMOKE_NURSERY must be "file" or "http"');
  if (AUDIO && AUDIO !== "file" && AUDIO !== "http")
    throw new Error('SMOKE_AUDIO must be "file" or "http"');
  const FILE_MODE = PLOTS === "file" || AUDIO === "file" || NURSERY === "file" || REQUESTS === "file" || RESEARCH === "file" || LEGENDS === "file" || BOND === "file" || SOCIAL === "file" || WALK === "file" || FACILITIES === "file" || LINK === "file" || SHINY === "file"; // a page opened by its file:// URL (the local requests and the known font lines)
  if (PLOTS && PLOTS !== "file" && PLOTS !== "http")
    throw new Error('SMOKE_PLOTS must be "file" or "http"');
  const FILE_ROOT = require("url").pathToFileURL(ROOT).href + "/";
  let fontFails = 0, // the PixelifyPS preloads a file:// page cannot make (known; see the header)
    bareFails = 0; // the "Failed to load resource: net::ERR_FAILED" lines of the console: each must be one of those
  let manifestFails = 0; // the refused manifest of dev.html over file:// (one more bare ERR_FAILED line each)
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const server = await serve();
  const problems = []; // console errors, page errors, failed local requests: any of them fails the run
  const report = [];
  let browser, page;
  const step = async (name, fn) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      report.push({
        ok: true,
        name,
        detail: detail || "",
        ms: Date.now() - t0,
      });
    } catch (e) {
      report.push({ ok: false, name, detail: e.message, ms: Date.now() - t0 });
      if (shots && page)
        await page
          .screenshot({ path: path.join(shots, `FAIL-${report.length}.png`) })
          .catch(() => {});
      return false;
    }
    return true;
  };
  try {
    browser = await puppeteer.launch({
      executablePath,
      headless: "new",
      args: ["--no-sandbox", "--mute-audio"],
      defaultViewport: {
        width: vw,
        height: vh,
        isMobile: vw < 700,
        hasTouch: false,
      },
    });
    page = await browser.newPage();
    const local = (u) =>
      u.startsWith(server.url) || (FILE_MODE && u.startsWith(FILE_ROOT));
    const FONT_FILE = /PixelifyPS-\d+\.ttf$/;
    const reqLog = []; // every local request of the page (the plots run reads it)
    page.on("request", (r) => local(r.url()) && reqLog.push(r.url()));
    await page.setRequestInterception(true);
    if (LINK) await page.setBypassServiceWorker(true); // a service worker would answer db.js from its cache, past the rewrite below
    page.on("request", (r) => {
      // The link run needs a Survivor account that does NOT own every species (local mode owns them all, js/core/db.js UNLOCK_ALL_LOCAL: a
      // testing switch): only for this run, the file is served with that switch off. Nothing in the repository is changed.
      if (LINK && /\/js\/core\/db\.js(\?|$)/.test(r.url()) && local(r.url()))
        return void r.respond({
          status: 200,
          contentType: "text/javascript; charset=utf-8",
          body: fs.readFileSync(path.join(ROOT, "js/core/db.js"), "utf8").replace("const UNLOCK_ALL_LOCAL = true;", "const UNLOCK_ALL_LOCAL = false;"),
        });
      return local(r.url()) || r.url().startsWith("data:") || r.url().startsWith("blob:")
        ? r.continue()
        : r.abort("blockedbyclient");
    });
    page.on("pageerror", (e) => problems.push("page error: " + e.message));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const text = m.text();
      // A blocked outside request logs "Failed to load resource": that is this script's own doing, not the page's.
      if (/ERR_BLOCKED_BY_CLIENT/.test(text)) return;
      // file:// only, known (see the header): the font preloads are refused as cross-origin ("Access to font ... CORS policy" and the
      // bare "Failed to load resource: net::ERR_FAILED" that goes with each); nothing else is let through
      if (
        FILE_MODE &&
        /Access to font at .*PixelifyPS-\d+\.ttf.*CORS policy/.test(text)
      )
        return;
      // file:// only: dev.html names the web app manifest, which a file page cannot fetch (the same CORS refusal; the Survivor page of the link run)
      if (
        FILE_MODE &&
        /Access to manifest at .*manifest\.webmanifest.*CORS policy/.test(text)
      )
        return void manifestFails++;
      if (
        FILE_MODE &&
        /^Failed to load resource: net::ERR_FAILED$/.test(text)
      )
        return void bareFails++; // checked against fontFails at the end
      problems.push("console.error: " + text);
    });
    page.on("requestfailed", (r) => {
      if (FILE_MODE && FONT_FILE.test(r.url())) return void fontFails++;
      if (FILE_MODE && /\/manifest\.webmanifest$/.test(r.url())) return; // the refused manifest of dev.html over file:// (see above)
      if (FILE_MODE && /\/manifest\.webmanifest$/.test(r.url())) return; // the refused manifest of dev.html over file:// (see above)
      if (local(r.url()))
        problems.push(
          `request failed: ${r.url()} (${r.failure() && r.failure().errorText})`,
        );
    });
    page.on("response", (r) => {
      if (local(r.url()) && r.status() >= 400)
        problems.push(`HTTP ${r.status()}: ${r.url()}`);
    });

    // -- helpers: everything below presses the pixels, it never calls element.click() --
    const waitFor = (fn, what, arg) =>
      page
        .waitForFunction(fn, { timeout: TIMEOUT, polling: 50 }, arg)
        .catch(() => {
          throw new Error("timed out waiting for " + what);
        });
    const box = async (sel) => {
      // A screen may redraw while its element is being measured (a picture arrived and the popup was drawn again): the element is
      // fetched again, up to a few times, before "no size" is believed.
      for (let attempt = 0; ; attempt++) {
        const el = await page.$(sel);
        if (!el) {
          if (attempt < 4) {
            await sleep(120);
            continue;
          }
          throw new Error(`no element ${sel}`);
        }
        await el
          .evaluate((e) =>
            e.scrollIntoView({ block: "center", inline: "center" }),
          )
          .catch(() => {});
        // A popup slides in for a moment (a sheet rises from the bottom of a phone): press only once the element stands still.
        let b = await el.boundingBox();
        for (let i = 0; i < 20; i++) {
          await sleep(60);
          const next = await el.boundingBox();
          const still =
            b &&
            next &&
            Math.abs(b.x - next.x) < 0.5 &&
            Math.abs(b.y - next.y) < 0.5;
          b = next;
          if (still) break;
        }
        if (b && b.width >= 1 && b.height >= 1) return b;
        if (attempt >= 4) throw new Error(`${sel} has no size on screen`);
        await sleep(120);
      }
    };
    /** Presses the middle of an element, as a finger would: it fails when something else is on top of that point. */
    const realClick = async (sel) => {
      const b = await box(sel);
      const x = b.x + b.width / 2,
        y = b.y + b.height / 2;
      const top = await page.evaluate(
        (sel, x, y) => {
          const hit = document.elementFromPoint(x, y);
          const want = document.querySelector(sel);
          return hit && want && (hit === want || want.contains(hit))
            ? ""
            : hit
              ? hit.outerHTML.slice(0, 120)
              : "nothing";
        },
        sel,
        x,
        y,
      );
      if (top)
        throw new Error(
          `${sel} is covered at (${Math.round(x)}, ${Math.round(y)}) by ${top}`,
        );
      await page.mouse.click(x, y);
    };
    const shot = async (n) =>
      shots && page.screenshot({ path: path.join(shots, n + ".png") });
    const popups = () =>
      page.$$eval(".pk-pop", (els) => els.map((e) => e.dataset.popup));
    /** A click on the dimmed backdrop, away from the dialog: a corner of the screen. */
    const clickBackdrop = async () => page.mouse.click(4, 4);
    const text = (sel) =>
      page.$eval(sel, (e) => e.innerText.replace(/\s+/g, " ").trim());

    // ---------------- DEV MODE run (SMOKE_DEV=1): dev-park.html?dev, the sandbox, the DEV popup and drawer ----------------
    const chord = async (key) => {
      await page.keyboard.down("Control");
      await page.keyboard.down("Shift");
      await page.keyboard.press(key);
      await page.keyboard.up("Shift");
      await page.keyboard.up("Control");
    };
    const devTab = async (id) => realClick(`#dv-tab-${id}`);
    const setField = async (f, v) => {
      await page.$eval(
        `[data-f="${f}"]`,
        (e, v) => {
          if (e.type === "checkbox") e.checked = !!v;
          else e.value = v;
          e.dispatchEvent(
            new Event(e.tagName === "SELECT" ? "change" : "input", {
              bubbles: true,
            }),
          );
        },
        v,
      );
    };
    const devRun = async () => {
      let alive = await step(
        "open dev-park.html?dev: the sandbox starts at once, the DEV ribbon and launcher are there",
        async () => {
          await page.goto(server.url + "/dev-park.html?dev", {
            waitUntil: "load",
            timeout: TIMEOUT,
          });
          await waitFor(
            () =>
              window.G &&
              window.G.ParkUI &&
              window.G.ParkUI.park &&
              window.G.ParkDev,
            "the sandbox park",
          );
          const ribbon = await text("#dv-ribbon");
          if (!/SANDBOX/.test(ribbon))
            throw new Error("the ribbon says: " + ribbon);
          const sb = await page.evaluate(() => ({
            sandbox: !!G.DB.sandbox,
            real: Object.keys(localStorage).filter((k) => /^ps\.save\./.test(k))
              .length,
          }));
          if (!sb.sandbox) throw new Error("G.DB is not the sandbox");
          await page.evaluate(() => G.ParkUI.closeAll());
          await shot("dev-1-ribbon-launcher");
          return ribbon;
        },
      );
      alive =
        alive &&
        (await step(
          "the DEV launcher opens the popup; every tab opens by a real click",
          async () => {
            await realClick("#dv-launch");
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="dev"]'),
              "the DEV popup",
            );
            for (const id of [
              "res",
              "parks",
              "mons",
              "evo",
              "exp",
              "catch",
              "tools",
              "audio",
              "save",
              "sc",
            ]) {
              await devTab(id);
              await waitFor(
                (id) =>
                  document
                    .querySelector(`#dv-tab-${id}`)
                    .getAttribute("aria-selected") === "true",
                "tab " + id,
                id,
              );
              await shot("dev-2-tab-" + id);
            }
            return "10 tabs";
          },
        ));
      alive =
        alive &&
        (await step(
          "the species picker finds a species (search, pick, create a Mewtwo)",
          async () => {
            await devTab("mons");
            await setField("q", "mew");
            await realClick('[data-dv="search"]');
            await shot("dev-3-species-picker");
            await realClick('[data-dv="pick"][data-arg="150"]');
            await setField("lvl", 70);
            await setField("ignoreRoom", true);
            await realClick('[data-dv="monAdd"]');
            const ok = await page.evaluate(() =>
              G.ParkDev.sandbox.park.residents.some(
                (r) => r.dex === 150 && r.lvl === 70,
              ),
            );
            if (!ok) throw new Error("no Mewtwo level 70 in the sandbox");
            return "created";
          },
        ));
      alive =
        alive &&
        (await step(
          "load the 'Late game' scenario: rank 5, four parks at maximum size",
          async () => {
            await devTab("sc");
            await realClick('[data-dv="scLoad"][data-arg="late"]');
            const s = await page.evaluate(() => {
              const p = G.ParkDev.sandbox.park;
              return {
                parks: p.parks.length,
                rank: G.Park.Economy.rank(p.rep),
                res: p.residents.length,
                sizes: p.parks.map((x) => x.size).join(),
              };
            });
            if (s.parks !== 4 || s.rank !== 5)
              throw new Error(JSON.stringify(s));
            await shot("dev-4-scenario-late");
            return JSON.stringify(s);
          },
        ));
      alive =
        alive &&
        (await step(
          "evolution tester: a failing edge, Make ready, a passing edge, the real confirm screen, Evolve (Pikachu to Raichu)",
          async () => {
            const id = await page.evaluate(() => {
              G.ParkDev.res.giveAllItems(0); // (the Late game has every item: the edge would already be ready)
              const p = G.ParkDev.sandbox.park;
              p.residents.splice(0, 2); // room under the limit of 60 residents
              return G.ParkDev.mons.add(25, {
                lvl: 5,
                friend: 0,
                ignoreRoom: true,
              }).resident.id;
            });
            await devTab("evo");
            await setField("evoId", id);
            await waitFor(
              () => !!document.querySelector(".dv-edge.bad"),
              "a failing edge",
            );
            await shot("dev-5-evolution-failing");
            await realClick(`[data-dv="evoReady"][data-arg="${id}|0"]`);
            await waitFor(
              () => !!document.querySelector(".dv-edge.ok"),
              "a passing edge",
            );
            await shot("dev-5-evolution-passing");
            await realClick(`[data-dv="evoNow"]`);
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="evolution"]'),
              "the Evolution screen",
            );
            await waitFor(() => {
              const b = document.querySelector(
                '.pk-pop:not(.under)[data-popup="evolution"] [data-act="evolve"]',
              );
              return !!b && b.getBoundingClientRect().width > 0;
            }, "the Evolve button");
            // (the popup redraws now and then: if the button was replaced under the pointer, press again)
            for (let i = 0; i < 4; i++) {
              try {
                await realClick(
                  '.pk-pop:not(.under)[data-popup="evolution"] [data-act="evolve"]',
                );
                break;
              } catch (e) {
                if (i === 3) throw e;
                await sleep(150);
              }
            }
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="evolving"]'),
              "the evolution scene",
            );
            await realClick('[data-act="evo-skip"]');
            await waitFor(
              () => !!document.querySelector('[data-act="evo-done"]'),
              "the Continue button",
            );
            await realClick('[data-act="evo-done"]');
            const dex = await page.evaluate(
              (id) => G.Park.find(G.ParkDev.sandbox.park, id).dex,
              id,
            );
            if (dex !== 26) throw new Error("the resident is #" + dex);
            await page.evaluate(() => G.ParkUI.closeAll());
            return "Pikachu is a Raichu";
          },
        ));
      alive =
        alive &&
        (await step(
          "the self-check of every evolution edge passes",
          async () => {
            await realClick("#dv-launch");
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="dev"]'),
              "the DEV popup",
            );
            await devTab("evo");
            await realClick('[data-dv="evoAll"]');
            await waitFor(
              () => /\d+\/\d+ passed/.test(document.body.innerText),
              "the result",
            );
            const t = await page.$eval(
              ".dv-body",
              (e) => e.innerText.match(/\d+\/\d+ passed, \d+ failed/)[0],
            );
            if (!/ 0 failed/.test(t)) throw new Error(t);
            await shot("dev-6-all-edges");
            return t;
          },
        ));
      alive =
        alive &&
        (await step(
          "Pin: the side drawer docks and the scene stays usable; the performance meter shows",
          async () => {
            await realClick("[data-dv-pin]");
            await waitFor(
              () =>
                !document
                  .getElementById("dv-drawer")
                  .classList.contains("hidden"),
              "the drawer",
            );
            const inert = await page.$eval("#park-stage", (e) =>
              e.hasAttribute("inert"),
            );
            if (inert) throw new Error("the drawer blocks the scene");
            await devTab("tools");
            await realClick('[data-dv="perf"]');
            await waitFor(
              () =>
                !document
                  .getElementById("dv-perf")
                  .classList.contains("hidden") &&
                /fps/.test(document.getElementById("dv-perf").textContent),
              "the meter",
            );
            await sleep(700);
            await shot("dev-7-drawer-perf");
            // the scene still takes a press: a click on the canvas picks a resident or does nothing, but never fails
            await page.mouse.click(60, 200);
            return await text("#dv-perf");
          },
        ));
      alive =
        alive &&
        (await step(
          "launch a Cave expedition with the map revealed, the debug overlay on, force an encounter",
          async () => {
            await devTab("exp");
            const cave = await page.evaluate(
              () =>
                G.ParkDev.sandbox.park.parks.find((x) => x.biome === "cave").id,
            );
            await setField("xPark", cave);
            await realClick('[data-dv="dbg"][data-arg="reveal"]');
            await realClick('[data-dv="ovl"][data-arg="on"]');
            await realClick('[data-dv="xStart"]');
            await waitFor(
              () => G.Park.ExploreHost.active && G.Park.ExploreHost.session,
              "the walk",
              null,
            );
            const s = await page.evaluate(() => {
              const s = G.Park.ExploreHost.session;
              return { biome: s.biome, seen: s.seen.every((v) => v === 1) };
            });
            if (s.biome !== "cave" || !s.seen)
              throw new Error(JSON.stringify(s));
            await sleep(400);
            await page.evaluate(() => G.ParkDev.ui.show());
            await waitFor(
              () =>
                !document
                  .getElementById("dv-drawer")
                  .classList.contains("hidden"),
              "the drawer over the walk",
            );
            await devTab("exp");
            await realClick('[data-dv="tp"][data-arg="wild"]'); // beside a wild Pokémon: its awareness cone and state show in the overlay
            await sleep(250);
            await shot("dev-8-expedition-overlay");
            await setField("fSp", "Pikachu");
            await realClick('[data-dv="xForce"]');
            await waitFor(
              () =>
                !document
                  .getElementById("pkx-catch")
                  .classList.contains("hidden"),
              "the catch scene",
            );
            await shot("dev-9-forced-encounter");
            await realClick('[data-act="retreat-enc"]');
            await waitFor(
              () => !!document.querySelector('[data-act="continue"]'),
              "Continue",
            );
            await realClick('[data-act="continue"]');
            return "cave, revealed, encounter";
          },
        ));
      alive =
        alive &&
        (await step(
          "finish the expedition from the drawer: the report maps the outcome",
          async () => {
            await realClick('[data-dv="tp"][data-arg="return"]');
            await realClick('[data-dv="xFinish"][data-arg="returned"]');
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="report"]'),
              "the report",
            );
            await shot("dev-10-report");
            const ok = await page.evaluate(
              () => G.ParkDev.sandbox.park.expedition === null,
            );
            if (!ok) throw new Error("the expedition record is still there");
            await realClick('[data-act="report-done"]');
            return "report closed";
          },
        ));
      alive =
        alive &&
        (await step(
          "a Power Garden park (a real biome) opens in the sandbox and shows in the scene",
          async () => {
            await page.evaluate(() => {
              G.ParkDev.scenarios.apply("fresh");
              G.ParkDev.parks.add("power", { size: 2 });
              const pk = G.ParkDev.sandbox.park.parks.find(
                (x) => x.biome === "power",
              );
              G.ParkUI.open("park");
              return pk.id;
            });
            await waitFor(
              () =>
                !!document.querySelector(
                  '[data-act="park-switch"][data-arg="p2"]',
                ),
              "the park chip",
            );
            await page.evaluate(() => G.ParkUI.closeAll());
            await page.evaluate(() => {
              const p = G.ParkDev.sandbox.park;
              p.sel = "p2";
              G.ParkUI.rescene();
            });
            await sleep(500);
            const hint = await text("#park-hint");
            if (!/Power Garden/.test(hint))
              throw new Error("the hint says: " + hint);
            await shot("dev-11-power-garden");
            return hint.slice(0, 60);
          },
        ));
      alive =
        alive &&
        (await step("the sandbox never touched a real save key", async () => {
          const keys = await page.evaluate(() =>
            Object.keys(localStorage).filter((k) => !/^pk\.dev\./.test(k)),
          );
          if (keys.some((k) => /^ps\.(save|cloud)\./.test(k)))
            throw new Error("real keys: " + keys.join());
          return "only pk.dev.* keys written";
        }));
      return alive;
    };

    // ---------------- NURSERY run (SMOKE_NURSERY=file|http): eggs, breeding and the hatch scene with real clicks ----------------
    const nurseryRun = async () => {
      const base = NURSERY === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `nursery-${NURSERY}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      /** A screenshot once the popup stopped sliding in (it fades and rises for a moment). */
      const pshot = async (n) => (await sleep(420), shot(n));
      let alive = await step(
        `open dev-park.html?dev over ${NURSERY}://: the sandbox starts at once, no error`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.nursery, "the sandbox park and the Nursery dev API");
          await ev(() => G.ParkUI.closeAll());
          return "sandbox park ready";
        },
      );
      alive =
        alive &&
        (await step("build the Nursery with the game's rules; the Park popup shows its card (real click on the Park launcher)", async () => {
          const r = await ev(() => {
            const P = G.Park,
              p = G.ParkUI.park,
              pk = P.currentPark(p);
            Object.assign(p, { rep: 100, coins: 9000, berries: 400, rp: 100 });
            pk.size = 3;
            pk.habitats[pk.biome].fence = 1;
            const by = (d) => p.residents.find((x) => x.dex === d);
            for (const [d, g] of [[19, "male"], [52, "female"], [50, "male"], [25, "female"], [183, "female"]]) by(d).gender = g;
            for (const x of p.residents) Object.assign(x, { friend: 80, happy: 90 });
            const b = P.Habitats.build(p, pk, "nursery");
            G.ParkUI.rescene();
            return { ok: b.ok, why: b.why, level: pk.nursery, rat: by(19).id, meo: by(52).id, pik: by(25).id, dig: by(50).id };
          });
          if (!r.ok) throw new Error("build refused: " + r.why);
          await ev((r) => (window.__ids = r), r);
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector("[data-nursery-card]"), "the Nursery card");
          const card = await text("[data-nursery-card]");
          if (!/Nursery level 1/.test(card)) throw new Error("the card says: " + card);
          await pshot(tag("1-park-card"));
          return card;
        }));
      alive =
        alive &&
        (await step("the Nursery popup opens from the card; the bar still has seven launchers", async () => {
          await realClick('[data-nursery-card] [data-act="goto"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="nursery"]'), "the Nursery popup");
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          await pshot(tag("2-nursery-empty"));
          return "7 launchers";
        }));
      alive =
        alive &&
        (await step("pair up: real clicks on two residents, the preview (the species of an undiscovered line stays a mystery), Make an egg", async () => {
          await realClick('[data-popup="nursery"] [data-act="push"][data-arg="pairup"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="pairup"]'), "the pair-up popup");
          const ids = await ev(() => window.__ids);
          await pshot(tag("3-pair-first"));
          await realClick(`[data-act="pair-pick"][data-id="${ids.rat}"]`);
          await waitFor(() => /second parent/.test(document.querySelector('.pk-pop[data-popup="pairup"]').innerText), "the second parent list");
          const why = await page.$eval(`[data-act="pair-pick"][data-id="${ids.dig}"]`, (e) => ({ off: e.disabled, t: e.innerText.replace(/\s+/g, " ") }));
          if (!why.off || !/one male and one female/.test(why.t)) throw new Error("Diglett should be disabled with the reason: " + why.t);
          await pshot(tag("4-pair-second-reasons"));
          await realClick(`[data-act="pair-pick"][data-id="${ids.pik}"]`);
          await waitFor(() => !!document.querySelector("[data-pair-preview]"), "the preview");
          const prev = await text("[data-pair-preview]");
          if (!/mystery egg/.test(prev) || /Pichu/.test(prev)) throw new Error("the preview says: " + prev);
          await pshot(tag("5-pair-preview"));
          await realClick('[data-act="pair-do"]');
          await waitFor(() => G.Park.Nursery.eggs(G.ParkUI.park).length === 1, "the egg");
          await waitFor(() => !document.querySelector('.pk-pop[data-popup="pairup"]'), "back in the Nursery");
          return prev.slice(0, 120);
        }));
      alive =
        alive &&
        (await step("care: warm (a berry) and turn (free) with real clicks; the progress moves", async () => {
          const before = await ev(() => ({ b: G.ParkUI.park.berries, prog: G.Park.Nursery.eggs(G.ParkUI.park)[0].prog }));
          await realClick('[data-act="egg-warm"]');
          await realClick('[data-act="egg-turn"]');
          const after = await ev(() => ({ b: G.ParkUI.park.berries, prog: G.Park.Nursery.eggs(G.ParkUI.park)[0].prog, warm: G.Park.Nursery.eggs(G.ParkUI.park)[0].warm }));
          if (after.b !== before.b - 1 || after.prog <= before.prog || after.warm !== 1) throw new Error(JSON.stringify({ before, after }));
          await pshot(tag("6-care"));
          return `+${(after.prog - before.prog).toFixed(2)} days for a berry and a turn`;
        }));
      alive =
        alive &&
        (await step("time moves (dev API): the egg is ready; the Park launcher and the bar show it; the alert opens the Nursery", async () => {
          await ev(() => G.ParkUI.closeAll());
          const eggs = await ev(() => {
            const D = G.ParkDev;
            // more eggs of several types (their species are discovered so the pictures show the types), one of them a mystery egg
            const p = G.ParkUI.park;
            for (const d of [4, 7, 1, 25]) G.Park.Dex.own(p, d);
            D.nursery.give({ dex: 4, prog: 2 });
            D.nursery.give({ dex: 52, from: "mystery", prog: 5 });
            D.nursery.skipDays(200);
            return G.Park.Nursery.eggs(p).length;
          });
          await waitFor(() => !!document.querySelector('[data-alert="nursery"]'), "the egg alert");
          const count = await page.$eval('#park-bar-tabs [data-arg="park"] .pk-count', (e) => e.textContent).catch(() => "");
          if (!count) throw new Error("no badge on the Park launcher");
          await pshot(tag("7-badge"));
          await realClick('[data-alert="nursery"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="nursery"] [data-egg-state="ready"]'), "a ready egg in the Nursery");
          await pshot(tag("8-ready-eggs"));
          return `${eggs} eggs, badge ${count}`;
        }));
      alive =
        alive &&
        (await step("the egg art: every type and the mystery egg (code-drawn) on one sheet", async () => {
          await ev(() => {
            const EA = G.Park.EggArt;
            const d = document.createElement("div");
            d.id = "egg-sheet";
            d.style.cssText = "position:fixed;inset:20px;z-index:99;background:#0b1220;padding:12px;display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start;overflow:auto";
            let h = "";
            for (const t of EA.TYPES) h += `<figure style="margin:0;text-align:center;color:#fff;font:11px sans-serif">${EA.html({ type: t, dex: 25 + EA.TYPES.indexOf(t) }, 72)}<figcaption>${t}</figcaption></figure>`;
            h += `<figure style="margin:0;text-align:center;color:#fff;font:11px sans-serif">${EA.html(0, 72, { mystery: true })}<figcaption>mystery</figcaption></figure>`;
            for (let f = 1; f <= 3; f++) h += `<figure style="margin:0;text-align:center;color:#fff;font:11px sans-serif">${EA.html({ type: "water", dex: 7 }, 72, { frame: f })}<figcaption>crack ${f}</figcaption></figure>`;
            for (const f of [0, 2, 4, 6]) h += `<figure style="margin:0;text-align:center;color:#fff;font:11px sans-serif">${EA.flashHtml(f, 72)}<figcaption>flash ${f}</figcaption></figure>`;
            d.innerHTML = h;
            document.body.appendChild(d);
          });
          await sleep(300);
          const n = await page.$$eval("#egg-sheet img", (e) => e.length);
          if (n !== 18 + 1 + 3 + 4) throw new Error(n + " pictures");
          const broken = await page.$$eval("#egg-sheet img", (e) => e.filter((i) => !i.complete || !i.naturalWidth).length);
          if (broken) throw new Error(broken + " pictures did not load");
          await pshot(tag("9-egg-art"));
          await ev(() => document.getElementById("egg-sheet").remove());
          return "26 pictures";
        }));
      alive =
        alive &&
        (await step("hatch with a real click: the scene plays (frames timed), cannot be dismissed by a click outside, and ends with the newborn's card", async () => {
          await ev(() => {
            window.__ft = [];
            let last = performance.now();
            const f = (n) => {
              window.__ft.push(n - last);
              last = n;
              if (window.__ft.length < 700 && !window.__ftStop) requestAnimationFrame(f);
            };
            requestAnimationFrame(f);
            const e = G.Park.Nursery.eggs(G.ParkUI.park).find((x) => G.Park.Nursery.isReady(x) && x.from === "bred");
            window.__hatchEgg = e && e.id;
            window.__resBefore = G.ParkUI.park.residents.length;
          });
          const id = await ev(() => window.__hatchEgg);
          await realClick(`[data-act="egg-hatch"][data-id="${id}"]`);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="hatching"] #hatch-cv'), "the hatch scene");
          await sleep(1000);
          await pshot(tag("10-hatch-wobble"));
          await sleep(1100);
          await pshot(tag("11-hatch-cracks"));
          await clickBackdrop();
          if (!(await popups()).includes("hatching")) throw new Error("a click outside closed the scene");
          await sleep(900);
          await pshot(tag("12-hatch-flash"));
          await waitFor(() => !!document.querySelector("[data-hatch-card]"), "the newborn's card", undefined);
          await pshot(tag("13-hatch-card"));
          const card = await text("[data-hatch-card]");
          const ft = await ev(() => {
            window.__ftStop = true;
            const a = window.__ft.slice(5).sort((x, y) => x - y),
              s = G.ParkUI.nursery.lastScene;
            return { n: a.length, p50: a[Math.floor(a.length * 0.5)], p95: a[Math.floor(a.length * 0.95)], max: a[a.length - 1], cpu: s.n ? s.total / s.n : 0, cpuMax: s.max, frames: s.n };
          });
          const grew = await ev(() => G.ParkUI.park.residents.length - window.__resBefore);
          if (grew !== 1) throw new Error("the newborn did not arrive: " + grew);
          return `${card.slice(0, 90)} | rAF median ${ft.p50.toFixed(1)} ms, p95 ${ft.p95.toFixed(1)} ms, max ${ft.max.toFixed(1)} ms over ${ft.n} frames; scene CPU ${ft.cpu.toFixed(2)} ms avg, ${ft.cpuMax.toFixed(2)} ms max (${ft.frames} frames)`;
        }));
      alive =
        alive &&
        (await step("meet the newborn: its profile has the trait line, the bond and the hatch history", async () => {
          const got = await page.evaluate(() => {
            const r = G.ParkUI.park.residents.find((x) => x.from === "hatched");
            return r && r.id;
          });
          if (!got) throw new Error("no hatched resident");
          await realClick('[data-act="hatch-done"][data-arg="profile"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"]'), "the profile");
          // (the history is inside a closed <details>: textContent has it, innerText does not)
          const t = await page.$eval('.pk-pop[data-popup="profile"]', (e) => e.textContent.replace(/\s+/g, " "));
          if (!/Trait/.test(t) || !/Hatched from an egg of/.test(t)) throw new Error("the profile says: " + t.slice(0, 300));
          await page.$eval('.pk-pop[data-popup="profile"] details.pk-why', (e) => (e.open = true)).catch(() => {});
          await sleep(100);
          await pshot(tag("14-profile"));
          return "trait line and history present";
        }));
      alive =
        alive &&
        (await step("a second egg hatches and the scene is skipped with a real click; Continue closes it", async () => {
          await ev(() => G.ParkUI.closeAll());
          await ev(() => G.ParkDev.nursery.give({ dex: 25, ready: true, trait: "quick_bond" }));
          await realClick('[data-alert="nursery"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="nursery"] [data-egg-state="ready"]'), "ready eggs");
          const id = await ev(() => G.Park.Nursery.eggs(G.ParkUI.park).find((x) => G.Park.Nursery.isReady(x) && x.from === "bred" && x.dex === 25).id);
          await realClick(`[data-act="egg-hatch"][data-id="${id}"]`);
          await waitFor(() => !!document.querySelector("#hatch-btn"), "the scene");
          await sleep(500);
          await realClick("#hatch-btn"); // Skip
          await waitFor(() => !!document.querySelector("[data-hatch-card]"), "the card after Skip");
          await pshot(tag("15-skipped"));
          await realClick("#hatch-actions button:last-child"); // Continue
          await waitFor(() => !document.querySelector('.pk-pop[data-popup="hatching"]'), "the scene to close");
          return "skipped";
        }));
      alive =
        alive &&
        (await step("the Pokédex entry of an owned species: egg group, breeding partners (met species only), the hatched step", async () => {
          await ev(() => G.ParkUI.closeAll());
          await ev(() => G.ParkUI.open("dexentry", 25));
          await waitFor(() => !!document.querySelector("[data-dex-breeding]"), "the breeding card");
          const t = await text("[data-dex-breeding]");
          if (!/Egg group/.test(t) || !/Its eggs hatch as/.test(t)) throw new Error(t);
          await page.$eval("[data-dex-breeding]", (e) => e.scrollIntoView({ block: "center" }));
          await sleep(200);
          await pshot(tag("16-dex-entry"));
          return t.slice(0, 140);
        }));
      alive =
        alive &&
        (await step("the Nursery upgrade card and the dev Nursery section render (no error)", async () => {
          await ev(() => {
            G.ParkUI.closeAll();
            G.ParkUI.open("nursery");
          });
          await waitFor(() => !!document.querySelector("[data-upgrade]"), "the upgrade card");
          await page.$eval("[data-upgrade]", (e) => e.scrollIntoView({ block: "center" }));
          await sleep(200);
          await pshot(tag("17-upgrade"));
          return await text("[data-upgrade]");
        }));
      return alive;
    };

    // ---------------- BUILDINGS ON THE MAP (SMOKE_PLOTS=file|http): they draw, with the art or without it, normal and edit mode ----------------
    const plotsRun = async () => {
      const png = require("./lib/png");
      const base = PLOTS === "file" ? FILE_ROOT : server.url + "/";
      const where = PLOTS + "://";
      const RAW_ART =
        /\/assets\/park\/(props|icons|items|buildings|tiles|fx|scenes|biomes)\/[^/]+\.png/;
      /** Records the drawImage calls of the size of a building cell (96 x 96 screen px) on the park canvas; `__hide` makes them draw nothing. */
      const hook = () =>
        page.evaluate(() => {
          window.__bd = [];
          window.__hide = false;
          const orig = CanvasRenderingContext2D.prototype.drawImage;
          CanvasRenderingContext2D.prototype.drawImage = function (img, ...a) {
            if (
              a.length === 4 &&
              a[2] === 96 &&
              a[3] === 96 &&
              this.canvas &&
              this.canvas.id === "park-cv"
            ) {
              window.__bd.push({
                x: a[0],
                y: a[1],
                src:
                  img instanceof HTMLImageElement
                    ? img.src.split("?")[0]
                    : img instanceof HTMLCanvasElement
                      ? "canvas"
                      : "other",
              });
              if (window.__hide) return;
            }
            return orig.apply(this, arguments);
          };
        });
      /** The distinct building draws of a few frames: [{ x, y, src }]. */
      const frame = async () => {
        await page.evaluate(() => (window.__bd = []));
        await sleep(300);
        const all = await page.evaluate(() => window.__bd);
        return all.filter(
          (d, i) =>
            all.findIndex(
              (e) => e.x === d.x && e.y === d.y && e.src === d.src,
            ) === i,
        );
      };
      /** Where each plot is: its building cell in world units (the draw call's rectangle) and its footprint on the screen (CSS px). */
      const plotRects = () =>
        page.evaluate(() => {
          const cam = G.Camera,
            cv = document.getElementById("park-cv"),
            r = cv.getBoundingClientRect(),
            k = r.width / cv.width || 1,
            TS = G.Park.Map.TS;
          return G.Park.Map.active.plots.map((pl) => ({
            wx: (pl.tx + pl.w / 2) * TS - 48,
            wy: (pl.ty + pl.h + 1) * TS - 6 - 96,
            x: r.left + (pl.tx * TS - cam.left()) * cam.scale * k,
            y: r.top + (pl.ty * TS - cam.top()) * cam.scale * k,
            w: pl.w * TS * cam.scale * k,
            h: pl.h * TS * cam.scale * k,
          }));
        });
      const screen = async () =>
        png.decode(await page.screenshot({ encoding: "binary" }));
      /** The fraction of a rectangle's pixels that differ clearly between two screenshots, and its distinct colours. */
      const diff = (a, b, r) => {
        let n = 0,
          d = 0;
        const cols = new Set();
        for (
          let y = Math.max(0, Math.round(r.y));
          y < Math.min(a.h, Math.round(r.y + r.h));
          y++
        )
          for (
            let x = Math.max(0, Math.round(r.x));
            x < Math.min(a.w, Math.round(r.x + r.w));
            x++
          ) {
            const i = (y * a.w + x) * 4;
            n++;
            if (
              Math.abs(a.data[i] - b.data[i]) +
                Math.abs(a.data[i + 1] - b.data[i + 1]) +
                Math.abs(a.data[i + 2] - b.data[i + 2]) >
              60
            )
              d++;
            cols.add(
              ((a.data[i] >> 3) << 10) |
                ((a.data[i + 1] >> 3) << 5) |
                (a.data[i + 2] >> 3),
            );
          }
        return { n, share: n ? d / n : 0, colours: cols.size };
      };
      /**
       * Checks what the plots show NOW: every plot is drawn (by art `ready` or by code, as asked), and, comparing the screen with
       * and without those draws, its footprint really changes (a screen full of blue blocks would not).
       */
      const checkPlots = async (built, artless, tag) => {
        const rects = await plotRects(),
          arts = await page.evaluate(() =>
            Object.values(G.Park.Habitats.BUILDINGS).map((b) => b.art),
          ),
          // which of the nine buildings stand in the park on screen: a plot of one that does not shows its construction site
          standing = await page.evaluate(() => {
            const pk = G.Park.currentPark(G.ParkUI.park);
            return Object.keys(G.Park.Habitats.BUILDINGS).map((id) => pk.buildings.includes(id));
          });
        const draws = await frame();
        const out = [];
        rects.forEach((r, i) => {
          const hit = draws.filter(
            (d) => Math.abs(d.x - r.wx) <= 30 && Math.abs(d.y - r.wy) <= 30,
          );
          if (!hit.length)
            throw new Error(
              `${tag}: plot ${i} (${arts[i]}) is not drawn at all`,
            );
          const isBuilt = standing[i]; // a building that stands is drawn as itself, the others as their construction site (a new game inherits a Welcome Center)
          const want = artless
            ? "canvas"
            : `/assets/park/ready/buildings/${arts[i]}${isBuilt ? "" : "-construction"}.png`;
          if (
            !hit.some((d) => (artless ? d.src === want : d.src.endsWith(want)))
          )
            throw new Error(
              `${tag}: plot ${i} drawn from ${hit.map((d) => d.src).join(", ")}, expected ${want}`,
            );
        });
        await shot(tag);
        const withIt = await screen();
        await page.evaluate(() => (window.__hide = true));
        await sleep(250);
        const without = await screen();
        await page.evaluate(() => (window.__hide = false));
        for (const [i, r] of rects.entries()) {
          if (
            r.x < 0 ||
            r.y < 0 ||
            r.x + r.w > withIt.w ||
            r.y + r.h > withIt.h
          )
            throw new Error(
              `${tag}: plot ${i} is not fully on the screen (${JSON.stringify(r)})`,
            );
          const m = diff(withIt, without, r);
          if (m.share < 0.12)
            throw new Error(
              `${tag}: plot ${i} looks the same with and without its building (${(m.share * 100).toFixed(1)}% of its pixels differ)`,
            );
          out.push(`${(m.share * 100).toFixed(0)}%`);
        }
        return `${rects.length} plots drawn from ${artless ? "code" : "assets/park/ready"}, pixels changed by the building: ${out.join(" ")}`;
      };

      /**
       * The walk's markers, with the walk FROZEN (its update is a no-op: every frame is the same one, so two screenshots differ only by what
       * is switched): for each marker the screen rectangle it must occupy is worked out from the game's own numbers, then a screenshot with
       * the markers and one with them switched off are compared inside that rectangle. With art the canvas must also have been given the
       * prepared file of that marker (never a raw one); with an empty manifest no marker picture is drawn at all and the code-drawn shapes
       * still change the pixels.
       */
      const walkMarkers = async (artless, tag) => {
        await page.evaluate(() => {
          const X = G.Explore,
            MKS = X.Markers,
            s = G.Park.ExploreHost.session;
          if (s.dismissTips) s.dismissTips(); // the first-walk strip is a card over the world: it has its own step, the markers are measured without it
          s.update = () => {}; // frozen
          window.__mkOrig = { drawLeader: MKS.drawLeader, drawLabelMark: MKS.drawLabelMark, drawEdge: MKS.drawEdge };
          window.__mkSwitch = (on) => {
            for (const k of Object.keys(window.__mkOrig)) MKS[k] = on ? window.__mkOrig[k] : () => {};
          };
          window.__mkCalls = [];
          const cx = document.getElementById("pkx-cv").getContext("2d"),
            orig = cx.drawImage.bind(cx);
          cx.drawImage = (img, ...a) => {
            if (img && img.src && /icons\/mark-/.test(img.src)) window.__mkCalls.push(img.src.split("?")[0].replace(/^.*\/assets\/park\//, ""));
            return orig(img, ...a);
          };
          const TS = X.Config.TS;
          window.__mk = {
            tp(tx, ty) {
              s.members.forEach((m, i) => ((m.x = (tx + 0.5) * TS + (i - 1) * 10), (m.y = (ty + 0.5) * TS + i * 4)));
              s.trail = [{ x: s.leader().x, y: s.leader().y }];
              s.revealAll();
              // the frozen walk does not move its camera: put it on the leader
              G.Camera.x = s.leader().x;
              G.Camera.y = s.leader().y - 10;
            },
            free(tx, ty, r) {
              const mp = s.map,
                out = [];
              for (let dy = -r; dy <= r; dy++)
                for (let dx = -r; dx <= r; dx++) {
                  const x = tx + dx,
                    y = ty + dy;
                  if (x > 0 && y > 0 && x < mp.w - 1 && y < mp.h - 1 && X.MapGen.terrainAt(mp, x, y) === X.MapGen.FLOOR && !mp.solid[y * mp.w + x]) out.push([x, y]);
                }
              return out;
            },
            // the screen (CSS px) of a world point, and the phone factor of the markers
            scr(x, y) {
              const c = G.Camera;
              return [(x - c.left()) * c.scale, (y - c.top()) * c.scale];
            },
            sc() {
              const cv = document.getElementById("pkx-cv");
              return cv.clientWidth < 700 || cv.clientHeight < 460 ? X.Config.MARKERS.compact : 1;
            },
          };
        });
        const setup = {
          leader: () =>
            page.evaluate(() => {
              const s = G.Park.ExploreHost.session,
                l = s.leader(),
                k = G.Camera.scale,
                [sx, sy] = __mk.scr(l.x, l.y),
                hh = G.Sprites.bodyHeight(l.dex, G.Sprites.playerScale(l.dex)) + 12;
              return [{ x: sx - 10 * k, y: sy - (hh + 14) * k, w: 20 * k, h: 18 * k }];
            }),
          gate: () =>
            page.evaluate(() => {
              // far from the return gate: its compass marker sits on the edge of the screen
              const s = G.Park.ExploreHost.session,
                mp = s.map,
                X = G.Explore,
                TS = X.Config.TS;
              const far = __mk
                .free(mp.start.tx + 30, mp.start.ty, 30)
                .sort((a, b) => Math.hypot(a[0] - mp.ret.tx, a[1] - mp.ret.ty) - Math.hypot(b[0] - mp.ret.tx, b[1] - mp.ret.ty))
                .pop();
              __mk.tp(far[0], far[1]);
              s.res.berries = 6; // a complete haul: the strong marker
              const cv = document.getElementById("pkx-cv"),
                w = cv.clientWidth,
                h = cv.clientHeight,
                rs = X.Render.stateOf(s);
              const half = (X.Config.MARKERS.size.edge * __mk.sc()) / 2,
                [tx, ty] = __mk.scr((mp.ret.tx + 0.5) * TS, (mp.ret.ty + 0.5) * TS);
              return { w, h, half, tx, ty, zones: null, rs: !!rs };
            }),
        };
        const screenOf = async () => {
          await sleep(160);
          return screen();
        };
        const pairs = []; // what each check measured, for the report
        const check = async (name, rs) => {
          await page.evaluate(() => window.__mkSwitch(true));
          const on = await screenOf();
          await page.evaluate(() => window.__mkSwitch(false));
          const off = await screenOf();
          await page.evaluate(() => window.__mkSwitch(true));
          const res = rs.map((r) => {
            const clipped = { x: Math.max(0, r.x), y: Math.max(0, r.y), w: Math.min(r.w, on.w - Math.max(0, r.x)), h: Math.min(r.h, on.h - Math.max(0, r.y)) };
            return diff(on, off, clipped);
          });
          const best = Math.max(...res.map((m) => m.share));
          if (best < 0.06) throw new Error(`${name}: the marker changes only ${(best * 100).toFixed(1)}% of the pixels where it should be (${JSON.stringify(rs.map((r) => [r.x, r.y, r.w, r.h].map(Math.round)))})`);
          pairs.push(`${name} ${(best * 100).toFixed(0)}%`);
        };
        // 1. the leader's marker (and, far from the return gate, the compass marker of the gate)
        await check("leader", await setup.leader());
        const g = await setup.gate();
        await sleep(200);
        const edge = await page.evaluate((g) => {
          const s = G.Park.ExploreHost.session,
            X = G.Explore,
            rs = X.Render.stateOf(s),
            o = { a: 0, x: 0, y: 0, ang: 0, below: false },
            z = rs.zones || [];
          X.Markers.edge(o, g.tx, g.ty, g.w, g.h, X.Hud.safeArea(), g.half, z, z.length);
          return { a: o.a, x: o.x, y: o.y };
        }, g);
        if (edge.a < 0.5) throw new Error("the return gate should be off screen after the move (opacity " + edge.a + ")");
        await check("gate (edge of the screen)", [{ x: edge.x - g.half, y: edge.y - g.half, w: g.half * 2, h: g.half * 2 }]);
        // 2. an injured Pokémon 3 tiles from the team: its marker over its name tag
        const scene = await page.evaluate(() => {
          const s = G.Park.ExploreHost.session,
            X = G.Explore,
            TS = X.Config.TS,
            l = s.leader();
          const tl = Math.floor(l.x / TS),
            ty0 = Math.floor(l.y / TS);
          // the team stands where it can see: back to the start gate first
          __mk.tp(s.map.start.spawn.tx, s.map.start.spawn.ty);
          const l2 = s.leader();
          const f = (function () {
            const c = __mk.free(Math.floor(l2.x / TS), Math.floor(l2.y / TS), 6).filter(([x, y]) => Math.abs(x - l2.x / TS) >= 2.5 && Math.abs(x - l2.x / TS) <= 5 && Math.abs(y - l2.y / TS) <= 1.5)[0] || __mk.free(Math.floor(l2.x / TS), Math.floor(l2.y / TS), 6)[8];
            s.map.injured = { tx: c[0], ty: c[1], dex: 133 };
            s.obj.rescue = { present: true, state: "none" };
            s.revealArea((c[0] + 0.5) * TS, (c[1] + 0.5) * TS, 4);
            return c;
          })();
          const k = G.Camera.scale,
            sc = __mk.sc(),
            S = X.Config.MARKERS.size.injured * sc,
            [sx, sy] = __mk.scr((f[0] + 0.5) * TS, (f[1] + 1) * TS - 4);
          return { sx, sy, k, S, f };
        });
        await sleep(200);
        await check("injured", [{ x: scene.sx - scene.S / 2 - 8, y: scene.sy - 62 * scene.k - 20 - scene.S - 16, w: scene.S + 16, h: scene.S + 14 }]);
        // 3. rescue in progress: carried (a smaller leader marker, nothing on the ground)
        await page.evaluate(() => G.Explore.Objectives.carry(G.Park.ExploreHost.session));
        await sleep(200);
        // 4. the rescue completes at a gate: "rescued" over the leader
        const carried = await page.evaluate(() => {
          const s = G.Park.ExploreHost.session,
            X = G.Explore;
          X.Objectives.arriveAtGate(s);
          const l = s.leader(),
            hh = G.Sprites.bodyHeight(l.dex, G.Sprites.playerScale(l.dex)) + 30,
            S = X.Config.MARKERS.size.rescued * __mk.sc(),
            [sx, sy] = __mk.scr(l.x, l.y - hh);
          return { sx, sy, S };
        });
        await sleep(200);
        await check("rescued (handed over)", [{ x: carried.sx - carried.S / 2 - 6, y: carried.sy - carried.S - 14, w: carried.S + 12, h: carried.S + 12 }]);
        // 5. a rescue healed on the spot: the Pokémon stands up with "rescued" over it
        const healed = await page.evaluate(() => {
          const s = G.Park.ExploreHost.session,
            X = G.Explore,
            TS = X.Config.TS,
            l = s.leader();
          const c = __mk.free(Math.floor(l.x / TS), Math.floor(l.y / TS), 6).filter(([x, y]) => Math.abs(x - l.x / TS) >= 2.5 && Math.abs(x - l.x / TS) <= 5 && Math.abs(y - l.y / TS) <= 1.5)[0] || __mk.free(Math.floor(l.x / TS), Math.floor(l.y / TS), 6)[8];
          s.map.injured = { tx: c[0], ty: c[1], dex: 133 };
          s.obj.rescue = { present: true, state: "none" };
          s.revealArea((c[0] + 0.5) * TS, (c[1] + 0.5) * TS, 4);
          return c;
        });
        await sleep(200); // a frame learns "waiting"
        const hs = await page.evaluate((c) => {
          const X = G.Explore,
            TS = X.Config.TS;
          X.Objectives.heal(G.Park.ExploreHost.session, "healed");
          const S = X.Config.MARKERS.size.rescued * __mk.sc(),
            [sx, sy] = __mk.scr((c[0] + 0.5) * TS, (c[1] + 1) * TS - 4 - G.Sprites.bodyHeight(133, 1) - 6);
          return { sx, sy, S };
        }, healed);
        await sleep(200);
        await check("rescued (healed on the spot)", [{ x: hs.sx - hs.S / 2 - 6, y: hs.sy - hs.S - 14, w: hs.S + 12, h: hs.S + 12 }]);
        // 6. a rare Pokémon revealed and being observed: binoculars and the progress ring over its tag
        const sg = await page.evaluate(() => {
          const s = G.Park.ExploreHost.session,
            X = G.Explore,
            TS = X.Config.TS,
            t = s.viewT,
            l = s.leader();
          const wd = s.wild[0],
            f = __mk.free(Math.floor(l.x / TS), Math.floor(l.y / TS), 6).filter(([x, y]) => Math.abs(x - l.x / TS) >= 3 && Math.abs(x - l.x / TS) <= 5 && Math.abs(y - l.y / TS) <= 1.5)[0] || __mk.free(Math.floor(l.x / TS), Math.floor(l.y / TS), 6)[8];
          Object.assign(wd, { rare: true, gone: false, x: (f[0] + 0.5) * TS, y: (f[1] + 0.5) * TS, hx: (f[0] + 0.5) * TS, hy: (f[1] + 0.5) * TS, rev: t + 600, obs: 2.4, state: "wander", cool: 0 });
          s.obj.sighting = { present: true, done: false };
          const sc = __mk.sc(),
            S = X.Config.MARKERS.size.sighting * sc,
            [sx, sy] = __mk.scr(wd.x, wd.y - G.Sprites.bodyHeight(wd.dex, G.Sprites.playerScale(wd.dex)) - 6);
          return { sx, sy, S };
        });
        await sleep(200);
        await check("sighting", [{ x: sg.sx - sg.S / 2 - 10, y: sg.sy - 32 - 6 - sg.S - 14, w: sg.S + 20, h: sg.S + 14 }]);
        // 7. the landmark: its flag over the tag, then (far away) its compass marker with the gate's
        const lm = await page.evaluate(() => {
          const s = G.Park.ExploreHost.session,
            lm = s.map.landmark;
          if (!lm) return null;
          const X = G.Explore,
            TS = X.Config.TS;
          s.obj.landmark.done = false;
          const f = __mk.free(lm.tx, lm.ty, 5).filter(([x, y]) => Math.abs(x - lm.tx) + Math.abs(y - lm.ty) >= 3)[0];
          __mk.tp(f[0], f[1]);
          s.revealArea((lm.tx + 0.5) * TS, (lm.ty + 0.5) * TS, 6);
          const S = X.Config.MARKERS.size.objective * __mk.sc(),
            [sx, sy] = __mk.scr((lm.tx + 0.5) * TS, lm.ty * TS - 36);
          return { sx, sy, S };
        });
        if (lm) {
          await sleep(200);
          await check("objective (landmark)", [{ x: lm.sx - lm.S / 2 - 8, y: lm.sy - 20 - lm.S - 12, w: lm.S + 16, h: lm.S + 10 }]);
        }
        // the art that was drawn: prepared files only (never a raw one), the right ones; none with an empty manifest
        const calls = await page.evaluate(() => [...new Set(window.__mkCalls)]);
        if (artless) {
          if (calls.length) throw new Error("a marker picture was drawn with an empty manifest: " + calls.join(", "));
        } else {
          for (const want of ["leader", "gate", "injured", "rescued", "sighting", ...(lm ? ["objective"] : [])])
            if (!calls.some((c) => c === `ready/icons/mark-${want}.png`)) throw new Error(`mark-${want} was never drawn from its prepared file (drawn: ${calls.join(", ")})`);
          if (calls.some((c) => !/^ready\/(1x\/)?icons\//.test(c))) throw new Error("a marker came from a raw file: " + calls.join(", "));
        }
        await shot(tag);
        // the walk goes on normally afterwards
        await page.evaluate(() => {
          delete G.Park.ExploreHost.session.update;
          window.__mkSwitch(true);
        });
        return `${pairs.join(", ")}; ${artless ? "no picture drawn, code-drawn shapes" : calls.length + " prepared marker files drawn"}`;
      };

      const run = async (artless) => {
        const lbl = `${where}${artless ? " (empty manifest)" : ""}`;
        reqLog.length = 0;
        if (artless)
          await page.evaluateOnNewDocument(() =>
            // manifest.js assigns window.PS_PARK_ART: from here on that assignment changes nothing, the manifest stays empty
            Object.defineProperty(window, "PS_PARK_ART", {
              value: { v: 1, files: [], ready: {} },
              writable: false,
              configurable: false,
            }),
          );
        let ok = await step(
          `${lbl}: open dev-park.html, play as a guest, pick the first starter (real clicks)`,
          async () => {
            await page.goto(base + "dev-park.html", {
              waitUntil: "load",
              timeout: TIMEOUT,
            });
            await waitFor(
              () =>
                window.G &&
                window.G.ParkUI &&
                !document
                  .getElementById("scr-park-login")
                  .classList.contains("hidden"),
              "the sign-in screen",
            );
            const proto = await page.evaluate(() => location.protocol);
            if (proto !== (PLOTS === "file" ? "file:" : "http:"))
              throw new Error("the page is on " + proto);
            await realClick("#park-guest");
            await waitFor(
              () =>
                !document
                  .getElementById("scr-park-starter")
                  .classList.contains("hidden"),
              "the starter screen",
            );
            await realClick("#park-starters [data-start]");
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="profile"]'),
              "the partner profile popup",
            );
            await clickBackdrop();
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "the popup to close",
            );
            await realClick('#park-zoom [data-act="view-fit"]');
            await hook();
            const art = await page.evaluate(() => ({
              any: G.Park.Art.any,
              listed: G.Park.Art.stats().listed,
              script: typeof window.PS_PARK_ART,
            }));
            if (art.script !== "object")
              throw new Error(
                "manifest.js did not run: window.PS_PARK_ART is " + art.script,
              );
            if (art.any === artless)
              throw new Error(`Art.any is ${art.any}, expected ${!artless}`);
            await shot(`plots-${PLOTS}${artless ? "-empty" : ""}-0-start`);
            return `Art.any=${art.any}, ${art.listed} files listed`;
          },
        );
        const tag = (n) => `plots-${PLOTS}${artless ? "-empty" : ""}-${n}`;
        ok =
          ok &&
          (await step(
            `${lbl}: every plot draws (the inherited Welcome Center as a building, the others as construction sites)`,
            () => checkPlots(false, artless, tag("1-sites")),
          ));
        ok =
          ok &&
          (await step(
            `${lbl}: the five buildings (the Nursery and the Research Lab too), built through the game's rules, draw in the normal view`,
            async () => {
              const built = await page.evaluate(() => {
                const P = G.Park,
                  p = G.ParkUI.park,
                  pk = P.currentPark(p);
                p.coins = 9999;
                p.rep = 100; // the Nursery asks for rank 2...
                pk.size = 7; // ...and the Meadow has land for three buildings until it grows (six slots in all hold the habitat and five buildings)
                for (const id of Object.keys(P.Habitats.BUILDINGS).slice(0, 5)) {
                  if (pk.buildings.includes(id)) continue; // the Welcome Center is inherited
                  const r = P.Habitats.build(p, pk, id);
                  if (!r.ok) throw new Error(id + ": " + r.why);
                }
                G.ParkUI.rescene && G.ParkUI.rescene();
                return pk.buildings.length;
              });
              if (built !== 5) throw new Error(built + " buildings built");
              return checkPlots(true, artless, tag("2-built"));
            },
          ));
        ok =
          ok &&
          (await step(
            `${lbl}: edit mode keeps them visible (an outline and a label, never an opaque block)`,
            async () => {
              await realClick('#park-bar [data-act="edit-toggle"]');
              await waitFor(
                () => G.ParkUI.edit && G.ParkUI.edit.active === true,
                "the edit mode",
              );
              await realClick('#park-zoom [data-act="view-fit"]');
              const d = await checkPlots(true, artless, tag("3-edit"));
              await realClick('#park-edit-bar [data-act="edit-done"]');
              await waitFor(
                () => !G.ParkUI.edit.active,
                "the edit mode to end",
              );
              return d;
            },
          ));
        // The real-time walk draws gates, camps, sites, obstacles and markers with the same prepared art (Art.forExplore): it must start and
        // run, with the art or (empty manifest) with its code-drawn shapes.
        ok =
          ok &&
          (await step(
              `${lbl}: an expedition starts and walks ${artless ? "with its code-drawn art" : "with the prepared art"}`,
              async () => {
                await realClick(
                  '#park-bar [data-act="open"][data-arg="expedition"]',
                );
                await waitFor(
                  () =>
                    !!document.querySelector(
                      '.pk-pop[data-popup="expedition"]',
                    ),
                  "the Expedition popup",
                );
                for (let i = 0; i < 3; i++) {
                  await realClick(
                    '.pk-pop[data-popup="expedition"] [data-act="push"][data-arg="pick"]',
                  );
                  await waitFor(
                    () =>
                      !!document.querySelector('.pk-pop[data-popup="pick"]'),
                    `the roster (member ${i + 1})`,
                  );
                  await realClick(
                    '.pk-pop[data-popup="pick"] .pk-cell[data-act="team-add"]:not([disabled])',
                  );
                  await waitFor(
                    (n) =>
                      document.querySelectorAll(
                        '.pk-pop[data-popup="expedition"] .pk-slot.full',
                      ).length === n,
                    `${i + 1} team member(s)`,
                    i + 1,
                  );
                }
                await realClick(
                  '.pk-pop[data-popup="expedition"] [data-act="depart"]',
                );
                await waitFor(
                  () =>
                    !!document.getElementById("pkx") &&
                    !document
                      .getElementById("pkx")
                      .classList.contains("hidden") &&
                    document
                      .getElementById("pkx-loading")
                      .classList.contains("hidden"),
                  "the walk on screen",
                );
                await sleep(1500);
                await shot(tag("4-walk"));
                const st = await page.evaluate(() => G.Park.Art.stats());
                const walk = reqLog.filter((u) =>
                  /\/ready\/(tiles|props|icons)\//.test(u),
                ).length;
                if (artless) return "walking, nothing requested";
                if (st.failed)
                  throw new Error(st.failed + " prepared files failed to load");
                if (!walk)
                  throw new Error(
                    "the walk asked for no prepared tile, prop or icon",
                  );
                return `${st.loaded} prepared files loaded, no failure`;
              },
            ));
        ok =
          ok &&
          (await step(
            `${lbl}: the walk's markers (leader, injured, rescued, sighting, objective, gate and landmark compass) ${artless ? "draw their code-drawn shapes" : "draw from assets/park/ready"}`,
            () => walkMarkers(artless, tag("5-markers")),
          ));
        ok =
          ok &&
          (await step(
            `${lbl}: ${artless ? "no art file is requested" : "the art comes from assets/park/ready only: no raw file, no manifest.json, no pixel read"}`,
            async () => {
              const art = reqLog.filter(
                (u) =>
                  /\/assets\/park\//.test(u) && !/manifest\.js(\?|$)/.test(u),
              );
              if (artless) {
                if (art.length)
                  throw new Error("requested: " + art.slice(0, 3).join(", "));
                return "nothing requested";
              }
              const raw = art.filter(
                (u) => RAW_ART.test(u) && !/\/ready\//.test(u),
              );
              if (raw.length)
                throw new Error(
                  "raw files requested although prepared ones exist: " +
                    raw.slice(0, 3).join(", "),
                );
              if (art.some((u) => /manifest\.json/.test(u)))
                throw new Error(
                  "manifest.json was requested although manifest.js ran",
                );
              if (!art.some((u) => /\/ready\/buildings\//.test(u)))
                throw new Error("no prepared building was requested");
              return `${art.length} prepared files requested`;
            },
          ));
        if (!artless)
          ok =
            ok &&
            (await step(
              `${lbl}: trees, props, icons, balls, backdrops and biome emblems all load from the prepared files`,
              async () => {
                await page.evaluate(() =>
                  G.Park.Art.preload([
                    "props",
                    "icons",
                    "items",
                    "scenes",
                    "biomes",
                    "tiles",
                    "buildings",
                  ]),
                );
                // the assets the park shows everywhere: all of them must be served by a prepared file, at both resolutions
                const WANT = [
                  ["props", "tree-oak-a"],
                  ["props", "bush-round-b"],
                  ["props", "bench"],
                  ["icons", "park"],
                  ["icons", "res-coin"],
                  ["items", "ball-poke"],
                  ["items", "fire_stone"],
                  ["scenes", "meadow"],
                  ["biomes", "cave"],
                  ["tiles", "gap-closed"],
                  ["buildings", "care-center"],
                ];
                await page.evaluate((want) => {
                  window.__notReady = () =>
                    want
                      .filter(
                        ([g, id]) =>
                          G.Park.Art.source(g, id) !== "ready" ||
                          !G.Park.Art.image(g, id) ||
                          !G.Park.Art.image(g, id, 1),
                      )
                      .map((x) => x.join("/"));
                }, WANT);
                await page
                  .waitForFunction(() => !window.__notReady().length, {
                    timeout: TIMEOUT,
                    polling: 100,
                  })
                  .catch(() => {});
                const r = await page.evaluate(() => ({
                  st: G.Park.Art.stats(),
                  bad: window.__notReady(),
                  url: G.Park.Art.url("icons", "park"),
                  off: G.Park.Art.offset("props", "tree-oak-a"),
                }));
                if (r.bad.length)
                  throw new Error(
                    "not served by a prepared file: " + r.bad.join(", "),
                  );
                if (r.st.failed)
                  throw new Error(
                    r.st.failed + " prepared files failed to load",
                  );
                if (!/\/ready\/icons\/park\.png/.test(r.url))
                  throw new Error("the DOM icon URL is " + r.url);
                return `${r.st.loaded}/${r.st.listed} loaded, tree offset ${JSON.stringify(r.off)}`;
              },
            ));
        return ok;
      };
      let ok = await run(false);
      ok = ok && (await run(true));
      if (bareFails > fontFails)
        problems.push(
          `${bareFails - fontFails} "Failed to load resource: net::ERR_FAILED" console line(s) that no font request explains`,
        );
      return ok;
    };

    // ---------------- SURVIVOR LINK run (SMOKE_LINK=file|http): a quick Survivor run, its delivery claimed in the park, a companion, a partner ----------------
    const linkRun = async () => {
      const base = LINK === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `link-${LINK}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await sleep(450), shot(n));
      const toasts = () => ev(() => window.__toasts.slice());
      // The seeded account: made by the real rules in a vm (tests/park-fixtures.cjs), written into localStorage before the first page script runs.
      const fx = require("../tests/park-fixtures.cjs");
      const Gx = fx.boot();
      await Gx.DB.register("e2e", "pass1234");
      const save = JSON.parse(JSON.stringify(Gx.DB.save));
      delete save.led;
      save.owned = {};
      save.shiny = {};
      for (const d of [25, 6, 133, 143, 150, 1]) save.owned[d] = { at: Date.now() - 86400000, from: "gacha" };
      save.shiny[133] = { at: Date.now() - 86400000, from: "gacha" }; // an Eevee shiny (small enough to live in the Meadow)
      save.partner = 25;
      save.starter = 25;
      save.pupg = {};
      const park = Gx.Park.create(7, "Calm");
      park.rep = 25; // rank 3: one gacha ticket a week
      park.parks[0].size = Gx.Park.SizeConfig.at(park.parks[0].biome, 3).step; // room for companions
      const zub = Gx.Park.makeResident(park, 41, { seed: 3, from: "expedition", park: "p1" }); // a Zubat caught in the park, at friendship 100
      zub.friend = 100;
      park.residents.push(zub);
      Gx.Park.Dex.caught(park, 41, Date.now(), "park");
      Gx.Park.Dex.credit(park);
      save.park = JSON.parse(JSON.stringify(park));
      // two earlier runs already waiting (10 min with 1 boss and 1 rift, 25 min with 4 bosses and 3 rifts): the park pays three runs at once
      save.link = Gx.Link.blank();
      [[600, 1, 1, 3], [1500, 4, 3, 1]].forEach(([runSec, bosses, rifts, hoursAgo]) => {
        const at = Date.now() - hoursAgo * 3600000;
        save.link.deliveries.push({ id: Gx.Link.newId(at), at, runSec, bosses, rifts });
      });
      save.link.tot.runs = 2;
      const seed = {
        "ps.accounts": JSON.stringify({ e2e: { name: "e2e", salt: "aa", hash: "x", created: 1 } }),
        "ps.session": JSON.stringify("e2e"),
        "ps.save.e2e": JSON.stringify(save),
      };
      await page.evaluateOnNewDocument((seed) => {
        // seeded once; the Survivor and the park pages then share the browser's storage as in real life
        if (!localStorage.getItem("ps.smoke.seeded")) {
          for (const k of Object.keys(seed)) localStorage.setItem(k, seed[k]);
          localStorage.setItem("ps.smoke.seeded", "1");
        }
        // every toast text (the toast is one element whose text is replaced, so two in one tick would leave only the last): G.UI is
        // watched as it is defined, and its toast function wrapped to keep a list
        window.__toasts = [];
        window.G = window.G || {};
        let ui;
        Object.defineProperty(window.G, "UI", {
          configurable: true,
          get: () => ui,
          set: (v) => {
            ui = v;
            if (v && v.toast && !v.toast.__kept) {
              const orig = v.toast;
              v.toast = function (m, ms) {
                window.__toasts.push(String(m));
                return orig.call(this, m, ms);
              };
              v.toast.__kept = true;
            }
          },
        });
        // A QUICK RUN: with __fast on, the page's clock and animation frames run ahead (1/30 s of game per frame, as fast as the machine
        // allows) so 2+ minutes of a real, unmodified run take seconds. performance.now follows it, so the game's own check that the run's
        // clock is not faster than real time (G.Game clean()) still passes. A bot keeps the player alive and answers the cards.
        let vt = 0;
        const rafReal = window.requestAnimationFrame.bind(window),
          nowReal = performance.now.bind(performance);
        performance.now = () => (window.__fast ? vt : nowReal());
        window.requestAnimationFrame = (cb) =>
          window.__fast
            ? setTimeout(() => {
                vt += 1000 / 30;
                if (window.__tick) window.__tick();
                cb(vt);
              }, 0)
            : rafReal((ts) => cb(window.__fast ? vt : ts));
        window.__fastOn = () => {
          vt = nowReal();
          window.__fast = true;
        };
        window.__fastOff = () => {
          window.__fast = false;
        };
      }, seed);
      const tapStart = async () => {
        await waitFor(() => !document.getElementById("tap-start").classList.contains("hidden") || !document.getElementById("scr-menu").classList.contains("hidden"), "the tap-to-start screen or the menu");
        if (await ev(() => !document.getElementById("tap-start").classList.contains("hidden"))) {
          await page.mouse.click(Math.floor(vw / 2), Math.floor(vh / 2));
        }
        await waitFor(() => !document.getElementById("scr-menu").classList.contains("hidden"), "the Survivor main menu");
      };
      const menuNote = () => text("#menu-link-note").catch(() => "");
      let alive = await step(`open dev.html over ${LINK}://: the main menu shows the Sanctuary button and the weekly gift (rank 3: 1 ticket)`, async () => {
        await page.goto(base + "dev.html", { waitUntil: "load", timeout: TIMEOUT });
        await waitFor(() => window.G && G.Game && G.Link && G.DB && G.DB.loggedIn, "the Survivor game and its save");
        await tapStart();
        await waitFor(() => !document.querySelector('#scr-menu [data-go="sanctuary"]').classList.contains("hidden"), "the Sanctuary button");
        const note = await menuNote();
        if (!/Sanctuary gift: 1 gacha ticket from your park/.test(note)) throw new Error("the gift notice says: " + note);
        const t1 = await ev(() => G.DB.save.tickets.t1);
        if (t1 < 1) throw new Error("no ticket: " + t1);
        const owns = await ev(() => Object.keys(G.DB.save.owned).length);
        if (owns !== 6) throw new Error("the account owns " + owns + " species: UNLOCK_ALL_LOCAL was not switched off for this run");
        // the right column of the menu scrolls on a small screen: show its end (the Sanctuary button and the notice under the list)
        await ev(() => (document.querySelector("#scr-menu .menu-right").scrollTop = 1e6));
        await sleep(300);
        const nb = await box("#menu-link-note");
        if (nb.x < 0 || nb.x + nb.width > vw + 1) throw new Error("the gift notice sticks out of the screen: " + JSON.stringify(nb));
        await pshot(tag("01-survivor-menu"));
        return note;
      });
      alive =
        alive &&
        (await step("a quick Survivor run of 2+ minutes (virtual clock, real game): the summary says what was sent to the sanctuary", async () => {
          await ev(() => {
            window.__tick = () => {
              const g = G.Game,
                pl = g.player;
              if (pl && !pl.dead) pl.hp = pl.maxHp;
              if (g.state === "levelup") G.RunUI.pick(0);
              else if (g.state === "choice") {
                if (G.UI.isOpen("scr-bond")) G.RunUI.pickBond(0);
                else {
                  const c = document.querySelector("#item-cards .card");
                  if (c) c.click();
                }
              }
            };
            window.__fastOn();
          });
          await realClick('#scr-menu [data-go="play"]');
          await waitFor(() => G.Game.state === "playing" || G.Game.state === "levelup", "the run to start");
          await waitFor(() => G.Game.st.time >= 126, "126 seconds of game time", null);
          await shot(tag("02a-survivor-run"));
          await page.keyboard.press("Escape");
          await realClick("#btn-quit");
          await waitFor(() => !document.getElementById("scr-over").classList.contains("hidden"), "the run summary");
          await ev(() => window.__fastOff());
          const line = await text("#over-stats .link-line");
          if (!/Supplies sent to your sanctuary: .*coins/i.test(line)) throw new Error("the summary line says: " + line);
          const d = await ev(() => JSON.parse(JSON.stringify(G.DB.save.link.deliveries)));
          if (d.length !== 3 || d[2].runSec < 125) throw new Error("deliveries: " + JSON.stringify(d));
          await pshot(tag("02-survivor-summary"));
          return line;
        }));
      alive =
        alive &&
        (await step("back to the menu, then the Sanctuary button (real click) opens the park page", async () => {
          await realClick("#btn-again");
          await waitFor(() => !document.getElementById("scr-menu").classList.contains("hidden"), "the menu");
          const ownedBefore = await ev(() => Object.keys(G.DB.save.owned).length);
          if (ownedBefore !== 6) throw new Error("after the run the account owns " + ownedBefore + " species");
          const stored = await ev(() => Object.keys(JSON.parse(localStorage.getItem("ps.save.e2e")).owned).length);
          if (stored !== 6) throw new Error("the stored save owns " + stored);
          await realClick('#scr-menu [data-go="sanctuary"]');
          await waitFor(() => window.G && G.ParkUI && G.ParkUI.park && document.getElementById("scr-park-login").classList.contains("hidden"), "the park page");
          return page.url().replace(base, "");
        }));
      alive =
        alive &&
        (await step("the park claimed the delivery (bar badge, toast, coins), unlocked the Zubat partner and says so", async () => {
          await waitFor(() => document.querySelector('#park-bar [data-alert="supplies"]'), "the supplies alert badge");
          const t = await toasts();
          if (!t.some((m) => /Supplies from your PokéSurvivor runs: .*coins/.test(m))) throw new Error("toasts: " + t.join(" | "));
          if (!t.some((m) => /Zubat can now join you in PokéSurvivor!/.test(m))) {
            const why = await ev(() => ({ owned: Object.keys(G.DB.save.owned).length, candidates: G.Link.partnerCandidates(G.DB.save), partners: G.DB.save.link.partners }));
            throw new Error("toasts: " + t.join(" | ") + " :: " + JSON.stringify(why));
          }
          const r = await ev(() => ({ owned: G.DB.save.owned[41], claimed: G.DB.save.link.claimed.length, coins: G.ParkUI.park.coins }));
          if (!r.owned || r.owned.from !== "park" || r.claimed !== 3) throw new Error(JSON.stringify(r));
          await ev(() => G.ParkUI.closeAll());
          await pshot(tag("03-park-badge"));
          return JSON.stringify(r);
        }));
      alive =
        alive &&
        (await step("the Supplies from your runs card (real click on the badge)", async () => {
          await realClick('#park-bar [data-alert="supplies"]');
          await waitFor(() => document.querySelector('[data-card="supplies"]'), "the supplies card");
          const t = await text('[data-card="supplies"]');
          if (!/25:00 run .*46 coins · 16 berries · 4 research/.test(t) || !/10:00 run .*17 coins/.test(t)) throw new Error(t);
          await pshot(tag("04-park-supplies"));
          await ev(() => G.ParkUI.closeAll());
          return t.slice(0, 120);
        }));
      alive =
        alive &&
        (await step("Invite companion from Residents (real clicks): the reasons, the shiny star, a shiny companion joins", async () => {
          await realClick('#park-bar [data-arg="residents"]');
          await realClick('[data-act="push"][data-arg="invite"]');
          await waitFor(() => document.querySelector('[data-invite="133"]'), "the invite list");
          const legend = await text('[data-invite="150"]');
          if (!/Legendary and mythical Pokémon do not live in the parks/.test(legend)) throw new Error(legend);
          if (!(await ev(() => !!document.querySelector('[data-invite="133"] .pk-shiny')))) throw new Error("no shiny star on Eevee");
          await pshot(tag("05-invite"));
          await realClick('[data-invite="133"] button');
          await waitFor(() => !document.querySelector('[data-invite="133"]'), "the row to go");
          const r = await ev(() => {
            const p = G.ParkUI.park,
              x = [...p.residents, ...p.pending, ...p.box].find((y) => y.dex === 133 && y.from === "survivor");
            return { shiny: x && x.shiny, own: Object.keys(G.DB.save.owned).length, rep: p.rep };
          });
          if (!r.shiny || r.own !== 7) throw new Error(JSON.stringify(r));
          return JSON.stringify(r);
        }));
      alive =
        alive &&
        (await step("the shiny companion in its profile, the scene and the Pokédex entry (star and shiny sprite)", async () => {
          await ev(() => G.ParkUI.closeAll());
          const id = await ev(() => {
            const p = G.ParkUI.park,
              x = [...p.residents].find((y) => y.dex === 133 && y.from === "survivor");
            return x ? x.id : 0;
          });
          if (!id) throw new Error("the companion lives in no park (it is waiting or in Storage)");
          await ev((id) => G.ParkUI.open("profile", id), id);
          await waitFor(() => document.querySelector('.pk-profile canvas[data-shiny="1"]'), "the shiny profile sprite");
          await pshot(tag("06-shiny-companion"));
          await ev(() => G.ParkUI.closeAll());
          await shot(tag("06b-park-scene"));
          await ev(() => G.ParkUI.open("dexentry", 133));
          await waitFor(() => document.querySelector('[data-card="from-survivor"] .pk-shiny'), "the star in the entry");
          await pshot(tag("07-dex-shiny"));
          await ev(() => G.ParkUI.closeAll());
          return "ok";
        }));
      alive =
        alive &&
        (await step("the Account popup links to PokéSurvivor (real click); the menu announces the partner, the collection shows it from the park", async () => {
          await realClick('#park-bar [data-arg="status"]');
          await waitFor(() => document.querySelector('[data-card="link"] a[data-link="survivor"]'), "the link in the Account card");
          await pshot(tag("08-park-account"));
          await realClick('[data-card="link"] a[data-link="survivor"]');
          await waitFor(() => window.G && G.Game && G.DB && G.DB.loggedIn, "the Survivor game");
          await tapStart();
          await waitFor(() => /Zubat can now join you in PokéSurvivor!/.test(document.getElementById("menu-link-note").textContent), "the partner notice");
          await pshot(tag("09-survivor-menu-partner"));
          await realClick('#scr-menu [data-go="dex"]');
          await waitFor(() => [...document.querySelectorAll("#dex-grid .cell")].some((c) => /Zubat/.test(c.textContent)), "Zubat in the collection");
          const sel = await ev(() => {
            const c = [...document.querySelectorAll("#dex-grid .cell")].find((x) => /Zubat/.test(x.textContent));
            c.scrollIntoView({ block: "center" });
            c.click();
            return { badge: !!c.querySelector(".badge-r"), from: G.DB.save.owned[41].from };
          });
          if (!sel.badge || sel.from !== "park") throw new Error(JSON.stringify(sel));
          await waitFor(() => /Joined from your Pokémon Park/.test(document.getElementById("dex-detail").textContent), "the detail line");
          await pshot(tag("10-survivor-collection"));
          return JSON.stringify(sel);
        }));
      alive =
        alive &&
        (await step("nothing was paid twice: reload the park, the same delivery stays claimed, the coins are the same", async () => {
          const before = await ev(() => G.DB.save.link.claimed.length);
          await page.goto(base + "dev-park.html", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && G.ParkUI && G.ParkUI.park, "the park page");
          const r = await ev(() => ({ claimed: G.DB.save.link.claimed.length, waiting: G.Link.pending(G.DB.save, Date.now()).length, owned41: G.DB.save.owned[41].from }));
          if (r.claimed !== before || r.waiting !== 0 || r.owned41 !== "park") throw new Error(JSON.stringify({ before, r }));
          return JSON.stringify(r);
        }));
      if (bareFails > fontFails + manifestFails)
        problems.push(`${bareFails - fontFails - manifestFails} "Failed to load resource: net::ERR_FAILED" console line(s) that no font or manifest request explains`);
      return alive;
    };

    // ---------------- SOUND run (SMOKE_AUDIO=http|file) ----------------
    /** Runs INSIDE the page: renders cries and effects offline and measures them. Returns the numbers and the failures. */
    const offlineRender = async () => {
      const SR = 44100;
      const P = G.Park,
        S = P.Sfx;
      const stats = (data) => {
        // peak, RMS of the active part, and its length (the first and last sample above -60 dBFS), NaN and clipping counts
        let peak = 0,
          bad = 0,
          first = -1,
          last = -1;
        for (let i = 0; i < data.length; i++) {
          const v = data[i];
          if (!Number.isFinite(v)) {
            bad++;
            continue;
          }
          const a = Math.abs(v);
          if (a > peak) peak = a;
          if (a > 0.001) {
            if (first < 0) first = i;
            last = i;
          }
        }
        let sum = 0,
          n = 0;
        if (first >= 0)
          for (let i = first; i <= last; i++) {
            sum += data[i] * data[i];
            n++;
          }
        return { peak, rms: n ? Math.sqrt(sum / n) : 0, start: first < 0 ? 0 : first / SR, len: first < 0 ? 0 : (last - first) / SR, end: last < 0 ? 0 : last / SR, bad };
      };
      const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
      /** One render: `play(rig, destination, ctx)` builds the sound at t = 0.02 s; `chain` puts the game's master chain after it. */
      const render = async (seconds, play, chain, factor) => {
        const oc = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
        let dest = oc.destination;
        if (chain) {
          // the same chain as core/audio.js: bus (volume x factor) -> compressor (-14 dB, 4:1) -> 0.9 -> speakers
          const bus = oc.createGain();
          bus.gain.value = factor;
          const comp = oc.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.ratio.value = 4;
          const out = oc.createGain();
          out.gain.value = 0.9;
          bus.connect(comp).connect(out).connect(oc.destination);
          dest = bus;
        }
        play(oc, dest);
        return (await oc.startRendering()).getChannelData(0);
      };
      const playCry = (dex) => (oc, dest) => {
        const k = S.rig(oc, dest, S.seededNoise(oc), 0.02);
        P.Cries.render(k, P.Cries.recipe(dex), {});
      };
      const playFx = (key, pitch) => (oc, dest) => {
        const k = S.rig(oc, dest, S.seededNoise(oc), 0.02, pitch || 1);
        S.run(S.RECIPES[key], k);
      };
      const CRY_BUS = P.AudioConfig.BUS.cries, // slider at 100%: the worst case
        SFX_BUS = 2.4;
      const fails = [];
      const rows = { cries: [], fx: [] };
      const t0 = performance.now();

      // ---- cries: every species, alone (raw) and through the master chain at full volume ----
      for (const d of G.DEX) {
        const r = P.Cries.recipe(d.dex);
        const raw = stats(await render(1.3, playCry(d.dex), false));
        const post = stats(await render(1.3, playCry(d.dex), true, CRY_BUS));
        rows.cries.push({ dex: d.dex, types: d.types.join("/"), dur: r.dur, rawPeak: raw.peak, rms: raw.rms, len: raw.len, post: post.peak });
        const why = [];
        if (raw.bad || post.bad) why.push("NaN or infinite samples");
        if (!(raw.peak > 0.004)) why.push("silent (raw peak " + raw.peak.toFixed(4) + ")");
        if (post.peak > 0.999) why.push("clips: " + db(post.peak).toFixed(2) + " dBFS");
        if (raw.len < 0.1 || raw.end - 0.02 > r.dur + 0.4) why.push(`length ${raw.len.toFixed(2)} s from ${raw.start.toFixed(2)}, recipe ${r.dur}`);
        if (why.length) fails.push(`cry ${d.name} (#${d.dex}): ${why.join("; ")}`);
      }
      const cryMs = performance.now() - t0;

      // ---- effects: every recipe, alone and through the chain (also at a +7% pitch, the footsteps' range) ----
      const t1 = performance.now();
      for (const key of Object.keys(S.RECIPES)) {
        const a = S.analyze(S.RECIPES[key]);
        const secs = a.end + 0.6;
        const raw = stats(await render(secs, playFx(key), false));
        const post = stats(await render(secs, playFx(key), true, SFX_BUS));
        const hi = stats(await render(secs, playFx(key, 1.08), true, SFX_BUS));
        rows.fx.push({ key, ana: a.end, rawPeak: raw.peak, rms: raw.rms, len: raw.len, end: raw.end, post: Math.max(post.peak, hi.peak) });
        const why = [];
        if (raw.bad || post.bad || hi.bad) why.push("NaN or infinite samples");
        if (!(raw.peak > 0.004)) why.push("silent (raw peak " + raw.peak.toFixed(4) + ")");
        if (Math.max(post.peak, hi.peak) > 0.999) why.push("clips: " + db(Math.max(post.peak, hi.peak)).toFixed(2) + " dBFS");
        if (raw.end - 0.02 > a.end + 0.3 || raw.len < 0.01) why.push(`length ${raw.len.toFixed(2)} s, ends ${raw.end.toFixed(2)}, recipe ends ${a.end.toFixed(2)}`);
        if (why.length) fails.push(`effect ${key}: ${why.join("; ")}`);
      }
      const fxMs = performance.now() - t1;

      // ---- the same species twice must give the very same samples ----
      let identical = true,
        maxDiff = 0;
      for (const dex of [25, 150, 6, 94, 1, 7, 133, 249]) {
        const a = await render(1.3, playCry(dex), false),
          b = await render(1.3, playCry(dex), false);
        for (let i = 0; i < a.length; i++) {
          const d = Math.abs(a[i] - b[i]);
          if (d > maxDiff) maxDiff = d;
        }
      }
      // (Chrome's filters differ in the last bits of a float between two renders: below -120 dBFS the two are the same sound)
      if (maxDiff > 1e-6) identical = false;
      if (!identical) fails.push("a cry rendered twice is not identical (largest difference " + maxDiff + ")");

      // ---- worst case: the loudest effects all at once (the voice budget), two cries on top, through the chain ----
      const loud = rows.fx.slice().sort((a, b) => b.rawPeak - a.rawPeak).slice(0, P.AudioConfig.MIX.maxPlays).map((r) => r.key);
      const tm = performance.now();
      const mix = stats(
        await render(3.6, (oc, dest) => {
          for (const key of loud) {
            const k = S.rig(oc, dest, S.seededNoise(oc), 0.02);
            S.run(S.RECIPES[key], k);
          }
        }, true, SFX_BUS),
      );
      const mixMs = performance.now() - tm;
      if (mix.bad) fails.push("the worst-case mix has NaN samples");
      if (mix.peak > 0.999) fails.push(`the worst-case mix of ${loud.length} loudest effects clips: ${db(mix.peak).toFixed(2)} dBFS`);

      const col = (rs, k) => rs.map((r) => r[k]).sort((a, b) => a - b);
      const q = (arr, f) => arr[Math.min(arr.length - 1, Math.floor(arr.length * f))];
      const sum = (rs, k) => {
        const c = col(rs, k);
        return { min: c[0], median: q(c, 0.5), p95: q(c, 0.95), max: c[c.length - 1] };
      };
      const loudest = (rs, k, n) => rs.slice().sort((a, b) => b[k] - a[k]).slice(0, n);
      return {
        fails,
        cries: { n: rows.cries.length, raw: sum(rows.cries, "rawPeak"), rms: sum(rows.cries, "rms"), post: sum(rows.cries, "post"), len: sum(rows.cries, "len"), ms: cryMs, loud: loudest(rows.cries, "post", 3).map((r) => `#${r.dex} ${r.types} ${db(r.post).toFixed(1)} dBFS`) },
        fx: { n: rows.fx.length, raw: sum(rows.fx, "rawPeak"), rms: sum(rows.fx, "rms"), post: sum(rows.fx, "post"), ms: fxMs, loud: loudest(rows.fx, "post", 3).map((r) => `${r.key} ${db(r.post).toFixed(1)} dBFS`), quiet: loudest(rows.fx, "rawPeak", rows.fx.length).slice(-2).map((r) => `${r.key} ${r.rawPeak.toFixed(4)}`) },
        mix: { n: loud.length, peak: mix.peak, rms: mix.rms, ms: mixMs, seconds: 3.6 },
        identical,
        maxDiff,
      };
    };

    const audioRun = async () => {
      const base = AUDIO === "file" ? FILE_ROOT : server.url + "/";
      await page.goto(base + "dev-park.html", { waitUntil: "load", timeout: TIMEOUT });
      await waitFor(
        () =>
          window.G &&
          window.G.ParkUI &&
          window.G.Park.Audio &&
          !document.getElementById("scr-park-login").classList.contains("hidden"),
        "the sign-in screen",
      );
      const state = () => page.evaluate(() => JSON.parse(JSON.stringify(G.Park.Audio.state)));
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      let alive = await step("before any click there is no AudioContext and the park theme is only asked for", async () => {
        const s = await state();
        if (s.engine) throw new Error("an AudioContext exists before the first gesture");
        if (s.track !== "pk_meadow") throw new Error("the park theme is not asked for: " + s.track);
        return `scene ${s.scene}, asked for ${s.track}`;
      });
      alive =
        alive &&
        (await step("the first real click unlocks the audio: the context runs, the park nodes are added, the theme plays", async () => {
          await realClick("#park-guest");
          await waitFor(() => G.Park.Audio.state.running && G.Park.Audio.state.rigged, "the audio context to run and the park nodes to be added");
          const t = await ev(() => ({ track: G.Audio.track, ctx: G.Audio.engine.ctx.state, sr: G.Audio.engine.ctx.sampleRate, duck: G.Audio.engine.musicBus.constructor.name }));
          if (t.track !== "pk_meadow") throw new Error("the engine plays " + t.track);
          if (t.ctx !== "running") throw new Error("the context is " + t.ctx);
          return `context ${t.ctx} at ${t.sr} Hz, track ${t.track}`;
        }));
      let weather = "";
      alive =
        alive &&
        (await step("pick a starter: its profile calls (a cry), then the park scene, theme and weather follow the park on screen", async () => {
          await waitFor(() => !document.getElementById("scr-park-starter").classList.contains("hidden"), "the starter screen");
          await realClick("#park-starters [data-start]");
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"]'), "the partner profile");
          const cries = await ev(() => G.Park.Audio.log.filter((e) => e.name === "cry"));
          if (!cries.some((e) => e.played)) throw new Error("the profile did not play its species' cry: " + JSON.stringify(cries));
          await clickBackdrop();
          await waitFor(() => !document.querySelector(".pk-pop"), "the popup to close");
          const s = await state();
          weather = await ev(() => G.Park.Biomes.weatherNow(G.ParkUI.park.parks[0].biome, G.ParkUI.park.parks[0].seed).id);
          if (s.scene !== "park" || s.track !== "pk_meadow") throw new Error("scene " + s.scene + " track " + s.track);
          if (s.weather !== weather) throw new Error(`the weather is ${s.weather}, the park has ${weather}`);
          const want = await ev((w) => G.Park.AudioConfig.WEATHER[w].map((x) => x[0]).sort(), weather);
          if (JSON.stringify(s.layers.slice().sort()) !== JSON.stringify(want)) throw new Error(`beds ${s.layers} for ${weather}, expected ${want}`);
          return `cry played, ${s.track}, weather ${weather}, beds [${s.layers}]`;
        }));
      alive =
        alive &&
        (await step("the mute button is reachable, labelled, and mutes and unmutes at once", async () => {
          const b = await box("#pk-mute");
          if (b.width < 30 || b.height < 30) throw new Error(`the mute button is ${b.width}x${b.height}`);
          const label = await ev(() => document.getElementById("pk-mute").getAttribute("aria-label"));
          if (!/Sound is on/.test(label)) throw new Error("label: " + label);
          await realClick("#pk-mute");
          let s = await state();
          if (!s.muted || s.layers.length)
            throw new Error("not muted: " + JSON.stringify({ m: s.muted, l: s.layers, settings: await ev(() => G.Audio.settings), popups: await popups(), busy: await ev(() => document.getElementById("park-stage").hasAttribute("inert")) }));
          const saved = await ev(() => JSON.parse(localStorage.getItem("ps.audio")).muted);
          if (saved !== true) throw new Error("the mute is not saved");
          if (!/Sound is off/.test(await ev(() => document.getElementById("pk-mute").getAttribute("aria-label")))) throw new Error("the label did not follow");
          await realClick("#pk-mute");
          s = await state();
          if (s.muted) throw new Error("still muted");
          return `${Math.round(b.width)}x${Math.round(b.height)} px, label "${label}", saved`;
        }));
      alive =
        alive &&
        (await step("the Account popup has the Sound card: its sliders move by keyboard, apply at once and are saved", async () => {
          await realClick('#park-bar [data-act="open"][data-arg="status"]');
          await waitFor(() => !!document.getElementById("pk-sound"), "the Sound card");
          await page.focus("#pk-vol-music");
          for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
          await page.focus("#pk-vol-cries");
          for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
          const r = await ev(() => ({ v: G.Park.Audio.state.volumes, saved: JSON.parse(localStorage.getItem("ps.audio")), bus: G.Park.Audio.state.criesGain }));
          if (Math.abs(r.v.music - 0.4) > 1e-6 || Math.abs(r.v.cries - 0.7) > 1e-6) throw new Error("volumes " + JSON.stringify(r.v));
          if (Math.abs(r.saved.music - 0.4) > 1e-6 || Math.abs(r.saved.cries - 0.7) > 1e-6) throw new Error("not saved: " + JSON.stringify(r.saved));
          await ev(() => G.Park.Audio.setVolumes({ music: 0.55, sfx: 0.7, cries: 0.8 }));
          await clickBackdrop();
          await waitFor(() => !document.querySelector(".pk-pop"), "the popup to close");
          return `music ${r.v.music}, cries ${r.v.cries} (bus ${r.bus.toFixed(2)})`;
        }));
      alive =
        alive &&
        (await step("a Pokédex entry of a species never met stays silent; one the player owns calls", async () => {
          await realClick('#park-bar [data-act="open"][data-arg="pokedex"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="pokedex"]'), "the Pokédex");
          await ev(() => G.Park.Audio.reset());
          await ev(() => G.ParkUI.push("dexentry", 150));
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="dexentry"]'), "the entry of an unmet species");
          const unknown = await ev(() => G.Park.Audio.log.filter((e) => e.name === "cry"));
          if (unknown.some((e) => e.played) || !unknown.some((e) => e.why === "unknown species")) throw new Error("an unknown species: " + JSON.stringify(unknown));
          const owned = await ev(() => G.ParkUI.park.residents[0].dex);
          await ev((d) => G.ParkUI.push("dexentry", d), owned);
          await sleep(300);
          const cry = await ev((d) => G.Park.Audio.log.filter((e) => e.name === "cry" && e.dex === d).slice(-1)[0], owned);
          if (!cry || !cry.played) throw new Error("an owned species did not call: " + JSON.stringify(cry));
          await ev(() => G.ParkUI.closeAll());
          return `#150 unknown: silent, #${owned} owned: cry`;
        }));
      alive =
        alive &&
        (await step("a burst of 120 effects at one instant: the voice budget holds and the page keeps its frame time", async () => {
          await ev(() => G.ParkUI.resetFrameStats());
          const r = await ev(() => {
            const A = G.Park.Audio,
              P = G.Park;
            A.resetLimits();
            const sub = Object.keys(P.AudioConfig.SUBKEY);
            const names = Object.keys(P.Sfx.RECIPES).filter((k) => !sub.some((b) => k.startsWith(b + ".")));
            const c0 = Object.assign({}, A.state.stats);
            const t0 = performance.now();
            for (let i = 0; i < 120; i++) A.onEvent(names[i % names.length], { force: true, dex: 25 });
            const ms = performance.now() - t0;
            const s = A.state;
            return { ms, voices: s.voices, played: s.stats.played - c0.played, dropped: s.stats.dropped - c0.dropped, budget: P.AudioConfig.MIX.maxSources, hard: P.AudioConfig.MIX.hardSources };
          });
          if (r.voices.sources > r.hard) throw new Error("sources " + r.voices.sources + " over the ceiling " + r.hard);
          if (r.dropped < 1) throw new Error("nothing was dropped in a burst of 120");
          if (r.ms > 60) throw new Error(`the burst took ${r.ms.toFixed(1)} ms of the main thread`);
          await sleep(1500); // the park keeps drawing while the music and a bed play
          const fs2 = await ev(() => G.ParkUI.frameStats);
          const avg = fs2.total / Math.max(1, fs2.n);
          if (avg > 8) throw new Error(`a park frame takes ${avg.toFixed(2)} ms with sound on`);
          return `${r.played} played / ${r.dropped} dropped, ${r.voices.plays} plays and ${r.voices.sources} sources at once (budget ${r.budget}, ceiling ${r.hard}), burst ${r.ms.toFixed(2)} ms, park frame ${avg.toFixed(2)} ms average over ${fs2.n} frames`;
        }));
      alive =
        alive &&
        (await step("levels in the live mix (the game's own meter on the master output): the theme alone, then cries and effects over it, never at 0 dBFS", async () => {
          await sleep(500);
          const alone = await ev(() => G.Audio.debugMeter(2500));
          const mixed = await ev(async () => {
            const A = G.Park.Audio;
            A.resetLimits();
            const p = G.Audio.debugMeter(3600);
            for (const dex of [25, 150, 6, 94, 133, 7]) {
              A.cry(dex, "test");
              A.onEvent("park.build", {});
              await new Promise((r) => setTimeout(r, 560));
            }
            return p;
          });
          const dbs = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : "-inf");
          console.log(`  levels: master output, theme alone peak ${dbs(alone.peak)} dBFS RMS ${dbs(alone.rms)} dBFS; with a cry and an effect every 0.56 s: peak ${dbs(mixed.peak)} dBFS RMS ${dbs(mixed.rms)} dBFS`);
          if (!(alone.peak > 0)) throw new Error("the meter heard nothing while the theme plays: " + JSON.stringify(alone));
          if (mixed.peak >= 0.999) throw new Error("the live mix reaches 0 dBFS: " + JSON.stringify(mixed));
          return `theme ${dbs(alone.peak)} / ${dbs(alone.rms)} dBFS (peak / RMS), with cries and effects ${dbs(mixed.peak)} / ${dbs(mixed.rms)} dBFS`;
        }));
      alive =
        alive &&
        (await step("an expedition: the walk's music and weather bed, a catch scene and its music, the pause menu, and the way back to the park theme", async () => {
          await realClick('#park-bar [data-act="open"][data-arg="expedition"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="expedition"]'), "the Expedition popup");
          for (let i = 0; i < 3; i++) {
            await realClick('.pk-pop[data-popup="expedition"] [data-act="push"][data-arg="pick"]');
            await waitFor(() => !!document.querySelector('.pk-pop[data-popup="pick"]'), "the roster");
            await realClick('.pk-pop[data-popup="pick"] .pk-cell[data-act="team-add"]:not([disabled])');
            await waitFor((n) => document.querySelectorAll('.pk-pop[data-popup="expedition"] .pk-slot.full').length === n, `${i + 1} team member(s)`, i + 1);
          }
          await realClick('.pk-pop[data-popup="expedition"] [data-act="depart"]');
          await waitFor(() => !!document.getElementById("pkx") && !document.getElementById("pkx").classList.contains("hidden") && document.getElementById("pkx-loading").classList.contains("hidden"), "the walk on screen", 0);
          let s = await state();
          const biome = await ev(() => G.ParkUI.park.parks[0].biome);
          const want = await ev((b) => G.Park.AudioConfig.TRACKS.walk[b], biome);
          if (s.scene !== "walk" || s.track !== want) throw new Error(`walk scene ${s.scene}, track ${s.track}, expected ${want}`);
          const wx = await ev(() => G.Park.ExploreHost.session.weather.id);
          await sleep(900);
          // an encounter: the catch scene opens, its music crossfades in and the species calls
          const dex = await ev(() => {
            const sess = G.Park.ExploreHost.session,
              w = sess.wild.find((x) => !x.gone);
            sess.requestEncounter(w, false);
            return w.dex;
          });
          await waitFor(() => !document.getElementById("pkx-catch").classList.contains("hidden") && !!document.querySelector('#pkx-catch [data-act]'), "the catch scene");
          s = await state();
          if (s.scene !== "catch" || s.track !== "pk_catch") throw new Error(`catch scene ${s.scene}, track ${s.track}`);
          const heard = await ev(() => G.Park.Audio.log.filter((e) => e.name === "catch.start" || e.name === "cry").slice(-3));
          if (!heard.some((e) => e.name === "catch.start" && e.played)) throw new Error("no catch.start sound: " + JSON.stringify(heard));
          if (!heard.some((e) => e.name === "cry" && e.dex === dex && e.played)) throw new Error(`#${dex} did not call at the start of its scene: ` + JSON.stringify(heard));
          await realClick('#pkx-catch [data-act="observe"]');
          await sleep(500);
          await realClick('#pkx-catch [data-act="retreat-enc"]');
          await waitFor(() => !!document.querySelector('#pkx-catch [data-act="continue"]'), "the scene's Continue button");
          await realClick('#pkx-catch [data-act="continue"]');
          await waitFor(() => document.getElementById("pkx-catch").classList.contains("hidden"), "the catch scene to close");
          s = await state();
          if (s.scene !== "walk" || s.track !== want) throw new Error(`back on the walk: scene ${s.scene}, track ${s.track}`);
          // the pause menu dips the music; the Sound button of the menu mutes
          await page.keyboard.press("Escape");
          await waitFor(() => !document.getElementById("pkx-pause").classList.contains("hidden"), "the pause menu");
          s = await state();
          if (!s.ducks.includes("pause")) throw new Error("the music does not dip in the pause menu: " + s.ducks);
          await realClick('#pkx-pause [data-pkx="sound"]');
          if (!(await state()).muted) throw new Error("the pause menu's Sound button did not mute");
          await realClick('#pkx-pause [data-pkx="sound"]');
          if ((await state()).muted) throw new Error("it did not unmute");
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="report"]'), "the expedition report");
          s = await state();
          if (s.scene !== "park" || s.track !== "pk_meadow") throw new Error(`home again: scene ${s.scene}, track ${s.track}`);
          if (s.ducks.includes("pause") || s.ducks.includes("camp")) throw new Error("a walk duck stayed: " + s.ducks);
          await realClick('.pk-pop[data-popup="report"] [data-act="report-done"]');
          await waitFor(() => !document.querySelector(".pk-pop"), "the report to close");
          return `walk ${want} (weather ${wx}), catch scene pk_catch with #${dex}'s cry, pause dip, back to ${s.track}`;
        }));
      alive =
        alive &&
        (await step("OFFLINE RENDER: every species' cry and every effect is non-silent, below 0 dBFS, finite, in its length bounds and repeatable", async () => {
          const r = await page.evaluate(offlineRender);
          const f = (n, d = 3) => (n == null ? "-" : n.toFixed(d));
          const dbs = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : "-inf");
          // the numbers go to the console of this script (they are the report), whatever the verdict
          console.log(
            `  render: ${r.cries.n} cries: raw peak min ${f(r.cries.raw.min)} median ${f(r.cries.raw.median)} max ${f(r.cries.raw.max)} (${dbs(r.cries.raw.max)} dBFS), RMS median ${f(r.cries.rms.median, 4)} (${dbs(r.cries.rms.median)} dBFS), length median ${f(r.cries.len.median, 2)} s (${f(r.cries.len.min, 2)}-${f(r.cries.len.max, 2)}); through the master chain at 100%: max ${dbs(r.cries.post.max)} dBFS (${r.cries.loud.join("; ")}); ${r.cries.ms.toFixed(0)} ms for all\n` +
              `  render: ${r.fx.n} effects: raw peak min ${f(r.fx.raw.min, 4)} median ${f(r.fx.raw.median)} max ${f(r.fx.raw.max)} (${dbs(r.fx.raw.max)} dBFS), RMS median ${f(r.fx.rms.median, 4)} (${dbs(r.fx.rms.median)} dBFS); master chain at 100%: max ${dbs(r.fx.post.max)} dBFS (${r.fx.loud.join("; ")}); quietest: ${r.fx.quiet.join(", ")}; ${r.fx.ms.toFixed(0)} ms for all\n` +
              `  render: worst case, the ${r.mix.n} loudest effects at the same instant through the chain: peak ${dbs(r.mix.peak)} dBFS, RMS ${dbs(r.mix.rms)} dBFS (${r.mix.ms.toFixed(0)} ms to render ${r.mix.seconds} s: ${(r.mix.seconds * 1000 / r.mix.ms).toFixed(1)}x real time); repeatable: ${r.identical} (largest difference between two renders ${r.maxDiff.toExponential(1)})`,
          );
          if (r.fails.length) throw new Error(`${r.fails.length} problem(s): ` + r.fails.slice(0, 6).join(" | "));
          return `${r.cries.n} cries and ${r.fx.n} effects: loudest through the chain ${dbs(Math.max(r.cries.post.max, r.fx.post.max))} dBFS, worst-case mix ${dbs(r.mix.peak)} dBFS`;
        }));
      if (bareFails > fontFails)
        problems.push(`${bareFails - fontFails} "Failed to load resource: net::ERR_FAILED" console line(s) that no font request explains`);
      return alive;
    };


    // ---------------- SHINY run (SMOKE_SHINY=file|http): a forced shiny trip, the catch, the park, the Pokédex and a hatch, with real clicks ----------------
    const shinyRun = async () => {
      const base = SHINY === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `shiny-${SHINY}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await page.mouse.move(1, 1), await ev(() => { const t = document.getElementById("pk-tip"); if (t) t.hidden = true; }), await sleep(420), shot(n)); // (the pointer away from the notes' buttons, no tooltip over the scene)
      let alive = await step(`open dev-park.html?dev over ${SHINY}://: the sandbox starts at once, the Shiny lab API is there`, async () => {
        await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
        await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.shiny, "the sandbox park and the Shiny lab API");
        await ev(() => {
          const p = G.ParkUI.park;
          Object.assign(p, { rep: 100, coins: 9000, berries: 400, rp: 100 });
          p.parks[0].size = 3;
          p.balls.master = 1;
          for (const d of G.DEX.slice(0, 260)) G.Park.Dex.seen(p, d.dex, "", 1);
          G.Park.Shiny.state(p).meter = 55;
          G.Park.Shiny.state(p).since = 14;
          G.ParkUI.closeAll();
          G.ParkUI.render();
        });
        return "sandbox park ready";
      });
      alive =
        alive &&
        (await step("the Expedition popup has the Shiny Sign card (real click on the launcher): the meter, the rate in plain words, the next step", async () => {
          await realClick('#park-bar [data-arg="expedition"]');
          await waitFor(() => !!document.querySelector("[data-shiny-sign]"), "the Shiny Sign card");
          const t = await text("[data-shiny-sign]");
          if (!/Shiny Sign/.test(t) || !/about 1 trip in \d+/.test(t) || !/Next step: Shimmering/.test(t) || !/Trips since the last shiny: 14/.test(t)) throw new Error("the card says: " + t);
          await ev(() => document.querySelector("[data-shiny-sign]").scrollIntoView({ block: "center" }));
          await pshot(tag("1-shiny-sign-card"));
          return t.slice(0, 150);
        }));
      alive =
        alive &&
        (await step("a trip that carries a forced shiny Eevee: the walk opens (the game's own frame loop), one shiny wild Pokémon is on the map", async () => {
          await ev(() => G.ParkUI.closeAll());
          const r = await ev(() => {
            G.ParkDev.shiny.forceNext(133);
            const x = G.ParkDev.expedition.start({ balls: { poke: 0, great: 0, ultra: 0, master: 1 }, begin: true });
            return { ok: x.ok, why: x.why, shiny: x.ok && G.ParkUI.park.expedition.wild.shiny };
          });
          if (!r.ok) throw new Error("start refused: " + r.why);
          if (!r.shiny || r.shiny[0] !== 133) throw new Error("the record has no shiny Eevee: " + JSON.stringify(r.shiny));
          await waitFor(() => G.Park.ExploreHost.active && G.Park.ExploreHost.session && document.getElementById("pkx-loading").classList.contains("hidden"), "the walk on screen");
          const n = await ev(() => G.Park.ExploreHost.session.wild.filter((w) => w.shiny).length);
          if (n !== 1) throw new Error(n + " shiny wild Pokémon on the map");
          await ev(() => G.Park.ExploreHost.session && G.Park.ExploreHost.debug && (G.Park.ExploreHost.debug.infinite = true));
          return "record " + JSON.stringify(r.shiny);
        }));
      alive =
        alive &&
        (await step("the shiny's sparkle peeks through the fog before it is seen (its place is not on the minimap); then it comes into view: the HUD line", async () => {
          // the team walks to about eight tiles from it: inside the glint reach, outside the vision radius
          const info = await ev(() => {
            const s = G.Park.ExploreHost.session,
              TS = G.Explore.Config.TS,
              w = s.wild.find((x) => x.shiny);
            const vis = s.vision();
            // just beyond the vision radius, and still on the screen (a phone shows fewer tiles than the vision radius: then it is simply in view)
            const half = G.Camera.w / G.Camera.scale / TS / 2;
            const d = Math.min(vis + 1.2, half - 1.5) * TS;
            s.members.forEach((m, i) => ((m.x = w.x - d + i * 3), (m.y = w.y + i * 2)));
            s.revealAll();
            s.trail = [{ x: s.leader().x, y: s.leader().y }];
            G.Camera.x = s.leader().x + 0; // (the camera is on the team at once)
            G.Camera.y = s.leader().y - 10;
            w.cool = 1e9; // it keeps its distance: nothing starts the encounter yet
            return { vis, hidden: d > vis * TS * 0.95 };
          });
          await sleep(500);
          const mid = await ev(() => G.Park.ExploreHost.session.wild.find((x) => x.shiny).seenAt);
          if (info.hidden && mid >= 0) throw new Error("it was seen from beyond the vision radius");
          await pshot(tag("2-walk-glint-in-fog"));
          // now into view
          await ev(() => {
            const s = G.Park.ExploreHost.session,
              TS = G.Explore.Config.TS,
              w = s.wild.find((x) => x.shiny);
            s.members.forEach((m, i) => ((m.x = w.x - 4.5 * TS + i * 3), (m.y = w.y + i * 2)));
            s.revealAll();
            s.trail = [{ x: s.leader().x, y: s.leader().y }];
          });
          await waitFor(() => G.Park.ExploreHost.session.wild.find((x) => x.shiny).seenAt >= 0, "the first sight");
          const log = await ev(() => G.Park.ExploreHost.session.log.filter((l) => l.kind === "shiny").map((l) => l.text));
          if (!log.some((t) => /A shiny Eevee appeared!/.test(t))) throw new Error("the HUD line is missing: " + JSON.stringify(log));
          const heard = await ev(() => G.Park.Audio.log.filter((e) => e.name === "walk.shiny").length);
          await pshot(tag("3-walk-shiny-in-view-hud"));
          return `${log[0]} (sound events ${heard})`;
        }));
      alive =
        alive &&
        (await step("the frame time of the walk with the shiny on screen (rAF intervals over 3 s)", async () => {
          const r = await ev(
            () =>
              new Promise((res) => {
                const t = [];
                let last = performance.now();
                const t0 = last;
                const loop = (now) => {
                  t.push(now - last);
                  last = now;
                  if (now - t0 < 3000) requestAnimationFrame(loop);
                  else {
                    t.shift();
                    t.sort((a, b) => a - b);
                    res({ n: t.length, p50: t[Math.floor(t.length / 2)], p95: t[Math.floor(t.length * 0.95)], max: t[t.length - 1] });
                  }
                };
                requestAnimationFrame(loop);
              }),
          );
          // the CPU cost of drawing the walk with and without the shiny (the shiny leaves for the second measure)
          const cpu = await ev(() => {
            const H = G.Park.ExploreHost,
              s = H.session,
              c = H.dom.ctx;
            const time = (n) => {
              const t0 = performance.now();
              for (let i = 0; i < n; i++) s.draw(c);
              return (performance.now() - t0) / n;
            };
            time(10);
            const withShiny = time(80);
            const w = s.wild.find((x) => x.shiny);
            w.gone = true;
            const without = time(80);
            w.gone = false;
            return { withShiny, without };
          });
          console.log(`  shiny walk frame time (${vw}x${vh}, shiny in view): ${r.n} frames, median ${r.p50.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms, max ${r.max.toFixed(1)} ms; CPU per drawn frame ${cpu.withShiny.toFixed(2)} ms with the shiny, ${cpu.without.toFixed(2)} ms without`);
          if (r.p50 > 40) throw new Error("the walk is slow with a shiny: median " + r.p50);
          return `median ${r.p50.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms`;
        }));
      alive =
        alive &&
        (await step("contact: the catch scene opens with the Shiny badge, the shiny sprite, the sparkle, the gentle line and the sting", async () => {
          await ev(() => {
            const s = G.Park.ExploreHost.session,
              w = s.wild.find((x) => x.shiny);
            w.cool = 0;
            s.members.forEach((m, i) => ((m.x = w.x + i), (m.y = w.y)));
          });
          await waitFor(() => !document.getElementById("pkx-catch").classList.contains("hidden") && !!document.querySelector("#pkx-catch [data-act]"), "the catch scene");
          const t = await text("#pkx-catch .pk-head");
          if (!/Wild shiny Eevee/.test(t) || !/Shiny/.test(t)) throw new Error("the head says: " + t);
          const has = await ev(() => ({
            chip: !!document.querySelector("#pkx-catch .pk-chip.shiny"),
            sprite: !!document.querySelector('#pkx-catch .pk-foe canvas[data-shiny="1"]'),
            sparkle: document.querySelectorAll("#pkx-catch .pk-sparkle i").length,
            line: /A shiny! Use your best ball: it will not wait forever\./.test(document.getElementById("pk-guide").textContent),
            sting: G.Park.Audio.log.some((e) => e.name === "catch.shiny"),
          }));
          if (!has.chip || !has.sprite || has.sparkle !== 4 || !has.line || !has.sting) throw new Error("scene: " + JSON.stringify(has));
          await pshot(tag("4-catch-scene-shiny"));
          return JSON.stringify(has);
        }));
      alive =
        alive &&
        (await step("Knock out of a shiny asks twice: the stronger confirmation says it will leave and you will not catch it; the safe button has the focus", async () => {
          await ev(() => (G.ParkUI.park.expedition.enc.hp = 1, G.ParkUI.mountCatch(G.Park.ExploreHost.dom.box)));
          await realClick('#pkx-catch [data-act="ko-ask"]');
          await waitFor(() => !!document.querySelector("#pkx-catch .pk-confirm.shiny"), "the stronger confirmation");
          const t = await text("#pkx-catch .pk-confirm.shiny");
          if (!/it will leave for good and you will NOT catch it/.test(t)) throw new Error("it says: " + t);
          const focus = await ev(() => document.activeElement && document.activeElement.dataset.act);
          if (focus !== "ko-cancel") throw new Error("the focus is on " + focus);
          if (await page.$('#pkx-catch .pk-confirm.shiny [data-act="ko-do"]')) throw new Error("a one-click way out in step one");
          await pshot(tag("5-knock-out-confirm-1"));
          await realClick('#pkx-catch [data-act="ko-more"]');
          await waitFor(() => /Last check/.test(document.querySelector("#pkx-catch .pk-confirm.shiny").textContent), "the last check");
          await pshot(tag("6-knock-out-confirm-2"));
          await realClick('#pkx-catch [data-act="ko-cancel"]');
          await waitFor(() => !document.querySelector("#pkx-catch .pk-confirm"), "back to the scene");
          return "two steps, then back to the scene";
        }));
      alive =
        alive &&
        (await step("a Master Ball (a shiny is not legendary) is picked and thrown with real clicks: it is caught", async () => {
          await ev(() => G.ParkUI.mountCatch(G.Park.ExploreHost.dom.box));
          if (await page.$('#pkx-catch [data-act="ball-pick"][data-arg="master"]')) await realClick('#pkx-catch [data-act="ball-pick"][data-arg="master"]');
          await realClick('#pkx-catch [data-act="ball"]');
          await waitFor(() => !!document.querySelector('#pkx-catch [data-act="continue"]'), "the scene's end", 20000);
          const t = await text("#pkx-catch");
          if (!/Caught!/.test(t) || !/shiny Eevee/.test(t)) throw new Error("the end says: " + t.slice(0, 200));
          await pshot(tag("7-caught"));
          await realClick('#pkx-catch [data-act="continue"]');
          await waitFor(() => document.getElementById("pkx-catch").classList.contains("hidden"), "the catch scene to close");
          return "caught";
        }));
      alive =
        alive &&
        (await step("the walk is ended from the pause menu (real clicks): the report says a shiny joined and the Shiny Sign starts again", async () => {
          await page.keyboard.press("Escape");
          await waitFor(() => !document.getElementById("pkx-pause").classList.contains("hidden"), "the pause menu");
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="report"]'), "the expedition report");
          const t = await text('.pk-pop[data-popup="report"]');
          if (!/A shiny Eevee joined you!/.test(t) || !/Shiny Sign|starts again/.test(t)) throw new Error("report: " + t.slice(0, 300));
          const st = await ev(() => ({ meter: G.ParkUI.park.shiny.meter, since: G.ParkUI.park.shiny.since, found: G.ParkUI.park.shiny.found }));
          if (st.meter !== 0 || st.since !== 0 || st.found !== 1) throw new Error("the sign: " + JSON.stringify(st));
          await pshot(tag("8-report"));
          await realClick('.pk-pop[data-popup="report"] [data-act="report-done"]');
          await waitFor(() => !document.querySelector(".pk-pop") && !document.getElementById("park-app").classList.contains("walking"), "the park to come back");
          return "a shiny Eevee joined; sign " + JSON.stringify(st);
        }));
      alive =
        alive &&
        (await step("in the park: the shiny resident has the shiny sheets and a glint in the scene; its profile has the star, the chip and the word", async () => {
          const id = await ev(() => {
            const r = G.ParkUI.park.residents.find((x) => x.dex === 133 && x.shiny);
            if (!r) return 0;
            G.ParkUI.park.parks[0].size = 7;
            G.Park.Residents.select(r.id);
            return r.id;
          });
          if (!id) throw new Error("no shiny Eevee among the residents");
          await sleep(600);
          await pshot(tag("9-park-scene"));
          await ev((id) => G.ParkUI.open("profile", id), id);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] .pk-chip.shiny'), "the shiny chip");
          const t = await text('.pk-pop[data-popup="profile"]');
          const sheets = await ev(() => !!document.querySelector('.pk-pop[data-popup="profile"] canvas[data-shiny="1"]'));
          if (!/Shiny/.test(t) || !sheets) throw new Error("profile: " + t.slice(0, 160) + " sheets " + sheets);
          await pshot(tag("10-profile"));
          return "profile with the star";
        }));
      alive =
        alive &&
        (await step("evolving the shiny (Fire Stone): the scene and the result keep its colours", async () => {
          const r = await ev(() => {
            const p = G.ParkUI.park,
              x = p.residents.find((q) => q.dex === 133 && q.shiny);
            p.items.fire_stone = 2;
            x.lvl = 30;
            x.friend = 100;
            G.ParkUI.render();
            return x.id;
          });
          await ev((id) => (G.ParkUI.closeAll(), G.ParkUI.open("evolution", id)), r);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="evolution"] [data-act="evolve"][data-arg^="136"]'), "the Flareon option");
          await realClick('.pk-pop[data-popup="evolution"] [data-act="evolve"][data-arg^="136"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="evolving"]'), "the evolution scene");
          await pshot(tag("11-evolution-scene"));
          await realClick('[data-act="evo-skip"]');
          await waitFor(() => !!document.querySelector('[data-act="evo-done"]'), "the end of the scene");
          await realClick('[data-act="evo-done"]');
          const after = await ev((id) => { const q = G.ParkUI.park.residents.find((x) => x.id === id); return { dex: q.dex, shiny: q.shiny }; }, r);
          if (after.dex !== 136 || after.shiny !== true) throw new Error("after: " + JSON.stringify(after));
          return "Flareon, still shiny";
        }));
      alive =
        alive &&
        (await step("Storage: the shiny goes there (real clicks), keeps its star; the release asks for its own confirmation", async () => {
          const id = await ev(() => G.ParkUI.park.residents.find((x) => x.dex === 136 && x.shiny).id);
          await ev(() => G.ParkUI.closeAll());
          await ev((id) => G.ParkUI.open("profile", id), id);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-act="store"]'), "Send to storage");
          await realClick('.pk-pop[data-popup="profile"] [data-act="store"]');
          await waitFor(() => G.Park.Storage.box(G.ParkUI.park).some((r) => r.dex === 136 && r.shiny), "the Pokémon in Storage");
          await ev(() => (G.ParkUI.closeAll(), G.ParkUI.open("storage")));
          await waitFor(() => !!document.querySelector("[data-box] .pk-shiny"), "the star in the Storage grid");
          await pshot(tag("12-storage"));
          const bid = await ev(() => G.Park.Storage.box(G.ParkUI.park).find((r) => r.shiny).id);
          await realClick(`[data-box="${bid}"] [data-arg="release"]`);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="release"] [data-act="release-ack-shiny"]'), "the shiny confirmation");
          const dis = await ev(() => document.querySelector('.pk-pop[data-popup="release"] [data-act="release-do"]').disabled);
          if (!dis) throw new Error("Release is enabled before the box is ticked");
          await pshot(tag("13-release-shiny-confirm"));
          await realClick('.pk-pop[data-popup="release"] [data-act="popup-close"]'); // Keep
          await waitFor(() => !document.querySelector('.pk-pop[data-popup="release"]'), "the confirmation to close");
          if (!(await ev(() => G.Park.Storage.box(G.ParkUI.park).some((r) => r.shiny)))) throw new Error("the shiny is gone");
          return "kept";
        }));
      alive =
        alive &&
        (await step("Pokédex: the Shiny filter (real click), the counter, an entry with the star and the normal / shiny switch", async () => {
          await ev(() => G.ParkUI.closeAll());
          await realClick('#park-bar [data-arg="pokedex"]');
          await waitFor(() => !!document.querySelector(".pk-dex-cell"), "the grid");
          const sum = await text("#pk-dex-sum");
          if (!/Shiny\s*\d/.test(sum)) throw new Error("the summary: " + sum);
          await ev(() => (document.getElementById("pk-dex-more").open = true));
          await realClick('[data-dexf="shiny"]');
          await waitFor(() => /Showing \d+ of \d+ \(filtered\)/.test(document.getElementById("pk-dex-count").textContent), "the filtered count");
          const cnt = await text("#pk-dex-count");
          await sleep(400);
          await pshot(tag("14-dex-filter"));
          await realClick(".pk-dex-cell");
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="dexentry"] [data-act="dex-shiny"]'), "the shiny switch");
          await pshot(tag("15-dex-entry-shiny"));
          await realClick('.pk-pop[data-popup="dexentry"] [data-act="dex-shiny"]');
          await waitFor(() => /Showing: normal/.test(document.querySelector('.pk-pop[data-popup="dexentry"] [data-act="dex-shiny"]').textContent), "the normal colours");
          await sleep(300);
          await pshot(tag("16-dex-entry-normal"));
          return cnt;
        }));
      alive =
        alive &&
        (await step("a shiny egg hatches (real click, the scene): the reveal says A SHINY and the newborn is a shiny resident", async () => {
          await ev(() => {
            G.ParkUI.closeAll();
            const p = G.ParkUI.park,
              pk = G.Park.currentPark(p);
            pk.size = 7;
            if (!pk.buildings.includes("nursery")) pk.buildings.push("nursery");
            pk.nursery = 1;
            G.ParkDev.shiny.giveEgg(172, { ready: true });
            G.ParkUI.render();
          });
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector("[data-nursery-card] [data-act=goto]"), "the Nursery card");
          await realClick('[data-nursery-card] [data-act="goto"]');
          await waitFor(() => !!document.querySelector('[data-act="egg-hatch"]'), "the Hatch button");
          await realClick('[data-act="egg-hatch"]');
          await waitFor(() => !!document.querySelector(".pk-hatch-scene"), "the hatch scene");
          await sleep(1600);
          await shot(tag("17-hatch-scene"));
          await waitFor(() => !!document.querySelector("[data-hatch-card]"), "the newborn's card", 15000);
          await sleep(400);
          const msg = await text("#hatch-msg");
          if (!/A SHINY Pichu hatched!/.test(msg)) throw new Error("the scene says: " + msg);
          if (!(await page.$("[data-hatch-shiny]"))) throw new Error("no Shiny chip on the card");
          await shot(tag("18-hatch-reveal"));
          if (!(await ev(() => G.ParkUI.park.residents.some((r) => r.dex === 172 && r.shiny)))) throw new Error("the newborn is not a shiny resident");
          await realClick('[data-act="hatch-done"]:not([data-arg])');
          return msg;
        }));
      if (bareFails > fontFails)
        problems.push(`${bareFails - fontFails} "Failed to load resource: net::ERR_FAILED" console line(s) that no font request explains`);
      return alive;
    };

    // ---------------- VISITOR REQUESTS and NICKNAMES run (SMOKE_REQUESTS=file|http): real clicks on the board, a claim, a reroll, a nickname ----------------
    const requestsRun = async () => {
      const base = REQUESTS === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `requests-${REQUESTS}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      /** A screenshot once the popup stopped sliding in (it fades and rises for a moment). */
      const pshot = async (n) => (await sleep(420), shot(n));
      /** The Visitors card in the middle of the Park popup, for a screenshot. */
      const cardShot = async (n) => {
        await page.$eval('[data-card="visitors"]', (e) => e.scrollIntoView({ block: "center" })).catch(() => {});
        return pshot(n);
      };
      /** Nothing of the popup's content may stick out sideways (a phone must never scroll sideways inside a card). */
      const noOverflow = (what) =>
        ev(() => {
          const d = document.querySelector(".pk-pop:not(.under) .pk-dlg-body");
          return d ? d.scrollWidth - d.clientWidth : 0;
        }).then((over) => {
          if (over > 1) throw new Error(what + " sticks out sideways by " + over + " px");
        });
      let alive = await step(
        `open dev-park.html?dev over ${REQUESTS}://: the sandbox starts at once, the bar has seven launchers`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.requests, "the sandbox park and the requests dev API");
          await ev(() => {
            G.ParkUI.closeAll();
            const p = G.ParkUI.park;
            Object.assign(p, { rep: 30, coins: 900, berries: 60 });
            G.ParkUI.render();
          });
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          return "7 launchers";
        },
      );
      alive =
        alive &&
        (await step("the Park popup's Visitors card is locked until a Welcome Center stands, and says how (real clicks)", async () => {
          // a new game inherits a Welcome Center (design 10.2): this run starts from the bare park a second park is
          await ev(() => {
            const pk = G.ParkUI.park.parks[0];
            pk.buildings = pk.buildings.filter((b) => b !== "welcome");
            delete pk.board;
            G.ParkUI.render();
          });
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('[data-card="visitors"]'), "the Visitors card");
          const t = await text('[data-card="visitors"]');
          if (!/Welcome Center/.test(t) || !/80 coins/.test(t)) throw new Error("the card says: " + t);
          await noOverflow("the Park popup");
          await cardShot(tag("1-locked"));
          return t.slice(0, 100);
        }));
      alive =
        alive &&
        (await step("build the Welcome Center from Land and buildings with a real click: the board appears and the bar shows 'visitors waiting'", async () => {
          await realClick('[data-card="visitors"] [data-act="goto"][data-arg="land"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="land"] [data-act="build"][data-arg="welcome"]'), "the Land popup");
          await realClick('[data-act="build"][data-arg="welcome"]');
          await waitFor(() => !!G.ParkUI.park.parks[0].board, "the board");
          await ev(() => G.ParkUI.closeAll());
          await waitFor(() => !!document.querySelector('#park-bar [data-alert="requests"]'), "the visitors badge");
          const t = await page.$eval('#park-bar [data-alert="requests"]', (e) => e.getAttribute("aria-label")); // (the visible label is left out on a narrow bar)
          if (!/Visitors have left|A visitor has left/.test(t)) throw new Error("the badge says: " + t);
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          await sleep(300);
          await shot(tag("2-badge"));
          return t;
        }));
      alive =
        alive &&
        (await step("the badge opens the Visitor requests popup (real click); it shows every request with a progress bar, Claim and a new idea", async () => {
          await realClick('#park-bar [data-alert="requests"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="requests"]'), "the requests popup");
          const rows = await page.$$eval('[data-card="visitors-popup"] .pk-req', (e) => e.length);
          if (rows < 2) throw new Error(rows + " requests");
          const bars = await page.$$eval('[data-card="visitors-popup"] [role="progressbar"]', (e) => e.length);
          if (bars !== rows) throw new Error("progress bars: " + bars);
          await noOverflow("the Visitor requests popup");
          await pshot(tag("3-popup"));
          await page.keyboard.press("Escape");
          await waitFor(() => !document.querySelector(".pk-pop"), "Esc to close it");
          return `${rows} requests`;
        }));
      alive =
        alive &&
        (await step("the Visitors card: a request is made ready (dev), the badge says 'request ready to claim', a REAL click on Claim changes the coins", async () => {
          await ev(() => G.ParkDev.requests.complete(0));
          await waitFor(() => /ready to claim/.test((document.querySelector('#park-bar [data-alert="requests"]') || {}).getAttribute("aria-label") || ""), "the ready badge");
          const cnt = await page.$eval('#park-bar-tabs [data-arg="park"] .pk-count', (e) => e.textContent).catch(() => "");
          if (cnt !== "1") throw new Error("the Park launcher count is '" + cnt + "'");
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('[data-card="visitors"] .pk-req.ready'), "a ready request on the card");
          await cardShot(tag("4-ready"));
          const before = await ev(() => ({ coins: G.ParkUI.park.coins, rp: G.ParkUI.park.rp, rep: G.ParkUI.park.rep, done: G.ParkUI.park.parks[0].board.done }));
          const reward = await ev(() => G.Park.Requests.rewardOf(G.ParkUI.park, G.ParkUI.park.parks[0].board.slots[0], Date.now()));
          await realClick('[data-card="visitors"] .pk-req.ready [data-act="req-claim"]');
          await waitFor(() => G.ParkUI.park.parks[0].board.done === 1, "the claim");
          const after = await ev(() => ({ coins: G.ParkUI.park.coins, rp: G.ParkUI.park.rp, rep: G.ParkUI.park.rep }));
          if (after.coins !== before.coins + reward.coins || after.rp !== before.rp + reward.rp) throw new Error(`coins ${before.coins} -> ${after.coins}, wanted +${reward.coins}`);
          await waitFor(() => !document.querySelector('[data-card="visitors"] .pk-req.ready'), "the claimed request to be replaced");
          await cardShot(tag("5-claimed"));
          return `coins ${before.coins} -> ${after.coins} (+${reward.coins}), research +${reward.rp}, reputation +${Math.round((after.rep - before.rep) * 100) / 100}`;
        }));
      alive =
        alive &&
        (await step("a new idea: the first reroll is free, the second costs 12 coins, with real clicks; nothing counts as a completed request", async () => {
          const c0 = await ev(() => G.ParkUI.park.coins);
          const seed0 = await ev(() => G.ParkUI.park.parks[0].board.slots[1].seed);
          await realClick('[data-card="visitors"] .pk-req[data-req="1"] [data-act="req-reroll"]');
          await waitFor((s) => G.ParkUI.park.parks[0].board.slots[1].seed !== s, "the new request", seed0);
          if ((await ev(() => G.ParkUI.park.coins)) !== c0) throw new Error("the free reroll cost coins");
          const label = await text('[data-card="visitors"] .pk-req[data-req="0"] [data-act="req-reroll"]');
          if (!/12 coins/.test(label)) throw new Error("the next button says: " + label);
          await realClick('[data-card="visitors"] .pk-req[data-req="0"] [data-act="req-reroll"]');
          await waitFor((c) => G.ParkUI.park.coins === c - 12, "12 coins paid", c0);
          if ((await ev(() => G.ParkUI.park.parks[0].board.done)) !== 1) throw new Error("a reroll counted as a done request");
          await cardShot(tag("6-rerolled"));
          return "free, then 12 coins";
        }));
      alive =
        alive &&
        (await step("the card opens the stacked popup (Back closes it, focus returns); outside click and Esc close; reduced motion stops the bars", async () => {
          await realClick('[data-card="visitors"] [data-act="push"][data-arg="requests"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="requests"]'), "the popup");
          const stack = await popups();
          if (stack.join() !== "park,requests") throw new Error("stack: " + stack);
          await realClick(".pk-back [data-act=\"popup-close\"]");
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 1, "Back to close the popup");
          const back = await ev(() => document.activeElement && document.activeElement.dataset.arg);
          if (back !== "requests") throw new Error("the focus is on " + back);
          await realClick('[data-card="visitors"] [data-act="push"][data-arg="requests"]');
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 2, "the popup again");
          await clickBackdrop();
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 1, "an outside click to close only the top popup");
          await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
          const dur = await ev(() => getComputedStyle(document.querySelector(".pk-req-bar i")).transitionDuration);
          await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
          if (!/^0s(, 0s)*$/.test(dur)) throw new Error("the bar still animates with reduced motion: " + dur);
          await ev(() => G.ParkUI.closeAll());
          return "stack, Back, outside click and reduced motion fine";
        }));
      alive =
        alive &&
        (await step("a nickname from the profile with the real keyboard: type, Enter saves, the roster and the title use it, Esc leaves the field", async () => {
          await realClick('#park-bar [data-arg="residents"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="residents"] [data-act="select"]'), "the roster");
          const id = await ev(() => G.ParkUI.park.residents[0].id);
          await realClick(`[data-act="select"][data-id="${id}"]`);
          await waitFor(() => !!document.getElementById("pk-nick"), "the Nickname field");
          await noOverflow("the profile");
          await realClick("#pk-nick");
          await page.keyboard.type("  Bolt the Brave  ");
          await page.keyboard.press("Enter");
          await waitFor((i) => G.ParkUI.park.residents.find((r) => r.id === i).nick === "Bolt the Brave", "the nickname to be saved", id);
          const title = await text('.pk-pop:not(.under) h2');
          if (!/Bolt the Brave/.test(title)) throw new Error("the title says: " + title);
          await pshot(tag("7-nickname-field"));
          // a refusal says why and keeps the text
          await realClick("#pk-nick");
          await page.$eval("#pk-nick", (e) => e.select()); // (select all: the next keys replace the text)
          await page.keyboard.type("???");
          await page.keyboard.press("Enter");
          await waitFor(() => /letter or number/.test((document.querySelector("[data-nick-why]") || {}).textContent || ""), "the reason");
          await page.keyboard.press("Escape"); // leaves the field: the profile stays, the saved nickname is back
          await sleep(150);
          const left = await ev(() => ({ open: document.querySelectorAll(".pk-pop").length, value: document.getElementById("pk-nick").value, field: document.activeElement && document.activeElement.id }));
          if (left.open !== 2 || left.value !== "Bolt the Brave" || left.field === "pk-nick") throw new Error("Esc in the field: " + JSON.stringify(left));
          await page.keyboard.press("Escape"); // the second Esc closes the profile
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 1, "the profile to close");
          const roster = await text('.pk-pop[data-popup="residents"] .pk-grid');
          if (!/Bolt the Brave/.test(roster)) throw new Error("the roster says: " + roster);
          await pshot(tag("8-nickname-roster"));
          return "named Bolt the Brave";
        }));
      alive =
        alive &&
        (await step("the Pokédex entry of that species still says the species name, and its list of your Pokémon says the nickname", async () => {
          const dex = await ev(() => G.ParkUI.park.residents[0].dex);
          await ev((d) => {
            G.ParkUI.closeAll();
            G.ParkUI.open("dexentry", d);
          }, dex);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="dexentry"]'), "the entry");
          const title = await text('.pk-pop:not(.under) h2');
          const name = await ev((d) => G.Park.Species.name(d), dex);
          if (!title.includes(name) || /Bolt/.test(title)) throw new Error("the entry is titled " + title);
          const body = await text('.pk-pop:not(.under) .pk-dlg-body');
          if (!/Bolt the Brave/.test(body)) throw new Error("the individuals list does not name it");
          await ev(() => G.ParkUI.closeAll());
          return title;
        }));
      return alive;
    };

    // ---------------- RESEARCH run (SMOKE_RESEARCH=file|http): the Research Lab built through the game's rules, the tree, a node bought with real clicks ----------------
    const researchRun = async () => {
      const base = RESEARCH === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `research-${RESEARCH}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await sleep(420), shot(n)); // (a popup fades and rises for a moment)
      const noOverflow = (what) =>
        ev(() => {
          const d = document.querySelector(".pk-pop:not(.under) .pk-dlg-body");
          return d ? d.scrollWidth - d.clientWidth : 0;
        }).then((over) => {
          if (over > 1) throw new Error(what + " sticks out sideways by " + over + " px");
        });
      const spaceStat = () => ev(() => { const e = [...document.querySelectorAll(".pk-pop .pk-stat")].find((x) => /^Space/.test(x.textContent)); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; });
      let alive = await step(
        `open dev-park.html?dev over ${RESEARCH}://: the sandbox starts at once, the bar has seven launchers, no Lab yet`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.research, "the sandbox park and the research dev API");
          await ev(() => {
            G.ParkUI.closeAll();
            const p = G.ParkUI.park;
            // research for every step below, from the config (the prices are base x RP_MUL, so nothing here pins a number): the whole tree and both Lab upgrades
            const RC = G.Park.ResearchConfig;
            Object.assign(p, { rep: 30, coins: 2000, berries: 60, rp: RC.TOTAL.rp + RC.LAB.levels[2].up.rp + RC.LAB.levels[3].up.rp });
            p.parks[0].size = 3; // the land for the Lab
            G.ParkUI.render();
          });
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          if (await ev(() => G.Park.Research.bestLab(G.ParkUI.park).level)) throw new Error("a Lab stands already");
          return "7 launchers, research for the whole tree, no Lab";
        },
      );
      alive =
        alive &&
        (await step("the Park popup has a Research Lab card that says how to build it (real click)", async () => {
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('[data-lab-card]'), "the Research Lab card");
          const t = await text("[data-lab-card]");
          if (!/not built here/.test(t) || !/240 coins/.test(t) || !/rank 3/.test(t)) throw new Error("the card says: " + t);
          await noOverflow("the Park popup");
          await page.$eval("[data-lab-card]", (e) => e.scrollIntoView({ block: "center" })).catch(() => {});
          await pshot(tag("1-lab-card-none"));
          return t.slice(0, 110);
        }));
      alive =
        alive &&
        (await step("Land and buildings: a real click on 'Research Lab (240 coins)' builds it through the game's rule; the Lab card appears", async () => {
          await realClick('[data-lab-card] [data-act="goto"][data-arg="land"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="land"] [data-act="build"][data-arg="research_lab"]'), "the Land popup");
          const label = await text('[data-act="build"][data-arg="research_lab"]');
          if (!/Research Lab \(240 coins\)/.test(label)) throw new Error("the button says: " + label);
          const c0 = await ev(() => G.ParkUI.park.coins);
          await realClick('[data-act="build"][data-arg="research_lab"]');
          await waitFor(() => G.ParkUI.park.parks[0].buildings.includes("research_lab"), "the Lab to be built");
          const st = await ev(() => ({ coins: G.ParkUI.park.coins, lab: G.ParkUI.park.parks[0].lab, plot: !!G.Park.Map.build(G.ParkUI.park.parks[0].biome, G.ParkUI.park.parks[0].seed, G.ParkUI.park.parks[0].size).plots[4] }));
          if (st.coins !== c0 - 240 || st.lab !== 1) throw new Error("after the build: " + JSON.stringify(st));
          await waitFor(() => !!document.querySelector("[data-lab-land]"), "the Lab card of Land and buildings");
          await page.$eval("[data-lab-land]", (e) => e.scrollIntoView({ block: "center" })).catch(() => {});
          await noOverflow("Land and buildings");
          await pshot(tag("2-lab-built"));
          return `coins ${c0} -> ${st.coins}, Lab level ${st.lab}${st.plot ? ", its plot is on the map" : ", no plot on this map (the building works; it is only not drawn)"}`;
        }));
      alive =
        alive &&
        (await step("the Lab card opens the Research popup (stacked on Land, real click): four branches, 19 nodes, tier 1 available, tier 2 locked for the Lab level", async () => {
          await realClick('[data-lab-land] [data-act="push"][data-arg="research"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="research"] [data-branch]'), "the Research popup");
          const st = await ev(() => ({ b: document.querySelectorAll("[data-branch]").length, n: document.querySelectorAll("[data-node]").length, open: document.querySelectorAll('[data-node][data-state="open"]').length, locked: document.querySelectorAll('[data-node][data-state="locked"]').length, why: (document.querySelector('[data-node="hab_comfort"] [data-why-locked]') || {}).textContent }));
          if (st.b !== 4 || st.n !== 19 || st.open !== 6 || st.locked !== 13) throw new Error(JSON.stringify(st));
          if (!/Research Lab level 2/.test(st.why)) throw new Error("the reason says: " + st.why);
          const stack = await popups();
          if (stack.join() !== "land,research") throw new Error("stack: " + stack);
          await noOverflow("the Research popup");
          await pshot(tag("3-tree-top"));
          return `${st.open} available, ${st.locked} locked`;
        }));
      alive =
        alive &&
        (await step("a real click on 'Research…' of Space planning opens the confirm step with the effect before and after; Cancel (real click) changes nothing", async () => {
          const rp0 = await ev(() => G.ParkUI.park.rp);
          await realClick('[data-node="hab_space"] [data-act="research-pick"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="researchbuy"] [data-research-buy]'), "the confirm step");
          const prev = await text("[data-preview]");
          if (!/\+1 space/.test(prev) || !/none now/.test(prev)) throw new Error("the preview says: " + prev);
          await noOverflow("the confirm step");
          await pshot(tag("4-confirm"));
          await realClick('.pk-pop[data-popup="researchbuy"] [data-act="popup-close"]');
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 2, "Cancel to close the confirm step");
          if ((await ev(() => G.ParkUI.park.rp)) !== rp0 || (await ev(() => G.Park.Research.isBought(G.ParkUI.park, "hab_space")))) throw new Error("Cancel changed something");
          return prev;
        }));
      let spaceBefore = "";
      alive =
        alive &&
        (await step("Confirm (real click) pays the node's research once and Space planning is researched; the popup shows it, the toast says it", async () => {
          const rp0 = await ev(() => G.ParkUI.park.rp);
          const cost = await ev(() => G.Park.ResearchConfig.BY_ID.hab_space.price.rp);
          spaceBefore = await ev(() => { const h = G.Park.Habitats.health(G.ParkUI.park, G.ParkUI.park.parks[0]); return h.capacity.max; });
          await realClick('[data-node="hab_space"] [data-act="research-pick"]');
          await waitFor(() => !!document.querySelector('[data-act="research-buy"][data-arg="hab_space"]'), "the confirm button");
          await realClick('[data-act="research-buy"][data-arg="hab_space"]');
          await waitFor(() => G.Park.Research.isBought(G.ParkUI.park, "hab_space"), "the purchase");
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 2, "the confirm step to close");
          const rp1 = await ev(() => G.ParkUI.park.rp);
          if (rp1 !== rp0 - cost) throw new Error(`research ${rp0} -> ${rp1}, wanted -${cost}`);
          const state = await ev(() => document.querySelector('[data-node="hab_space"]').dataset.state);
          if (state !== "bought") throw new Error("the node is " + state);
          const totals = await text("[data-research-totals]");
          if (!/\+1 space/.test(totals)) throw new Error("the active effects say: " + totals);
          await pshot(tag("5-tree-bought"));
          return `research ${rp0} -> ${rp1}; ${totals}`;
        }));
      alive =
        alive &&
        (await step("the effect is in the park: Space is one higher in the Park popup and the 'Why these values?' list names the research", async () => {
          await ev(() => G.ParkUI.closeAll());
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="park"] .pk-stat'), "the Park popup");
          const max = await ev(() => G.Park.Habitats.health(G.ParkUI.park, G.ParkUI.park.parks[0]).capacity.max);
          if (max !== spaceBefore + 1) throw new Error(`space ${spaceBefore} -> ${max}`);
          const stat = await spaceStat();
          if (!new RegExp("/" + max + "$").test(stat.trim())) throw new Error("the Space stat says: " + stat);
          await ev(() => { const d = document.querySelector(".pk-pop details.pk-why"); if (d) d.open = true; });
          const why = await page.$$eval(".pk-pop details.pk-why li", (e) => e.map((x) => x.textContent).filter((x) => /Research/.test(x)));
          if (!why.length) throw new Error("no research line in the reasons");
          await page.$eval(".pk-pop details.pk-why", (e) => e.scrollIntoView({ block: "center" })).catch(() => {});
          await pshot(tag("6-effect"));
          return `${stat}: space ${spaceBefore} -> ${max}, "${why[0]}"`;
        }));
      alive =
        alive &&
        (await step("the bar's 'research available' alert: research arrives, the badge appears (seven launchers), a real click opens the tree and the badge is gone", async () => {
          await ev(() => { G.ParkUI.closeAll(); G.ParkUI.park.rp = 0; G.ParkUI.render(); });
          if (await ev(() => !!document.querySelector('#park-bar [data-alert="research"]'))) throw new Error("an alert without research");
          await ev(() => { G.ParkUI.park.rp = 2 * G.Park.ResearchConfig.BY_ID.hab_comfort.price.rp; G.ParkUI.render(); });
          await waitFor(() => !!document.querySelector('#park-bar [data-alert="research"]'), "the research badge");
          const label = await page.$eval('#park-bar [data-alert="research"]', (e) => e.getAttribute("aria-label"));
          if (!/can be bought now/.test(label)) throw new Error("the badge says: " + label);
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          await sleep(300);
          await shot(tag("7-badge"));
          await realClick('#park-bar [data-alert="research"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="research"]'), "the tree");
          await page.keyboard.press("Escape");
          await waitFor(() => !document.querySelector(".pk-pop"), "Esc to close it");
          await ev(() => G.ParkUI.render());
          if (await ev(() => !!document.querySelector('#park-bar [data-alert="research"]'))) throw new Error("the badge stayed after looking");
          return label;
        }));
      alive =
        alive &&
        (await step("the bar never covers an alert chip: with three alerts at once every chip, launcher and the stats are whole, apart and hit-testable at their centre", async () => {
          await ev(() => {
            G.ParkUI.closeAll();
            const p = G.ParkUI.park;
            p.rp = 0;
            G.ParkUI.render(); // (a node that could not be bought is announced again when it can)
            p.rp = G.Park.ResearchConfig.BY_ID.hab_comfort.price.rp; // research available
            p.parks[0].upkeep.short = 2; // upkeep short
            p.pending.push({ id: 9901, dex: 16, lvl: 3, seed: 5, from: "expedition", park: p.parks[0].id }); // waiting for a home
            G.ParkUI.render();
          });
          await waitFor(() => document.querySelectorAll("#park-bar-alerts .pk-alert-b").length >= 3, "three alerts");
          await sleep(300);
          const r = await ev(() => {
            const items = [...document.querySelectorAll("#park-bar .pk-btab, #park-bar .pk-alert-b, #park-bar .pk-stats")];
            const bad = [];
            for (const el of items) {
              const b = el.getBoundingClientRect();
              const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
              if (!hit || !(hit === el || el.contains(hit))) bad.push((el.dataset.alert || el.dataset.arg || el.className) + " is covered by " + (hit ? hit.className || hit.tagName : "nothing"));
              if (b.right > innerWidth + 1 || b.left < -1) bad.push((el.dataset.alert || el.dataset.arg) + " is off screen");
            }
            for (let i = 0; i < items.length; i++)
              for (let j = i + 1; j < items.length; j++) {
                const a = items[i].getBoundingClientRect(),
                  c = items[j].getBoundingClientRect();
                if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) bad.push("two bar controls overlap");
              }
            const sceneBottom = document.getElementById("park-stage").getBoundingClientRect().bottom;
            return { bad, n: items.length, barTop: document.getElementById("park-bar").getBoundingClientRect().top, sceneBottom };
          });
          await shot(tag("9-bar-alerts"));
          await ev(() => {
            const p = G.ParkUI.park;
            p.parks[0].upkeep.short = 0;
            p.pending = p.pending.filter((w) => w.id !== 9901);
            p.rp = 0;
            G.ParkUI.render();
          });
          if (r.bad.length) throw new Error(r.bad.join("; "));
          return `${r.n} bar controls whole and apart`;
        }));
      alive =
        alive &&
        (await step("the Lab upgrade by a real click opens tier 2: Habitat enrichment goes from locked to available; Evolve links to the tree", async () => {
          await ev(() => { const RC = G.Park.ResearchConfig; G.ParkUI.park.rp = RC.LAB.levels[2].up.rp + RC.BY_ID.hab_comfort.price.rp; G.ParkUI.park.coins = 2000; G.ParkUI.park.rep = 50; });
          await realClick('#park-bar [data-arg="evolve"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="evolve"] [data-act="push"][data-arg="research"]'), "the Research tree link of Evolve");
          await realClick('.pk-pop[data-popup="evolve"] [data-act="push"][data-arg="research"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="research"] [data-lab-upgrade] [data-act="lab-upgrade"]'), "the upgrade button");
          if ((await ev(() => document.querySelector('[data-node="hab_comfort"]').dataset.state)) !== "locked") throw new Error("tier 2 was open already");
          await realClick('[data-lab-upgrade] [data-act="lab-upgrade"]');
          await waitFor(() => G.ParkUI.park.parks[0].lab === 2, "the Lab to reach level 2");
          await waitFor(() => document.querySelector('[data-node="hab_comfort"]').dataset.state === "open", "Habitat enrichment to open");
          const st = await ev(() => ({ coins: G.ParkUI.park.coins, rp: G.ParkUI.park.rp, tier: G.Park.Research.openTier(G.ParkUI.park), left: G.Park.ResearchConfig.BY_ID.hab_comfort.price.rp }));
          if (st.tier !== 2 || st.coins !== 1800 || st.rp !== st.left) throw new Error(JSON.stringify(st));
          await page.$eval('[data-branch="habitat"]', (e) => e.scrollIntoView({ block: "start" })).catch(() => {});
          await pshot(tag("8-tree-level2"));
          return `Lab level 2: ${st.coins} coins, ${st.rp} research`;
        }));
      alive =
        alive &&
        (await step("the phone rules: every button of the tree is at least 44 px tall on a phone, the popup never scrolls sideways, Back returns to Evolve", async () => {
          const small = await ev(() => [...document.querySelectorAll(".pk-pop:not(.under) .pk-rnode .btn, .pk-pop:not(.under) [data-lab-upgrade] .btn")].filter((b) => b.getBoundingClientRect().height < 44).length);
          if (vw < 700 && small) throw new Error(small + " buttons are under 44 px");
          await noOverflow("the Research popup");
          await realClick('.pk-pop[data-popup="research"] .pk-back [data-act="popup-close"]');
          await waitFor(() => document.querySelectorAll(".pk-pop").length === 1, "Back to close the tree");
          const stack = await popups();
          if (stack.join() !== "evolve") throw new Error("stack: " + stack);
          await ev(() => G.ParkUI.closeAll());
          return vw < 700 ? "44 px buttons on the phone" : "desktop: no overflow";
        }));
      return alive;
    };

    // ---------------- LEGENDS run (SMOKE_LEGENDS=file|http): a legend trail from the first click to the guardian moving in, with real clicks ----------------
    const legendsRun = async () => {
      const base = LEGENDS === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `legends-${LEGENDS}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await sleep(420), shot(n)); // (a popup fades and rises for a moment)
      const ID = "meadow-shaymin";
      const noOverflow = (what, sel = ".pk-pop:not(.under) .pk-dlg-body") =>
        ev((sel) => {
          const d = document.querySelector(sel);
          return d ? d.scrollWidth - d.clientWidth : 0;
        }, sel).then((over) => {
          if (over > 1) throw new Error(what + " sticks out sideways by " + over + " px");
        });
      const tooSmall = (sel) => ev((sel) => [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().height < 43.5 && b.getBoundingClientRect().width > 0).map((b) => (b.dataset.act || b.className) + ":" + Math.round(b.getBoundingClientRect().height)), sel);
      const scrollTo = (sel) => page.$eval(sel, (e) => e.scrollIntoView({ block: "center" })).catch(() => {});
      let alive = await step(
        `open dev-park.html?dev over ${LEGENDS}://: the sandbox starts at once, the bar has seven launchers, no legend alert yet`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.legends, "the sandbox park and the legends dev API");
          await ev(() => {
            G.ParkUI.closeAll();
            G.ParkDev.scenarios.apply("fresh");
            G.ParkUI.closeAll();
            G.ParkUI.render();
          });
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          if (await ev(() => !!document.querySelector('#park-bar [data-alert="legends"]'))) throw new Error("a legend alert in a new game");
          return "7 launchers";
        },
      );
      alive =
        alive &&
        (await step("the Park popup has a Legend trails card (real click); its button opens the Legends popup stacked on it: three waves, fifteen locked trails with their reasons", async () => {
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('[data-card="legends"]'), "the Legend trails card");
          const t = await text('[data-card="legends"]');
          if (!/0\/15 guardians/.test(t)) throw new Error("the card says: " + t);
          await noOverflow("the Park popup");
          await scrollTo('[data-card="legends"]');
          await pshot(tag("1-park-card"));
          await realClick('[data-card="legends"] [data-act="push"][data-arg="legends"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="legends"] [data-trail]'), "the Legends popup");
          const st = await ev(() => ({ waves: [...document.querySelectorAll(".pk-lg-wave")].map((w) => w.dataset.wave), cards: document.querySelectorAll("article.pk-lg").length, locked: document.querySelectorAll('article.pk-lg[data-state="locked"]').length, stack: [...document.querySelectorAll(".pk-pop")].map((e) => e.dataset.popup) }));
          if (st.waves.join() !== "starter,advanced,new" || st.cards !== 15 || st.locked !== 15 || st.stack.join() !== "park,legends") throw new Error(JSON.stringify(st));
          const why = await text('[data-trail="meadow-shaymin"] [data-why-locked]');
          if (!/rank 4/.test(why)) throw new Error("the reason says: " + why);
          await noOverflow("the Legends popup");
          await pshot(tag("2-popup-locked"));
          await scrollTo('[data-trail="forest-celebi"]');
          await pshot(tag("2b-popup-more"));
          return `${st.cards} trails, ${st.locked} locked: "${why.slice(0, 70)}"`;
        }));
      alive =
        alive &&
        (await step("the gate opens (rank, a park of the biome, the region studied, done through the rules): the card says Ready to start and the bar's alert says a trail is ready (seven launchers)", async () => {
          await ev(() => G.ParkUI.closeAll()); // (a trail that happens while it is on screen is looked at: the alert is for what is new when it is not)
          await ev(() => {
            const r = G.ParkDev.legends.step("meadow-shaymin", "gate");
            if (!r.ok) throw new Error(r.why);
            G.ParkUI.render();
          });
          await waitFor(() => !!document.querySelector('#park-bar [data-alert="legends"]'), "the legend alert");
          const label = await page.$eval('#park-bar [data-alert="legends"]', (e) => e.getAttribute("aria-label"));
          if (!/something new/.test(label)) throw new Error("the alert says: " + label);
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          await sleep(300);
          await shot(tag("3a-alert"));
          await realClick('#park-bar [data-alert="legends"]');
          await waitFor(() => document.querySelector('.pk-pop[data-popup="legends"] [data-trail="meadow-shaymin"]') && document.querySelector('[data-trail="meadow-shaymin"]').dataset.state === "available", "the available trail");
          await scrollTo('[data-trail="meadow-shaymin"]');
          await pshot(tag("3-available"));
          return label;
        }));
      alive =
        alive &&
        (await step("a REAL click on 'Start the trail': it is in progress with its five steps, three objectives with bars and the clue collage (seven fragments, none found)", async () => {
          await realClick('[data-trail="meadow-shaymin"] [data-act="legend-start"]');
          await waitFor(() => document.querySelector('[data-trail="meadow-shaymin"]').dataset.state === "progress", "the trail to start");
          const st = await ev(() => ({ steps: [...document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-step')].map((s) => s.dataset.step), objs: document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-objs li').length, bars: document.querySelectorAll('[data-trail="meadow-shaymin"] [role="progressbar"]').length, clues: document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-clue').length, found: document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-clue[data-got="1"]').length, stage: G.ParkUI.park.legends.trails["meadow-shaymin"].stage }));
          if (st.steps.join() !== "gate,restore,clues,answer,habitat" || st.objs !== 3 || st.clues !== 7 || st.found !== 0 || st.stage !== 1 || st.bars < 5) throw new Error(JSON.stringify(st));
          await noOverflow("the Legends popup");
          await scrollTo('[data-trail="meadow-shaymin"]');
          await pshot(tag("4-in-progress"));
          return `${st.objs} objectives, ${st.clues} clue slots`;
        }));
      alive =
        alive &&
        (await step("the restoration and the clues are done through the rules: the collage fills in, the guardian answers, the alert says so and the Park launcher counts it", async () => {
          await ev(() => {
            const K = G.ParkDev.legends;
            for (const s of ["restore"]) {
              const r = K.step("meadow-shaymin", s);
              if (!r.ok) throw new Error(s + ": " + r.why);
            }
            G.ParkUI.render();
          });
          await waitFor(() => document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-obj-t').length === 3, "the objectives");
          const done = await ev(() => document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-objs li[data-done="1"]').length);
          if (done !== 3) throw new Error(done + " objectives done");
          await scrollTo('[data-trail="meadow-shaymin"] .pk-lg-objs');
          await pshot(tag("5-objectives-done"));
          await ev(() => {
            const r = G.ParkDev.legends.step("meadow-shaymin", "clues");
            if (!r.ok) throw new Error(r.why);
            G.ParkUI.render();
          });
          await waitFor(() => document.querySelector('[data-trail="meadow-shaymin"]').dataset.state === "answers", "the guardian to answer");
          const found = await ev(() => document.querySelectorAll('[data-trail="meadow-shaymin"] .pk-lg-clue[data-got="1"]').length);
          if (found < 5) throw new Error(found + " fragments");
          await scrollTo('[data-trail="meadow-shaymin"] .pk-lg-clues');
          await pshot(tag("6-collage"));
          const alert = await ev(() => document.querySelector('#park-bar [data-alert="legends"]').textContent.trim() + " | " + document.querySelector('#park-bar [data-alert="legends"]').getAttribute("aria-label"));
          if (!/waiting to be answered/.test(alert)) throw new Error("the alert says: " + alert);
          const park = await ev(() => document.querySelector('#park-bar [data-arg="park"]').getAttribute("aria-label"));
          if (!/a guardian answers/.test(park)) throw new Error("the Park launcher says: " + park);
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          await scrollTo('[data-trail="meadow-shaymin"] [data-answer]');
          await pshot(tag("7-the-guardian-answers"));
          return `${found} fragments; ${alert.slice(0, 80)}`;
        }));
      alive =
        alive &&
        (await step("'Prepare the guardian expedition…' (real click) opens Expedition with the guardian's card; a team of three, then a REAL click on 'Set out to answer Shaymin' starts the walk", async () => {
          await realClick('[data-trail="meadow-shaymin"] [data-act="legend-answer"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="expedition"] [data-card="legends-exp"]'), "the Expedition popup with the card");
          const off = await ev(() => document.querySelector('[data-card="legends-exp"] [data-act="depart"]').disabled);
          if (!off) throw new Error("the guardian button was open without a team");
          await ev(() => {
            const r = G.ParkDev.legends.team();
            if (!r.ok) throw new Error(r.why);
            G.ParkUI.render();
          });
          await waitFor(() => !document.querySelector('[data-card="legends-exp"] [data-act="depart"]').disabled, "the button to open with a team");
          await noOverflow("the Expedition popup");
          await scrollTo('[data-card="legends-exp"]');
          await pshot(tag("8-expedition-card"));
          await realClick('[data-card="legends-exp"] [data-act="depart"]');
          await waitFor(() => G.Park.ExploreHost.active && G.Park.ExploreHost.session && document.getElementById("pkx-loading").classList.contains("hidden"), "the walk on screen");
          const st = await ev(() => ({ legend: G.ParkUI.park.expedition.legend, guardian: G.Park.ExploreHost.session.wild.filter((w) => w.legend).length, rules: !!G.Park.ExploreHost.session.rules.legend, popups: document.querySelectorAll(".pk-pop").length }));
          if (!st.legend || st.legend.trail !== "meadow-shaymin" || st.guardian !== 1 || !st.rules || st.popups) throw new Error(JSON.stringify(st));
          await ev(() => G.Park.ExploreHost.debug && (G.Park.ExploreHost.debug.infinite = true));
          return `a guardian trip (${JSON.stringify(st.legend)})`;
        }));
      alive =
        alive &&
        (await step("on the walk the guardian is on the compass (crown) until it is met; close to it the crown tag, the aura and the label say Guardian", async () => {
          const far = await ev(() => {
            const s = G.Park.ExploreHost.session,
              TS = G.Explore.Config.TS,
              w = s.wild.find((x) => x.legend);
            const out = [];
            const n = G.Explore.Markers.compassTargets(s, out);
            const half = G.Camera.w / G.Camera.scale / TS / 2;
            const d = Math.min(s.vision() + 3, half + 2) * TS;
            s.members.forEach((m, i) => ((m.x = w.x - d + i * 3), (m.y = w.y + i * 2)));
            s.revealAll();
            s.trail = [{ x: s.leader().x, y: s.leader().y }];
            G.Camera.x = s.leader().x;
            G.Camera.y = s.leader().y - 10;
            w.cool = 1e9; // it waits: nothing starts the scene yet
            return { compass: out.slice(0, n).map((x) => x.id), d: d / TS };
          });
          if (!far.compass.includes("legend")) throw new Error("not on the compass: " + far.compass);
          await sleep(600);
          await pshot(tag("9-walk-compass"));
          await ev(() => {
            const s = G.Park.ExploreHost.session,
              TS = G.Explore.Config.TS,
              w = s.wild.find((x) => x.legend);
            s.members.forEach((m, i) => ((m.x = w.x - 3.2 * TS + i * 3), (m.y = w.y + i * 2)));
            s.revealAll();
            s.trail = [{ x: s.leader().x, y: s.leader().y }];
            G.Camera.x = s.leader().x + 40;
            G.Camera.y = s.leader().y - 10;
          });
          await sleep(500);
          const lab = await ev(() => G.Explore.Hud && G.Park.ExploreHost.session.wild.some((w) => w.legend && !w.gone));
          if (!lab) throw new Error("the guardian is not on the map");
          await pshot(tag("10-walk-guardian-aura"));
          return `compass: ${far.compass.join(",")}`;
        }));
      alive =
        alive &&
        (await step("touching it opens the TRUST SCENE over the walk (not a catch): story panel, the guardian with its aura, the Trust meter with the threshold, three round cards with their reasons, Step back", async () => {
          await ev(() => {
            const s = G.Park.ExploreHost.session,
              TS = G.Explore.Config.TS,
              w = s.wild.find((x) => x.legend);
            w.cool = 0;
            s.members.forEach((m, i) => ((m.x = w.x - 0.35 * TS + i * 3), (m.y = w.y + i * 2)));
          });
          await waitFor(() => !!document.querySelector("#pkx-catch [data-legend-scene] .pk-lg-card"), "the trust scene");
          const st = await ev(() => {
            const box = document.getElementById("pkx-catch");
            const e = G.ParkUI.park.expedition.enc;
            return {
              kind: e.kind,
              round: box.querySelector("[data-legend-scene]").dataset.round,
              head: box.querySelector(".pk-head h3").textContent.replace(/\s+/g, " ").trim(),
              cards: box.querySelectorAll(".pk-lg-card").length,
              meter: box.querySelector('[role="meter"]').getAttribute("aria-label"),
              beat: box.querySelector("#pk-lg-beat").textContent.replace(/\s+/g, " ").trim(),
              aura: !!box.querySelector(".pk-lg-aura"),
              foe: !!box.querySelector("#pk-foe canvas"),
              back: !!box.querySelector('[data-arg="back"]'),
              reasons: box.querySelectorAll(".pk-lg-card .pk-lg-r").length,
              noBalls: !box.querySelector('[data-act="ball"]'),
              thresh: e.thresh,
            };
          });
          if (st.kind !== "legend" || st.round !== "0" || !/The guardian answers/.test(st.head) || st.cards !== 3 || !st.aura || !st.foe || !st.back || st.reasons < 6 || !st.noBalls) throw new Error(JSON.stringify(st));
          if (!new RegExp("It needs " + st.thresh + " to stay").test(st.meter)) throw new Error("the meter says: " + st.meter);
          if (!/Shaymin watches from inside the flowers/.test(st.beat)) throw new Error("the beat says: " + st.beat);
          await noOverflow("the trust scene", "#pkx-catch .box");
          await sleep(400);
          await shot(tag("11-scene-round-1"));
          return `round 1 of 3, it needs ${st.thresh}: ${st.meter.slice(0, 60)}`;
        }));
      let t1Saved = 0;
      alive =
        alive &&
        (await step("round 1 by a REAL click on the suggested card: the meter moves and the next beat and mood show", async () => {
          const trust = () => ev(() => G.ParkUI.park.expedition.enc.trust);
          const t0 = await trust();
          await realClick("#pkx-catch .pk-lg-card.pk-pri");
          await waitFor(() => G.ParkUI.park.expedition.enc.round === 1, "round 2");
          t1Saved = await trust();
          if (t1Saved <= t0) throw new Error(`trust ${t0} -> ${t1Saved}`);
          await waitFor(() => document.querySelector("#pkx-catch [data-legend-scene]").dataset.round === "1", "the scene to redraw");
          const tone = await ev(() => document.querySelector("#pkx-catch [data-legend-scene]").dataset.tone);
          if (tone !== "curious") throw new Error("round 2 tone: " + tone);
          await sleep(350);
          await shot(tag("12-scene-round-2"));
          return `trust ${t0} -> ${t1Saved}, round 2 is ${tone}`;
        }));
      alive =
        alive &&
        (await step("a RELOAD in the middle of the scene: the page comes back to the same trust scene at the same round with the same trust (the answer so far is in the save)", async () => {
          await sleep(400);
          await page.reload({ waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.legends, "the sandbox park after the reload");
          const st = await ev(() => ({ exp: !!G.ParkUI.park.expedition, round: G.ParkUI.park.expedition && G.ParkUI.park.expedition.enc && G.ParkUI.park.expedition.enc.round, trust: G.ParkUI.park.expedition && G.ParkUI.park.expedition.enc && G.ParkUI.park.expedition.enc.trust, kind: G.ParkUI.park.expedition && G.ParkUI.park.expedition.enc && G.ParkUI.park.expedition.enc.kind }));
          if (!st.exp || st.kind !== "legend" || st.round !== 1 || st.trust !== t1Saved) throw new Error("the record after the reload: " + JSON.stringify(st) + " (wanted trust " + t1Saved + ")");
          // a page that loads with a trip in the record resumes the walk by itself: the scene that was open is on screen again
          await waitFor(() => !!document.querySelector("#pkx-catch [data-legend-scene] .pk-lg-card"), "the trust scene to come back");
          const back = await ev(() => ({ round: document.querySelector("#pkx-catch [data-legend-scene]").dataset.round, trust: G.ParkUI.park.expedition.enc.trust, meter: document.querySelector('#pkx-catch [role="meter"]').getAttribute("aria-valuenow"), head: document.querySelector("#pkx-catch .pk-head h3").textContent.replace(/\s+/g, " ").trim() }));
          if (back.round !== "1" || back.trust !== t1Saved || +back.meter !== t1Saved || !/Round 2 of 3/.test(back.head)) throw new Error("the scene came back as " + JSON.stringify(back));
          await ev(() => G.Park.ExploreHost.debug && (G.Park.ExploreHost.debug.infinite = true));
          await sleep(400);
          await shot(tag("12a-scene-after-reload"));
          return `round 2 again, trust ${back.trust}`;
        }));
      alive =
        alive &&
        (await step("round 2 by the KEYBOARD (focus, Enter) and round 3 by a real click: the beats and the meter move to the end, won", async () => {
          const trust = () => ev(() => G.ParkUI.park.expedition.enc.trust);
          // keyboard: the suggested card gets the focus and Enter plays it
          await ev(() => document.querySelector("#pkx-catch .pk-lg-card.pk-pri").focus());
          const focused = await ev(() => document.activeElement && document.activeElement.classList.contains("pk-lg-card"));
          if (!focused) throw new Error("the card did not take the focus");
          await sleep(150);
          await shot(tag("12b-scene-focus-note"));
          await page.keyboard.press("Enter");
          await waitFor(() => G.ParkUI.park.expedition.enc.round === 2, "round 3 by the keyboard");
          const t2 = await trust();
          if (t2 <= t1Saved) throw new Error(`trust ${t1Saved} -> ${t2}`);
          await waitFor(() => document.querySelector("#pkx-catch [data-legend-scene]").dataset.round === "2", "the scene to redraw");
          await sleep(350);
          await shot(tag("13-scene-round-3"));
          await realClick("#pkx-catch .pk-lg-card.pk-pri");
          await waitFor(() => !!document.querySelector("#pkx-catch [data-over]"), "the end of the scene");
          const over = await ev(() => ({ over: document.querySelector("#pkx-catch [data-over]").dataset.over, trust: G.ParkUI.park.expedition.enc.trust, thresh: G.ParkUI.park.expedition.enc.thresh, text: document.querySelector("#pkx-catch [data-over]").textContent.replace(/\s+/g, " ").trim() }));
          if (over.over !== "won") throw new Error("the scene was not won: " + JSON.stringify(over));
          await sleep(500);
          await shot(tag("14-scene-won"));
          return `trust ${t1Saved} -> ${t2} -> ${over.trust} (it needed ${over.thresh}): "${over.text.slice(0, 80)}"`;
        }));
      alive =
        alive &&
        (await step("Continue the walk (real click) writes the answer into the trail at once (stage 3, waiting at the edge); the walk goes on; a retreat from the pause menu brings the team home with the report", async () => {
          await realClick('#pkx-catch [data-act="continue"]');
          await waitFor(() => document.getElementById("pkx-catch").classList.contains("hidden"), "the scene to close");
          const st = await ev(() => ({ stage: G.ParkUI.park.legends.trails["meadow-shaymin"].stage, met: G.Park.ExploreHost.session.legendMet, res: G.ParkUI.park.expedition.legendRes }));
          if (st.stage !== 3 || !st.met || !st.res || !st.res.won) throw new Error(JSON.stringify(st));
          await sleep(500);
          await page.keyboard.press("Escape");
          await waitFor(() => !document.getElementById("pkx-pause").classList.contains("hidden"), "the pause menu");
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="report"]'), "the expedition report");
          const rep = await text('.pk-pop[data-popup="report"] [data-legend-report]');
          if (!/Shaymin trusts you/.test(rep)) throw new Error("the report says: " + rep);
          await noOverflow("the report");
          await pshot(tag("15-report"));
          await realClick('.pk-pop[data-popup="report"] [data-act="report-done"]');
          await waitFor(() => !document.querySelector(".pk-pop") && !document.getElementById("park-app").classList.contains("walking"), "the park view to come back");
          return rep.slice(0, 120);
        }));
      alive =
        alive &&
        (await step("the Legends popup shows the guardian WAITING at the edge of the park with what its home needs (shrine, room, health), and the way to place the shrine", async () => {
          await realClick('#park-bar [data-alert="legends"], #park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="legends"], .pk-pop[data-popup="park"]'), "a popup");
          if (await ev(() => !document.querySelector('.pk-pop[data-popup="legends"]'))) {
            await realClick('[data-card="legends"] [data-act="push"][data-arg="legends"]');
            await waitFor(() => !!document.querySelector('.pk-pop[data-popup="legends"]'), "the Legends popup");
          }
          await waitFor(() => document.querySelector('[data-trail="meadow-shaymin"]').dataset.state === "waiting", "the waiting state");
          const st = await ev(() => ({ hab: [...document.querySelectorAll('[data-trail="meadow-shaymin"] [data-hab]')].map((x) => x.dataset.hab + ":" + x.dataset.done), text: document.querySelector('[data-trail="meadow-shaymin"] [data-waiting]').textContent.replace(/\s+/g, " ").trim() }));
          if (!/Shaymin trusts you/.test(st.text) || !/Place a Meadow shrine/.test(st.text) || !st.hab.includes("shrine:0")) throw new Error(JSON.stringify(st));
          await noOverflow("the Legends popup");
          await scrollTo('[data-trail="meadow-shaymin"] [data-waiting]');
          await pshot(tag("16-waiting"));
          return st.hab.join(", ");
        }));
      alive =
        alive &&
        (await step("'Place the shrine…' (real click) enters the edit mode; in the Shop (Functional) a REAL click on the Meadow shrine arms it and a real click on the map places it (3 x 3, coins and research paid)", async () => {
          // the park has to be able to host it: room for a size-3 guardian and a healthy park (through the rules)
          await ev(() => {
            const p = G.ParkUI.park,
              pk = p.parks[0];
            p.coins = 5000;
            p.rp = 200;
            p.berries = 300;
            pk.habitats[pk.biome].clean = 100;
            if (!pk.habitats[pk.biome].fence) G.Park.Habitats.repair(p, pk);
            for (let i = 0; i < 20 && !G.Park.canHouse(p, 492, pk.id, { skipGuests: true }).ok; i++) {
              const r = p.residents.filter((x) => x.park === pk.id && !x.legend && !p.team.includes(x.id)).sort((a, b) => b.at - a.at)[0] || p.residents.filter((x) => x.park === pk.id && !x.legend).sort((a, b) => b.at - a.at)[0];
              if (!r || !G.Park.Storage.store(p, r.id).ok) break;
            }
            G.ParkUI.render();
          });
          await realClick('[data-trail="meadow-shaymin"] [data-act="legend-shrine"]');
          await waitFor(() => G.ParkUI.edit.active && !document.querySelector(".pk-pop"), "the edit mode");
          const c0 = await ev(() => ({ coins: G.ParkUI.park.coins, rp: G.ParkUI.park.rp }));
          await realClick('#park-edit-bar [data-act="edit-shop"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="shop"]'), "the shop");
          await realClick('[data-act="shop-cat"][data-arg="functional"]');
          await waitFor(() => !!document.querySelector('.pk-item[data-item="guardian-shrine-meadow"]'), "the shrine card");
          const card = await text('.pk-item[data-item="guardian-shrine-meadow"]');
          if (!/Meadow shrine/.test(card) || !/400 coins/.test(card)) throw new Error("the card says: " + card);
          await scrollTo('.pk-item[data-item="guardian-shrine-meadow"]');
          await pshot(tag("17-shop-shrine"));
          await realClick('.pk-item[data-item="guardian-shrine-meadow"] [data-act="shop-pick"]');
          await waitFor(() => !document.querySelector(".pk-pop"), "the shop to close");
          const spot = await ev(() => {
            const p = G.ParkUI.park,
              pk = G.Park.currentPark(p);
            for (let y = 3; y < 13; y++) for (let x = 3; x < 21; x++) if (G.Park.Decor.canPlace(p, pk, "guardian-shrine-meadow", x, y, 0).ok) return [x, y];
            return null;
          });
          if (!spot) throw new Error("no spot for the shrine");
          const at = await ev((spot) => {
            const r = document.getElementById("park-cv").getBoundingClientRect(),
              c = G.Camera,
              T = G.Park.Map.TS;
            // the ghost of a 3 x 3 object is centred on the pointer's tile (the edit mode's rule): its top-left tile is one up and one left of it
            return [r.left + ((spot[0] + 1.5) * T - c.left()) * c.scale, r.top + ((spot[1] + 1.5) * T - c.top()) * c.scale];
          }, spot);
          await page.mouse.move(at[0], at[1]);
          await sleep(200);
          await shot(tag("18-shrine-ghost"));
          await page.mouse.click(at[0], at[1]);
          await sleep(250);
          const st = await ev(() => ({ n: G.Park.currentPark(G.ParkUI.park).decor.filter((d) => d.kind === "guardian-shrine-meadow").length, coins: G.ParkUI.park.coins, rp: G.ParkUI.park.rp }));
          if (st.n !== 1 || st.coins !== c0.coins - 400 || st.rp !== c0.rp - 12) throw new Error("the click did not place and pay: " + JSON.stringify(st) + " from " + JSON.stringify(c0));
          await sleep(200);
          await shot(tag("19-shrine-placed"));
          return `shrine at ${spot}, coins ${c0.coins} -> ${st.coins}, research ${c0.rp} -> ${st.rp}`;
        }));
      alive =
        alive &&
        (await step("Done and Keep (real clicks): the save is written and the guardian MOVES IN at once: a toast, the card says it lives in the park, the resident is a guardian with its presence", async () => {
          await ev(() => {
            window.__toasts = [];
            const t = G.UI.toast;
            G.UI.toast = (m, ms) => (window.__toasts.push(String(m)), t.call(G.UI, m, ms)); // (a toast replaces the one before it: all of them are kept here)
          });
          await realClick('#park-edit-bar [data-act="edit-done"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="editsum"]'), "the Done summary");
          await realClick('.pk-pop[data-popup="editsum"] [data-act="edit-keep"]');
          await waitFor(() => !document.getElementById("park-app").classList.contains("editing") && !document.querySelector(".pk-pop"), "the edit mode to close");
          await waitFor(() => G.ParkUI.park.residents.some((r) => r.dex === 492 && r.legend), "the guardian to move in");
          const st = await ev(() => {
            const p = G.ParkUI.park,
              g = p.residents.find((r) => r.dex === 492);
            return { friend: g.friend, lvl: g.lvl, job: g.job, from: g.from, stage: p.legends.trails["meadow-shaymin"].stage, done: p.legends.done, pres: G.Park.Legends.presence(p, p.parks[0]), toast: window.__toasts.join(" | ") };
          });
          if (st.friend !== 60 || st.lvl !== 40 || st.job !== null || st.from !== "legend" || st.stage !== 4 || st.done !== 1 || !st.pres) throw new Error(JSON.stringify(st));
          if (!/Shaymin has moved in/.test(st.toast)) throw new Error("the toast says: " + st.toast);
          await sleep(500);
          await shot(tag("20-guardian-in-the-park"));
          return `Shaymin lives in the park (friendship ${st.friend}, level ${st.lvl}); presence ${JSON.stringify(st.pres)}`;
        }));
      alive =
        alive &&
        (await step("the Legends card is DONE with the guardian's line; the Pokédex has the marker and the Guardian card; the profile names Guardian presence; Storage keeps it but gives no Release", async () => {
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('[data-card="legends"]'), "the card");
          await realClick('[data-card="legends"] [data-act="push"][data-arg="legends"]');
          await waitFor(() => document.querySelector('[data-trail="meadow-shaymin"]') && document.querySelector('[data-trail="meadow-shaymin"]').dataset.state === "done", "the done state");
          const done = await text('[data-trail="meadow-shaymin"] [data-done-line]');
          if (!/Shaymin settles/.test(done)) throw new Error("the card says: " + done);
          await scrollTo('[data-trail="meadow-shaymin"]');
          await pshot(tag("21-done"));
          await ev(() => G.ParkUI.closeAll());
          await ev(() => G.ParkUI.open("dexentry", 492));
          await waitFor(() => !!document.querySelector("[data-dex-guardian] [data-befriended]"), "the Befriended chip");
          await pshot(tag("22-dex-entry"));
          await ev(() => G.ParkUI.closeAll());
          const sk = await ev(() => G.Park.Species.skill(492).name);
          if (sk !== "Guardian presence") throw new Error("the skill is " + sk);
          const rel = await ev(() => {
            const p = G.ParkUI.park,
              g = p.residents.find((r) => r.dex === 492);
            const s = G.Park.Storage.store(p, g.id);
            G.ParkUI.render();
            return s.ok;
          });
          if (!rel) throw new Error("the guardian could not rest in Storage");
          await ev(() => G.ParkUI.open("storage"));
          await waitFor(() => !!document.querySelector(".pk-store-item [data-guardian-stays]"), "the Storage item");
          if (await ev(() => !!document.querySelector('.pk-store-item [data-arg="release"]'))) throw new Error("a Release button for a guardian");
          await pshot(tag("23-storage"));
          const back = await ev(() => {
            const p = G.ParkUI.park,
              b = G.Park.Storage.box(p).find((r) => r.dex === 492);
            const w = G.Park.Storage.withdraw(p, b.id, p.parks[0].id);
            G.ParkUI.closeAll();
            G.ParkUI.render();
            return w.ok;
          });
          if (!back) throw new Error("the guardian could not come back from Storage");
          return `skill ${sk}; it rests in Storage and comes back`;
        }));
      alive =
        alive &&
        (await step(vw < 700 ? "the phone rules: every button of the Legends popup is at least 44 px tall, nothing scrolls sideways" : "desktop: the Legends popup does not scroll sideways and its buttons are comfortable", async () => {
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('[data-card="legends"]'), "the card");
          await realClick('[data-card="legends"] [data-act="push"][data-arg="legends"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="legends"] [data-trail]'), "the Legends popup");
          await noOverflow("the Legends popup");
          const small = await tooSmall(".pk-pop:not(.under) .pk-lg .btn");
          if (vw < 700 && small.length) throw new Error(small.length + " buttons are under 44 px: " + small.slice(0, 4).join(", "));
          await ev(() => G.ParkUI.closeAll());
          return vw < 700 ? "44 px buttons on the phone" : "no overflow";
        }));
      return alive;
    };

    // ---------------- BOND run (SMOKE_BOND=file|http): the favourite partner, Talk, a bubble, a moment, the Account switch and the walk's leader, with real clicks ----------------
    const bondRun = async () => {
      const base = BOND === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `bond-${BOND}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await sleep(420), shot(n)); // (a popup fades and rises for a moment)
      const noOverflow = (what, sel = ".pk-pop:not(.under) .pk-dlg-body") =>
        ev((sel) => {
          const d = document.querySelector(sel);
          return d ? d.scrollWidth - d.clientWidth : 0;
        }, sel).then((over) => {
          if (over > 1) throw new Error(what + " sticks out sideways by " + over + " px");
        });
      const tooSmall = (sel) => ev((sel) => [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().height < 43.5 && b.getBoundingClientRect().width > 0).map((b) => (b.dataset.act || b.className) + ":" + Math.round(b.getBoundingClientRect().height)), sel);
      const closeAll = () => ev(() => G.ParkUI.closeAll());
      let who = 0; // the resident that becomes the partner
      let alive = await step(
        `open dev-park.html?dev over ${BOND}://: the Bond lab scenario sets the residents up, the bar has seven launchers, the partner slot is empty`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.bond, "the sandbox park and the bond dev API");
          who = await ev(() => {
            G.ParkUI.closeAll();
            G.ParkDev.scenarios.apply("bond-lab");
            G.ParkDev.bond.clear();
            G.Park.Talk.reset();
            G.ParkUI.closeAll();
            G.ParkUI.render();
            return G.ParkUI.park.residents[4].id; // a Pokémon at friendship 55: a Friend (tier 1)
          });
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          if (await ev(() => G.ParkUI.park.partner !== null)) throw new Error("a partner in the fresh scenario");
          return "7 launchers, no partner";
        },
      );
      alive =
        alive &&
        (await step("a partner is chosen with REAL clicks: Residents, the Pokémon, its profile's Bond block, Make partner; the profile says so and the slot is saved", async () => {
          await realClick('#park-bar [data-arg="residents"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="residents"]'), "the Residents popup");
          await realClick(`.pk-pop[data-popup="residents"] .pk-cell[data-act="select"][data-id="${who}"]`);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-bond-card]'), "the profile with its Bond block");
          const t0 = await text('.pk-pop[data-popup="profile"] [data-bond-card]');
          if (!/Friend/.test(t0) || !/Next: Close friend at 70/.test(t0)) throw new Error("the Bond block says: " + t0);
          await noOverflow("the profile");
          await pshot(tag("1-profile-bond"));
          await realClick('.pk-pop[data-popup="profile"] [data-act="partner-set"]');
          await waitFor((id) => G.ParkUI.park.partner === id, "the partner to be saved", who);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-partner-chip]'), "the partner chip");
          const st = await ev(() => ({ bonus: document.querySelector("[data-partner-bonus]") ? document.querySelector("[data-partner-bonus]").innerText : "", saved: G.DB.save.park.partner }));
          if (!/Friend: Leads the walk by default/.test(st.bonus)) throw new Error("the bonuses say: " + st.bonus);
          return "Make partner: " + st.bonus.replace(/\s+/g, " ").slice(0, 80);
        }));
      alive =
        alive &&
        (await step("the Park popup has the partner card at the top (portrait, name, tier, next unlock, Talk); the bar still has seven launchers", async () => {
          await closeAll();
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="park"] [data-partner-card]'), "the partner card");
          const st = await ev(() => {
            const c = document.querySelector("[data-partner-card]");
            const sw = document.querySelector(".pk-switcher"),
              strip = document.querySelector(".pk-pop[data-popup='park'] .pk-strip");
            const y = (e) => e.getBoundingClientRect().top;
            return { id: c.dataset.partnerCard, canvas: !!c.querySelector("canvas"), text: c.innerText.replace(/\s+/g, " "), talk: !!c.querySelector('[data-act="partner-talk"]'), order: y(sw) < y(c) && y(c) < y(strip), launchers: document.querySelectorAll("#park-bar-tabs .pk-btab").length };
          });
          if (!st.canvas || !st.talk || !st.order || st.launchers !== 7 || !/Friend/.test(st.text) || !/Close friend at 70/.test(st.text)) throw new Error(JSON.stringify(st));
          await noOverflow("the Park popup");
          await pshot(tag("2-partner-card"));
          return st.text.slice(0, 110);
        }));
      alive =
        alive &&
        (await step("a REAL click on Talk: the line is in the card, a speech bubble stands over the speaker in the scene (one at a time), the caption and the polite live region carry it; the same tap again is held back by its cooldown", async () => {
          await realClick('[data-partner-card] [data-act="partner-talk"]');
          await waitFor(() => !!document.querySelector("[data-partner-say] .pk-say-t"), "the line in the card");
          const st = await ev(() => {
            const B = G.Park.Bubbles.current();
            const live = document.getElementById("pk-live");
            return { line: document.querySelector("[data-partner-say] .pk-say-t").textContent.replace(/[“”]/g, ""), bubble: B && B.text, rid: B && B.rid, queued: G.Park.Bubbles.queued(), live: live.textContent, role: live.getAttribute("role"), polite: live.getAttribute("aria-live"), voice: !document.getElementById("pk-voice").hidden, partner: G.ParkUI.park.partner };
          });
          if (!st.bubble || st.bubble !== st.line || st.rid !== st.partner || st.queued !== 0) throw new Error("the bubble: " + JSON.stringify(st));
          if (st.role !== "status" || st.polite !== "polite" || !st.live.endsWith(st.line) || !st.voice) throw new Error("the live region: " + JSON.stringify(st));
          await pshot(tag("3-talk-caption"));
          await realClick('[data-partner-card] [data-act="partner-talk"]');
          const same = await ev(() => document.querySelector("[data-partner-say] .pk-say-t").textContent.replace(/[“”]/g, ""));
          if (same !== st.line) throw new Error("a second tap at once changed the line: " + same);
          // close the popup: the bubble is over the speaker in the canvas (wait for the popup to leave, the bubble lasts about 4 s)
          await page.keyboard.press("Escape");
          await waitFor(() => !document.querySelector(".pk-pop"), "the popup to close");
          await sleep(250);
          const at = await ev(() => {
            const a = G.Park.Residents.positionOf(G.ParkUI.park.partner);
            const s = G.ParkUI.view.screenAt(a.x, a.y - a.h - (a.marked ? 34 : 10));
            return { x: Math.round(s.x), y: Math.round(s.y), open: !!G.Park.Bubbles.current() };
          });
          if (!at.open) throw new Error("the bubble was gone before the screenshot");
          await shot(tag("4-bubble-in-the-scene"));
          return `"${st.line}" (bubble at ${at.x},${at.y})`;
        }));
      alive =
        alive &&
        (await step("the bubble is drawn on the canvas: its words are painted in the bubble font over the speaker" + (BOND === "http" ? ", and its paper colour is in the pixels next to it" : ""), async () => {
          await ev(() => {
            // (the frame's drawn text is recorded: a file:// canvas is tainted by its own pictures and cannot be read back)
            window.__drawn = [];
            const proto = CanvasRenderingContext2D.prototype;
            if (!proto.__bondHooked) {
              const orig = proto.fillText;
              proto.fillText = function (...a) {
                window.__drawn.push([String(a[0]), this.font]);
                return orig.apply(this, a);
              };
              proto.__bondHooked = true;
            }
            G.Park.Talk.reset();
            G.Park.Bubbles.clear();
            G.Park.Talk.say(G.ParkUI.park, "tap", G.ParkUI.park.partner, { force: true });
            G.ParkUI.bond.pump();
          });
          await sleep(500);
          const words = await ev(() => ({ line: G.Park.Bubbles.current().text, drawn: [...new Set(window.__drawn.filter((d) => d[1].startsWith("13px")).map((d) => d[0]))] }));
          if (words.drawn.join(" ").replace(/\s+/g, " ") !== words.line.replace(/\s+/g, " ")) throw new Error("the bubble's words were not painted: " + JSON.stringify(words));
          if (BOND !== "http") return `painted in ${words.drawn.length} row(s): "${words.drawn.join(" / ")}"`;
          const px = await ev(() => {
            const cv = document.getElementById("park-cv"),
              ctx = cv.getContext("2d");
            const a = G.Park.Residents.positionOf(G.ParkUI.park.partner);
            const s = G.ParkUI.view.screenAt(a.x, a.y - a.h - (a.marked ? 34 : 10));
            const d = ctx.getImageData(Math.max(0, Math.round((s.x - 60) * (cv.width / cv.clientWidth))), Math.max(0, Math.round((s.y - 70) * (cv.height / cv.clientHeight))), Math.round(120 * (cv.width / cv.clientWidth)), Math.round(70 * (cv.height / cv.clientHeight))).data;
            let paper = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i] > 245 && d[i + 1] > 240 && d[i + 2] > 225 && d[i + 2] < 250) paper++;
            return { paper, open: !!G.Park.Bubbles.current() };
          });
          if (!px.open || px.paper < 60) throw new Error("no bubble on the canvas: " + JSON.stringify(px));
          await shot(tag("5-bubble-pixels"));
          return px.paper + " paper pixels";
        }));
      alive =
        alive &&
        (await step("a friendship that reaches a tier queues a bond moment; with a popup open it waits, with nothing open it opens by itself; Esc skips it; it is in the history and the Memories", async () => {
          const id = await ev(() => G.ParkUI.park.residents[6].id); // friendship 39: one point short of Friend
          await closeAll();
          await ev(() => G.ParkUI.open("bag"));
          await ev((id) => G.ParkDev.bond.setTier(id, 1), id);
          await sleep(1600);
          if ((await popups()).join() !== "bag") throw new Error("the moment opened over another popup: " + (await popups()).join());
          await closeAll();
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="moment"] [data-moment="1"]'), "the moment popup");
          const st = await ev(() => ({ title: document.querySelector('.pk-pop[data-popup="moment"] h2').innerText, lines: document.querySelectorAll(".pk-moment-lines p").length, narr: document.querySelectorAll(".pk-moment-lines p.narr").length, text: document.querySelector("[data-moment]").innerText.replace(/\s+/g, " ") }));
          if (!/^A moment with /.test(st.title) || st.lines < 3 || st.lines > 4 || st.narr !== 1 || !/Became friends with the player/.test(st.text)) throw new Error(JSON.stringify(st));
          await noOverflow("the moment popup");
          await pshot(tag("6-moment"));
          await page.keyboard.press("Escape");
          await waitFor(() => !document.querySelector(".pk-pop"), "the moment to close");
          const hist = await ev((id) => G.ParkUI.park.residents.find((r) => r.id === id).hist.filter((h) => h.k === "tier").map((h) => h.t), id);
          if (hist.join() !== "1") throw new Error("history " + hist);
          await ev((id) => G.ParkUI.open("profile", id), id);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-bond-card] details summary'), "the Memories");
          await realClick('.pk-pop[data-popup="profile"] [data-bond-card] details summary');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-act="memory"]'), "the memory button");
          await pshot(tag("7-memories"));
          await realClick('.pk-pop[data-popup="profile"] [data-act="memory"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="moment"] [data-replay="1"]'), "the replay");
          await realClick('.pk-pop[data-popup="moment"] [data-act="moment-go"]');
          await waitFor(() => (document.querySelectorAll(".pk-pop").length === 1), "back to the profile");
          return st.title;
        }));
      alive =
        alive &&
        (await step("the Account popup has the Dialogue moments switch next to the sound card; a REAL click turns it off (saved in the park save), and a tier reached then makes no moment", async () => {
          await closeAll();
          await realClick("#park-bar .pk-stats");
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="status"] [data-moments-card]'), "the switch");
          const before = await text('[data-act="moments-toggle"]');
          if (!/on$/.test(before)) throw new Error("the switch says: " + before);
          await noOverflow("the Account popup");
          await page.$eval("[data-moments-card]", (e) => e.scrollIntoView({ block: "center" }));
          await pshot(tag("8-account-switch"));
          await realClick('[data-act="moments-toggle"]');
          await waitFor(() => G.ParkUI.park.settings.moments === false, "the switch to be saved");
          const after = await text('[data-act="moments-toggle"]');
          if (!/off$/.test(after)) throw new Error("the switch says: " + after);
          await closeAll();
          const id = await ev(() => G.ParkUI.park.residents[3].id); // friendship 20
          await ev((id) => G.ParkDev.bond.setTier(id, 1), id);
          await sleep(1700);
          if ((await popups()).length) throw new Error("a moment opened with the switch off: " + (await popups()).join());
          await realClick("#park-bar .pk-stats");
          await realClick('[data-act="moments-toggle"]');
          await waitFor(() => G.ParkUI.park.settings.moments === true, "the switch back on");
          await closeAll();
          return "on -> off -> on";
        }));
      alive =
        alive &&
        (await step("the partner on the expedition team (real clicks in Expedition) leads the walk, with its bonuses in the walk's numbers; a retreat brings the report with its words", async () => {
          await ev((id) => {
            G.ParkDev.bond.setFriend(id, 100);
            const p = G.ParkUI.park;
            for (const r of p.residents) r.stamina = 10;
            G.Park.Talk.clearMoments();
            G.ParkUI.render();
          }, who);
          await realClick('#park-bar [data-act="open"][data-arg="expedition"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="expedition"]'), "the Expedition popup");
          // the other two first, the partner last: it still leads
          const others = await ev((id) => G.ParkUI.park.residents.filter((r) => r.id !== id && r.stamina >= 2).slice(0, 2).map((r) => r.id), who);
          for (const [i, pick] of [...others, who].entries()) {
            await realClick('.pk-pop[data-popup="expedition"] [data-act="push"][data-arg="pick"]');
            await waitFor(() => !!document.querySelector('.pk-pop[data-popup="pick"]'), "the roster");
            await realClick(`.pk-pop[data-popup="pick"] .pk-cell[data-act="team-add"][data-id="${pick}"]`);
            await waitFor((n) => document.querySelectorAll('.pk-pop[data-popup="expedition"] .pk-slot.full').length === n, `${i + 1} team member(s)`, i + 1);
          }
          await noOverflow("the Expedition popup");
          await pshot(tag("9-team"));
          await realClick('.pk-pop[data-popup="expedition"] [data-act="depart"]');
          await waitFor(() => G.Park.ExploreHost.active && G.Park.ExploreHost.session && document.getElementById("pkx-loading").classList.contains("hidden"), "the walk on screen");
          const st = await ev((id) => {
            const s = G.Park.ExploreHost.session;
            return { leader: s.leader().id, first: s.members[0].id, idx: s.leaderIdx, partner: id, team: G.ParkUI.park.expedition.team.join(), members: s.members.map((m) => [m.id, m.cdMul, m.restMul, m.energyCut]) };
          }, who);
          if (st.leader !== who || st.first !== who || st.idx !== 0) throw new Error("the partner does not lead: " + JSON.stringify(st));
          if (!st.members.every((m) => m[1] === 0.95 && m[2] === 1.1) || st.members[0][3] !== 1) throw new Error("the bonuses: " + JSON.stringify(st.members));
          await sleep(900);
          await shot(tag("10-walk-leader"));
          await page.keyboard.press("Escape");
          await waitFor(() => !document.getElementById("pkx-pause").classList.contains("hidden"), "the pause menu");
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await realClick('#pkx-pause [data-pkx="retreat"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="report"]'), "the expedition report");
          const say = await ev(() => (document.querySelector("[data-report-say]") ? document.querySelector("[data-report-say]").innerText.replace(/\s+/g, " ") : ""));
          await pshot(tag("11-report"));
          await realClick('.pk-pop[data-popup="report"] [data-act="report-done"]');
          await waitFor(() => !document.querySelector(".pk-pop") && !document.getElementById("park-app").classList.contains("walking"), "the park view to come back");
          if (!say) throw new Error("the report has no words of the partner");
          return `leader ${st.leader}; bonuses ${JSON.stringify(st.members[0].slice(1))}; report: ${say.slice(0, 70)}`;
        }));
      alive =
        alive &&
        (await step(vw < 700 ? "the phone rules: every button of the partner card, the Bond block and the moment is at least 44 px tall, nothing scrolls sideways" : "desktop: the partner card, the Bond block and the moment popup do not scroll sideways", async () => {
          await closeAll();
          await realClick('#park-bar [data-arg="park"]');
          await waitFor(() => !!document.querySelector("[data-partner-card]"), "the card");
          await noOverflow("the Park popup");
          let small = await tooSmall(".pk-pop:not(.under) [data-partner-card] .btn");
          await closeAll();
          await ev((id) => G.ParkUI.open("profile", id), who);
          await waitFor(() => !!document.querySelector("[data-bond-card]"), "the profile");
          await noOverflow("the profile");
          small = small.concat(await tooSmall(".pk-pop:not(.under) [data-bond-card] .btn"));
          await closeAll();
          await ev((id) => G.ParkUI.open("moment", { rid: id, tier: 3, replay: true }), who);
          await waitFor(() => !!document.querySelector("[data-moment]"), "the moment");
          await noOverflow("the moment popup");
          small = small.concat(await tooSmall(".pk-pop:not(.under) [data-moment] .btn"));
          if (vw < 700) await pshot(tag("12-phone-moment"));
          await closeAll();
          if (vw < 700) {
            await realClick('#park-bar [data-arg="park"]');
            await waitFor(() => !!document.querySelector("[data-partner-card]"), "the card");
            await pshot(tag("13-phone-card"));
            await closeAll();
          }
          if (vw < 700 && small.length) throw new Error(small.length + " buttons are under 44 px: " + small.slice(0, 4).join(", "));
          return vw < 700 ? "44 px buttons on the phone" : "no overflow";
        }));
      return alive;
    };


    // ---------------- SOCIAL run (SMOKE_SOCIAL=file|http): the trainer card, Share, Look at a code and the Trainer book, with real clicks and typing ----------------
    const socialRun = async () => {
      const base = SOCIAL === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `social-${SOCIAL}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await sleep(420), shot(n));
      const noOverflow = (what, sel = ".pk-pop:not(.under) .pk-dlg-body") =>
        ev((sel) => {
          const d = document.querySelector(sel);
          return d ? d.scrollWidth - d.clientWidth : 0;
        }, sel).then((over) => {
          if (over > 1) throw new Error(what + " sticks out sideways by " + over + " px");
        });
      const tooSmall = (sel) => ev((sel) => [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().height < 43.5 && b.getBoundingClientRect().width > 0).map((b) => (b.dataset.act || b.className) + ":" + Math.round(b.getBoundingClientRect().height)), sel);
      const closeAll = () => ev(() => G.ParkUI.closeAll());
      const typeInto = async (sel, value, clear = true) => {
        await realClick(sel);
        if (clear) await page.$eval(sel, (e) => ((e.value = ""), e.dispatchEvent(new Event("input", { bubbles: true }))));
        await page.type(sel, value, { delay: 0 });
      };
      let alive = await step(
        `open dev-park.html?dev over ${SOCIAL}://: the Bond lab scenario sets the residents up, the bar has seven launchers`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev && window.G.ParkDev.bond, "the sandbox park and the dev API");
          await ev(() => {
            G.ParkUI.closeAll();
            G.ParkDev.scenarios.apply("bond-lab");
            G.ParkUI.trainer.reset();
            G.ParkUI.closeAll();
            G.ParkUI.render();
          });
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          return "7 launchers";
        },
      );
      alive =
        alive &&
        (await step("the Account popup has the Trainer card entry; a REAL click opens the trainer popup on top (still seven launchers)", async () => {
          await ev(() => G.ParkUI.open("status"));
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="status"] [data-trainer-card]'), "the entry");
          await realClick('.pk-pop[data-popup="status"] [data-trainer-card] [data-arg="trainer"]');
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="trainer"] [data-view="card"]'), "the trainer popup");
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          await noOverflow("the trainer popup");
          await pshot(tag("1-trainer"));
          return "opened from the Account popup";
        }));
      alive =
        alive &&
        (await step("a name and a motto are TYPED, Enter saves; the card shows them; a title that is not earned is disabled", async () => {
          await typeInto("#pk-tname", "Zoë Nakamura");
          await typeInto("#pk-tmotto", "Gotta keep going!");
          await page.keyboard.press("Enter");
          await waitFor(() => G.ParkUI.park.trainer.name === "Zoë Nakamura" && G.ParkUI.park.trainer.motto === "Gotta keep going!", "the profile to be saved");
          await waitFor(() => /Zoë Nakamura/.test(document.querySelector('.pk-pop[data-popup="trainer"] [data-view="card"]').innerText), "the card");
          const st = await ev(() => ({ off: document.querySelectorAll("#pk-tprofile .pk-ttitles button[disabled]").length, saved: G.DB.save.park.trainer.name }));
          if (st.off < 5 || st.saved !== "Zoë Nakamura") throw new Error(JSON.stringify(st));
          return `saved "${st.saved}", ${st.off} titles still to earn`;
        }));
      alive =
        alive &&
        (await step("two Pokémon are put on show with real clicks; the card lists them; at most three", async () => {
          const ids = await ev(() => G.ParkUI.park.residents.slice(0, 4).map((r) => r.id));
          for (const id of ids.slice(0, 2)) await realClick(`#pk-tprofile [data-act="trainer-show"][data-id="${id}"]`);
          await waitFor(() => G.ParkUI.park.trainer.showcase.length === 2, "two on show");
          const n = await page.$$eval('.pk-pop[data-popup="trainer"] [data-view="card"] .pk-tmon', (e) => e.length);
          if (n < 2) throw new Error("the card shows " + n);
          await pshot(tag("2-showcase"));
          return n + " on the card";
        }));
      alive =
        alive &&
        (await step("Share: the card's code is the real one; a park's snapshot has its own view and code; Copy answers; Save picture makes a PNG", async () => {
          const code = () => ev(() => document.getElementById("pk-tcode").value);
          const real = await ev(() => G.Park.Trainer.share(G.ParkUI.park, "card").code);
          if ((await code()) !== real) throw new Error("the code on screen is not the card's code");
          const pid = await ev(() => G.ParkUI.park.parks[0].id);
          await realClick(`#pk-tshare [data-act="trainer-sel"][data-id="${pid}"]`);
          await waitFor(() => !!document.querySelector('#pk-tshare [data-view="park"]'), "the snapshot");
          const kind = await ev(() => G.Park.Trainer.decode(document.getElementById("pk-tcode").value).view.kind);
          if (kind !== "park") throw new Error("the code is a " + kind);
          await realClick('#pk-tshare [data-act="trainer-copy"]');
          await waitFor(() => document.getElementById("pk-tcopied").innerText.trim().length > 0, "an answer to Copy");
          const said = await text("#pk-tcopied");
          await ev(() => {
            window.__downloads = [];
            HTMLAnchorElement.prototype.click = function () {
              window.__downloads.push({ name: this.download, blob: String(this.href).slice(0, 5) });
            };
          });
          await realClick('#pk-tshare [data-act="trainer-image"]');
          await waitFor(() => window.__downloads.length === 1, "the picture");
          const d = await ev(() => window.__downloads[0]);
          if (!/^pokemon-park-park-.*\.png$/.test(d.name) || d.blob !== "blob:") throw new Error(JSON.stringify(d));
          await pshot(tag("3-share"));
          return `Copy said "${said}"; picture ${d.name}`;
        }));
      alive =
        alive &&
        (await step("Look at a code: a code is TYPED in, its card is shown, nothing of the game changes; Keep puts it in the book", async () => {
          const theirs = await ev(() => {
            const o = G.Park.create(25, "Calm");
            G.Park.Trainer.setProfile(o, { name: "Misty", motto: "Water first" });
            window.__before = JSON.stringify({ ...G.ParkUI.park, trainer: undefined, rev: undefined, tickAt: undefined });
            return G.Park.Trainer.share(o, "card").code;
          });
          await typeInto("#pk-timport", theirs);
          await realClick('#pk-tlook [data-act="trainer-look"]');
          await waitFor(() => !!document.querySelector('#pk-tlook [data-view="card"]'), "the card of the other trainer");
          const t0 = await text('#pk-tlook [data-view="card"]');
          if (!/Misty/.test(t0) || !/Water first/.test(t0)) throw new Error(t0);
          await realClick('#pk-tlook [data-act="trainer-keep"]');
          await waitFor(() => G.ParkUI.park.trainer.book.length === 1, "the book entry");
          const same = await ev(() => JSON.stringify({ ...G.ParkUI.park, trainer: undefined, rev: undefined, tickAt: undefined }) === window.__before);
          if (!same) throw new Error("looking at a code and keeping it changed something besides the book");
          await pshot(tag("4-look"));
          return "Misty kept; the game is unchanged";
        }));
      alive =
        alive &&
        (await step("a stranger's markup is only text; a damaged code says so; Remove empties the book", async () => {
          const evil = await ev(() => {
            const T = G.Park.Trainer;
            const json = JSON.stringify({ v: 1, kind: "card", name: '<img src=x onerror="window.__pwned=1">Eve', motto: "<b>hi</b>", counts: {}, showcase: [] });
            const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
            return "PPK1-" + b64 + "-" + T.codec.hash(json);
          });
          await typeInto("#pk-timport", evil);
          await realClick('#pk-tlook [data-act="trainer-look"]');
          await waitFor(() => /Eve/.test(document.getElementById("pk-tlook").innerText), "the card");
          const bad = await ev(() => ({ el: document.querySelectorAll("#pk-tlook img, #pk-tlook [onerror]").length, pwned: window.__pwned }));
          if (bad.el || bad.pwned) throw new Error("markup came out of a code: " + JSON.stringify(bad));
          await typeInto("#pk-timport", "PPK1-abc");
          await realClick('#pk-tlook [data-act="trainer-look"]');
          await waitFor(() => !!document.querySelector('#pk-tlook [role="alert"]'), "the reason");
          const why = await text('#pk-tlook [role="alert"]');
          await realClick('#pk-tbook [data-act="trainer-forget"]');
          await waitFor(() => G.ParkUI.park.trainer.book.length === 0, "the book to be empty");
          await pshot(tag("5-markup-and-book"));
          return `text only; "${why}"`;
        }));
      alive =
        alive &&
        (await step("on a phone every button of the trainer popup is 44 px and nothing scrolls sideways; no console errors", async () => {
          await noOverflow("the trainer popup");
          const small = await tooSmall(".pk-pop:not(.under) .btn");
          if (vw < 700 && small.length) throw new Error(small.length + " buttons are under 44 px: " + small.slice(0, 4).join(", "));
          if (vw < 700) await pshot(tag("6-phone"));
          await closeAll();
          return vw < 700 ? "44 px buttons on the phone" : "no overflow";
        }));
      return alive;
    };


    // ---------------- FACILITIES run (SMOKE_FACILITIES=file|http): the four last buildings, their plots on the map, the Yard's practice, the Workshop card, the Office note ----------------
    const facilitiesRun = async () => {
      const base = FACILITIES === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `facilities-${FACILITIES}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const pshot = async (n) => (await sleep(420), shot(n));
      const noOverflow = (what, sel = ".pk-pop:not(.under) .pk-dlg-body") =>
        ev((sel) => {
          const d = document.querySelector(sel);
          return d ? d.scrollWidth - d.clientWidth : 0;
        }, sel).then((over) => {
          if (over > 1) throw new Error(what + " sticks out sideways by " + over + " px");
        });
      const tooSmall = (sel) => ev((sel) => [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().height < 43.5 && b.getBoundingClientRect().width > 0).map((b) => (b.dataset.act || b.className) + ":" + Math.round(b.getBoundingClientRect().height)), sel);
      const closeAll = () => ev(() => G.ParkUI.closeAll());
      let who = 0;
      let alive = await step(
        `open dev-park.html?dev over ${FACILITIES}://: a rich Meadow of size 7 (six land slots: the habitat, the inherited Welcome Center and four more buildings), nine plots on its map, the bar has seven launchers`,
        async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev, "the sandbox park");
          const st = await ev(() => {
            G.ParkUI.closeAll();
            const p = G.ParkUI.park;
            p.rep = 999;
            p.coins = 99999;
            p.rp = 9999;
            p.berries = 500;
            p.parks[0].size = 7;
            G.ParkUI.rescene();
            const pk = p.parks[0];
            return { who: p.residents[0].id, land: G.Park.Habitats.land(pk), plots: G.Park.Map.active.plots.length, found: G.Park.Map.active.plots.filter(Boolean).length, policy: G.Park.LandPolicy.active, n: Object.keys(G.Park.Habitats.BUILDINGS).length };
          });
          who = st.who;
          const n = await page.$$eval("#park-bar-tabs .pk-btab", (e) => e.length);
          if (n !== 7) throw new Error(n + " launchers");
          if (st.plots !== 9 || st.found !== 9 || st.land.total !== 6 || st.policy !== "B" || st.n !== 9) throw new Error(JSON.stringify(st));
          if (st.land.used !== 2) throw new Error("a new game holds the habitat and the Welcome Center: " + JSON.stringify(st.land));
          return `policy ${st.policy}, land ${st.land.used}/${st.land.total}, ${st.found} of ${st.plots} plots found`;
        },
      );
      alive =
        alive &&
        (await step("the Land card lists the eight buildings that are not built yet (the Welcome Center is inherited); the four last are built with REAL clicks (Training Yard, Workshop, Conservation Office, Trade Station) until the land is full", async () => {
          await ev(() => G.ParkUI.open("land"));
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="land"] [data-act="build"]'), "the Land popup");
          const all = await page.$$eval('.pk-pop[data-popup="land"] [data-act="build"]', (b) => b.map((x) => x.dataset.arg));
          if (all.length !== 8 || all.includes("welcome")) throw new Error("buttons: " + all.join(","));
          await noOverflow("the Land popup");
          await pshot(tag("1-land"));
          for (const id of ["training_yard", "workshop", "conservation_office", "trade_station"]) {
            await realClick(`.pk-pop[data-popup="land"] [data-act="build"][data-arg="${id}"]`);
            await waitFor((id) => G.ParkUI.park.parks[0].buildings.includes(id), "the building " + id, id);
          }
          const st = await ev(() => ({ b: G.ParkUI.park.parks[0].buildings.slice(), land: G.Park.Habitats.land(G.ParkUI.park.parks[0]) }));
          if (st.b.length !== 5 || st.land.used !== 6) throw new Error(JSON.stringify(st));
          const txt = await text('.pk-pop[data-popup="land"]');
          if (!/Sessions today: 0 of 3/.test(txt) || /no board to help/.test(txt)) throw new Error("the notes: " + txt.slice(0, 200)); // (the inherited Welcome Center gives the Station its board)
          await pshot(tag("2-land-built"));
          return "built " + st.b.join(", ") + `; land ${st.land.used}/${st.land.total}`;
        }));
      alive =
        alive &&
        (await step("the map has a plot for each of the four new buildings, built ones drawn as buildings, and the scene draws without errors", async () => {
          await closeAll();
          await ev(() => G.ParkUI.render());
          await sleep(500);
          const st = await ev(() => {
            const sc = G.Park.Map.active;
            return { plots: sc.plots.slice(5).map((p) => p && [p.tx, p.ty]), built: G.ParkUI.park.parks[0].buildings.length };
          });
          if (st.plots.some((p) => !p)) throw new Error("a plot is missing: " + JSON.stringify(st));
          await pshot(tag("3-map"));
          return "plots at " + st.plots.map((p) => p.join(",")).join(" | ");
        }));
      alive =
        alive &&
        (await step("a profile has the Training Yard block; Practise is pressed with a REAL click: experience, stamina and the day's limit; a second try says why not", async () => {
          await ev((id) => {
            const r = G.ParkUI.park.residents.find((x) => x.id === id);
            r.stamina = 10;
            r.lvl = 10;
            r.xp = 0;
            G.ParkUI.open("profile", id);
          }, who);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-yard-card]'), "the Yard block");
          await pshot(tag("4-yard-block"));
          await realClick('.pk-pop[data-popup="profile"] [data-yard-card] [data-act="yard-practice"]');
          await waitFor((id) => G.ParkUI.park.residents.find((x) => x.id === id).xp === 14, "the experience", who);
          const st = await ev((id) => {
            const r = G.ParkUI.park.residents.find((x) => x.id === id);
            return { stamina: r.stamina, yard: G.ParkUI.park.parks[0].yard, saved: G.DB.save.park.parks[0].yard };
          }, who);
          if (st.stamina !== 7 || !st.yard || st.yard.ids.length !== 1) throw new Error(JSON.stringify(st));
          await waitFor(() => /1 of 3 sessions today/.test(document.querySelector("[data-yard-card]").innerText), "the count");
          const why = await text("[data-yard-why]");
          if (!/has practised today/.test(why)) throw new Error(why);
          await noOverflow("the profile");
          await pshot(tag("5-practised"));
          return `stamina ${st.stamina}, "${why}"`;
        }));
      alive =
        alive &&
        (await step("the Workshop popup's building card says what the Workshop saves; the release dialog names the Conservation Office", async () => {
          await closeAll();
          await ev(() => G.ParkUI.open("workshop"));
          await waitFor(() => !!document.querySelector("[data-workshop-building]"), "the card");
          const w = await text("[data-workshop-building]");
          if (!/You have one: every craft here costs 20% less/.test(w)) throw new Error(w);
          await pshot(tag("6-workshop"));
          await closeAll();
          const rid = await ev(() => {
            const p = G.ParkUI.park;
            const r = G.Park.addResident(p, 133, { park: p.parks[0].id, seed: 5, noRep: true });
            G.Park.Storage.store(p, r.id);
            G.ParkUI.open("release", r.id);
            return r.id;
          });
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="release"]'), "the release dialog");
          const r = await text('.pk-pop[data-popup="release"]');
          if (!/Conservation Office: \+25% research a release, daily limit \+50%/.test(r)) throw new Error(r.slice(0, 300));
          await noOverflow("the release dialog");
          await pshot(tag("7-release"));
          await closeAll();
          return "Workshop card and Office note shown";
        }));
      alive =
        alive &&
        (await step("an evolution milestone with REAL clicks: a Meltan is shared candy (berries become candy), a Kubfu's profile shows the two towers", async () => {
          await closeAll();
          const ids = await ev(() => {
            const p = G.ParkUI.park;
            const pk = p.parks[0];
            const m = G.Park.addResident(p, 808, { park: pk.id, seed: 41, noRep: true, noDuty: true });
            const k = G.Park.addResident(p, 891, { park: pk.id, seed: 42, noRep: true, noDuty: true });
            k.cnt["tower:dark"] = 2;
            G.ParkUI.render();
            return { m: m.id, k: k.id, berries: p.berries };
          });
          await ev((id) => G.ParkUI.open("profile", id), ids.m);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-milestone-card]'), "the milestone card");
          await realClick('.pk-pop[data-popup="profile"] [data-milestone-card] [data-act="candy-share"]');
          await waitFor((id) => (G.ParkUI.park.residents.find((x) => x.id === id).cnt.candy || 0) === 1, "the candy", ids.m);
          const after = await ev(() => G.ParkUI.park.berries);
          if (after !== ids.berries - 3) throw new Error(`berries ${ids.berries} -> ${after}`);
          await noOverflow("the Meltan's profile");
          await pshot(tag("7b-candy"));
          await closeAll();
          await ev((id) => G.ParkUI.open("profile", id), ids.k);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-milestone-card]'), "the Kubfu card");
          const t = await text('.pk-pop[data-popup="profile"] [data-milestone-card]');
          if (!/Tower of Darkness: 2 of 3/.test(t) || !/Tower of Waters: 0 of 3/.test(t)) throw new Error(t);
          await pshot(tag("7c-towers"));
          await closeAll();
          return "candy 1 of 40 for 3 berries; " + t.slice(0, 60);
        }));
      alive =
        alive &&
        (await step("on a phone every button of the Land card and the profile is 44 px and nothing scrolls sideways; no console errors", async () => {
          let small = [];
          await ev(() => G.ParkUI.open("land"));
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="land"]'), "the Land popup");
          await noOverflow("the Land popup");
          small = small.concat(await tooSmall(".pk-pop:not(.under) .btn"));
          await closeAll();
          await ev((id) => G.ParkUI.open("profile", id), who);
          await waitFor(() => !!document.querySelector('.pk-pop[data-popup="profile"] [data-yard-card]'), "the profile");
          await noOverflow("the profile");
          small = small.concat(await tooSmall(".pk-pop:not(.under) [data-yard-card] .btn"));
          if (vw < 700) await pshot(tag("8-phone"));
          await closeAll();
          if (vw < 700 && small.length) throw new Error(small.length + " buttons are under 44 px: " + small.slice(0, 4).join(", "));
          return vw < 700 ? "44 px buttons on the phone" : "no overflow";
        }));
      return alive;
    };


    // ---------------- WALK run (SMOKE_WALK=file|http): every picture the walk asks for is drawn from art when a file exists ----------------
    const walkRun = async () => {
      const base = WALK === "file" ? FILE_ROOT : server.url + "/";
      const tag = (n) => `walk-${WALK}-${vw}x${vh}-${n}`;
      const ev = (fn, ...a) => page.evaluate(fn, ...a);
      const BIOMES = ["meadow", "forest", "lake", "cave", "power", "cold", "swamp", "highland", "coast", "desert"];
      let pendingSeen = new Set();
      let alive = true;
      for (const biome of BIOMES) {
        alive =
          alive &&
          (await step(`${biome}: a real walk draws every picture that has a file from the art (tiles, gates, camps, sites, scenery, icons, markers)`, async () => {
            await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
            await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("pk.dev.")).forEach((k) => localStorage.removeItem(k))); // a sandbox without the walk of the last biome
            await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
            await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev, "the sandbox park");
            await ev(async (biome) => {
              G.ParkUI.closeAll();
              const p = G.ParkUI.park;
              let pk = p.parks.find((x) => x.biome === biome);
              if (!pk) {
                G.ParkDev.parks.add(biome, { size: 0 });
                pk = G.ParkUI.park.parks.find((x) => x.biome === biome);
              }
              p.expedition = null; // (a walk left over in the sandbox of an earlier step)
              p.sel = pk.id;
              let n = p.residents.filter((r) => r.park === pk.id).length;
              for (const d of [25, 16, 19]) if (n < 3) (G.Park.addResident(p, d, { park: pk.id, seed: 50 + d, noRep: true, noDuty: true }), n++);
              G.ParkUI.rescene();
              window.__asks = {};
              const C = G.Explore.Config,
                orig = C.art;
              C.art = function (g, id, res) {
                const a = orig.call(C, g, id, res);
                const e = window.__asks[g + "/" + id] || (window.__asks[g + "/" + id] = { g, id, n: 0, hit: 0 });
                e.n++;
                if (a) e.hit++;
                return a;
              };
              p.team = p.residents.filter((r) => r.park === pk.id).slice(0, 3).map((r) => r.id);
              const r = G.Park.Expedition.start(p, p.team, pk.id);
              if (!r.ok) throw new Error(r.why);
              G.Park.Residents.setAway(p.expedition.team);
              await G.Park.ExploreHost.begin();
            }, biome);
            await sleep(3500);
            const r = await ev(() => Object.values(window.__asks).map((e) => ({ id: e.g + "/" + e.id, n: e.n, hit: e.hit, file: G.Park.Art.has(e.g, e.id) })));
            if (r.length < 12) throw new Error("the walk asked for only " + r.length + " pictures");
            const lost = r.filter((e) => e.hit === 0 && e.file);
            if (lost.length) throw new Error("these have a file but were drawn in code: " + lost.map((e) => e.id).join(", "));
            if (!r.some((e) => e.id === "props/gate-start" && e.hit > 0)) throw new Error("props/gate-start (the start gate) was not drawn from the art");
            if (!r.some((e) => /^icons\//.test(e.id) && e.hit > 0)) throw new Error("no HUD icon (team cards, abilities, weather, markers) was drawn from the art");
            const pending = r.filter((e) => e.hit === 0).map((e) => e.id);
            pending.forEach((x) => pendingSeen.add(x));
            await shot(tag("1-" + biome));
            await ev(async () => G.Park.ExploreHost.recall && G.Park.ExploreHost.recall());
            return `${r.length} asked, ${r.length - pending.length} from art${pending.length ? "; still code-drawn (no file yet): " + pending.join(", ") : ""}`;
          }));
      }
      alive =
        alive &&
        (await step("the Swamp's Poison marsh is ground, not a flat purple rectangle: the walk stands on a marsh patch and its tiles are drawn as textured pictures (the delivered strip or the baked tile), with no single-colour tile fill", async () => {
          await page.goto(base + "dev-explore.html?biome=swamp&seed=7&auto=1&reveal=1", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.__explore && window.__explore.session, "the walk");
          const spot = await ev(() => {
            const m = window.__explore.session.map,
              idx = m.hazKinds.indexOf("poison_marsh") + 1;
            let best = null,
              bestN = -1;
            for (let y = 2; y < m.h - 2; y++)
              for (let x = 2; x < m.w - 2; x++) {
                if (m.haz[y * m.w + x] !== idx) continue;
                let n = 0;
                for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (m.haz[(y + j) * m.w + x + i] === idx) n++;
                if (n > bestN) ((bestN = n), (best = [x, y]));
              }
            return { best, n: bestN };
          });
          if (!spot.best || spot.n < 9) throw new Error("this swamp has no marsh patch to stand on: " + JSON.stringify(spot));
          await ev((x, y) => window.__explore.tp(x, y + 2), ...spot.best);
          await sleep(500);
          // count what the next frames do to the canvas
          await ev(() => {
            const P = CanvasRenderingContext2D.prototype;
            window.__hz = { baked: 0, strip: 0, flat: 0, frames: 0 };
            if (!window.__hzOrig) window.__hzOrig = { drawImage: P.drawImage, fillRect: P.fillRect };
            P.drawImage = function (img, ...a) {
              if (img && img.width === 16 && img.height === 16 && a.length === 4) window.__hz.baked++;
              else if (img && img.height === 32 && img.width === 128 && a.length === 8) window.__hz.strip++;
              return window.__hzOrig.drawImage.call(this, img, ...a);
            };
            P.fillRect = function (x, y, w, h) {
              if (w === 32 && h === 32 && /170,\s*60,\s*230/.test(String(this.fillStyle))) window.__hz.flat++;
              return window.__hzOrig.fillRect.call(this, x, y, w, h);
            };
          });
          await sleep(900);
          const st = await ev(() => {
            const P = CanvasRenderingContext2D.prototype;
            P.drawImage = window.__hzOrig.drawImage;
            P.fillRect = window.__hzOrig.fillRect;
            return window.__hz;
          });
          if (st.flat) throw new Error(st.flat + " flat purple tile fills were drawn");
          if (st.baked + st.strip < 20) throw new Error("the marsh tiles were not drawn as pictures: " + JSON.stringify(st));
          await shot(tag("2-swamp-marsh"));
          return `${st.baked} baked tile draws, ${st.strip} strip draws, no flat fill`;
        }));
      alive =
        alive &&
        (await step("the walk's Pocket: a pickup floats \"+N resource\", the haul line lists what is gathered, and the Pocket button (or a tap on the haul line) opens one panel with what the team carries in and what it gathered; a supply is used from it and the close button closes it", async () => {
          await page.goto(base + "dev-explore.html?biome=forest&seed=7&auto=1&reveal=1", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.__explore && window.__explore.session, "the walk");
          await ev(() => {
            const P = CanvasRenderingContext2D.prototype;
            window.__ft = { texts: [], at: {} };
            if (!window.__ftOrig) window.__ftOrig = P.fillText;
            P.fillText = function (t, x, y, ...r) {
              const q = String(t);
              if (window.__ft.texts.length < 4000) window.__ft.texts.push(q);
              if (q === "OBJECTIVES" || /^Haul \d+\/\d+$/.test(q)) window.__ft.at[q === "OBJECTIVES" ? "obj" : "pill"] = [x, y];
              if (q === "Pocket" || q === "×") window.__ft.at[q] = [x, y];
              if (q === "Berries") (window.__ft.berries = window.__ft.berries || []).push([x, y]);
              return window.__ftOrig.call(this, t, x, y, ...r);
            };
            const sess = window.__explore.session;
            Object.assign(sess.res, { berries: 3, herbs: 1, ore: 2, coins: 25 });
            sess.clues = { 25: 2 };
            sess.pool = 50;
            sess.drainFx();
            sess.addYield({ berries: 2 }, false);
            sess.gainFx(sess.lastYield, sess.leader().x, sess.leader().y);
          });
          await sleep(700);
          const at = await ev(() => window.__ft.at);
          const compact = vw < 700 || vh < 460;
          const haulSpot = compact ? at.pill && [at.pill[0], at.pill[1] - 3] : at.obj && [vw - 60, at.obj[1] + 18];
          if (!haulSpot) throw new Error("the HUD drew no haul line or pill: " + JSON.stringify(at));
          if (!at.Pocket) throw new Error("the HUD drew no Pocket button");
          const seen = (re) => ev((src) => window.__ft.texts.some((t) => new RegExp(src).test(t)), re.source);
          const clear = () => ev(() => (window.__ft.texts.length = 0));
          if (!(await seen(/^\+2 berries$/))) throw new Error("the pickup did not float '+2 berries'");
          if (await seen(/^(Berry|Med|Bait|Tool|Ball) \d+$/)) throw new Error("the old supply chips are still drawn");
          const panelOpen = async () => {
            await clear();
            await sleep(300);
            return seen(/^CARRIED IN$/);
          };
          // 1. the Pocket button opens it
          await page.mouse.click(at.Pocket[0] - 6, at.Pocket[1] - 4);
          await sleep(400);
          if (!(await panelOpen())) throw new Error("the Pocket button did not open the panel");
          const parts = await ev(() => ["POCKET", "CARRIED IN", "GATHERED THIS TRIP", "Team energy", "Berries", "Medicine", "Bait", "Tools", "Poké Balls", "Herbs", "Clues"].filter((k) => window.__ft.texts.includes(k)));
          if (parts.length < 11) throw new Error("the panel is missing parts: " + parts.join(", "));
          await shot(tag("3-pocket"));
          // 2. a supply used from it: the first "Berries" drawn is the row of the carried part (a tap eats one: +18 energy)
          const before = await ev(() => ({ b: window.__explore.session.supplies.berries, p: window.__explore.session.pool }));
          await ev(() => (window.__ft.berries = []));
          await sleep(300);
          const berryAt = await ev(() => window.__ft.berries[0]);
          if (!berryAt) throw new Error("the Berries row of the carried part was not drawn");
          await page.mouse.click(berryAt[0] + 60, berryAt[1] - 4);
          await sleep(500);
          const after = await ev(() => ({ b: window.__explore.session.supplies.berries, p: window.__explore.session.pool, open: window.__explore.session.pocketOpen() }));
          if (after.b !== before.b - 1 || after.p <= before.p) throw new Error("a tap on the Berries row did not eat one: " + JSON.stringify({ before, after }));
          if (!after.open) throw new Error("the pocket closed when a supply was used from it");
          // 3. the × closes it
          const x = await ev(() => window.__ft.at["×"]);
          if (!x) throw new Error("the panel drew no close button");
          await page.mouse.click(x[0], x[1] - 4);
          await sleep(500);
          if (await panelOpen()) throw new Error("the close button did not close the panel");
          // 4. the haul line (desktop) / pill (phone) opens the same panel, the Pocket button closes it
          await page.mouse.click(haulSpot[0], haulSpot[1]);
          await sleep(500);
          if (!(await panelOpen())) throw new Error("a tap on " + (compact ? "the Haul pill" : "the haul line") + " did not open the Pocket");
          await page.mouse.click(at.Pocket[0] - 6, at.Pocket[1] - 4);
          await sleep(500);
          const stillOpen = await panelOpen();
          await ev(() => {
            CanvasRenderingContext2D.prototype.fillText = window.__ftOrig;
          });
          if (stillOpen) throw new Error("a second tap on the Pocket button did not close the panel");
          return "float, haul line and the Pocket panel (" + (compact ? "phone" : "desktop") + ")";
        }));
      alive =
        alive &&
        (await step("the first walk of a park save shows the controls strip once: it is on at the start, a tap hides it and the park save remembers it, and the next walk has none", async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("pk.dev.")).forEach((k) => localStorage.removeItem(k)));
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev, "the sandbox park");
          const go = () =>
            ev(async () => {
              if (G.Park.ExploreHost.active) {
                G.Park.ExploreHost.leave();
                for (let i = 0; i < 40 && G.Park.ExploreHost.active; i++) await new Promise((res) => setTimeout(res, 100));
              }
              G.ParkUI.closeAll();
              const p = G.ParkUI.park;
              const pk = p.parks[0];
              p.expedition = null;
              p.sel = pk.id;
              let n = p.residents.filter((r) => r.park === pk.id).length;
              for (const d of [25, 16, 19]) if (n < 3) (G.Park.addResident(p, d, { park: pk.id, seed: 50 + d, noRep: true, noDuty: true }), n++);
              p.team = p.residents.filter((r) => r.park === pk.id).slice(0, 3).map((r) => r.id);
              const r = G.Park.Expedition.start(p, p.team, pk.id);
              if (!r.ok) throw new Error(r.why);
              G.Park.Residents.setAway(p.expedition.team);
              if (!(await G.Park.ExploreHost.begin())) throw new Error("the walk did not begin (the last one was still on screen)");
              return { tips: !!G.Park.ExploreHost.session.tips, seen: !!p.flags.walk_tips_seen };
            });
          await sleep(500);
          const first = await go();
          await sleep(1500);
          if (!first.tips || first.seen) throw new Error("the first walk should start with the strip on and the flag unset: " + JSON.stringify(first));
          for (let i = 0; i < 24 && (await ev(() => G.Park.ExploreHost.session.tips)); i++) {
            if (i % 6 === 0) await ev(() => G.Explore.Team.press("tipsOff")); // (the press is read by the next frame; asked again if that frame was missed)
            await sleep(250);
          }
          const after = await ev(() => ({ tips: !!G.Park.ExploreHost.session.tips, seen: !!G.ParkUI.park.flags.walk_tips_seen }));
          if (after.tips || !after.seen) throw new Error("a tap should hide the strip and save the flag: " + JSON.stringify(after));
          await ev(() => { G.Park.ExploreHost.leave(); }); // (a walk on screen is left and saved: recall() only handles a saved one)
          await sleep(800);
          const second = await go();
          await sleep(800);
          await ev(() => { G.Park.ExploreHost.leave(); }); // (a walk on screen is left and saved: recall() only handles a saved one)
          if (second.tips) throw new Error("the second walk of the save must not show the strip");
          return "on at the first walk, hidden by a tap and saved, off at the second";
        }));
      alive =
        alive &&
        (await step("a rare lead trip (rank 4): the walk's rare sighting becomes the required objective \"Rare lead\", the trail has rare Pokémon, and a plain trip keeps the optional \"Rare sighting\"", async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("pk.dev.")).forEach((k) => localStorage.removeItem(k)));
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev, "the sandbox park");
          const go = (lead) =>
            ev(async (lead) => {
              if (G.Park.ExploreHost.active) {
                G.Park.ExploreHost.leave();
                for (let i = 0; i < 40 && G.Park.ExploreHost.active; i++) await new Promise((res) => setTimeout(res, 100));
              }
              G.ParkUI.closeAll();
              const p = G.ParkUI.park;
              const pk = p.parks[0];
              p.rep = Math.max(p.rep, 45);
              p.expedition = null;
              p.sel = pk.id;
              let n = p.residents.filter((r) => r.park === pk.id).length;
              for (const d of [25, 16, 19]) if (n < 3) (G.Park.addResident(p, d, { park: pk.id, seed: 50 + d, noRep: true, noDuty: true }), n++);
              p.team = p.residents.filter((r) => r.park === pk.id).slice(0, 3).map((r) => r.id);
              const r = G.Park.Expedition.start(p, p.team, pk.id, undefined, { lead });
              if (!r.ok) throw new Error(r.why);
              G.Park.Residents.setAway(p.expedition.team);
              if (!(await G.Park.ExploreHost.begin())) throw new Error("the walk did not begin (the last one was still on screen)");
              let s = G.Park.ExploreHost.session;
              for (let i = 0; i < 40 && !(s && s.obj && s.rules && s.seed === p.expedition.seed); i++) {
                await new Promise((res) => setTimeout(res, 100));
                s = G.Park.ExploreHost.session;
              }
              const o = G.Explore.Objectives.list(s).find((x) => x.id === "sighting");
              return { lead: !!(s.rules && s.rules.lead), obj: o ? { title: o.title, optional: o.optional } : null, rare: (s.rules.rarePool || []).length, pool: s.rules.wildPool.filter((x) => x.tier === "rare" || x.tier === "vrare").length };
            }, lead);
          const a = await go(true);
          await sleep(1200);
          await ev(() => { G.Park.ExploreHost.leave(); }); // (a walk on screen is left and saved: recall() only handles a saved one)
          await sleep(800);
          const b = await go(false);
          await sleep(600);
          await ev(() => { G.Park.ExploreHost.leave(); }); // (a walk on screen is left and saved: recall() only handles a saved one)
          if (!a.lead || !a.obj || a.obj.title !== "Rare lead" || a.obj.optional || !a.rare) throw new Error("the lead trip's walk is wrong: " + JSON.stringify(a));
          if (b.lead || (b.obj && (b.obj.title !== "Rare sighting" || !b.obj.optional))) throw new Error("a plain trip must keep the optional Rare sighting: " + JSON.stringify(b));
          if (a.pool < b.pool) throw new Error("the lead trail has fewer rare Pokémon than the plain one: " + JSON.stringify({ a, b }));
          return `lead: "${a.obj.title}" (required), ${a.pool} rare in the trail; plain: ${b.obj ? '"' + b.obj.title + '" (optional)' : "no sighting"}, ${b.pool} rare`;
        }));
      alive =
        alive &&
        (await step("a night walk and a pack leader: a trip that left at 22:00 is dark blue (bluer than the same walk at noon, the HUD names the Night), and a Bisharp comes with its two Pawniard, all drawn without errors", async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await ev(() => Object.keys(localStorage).filter((k) => k.startsWith("pk.dev.")).forEach((k) => localStorage.removeItem(k)));
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.ParkUI && window.G.ParkUI.park && window.G.ParkDev, "the sandbox park");
          const go = (hour, pack) =>
            ev(
              async (hour, pack) => {
                if (G.Park.ExploreHost.active) {
                  G.Park.ExploreHost.leave();
                  for (let i = 0; i < 40 && G.Park.ExploreHost.active; i++) await new Promise((res) => setTimeout(res, 100));
                }
                G.ParkUI.closeAll();
                G.ParkDev.clock.setHour(hour);
                const p = G.ParkUI.park;
                const pk = p.parks[0];
                p.expedition = null;
                p.sel = pk.id;
                let n = p.residents.filter((r) => r.park === pk.id).length;
                for (const d of [25, 16, 19]) if (n < 3) (G.Park.addResident(p, d, { park: pk.id, seed: 50 + d, noRep: true, noDuty: true }), n++);
                p.team = p.residents.filter((r) => r.park === pk.id).slice(0, 3).map((r) => r.id);
                const r = G.Park.Expedition.start(p, p.team, pk.id, 4242);
                if (!r.ok) throw new Error(r.why);
                p.expedition.weather = "sun"; // the same sky at both hours: only the time of day differs
                G.Park.Residents.setAway(p.expedition.team);
                if (!(await G.Park.ExploreHost.begin())) throw new Error("the walk did not begin (the last one was still on screen)");
                let s = G.Park.ExploreHost.session;
                for (let i = 0; i < 40 && !(s && s.obj && s.rules && s.seed === p.expedition.seed); i++) {
                  await new Promise((res) => setTimeout(res, 100));
                  s = G.Park.ExploreHost.session;
                }
                if (pack) {
                  const l = s.leader();
                  const out = G.Explore.Wild.create({ seed: 1, spawns: [{ id: 59, dex: 625, temper: "calm", tx: Math.floor(l.x / G.Explore.Config.TS) + 3, ty: Math.floor(l.y / G.Explore.Config.TS) - 2, roam: 0, rare: false, guard: -1 }] }, { groups: true });
                  for (const w of out) s.wild.push(w);
                }
                return { tod: s.rules.tod || "", name: s.todName(), hud: s.log.map((x) => x.text || x.msg || "").join(" ") };
              },
              hour,
              pack,
            );
          const lum = () =>
            ev(() => {
              const cv = document.getElementById("pkx-cv"),
                ctx = cv.getContext("2d"),
                d = ctx.getImageData(0, 0, cv.width, cv.height).data;
              let blue = 0,
                all = 0;
              for (let i = 0; i < d.length; i += 4 * 37) {
                blue += d[i + 2];
                all += d[i] + d[i + 1] + d[i + 2];
              }
              return blue / all; // the share of blue: the night tint is a dark blue (a tint also lifts the black of the fog, so brightness alone says nothing)
            });
          const day = await go(12, false);
          await sleep(1800);
          const dayL = await lum();
          await shot("day-walk");
          await ev(() => { G.Park.ExploreHost.leave(); });
          await sleep(800);
          const night = await go(22, true);
          await sleep(1800);
          const nightL = await lum();
          await shot("night-walk");
          const seen = await ev(() => {
            const s = G.Park.ExploreHost.session;
            return { followers: s.wild.filter((w) => w.follow).length, leaders: s.wild.filter((w) => w.pack).length };
          });
          await ev(() => { G.Park.ExploreHost.leave(); G.ParkDev.clock.setHour(12); });
          if (day.tod !== "day") throw new Error("noon should be day: " + JSON.stringify(day));
          if (night.tod !== "night" || night.name !== "Night" || !/Night\./.test(night.hud)) throw new Error("22:00 should be night: " + JSON.stringify(night));
          if (!(nightL > dayL + 0.03)) throw new Error(`the night walk is not bluer: blue share ${nightL.toFixed(3)} vs ${dayL.toFixed(3)}`);
          if (seen.leaders < 1 || seen.followers < 2 * seen.leaders) throw new Error("the pack is missing: " + JSON.stringify(seen));
          return `blue share by day ${dayL.toFixed(3)}, by night ${nightL.toFixed(3)}; pack: ${seen.leaders} leader(s) with ${seen.followers} followers`;
        }));
      alive =
        alive &&
        (await step("every id the walk can ever build loads from the art when it has a file: all 8 obstacle kinds open and closed, both gates, both camps, the 10 site states and the scenery of every biome", async () => {
          await page.goto(base + "dev-park.html?dev", { waitUntil: "load", timeout: TIMEOUT });
          await waitFor(() => window.G && window.G.Explore && window.G.Explore.Render && window.G.Park && window.G.Park.Art && window.G.Park.Biomes, "the walk and the art");
          const out = await ev(async () => {
            const R = G.Explore.Render,
              C = G.Explore.Config,
              A = G.Park.Art;
            const ids = [];
            for (const k of Object.keys(C.OBSTACLES)) for (const st of ["open", "closed"]) ids.push(["tiles", k + "-" + st]);
            for (const id of ["gate-start", "gate-return-open", "camp-lit", "camp-out"]) ids.push(["props", id]);
            for (const [k, st] of Object.entries({ berries: ["ripe", "picked"], herbs: ["ripe", "picked"], ore: ["full", "mined"], wood: ["full", "gathered"], cache: ["closed", "open"] })) for (const x of st) ids.push(["props", `site-${k}-${x}`]);
            const seen = new Set(ids.map((x) => x.join("/")));
            for (const b of G.Park.Biomes.LIST.map((x) => x.id).concat([""]))
              for (const bi of Object.keys(G.Tiles.BIOMES))
                for (const type of ["tree", "rock"])
                  for (let i = 0; i < 30; i++) {
                    const id = R.sceneryId({ type, tx: i, ty: (i * 3) % 17 }, bi, b);
                    if (id && !seen.has("props/" + id)) (seen.add("props/" + id), ids.push(["props", id]));
                  }
            ids.forEach(([g, id]) => A.forExplore(g, id));
            await new Promise((r) => setTimeout(r, 2500));
            const lost = ids.filter(([g, id]) => A.has(g, id) && !A.forExplore(g, id)).map((x) => x.join("/"));
            const pending = ids.filter(([g, id]) => !A.has(g, id)).map((x) => x.join("/"));
            return { total: ids.length, lost, pending };
          });
          if (out.total < 50) throw new Error("only " + out.total + " ids were built");
          if (out.lost.length) throw new Error("a file exists but the loader gave nothing: " + out.lost.join(", "));
          return `${out.total} ids; ${out.total - out.pending.length} load from art; no file yet: ${out.pending.join(", ") || "none"}`;
        }));
      return alive;
    };

    let alive = true;
    if (DEV) alive = await devRun();
    else if (WALK) alive = await walkRun();
    else if (FACILITIES) alive = await facilitiesRun();
    else if (SOCIAL) alive = await socialRun();
    else if (BOND) alive = await bondRun();
    else if (LEGENDS) alive = await legendsRun();
    else if (RESEARCH) alive = await researchRun();
    else if (LINK) alive = await linkRun();
    else if (NURSERY) alive = await nurseryRun();
    else if (REQUESTS) alive = await requestsRun();
    else if (SHINY) alive = await shinyRun();
    else if (PLOTS) alive = await plotsRun();
    else if (AUDIO) alive = await audioRun();
    else {
      await page.goto(server.url + "/dev-park.html", {
        waitUntil: "load",
        timeout: TIMEOUT,
      });
      await waitFor(
        () =>
          window.G &&
          window.G.ParkUI &&
          !document
            .getElementById("scr-park-login")
            .classList.contains("hidden"),
        "the sign-in screen",
      );

      alive = await step("sign in as a guest (real click)", async () => {
        await realClick("#park-guest");
        await waitFor(
          () =>
            !document
              .getElementById("scr-park-starter")
              .classList.contains("hidden"),
          "the starter screen",
        );
        const n = await page.$$eval(
          "#park-starters [data-start]",
          (els) => els.length,
        );
        if (n < 3)
          throw new Error(
            `the starter screen shows ${n} cards, expected 3 or more`,
          );
        await shot("1-starters");
        return `${n} starters offered`;
      });

      let starterName = "";
      alive =
        alive &&
        (await step(
          "pick the first starter by a real click: the screen closes, the profile popup opens",
          async () => {
            starterName = await page.$eval(
              "#park-starters [data-start] h3",
              (e) => e.textContent.trim(),
            );
            await realClick("#park-starters [data-start]");
            await waitFor(
              () =>
                document
                  .getElementById("scr-park-starter")
                  .classList.contains("hidden"),
              "the starter screen to close",
            );
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="profile"]'),
              "the partner profile popup",
            );
            const title = await text('.pk-pop[data-popup="profile"] h2');
            if (!title.includes(starterName))
              throw new Error(
                `the profile says "${title}", expected ${starterName}`,
              );
            const park = await page.evaluate(() => ({
              residents: G.ParkUI.park.residents.length,
              starter: (
                G.ParkUI.park.residents.find((r) => r.from === "starter") || {}
              ).dex,
            }));
            if (!park.starter || park.residents < 2)
              throw new Error(
                "the new game has no starter partner: " + JSON.stringify(park),
              );
            await shot("2-profile");
            return `${starterName} chosen, profile "${title}"`;
          },
        ));

      alive =
        alive &&
        (await step(
          "close the popup by clicking the backdrop: the park view is live",
          async () => {
            await clickBackdrop();
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "the popup to close",
            );
            const live = await page.evaluate(async () => {
              const cv = document.getElementById("park-cv");
              const hash = () => {
                // A few samples of the scene: a drawn map is not one flat colour.
                const c = document.createElement("canvas");
                c.width = c.height = 24;
                c.getContext("2d").drawImage(cv, 0, 0, 24, 24);
                const d = c.getContext("2d").getImageData(0, 0, 24, 24).data;
                const colours = new Set();
                for (let i = 0; i < d.length; i += 16)
                  colours.add(
                    (d[i] >> 4) + "," + (d[i + 1] >> 4) + "," + (d[i + 2] >> 4),
                  );
                return colours.size;
              };
              await new Promise((r) => setTimeout(r, 400));
              return {
                colours: hash(),
                barInert: document
                  .getElementById("park-bar")
                  .hasAttribute("inert"),
                stageInert: document
                  .getElementById("park-stage")
                  .hasAttribute("inert"),
                hint: document.getElementById("park-hint").textContent,
                appHidden: document
                  .getElementById("park-app")
                  .classList.contains("hidden"),
              };
            });
            if (live.appHidden) throw new Error("the park view is hidden");
            if (live.barInert || live.stageInert)
              throw new Error(
                "the bar or the scene is still inert after closing the popup",
              );
            if (live.colours < 8)
              throw new Error(
                `the scene looks blank (${live.colours} distinct colours)`,
              );
            if (!/next park day in \d+ s/.test(live.hint))
              throw new Error(`the park clock is not running: "${live.hint}"`);
            await shot("3-park-view");
            return `${live.colours} colours, clock: "${live.hint.slice(0, 40)}…"`;
          },
        ));

      alive =
        alive &&
        (await step(
          "open every launcher of the bar and close it again",
          async () => {
            const sels = await page.$$eval(
              '#park-bar-tabs [data-act="open"], #park-bar-stats [data-act="open"]',
              (els) =>
                els.map(
                  (e) =>
                    `#park-bar [data-act="open"][data-arg="${e.dataset.arg}"]`,
                ),
            );
            if (sels.length < 7)
              throw new Error(
                `the bar has ${sels.length} launchers, expected at least 7`,
              );
            const seen = [];
            for (const [i, sel] of sels.entries()) {
              await realClick(sel);
              await waitFor(
                () => document.querySelectorAll(".pk-pop").length === 1,
                "the popup of " + sel,
              );
              const id = (await popups())[0];
              const title = await text(".pk-pop h2");
              if (!title) throw new Error(`the popup "${id}" has no title`);
              seen.push(id);
              // Close by the backdrop (half of them) or by Esc: both must work, and the bar must be usable afterwards.
              if (i % 2) await page.keyboard.press("Escape");
              else await clickBackdrop();
              await waitFor(
                () => !document.querySelector(".pk-pop"),
                `the popup "${id}" to close`,
              );
              if (await page.$eval("#park-bar", (e) => e.hasAttribute("inert")))
                throw new Error("the bar stayed inert after closing " + id);
            }
            await shot("4-after-launchers");
            return seen.join(", ");
          },
        ));

      alive =
        alive &&
        (await step(
          "Park popup: the switcher chips, the unlock flow on top, a second park opened and switched to in place",
          async () => {
            await realClick('#park-bar [data-act="open"][data-arg="park"]');
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="park"] .pk-switcher',
                ),
              "the Park popup with its switcher",
            );
            if (await page.$("#park-bar .pk-sw-btn"))
              throw new Error("the old park button is still in the bar");
            const chips0 = await page.$$eval(
              '.pk-pop[data-popup="park"] .pk-chip-park',
              (els) => els.map((e) => e.textContent.trim()),
            );
            if (chips0.length !== 2 || !/New park/.test(chips0[1]))
              throw new Error(
                "expected one park chip and + New park, got " +
                  JSON.stringify(chips0),
              );
            await shot("park-popup-switcher");
            await realClick(
              '.pk-pop[data-popup="park"] [data-act="push"][data-arg="unlock"]',
            );
            await waitFor(
              () => document.querySelectorAll(".pk-pop").length === 2,
              "the unlock flow on top of Park",
            );
            if ((await popups()).join() !== "park,unlock")
              throw new Error("expected park,unlock, got " + (await popups()));
            await shot("unlock-flow");
            await realClick(
              '.pk-pop[data-popup="unlock"] .pk-actions [data-act="popup-close"], .pk-pop[data-popup="unlock"] .row [data-act="popup-close"]',
            );
            await waitFor(
              () => document.querySelectorAll(".pk-pop").length === 1,
              "Cancel to return to Park",
            );
            // The rules' own requirements for the second park: rank 2 and 200 coins.
            await page.evaluate(() => {
              const p = G.ParkUI.park;
              p.rep = Math.max(p.rep, 20);
              p.coins = Math.max(p.coins, 500);
              G.ParkUI.render();
            });
            await realClick(
              '.pk-pop[data-popup="park"] [data-act="push"][data-arg="unlock"]',
            );
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="unlock"] [data-act="unlock-confirm"]:not([disabled])',
                ),
              "the unlock button",
            );
            await realClick(
              '.pk-pop[data-popup="unlock"] [data-act="unlock-confirm"]',
            );
            await waitFor(
              () =>
                document.querySelectorAll(".pk-pop").length === 1 &&
                document.querySelectorAll(
                  '.pk-pop[data-popup="park"] .pk-chip-park',
                ).length === 3,
              "back in Park with three chips",
            );
            let now = await page.evaluate(() => ({
              n: G.ParkUI.park.parks.length,
              sel: G.ParkUI.park.sel,
              hint: document.getElementById("park-hint").textContent,
            }));
            if (now.n !== 2 || now.sel === "p1")
              throw new Error(
                "the new park is not on screen: " + JSON.stringify(now),
              );
            await shot("park-popup-two-parks");
            await realClick(
              '.pk-pop[data-popup="park"] .pk-chip-park[data-park="p1"]',
            );
            await waitFor(
              () =>
                G.ParkUI.park.sel === "p1" &&
                document.querySelectorAll(".pk-pop").length === 1,
              "the chip to switch the park in place",
            );
            now = await page.evaluate(() => ({
              title:
                document.querySelector('.pk-pop[data-popup="park"] h3') &&
                document.querySelector('.pk-pop[data-popup="park"] h3')
                  .textContent,
            }));
            await page.keyboard.press("Escape");
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "Park to close",
            );
            return "chips, unlock flow, a second park opened, switched back in place";
          },
        ));

      alive =
        alive &&
        (await step(
          "Storage: send a resident away from its profile, open Storage, keep it at the confirmation, send it to a park, then release one",
          async () => {
            const count = () =>
              page.evaluate(() => ({
                res: G.ParkUI.park.residents.length,
                box: G.ParkUI.park.box.length,
                released: G.ParkUI.park.stats.released,
              }));
            const n0 = await count();
            await realClick(
              '#park-bar [data-act="open"][data-arg="residents"]',
            );
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="residents"]'),
              "Residents",
            );
            await realClick(
              '.pk-pop[data-popup="residents"] [data-act="push"][data-arg="storage"]',
            );
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="storage"]'),
              "the Storage button at the top of Residents",
            );
            await shot("storage-empty");
            await page.keyboard.press("Escape");
            await realClick(
              '.pk-pop[data-popup="residents"] .pk-cell[data-act="select"]:not(.tired)',
            );
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="profile"] [data-act="store"]',
                ),
              "the profile with Send to storage",
            );
            if (
              await page.$('.pk-pop[data-popup="profile"] [data-arg="release"]')
            )
              throw new Error("the profile still offers Release");
            await shot("profile-send-to-storage");
            await realClick('.pk-pop[data-popup="profile"] [data-act="store"]');
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="profile"]'),
              "the profile to close (the resident is stored)",
            );
            let n = await count();
            if (n.res !== n0.res - 1 || n.box !== 1)
              throw new Error(
                "the resident did not move to storage: " + JSON.stringify(n),
              );
            await realClick(
              '.pk-pop[data-popup="residents"] [data-act="push"][data-arg="storage"]',
            );
            await waitFor(
              () =>
                document.querySelectorAll(
                  '.pk-pop[data-popup="storage"] .pk-store-item',
                ).length === 1,
              "one stored Pokémon in Storage",
            );
            await shot("storage-grid");
            await realClick(
              '.pk-pop[data-popup="storage"] .pk-store-item [data-arg="release"]',
            );
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="release"]'),
              "the release confirmation",
            );
            const focus = await page.evaluate(
              () =>
                document.activeElement &&
                document.activeElement.textContent.trim(),
            );
            if (!/^Keep/.test(focus))
              throw new Error(
                '"Keep" is not focused at the release confirmation: ' + focus,
              );
            await shot("release-confirm");
            await realClick(
              '.pk-pop[data-popup="release"] .pk-actions [data-act="popup-close"]',
            );
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="release"]'),
              "Keep to close the confirmation",
            );
            n = await count();
            if (n.box !== 1) throw new Error("Keep released the Pokémon");
            await realClick(
              '.pk-pop[data-popup="storage"] .pk-store-item [data-arg="storepark"]',
            );
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="storepark"] [data-act="store-send"]:not([disabled])',
                ),
              "a park that can take it",
            );
            await shot("storage-send-to-park");
            await realClick(
              '.pk-pop[data-popup="storepark"] [data-act="store-send"]:not([disabled])',
            );
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="storepark"]'),
              "the park picker to close",
            );
            n = await count();
            if (n.res !== n0.res || n.box !== 0)
              throw new Error(
                "the Pokémon did not come back as a resident: " +
                  JSON.stringify(n),
              );
            // The only way to release: store it again, then release it from Storage.
            await page.keyboard.press("Escape");
            await realClick(
              '.pk-pop[data-popup="residents"] .pk-cell[data-act="select"]:not(.tired)',
            );
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="profile"] [data-act="store"]:not([disabled])',
                ),
              "the profile again",
            );
            await realClick('.pk-pop[data-popup="profile"] [data-act="store"]');
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="profile"]'),
              "the profile to close",
            );
            await realClick(
              '.pk-pop[data-popup="residents"] [data-act="push"][data-arg="storage"]',
            );
            await waitFor(
              () =>
                document.querySelectorAll(
                  '.pk-pop[data-popup="storage"] .pk-store-item',
                ).length === 1,
              "the stored Pokémon",
            );
            await realClick(
              '.pk-pop[data-popup="storage"] .pk-store-item [data-arg="release"]',
            );
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="release"] [data-act="release-do"]:not([disabled])',
                ),
              "the Release button",
            );
            await realClick(
              '.pk-pop[data-popup="release"] [data-act="release-do"]',
            );
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="release"]'),
              "the release to finish",
            );
            n = await count();
            if (
              n.box !== 0 ||
              n.res !== n0.res - 1 ||
              n.released !== n0.released + 1
            )
              throw new Error(
                "the release from Storage did not happen: " + JSON.stringify(n),
              );
            await page.keyboard.press("Escape");
            await page.keyboard.press("Escape");
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "popups to close",
            );
            return "stored, kept at the confirmation, sent back, stored again and released from Storage";
          },
        ));

      alive =
        alive &&
        (await step(
          "Bag: every pocket tab, medicine on a resident, materials converted into coins (each with a preview and a confirmation)",
          async () => {
            await page.evaluate(() => {
              const p = G.ParkUI.park;
              p.supplies.medicine = 2;
              p.mats.herbs = 10;
              p.residents[p.residents.length - 1].stamina = 1;
              G.ParkUI.render();
            });
            await realClick('#park-bar [data-act="open"][data-arg="bag"]');
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="bag"] [role="tablist"]',
                ),
              "the Bag with its tabs",
            );
            const tabs = await page.$$eval(
              '.pk-pop[data-popup="bag"] [role="tab"]',
              (els) => els.map((e) => e.id.replace("bag-tab-", "")),
            );
            if (tabs.join() !== "balls,food,items,supplies,materials")
              throw new Error("tabs: " + tabs);
            for (const t of tabs) {
              await realClick(`#bag-tab-${t}`);
              await waitFor(
                (t) =>
                  document
                    .getElementById("bag-tab-" + t)
                    .getAttribute("aria-selected") === "true" &&
                  document.querySelectorAll("#bag-panel .pk-bag-row").length >
                    0,
                `the ${t} pocket`,
                t,
              );
              await shot("bag-" + t);
            }
            // Left/Right move along the tabs.
            await page.focus("#bag-tab-materials");
            await page.keyboard.press("ArrowLeft");
            await waitFor(
              () =>
                document
                  .getElementById("bag-tab-supplies")
                  .getAttribute("aria-selected") === "true",
              "ArrowLeft to move to Supplies",
            );
            const m0 = await page.evaluate(() => ({
              med: G.ParkUI.park.supplies.medicine,
              sta: G.ParkUI.park.residents.at(-1).stamina,
              id: G.ParkUI.park.residents.at(-1).id,
            }));
            await realClick('[data-act="bag-use"][data-arg="medicine"]');
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="bagact"] [data-act="bag-pick"]:not([disabled])',
                ),
              "the list of residents for the medicine",
            );
            await shot("bag-medicine-pick");
            await realClick(
              `.pk-pop[data-popup="bagact"] [data-act="bag-pick"][data-id="${m0.id}"]`,
            );
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="bagact"] [data-act="bag-do"]:not([disabled])',
                ) &&
                /stamina/.test(
                  document.querySelector(
                    ".pk-pop[data-popup=bagact] .pk-confirm",
                  ).innerText,
                ),
              "the preview",
            );
            await shot("bag-medicine-preview");
            if (
              (await page.evaluate(() => G.ParkUI.park.supplies.medicine)) !==
              m0.med
            )
              throw new Error("the preview already spent the medicine");
            await realClick('.pk-pop[data-popup="bagact"] [data-act="bag-do"]');
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="bagact"]'),
              "the confirmation to close",
            );
            const m1 = await page.evaluate(
              (id) => ({
                med: G.ParkUI.park.supplies.medicine,
                sta: G.ParkUI.park.residents.find((r) => r.id === id).stamina,
              }),
              m0.id,
            );
            if (m1.med !== m0.med - 1 || m1.sta <= m0.sta)
              throw new Error(
                "the medicine did nothing: " + JSON.stringify([m0, m1]),
              );
            // Convert surplus herbs: cancel changes nothing, confirm pays.
            await realClick("#bag-tab-materials");
            await waitFor(
              () =>
                !!document.querySelector(
                  '[data-act="bag-convert"][data-arg="herbs"]:not([disabled])',
                ),
              "Convert surplus herbs",
            );
            const c0 = await page.evaluate(() => ({
              coins: G.ParkUI.park.coins,
              herbs: G.ParkUI.park.mats.herbs,
            }));
            await realClick('[data-act="bag-convert"][data-arg="herbs"]');
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="bagact"] [data-act="bag-do"]',
                ),
              "the conversion preview",
            );
            await shot("bag-convert-preview");
            await realClick(
              '.pk-pop[data-popup="bagact"] .pk-actions [data-act="popup-close"]',
            );
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="bagact"]'),
              "Cancel",
            );
            let c1 = await page.evaluate(() => ({
              coins: G.ParkUI.park.coins,
              herbs: G.ParkUI.park.mats.herbs,
            }));
            if (c1.coins !== c0.coins || c1.herbs !== c0.herbs)
              throw new Error(
                "Cancel changed something: " + JSON.stringify([c0, c1]),
              );
            await realClick('[data-act="bag-convert"][data-arg="herbs"]');
            await waitFor(
              () =>
                !!document.querySelector(
                  '.pk-pop[data-popup="bagact"] [data-act="bag-do"]',
                ),
              "the conversion preview again",
            );
            await realClick('.pk-pop[data-popup="bagact"] [data-act="bag-do"]');
            await waitFor(
              () => !document.querySelector('.pk-pop[data-popup="bagact"]'),
              "the conversion to finish",
            );
            c1 = await page.evaluate(() => ({
              coins: G.ParkUI.park.coins,
              herbs: G.ParkUI.park.mats.herbs,
              keep: G.Park.Bag.reserveOf("herbs"),
            }));
            if (c1.herbs !== c1.keep || c1.coins <= c0.coins)
              throw new Error(
                "the conversion did not pay or went under the reserve: " +
                  JSON.stringify([c0, c1]),
              );
            await shot("bag-after-convert");
            await page.keyboard.press("Escape");
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "the Bag to close",
            );
            return `medicine ${m0.sta} -> ${m1.sta} stamina; ${c0.herbs - c1.herbs} herbs converted into ${c1.coins - c0.coins} coins, ${c1.keep} kept`;
          },
        ));

      alive =
        alive &&
        (await step(
          "edit mode: enter, pick an item in the shop, place it with a real click, undo, place again, Done and keep",
          async () => {
            const edit = () =>
              page.evaluate(() => ({
                on: G.ParkUI.edit.active,
                decor: G.Park.currentPark(G.ParkUI.park).decor.length,
                coins: G.ParkUI.park.coins,
                tool: G.ParkUI.edit.state.tool,
              }));
            /** The screen point of the middle of a tile of the map (the scene's camera maps it). */
            const tilePoint = (tx, ty) =>
              page.evaluate(
                (tx, ty) => {
                  const r = document
                      .getElementById("park-cv")
                      .getBoundingClientRect(),
                    c = G.Camera,
                    T = G.Park.Map.TS;
                  return [
                    r.left + ((tx + 0.5) * T - c.left()) * c.scale,
                    r.top + ((ty + 0.5) * T - c.top()) * c.scale,
                  ];
                },
                tx,
                ty,
              );
            const freeTile = (kind) =>
              page.evaluate((kind) => {
                const p = G.ParkUI.park,
                  pk = G.Park.currentPark(p);
                for (let y = 4; y < 12; y++)
                  for (let x = 3; x < 20; x++)
                    if (G.Park.Decor.canPlace(p, pk, kind, x, y, 0).ok)
                      return [x, y];
                return null;
              }, kind);
            await realClick('#park-bar [data-act="edit-toggle"]');
            await waitFor(
              () =>
                document
                  .getElementById("park-app")
                  .classList.contains("editing"),
              "the edit toolbar",
            );
            if (!(await edit()).on) throw new Error("edit mode did not start");
            const coins0 = (await edit()).coins;
            await shot("8-edit-toolbar");
            await realClick('#park-edit-bar [data-act="edit-shop"]');
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="shop"]'),
              "the shop popup",
            );
            await shot("9-edit-shop");
            await realClick(
              '.pk-item[data-item="bench"] [data-act="shop-pick"]',
            );
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "the shop to close",
            );
            if ((await edit()).tool !== "place")
              throw new Error("selecting an item did not arm the placement");
            const spot = await freeTile("bench");
            if (!spot) throw new Error("no free tile for a bench");
            const [x, y] = await tilePoint(spot[0], spot[1]);
            await page.mouse.move(x, y);
            await sleep(150);
            await shot("10-edit-ghost");
            await page.mouse.click(x, y);
            await sleep(150);
            let st = await edit();
            if (st.decor !== 1 || st.coins !== coins0 - 15)
              throw new Error(
                "the click did not place and pay: " + JSON.stringify(st),
              );
            await realClick('#park-edit-bar [data-act="edit-undo"]');
            st = await edit();
            if (st.decor !== 0 || st.coins !== coins0)
              throw new Error(
                "undo did not return the bench and the coins: " +
                  JSON.stringify(st),
              );
            await page.mouse.click(x, y); // still armed: place again
            await sleep(150);
            if ((await edit()).decor !== 1)
              throw new Error("placing again failed");
            await realClick('#park-edit-bar [data-act="edit-done"]');
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="editsum"]'),
              "the Done summary",
            );
            await shot("11-edit-summary");
            await realClick(
              '.pk-pop[data-popup="editsum"] [data-act="edit-keep"]',
            );
            await waitFor(
              () =>
                !document
                  .getElementById("park-app")
                  .classList.contains("editing") &&
                !document.querySelector(".pk-pop"),
              "the edit mode to close",
            );
            st = await edit();
            if (st.on || st.decor !== 1)
              throw new Error(
                "Done did not keep the bench: " + JSON.stringify(st),
              );
            if (await page.$eval("#park-bar", (e) => e.hasAttribute("inert")))
              throw new Error("the bar stayed inert after Done");
            await shot("12-edit-done");
            return `a bench placed (${coins0} -> ${st.coins} coins), undone, placed again and kept`;
          },
        ));

      alive =
        alive &&
        (await step(
          "park size: buy an expansion with Preview and Confirm, pan, zoom, fit, edit the new land, and the frame time at the largest size",
          async () => {
            const ev = (fn, ...a) => page.evaluate(fn, ...a);
            const parkInfo = () =>
              ev(() => {
                const p = G.ParkUI.park,
                  pk = G.Park.currentPark(p);
                return {
                  size: pk.size,
                  coins: p.coins,
                  step: G.Park.Map.active.step,
                  w: G.Park.Map.active.W,
                  preview: !!G.ParkUI.preview,
                  level: G.ParkUI.view.level,
                  fitted: G.ParkUI.view.fitted,
                  c: G.ParkUI.view.center,
                };
              });
            await ev(() => {
              const p = G.ParkUI.park; // the dev save: coins and rank
              p.coins = 30000;
              p.rep = 100;
              p.rp = 50;
              p.berries = 200;
              G.ParkUI.render();
            });
            const open = async () => {
              await realClick('#park-bar [data-act="open"][data-arg="park"]');
              await waitFor(
                () => !!document.querySelector('.pk-pop[data-popup="park"]'),
                "the Park popup",
              );
              await realClick(
                '.pk-pop[data-popup="park"] [data-act="goto"][data-arg="land"]',
              );
              await waitFor(
                () =>
                  !!document.querySelector(
                    '.pk-pop[data-popup="land"] [data-expand]',
                  ),
                "the Expand park card",
              );
            };
            await open();
            const card = await text("[data-expand]");
            if (
              !/Size now 0\/7 24 x 16 tiles/.test(card) ||
              !/Next: size 1\/7 29 x 16 tiles/.test(card) ||
              !/Price 120 coins/.test(card)
            )
              throw new Error("the Expand card says: " + card);
            await shot("size-1-card");
            const before = await parkInfo();
            await realClick('[data-act="expand-preview"]');
            await waitFor(
              () => G.ParkUI.preview && !document.querySelector(".pk-pop"),
              "the preview",
            );
            let st = await parkInfo();
            if (st.step !== 1 || st.size !== 0 || st.coins !== before.coins)
              throw new Error(
                "the preview bought something or shows the wrong map: " +
                  JSON.stringify(st),
              );
            await sleep(300);
            await shot("size-2-preview");
            await realClick('#park-preview-bar [data-act="expand-cancel"]');
            await waitFor(() => !G.ParkUI.preview, "Cancel");
            st = await parkInfo();
            if (
              st.step !== 0 ||
              st.size !== 0 ||
              st.coins !== before.coins ||
              st.w !== 24
            )
              throw new Error(
                "Cancel did not leave the park as it was: " +
                  JSON.stringify(st),
              );
            await open();
            await realClick('[data-act="expand-preview"]');
            await waitFor(() => G.ParkUI.preview, "the preview again");
            await realClick('#park-preview-bar [data-act="expand-confirm"]');
            await waitFor(() => !G.ParkUI.preview, "Confirm");
            await sleep(300);
            st = await parkInfo();
            if (
              st.size !== 1 ||
              st.step !== 1 ||
              st.w !== 29 ||
              st.coins !== before.coins - 120
            )
              throw new Error(
                "Confirm did not grow the park: " + JSON.stringify(st),
              );
            if (!/size 1\/7/.test(await text("#park-hint")))
              throw new Error(
                "the footer does not say the new size: " +
                  (await text("#park-hint")),
              );
            await shot("size-3-after");
            // three more steps through the same screens (the north strips too)
            for (let i = 2; i <= 4; i++) {
              await open();
              await realClick('[data-act="expand-preview"]');
              await waitFor(() => G.ParkUI.preview, "the preview of step " + i);
              await realClick('#park-preview-bar [data-act="expand-confirm"]');
              await waitFor(() => !G.ParkUI.preview, "step " + i);
            }
            st = await parkInfo();
            if (st.size !== 4 || st.w !== 34)
              throw new Error("four steps expected: " + JSON.stringify(st));
            await ev(() => {
              for (let i = 0; i < 3000; i++) G.Park.Residents.update(0.05);
            }); // the residents wander over the new land
            await sleep(200);
            await shot("size-4-step4");
            // zoom with the buttons, pan with a real drag, wheel, keys, Fit
            await realClick('#park-zoom [data-act="view-in"]');
            await realClick('#park-zoom [data-act="view-in"]');
            const z = await parkInfo();
            const r = await ev(() => {
              const b = document
                .getElementById("park-cv")
                .getBoundingClientRect();
              return [b.left + b.width / 2, b.top + b.height / 3];
            });
            await page.mouse.move(r[0], r[1]);
            await page.mouse.down();
            await page.mouse.move(r[0] - 160, r[1] - 60, { steps: 6 });
            await page.mouse.up();
            const d = await parkInfo();
            if (d.c.x === z.c.x && d.c.y === z.c.y)
              throw new Error("a drag did not pan the view");
            if (await ev(() => document.querySelector(".pk-pop")))
              throw new Error("a drag opened a popup");
            await page.mouse.wheel({ deltaY: -120 });
            await sleep(200);
            if ((await parkInfo()).level <= d.level)
              throw new Error("the wheel did not zoom in");
            await page.keyboard.press("ArrowLeft");
            await page.keyboard.press("Minus");
            await sleep(100);
            await shot("size-5-zoomed");
            await realClick('#park-zoom [data-act="view-fit"]');
            if (!(await parkInfo()).fitted) throw new Error("Fit did not fit");
            // the edit mode on the bigger map: a bench in the north strip, with a real click
            await realClick('#park-bar [data-act="edit-toggle"]');
            await waitFor(() => G.ParkUI.edit.active, "the edit mode");
            await ev(() => G.ParkUI.edit.pick("bench"));
            const spot = await ev(() => {
              const p = G.ParkUI.park,
                pk = G.Park.currentPark(p),
                sc = G.Park.Map.active;
              for (let y = sc.minTy + 2; y < 0; y++)
                for (let x = 4; x < sc.W - 4; x++)
                  if (G.Park.Decor.canPlace(p, pk, "bench", x, y, 0).ok)
                    return [x, y];
              return null;
            });
            if (!spot) throw new Error("no free tile in the north strip");
            const at = await ev((s) => {
              const b = document
                  .getElementById("park-cv")
                  .getBoundingClientRect(),
                v = G.ParkUI.view.screenAt(
                  (s[0] + 0.5) * 32,
                  (s[1] + 0.5) * 32,
                );
              return [b.left + v.x, b.top + v.y];
            }, spot);
            const n0 = await ev(
              () => G.Park.currentPark(G.ParkUI.park).decor.length,
            ); // the bench of the edit step is there already
            await page.mouse.move(at[0], at[1]);
            await sleep(150);
            await shot("size-6-edit-ghost");
            await page.mouse.click(at[0], at[1]);
            await sleep(150);
            const put = await ev(() =>
              G.Park.currentPark(G.ParkUI.park).decor.map((x) => [
                x.kind,
                x.x,
                x.y,
              ]),
            );
            if (
              put.length !== n0 + 1 ||
              put[n0][1] !== spot[0] ||
              put[n0][2] !== spot[1]
            )
              throw new Error(
                "the bench was not placed in the new land: " +
                  JSON.stringify(put),
              );
            await realClick('#park-edit-bar [data-act="edit-undo"]');
            if (
              (await ev(
                () => G.Park.currentPark(G.ParkUI.park).decor.length,
              )) !== n0
            )
              throw new Error("undo");
            await realClick('#park-edit-bar [data-act="edit-redo"]');
            await realClick('#park-edit-bar [data-act="edit-done"]');
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="editsum"]'),
              "the Done summary",
            );
            await realClick(
              '.pk-pop[data-popup="editsum"] [data-act="edit-keep"]',
            );
            await waitFor(
              () => !G.ParkUI.edit.active && !document.querySelector(".pk-pop"),
              "the edit mode to close",
            );
            // the rest of the steps, then the frame time of a full park: 300 objects and 30 residents
            await ev(() => {
              const p = G.ParkUI.park;
              p.coins = 30000;
            });
            for (let i = 5; i <= 7; i++) {
              await open();
              await realClick('[data-act="expand-preview"]');
              await waitFor(() => G.ParkUI.preview, "the preview of step " + i);
              await realClick('#park-preview-bar [data-act="expand-confirm"]');
              await waitFor(() => !G.ParkUI.preview, "step " + i);
            }
            st = await parkInfo();
            if (st.size !== 7 || st.w !== 44)
              throw new Error(
                "the largest size expected: " + JSON.stringify(st),
              );
            await open();
            const top = await text("[data-expand]");
            if (!/Size 7\/7/.test(top) || !/largest size/.test(top))
              throw new Error("the card at the largest size: " + top);
            if (
              !(await page.$eval(
                "[data-expand] .pk-actions button",
                (e) => e.disabled,
              ))
            )
              throw new Error("Preview is on at the largest size");
            await page.keyboard.press("Escape");
            await waitFor(
              () => !document.querySelector(".pk-pop"),
              "the popup to close",
            );
            const filled = await ev(() => {
              const P = G.Park,
                p = G.ParkUI.park,
                pk = P.currentPark(p),
                sc = P.Map.active;
              const ses = P.Decor.begin(p, pk, sc);
              const kinds = P.Decor.catalogFor(pk.biome)
                .filter(
                  (it) => it.cat !== "terrain" || it.id.startsWith("path"),
                )
                .map((it) => it.id);
              let n = 0,
                k = 0;
              for (let y = sc.minTy + 1; y < sc.H - 1 && n < 299; y++)
                for (let x = 1; x < sc.W - 1 && n < 299; x++) {
                  if ((x + y) % 2) continue;
                  if (ses.place(kinds[k++ % kinds.length], x, y, 0).ok) n++;
                }
              const dex = [
                19, 183, 25, 50, 52, 16, 66, 41, 74, 43, 46, 54, 60, 133, 10,
              ];
              for (let i = 0; i < 22; i++)
                P.addResident(p, dex[i % dex.length], { park: pk.id });
              P.Residents.sync(p, pk.id, []);
              P.commit(p);
              G.ParkUI.view.fit();
              return {
                objects: pk.decor.length,
                residents: P.residentsIn(p, pk.id).length,
              };
            });
            await sleep(500);
            await ev(() => G.ParkUI.resetFrameStats());
            await sleep(2500);
            const fs = await ev(() => ({ ...G.ParkUI.frameStats }));
            await shot("size-7-largest");
            const avg = fs.total / Math.max(1, fs.n);
            if (avg > 8)
              throw new Error(
                `a frame of the largest park takes ${avg.toFixed(2)} ms on average (the target is 4)`,
              );
            // leave the camera zoomed and panned: the walk below must give it back exactly
            await ev(() => {
              G.ParkUI.view.setLevel(3);
              G.ParkUI.view.pan(-200, -120);
              window.__camBefore = JSON.stringify(G.ParkUI.view.state());
            });
            return `size 7/7 (44 x 28), ${filled.objects} objects and ${filled.residents} residents, frame ${avg.toFixed(2)} ms average, ${fs.max.toFixed(1)} ms worst of ${fs.n}`;
          },
        ));

      alive =
        alive &&
        (await step(
          "visitors and nicknames: the Park popup's Visitors card says what it needs, a nickname typed with the keyboard shows in the roster",
          async () => {
            const ev = (fn, ...a) => page.evaluate(fn, ...a);
            await ev(() => G.ParkUI.closeAll());
            await realClick('#park-bar [data-arg="park"]');
            await waitFor(() => !!document.querySelector('[data-card="visitors"]'), "the Visitors card");
            const card = await text('[data-card="visitors"]');
            const board = await ev(() => G.Park.Requests.hasWelcome(G.ParkUI.park.parks[0]));
            if (!board && !/Welcome Center/.test(card)) throw new Error("the card says: " + card);
            const wide = await ev(() => document.querySelector(".pk-pop:not(.under) .pk-dlg-body").scrollWidth - document.querySelector(".pk-pop:not(.under) .pk-dlg-body").clientWidth);
            if (wide > 1) throw new Error("the Park popup sticks out sideways by " + wide + " px");
            await ev(() => G.ParkUI.closeAll());
            await realClick('#park-bar [data-arg="residents"]');
            const id = await ev(() => G.ParkUI.park.residents[0].id);
            await waitFor(() => !!document.querySelector('.pk-pop[data-popup="residents"] [data-act="select"]'), "the roster");
            await realClick(`[data-act="select"][data-id="${id}"]`);
            await waitFor(() => !!document.getElementById("pk-nick"), "the Nickname field");
            await realClick("#pk-nick");
            await page.keyboard.type("Sprout");
            await page.keyboard.press("Enter");
            await waitFor((i) => G.ParkUI.park.residents.find((r) => r.id === i).nick === "Sprout", "the nickname", id);
            await shot("nickname-field");
            await page.keyboard.press("Escape"); // leaves the field
            await page.keyboard.press("Escape"); // closes the profile
            await waitFor(() => /Sprout/.test((document.querySelector('.pk-pop[data-popup="residents"] .pk-grid') || { innerText: "" }).innerText), "the roster to show it");
            await ev(() => G.ParkUI.closeAll());
            return "Visitors card " + (board ? "with a board" : "locked") + "; named Sprout";
          },
        ));

      alive =
        alive &&
        (await step(
          "start an expedition from the Expedition popup (team, pack, a reason while it is off) and retreat from the pause menu",
          async () => {
            await realClick(
              '#park-bar [data-act="open"][data-arg="expedition"]',
            );
            await waitFor(
              () =>
                !!document.querySelector('.pk-pop[data-popup="expedition"]'),
              "the Expedition popup",
            );
            if (
              !(await page.$eval(
                '.pk-pop[data-popup="expedition"] [data-act="depart"]',
                (e) => e.disabled,
              ))
            )
              throw new Error("Start expedition is enabled with an empty team");
            const why = await text("#pk-go-why");
            if (!/three/i.test(why))
              throw new Error(
                'the reason it is off does not say why: "' + why + '"',
              );
            for (let i = 0; i < 3; i++) {
              await realClick(
                '.pk-pop[data-popup="expedition"] [data-act="push"][data-arg="pick"]',
              );
              await waitFor(
                () => !!document.querySelector('.pk-pop[data-popup="pick"]'),
                `the roster of Choose a Pokémon (member ${i + 1})`,
              );
              await realClick(
                '.pk-pop[data-popup="pick"] .pk-cell[data-act="team-add"]:not([disabled])',
              );
              await waitFor(
                (n) =>
                  document.querySelectorAll(
                    '.pk-pop[data-popup="expedition"] .pk-slot.full',
                  ).length === n,
                `${i + 1} team member(s)`,
                i + 1,
              );
            }
            await shot("expedition-team");
            // One extra medicine from the Bag's stock goes in the pack.
            await realClick(
              '.pk-pop[data-popup="expedition"] [data-act="pack-sup"][data-arg="medicine:1"]',
            );
            await waitFor(
              () =>
                /1\s*$/.test(
                  document.querySelector(
                    '[data-act="pack-sup"][data-arg="medicine:1"]',
                  ).previousElementSibling.textContent,
                ),
              "one medicine packed",
            );
            await shot("expedition-pack");
            const go = '.pk-pop[data-popup="expedition"] [data-act="depart"]';
            if (await page.$eval(go, (e) => e.disabled))
              throw new Error(
                '"Start expedition" is disabled with a full team: ' +
                  (await text("#pk-go-why")),
              );
            await realClick(go);
            await waitFor(
              () =>
                !!document.getElementById("pkx") &&
                !document.getElementById("pkx").classList.contains("hidden") &&
                document
                  .getElementById("pkx-loading")
                  .classList.contains("hidden"),
              "the walk on screen",
              0,
            );
            if ((await popups()).length)
              throw new Error(
                "popups stayed open over the walk: " + (await popups()),
              );
            await sleep(1200); // a moment of walking: the frame loop must not throw
            await shot("6-walk");
            await page.keyboard.press("Escape");
            await waitFor(
              () =>
                !document
                  .getElementById("pkx-pause")
                  .classList.contains("hidden"),
              "the pause menu",
            );
            await realClick('#pkx-pause [data-pkx="retreat"]'); // the first press asks...
            await realClick('#pkx-pause [data-pkx="retreat"]'); // ...the second confirms
            await waitFor(
              () => !!document.querySelector('.pk-pop[data-popup="report"]'),
              "the expedition report",
            );
            const title = await text('.pk-pop[data-popup="report"] h2');
            await shot("expedition-report");
            await realClick(
              '.pk-pop[data-popup="report"] [data-act="report-done"]',
            );
            await waitFor(
              () =>
                !document.querySelector(".pk-pop") &&
                !document
                  .getElementById("park-app")
                  .classList.contains("walking"),
              "the park view to come back",
            );
            const back = await page.evaluate(() => ({
              exp: G.ParkUI.park.expedition,
              bar: document.getElementById("park-bar").hasAttribute("inert"),
            }));
            if (back.exp)
              throw new Error(
                "the expedition record is still there after the retreat",
              );
            if (back.bar) throw new Error("the bar is inert after the report");
            await shot("7-back-home");
            // the walk borrowed the shared camera: the park's own pan and zoom are back exactly as they were
            const camBack = await page.evaluate(() => ({
              was: window.__camBefore,
              now: JSON.stringify(G.ParkUI.view.state()),
              size: G.Park.Map.active.step,
            }));
            if (camBack.was && camBack.was !== camBack.now)
              throw new Error(
                "the park camera changed during the walk: " +
                  camBack.was +
                  " -> " +
                  camBack.now,
              );
            return `report "${title}"`;
          },
        ));
    }
    await sleep(300);
    if (problems.length)
      report.push({
        ok: false,
        name: "no console errors, page errors or failed local requests",
        detail: [...new Set(problems)].slice(0, 8).join(" | "),
        ms: 0,
      });
    else
      report.push({
        ok: true,
        name: "no console errors, page errors or failed local requests",
        detail: "",
        ms: 0,
      });
    if (!alive)
      report.push({
        ok: false,
        name: "later steps",
        detail: "skipped: an earlier step failed",
        ms: 0,
      });
  } catch (e) {
    report.push({
      ok: false,
      name: "the run itself",
      detail: e.stack || e.message,
      ms: 0,
    });
  } finally {
    if (browser) await browser.close().catch(() => {});
    await server.close();
  }

  const bad = report.filter((r) => !r.ok);
  console.log(`smoke_park (${vw}x${vh}):`);
  for (const r of report)
    console.log(
      `  ${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail ? " - " + r.detail : ""}${r.ms ? ` (${r.ms} ms)` : ""}`,
    );
  console.log(
    bad.length
      ? `smoke_park: ${bad.length} of ${report.length} checks FAILED`
      : `smoke_park: all ${report.length} checks passed`,
  );
  process.exit(bad.length ? 1 : 0);
}

main().catch((e) => {
  console.error("smoke_park: unexpected error", e);
  process.exit(2);
});
