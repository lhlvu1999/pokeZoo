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
 * with the map revealed and the debug overlay, a forced encounter, finishing it, a closed-biome park, and that no real save key was written).
 * SMOKE_PLOTS=file runs the BUILDINGS-ON-THE-MAP steps with the page opened by its file:// URL (as a double-click does it: NOT through the
 * http server), SMOKE_PLOTS=http runs the same steps over the server. Both: pick a starter, then (1) the construction sites draw, (2) three
 * buildings built through the game's rules draw, (3) edit mode keeps them visible (no opaque blue block), each checked on the real canvas
 * (the drawImage calls of the frame, and the pixels of a screenshot of each plot), with the hand-made art coming from assets/park/ready/
 * without a pixel read or a request for a raw file, then (4) the same with an EMPTY art manifest: the code-drawn buildings. It fails on any
 * console error, page error or failed request; on file:// only the known PixelifyPS font CORS lines (the <link rel="preload" as="font"
 * crossorigin> of the page, which the browser refuses from file://; the @font-face itself loads) are ignored.
 *   SMOKE_PLOTS=file SMOKE_VIEWPORT=1440x900 node tools/smoke_park.js        (and 390x844; and SMOKE_PLOTS=http for both)
 * Optional: SMOKE_VIEWPORT=390x844 (a phone; default 1280x860), SMOKE_SHOTS=/some/folder (a screenshot after each step),
 *           SMOKE_TIMEOUT=ms (per wait, default 15000).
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
  if (PLOTS && PLOTS !== "file" && PLOTS !== "http")
    throw new Error('SMOKE_PLOTS must be "file" or "http"');
  const FILE_ROOT = require("url").pathToFileURL(ROOT).href + "/";
  let fontFails = 0, // the PixelifyPS preloads a file:// page cannot make (known; see the header)
    bareFails = 0; // the "Failed to load resource: net::ERR_FAILED" lines of the console: each must be one of those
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
      u.startsWith(server.url) || (PLOTS === "file" && u.startsWith(FILE_ROOT));
    const FONT_FILE = /PixelifyPS-\d+\.ttf$/;
    const reqLog = []; // every local request of the page (the plots run reads it)
    page.on("request", (r) => local(r.url()) && reqLog.push(r.url()));
    await page.setRequestInterception(true);
    page.on("request", (r) =>
      local(r.url()) ||
      r.url().startsWith("data:") ||
      r.url().startsWith("blob:")
        ? r.continue()
        : r.abort("blockedbyclient"),
    );
    page.on("pageerror", (e) => problems.push("page error: " + e.message));
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const text = m.text();
      // A blocked outside request logs "Failed to load resource": that is this script's own doing, not the page's.
      if (/ERR_BLOCKED_BY_CLIENT/.test(text)) return;
      // file:// only, known (see the header): the font preloads are refused as cross-origin ("Access to font ... CORS policy" and the
      // bare "Failed to load resource: net::ERR_FAILED" that goes with each); nothing else is let through
      if (
        PLOTS === "file" &&
        /Access to font at .*PixelifyPS-\d+\.ttf.*CORS policy/.test(text)
      )
        return;
      if (
        PLOTS === "file" &&
        /^Failed to load resource: net::ERR_FAILED$/.test(text)
      )
        return void bareFails++; // checked against fontFails at the end
      problems.push("console.error: " + text);
    });
    page.on("requestfailed", (r) => {
      if (PLOTS === "file" && FONT_FILE.test(r.url())) return void fontFails++;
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
            return "9 tabs";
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
          "a Power Garden park (closed in the game) opens as a test park and shows in the scene",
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
          );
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
          const want = artless
            ? "canvas"
            : `/assets/park/ready/buildings/${arts[i]}${built ? "" : "-construction"}.png`;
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
            `${lbl}: the three construction sites draw on the plots`,
            () => checkPlots(false, artless, tag("1-sites")),
          ));
        ok =
          ok &&
          (await step(
            `${lbl}: the three buildings, built through the game's rules, draw in the normal view`,
            async () => {
              const built = await page.evaluate(() => {
                const P = G.Park,
                  p = G.ParkUI.park,
                  pk = P.currentPark(p);
                p.coins = 9999;
                for (const id of Object.keys(P.Habitats.BUILDINGS)) {
                  const r = P.Habitats.build(p, pk, id);
                  if (!r.ok) throw new Error(id + ": " + r.why);
                }
                G.ParkUI.rescene && G.ParkUI.rescene();
                return pk.buildings.length;
              });
              if (built !== 3) throw new Error(built + " buildings built");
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
        // The real-time walk draws gates, camps, sites and obstacles with the same prepared art (Art.forExplore): it must start and run.
        if (!artless)
          ok =
            ok &&
            (await step(
              `${lbl}: an expedition starts and walks with the prepared art`,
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

    let alive = true;
    if (DEV) alive = await devRun();
    else if (PLOTS) alive = await plotsRun();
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
