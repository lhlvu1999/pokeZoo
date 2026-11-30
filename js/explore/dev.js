/* ============ explore/dev.js — controller of dev-explore.html (the standalone test page) ============
 * Not part of the module: it plays the role the park will play later. It builds the team from the
 * park roster, calls G.Explore.start(), runs the frame loop, answers onEncounter with a STUB
 * resolver (simulates catch / calm / flee; the park's catch scene replaces it) and shows the result.
 *
 * URL parameters (handy for screenshots): ?biome=cave&seed=7&preset=mix&weather=storm&auto=1&reveal=1
 * window.__explore exposes the session and a few helpers for headless checks.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const cv = $("game"),
    ctx = cv.getContext("2d");
  const E = () => G.Explore;
  const q = new URLSearchParams(location.search);
  // The engine's touch / gamepad code only checks that a "game" is in the playing state.
  G.Game = { state: "playing" };

  // ---------------- canvas size (same approach as the main game) ----------------
  let w = 0,
    h = 0,
    dpr = 1;
  function resize() {
    const d = Math.min(1.5, window.devicePixelRatio || 1),
      cw = cv.clientWidth,
      ch = cv.clientHeight;
    if (!cw || !ch) return;
    dpr = d;
    w = cw;
    h = ch;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    G.Camera.resize(w, h, dpr);
    G.Touch.resetSafe();
  }

  // ---------------- roster and presets ----------------
  const ROLES = E().Config.ROLES;
  const dexName = (dex) => (G.DEX_BY[dex] ? G.DEX_BY[dex].name : "#" + dex);
  const roster = () =>
    G.Park.Species.LIST.map((s) => s.dex).sort((a, b) => a - b);
  const PRESETS = {
    mix: {
      name: "Fire, Sky and Spark (Fire · Flying · Electric)",
      team: [
        [4, "Battler"],
        [16, "Scout"],
        [25, "Charmer"],
      ],
    },
    garden: {
      name: "Garden crew (Grass · Water · Fighting)",
      team: [
        [1, "Gatherer"],
        [183, "Healer"],
        [66, "Battler"],
      ],
    },
    lake: {
      name: "Lake crew (Water · Water · Flying)",
      team: [
        [7, "Battler"],
        [183, "Healer"],
        [16, "Scout"],
      ],
    },
    cave: {
      name: "Cave crew (Ground · Fighting · Electric)",
      team: [
        [50, "Gatherer"],
        [66, "Battler"],
        [25, "Scout"],
      ],
    },
    plain: {
      name: "Plain crew (no type tricks: Normal · Normal · Normal)",
      team: [
        [19, "Gatherer"],
        [52, "Charmer"],
        [16, "Scout"],
      ],
    },
  };

  function buildSetup() {
    const pre = $("ex-preset");
    pre.innerHTML = Object.entries(PRESETS)
      .map(([id, p]) => `<option value="${id}">${p.name}</option>`)
      .join("");
    const slots = $("ex-slots");
    slots.innerHTML = [0, 1, 2]
      .map(
        (
          i,
        ) => `<div class="ex-slot"><label>Pokémon ${i + 1}<select id="ex-sp${i}">${roster()
          .map((d) => `<option value="${d}">#${d} ${dexName(d)}</option>`)
          .join("")}</select></label>
        <label>Role<select id="ex-role${i}">${ROLES.map((r) => `<option>${r}</option>`).join("")}</select></label></div>`,
      )
      .join("");
    pre.addEventListener("change", () => applyPreset(pre.value));
    applyPreset(q.get("preset") || "mix");
    pre.value = PRESETS[q.get("preset")] ? q.get("preset") : "mix";
    if (q.get("biome")) $("ex-biome").value = q.get("biome");
    if (q.get("seed")) $("ex-seed").value = q.get("seed");
    if (q.get("weather")) $("ex-weather").value = q.get("weather");
    $("ex-newseed").onclick = () =>
      ($("ex-seed").value = 1 + Math.floor(Math.random() * 99999));
    $("ex-start").onclick = () => start(readSetup());
    const saved = localStorage.getItem("explore.save");
    if (saved) {
      $("ex-resume").classList.remove("hidden");
      $("ex-resume").onclick = () => resumeFrom(saved);
    }
  }
  function applyPreset(id) {
    PRESETS[id].team.forEach(([dex, role], i) => {
      $("ex-sp" + i).value = dex;
      $("ex-role" + i).value = role;
    });
  }
  const num = (id, d) =>
    Number.isFinite(+$(id).value) && $(id).value !== "" ? +$(id).value : d;
  function readSetup() {
    const sta = num("ex-stamina", 10);
    return {
      seed: Math.max(1, Math.floor(num("ex-seed", 1))),
      biome: $("ex-biome").value,
      region: {
        meadow: "meadow_trail",
        forest: "whispering_woods",
        lake: "lakeside_run",
        cave: "echo_tunnels",
        power: "power_circuit",
        cold: "cold_trail",
        swamp: "bog_walk",
        highland: "ridge_trail",
        coast: "tidepool_path",
        desert: "oasis_road",
      }[$("ex-biome").value],
      team: [0, 1, 2].map((i) => ({
        id: i + 1,
        dex: +$("ex-sp" + i).value,
        role: $("ex-role" + i).value,
        level: 8,
        friendship: 40 + i * 10,
        stamina: sta,
      })),
      supplies: {
        berries: num("ex-sup-berries", 6),
        medicine: num("ex-sup-medicine", 2),
        bait: num("ex-sup-bait", 2),
        tools: num("ex-sup-tools", 2),
        balls: num("ex-sup-balls", 5),
      },
      rules: $("ex-weather").value ? { weather: $("ex-weather").value } : {},
    };
  }

  // ---------------- running a session ----------------
  let session = null,
    lastSetup = null,
    paused = false,
    encOpen = false,
    resultOpen = false;
  const cbs = { onEncounter: showEncounter, onFinish: showResult };
  const show = (id, on) => $(id).classList.toggle("hidden", !on);

  async function start(setup) {
    lastSetup = setup;
    show("ex-setup", false);
    show("ex-result", false);
    resize();
    // Warm the sprites of the team and of the biome's wild Pokémon so nothing pops in.
    const B = E().Config.BIOMES[setup.biome];
    await G.Sprites.preload(
      [...setup.team.map((m) => m.dex), ...B.wild.map((x) => x.dex)],
      3000,
    );
    if (G.FX) G.FX.clear();
    session = E().start(Object.assign({}, setup, cbs));
    afterStart();
  }
  function afterStart() {
    paused = encOpen = resultOpen = false;
    if (q.get("reveal") && q.get("reveal") !== "0") {
      session.seen.fill(1);
      session.seenRev++;
    }
    if (q.get("tips") && q.get("tips") !== "0") session.setTips(true); // the first-walk strip, as the park shows it once
    localStorage.removeItem("explore.save");
    window.__explore.session = session;
  }
  function resumeFrom(json) {
    show("ex-setup", false);
    resize();
    session = E().resume(JSON.parse(json), cbs);
    paused = false;
    window.__explore.session = session;
  }
  function toSetup() {
    session = null;
    paused = encOpen = resultOpen = false;
    ["ex-enc", "ex-pause", "ex-result"].forEach((id) => show(id, false));
    show("ex-setup", true);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
  }

  // ---------------- encounter stub ----------------
  let encAnim = null,
    encPayload = null,
    encTries = 0;
  function showEncounter(e) {
    encPayload = e;
    encTries = 0;
    encOpen = true;
    const T = E().Config.TEMPERS[e.temperament];
    $("ex-enc-title").textContent =
      `${e.ambushed ? "Ambush! " : ""}A wild ${e.name} appears${e.rare ? " (rare)" : ""}`;
    $("ex-enc-sub").textContent =
      `${T.label} · ${e.ambushed ? "it is tense and aggressive" : "you have a moment to choose an approach"}${e.modifiers.calmed ? " · calmed" : ""}${e.modifiers.trust ? ` · trust ${e.modifiers.trust}%` : ""}`;
    const opts = $("ex-enc-opts");
    opts.innerHTML = "";
    for (const o of e.approachOptions) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ex-btn ex-opt" + (o.recommended ? " rec" : "");
      b.disabled = !o.ok;
      b.innerHTML = `${o.label}${o.recommended ? ' <span class="tagrec">· suggested</span>' : ""}<small>${o.ok ? o.hint : o.why}</small>`;
      b.onclick = () => resolveStub(o.id);
      opts.appendChild(b);
    }
    encAnim = new G.Sprites.Animator(e.dex, 1.4);
    encAnim.dir = 0;
    show("ex-enc", true);
  }
  /** Simulated resolver: deterministic from (seed, wild id, attempt). The park's catch scene replaces this. */
  function resolveStub(id) {
    const e = encPayload,
      s = session;
    const roll = G.U.hash(e.wildId, ++encTries, s.seed);
    const base = {
      timid: 0.55,
      curious: 0.6,
      calm: 0.7,
      aggressive: 0.25,
      territorial: 0.25,
    }[e.temperament];
    const chance = Math.max(
      0.1,
      Math.min(
        0.95,
        base +
          e.modifiers.trust / 200 +
          (e.modifiers.calmed ? 0.15 : 0) +
          0.05 * e.modifiers.clues,
      ),
    );
    const lvl = 3 + Math.floor(G.U.hash(e.wildId, 5, s.seed) * 3);
    let res;
    if (id === "observe") res = { outcome: "observed" };
    else if (id === "calm") res = { outcome: "calmed" };
    else if (id === "back") res = { outcome: "left" };
    else if (id === "offer")
      res =
        roll < chance
          ? {
              outcome: "caught",
              caught: { dex: e.dex, lvl, method: "peaceful" },
              suppliesUsed: { berries: 1 },
            }
          : roll < 0.8
            ? { outcome: "left", suppliesUsed: { berries: 1 } }
            : { outcome: "fled", suppliesUsed: { berries: 1 } };
    else
      res =
        roll < chance * 0.9
          ? {
              outcome: "caught",
              caught: { dex: e.dex, lvl, method: "battle" },
              suppliesUsed: { balls: Math.min(1, s.supplies.balls) },
              staminaCost: { [s.leader().id]: 0.5 },
            }
          : {
              outcome: "fled",
              suppliesUsed: { balls: Math.min(1, s.supplies.balls) },
              staminaCost: { [s.leader().id]: 0.5 },
            };
    show("ex-enc", false);
    encOpen = false;
    encAnim = null;
    s.resolveEncounter(res);
  }

  // ---------------- pause and result screens ----------------
  function openPause() {
    paused = true;
    show("ex-pause", true);
  }
  $("ex-p-resume").onclick = () => {
    paused = false;
    show("ex-pause", false);
  };
  $("ex-p-save").onclick = () => {
    // The resume test: serialise, throw the session away, rebuild it from the JSON and keep walking.
    const json = JSON.stringify(session.serialize());
    localStorage.setItem("explore.save", json);
    session = E().resume(JSON.parse(json), cbs);
    window.__explore.session = session;
    paused = false;
    show("ex-pause", false);
    session.say(
      `Run saved (${json.length} bytes) and resumed from the JSON.`,
      "good",
    );
  };
  $("ex-p-setup").onclick = toSetup;

  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  function showResult(r) {
    resultOpen = true;
    localStorage.removeItem("explore.save");
    const title = {
      returned: "Back home safely",
      retreated: "Retreated: the team is home",
      exhausted: "Worn out: the team limped home",
    }[r.outcome];
    const res = Object.entries(r.resources)
      .filter(([, v]) => v > 0)
      .map(
        ([k, v]) =>
          `<tr><td>${k === "rp" ? "research" : k}</td><td>${v}</td></tr>`,
      )
      .join("");
    const team = r.team
      .map(
        (t) =>
          `<tr><td>${esc(dexName(t.dex))}</td><td>${t.staminaStart} → ${t.staminaLeft}</td><td>-${t.staminaCost}</td><td>${t.status.join(", ") || "none"}</td></tr>`,
      )
      .join("");
    const sup = Object.keys(r.suppliesUsed)
      .map(
        (k) =>
          `<tr><td>${k}</td><td>${r.suppliesUsed[k]}</td><td>${r.suppliesLeft[k]}</td></tr>`,
      )
      .join("");
    const names = (arr) =>
      arr.length
        ? arr.map((x) => esc(dexName(x.dex != null ? x.dex : x))).join(", ")
        : "none";
    $("ex-result-box").innerHTML = `
      <h2>${title}</h2>
      <ul class="ex-lines">${r.summary.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
      <div class="ex-cols">
        <div><h3>Resources brought home</h3><table class="ex-table"><tr><th>Kind</th><th>Amount</th></tr>${res || "<tr><td colspan=2>nothing</td></tr>"}</table></div>
        <div><h3>Team</h3><table class="ex-table"><tr><th>Pokémon</th><th>Stamina</th><th>Cost</th><th>Status left</th></tr>${team}</table></div>
        <div><h3>Supplies</h3><table class="ex-table"><tr><th>Kind</th><th>Used</th><th>Left</th></tr>${sup}</table></div>
        <div><h3>Discoveries</h3><table class="ex-table">
          <tr><td>Caught</td><td>${names(r.caught)}</td></tr><tr><td>Rescued</td><td>${names(r.rescued)}</td></tr>
          <tr><td>Sightings</td><td>${names(r.sightings)}</td></tr><tr><td>Clues</td><td>${names(Object.keys(r.clues).map(Number))}</td></tr>
          <tr><td>Objectives</td><td>${Object.entries(r.objectives)
            .map(([k, v]) => `${k} ${v ? "✓" : "–"}`)
            .join(" · ")}</td></tr>
          <tr><td>Reputation hint</td><td>+${r.reputation}</td></tr><tr><td>Time</td><td>${G.U.mmss(r.timeSec)}</td></tr></table></div>
      </div>
      <div class="ex-row ex-actions">
        <button class="ex-btn gold" id="ex-r-same" type="button">Same seed again</button>
        <button class="ex-btn" id="ex-r-new" type="button">New seed</button>
        <button class="ex-btn" id="ex-r-setup" type="button">Back to setup</button>
      </div>
      <details><summary>Result JSON (what onFinish receives)</summary><pre>${esc(JSON.stringify(r, null, 1))}</pre></details>`;
    show("ex-result", true);
    $("ex-r-same").onclick = () => start(lastSetup);
    $("ex-r-new").onclick = () =>
      start(
        Object.assign({}, lastSetup, {
          seed: 1 + Math.floor(Math.random() * 99999),
        }),
      );
    $("ex-r-setup").onclick = toSetup;
  }

  // ---------------- frame loop ----------------
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (G.Pad) G.Pad.poll(dt);
    const input = E().Team.readInput();
    if (session) {
      if (input.pause && !paused && !encOpen && !resultOpen) openPause();
      else if (input.pause && paused) {
        paused = false;
        show("ex-pause", false);
      }
      const frozen = paused || encOpen || resultOpen;
      if (!frozen) session.update(dt, input);
      session.draw(ctx);
      if (encAnim) {
        encAnim.update(dt);
        const c = $("ex-enc-cv").getContext("2d");
        c.clearRect(0, 0, 140, 120);
        c.imageSmoothingEnabled = false;
        encAnim.draw(c, 70, 104);
      }
    }
    G.Input.endFrame();
  }

  // ---------------- boot ----------------
  function boot() {
    // The park's hand-made art, when its loader is on the page (dev-explore.html loads it); otherwise code-drawn as before.
    if (G.Park && G.Park.Art) E().Config.setArt(G.Park.Art.forExplore);
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
    window.addEventListener("resize", resize);
    G.Touch.init(cv);
    buildSetup();
    requestAnimationFrame(loop);
    if (q.get("auto")) start(readSetup());
  }

  // Helpers for headless checks and screenshots.
  window.__explore = {
    session: null,
    start: (opts) => start(Object.assign(readSetup(), opts || {})),
    setup: () => readSetup(),
    /** Moves the whole team to a tile (and reveals around it). */
    tp(tx, ty) {
      const s = session,
        T = E().Config.TS;
      s.members.forEach((m, i) => {
        m.x = (tx + 0.5) * T + (i - 1) * 10;
        m.y = (ty + 0.5) * T + i * 4;
      });
      s.trail = [{ x: s.leader().x, y: s.leader().y }];
      s.revealAll();
    },
    /** Runs the simulation without drawing. */
    sim(sec, input) {
      for (let t = 0; t < sec; t += 1 / 30)
        session.update(1 / 30, input || E().Team.idle());
    },
    resolveStub,
    openPause,
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
