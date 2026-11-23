/* ============ park-dev-ui.js — Pokemon Park DEV MODE: the DEV popup, the drawer, the ribbon, the meters ============
 * DEVELOPMENT PAGE ONLY (see js/park/dev-data.js): a no-op without `?dev`, and tools/build_park.js strips it from park.html.
 *
 *   RIBBON + LAUNCHER   a "DEV · SANDBOX" ribbon and a DEV button, both only in dev mode (Ctrl+Shift+D does the same as the button)
 *   THE DEV POPUP       registered in the park's popup registry (G.ParkUI.POPUPS.dev): outside click, Esc, focus trap as every popup
 *   THE DRAWER          the same screens docked at the side (a sheet at the bottom on phones) by the "Pin" button: it does NOT block the
 *                       scene or the walk, so the owner can test while it stays open
 *   OVERLAYS            the performance meter (FPS, frame time p50 / p95 over the last 5 s)
 * Sections (tabs): Resources, Parks and time, Pokémon, Evolution, Expedition (with the read-only "Wild pools" view), Catch lab, Tools, Save, Scenarios. Every button calls one
 * action of G.ParkDev (js/park/dev.js, dev-lab.js): this file has no rules of its own.
 */
(() => {
  if (!window.G || !G.ParkDev || typeof document === "undefined") return;
  const D = G.ParkDev,
    T = D.data;
  const P = G.Park,
    E = P.Economy,
    S = P.Species,
    B = P.Biomes;
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const park = () => D.sandbox.park;

  // ---------------- the stylesheet is loaded only here, only in dev mode ----------------
  if (!document.querySelector("link[data-dev-css]")) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "css/park-dev.css";
    l.setAttribute("data-dev-css", "1");
    document.head.appendChild(l);
  }

  // ---------------- state ----------------
  const TABS = [
    ["res", "Resources"],
    ["parks", "Parks & time"],
    ["mons", "Pokémon"],
    ["evo", "Evolution"],
    ["exp", "Expedition"],
    ["catch", "Catch lab"],
    ["tools", "Tools"],
    ["audio", "Audio"],
    ["save", "Save"],
    ["sc", "Scenarios"],
  ];
  const ui = {
    tab: "res",
    pinned: false,
    open: false,
    form: {},
    msg: "",
    ok: true,
    species: null,
    resId: 0,
    evoRun: null,
    sim: null,
    odds: null,
    tree: "",
    mig: null,
    valid: null,
    perf: false,
  };
  try {
    Object.assign(ui, JSON.parse(sessionStorage.getItem(T.KEY_UI) || "{}"));
  } catch (e) {
    /* a fresh start */
  }
  const keep = () => {
    try {
      sessionStorage.setItem(
        T.KEY_UI,
        JSON.stringify({
          tab: ui.tab,
          pinned: ui.pinned,
          open: ui.open,
          perf: ui.perf,
        }),
      );
    } catch (e) {
      /* no session storage */
    }
  };
  const fv = (k, d = "") => (k in ui.form ? ui.form[k] : d);
  const say = (r, text) => {
    ui.ok = r === true || !!(r && r.ok !== false);
    ui.msg = text || (r && r.why) || (ui.ok ? "Done." : "Not possible.");
    const el = $("dv-msg");
    if (el) {
      el.textContent = (ui.ok ? "OK: " : "Refused: ") + ui.msg;
      el.className = "dv-msg " + (ui.ok ? "ok" : "bad");
    }
  };

  // ---------------- html helpers ----------------
  const attr = (o) =>
    Object.entries(o)
      .filter(([, v]) => v != null && v !== false)
      .map(([k, v]) => `${k}="${esc(v === true ? "" : v)}"`)
      .join(" ");
  const inp = (k, o = {}) =>
    `<input class="field dv-in" ${attr({ "data-f": k, type: o.type || "text", value: fv(k, o.d), min: o.min, max: o.max, step: o.step, placeholder: o.ph, "aria-label": o.label || k, list: o.list, size: o.size })}>`;
  const sel = (k, opts, d, label) =>
    `<select class="field dv-in" data-f="${k}" aria-label="${esc(label || k)}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(fv(k, d)) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const chk = (k, label, d = false) =>
    `<label class="dv-chk"><input type="checkbox" data-f="${k}" ${fv(k, d) ? "checked" : ""}> ${esc(label)}</label>`;
  const btn = (act, label, arg = "", cls = "", title = "") =>
    `<button type="button" class="btn small ${cls}" data-dv="${act}" ${arg !== "" ? `data-arg="${esc(arg)}"` : ""} ${title ? `title="${esc(title)}"` : ""}>${label}</button>`;
  const row = (...c) => `<div class="dv-row">${c.join("")}</div>`;
  const sec = (title, body, note) =>
    `<section class="dv-sec"><h3>${title}</h3>${note ? `<p class="dv-note">${note}</p>` : ""}${body}</section>`;
  const num = (k, d, min, max) =>
    inp(k, { type: "number", d, min, max, size: 6 });
  const tag = (t, cls = "") => `<span class="dv-tag ${cls}">${esc(t)}</span>`;
  const nameOf = (dex) => (S.has(dex) ? S.name(dex) : "#" + dex);
  const residentsAll = () => [
    ...park().residents.map((r) => [
      r,
      "park " + (P.parkOf(park(), r.park) || { name: "?" }).name,
    ]),
    ...park().box.map((r) => [r, "storage"]),
  ];
  const resOpts = () =>
    residentsAll().map(([r, w]) => [
      r.id,
      `#${r.id} ${P.nameOf(r)} Lv ${r.lvl} (${w})`,
    ]);
  const parkOpts = () =>
    park().parks.map((x) => [x.id, `${x.name} (${B.get(x.biome).name})`]);
  const sprite = (dex, s = 40) =>
    `<canvas class="dv-spr" width="${s}" height="${s}" data-dex="${dex}" aria-hidden="true"></canvas>`;

  // ================= tab: resources =================

  const LABELS = () => {
    const l = {
      coins: "Coins",
      berries: "Berries",
      rp: "Research points",
      rep: "Reputation",
      boxBuys: "Storage expansions bought",
    };
    for (const t of P.Balls.TIERS)
      l["balls." + t] = P.Balls.BALLS[t].name + "s";
    for (const [k, v] of Object.entries(P.BagConfig.SUPPLIES))
      l["supplies." + k] = v.name;
    for (const [k, v] of Object.entries(P.BagConfig.MATERIALS))
      l["mats." + k] = v.name;
    for (const [k, v] of Object.entries(G.ITEMS_NEEDED))
      l["item." + k] = v.name;
    return l;
  };
  const quickOf = (id, max) =>
    id === "rep" ? [5, 25, 70] : max > 999 ? T.QUICK : [1, 5, 10];
  function fieldRow(id, label) {
    const max = D.res.maxOf(id),
      cur = D.res.get(id);
    const q = quickOf(id, max);
    return `<tr><th scope="row">${esc(label)}</th><td class="dv-val">${Math.floor(cur * 100) / 100}</td><td>${num("n:" + id, cur, 0, max)}</td>
      <td class="dv-btns">${btn("res", "Set", id + "|set")}${q.map((n) => btn("res", "+" + n, id + "|add|" + n)).join("")}${btn("res", "Max", id + "|max")}${btn("res", "0", id + "|zero")}</td></tr>`;
  }
  function tabRes() {
    const p = park(),
      L = LABELS(),
      rk = E.rankInfo(p.rep);
    const group = (title, ids) =>
      sec(
        title,
        `<table class="dv-table">${ids.map((id) => fieldRow(id, L[id])).join("")}</table>`,
      );
    return (
      sec(
        "Cheat gates",
        row(
          chk(
            "cheat",
            "Ignore rank requirements and costs (shop, Workshop, expansions, unlocks)",
            D.gates.on,
          ).replace("<input", `<input data-dv="gates" `),
          D.gates.on
            ? tag("ON: refilled after every action", "bad")
            : tag("off"),
        ),
        "While ON, coins, research, berries, materials and the rank are topped up after each action, so a gate never stops a test. Turn it off to test the real gates.",
      ) +
      sec(
        "Rank",
        row(
          tag(`Rank ${rk.n}: ${rk.name}`, "ok"),
          ...[1, 2, 3, 4, 5].map((n) =>
            btn("rank", String(n), n, rk.n === n ? "gold" : ""),
          ),
          `<span class="dv-note">sets the reputation to the first value of the rank (${E.RANKS.map((r) => r[0]).join(", ")})</span>`,
        ),
      ) +
      group("Balances", ["coins", "berries", "rp", "rep"]) +
      group(
        "Balls per tier",
        P.Balls.TIERS.map((t) => "balls." + t),
      ) +
      group(
        "Supplies",
        Object.keys(P.BagConfig.SUPPLIES).map((k) => "supplies." + k),
      ) +
      group(
        "Materials",
        Object.keys(P.BagConfig.MATERIALS).map((k) => "mats." + k),
      ) +
      group("Storage", ["boxBuys"]) +
      sec(
        "Evolution items",
        row(
          num("allItems", 5, 0, 99),
          btn("allItems", "Give this many of every item"),
          btn("allItems0", "Zero all"),
        ) +
          `<div class="dv-items">${Object.keys(G.ITEMS_NEEDED)
            .map(
              (id) =>
                `<div class="dv-item"><span>${esc(G.ITEMS_NEEDED[id].name)}</span> <b>${D.res.get("item." + id)}</b> ${btn("res", "+1", "item." + id + "|add|1")}${btn("res", "+5", "item." + id + "|add|5")}${btn("res", "0", "item." + id + "|zero")}</div>`,
            )
            .join("")}</div>`,
      )
    );
  }

  // ================= tab: parks and time =================

  function parkCard(pk) {
    const p = park(),
      h = P.summary(p, pk),
      sz = P.sizeInfo(p, pk.id),
      hab = pk.habitats[pk.biome];
    const k = (n) => `${n}:${pk.id}`;
    return `<div class="dv-card"><h4>${esc(pk.name)} <small>${pk.id} · ${esc(B.get(pk.biome).name)}</small></h4>
      <p class="dv-note">Size ${sz.step}/${sz.max} (${sz.w}x${sz.h}) · space ${h.used}/${h.max} · health ${h.overall}% ${esc(h.label)} · upkeep ${pk.upkeep.short ? "OVERDUE" : "paid"} · seed ${pk.seed}</p>
      ${row(
        sel(
          k("size"),
          Array.from({ length: sz.max + 1 }, (_, i) => [i, "size " + i]),
          sz.step,
          "Size step",
        ),
        btn("park", "Set size", pk.id + "|size"),
        inp(k("name"), { d: pk.name, size: 14, label: "Park name" }),
        btn("park", "Rename", pk.id + "|rename"),
      )}
      ${row(btn("park", hab.fence ? "Fence: repaired (break it)" : "Fence: broken (repair it)", pk.id + "|fence"), num(k("clean"), Math.round(hab.clean), 0, 100), btn("park", "Set cleanliness", pk.id + "|clean"), btn("park", pk.upkeep.short ? "Mark upkeep paid" : "Mark upkeep unpaid", pk.id + "|upkeep"))}
      ${row(...Object.keys(P.Habitats.BUILDINGS).map((b) => btn("park", (pk.buildings.includes(b) ? "✓ " : "") + esc(P.Habitats.BUILDINGS[b].name), pk.id + "|bld|" + b, pk.buildings.includes(b) ? "gold" : "")))}
      ${row(num(k("seed"), pk.seed, 1, 2147483646), btn("park", "Regenerate map with this seed", pk.id + "|seed"), btn("park", "Random seed", pk.id + "|seedr"), btn("park", "Remove park", pk.id + "|remove", "ghost"))}</div>`;
  }
  function landPolicyRows() {
    const lp = D.parks.landPolicy();
    return (
      row(...lp.policies.map((x) => btn("landPolicy", `${x.id}${x.id === lp.shipped ? " (default)" : ""}`, x.id, x.id === lp.active ? "gold" : "", x.name))) +
      `<ul class="dv-note" data-land-policy="${lp.active}">${lp.parks.map((x) => `<li>${esc(x.name)}: land ${x.land.used}/${x.land.total}${x.over ? " <b>over the limit</b>" : ""}</li>`).join("")}</ul>`
    );
  }
  function tabParks() {
    const p = park(),
      ck = D.clock.info(),
      wxIds = D.weather.ids().map((id) => [id, id]);
    const owned = new Set(p.parks.map((x) => x.biome));
    return (
      sec(
        "Parks",
        p.parks.map(parkCard).join(""),
        `${p.parks.length}/${E.MAX_PARKS} parks (the game keeps that limit).`,
      ) +
      sec("Land policy", landPolicyRows(), "How much land a park has for buildings (design 22.5): A accept (the habitat takes a slot), B one more slot at the last size step where five buildings do not fit (the default of the game), C the habitat is free. Switches this page only; a park that holds more than the policy allows shows as over and a reload repairs it.") +
      sec(
        "Add a park of any biome",
        row(
          sel(
            "addBiome",
            B.LIST.map((b) => [
              b.id,
              `${b.name}${owned.has(b.id) ? " (owned)" : ""}`,
            ]),
            "power",
            "Biome",
          ),
          sel(
            "addSize",
            Array.from({ length: 8 }, (_, i) => [i, "size " + i]),
            0,
            "Size",
          ),
          inp("addName", { ph: "name (optional)", size: 14, label: "Name" }),
          btn("addPark", "Add park"),
        ),
        "All ten biomes are real, open biomes: the sandbox skips the rank and the fee, nothing else changes.",
      ) +
      sec(
        "Weather",
        row(
          sel("wxId", wxIds, "rain", "Weather"),
          sel(
            "wxFor",
            [["*", "every park"], ...p.parks.map((x) => [x.biome, x.name])],
            "*",
            "Applies to",
          ),
          btn("wxSet", "Fix this weather"),
          btn("wxRelease", "Release (real rule)"),
          btn("wxNext", "Next 10-minute slot"),
          btn("wxNext", "+6 slots", "6"),
        ) +
          `<p class="dv-note">Now: ${p.parks.map((x) => `${esc(x.name)}: <b>${esc(B.weatherNow(x.biome, x.seed).name)}</b>`).join(" · ")}${Object.keys(D.sandbox.meta.weather).length ? " " + tag("override active", "bad") : ""}</p>`,
      ) +
      sec(
        "Clock",
        row(
          num("hour", ck.hour, 0, 23),
          btn("hourSet", "Set the hour"),
          btn("timeSet", "Day", "day"),
          btn("timeSet", "Dusk", "dusk"),
          btn("timeSet", "Night", "night"),
          btn("timeSet", "Full moon night", "full_moon"),
          btn("clockDays", "+1 day", "1"),
          btn("clockReset", "Real time"),
        ) +
          `<p class="dv-note">The page clock says <b>${String(ck.hour).padStart(2, "0")}h</b> (${ck.time}${ck.full ? ", full moon" : ""}); offset from real time ${ck.offsetH} h. The clock keeps running from there. Evolution reads this clock.</p>`,
      ) +
      sec(
        "Fast-forward",
        row(
          num("ffDays", 6, 1, 5000),
          sel(
            "ffMode",
            [
              [
                "offline",
                `offline rules (at most ${P.MAX_CATCHUP} days are applied: the cap)`,
              ],
              ["online", "online ticks (no cap)"],
            ],
            "offline",
            "Mode",
          ),
          btn("ff", "Fast-forward park days"),
        ) + (ui.ff ? `<p class="dv-note">${esc(ui.ff)}</p>` : ""),
        "A park day is 30 seconds. Upkeep, income, stamina and happiness run through the real rules.",
      )
    );
  }

  // ================= tab: Pokémon =================

  function tabMons() {
    const found = D.mons.search(fv("q", ""), 40);
    const dex = ui.species,
      sp = dex && S.has(dex) ? S.get(dex) : null;
    const p = park(),
      roles = sp ? sp.roles : [];
    const rid = +fv("editId", ui.resId || (p.residents[0] || {}).id || 0),
      cur = rid ? D.mons.find(p, rid) : null;
    return (
      sec(
        "Pick a species (all " + G.DEX.length + ")",
        row(
          inp("q", {
            ph: "name, number or type",
            label: "Search species",
            size: 22,
          }),
          btn("search", "Search"),
        ) +
          `<div class="dv-picker" role="listbox" aria-label="Species found">${found.map((d) => `<button type="button" class="dv-pick ${dex === d.dex ? "on" : ""}" role="option" aria-selected="${dex === d.dex}" data-dv="pick" data-arg="${d.dex}">#${d.dex} ${esc(d.name)} <small>${d.types.join("/")}</small></button>`).join("")}</div>
        <p class="dv-note">${found.length ? `Showing ${found.length} of ${found[0].total}.` : "No species matches."}</p>`,
      ) +
      sec(
        sp
          ? `Create: #${dex} ${esc(S.name(dex))} <small>${G.DEX_BY[dex].types.join("/")} · roles ${roles.join(", ")}</small>`
          : "Create",
        sp
          ? row(
              `Level ${num("lvl", 5, 1, 100)}`,
              `Friendship ${num("friend", 20, 0, 100)}`,
              `Stamina ${num("stamina", 10, 0, 10)}`,
              sel(
                "pers",
                S.PERSONALITIES.map((x) => [x, x]),
                "Calm",
                "Personality",
              ),
              sel(
                "role",
                [
                  ...roles,
                  ...Object.keys(S.ROLES)
                    .filter((r) => !roles.includes(r))
                    .map((r) => r),
                ].map((r) => [r, r + (roles.includes(r) ? "" : " (forced)")]),
                roles[0],
                "Role",
              ),
              sel(
                "gender",
                [
                  ["", "gender: random"],
                  ["male", "male"],
                  ["female", "female"],
                ],
                "",
                "Gender",
              ),
              sel(
                "fate",
                [
                  ["", "fate: random"],
                  ["a", "fate A"],
                  ["b", "fate B"],
                ],
                "",
                "Fate",
              ),
            ) +
              row(
                sel(
                  "where",
                  [
                    ["park", "a park"],
                    ["storage", "Storage"],
                    ["waiting", "the waiting list"],
                  ],
                  "park",
                  "Where",
                ),
                sel("parkId", parkOpts(), p.sel, "Park"),
                chk("ignoreRoom", "ignore room and guest rules"),
                btn("monAdd", "Create", "", "gold"),
              )
          : `<p class="dv-note">Pick a species first.</p>`,
      ) +
      sec(
        "Bulk presets",
        row(
          sel("bulkPark", parkOpts(), p.sel, "Park"),
          ...T.MON_PRESETS.map((x) => btn("bulk", esc(x.name), x.id)),
          btn("heal", "Heal everyone"),
        ),
        "Each one goes to the chosen park, else a park with room, else Storage, else the waiting list.",
      ) +
      sec(
        "Edit a Pokémon",
        row(sel("editId", resOpts(), rid, "Pokémon")) +
          (cur
            ? row(
                `Level ${num("elvl", cur.lvl, 1, 100)}`,
                `Friendship ${num("efriend", Math.floor(cur.friend), 0, 100)}`,
                `Stamina ${num("estamina", cur.stamina, 0, 10)}`,
                sel(
                  "epers",
                  S.PERSONALITIES.map((x) => [x, x]),
                  cur.pers,
                  "Personality",
                ),
                sel(
                  "erole",
                  Object.keys(S.ROLES).map((r) => [r, r]),
                  cur.role,
                  "Role",
                ),
                sel(
                  "egender",
                  [
                    ["male", "male"],
                    ["female", "female"],
                  ],
                  cur.gender,
                  "Gender",
                ),
                sel(
                  "efate",
                  [
                    ["a", "fate A"],
                    ["b", "fate B"],
                  ],
                  cur.fate,
                  "Fate",
                ),
              ) +
              row(
                chk("ejob", "on a park job", !!cur.job),
                btn("monEdit", "Apply", "", "gold"),
                btn("monRemove", "Remove", "", "ghost"),
              ) +
              row(
                sel(
                  "ach",
                  mons1().map((a) => [a, a]),
                  mons1()[0],
                  "Achievement",
                ),
                btn("achSet", "Grant"),
                btn("achOff", "Take away"),
                btn("achClear", "Clear all of its achievements"),
                tag(Object.keys(cur.ach).length + " earned"),
              ) +
              row(
                inp("cntKey", {
                  ph: "counter (steps, train_atk...)",
                  size: 18,
                  label: "Counter name",
                }),
                num("cntVal", 0, 0, 1e6),
                btn("cnt", "Set counter"),
                tag(
                  Object.entries(cur.cnt)
                    .map(([k, v]) => k + "=" + v)
                    .join(" ") || "no counters",
                ),
              ) +
              row(
                sel(
                  "pach",
                  mons1().map((a) => [a, a]),
                  mons1()[0],
                  "Park achievement",
                ),
                btn("pachSet", "Grant to the park"),
                btn("pachOff", "Take away"),
                tag(Object.keys(p.ach).length + " park achievements"),
              )
            : `<p class="dv-note">Nobody to edit.</p>`),
      )
    ) + (D.nursery ? nurserySec() : "");
  }
  const mons1 = () => D.mons.achievements();

  // ================= section of the Pokémon tab: the Nursery and eggs (js/park/dev-nursery.js) =================

  function nurserySec() {
    const p = park(),
      pk = P.currentPark(p),
      Nu = P.Nursery,
      Cf = P.BreedingConfig;
    const eggs = Nu.eggs(p);
    const eggRows = eggs.length
      ? `<table class="dv-tbl"><tbody>${eggs
          .map(
            (e) =>
              `<tr data-egg-row="${e.id}"><th scope="row">#${e.id} ${esc(nameOf(e.dex))}</th><td>${e.prog}/${e.need} days ${tag(Nu.isReady(e) ? "ready" : Nu.etaText(Nu.etaSeconds(p, e)))} ${e.trait ? tag(Cf.TRAITS[e.trait].name) : ""} ${tag(e.pers)} ${tag(P.parkOf(p, e.park).name)}</td>
          <td class="dv-btns">${btn("egProg", "Ready", e.id + "|ready")}${btn("egProg", "Half", e.id + "|half")}${btn("egHatch", "Hatch now", e.id)}${btn("egScene", "Hatch with the scene", e.id)}${btn("egDel", "Remove", e.id)}</td></tr>`,
          )
          .join("")}</tbody></table>`
      : '<p class="dv-note">No eggs.</p>';
    const resList = p.residents.map((r) => [r.id, `#${r.id} ${P.nameOf(r)} ${r.gender === "male" ? "♂" : "♀"}`]);
    const a = +fv("egA", (p.residents[0] || {}).id || 0),
      b = +fv("egB", (p.residents[1] || {}).id || 0);
    const why = ui.egWhy;
    const check = ui.egCheck;
    return (
      sec(
        "Nursery and eggs",
        `<p class="dv-note">${esc(pk.name)}: ${Nu.hasNursery(pk) ? `Nursery level ${Nu.levelOf(pk)}, eggs ${Nu.slots(p, pk).used}/${Nu.slots(p, pk).total}` : "no Nursery (giving an egg builds one)"}. The scenario "Nursery lab" sets everything up.</p>` +
          eggRows +
          row(
            "Egg of",
            inp("egSp", { ph: "name or number", size: 14, label: "Egg species" }),
            sel("egTrait", [["", "no trait"], ...Cf.TRAIT_IDS.map((t) => [t, Cf.TRAITS[t].name])], "", "Trait"),
            sel("egPers", S.PERSONALITIES.map((x) => [x, x]), "Calm", "Personality"),
            `Progress ${num("egProgDays", 0, 0, 40)}`,
            chk("egReady", "ready"),
            btn("egGive", "Give the egg", "", "gold"),
          ) +
          row(`Days ${num("egDays", 10, 1, 300)}`, btn("egSkip", "Eggs develop (no tick)"), btn("egFF", "Fast-forward the park (real ticks)"), btn("egCool", "Reset all cooldowns")) +
          row(
            sel("egA", resList, a, "First parent"),
            sel("egB", resList, b, "Second parent"),
            btn("egPair", "Pair ignoring cooldowns and conditions"),
            btn("egExplain", "Show the game's reasons"),
          ) +
          (why ? `<ul class="dv-list" data-eg-why>${why.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
          row(btn("egCheck", "Breeding self-check (every breedable species)", "", "gold"), check ? tag(check.ok ? `OK: ${check.checked} species, ${check.eggs} egg species, ${check.ms} ms` : `${check.failures.length} failed`, check.ok ? "" : "bad") : "") +
          (check && !check.ok ? `<ul class="dv-list">${check.failures.slice(0, 20).map((x) => `<li>#${x.dex} ${esc(nameOf(x.dex))}: ${esc(x.why)}</li>`).join("")}</ul>` : ""),
      )
    );
  }

  // ================= tab: evolution =================

  function condLine(c) {
    return `<li class="${c.met ? "met" : "miss"}"><span aria-hidden="true">${c.met ? "✓" : "✗"}</span><span class="dv-sr">${c.met ? "met" : "missing"}:</span> ${esc(c.text)}${c.met ? "" : ` <em>${esc(c.reason || "")}</em>`}${c.deferred ? ` ${tag("not obtainable in the game yet", "bad")}` : ""}</li>`;
  }
  function tabEvo() {
    const p = park(),
      rid = +fv("evoId", ui.resId || (p.residents[0] || {}).id || 0),
      r = rid ? D.mons.find(p, rid) : null;
    let body = "";
    if (r) {
      const inBox = !!P.Storage.find(p, r.id) && !P.find(p, r.id);
      const v = D.evo.view(p, r);
      body = `<p>${sprite(r.dex)} <b>${esc(P.nameOf(r))}</b> #${r.dex} Lv ${r.lvl} friendship ${Math.floor(r.friend)} · gender ${r.gender} · fate ${r.fate} ${inBox ? tag("in Storage: send it to a park to evolve", "bad") : ""} · clock ${D.clock.info().time}</p>`;
      if (!v.groups.length)
        body += `<p class="dv-note">${esc(S.name(r.dex))} does not evolve.</p>`;
      for (const g of v.groups)
        for (const e of g.edges) {
          const triggers = G.Evolution.optionsFor(r.dex)[e.index].triggers;
          body += `<div class="dv-edge ${e.met ? "ok" : "bad"}"><h4>${esc(S.name(r.dex))} → ${sprite(g.to, 28)} ${esc(g.name)} <small>edge ${e.index} · ${triggers.join(" + ")}</small> ${e.met ? tag("READY", "ok") : tag("NOT READY", "bad")} ${g.cap.ok ? "" : tag("no room", "bad")}</h4>
            <ul class="dv-conds">${e.conditions.map(condLine).join("")}</ul>
            ${g.cap.ok ? "" : `<p class="dv-note">${esc(g.cap.why)}</p>`}
            ${row(btn("evoReady", "Make ready", r.id + "|" + e.index), btn("evoNow", "Evolve now (confirm screen)", r.id + "|" + g.to + "|" + e.index, "gold"))}</div>`;
        }
    } else body = '<p class="dv-note">Create or pick a resident first.</p>';
    const run = ui.evoRun;
    return (
      sec(
        "Tester",
        row(sel("evoId", resOpts(), rid, "Pokémon"), btn("evoPick", "Show")) +
          body,
        "Make ready sets exactly the missing level, friendship, items, habitat, achievements, time and weather. Evolve now opens the real confirmation (the Evolution screen).",
      ) +
      sec(
        "Self-check: every edge of the data",
        row(
          btn("evoAll", `Run all ${D.evo.allEdges().length} edges`, "", "gold"),
          `<span class="dv-note">Builds the state for each edge in a scratch copy of the sandbox, evolves through the real rule and checks the result. Nothing in the sandbox changes.</span>`,
        ) +
          (run
            ? `<p class="${run.fail.length ? "dv-msg bad" : "dv-msg ok"}" role="status">${run.pass}/${run.total} passed, ${run.fail.length} failed, ${run.deferred} of the passes use achievements that cannot be earned in the game yet (granted directly) · ${run.ms} ms</p>
              <table class="dv-table"><tr><th>Trigger</th><th>Pass</th><th>Fail</th></tr>${Object.entries(
                run.byTrigger,
              )
                .map(
                  ([k, v]) =>
                    `<tr><td>${k}</td><td>${v.pass}</td><td>${v.fail}</td></tr>`,
                )
                .join("")}</table>
              ${run.fail.length ? `<ul class="dv-list">${run.fail.map((f) => `<li><b>${esc(f.name)}</b> (edge ${f.index}): ${esc(f.reason)}</li>`).join("")}</ul>` : ""}`
            : ""),
      )
    );
  }

  // ================= tab: expedition =================

  /**
   * READ-ONLY: the wild pool of the park chosen above for a rank, weather and hour, with each species' tier, weight, gate and
   * condition, which ones the chosen context lets through (✓) and the trail one seed would give. Changes nothing.
   */
  function wildPoolsSec(pk) {
    const rank = +fv("wRank", E.rank(park().rep)) || 1,
      weather = fv("wWeather", "clear"),
      hour = fv("wHour", String(P.Wild.hourAt()));
    const v = D.expedition.wildPools({
      park: pk.id,
      biome: fv("wBiome", ""),
      q: fv("wQ", ""),
      tier: fv("wTier", ""),
      eligible: !!fv("wOk", false),
      rank,
      weather,
      hour: +hour,
      seed: +fv("wSeed", 1) || 1,
    });
    if (!v.ok) return sec("Wild pools", `<p class="dv-msg bad">${esc(v.why)}</p>`);
    const mark = (b) => (b ? "✓" : "✗");
    const body = v.rows
      .map(
        (r) =>
          `<tr class="${r.meets.ok ? "" : "dv-off"}"><td>#${r.dex} ${esc(r.name)}${r.sighting ? " ★" : ""}${r.onTrail ? " ◆" : ""}</td><td>${esc(P.WildConfig.TIER[r.tier].label)}</td><td>${r.w}</td><td>${mark(r.meets.rank)} rank ${r.rank}</td><td>${r.when ? mark(r.meets.when) + " " + esc(r.when) : "always"}</td><td>${esc(r.temper)}</td></tr>`,
      )
      .join("");
    const WCfg = P.WildConfig;
    const kind = v.open ? "" : " (not open)";
    return sec(
      `Wild pools (read-only): ${esc((B.get(v.biome) || { name: v.biome }).name)}${kind}`,
      row(
        sel("wBiome", [["", "this park's biome"], ...WCfg.ALL.map((b) => [b, b])], "", "Biome"),
        sel("wTier", [["", "all tiers"], ...WCfg.TIERS.map((t) => [t, WCfg.TIER[t].label])], "", "Tier"),
        inp("wQ", { ph: "search name or #", size: 14, label: "Search" }),
        chk("wOk", "only what the context lets through"),
      ) +
      row(
        sel("wRank", [1, 2, 3, 4, 5].map((n) => [n, "rank " + n]), E.rank(park().rep), "Rank"),
        sel("wWeather", T.WALK_WEATHER.filter(Boolean).map((w) => [w, w]), "clear", "Weather"),
        sel("wHour", Array.from({ length: 24 }, (_, h) => [h, h + ":00"]), P.Wild.hourAt(), "Hour"),
        `Seed ${num("wSeed", 1, 1, 2147483646)}`,
        btn("wShow", "Show the trail"),
      ) +
        `<p class="dv-note">${v.rows.length === v.total ? `${v.total} species` : `${v.rows.length} of ${v.total} species shown`}: ${P.WildConfig.TIERS.map((t) => `${v.count[t]} ${P.WildConfig.TIER[t].label}`).join(", ")}. Trail of seed ${v.ctx.seed} (◆): ${v.trail.map((e) => esc(nameOf(e.dex)) + " (" + P.WildConfig.TIER[e.tier].label + ")").join(", ") || "none"}. Rare sighting (★): ${v.rare ? esc(nameOf(v.rare.dex)) + " (" + P.WildConfig.TIER[v.rare.tier].label + ")" : "none"}.</p>` +
        `<div class="dv-scroll"><table class="dv-table"><tr><th>Species</th><th>Tier</th><th>Weight</th><th>Gate</th><th>Condition</th><th>Temper</th></tr>${body}</table></div>`,
      "Rows with ✗ are not let through by the chosen rank, weather or hour; the others are the candidates the trail is drawn from.",
    );
  }

  function tabExp() {
    const p = park(),
      X = D.expedition,
      s = X.session,
      dbg = X.debug,
      ov = dbg.overlay;
    const pk = P.parkOf(p, fv("xPark", p.sel)) || P.currentPark(p);
    const roleOpts = Object.keys(S.ROLES).map((r) => [r, r]);
    const live = s
      ? sec(
          "Live walk",
          row(...T.TELEPORTS.map((t) => btn("tp", esc(t.label), t.id))) +
            row(
              btn("xOpen", "Open every obstacle"),
              btn("xSpawn", "Spawn a landmark", "landmark"),
              btn("xSpawn", "Spawn an injured Pokémon", "injured"),
            ) +
            row(
              `Force an encounter:`,
              inp("fSp", {
                ph: "species number or name",
                size: 14,
                label: "Species",
              }),
              sel(
                "fTemper",
                T.TEMPERS.map((t) => [t, t]),
                "curious",
                "Temperament",
              ),
              chk("fAmb", "ambushed"),
              btn("xForce", "Meet it now", "", "gold"),
            ) +
            row(
              `Finish now:`,
              ...T.OUTCOMES.map((o) =>
                btn("xFinish", o, o, o === "returned" ? "gold" : ""),
              ),
            ),
          `Seed ${s.seed} · ${s.biome} · tile ${Math.floor(s.leader().x / 32)},${Math.floor(s.leader().y / 32)} · energy ${s.pool.toFixed(0)}/${s.poolMax}`,
        )
      : "";
    return (
      (p.expedition && !s
        ? sec(
            "An expedition is stored",
            `<p>An expedition record exists (${esc(p.expedition.region)}). ${btn("xResume", "Resume it", "", "gold")} ${btn("xCancel", "Cancel it (team stays home)", "", "ghost")} ${btn("xRecall", "Call it home (real mapping)", "", "ghost")}</p>`,
          )
        : "") +
      live +
      sec(
        "Start an expedition",
        row(
          sel("xPark", parkOpts(), pk.id, "Park (any biome)"),
          sel(
            "xRegion",
            [
              ["", "region of the park"],
              ...X.regions().map((r) => [r.id, r.name]),
            ],
            "",
            "Region",
          ),
          `Seed ${num("xSeed", "", 1, 2147483646).replace('value=""', 'placeholder="random" value=""')}`,
          sel(
            "xWeather",
            X.weathers().map((w) => [w, w || "weather of the park"]),
            "",
            "Weather",
          ),
          sel(
            "xHour",
            [
              ["", "hour of the park clock"],
              ...Array.from({ length: 24 }, (_, h) => [h, h + ":00"]),
            ],
            "",
            "Hour at departure",
          ),
        ) +
          row(
            `Team:`,
            sel("xT0", [["", "auto"], ...resOpts()], "", "Member 1"),
            sel("xT1", [["", "auto"], ...resOpts()], "", "Member 2"),
            sel("xT2", [["", "auto"], ...resOpts()], "", "Member 3"),
          ) +
          row(
            `Auto roles:`,
            ...[0, 1, 2].map((i) =>
              sel(
                "xR" + i,
                roleOpts,
                T.TEAM_BALANCED[i],
                "Auto role " + (i + 1),
              ),
            ),
            `<span class="dv-note">an auto team is three new test residents (level 10+); a role the species does not list is forced</span>`,
          ) +
          row(
            `Balls:`,
            ...P.Balls.TIERS.map(
              (t) => `${t} ${num("xb" + t, t === "poke" ? 8 : 0, 0, 8)}`,
            ),
            `Medicine ${num("xsmedicine", 0, 0, 3)} Bait ${num("xsbait", 0, 0, 3)} Tools ${num("xstools", 0, 0, 3)}`,
          ) +
          row(
            btn("xStart", "Start the expedition", "", "gold"),
            `<span class="dv-note">Uses the real start rule from any park, whatever its biome. The weather and the hour (night = 20:00-05:59) choose the trip's wild Pokémon at departure: see Wild pools below.</span>`,
          ),
      ) +
      wildPoolsSec(pk) +
      sec(
        "Debug options (live)",
        row(
          chk("dReveal", "reveal the whole map (no fog)", dbg.reveal).replace(
            "<input",
            `<input data-dv="dbg" data-arg="reveal" `,
          ),
          chk("dInf", "infinite energy and stamina", dbg.infinite).replace(
            "<input",
            `<input data-dv="dbg" data-arg="infinite" `,
          ),
          chk("dHaz", "no hazard damage", dbg.noHazards).replace(
            "<input",
            `<input data-dv="dbg" data-arg="noHazards" `,
          ),
          chk(
            "dFree",
            "free abilities (no cooldown)",
            dbg.freeAbilities,
          ).replace("<input", `<input data-dv="dbg" data-arg="freeAbilities" `),
        ) +
          row(
            `Speed:`,
            ...T.SPEEDS.map((v) =>
              btn("dSpeed", "x" + v, v, dbg.speed === v ? "gold" : ""),
            ),
          ) +
          row(
            chk("oOn", "debug overlay", ov.on).replace(
              "<input",
              `<input data-dv="ovl" data-arg="on" `,
            ),
            ...["grid", "reach", "spawn", "ai", "ids", "fps"].map((k) =>
              chk(
                "o_" + k,
                {
                  grid: "tile grid",
                  reach: "reachability",
                  spawn: "spawn areas",
                  ai: "wild AI cones and states",
                  ids: "seed and ids",
                  fps: "FPS and frame time",
                }[k],
                ov[k],
              ).replace("<input", `<input data-dv="ovl" data-arg="${k}" `),
            ),
          ),
      )
    );
  }

  // ================= tab: catch lab =================

  const catchCfg = () => ({
    dex: +fv("cDex", T.CATCH_DEFAULT.dex) || 25,
    lvl: +fv("cLvl", T.CATCH_DEFAULT.lvl),
    temper: fv("cTemper", T.CATCH_DEFAULT.temper),
    hpPct: +fv("cHp", T.CATCH_DEFAULT.hpPct),
    trust: +fv("cTrust", 0),
    ambushed: !!fv("cAmb", false),
    calmed: !!fv("cCalm", false),
    park: fv("cPark", park().sel),
    balls: Object.fromEntries(
      P.Balls.TIERS.map((t) => [t, +fv("cb" + t, T.CATCH_DEFAULT.balls[t])]),
    ),
  });
  function oddsTable(o) {
    if (!o || !o.ok) return o ? `<p class="dv-msg bad">${esc(o.why)}</p>` : "";
    return `<p class="dv-note">Wild #${o.enc.dex} ${esc(nameOf(o.enc.dex))} Lv ${o.enc.lvl}, ${o.enc.hp}/${o.enc.maxHp} HP, ${o.enc.temper}. Befriend (no ball): <b>${Math.round(o.peaceful.value * 100)}%</b> ${esc(o.peaceful.label)}</p>
      <table class="dv-table"><tr><th>Ball</th><th>Odds</th><th>Factors</th></tr>${P.Balls.TIERS.map(
        (t) => {
          const x = o.tiers[t];
          return `<tr><th scope="row">${esc(P.Balls.BALLS[t].name)}</th><td>${Math.round(x.value * 100)}%</td><td>${x.blocked ? esc(x.blocked) : x.factors.map((f) => `${f.v >= 0 ? "+" : ""}${f.v}% ${esc(f.text)}`).join("<br>")}</td></tr>`;
        },
      ).join("")}</table>`;
  }
  function tabCatch() {
    const sim = ui.sim;
    return (
      sec(
        "Setup",
        row(
          `Species ${inp("cDex", { type: "number", d: T.CATCH_DEFAULT.dex, min: 1, max: 9999, size: 5 })}`,
          `Level ${num("cLvl", T.CATCH_DEFAULT.lvl, 1, 100)}`,
          sel(
            "cTemper",
            T.TEMPERS.map((t) => [t, t]),
            T.CATCH_DEFAULT.temper,
            "Temperament",
          ),
          `HP % ${num("cHp", 100, 1, 100)}`,
          `Trust ${num("cTrust", 0, 0, 100)}`,
          chk("cAmb", "ambushed"),
          chk("cCalm", "calmed first"),
        ) +
          row(
            `Balls in the bag:`,
            ...P.Balls.TIERS.map(
              (t) => `${t} ${num("cb" + t, T.CATCH_DEFAULT.balls[t], 0, 99)}`,
            ),
          ) +
          row(
            sel("cPark", parkOpts(), park().sel, "Park (its weather counts)"),
            btn("cOdds", "Show the odds"),
            btn("cSim", `Simulate ${T.SIM.throws} throws`),
            btn("cOpen", "Open the catch scene", "", "gold"),
          ) +
          `<span class="dv-note">The scene uses a test team of three (new residents in the park). The simulation uses the real throw rule and a seeded RNG (seed ${T.SIM.seed}): the same setup gives the same numbers.</span>`,
      ) +
      sec("Odds math", oddsTable(ui.odds)) +
      (sim && sim.ok
        ? sec(
            "Simulation",
            `<table class="dv-table"><tr><th>Ball</th><th>Odds shown</th><th>Caught</th><th>Rate</th></tr>${sim.rows.map((r) => `<tr><th scope="row">${esc(P.Balls.BALLS[r.tier].name)}</th><td>${Math.round(r.odds * 100)}%</td><td>${r.blocked ? "cannot be thrown" : r.caught + "/" + r.throws}</td><td>${r.blocked ? "-" : (r.rate * 100).toFixed(1) + "%"}</td></tr>`).join("")}</table>`,
          )
        : sim
          ? `<p class="dv-msg bad">${esc(sim.why)}</p>`
          : "")
    );
  }

  // ================= tab: tools =================

  function tabTools() {
    const p = park(),
      cap = P.Storage.capacity(p);
    return (
      sec(
        "Storage",
        row(
          tag(`box ${cap.used}/${cap.total} slots`),
          btn("fillBox", "Fill the box", "full"),
          btn("fillBox", "Leave 3 free", "-3"),
          btn("buyStorage", "Buy 1 expansion (rule, costs coins)", "1"),
          btn("buyStorage", "Buy all", "9"),
        ) +
          row(
            btn("res", "Max expansions (set)", "boxBuys|max"),
            btn("clearBox", "Empty the box", "", "ghost"),
          ),
      ) +
      sec(
        "Bag",
        row(
          btn("bagFill", "Fill every supply and material", ""),
          btn("bagZero", "Zero them", "", "ghost"),
        ),
      ) +
      sec(
        "Edit mode and size",
        row(
          btn("rank", "Rank 5 (decoration budget)", 5),
          btn("expandAll", "Expand every park to the maximum"),
          btn("editGo", "Jump into edit mode", "", "gold"),
        ) +
          row(
            num("decorN", T.DECOR_STRESS, 1, 300),
            sel("decorPark", parkOpts(), p.sel, "Park"),
            btn("decor", "Import decoration objects (performance test)"),
            `<span class="dv-note">Objects are checked by the real edit-mode rules: the count that fits may be lower.</span>`,
          ),
      ) +
      sec(
        "Performance meter",
        row(
          chk(
            "perfOn",
            "show the meter (FPS, frame time p50 / p95 over 5 s)",
            ui.perf,
          ).replace("<input", `<input data-dv="perf" `),
        ),
      ) +
      sec("Survivor link", '<p class="dv-note">The sandbox plays the PokéSurvivor side with a fake Survivor save. The scenario "Link lab" sets it up.</p>') +
      tabLnk() + // the link lab (js/park/dev-link.js), sections of Tools
      tabShiny() + // the Shiny lab (js/park/dev-shiny.js)
      tabRequests() + // the visitor requests lab (js/park/dev-requests.js)
      (D.research ? tabResearch() : "") + // the research lab (js/park/dev-research.js)
      (D.legends ? tabLegends() : "") + // the Legends lab (js/park/dev-legends.js)
      (D.bond ? tabBond() : "") // the Bond lab (js/park/dev-bond.js)
    );
  }

  // ================= the Bond lab (Tools) =================

  /** The favourite partner and the dialogue of the sandbox: the partner and the tier of every resident, the moments, every line of any cell, the self-check and 1000 selections. */
  function tabBond() {
    const k = D.bond,
      st = k.state(),
      BC = P.BondConfig,
      DC = P.DialogueConfig;
    const rows = st.residents
      .map(
        (r) => `<tr data-bd-res="${r.id}"><td>#${r.id} <b>${esc(r.name)}</b> ${r.partner ? tag("partner", "ok") : ""}${r.stored ? tag("storage") : ""}<br><span class="dv-note">${esc(nameOf(r.dex))} · ${esc(r.pers)}</span></td>
          <td>friendship ${r.friend}<br>${tag("tier " + r.tier + ": " + BC.TIERS[r.tier].name)}</td>
          <td><span class="dv-note">seen bits ${r.seen} · memories: ${r.memories.length ? r.memories.join(", ") : "none"}</span></td>
          <td>${r.partner ? btn("bdClear", "Clear partner", "", "ghost") : btn("bdPartner", "Make partner", r.id, "ghost")} ${[0, 1, 2, 3].map((t) => btn("bdTier", "Tier " + t, r.id + ":" + t, "ghost")).join(" ")} ${btn("bdReset", "Forget tiers", r.id, "ghost")}</td></tr>`,
      )
      .join("");
    const persOpts = DC.PERSONALITIES.map((x) => [x, x]),
      tierOpts = BC.TIERS.map((t) => [t.id, `${t.id} ${t.name}`]),
      evOpts = Object.keys(DC.EVENTS).map((e) => [e, e + (DC.EVENTS[e].common ? " (common)" : "")]);
    const out = ui.bdOut;
    const chk2 = ui.bdCheck;
    return (
      sec(
        "Bond lab: the partner and the tiers",
        `<p class="dv-note" data-bd-state>Partner: ${st.partner != null ? "#" + st.partner : "nobody"} · Dialogue moments: ${st.moments ? "on" : "off"} · moments waiting: ${st.waiting}</p>` +
          `<table class="dv-table" data-bd-table><tr><th>Resident</th><th>Bond</th><th>Moments</th><th>Do it through the rules</th></tr>${rows}</table>` +
          row(sel("bdRes", resOpts(), st.residents[0] ? st.residents[0][0] || st.residents[0].id : "", "Resident"), sel("bdMomentTier", [[1, "1 Friend"], [2, "2 Close friend"], [3, "3 Best friend"]], 1, "Tier"), btn("bdQueue", "Queue the moment (plays when nothing blocks)"), btn("bdView", "Open the moment now", "", "gold"), num("bdFriend", 50, 0, 100), btn("bdFriend", "Set friendship")),
        "Raising a friendship past a tier through the commit writes the history line, the memory and queues the moment, exactly like the game. Forget tiers brings the friendship under the first tier, so the moments come again.",
      ) +
      sec(
        "Lines: every line of a cell",
        row(sel("bdPers", persOpts, "Calm", "Personality"), sel("bdTier", tierOpts, 1, "Tier"), sel("bdEvent", evOpts, "tap", "Event"), num("bdN", 0, 0, 999), btn("bdLines", "List the lines", "", "gold"), btn("bdSay", "Say one (counter n)")) +
          (out ? `<div data-bd-out><p class="dv-note">${esc(out.title)}</p>${out.body}</div>` : ""),
        "A cell is (personality, bond tier, event). The tier picks the tone group: common events a / b / c (tier 0 / 1-2 / 3), rare events lo / hi (tiers 0-1 / 2-3).",
      ) +
      sec(
        "Validate the tables and see the variety",
        row(btn("bdCheck", "Validate the tables", "", "gold"), btn("bdSim", "1000 selections of the cell above"), btn("bdSelf", "Self-check: every cell, 1000 selections each")) +
          (chk2
            ? `<div data-bd-check class="dv-msg ${chk2.ok ? "ok" : "bad"}">${esc(chk2.text)}${chk2.problems && chk2.problems.length ? `<br>${chk2.problems.slice(0, 40).map(esc).join("<br>")}` : ""}</div>`
            : ""),
        "Every cell needs 3 lines (common events) or 2 (rare ones); no line over 90 characters, no stray placeholder, no forbidden word, no duplicate; the moment scripts have 3 or 4 lines and about 40 words.",
      )
    );
  }

  // ================= the Legends lab (Tools) =================

  /** The legend trails of the sandbox: every trail with its steps (fulfilled through the rules, one at a time or all), the trust of a scene, the clock and the self-check. */
  function tabLegends() {
    const k = D.legends,
      st = k.state();
    const rows = st.cards
      .map((c) => {
        return `<tr data-lg="${c.id}"><td><b>${esc(c.name)}</b><br><span class="dv-note">${esc(c.id)} · ${esc(c.guardian)} · rank ${c.rank} · ${esc(c.biomeName)}</span></td>
          <td>${tag(c.state, c.state === "done" ? "ok" : c.state === "locked" ? "bad" : "")}<br><span class="dv-note">stage ${c.stage}${c.rec ? ` · clues ${c.rec.clues.length} · tryDay ${c.rec.tryDay} · wait ${c.rec.wait}` : ""}</span></td>
          <td>${c.objectives.map((o) => `<span class="dv-note">${o.done ? "✓" : "·"} ${esc(o.title)} (${o.have}/${o.need})</span>`).join("<br>")}</td>
          <td>${btn("lgStep", "Gate", c.id + ":gate", "ghost")} ${btn("lgStep", "Start", c.id + ":start", "ghost")} ${btn("lgStep", "Restore", c.id + ":restore", "ghost")} ${btn("lgStep", "Clues", c.id + ":clues", "ghost")} ${btn("lgStep", "Answer", c.id + ":answer", "ghost")} ${btn("lgStep", "Habitat", c.id + ":habitat", "ghost")}<br>
            ${btn("lgAll", "Complete all steps", c.id, "gold")} ${btn("lgForce", "Force the encounter", c.id)} ${btn("lgShrine", "Place the shrine", c.id, "ghost")} ${btn("lgSpawn", "Spawn the guardian", c.id, "ghost")} ${btn("lgReset", "Reset", c.id, "ghost")}</td></tr>`;
      })
      .join("");
    const ck = ui.lgCheck;
    return (
      sec(
        "Legends lab: the trails",
        `<p class="dv-note" data-lg-state>${st.done}/${st.total} guardians · park day ${st.day} · local day ${st.today} (moved ${st.offset})</p>` +
          `<table class="dv-table" data-lg-table><tr><th>Trail</th><th>State</th><th>Objectives</th><th>Do it through the rules</th></tr>${rows}</table>`,
        "Each button does what the step asks, with the game's own rule functions (the Pokédex, the edit rules, a real expedition and trust scene): nothing writes a result. Force the encounter fulfils steps 1 to 3 and starts the guardian trip from its park: Continue the expedition from Expedition.",
      ) +
      sec(
        "Trust, time and the self-check",
        row(num("lgTrust", 80, 0, 100), btn("lgSetTrust", "Set the trust of the scene on screen"), btn("lgDay", "Local day +1 (it answers again)", "", "ghost"), btn("lgCheck", "Self-check: every trail from a fresh sandbox", "", "gold")) +
          (ck
            ? `<p class="dv-msg ${ck.ok ? "ok" : "bad"}" data-lg-check>${ck.trails.length} trails checked: ${ck.ok ? "the tables are sound and every trail was completed through the real rules (a guardian resident with legend, housed, once, not releasable, the save round-trips)" : "PROBLEMS"}${ck.problems.length ? `<br>${ck.problems.map(esc).join("<br>")}` : ""}</p>`
            : ""),
        "Builds a scratch park for each of the fifteen trails and runs the five steps in order; the sandbox is not touched.",
      )
    );
  }

  // ================= the research lab (Tools) =================

  /** The research tree of the sandbox: the Lab of each park, every node (buy ignoring the price, take away), the effect totals and the self-check. */
  function tabResearch() {
    const k = D.research,
      st = k.state();
    const nodes = st.nodes
      .map(
        (n) =>
          `<tr data-rs-node="${n.id}"><td><b>${esc(n.name)}</b><br><span class="dv-note">${esc(n.id)} · ${esc(n.branch)} · tier ${n.tier}${n.req.length ? " · needs " + esc(n.req.join(", ")) : ""}</span></td>
            <td>${tag(n.status, n.status === "bought" ? "ok" : n.status === "locked" ? "bad" : "")}</td><td>${n.price.rp} rp${n.price.coins ? `, ${n.price.coins} coins` : ""}<br><span class="dv-note">${esc(n.short)}</span></td>
            <td>${n.status === "bought" ? btn("rsOff", "Take away", n.id, "ghost") : btn("rsBuy", "Buy (ignore the price)", n.id)}${n.status !== "bought" && !n.ok && n.why ? `<br><span class="dv-note">${esc(n.why)}</span>` : ""}</td></tr>`,
      )
      .join("");
    const totals = st.totals
      .map((t) => `<tr data-rs-key="${t.key}"><th scope="row">${esc(t.key)}</th><td>${t.neutral ? tag("none", "") : tag(String(t.value), "ok")}</td><td class="dv-note">${t.kind === "mul" ? "multiplier" : "added"} · ${t.min} to ${t.max} · ${esc(t.where)}</td></tr>`)
      .join("");
    const chk2 = ui.rsCheck;
    const sm = ui.rsSim;
    const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : 0);
    const pace = sm
      ? `<table class="dv-table" data-rs-sim><tr><th>Hours of play</th><th>Research an hour</th></tr>${[[0, 3], [3, 10], [10, 40], [40, 100], [100, 200]]
          .filter(([a]) => a < sm.hours)
          .map(([a, b]) => `<tr><th scope="row">${a + 1} to ${Math.min(b, sm.hours)}</th><td>${avg(sm.perHour.slice(a, b))}</td></tr>`)
          .join("")}</table>
        <p class="dv-note">By source over ${sm.hours} hours: ${Object.entries(sm.bySource).map(([k, v]) => `${esc(k)} ${v}`).join(" · ")}. Species seen ${sm.species.seen}, won ${sm.species.caught}.</p>
        <table class="dv-table"><tr><th>Milestone (the shipped prices x${sm.params.priceMul})</th><th>Hours of play</th></tr>${Object.entries(sm.hoursTo).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v == null ? "not in " + sm.hours + " h" : v}</td></tr>`).join("")}</table>`
      : "";
    return (
      sec(
        "Research lab: the tree",
        row(
          sel("rsPark", parkOpts(), park().sel, "Park"),
          sel("rsLevel", [[0, "no Lab"], [1, "level 1"], [2, "level 2"], [3, "level 3"]], 3, "Lab level"),
          btn("rsLab", "Set the Lab (free, the park grows if it must)"),
          num("rsRp", 100, -1000, 100000),
          btn("rsGive", "Give research"),
        ) +
          row(
            btn("rsAll", "Buy all (ignore the price)", "", "gold"),
            btn("rsReset", "Reset (keep the research points)", "0", "ghost"),
            btn("rsReset", "Reset and give the research back", "1", "ghost"),
            tag(`${st.summary.done}/${st.summary.total} researched · ${st.rp} research · spent ${st.spent} of ${st.tree.rp} · coins ${st.tree.coins}`),
            tag(st.labs.map((l) => `${l.name}: ${l.level ? "Lab " + l.level : "no Lab"}`).join(" · ")),
          ) +
          `<table class="dv-table" data-rs-tree><tr><th>Node</th><th>State</th><th>Price and effect</th><th></th></tr>${nodes}</table>`,
        "Buy takes the node and the ones it needs (a lone node would be repaired away by the save), ignoring the price and the Lab level. Take away also takes the nodes that need it.",
      ) +
      sec(
        "Research lab: effect totals and self-check",
        `<table class="dv-table" data-rs-totals><tr><th>Key</th><th>Total</th><th>Kind, bounds, where it is read</th></tr>${totals}</table>` +
          row(btn("rsCheck", "Self-check: the table and every key applied at its hook", "", "gold"), chk2 ? tag(chk2.ok ? `OK: ${chk2.checked} nodes, ${chk2.keys} keys, ${chk2.ms} ms` : `${chk2.failures.length} problems`, chk2.ok ? "ok" : "bad") : "") +
          (chk2 && !chk2.ok ? `<ul class="dv-list">${chk2.failures.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "") +
          (chk2 && chk2.ok ? `<p class="dv-note" data-rs-applied>${Object.entries(chk2.applied).map(([key, v]) => `${esc(key)}: ${esc(String(v[0]))} to ${esc(String(v[1]))}`).join(" · ")}</p>` : ""),
        "Every key is read on scratch games (the sandbox is not touched): buying its node(s) must change what the park's own rule reads, and a game with nothing bought must read the plain number.",
      ) +
      sec(
        "Research lab: the pace of research",
        row(num("rsHours", 60, 1, 200), `Trips an hour ${num("rsTrips", 2, 1, 6)}`, `Price x ${num("rsMul", 1, 1, 20)}`, btn("rsSim", "Simulate the research a normal player earns", "", "gold")) + pace,
        "A seeded model of play made of the game's own trails, catch pay, Pokédex steps, request table and release table (Wild.forDeparture, DexConfig, RequestsConfig, Economy.RELEASE). It only reports: no source is changed and the sandbox is not touched. Research spent on other sinks is not subtracted.",
      )
    );
  }

  // ================= the visitor requests lab (Tools) =================

  /** The visitor board of a park with every parameter, the time controls, the counters and the generator report. */
  function tabRequests() {
    const k = D.requests,
      C = P.RequestsConfig;
    const st = k.state(fv("rqPark", park().sel));
    const li = st.slots
      .map(
        (s) =>
          `<tr data-rq="${s.i}"><td>${s.i + 1}</td><td><b>${esc(s.tpl)}</b><br><span class="dv-note">tier ${s.tier} · rank ${s.rk}</span></td><td><code>${esc(JSON.stringify(s.params))}</code><br><span class="dv-note">base <code>${esc(JSON.stringify(s.base))}</code></span></td>
            <td>${esc(s.title)}<br><span class="dv-note">${s.have}/${s.need} (${Math.round(s.frac * 100)}%) · ${s.state}${s.latched ? " · latched" : ""} · ${s.feasible ? "feasible" : "NOT FEASIBLE"}</span></td>
            <td>${esc(s.reward.coins)} coins${s.reward.rp ? `, ${s.reward.rp} rp` : ""}${s.reward.rep ? `, +${s.reward.rep} rep` : ""}${s.reward.berries ? `, ${s.reward.berries} berries` : ""}${s.reward.itemName ? `, ${esc(s.reward.itemName)}` : ""}</td>
            <td>${btn("rqComplete", "Complete", s.i)} ${btn("rqClaim", "Claim", s.i, "gold")} ${btn("rqReroll", "Reroll (no limit)", s.i)} ${btn("rqRemove", "Remove", s.i, "ghost")}</td></tr>`,
      )
      .join("");
    const g = ui.rqGen,
      ck = ui.rqCheck;
    const spread = (o) =>
      Object.entries(o)
        .sort((a, b) => b[1] - a[1])
        .map(([n, v]) => `${esc(n)} ${v}`)
        .join(" · ");
    return (
      sec(
        "Visitor requests lab: the board",
        row(sel("rqPark", parkOpts(), park().sel, "Park"), btn("rqWelcome", "Build the Welcome Center here (free)", "", "ghost"), btn("rqResetBoard", "Throw the board away (a new one is made)", "", "ghost")) +
          `<p class="dv-note" data-rq-state>${esc(st.park)} (${esc(st.biome)}) · rank ${st.rank} · board size ${st.size} · requests claimed ${st.done} · park day ${st.day} · local day ${st.today} (moved ${st.offset}) · rerolls today ${st.reroll.used}/${st.reroll.max} (next ${st.reroll.free ? "free" : st.reroll.cost + " coins"}) · reputation from requests today ${st.rep.today}/${st.rep.cap} · counters ${esc(JSON.stringify(st.cnt))}</p>` +
          (st.locked
            ? `<p class="dv-note">${esc(st.why)}</p>`
            : `<table class="dv-table" data-rq-board><tr><th>#</th><th>Template</th><th>Parameters</th><th>Request and progress</th><th>Reward</th><th></th></tr>${li}</table>`),
        "Complete marks a request as met (it stays to claim, like a real one). Claim and Reroll use the real rules; Reroll here has no daily limit and no price.",
      ) +
      sec(
        "Move time and count events",
        row("Park day", num("rqDay", st.day, 0, 1e9), btn("rqDay", "Set"), "Local day", btn("rqToday", "-1", "-1", "ghost"), btn("rqToday", "+1", "1"), btn("rqToday", "Back to today", "0", "ghost")) +
          row(...C.COUNTERS.map((c) => btn("rqBump", "+1 " + c, c, "ghost"))),
        "The park day decides what the next draws are (seed, day, slot); the local day decides the free reroll and the reputation limit of a day. Counters are what the event requests measure.",
      ) +
      sec(
        "Generator: many boards",
        row(sel("rqBiome", k.BIOMES.map((b) => [b, b]), "meadow", "Biome"), sel("rqRank", [1, 2, 3, 4, 5].map((r) => [r, "rank " + r]), 3, "Rank"), num("rqN", 1000, 10, 20000), btn("rqGen", "Generate and check", "", "gold"), btn("rqCheck", "Self-check all biomes and ranks")) +
          (g
            ? `<p class="dv-msg ${g.ok ? "ok" : "bad"}" data-rq-gen>${g.boards} boards (${g.requests} requests) in ${esc(g.biome)} at rank ${g.rank}: ${g.ok ? "all feasible, new, unique and deterministic" : g.bad.length + " problems"} · empty boards ${g.empty} · sizes ${esc(JSON.stringify(g.sizes))} · tiers ${esc(JSON.stringify(g.tiers))}<br>Templates: ${spread(g.kinds)}<br>By state: ${spread(g.perState)}${g.bad.length ? `<br>${g.bad.map(esc).join("<br>")}` : ""}</p>`
            : "") +
          (ck
            ? `<p class="dv-msg ${ck.ok ? "ok" : "bad"}" data-rq-check>${ck.cells} cells (10 biomes x 5 ranks): ${ck.boards} boards, ${ck.requests} requests, ${ck.empty} empty · ${ck.ok ? "every request feasible, new, unique and deterministic; every template appears" : "PROBLEMS"} · ${spread(ck.spread)}${ck.missing.length ? `<br>Never generated: ${esc(ck.missing.join(", "))}` : ""}${ck.bad.length ? `<br>${ck.bad.map(esc).join("<br>")}` : ""}</p>`
            : ""),
        "Builds scratch parks in seven states (empty, with residents, no Nursery, a Nursery and an egg, stocked Storage, crowded, poor) and draws boards from many seeds and park days. The sandbox is not touched.",
      )
    );
  }

  // ================= the Shiny lab (Tools) =================

  /** The Shiny lab: the Shiny Sign, the forced shiny, shiny residents and eggs, a forced shiny encounter and the N-trip simulator. */
  function tabShiny() {
    const k = D.shiny,
      st = k.state(),
      SC = P.ShinyConfig;
    const sim = ui.shSim;
    const hist = sim
      ? sim.histogram.map(([a, b, n]) => `<tr><td>${a}-${b}</td><td>${n}</td><td><i class="dv-bar" style="width:${Math.min(100, Math.round((n / Math.max(1, sim.shinyTrips)) * 300))}px"></i></td></tr>`).join("")
      : "";
    return (
      sec(
        "Shiny lab: the Shiny Sign",
        `<p class="dv-note" data-shiny-lab>Sign ${Math.round(st.meter)}/${st.max} (${esc(st.step)}, x${st.stepMult}) · Pokédex boost x${st.boost.mult} · rate x${Math.round(st.mult * 100) / 100} · about 1 trip in ${st.oneIn} · trips since the last shiny ${st.since} (hard pity at ${st.hard}) · found ${st.found} · today's room ${Math.floor(st.dailyLeft)}${st.forced ? ` · NEXT TRIP FORCED: ${esc(nameOf(st.forced))}` : ""}</p>` +
          row("Sign", num("shMeter", Math.round(st.meter), 0, SC.METER.max), btn("shMeter", "Set"), "Trips since", num("shSince", st.since, 0, 1000), btn("shSince", "Set"), btn("shSince", "Pity next (149)", "149", "ghost")) +
          row("Pokédex seen", sel("shSeen", [[0, "0%"], [0.1, "10%"], [0.25, "25% (boost 1)"], [0.5, "50% (boost 2)"], [1, "100%"]], 0.25, "Share of the Pokédex seen"), btn("shSeen", "Set"), "Rate multiplier", inp("shMult", { ph: "x (empty = off)", size: 8, label: "Fixed rate multiplier" }), btn("shMult", "Apply")),
        "The sign, the trip counter, the share of the Pokédex seen and a fixed multiplier (never saved) change the real rules' inputs: the next departure uses them.",
      ) +
      sec(
        "Force and give",
        row(inp("shSp", { ph: "name or #", size: 14, label: "Species" }), btn("shForce", "Force the NEXT trip's shiny", "1", "gold"), btn("shForce", "Clear", "0", "ghost")) +
          row(btn("shRes", "Give a shiny resident"), btn("shEgg", "Give a shiny egg (ready)"), btn("shSpawn", "Spawn a shiny in the walk (forced encounter)")),
        "Force: the departure of the next expedition carries that species as its shiny (it does not need to be in the park's pool). Spawn needs a running walk (Expedition tab).",
      ) +
      sec(
        "Simulator: run N trips",
        row("Trips", num("shN", 10000, 1, 100000), "Seed", num("shSeed", 1, 1, 2147483646), "Start sign", num("shM0", 0, 0, SC.METER.max), "Seen %", num("shS0", 10, 0, 100)) +
          row(btn("shSim", "Run with the sign", "1", "gold"), btn("shSim", "Run without the sign (flat rate)", "0"), btn("shCheck", "Check the pity bound")) +
          (sim
            ? `<p class="dv-note" data-shiny-sim>${sim.n} trips: <b>${sim.shinyTrips}</b> shinies · rate ${(sim.rate * 100).toFixed(2)}% per trip · <b>1 shiny per ${sim.tripsPerShiny.toFixed(1)} trips</b> (median ${sim.p50}, 90% by ${sim.p90}, longest wait ${sim.max} of the ${sim.pityBound} allowed: ${sim.boundOk ? "bound holds" : "BOUND BROKEN"}) · pity trips ${sim.pityTrips} · flat rate would be 1 per ${sim.flat.tripsPerShiny.toFixed(1)}</p><table class="dv-table"><tr><th>Trips between shinies</th><th>Count</th><th></th></tr>${hist}</table>`
            : "") +
          (ui.shCheck ? `<p class="dv-msg ${ui.shCheck.ok ? "ok" : "bad"}">${esc(ui.shCheck.text)}</p>` : ""),
        "Plays seeded trips on a scratch state with the real roll, meter, boost and pity (the sandbox is not touched). The trip model (how trips end, sightings, catches, 5 trips a day) is D.shiny.MODEL.",
      )
    );
  }

  // ================= tab: save =================

  function treeHtml(v, path, q) {
    if (v && typeof v === "object") {
      const keys = Object.keys(v);
      return `<details data-path="${esc(path)}"><summary>${esc(path.split(".").pop() || "park")} <small>${Array.isArray(v) ? "[" + keys.length + "]" : "{" + keys.length + "}"}</small></summary><div class="dv-tree">${keys
        .slice(0, 80)
        .map((k) => treeHtml(v[k], path ? path + "." + k : k, q))
        .join(
          "",
        )}${keys.length > 80 ? `<p class="dv-note">… ${keys.length - 80} more</p>` : ""}</div></details>`;
    }
    return `<div class="dv-leaf"><span>${esc(path.split(".").pop())}</span> <code>${esc(typeof v === "string" ? JSON.stringify(v) : String(v))}</code></div>`;
  }
  function tabSave() {
    const p = park(),
      info = D.inspect.info(p),
      q = fv("treeQ", "");
    const real = D.sandbox.realSaves();
    const found = q ? D.inspect.search(p, q, 80) : null;
    return (
      sec(
        "SANDBOX: your real save is untouched",
        `<p class="dv-note">Stored in this browser as <code>${esc(T.KEY_SANDBOX)}</code> only. It is never sent to the cloud and never written into the real save.</p>` +
          row(
            tag("version " + info.version),
            tag("rev " + info.rev),
            tag(info.bytes.toLocaleString() + " bytes"),
            tag(info.parks + " parks"),
            tag(info.residents + " residents"),
            tag(info.box + " stored"),
            tag(info.decor + " decor"),
          ),
      ) +
      sec(
        "Sandbox",
        row(
          btn("sbReset", "Reset to a fresh game", "", "ghost"),
          btn("sbExport", "Export JSON (download)"),
          btn("sbShow", "Show the JSON in the box"),
        ) +
          `<textarea class="field dv-text" data-f="json" rows="4" aria-label="Sandbox JSON" placeholder="paste a sandbox export or a park save here">${esc(fv("json", ""))}</textarea>` +
          row(
            btn("sbImport", "Import from the box", "", "gold"),
            `<label class="btn small">Import a file <input type="file" accept="application/json,.json" data-dv="sbFile" class="dv-sr"></label>`,
          ) +
          row(
            sel(
              "realKey",
              [
                ["", "the most recent real park"],
                ...real.map((x) => [
                  x.key,
                  `${x.name} (${x.parks} parks, ${x.residents} residents)${x.current ? " · signed in" : ""}`,
                ]),
              ],
              "",
              "Real park",
            ),
            btn("sbCopy", "Copy my real park into the sandbox", "", "gold"),
            `<span class="dv-note">${real.length ? "Read only: the real park is not changed." : "No real park found in this browser."}</span>`,
          ),
      ) +
      sec(
        "Validate (the real sanitize over a copy)",
        row(btn("validate", "Validate")) +
          (ui.valid
            ? ui.valid.clean
              ? '<p class="dv-msg ok">Nothing to repair: the save is clean.</p>'
              : `<p class="dv-msg bad">${ui.valid.changes.length} change(s) sanitize would make:</p>${diffTable(ui.valid.changes)}`
            : ""),
      ) +
      sec(
        "Migration test",
        row(
          sel(
            "fixture",
            T.FIXTURES.map((f) => [f.id, f.name]),
            "v1",
            "Old-version fixture",
          ),
          btn("mig", "Run on the fixture"),
          btn("migJson", "Run on the JSON box"),
        ) +
          (ui.mig
            ? ui.mig.ok
              ? `<p class="dv-note">Before: ${esc(JSON.stringify(ui.mig.before))}<br>After: ${esc(JSON.stringify(ui.mig.after))} · ${ui.mig.total} change(s)</p>${diffTable(ui.mig.changes)}`
              : `<p class="dv-msg bad">${esc(ui.mig.why)}</p>`
            : ""),
      ) +
      sec(
        "Inspector (read only)",
        row(
          inp("treeQ", {
            ph: "search a key or a value",
            size: 24,
            label: "Search the save",
          }),
          btn("treeFind", "Search"),
        ) +
          (found
            ? `<table class="dv-table">${found.map((f) => `<tr><td><code>${esc(f.path)}</code></td><td>${esc(f.value)}</td></tr>`).join("")}</table>`
            : treeHtml(p, "", "")),
      )
    );
  }
  const diffTable = (list) =>
    `<table class="dv-table"><tr><th>Path</th><th>Before</th><th>After</th></tr>${list
      .slice(0, 60)
      .map(
        (c) =>
          `<tr><td><code>${esc(c.path)}</code></td><td>${esc(c.before)}</td><td>${esc(c.after)}</td></tr>`,
      )
      .join(
        "",
      )}</table>${list.length > 60 ? `<p class="dv-note">… ${list.length - 60} more</p>` : ""}`;

  // ================= tab: scenarios =================

  function tabSc() {
    const mine = D.scenarios.custom.list();
    return (
      sec(
        "Ready-made scenarios",
        `<div class="dv-sc">${D.scenarios
          .list()
          .map(
            (s) =>
              `<div class="dv-card"><h4>${esc(s.name)}</h4><p class="dv-note">${esc(s.text)}</p>${btn("scLoad", "Load", s.id, "gold")}</div>`,
          )
          .join("")}</div>`,
        "Loading replaces the sandbox park (through the real sanitize, so the repairs are listed). Your real save is untouched.",
      ) +
      (ui.scRep
        ? sec(
            "Last load: what sanitize repaired",
            ui.scRep.length
              ? diffTable(ui.scRep)
              : '<p class="dv-msg ok">Nothing: the save was valid as built.</p>',
          )
        : "") +
      sec(
        "Your scenarios",
        row(
          inp("scName", { ph: "name", size: 20, label: "Scenario name" }),
          btn("scSave", "Save the sandbox as…"),
        ) +
          (mine.length
            ? `<ul class="dv-list">${mine.map((n) => `<li>${esc(n)} ${btn("scLoadMine", "Load", n)} ${btn("scDel", "Delete", n, "ghost")}</li>`).join("")}</ul>`
            : '<p class="dv-note">None yet.</p>'),
      )
    );
  }

  // ================= section of the Tools tab: the Survivor link lab (js/park/dev-link.js) =================

  /** The Survivor side of the link, simulated: a fake Survivor save, run ends, the weekly gift, partners and the ledgers. */
  function tabLnk() {
    const k = D.link,
      st = k.state(),
      p = park();
    const pend = st.pending
      .map((d) => `<li>#${esc(d.id)}: ${Math.floor(d.runSec / 60)} min, ${d.bosses} bosses, ${d.rifts} rifts</li>`)
      .join("");
    const L = G.Link,
      cand = st.candidates.map((d) => nameOf(d)).join(", ") || "nobody";
    const eligible = residentsAll()
      .map(([r, w]) => [r.id, `#${r.id} ${P.nameOf(r)} (${nameOf(r.dex)}, ${r.from}, friendship ${Math.floor(r.friend)}${r.shiny ? ", shiny" : ""}) ${w}`]);
    return (
      sec(
        "Fake Survivor save",
        `<p class="dv-note">Owned: ${st.owned.length} species · shinies: ${st.shiny.length} · partner: ${st.partner ? esc(nameOf(st.partner)) : "none"} · tickets x1: ${st.tickets} · runs: ${st.runs}</p>` +
          row(
            inp("lnkSp", { ph: "name or #", size: 14, label: "Species" }),
            btn("lnkOwn", "Own", "1"),
            btn("lnkOwn", "Disown", "0", "ghost"),
            btn("lnkShiny", "Shiny", "1"),
            btn("lnkShiny", "No shiny", "0", "ghost"),
            btn("lnkPartner", "Set as partner"),
          ) +
          row(btn("lnkSet", "Own the starters", "starters"), btn("lnkSet", "Own every common one", "common"), btn("lnkSet", "Own everything", "all"), btn("lnkSet", "Own nothing", "none", "ghost")),
        "The fields the Survivor game would hold: owned species, shinies, the partner. Nothing here touches a real save.",
      ) +
      sec(
        "Runs end",
        row(
          "Minutes",
          num("lnkMin", 15, 0, 120),
          "Bosses",
          num("lnkB", 2, 0, 20),
          "Rifts",
          num("lnkR", 1, 0, 40),
          btn("lnkRun", "End run", "1", "gold"),
          btn("lnkRun", "Run with test shortcuts", "0", "ghost", "The run does not count, like a run that used the testing shortcuts"),
        ) +
          row(btn("lnkPreset", "5 min", "5"), btn("lnkPreset", "15 min", "15"), btn("lnkPreset", "40 min", "40"), btn("lnkPreset", "1 min (too short)", "1", "ghost")),
        "Calls the real recorder (G.Link.recordRun): only runs of 2 minutes or more that count leave a delivery.",
      ) +
      sec(
        "Supplies",
        `<p class="dv-note">Waiting: ${st.pending.length}${pend ? `</p><ul class="dv-list">${pend}</ul><p class="dv-note">` : ""} Day ${esc(st.day)}: the park claimed ${esc(G.ParkLinkUI ? G.ParkLinkUI.payTxt(st.supply.day) : "?")}; room left today: ${esc(G.ParkLinkUI ? G.ParkLinkUI.payTxt(st.supply.left) : "?")}.</p>` +
          row(btn("lnkClaim", "Claim now (the park does it when it opens)", "", "gold"), btn("lnkDay", "Next day", "1"), btn("lnkWeek", "Next week", "1")),
      ) +
      sec(
        "Weekly gift",
        `<p class="dv-note">Week ${esc(st.week)} · park rank ${st.gift.rank} · gift ${st.gift.n} ticket(s) · ${st.gift.claimed ? "claimed this week" : "not claimed yet"}</p>` +
          row(btn("lnkGift", "Open the Survivor menu (claim the gift)", "", "gold")),
        "Rank 2: 1, rank 3: 1, rank 4: 2, rank 5: 3 tickets a week. Use Next week to see it again.",
      ) +
      sec(
        "Partners",
        `<p class="dv-note">Ready to unlock now: ${esc(cand)} · unlocks left this week: ${st.partnerRoom}</p>` +
          row(sel("lnkRes", eligible, eligible[0] ? eligible[0][0] : "", "Resident"), chk("lnkCaught", "counts as caught here", true), btn("lnkFriend", "Friendship 100")) +
          row(btn("lnkUnlock", "Check partners now", "", "gold")),
        "Eligible: caught or hatched in the park (never the starting roster or a companion), normal form, friendship 100, rarity 3 or less, never legendary; 2 a week, once per species.",
      ) +
      sec(
        "Ledgers",
        `<pre class="dv-pre">${esc(k.ledgers())}</pre>` + row(btn("lnkClear", "Clear the link section", "", "ghost")),
      )
    );
  }

  // ================= tab: audio =================

  /** Sound tools (js/park/dev-audio.js): any track, any cry, any effect, what is playing and how many voices are used. */
  function tabAudio() {
    const a = D.audio,
      s = a.status(),
      C = P.AudioConfig;
    const dex = speciesFrom(val("auSp", "25")),
      r = dex ? a.recipe(dex) : null;
    const tracks = a.tracks().map((n) => [n, n]);
    const effects = a.effects().map((n) => [n, n]);
    const src = a.sources();
    const yes = (v) => tag(v ? "yes" : "no", v ? "ok" : "");
    return (
      sec(
        "What is playing",
        `<table class="dv-table">
          <tr><th scope="row">Scene</th><td>${esc(s.scene)} (back to: ${esc(s.back)})</td></tr>
          <tr><th scope="row">Biome and weather</th><td>park ${esc(s.biome)} / ${esc(s.weather || "-")} · walk ${esc(s.walkBiome)} / ${esc(s.walkWeather)}</td></tr>
          <tr><th scope="row">Music</th><td><b>${esc(s.track || "silence")}</b>${s.hold ? ` ${tag("held: " + s.hold, "warn")}` : ""}</td></tr>
          <tr><th scope="row">Weather beds</th><td>${s.layers.length ? esc(s.layers.join(", ")) : "none"} <span class="dv-note">(asked: ${esc(s.layersWanted.join(", ") || "none")})</span></td></tr>
          <tr><th scope="row">Voices</th><td>${s.voices.plays} effect plays · ${s.voices.sources}/${P.AudioConfig.MIX.maxSources} sources · ${s.voices.cries} cries</td></tr>
          <tr><th scope="row">Music ducking</th><td>${Math.round(s.duckLevel * 100)}% ${s.ducks.length ? "(" + esc(s.ducks.join(", ")) + ")" : ""}</td></tr>
          <tr><th scope="row">Engine</th><td>context ${yes(s.engine)} running ${yes(s.running)} park nodes ${yes(s.rigged)} muted ${yes(s.muted)}</td></tr>
          <tr><th scope="row">Volumes</th><td>music ${Math.round(s.volumes.music * 100)} · effects ${Math.round(s.volumes.sfx * 100)} · cries ${Math.round(s.volumes.cries * 100)}</td></tr>
          <tr><th scope="row">Counters</th><td>played ${s.stats.played} · dropped ${s.stats.dropped} · cries ${s.stats.cries}</td></tr>
        </table>` +
          row(btn("auRefresh", "Refresh"), btn("auMute", s.muted ? "Unmute" : "Mute", "", "ghost")),
        "The browser starts sound after your first click: this panel's buttons count.",
      ) +
      sec(
        "Music",
        row(sel("auTrack", tracks, "pk_meadow", "Track"), btn("auPlay", "Play it", "", "gold"), btn("auRelease", "Back to the scene", "", "ghost")),
        "Plays at once (a crossfade) and stays until released.",
      ) +
      sec(
        "Cries",
        row(
          inp("auSp", { d: "25", ph: "name or number", size: 14, label: "Species" }),
          btn("auCry", "Play its cry", "", "gold"),
          sel("auSrc", [["synth", "synth"], ["file", `recording if listed (${src.files} listed)`]], src.current, "Cry source"),
        ) +
          (r
            ? `<p class="dv-note">${esc(nameOf(dex))}: line of #${r.root}, stage ${r.stage}, ${esc(r.types.join("/"))}, ${r.f0} Hz, ${r.dur} s, contour <b>${esc(r.contourName)}</b>, layers ${esc(r.layers.map((l) => l[0] + " " + l[1]).join(", ") || "none")}, ${P.Cries.sources(r)} sources</p>`
            : '<p class="dv-note">Not a species.</p>'),
        "Plays for any species, even one the game would keep silent (unmet species never call in the game).",
      ) +
      sec(
        "Effects",
        row(sel("auFx", effects, "ui.open", "Effect"), btn("auSfx", "Play it", "", "gold"), btn("auBurst", "Burst of 60 (voice limits)", "60", "ghost")),
        "Walk effects play here even when the scene is the park.",
      ) +
      sec(
        "Scene and weather bed",
        row(
          sel("auScene", [["park", "park"], ["walk", "walk"], ["catch", "catch"], ["evolution", "evolution"]], s.scene, "Scene"),
          btn("auScene", "Set the scene", "", "ghost"),
          sel("auWx", Object.keys(C.WEATHER).map((w) => [w, w + (C.WEATHER[w].length ? " (" + C.WEATHER[w].map((x) => x[0]).join("+") + ")" : " (no bed)")]), "rain", "Weather"),
          btn("auWx", "Set the weather", "", "ghost"),
        ),
        "The scene and weather the game sets come back by themselves at the next change (the park scene re-asks every frame).",
      ) +
      sec(
        "Last events",
        a.log().length
          ? `<ul class="dv-list">${a
              .log()
              .reverse()
              .map((e) => `<li>${esc(e.name)}${e.key && e.key !== e.name ? " → " + esc(e.key) : ""} ${tag(e.played ? "played" : "dropped" + (e.why ? ": " + e.why : ""), e.played ? "ok" : "")}</li>`)
              .join("")}</ul>`
          : '<p class="dv-note">Nothing yet.</p>',
      )
    );
  }

  const TAB_FN = {
    res: tabRes,
    parks: tabParks,
    mons: tabMons,
    evo: tabEvo,
    exp: tabExp,
    catch: tabCatch,
    tools: tabTools,
    audio: tabAudio,
    save: tabSave,
    sc: tabSc,
  };

  // ================= rendering =================

  const host = { el: null, body: null }; // where the screens live now: the popup body or the drawer
  const shell =
    () => `<div class="dv-head"><p class="dv-banner">SANDBOX: your real save is untouched</p><p id="dv-msg" class="dv-msg" role="status" aria-live="polite"></p></div>
    <div class="dv-tabs" role="tablist" aria-label="DEV sections">${TABS.map(([id, l]) => `<button type="button" role="tab" id="dv-tab-${id}" class="btn small ${ui.tab === id ? "gold" : ""}" aria-selected="${ui.tab === id}" data-dv="tab" data-arg="${id}">${l}</button>`).join("")}</div>
    <div class="dv-body" role="tabpanel" aria-labelledby="dv-tab-${ui.tab}"></div>`;
  function focusKey(el) {
    if (!el || !el.getAttribute) return "";
    const f = el.getAttribute("data-f"),
      a = el.getAttribute("data-dv");
    return f
      ? `[data-f="${f}"]`
      : a
        ? `[data-dv="${a}"]${el.hasAttribute("data-arg") ? `[data-arg="${el.getAttribute("data-arg")}"]` : ""}`
        : "";
  }
  /** Redraws the active tab (the focus, the scroll and the typed fields survive). */
  function render() {
    if (!host.el || !host.el.isConnected) return;
    const body = host.el.querySelector(".dv-body");
    if (!body) return;
    const key = host.el.contains(document.activeElement)
      ? focusKey(document.activeElement)
      : "";
    const top = body.scrollTop;
    const open = [...body.querySelectorAll("details")].map((d) => d.open);
    let html;
    try {
      html = TAB_FN[ui.tab]();
    } catch (err) {
      html = `<p class="dv-msg bad">This section could not be drawn: ${esc(err && err.message)}</p>`;
    }
    if (body._html !== html) {
      body.innerHTML = html;
      body._html = html;
      const ds = body.querySelectorAll("details");
      if (ds.length === open.length) ds.forEach((d, i) => (d.open = open[i]));
      body.scrollTop = top;
      paintSprites(body);
    }
    const tabs = host.el.querySelectorAll('[data-dv="tab"]');
    tabs.forEach((t) => {
      const on = t.dataset.arg === ui.tab;
      t.classList.toggle("gold", on);
      t.setAttribute("aria-selected", String(on));
    });
    body.setAttribute("aria-labelledby", "dv-tab-" + ui.tab);
    if (key) {
      const again = host.el.querySelector(key);
      if (again && document.activeElement !== again)
        again.focus({ preventScroll: true });
    }
  }
  /** The sprite spans become the park's animated sprite canvases (nothing when the helper is missing, e.g. in a test). */
  function paintSprites(root) {
    if (!G.UI || !G.UI.sprite) return;
    root.querySelectorAll("canvas.dv-spr:not([data-done])").forEach((c) => {
      c.setAttribute("data-done", "1");
      try {
        G.UI.sprite(c, +c.dataset.dex, { scale: 1, dir: 0 });
      } catch (e) {
        /* the name is enough */
      }
    });
  }
  function attach(el) {
    host.el = el;
    el.classList.add("dv-root");
    el.innerHTML = shell();
    el.addEventListener("click", onClick);
    el.addEventListener("input", onInput);
    el.addEventListener("change", onInput);
    render();
  }
  function detach() {
    if (host.el) {
      host.el.removeEventListener("click", onClick);
      host.el.removeEventListener("input", onInput);
      host.el.removeEventListener("change", onInput);
    }
    host.el = null;
  }

  // ================= events =================

  function onInput(e) {
    const t = e.target,
      k = t.getAttribute && t.getAttribute("data-f");
    if (t.type === "file" && t.files && t.files[0]) {
      // An imported file goes into the JSON box and is imported at once.
      const rd = new FileReader();
      rd.onload = () => {
        ui.form.json = String(rd.result);
        ACT.sbImport();
        render();
      };
      rd.readAsText(t.files[0]);
      return;
    }
    if (!k || t.hasAttribute("data-dv")) return; // a checkbox that shows the sandbox's own state keeps no copy of it
    ui.form[k] = t.type === "checkbox" ? t.checked : t.value;
    // A select that changes what the screen shows (a resident, a park, a species field) redraws it.
    if (
      e.type === "change" &&
      (t.tagName === "SELECT" || k === "wOk") &&
      ["editId", "evoId", "xPark", "q", "wRank", "wWeather", "wHour", "wBiome", "wTier", "wOk"].includes(k)
    ) {
      if (k === "evoId" || k === "editId") ui.resId = +t.value;
      render();
    }
  }
  const field = (k, d) =>
    host.el && host.el.querySelector(`[data-f="${k}"]`)
      ? host.el.querySelector(`[data-f="${k}"]`).type === "checkbox"
        ? host.el.querySelector(`[data-f="${k}"]`).checked
        : host.el.querySelector(`[data-f="${k}"]`).value
      : fv(k, d);
  const val = (k, d) => (field(k, d) === "" ? d : field(k, d));

  function onClick(e) {
    const b = e.target.closest("[data-dv]");
    if (!b || b.disabled) return;
    const a = b.getAttribute("data-dv"),
      arg = b.getAttribute("data-arg") || "";
    if (b.tagName === "INPUT" && b.type === "file") return; // handled by its change event
    if (b.tagName === "INPUT" && b.type !== "checkbox") return;
    try {
      const h = ACT[a];
      if (h) h(arg, b);
    } catch (err) {
      say(false, "Error: " + (err && err.message ? err.message : err));
    }
    render();
    keep();
  }

  const speciesFrom = (v) => {
    const s = String(v).trim();
    if (/^#?\d+$/.test(s)) return +s.replace("#", "");
    const hit =
      G.DEX.find((d) => d.name.toLowerCase() === s.toLowerCase()) ||
      G.DEX.find((d) => d.name.toLowerCase().startsWith(s.toLowerCase()));
    return hit ? hit.dex : 0;
  };
  const edit = () => ({
    lvl: +val("elvl", 1),
    friend: +val("efriend", 0),
    stamina: +val("estamina", 10),
    pers: field("epers"),
    role: field("erole"),
    gender: field("egender"),
    fate: field("efate"),
    force: true,
  });

  /** Action table: data-dv name -> (arg, button) => ... (every one ends in say(): the result line). */
  const ACT = {
    tab(arg) {
      ui.tab = arg;
    },
    // audio
    auRefresh: () => say(true, "Refreshed."),
    auMute: () => say(D.audio.mute(), D.audio.status().muted ? "Muted" : "Sound on"),
    auPlay() {
      const r = D.audio.play(field("auTrack"));
      say(r, r.ok ? "Playing " + field("auTrack") : r.why);
    },
    auRelease: () => say(D.audio.release(), "Back to the scene's own music"),
    auCry(arg) {
      const dex = speciesFrom(val("auSp", "25"));
      D.audio.setSource(field("auSrc"));
      const r = D.audio.cry(dex);
      say(r, r.ok ? "Cry of " + nameOf(dex) : r.why);
    },
    auSfx() {
      const r = D.audio.sfx(field("auFx"));
      say(r, r.ok ? "Effect " + field("auFx") : r.why);
    },
    auBurst: (arg) => {
      const r = D.audio.burst(+arg || 60);
      say(true, `Burst: asked ${r.asked}, played ${r.played}, dropped ${r.dropped} (${r.voices.sources} sources at once), ${r.ms} ms`);
    },
    auScene: () => say(D.audio.scene(field("auScene")), "Scene " + field("auScene")),
    auWx: () => say(D.audio.weather(field("auWx")), "Weather " + field("auWx")),
    gates(arg, el) {
      D.gates.set(el.checked);
      say(
        true,
        "Cheat gates " +
          (D.gates.on ? "ON: costs and rank gates are ignored" : "off"),
      );
    },
    res(arg) {
      const [id, op, n] = arg.split("|");
      const p = park(),
        cur = D.res.get(id, p);
      const r =
        op === "set"
          ? D.res.set(id, +val("n:" + id, cur))
          : op === "add"
            ? D.res.add(id, +n)
            : op === "max"
              ? D.res.max(id)
              : D.res.zero(id);
      say(r, r.ok ? `${LABELS()[id]} = ${r.value}` : r.why);
    },
    rank: (arg) => say(D.res.setRank(+arg), "Rank " + arg),
    allItems: () => say(D.res.giveAllItems(+val("allItems", 5)), "Items given"),
    allItems0: () => say(D.res.giveAllItems(0), "Items zeroed"),
    // parks
    park(arg) {
      const [id, op, x] = arg.split("|");
      const k = (n) => `${n}:${id}`;
      let r;
      if (op === "size") r = D.parks.setSize(id, +val(k("size"), 0));
      else if (op === "rename") r = D.parks.rename(id, field(k("name")));
      else if (op === "fence")
        r = D.parks.setHabitat(id, {
          fence: !P.parkOf(park(), id).habitats[P.parkOf(park(), id).biome]
            .fence,
        });
      else if (op === "clean")
        r = D.parks.setHabitat(id, { clean: +val(k("clean"), 50) });
      else if (op === "upkeep")
        r = D.parks.setUpkeep(id, !!P.parkOf(park(), id).upkeep.short);
      else if (op === "bld") r = D.parks.toggleBuilding(id, x);
      else if (op === "seed") r = D.parks.regenerate(id, +val(k("seed"), 1));
      else if (op === "seedr") r = D.parks.regenerate(id, P.newSeed());
      else if (op === "remove") r = D.parks.remove(id);
      say(r, r.ok ? "Done." : r.why);
    },
    landPolicy: (arg) => {
      const r = D.parks.setLandPolicy(arg);
      say(r, r.ok ? `Land policy ${arg}.` : r.why);
    },
    addPark: () =>
      say(
        D.parks.add(field("addBiome"), {
          size: +val("addSize", 0),
          name: field("addName"),
        }),
      ),
    wxSet: () => (
      D.weather.set(field("wxFor"), field("wxId")),
      say(true, "Weather fixed: " + field("wxId"))
    ),
    wxRelease: () => (
      D.weather.reset(),
      say(true, "Weather back to the real rule")
    ),
    wxNext: (arg) => (
      D.weather.nextSlot(+arg || 1),
      say(true, "Moved the weather slot")
    ),
    hourSet: () => (
      D.clock.setHour(+val("hour", 12)),
      say(true, "Clock set to " + D.clock.info().hour + "h")
    ),
    timeSet: (arg) => (
      D.clock.setTime(arg),
      say(
        true,
        "Clock: " + D.clock.info().time + " (" + D.clock.info().hour + "h)",
      )
    ),
    clockDays: (arg) => (
      D.clock.shiftDays(+arg),
      say(true, "Clock +" + arg + " day")
    ),
    clockReset: () => (D.clock.reset(), say(true, "Real time")),
    ff() {
      const r = D.parks.fastForward(+val("ffDays", 6), field("ffMode"));
      ui.ff =
        r.ok && r.summary
          ? `${r.days} day(s) asked, ${r.summary.applied != null ? r.summary.applied + " applied (cap " + P.MAX_CATCHUP + ")" : "all applied"}: coins ${r.summary.coins >= 0 ? "+" : ""}${r.summary.coins != null ? r.summary.coins : ""}, upkeep ${r.summary.upkeepCoins} coins`
          : "No time had passed.";
      say(r, ui.ff);
    },
    // Pokémon
    search: () => say(true, "Search updated"),
    pick(arg) {
      ui.species = +arg;
      ui.form.cDex = ui.form.cDex || arg;
    },
    monAdd() {
      if (!ui.species) return say(false, "Pick a species first.");
      const r = D.mons.add(ui.species, {
        where: field("where"),
        park: field("parkId"),
        lvl: +val("lvl", 5),
        friend: +val("friend", 20),
        stamina: +val("stamina", 10),
        pers: field("pers"),
        role: field("role"),
        force: true,
        gender: field("gender"),
        fate: field("fate"),
        ignoreRoom: field("ignoreRoom") === true,
      });
      if (r.ok) ui.resId = r.id;
      say(
        r,
        r.ok ? `${nameOf(ui.species)} created (${r.where}, id ${r.id})` : r.why,
      );
    },
    bulk(arg) {
      const r = D.mons.bulk(arg, { park: field("bulkPark") });
      say(
        r,
        `${r.added} added: ${r.got.park} in parks, ${r.got.storage} in Storage, ${r.got.waiting} waiting, ${r.got.failed} did not fit`,
      );
    },
    heal: () => say(D.mons.healAll(), "Everyone is rested"),
    monEdit() {
      const id = +field("editId"),
        r = D.mons.update(
          id,
          Object.assign(edit(), { job: field("ejob") === true }),
        );
      say(r, "Applied");
    },
    monRemove: () => say(D.mons.remove(+field("editId")), "Removed"),
    achSet: () =>
      say(
        D.mons.setAch(+field("editId"), field("ach"), true),
        "Granted " + field("ach"),
      ),
    achOff: () =>
      say(D.mons.setAch(+field("editId"), field("ach"), false), "Taken away"),
    achClear: () => say(D.mons.clearAch(+field("editId")), "Cleared"),
    cnt: () =>
      say(
        D.mons.setCount(+field("editId"), field("cntKey"), +val("cntVal", 0)),
        "Counter set",
      ),
    pachSet: () =>
      say(D.mons.setParkAch(field("pach"), true), "Granted to the park"),
    pachOff: () => say(D.mons.setParkAch(field("pach"), false), "Taken away"),
    // evolution
    evoPick: () => ((ui.resId = +field("evoId")), say(true, "Shown")),
    evoReady(arg) {
      const [id, ix] = arg.split("|").map(Number);
      const r = D.evo.makeReady(park(), D.mons.find(park(), id), ix);
      say(r, r.ok ? "Ready: " + (r.did.join(", ") || "it already was") : r.why);
    },
    evoNow(arg) {
      const [id] = arg.split("|").map(Number);
      const v = D.evo.view(park(), D.mons.find(park(), id));
      if (!v.canConfirm)
        return say(
          false,
          "It is not ready (or has no room): use Make ready first.",
        );
      say(D.evo.openConfirm(id), "The confirmation is open: Evolve there");
    },
    evoAll() {
      ui.evoRun = D.evo.runAll(park());
      say(
        ui.evoRun.fail.length === 0,
        `${ui.evoRun.pass}/${ui.evoRun.total} edges passed`,
      );
    },
    // expedition
    wShow() {}, // the Wild pools view is read-only: the click only redraws it with the form's values
    xStart() {
      const p = park();
      const g = (k, d) => +val(k, d);
      const team = [0, 1, 2].map((i) => +field("xT" + i) || 0);
      const roles = [0, 1, 2].map((i) => ({ role: field("xR" + i) }));
      const r = D.expedition.start({
        park: field("xPark"),
        region: field("xRegion"),
        seed: +field("xSeed") || undefined,
        weather: field("xWeather"),
        hour: field("xHour") === "" ? undefined : +field("xHour"),
        team: team.every(Boolean) ? team : null,
        roles,
        balls: Object.fromEntries(
          P.Balls.TIERS.map((t) => [t, g("xb" + t, 0)]),
        ),
        supplies: {
          medicine: g("xsmedicine", 0),
          bait: g("xsbait", 0),
          tools: g("xstools", 0),
        },
      });
      say(r, r.ok ? "The expedition starts" : r.why);
      void p;
    },
    xResume: () => (P.ExploreHost.begin(), say(true, "Resuming")),
    xCancel: () => say(D.expedition.cancel(), "Cancelled"),
    xRecall: () => say(D.expedition.recall(), "Called home"),
    tp: (arg) => say(D.expedition.teleport(arg), "Teleported: " + arg),
    xOpen: () => say(D.expedition.openAll(), "Every obstacle is open"),
    xSpawn: (arg) => say(D.expedition.spawnObjective(arg), "Spawned: " + arg),
    xForce() {
      const dex = speciesFrom(val("fSp", "25"));
      say(
        D.expedition.force({
          dex,
          temper: field("fTemper"),
          ambushed: field("fAmb") === true,
        }),
        "Encounter",
      );
    },
    xFinish: (arg) => say(D.expedition.finish(arg), "Finished: " + arg),
    dbg: (arg, el) => (
      D.expedition.setDebug({ [arg]: el.checked }),
      say(true, arg + ": " + (el.checked ? "on" : "off"))
    ),
    dSpeed: (arg) => (
      D.expedition.setDebug({ speed: +arg }),
      say(true, "Speed x" + arg)
    ),
    ovl(arg, el) {
      D.expedition.setDebug({ overlay: { [arg]: el.checked } });
      say(true, "Overlay " + arg + ": " + (el.checked ? "on" : "off"));
    },
    // catch lab
    cOdds: () => (
      (ui.odds = D.catchLab.odds(catchCfg())),
      say(ui.odds, "Odds computed")
    ),
    cSim: () => (
      (ui.sim = D.catchLab.simulate(catchCfg())),
      (ui.odds = D.catchLab.odds(catchCfg())),
      say(ui.sim, "Simulated " + T.SIM.throws + " throws per ball")
    ),
    cOpen() {
      const r = D.catchLab.open(catchCfg());
      if (!r.ok) return say(r);
      closeAllPopups();
      G.ParkUI.push("catchlab");
      say(true, "The catch scene is open");
    },
    // tools
    fillBox: (arg) =>
      say(D.tools.fillBox(arg === "full" ? "full" : +arg), "Storage filled"),
    buyStorage: (arg) =>
      say(D.tools.buyStorage(+arg), "Storage expansions bought"),
    clearBox() {
      park().box.length = 0;
      D.sandbox.done(park());
      say(true, "Storage emptied");
    },
    bagFill() {
      for (const k of Object.keys(P.BagConfig.SUPPLIES))
        D.res.max("supplies." + k);
      for (const k of Object.keys(P.BagConfig.MATERIALS))
        D.res.max("mats." + k);
      say(true, "Bag filled");
    },
    bagZero() {
      for (const k of Object.keys(P.BagConfig.SUPPLIES))
        D.res.zero("supplies." + k);
      for (const k of Object.keys(P.BagConfig.MATERIALS))
        D.res.zero("mats." + k);
      say(true, "Bag emptied");
    },
    expandAll: () =>
      say(D.tools.expandAll(), "Every park is at its largest size"),
    editGo() {
      const c = G.ParkUI.edit.canEnter();
      if (!c.ok) return say(false, c.why);
      closeAllPopups();
      G.ParkUI.edit.enter();
      say(true, "Edit mode");
    },
    decor: () =>
      say(
        D.tools.importDecor(+val("decorN", 300), field("decorPark")),
        "Decoration imported",
      ),
    perf: (arg, el) => setPerf(el.checked),
    // save
    sbReset: () => say(D.sandbox.reset(), "A fresh game"),
    sbExport() {
      const blob = new Blob([D.sandbox.exportJson()], {
          type: "application/json",
        }),
        a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "pokepark-sandbox.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      say(true, "Exported");
    },
    sbShow: () => (
      (ui.form.json = D.sandbox.exportJson()),
      say(true, "The JSON is in the box")
    ),
    sbImport() {
      const r = D.sandbox.importJson(field("json"));
      ui.scRep = r.repairs;
      say(
        r,
        r.ok ? `Imported (${r.repairs.length} repairs by sanitize)` : r.why,
      );
    },
    sbCopy() {
      const r = D.sandbox.copyReal(field("realKey") || undefined);
      ui.scRep = r.repairs;
      say(r, r.ok ? "Copied from the real park (read only)" : r.why);
    },
    validate: () => (
      (ui.valid = D.inspect.validate()),
      say(
        true,
        ui.valid.clean ? "Clean" : ui.valid.changes.length + " change(s)",
      )
    ),
    mig: () => (
      (ui.mig = D.inspect.migrationTest(field("fixture"))),
      say(ui.mig, "Migration run")
    ),
    migJson: () => (
      (ui.mig = D.inspect.migrationTest(field("json"))),
      say(ui.mig, "Migration run")
    ),
    treeFind: () => say(true, "Search updated"),
    // the Nursery and eggs (js/park/dev-nursery.js)
    egGive() {
      const dex = speciesFrom(val("egSp", String(ui.species || "25")));
      if (!dex) return say(false, "Type a species name or number.");
      const r = D.nursery.give({ dex, trait: field("egTrait"), pers: field("egPers"), prog: +val("egProgDays", 0), ready: field("egReady") === true });
      say(r, r.ok ? `An egg of ${nameOf(dex)}` + (r.note ? ". " + r.note : "") : r.why);
    },
    egProg(arg) {
      const [id, how] = arg.split("|");
      const e = P.Nursery.eggs(park()).find((x) => x.id === +id);
      say(D.nursery.setProgress(+id, how === "ready" ? "ready" : e ? e.need / 2 : 0), "Progress set");
    },
    egHatch: (arg) => say(D.nursery.hatch(+arg), "Hatched"),
    egScene(arg) {
      const e = P.Nursery.eggs(park()).find((x) => x.id === +arg);
      if (!e) return say(false, "No such egg.");
      e.prog = e.need;
      P.commit(park());
      closeAllPopups();
      P.Nursery.canHatch(park(), e.id).ok ? G.ParkUI.nursery.hatch(e.id) : null;
      say(true, "The hatch scene is playing");
    },
    egDel: (arg) => say(D.nursery.remove(+arg), "Removed"),
    egSkip: () => say(D.nursery.skipDays(+val("egDays", 10)), "Eggs developed"),
    egFF: () => say(D.nursery.fastForward(+val("egDays", 10)), "The park ticked"),
    egCool: () => say(D.nursery.resetCooldowns(), "Cooldowns reset"),
    egPair() {
      const r = D.nursery.pair(+field("egA"), +field("egB"));
      ui.egWhy = null;
      say(r, r.ok ? "An egg was made" : r.why);
    },
    egExplain() {
      const r = D.nursery.explain(+field("egA"), +field("egB"));
      ui.egWhy = r.ok ? ["The game would allow this pair now: " + r.berries + " berries, " + r.days + " days."] : r.reasons;
      say(true, r.ok ? "Allowed" : r.reasons.length + " reason(s)");
    },
    egCheck() {
      ui.egCheck = D.nursery.selfCheck();
      say(ui.egCheck.ok, ui.egCheck.ok ? `Self-check passed for ${ui.egCheck.checked} species` : ui.egCheck.failures.length + " species failed");
    },
    // Survivor link
    lnkOwn(arg) {
      const dex = speciesFrom(val("lnkSp", "25")),
        r = D.link.own(dex, arg === "1");
      say(r, r.ok ? `${arg === "1" ? "Owns" : "No longer owns"} ${nameOf(dex)}` : r.why);
    },
    lnkShiny(arg) {
      const dex = speciesFrom(val("lnkSp", "25")),
        r = D.link.shiny(dex, arg === "1");
      say(r, r.ok ? `${nameOf(dex)} shiny ${arg === "1" ? "owned" : "removed"}` : r.why);
    },
    lnkPartner() {
      const r = D.link.partner(speciesFrom(val("lnkSp", "25")));
      say(r, r.ok ? "Partner set" : r.why);
    },
    lnkSet: (arg) => say(D.link.ownSet(arg), "Collection set: " + arg),
    lnkRun(arg) {
      const r = D.link.endRun({ sec: Math.round(+val("lnkMin", 15) * 60), bosses: +val("lnkB", 0), rifts: +val("lnkR", 0), counts: arg === "1" });
      say(r, r.ok ? `A delivery was left: ${G.ParkLinkUI.payTxt(r.pay)}` : { short: "Too short: runs under 2 minutes send nothing", nocount: "The run used test shortcuts: it does not count", nopark: "No park" }[r.why] || r.why);
    },
    lnkPreset(arg) {
      const m = +arg;
      ui.form.lnkMin = m;
      ui.form.lnkB = Math.min(5, Math.floor((m * 60) / 180));
      ui.form.lnkR = Math.min(5, Math.floor(m / 5));
      const r = D.link.endRun({ sec: m * 60, bosses: ui.form.lnkB, rifts: ui.form.lnkR });
      say(r, r.ok ? `${m} minutes: ${G.ParkLinkUI.payTxt(r.pay)}` : "Too short: runs under 2 minutes send nothing");
    },
    lnkClaim() {
      const r = D.link.claim();
      say(true, r.n ? `Claimed ${r.n}: ${G.ParkLinkUI.payTxt(r.paid)}${r.cut ? " (cut by the day limit)" : ""}` : r.waiting ? "The day limit is reached: they wait for tomorrow" : "Nothing waiting");
    },
    lnkDay: () => say(D.link.jumpDay(1), "Moved one day ahead"),
    lnkWeek: () => say(D.link.jumpWeek(1), "Moved one week ahead"),
    lnkGift() {
      const r = D.link.gift();
      say(r, r.ok ? `Sanctuary gift: ${r.n} gacha ticket(s)` : r.why);
    },
    lnkFriend() {
      const r = D.link.friend100(val("lnkRes", 0), { caught: !!field("lnkCaught", true) });
      say(r, r.ok ? "Friendship 100" : r.why);
    },
    lnkUnlock() {
      const r = D.link.unlock();
      say(true, r.unlocked.length ? "Unlocked: " + r.unlocked.map(nameOf).join(", ") : "Nobody is ready (or the weekly limit is reached)");
    },
    lnkClear: () => say(D.link.clearLink(), "The link section is cleared"),
    // Shiny lab
    shMeter() {
      const r = D.shiny.setMeter(val("shMeter", 0));
      say(r, "Shiny Sign " + r.meter);
    },
    shSince(arg) {
      const r = D.shiny.setSince(arg !== undefined && arg !== "" ? +arg : val("shSince", 0));
      say(r, "Trips since the last shiny: " + r.since);
    },
    shSeen() {
      const r = D.shiny.setSeen(+val("shSeen", 0));
      say(r, `${r.seen} species marked as seen`);
    },
    shMult() {
      const r = D.shiny.setMult(val("shMult", ""));
      say(r, r.mult ? "Rate fixed at x" + r.mult : "The fixed multiplier is off");
    },
    shForce(arg) {
      const dex = arg === "0" ? 0 : speciesFrom(val("shSp", "25"));
      const r = D.shiny.forceNext(dex);
      say(r, r.ok ? (dex ? `The next trip carries a shiny ${nameOf(dex)}` : "Nothing is forced") : r.why);
    },
    shRes() {
      const dex = speciesFrom(val("shSp", "25")),
        r = D.shiny.giveResident(dex);
      say(r, r.ok ? `A shiny ${nameOf(dex)} joined` : r.why);
    },
    shEgg() {
      const dex = speciesFrom(val("shSp", "25")),
        r = D.shiny.giveEgg(dex);
      say(r, r.ok ? `A shiny ${nameOf(dex)} egg is ready in the Nursery` : r.why);
    },
    shSpawn() {
      const dex = speciesFrom(val("shSp", "25")),
        r = D.shiny.spawn(dex);
      say(r, r.ok ? `A shiny ${nameOf(dex)} appeared` : r.why);
    },
    shSim(arg) {
      ui.shSim = D.shiny.simulate(+val("shN", 10000), { seed: +val("shSeed", 1), meter: +val("shM0", 0), seenFrac: +val("shS0", 10) / 100, noMeter: arg === "0" });
      say(true, `Simulated ${ui.shSim.n} trips: 1 shiny per ${ui.shSim.tripsPerShiny.toFixed(1)}`);
    },
    shCheck() {
      // 5 runs of 20,000 trips from the worst starts (an empty sign, no Pokédex): nobody waits longer than the hard pity
      const worst = [1, 2, 3, 4, 5].map((s) => D.shiny.simulate(20000, { seed: s, noMeter: true }));
      const max = Math.max(...worst.map((w) => w.max));
      ui.shCheck = { ok: max <= P.ShinyConfig.PITY.hard, text: `Longest wait over 5 x 20,000 trips at the flat rate: ${max} (bound ${P.ShinyConfig.PITY.hard}).` };
      say(ui.shCheck.ok, ui.shCheck.text);
    },
    // research lab
    rsLab: () => say(D.research.lab(field("rsPark") || undefined, +field("rsLevel")), "Research Lab set"),
    rsGive: () => say(D.research.give(val("rsRp", 0)), "Research changed"),
    rsBuy: (arg) => say(D.research.buy(arg), "Researched"),
    rsOff: (arg) => say(D.research.remove(arg), "Taken away"),
    rsAll: () => say(D.research.buyAll(), "The whole tree is researched"),
    rsReset: (arg) => say(D.research.reset(arg === "1"), "The tree is reset"),
    rsSim() {
      ui.rsSim = D.research.simulate({ hours: +val("rsHours", 60), trips: +val("rsTrips", 2), priceMul: +val("rsMul", 1) });
      say(true, `Simulated ${ui.rsSim.hours} hours`);
    },
    rsCheck() {
      ui.rsCheck = D.research.selfCheck();
      say(ui.rsCheck.ok, ui.rsCheck.ok ? `Self-check: ${ui.rsCheck.checked} nodes, ${ui.rsCheck.keys} keys applied` : `${ui.rsCheck.failures.length} problems`);
    },
    // Legends lab
    lgStep(arg) {
      const [id, step] = arg.split(":");
      const r = D.legends.step(id, step);
      say(r, r.ok ? `${id}: ${step} done through the rules` : r.why);
    },
    lgAll(arg) {
      const r = D.legends.completeAll(arg);
      say(r, r.ok ? "The guardian moved in" : `${r.step}: ${r.why}`);
    },
    lgReset: (arg) => say(D.legends.reset(arg), "The trail is forgotten (a guardian rests in Storage)"),
    lgSpawn(arg) {
      const r = D.legends.spawnGuardian(arg);
      say(r, r.ok ? (r.housed ? "The guardian lives in its park" : "No room: the guardian rests in Storage") : r.why);
    },
    lgShrine(arg) {
      const r = D.legends.placeShrine(arg);
      say(r, r.ok ? "The shrine stands" : r.why);
    },
    lgForce(arg) {
      const r = D.legends.forceEncounter(arg);
      say(r, r.ok ? "The guardian trip is ready: continue it from Expedition" : r.why);
    },
    lgSetTrust() {
      const r = D.legends.setTrust(val("lgTrust", 80));
      say(r, r.ok ? `Trust ${r.trust}` : r.why);
    },
    lgDay: () => say(D.legends.skipCooldown(), "The local day moved by one"),
    lgCheck() {
      ui.lgCheck = D.legends.selfCheck();
      say(ui.lgCheck.ok, ui.lgCheck.ok ? "Every trail can be completed" : `${ui.lgCheck.problems.length} problems`);
    },
    // Bond lab
    bdPartner(arg) {
      const r = D.bond.choose(+arg);
      say(r, r.ok ? `${r.name} is the partner` : r.why);
    },
    bdClear: () => say(D.bond.clear(), "The partner slot is empty"),
    bdTier(arg) {
      const [id, tier] = arg.split(":").map(Number);
      const r = D.bond.setTier(id, tier);
      say(r, r.ok ? `Friendship ${r.friend}: tier ${r.tier}` : r.why);
    },
    bdFriend() {
      const r = D.bond.setFriend(+val("bdRes", 0), +val("bdFriend", 50));
      say(r, r.ok ? `Friendship ${r.friend}: tier ${r.tier}` : r.why);
    },
    bdReset: (arg) => say(D.bond.resetBond(+arg), "Its tiers are forgotten: the moments can come again"),
    bdQueue() {
      const r = D.bond.queueMoment(+val("bdRes", 0), +val("bdMomentTier", 1));
      say(r, r.ok ? `Queued (${r.waiting} waiting): close the DEV popup and it plays` : r.why);
    },
    bdView() {
      const id = +val("bdRes", 0),
        tier = +val("bdMomentTier", 1);
      if (!D.bond.momentScript(id, tier)) return say(false, "That Pokémon has no moment there (it must live in a park).");
      if (!P.find(park(), id)) return say(false, "Bring it out of Storage first.");
      G.ParkUI.push("moment", { rid: id, tier, replay: true });
      say(true, "The moment is open");
    },
    bdLines() {
      const r = D.bond.lines(val("bdPers", "Calm"), +val("bdTier", 1), val("bdEvent", "tap"));
      if (!r.ok) return say(false, r.why);
      ui.bdOut = {
        title: `${val("bdPers", "Calm")} · tier ${r.tier} · ${r.event} · group ${r.group} · placeholders ${r.ph.map((x) => "{" + x + "}").join(" ")} · ${r.who}`,
        body: r.lines.map((g) => `<p class="dv-note">${esc(g.kind)} (${g.text.length})</p><ul class="dv-list" data-bd-lines>${g.text.map((t) => `<li>${esc(t)} <span class="dv-note">${t.length}</span></li>`).join("")}</ul>`).join(""),
      };
      say(true, `${r.lines.reduce((n, g) => n + g.text.length, 0)} lines`);
    },
    bdSay() {
      const r = D.bond.say(val("bdPers", "Calm"), +val("bdTier", 1), val("bdEvent", "tap"), +val("bdN", 0));
      if (!r.ok) return say(false, r.why);
      ui.bdOut = { title: `${val("bdPers", "Calm")} · tier ${r.line.tier} · ${r.line.event} · counter ${val("bdN", 0)} · from ${r.line.src}`, body: `<p class="pk-say" data-bd-line>${esc(r.line.text)}</p>` };
      say(true, "A line");
    },
    bdCheck() {
      const c = D.bond.check();
      ui.bdCheck = { ok: c.ok, text: c.ok ? `The tables are valid: ${c.counts.voiceLines} lines of the five voices` : `${c.errors.length} problem(s)`, problems: c.errors };
      say(c.ok, ui.bdCheck.text);
    },
    bdSim() {
      const s = D.bond.simulate(1000, val("bdPers", "Calm"), +val("bdTier", 1), val("bdEvent", "tap"));
      ui.bdCheck = { ok: !s.immediateRepeats, text: `${s.n} selections: ${s.distinct} different lines, ${s.immediateRepeats} immediate repeats`, problems: [] };
      say(ui.bdCheck.ok, ui.bdCheck.text);
    },
    bdSelf() {
      const s = D.bond.selfCheck();
      ui.bdCheck = { ok: s.ok, text: s.ok ? `Every one of ${s.cells} cells gives variety and no immediate repeat in 1000 selections; the tables are valid` : `${s.problems.length} problem(s)`, problems: s.problems };
      say(s.ok, ui.bdCheck.text);
    },
    // visitor requests lab
    rqComplete: (arg) => say(D.requests.complete(+arg, field("rqPark") || undefined), "Request met: it waits to be claimed"),
    rqClaim(arg) {
      const r = D.requests.claim(+arg, field("rqPark") || undefined);
      say(r, r.ok ? `Claimed: ${r.reward.coins} coins, ${r.reward.rp} research` : r.why);
    },
    rqReroll(arg) {
      const r = D.requests.reroll(+arg, field("rqPark") || undefined);
      say(r, r.ok ? "A new request" : r.why);
    },
    rqRemove: (arg) => say(D.requests.remove(+arg, field("rqPark") || undefined), "Removed: the next look fills the place"),
    rqWelcome: () => say(D.requests.welcome(field("rqPark") || undefined), "Welcome Center built"),
    rqResetBoard: () => say(D.requests.resetBoard(field("rqPark") || undefined), "A new board"),
    rqDay: () => say(D.requests.setDay(val("rqDay", 0)), "Park day set"),
    rqToday(arg) {
      const r = +arg ? D.requests.shiftToday(+arg) : D.requests.resetToday();
      say(r, "The local day is moved by " + r.offset + " day(s)");
    },
    rqBump(arg) {
      const r = D.requests.bump(arg, 1, field("rqPark") || undefined);
      say(r, r.ok ? `+1 ${arg}` : r.why);
    },
    rqGen() {
      ui.rqGen = D.requests.generate(Math.max(10, Math.min(20000, +val("rqN", 1000))), { biome: field("rqBiome") || "meadow", rank: +field("rqRank") || 3 });
      say(ui.rqGen.ok, `${ui.rqGen.boards} boards: ${ui.rqGen.ok ? "all fine" : ui.rqGen.bad.length + " problems"}`);
    },
    rqCheck() {
      ui.rqCheck = D.requests.selfCheck(70);
      say(ui.rqCheck.ok, `${ui.rqCheck.boards} boards over ${ui.rqCheck.cells} cells: ${ui.rqCheck.ok ? "all fine" : "problems"}`);
    },
    // scenarios
    scLoad(arg) {
      const r = D.scenarios.apply(arg);
      ui.scRep = r.repairs;
      say(
        r,
        r.ok ? `Loaded "${T.SCENARIOS.find((s) => s.id === arg).name}"` : r.why,
      );
    },
    scSave: () => say(D.scenarios.custom.save(field("scName")), "Saved"),
    scLoadMine(arg) {
      const r = D.scenarios.custom.load(arg);
      ui.scRep = r.repairs;
      say(r, "Loaded " + arg);
    },
    scDel: (arg) => say(D.scenarios.custom.remove(arg), "Deleted"),
  };

  // ================= the popup, the drawer, the launcher, the ribbon =================

  const closeAllPopups = () =>
    G.ParkUI &&
    G.ParkUI.closeAll &&
    G.ParkUI.popups.length &&
    G.ParkUI.closeAll();
  const inPopup = () => !!(G.ParkUI && G.ParkUI.popups.includes("dev"));
  const walking = () => !!(P.ExploreHost && P.ExploreHost.active);
  let drawer = null;

  function ensureChrome() {
    if ($("dv-ribbon")) return;
    const r = document.createElement("div");
    r.id = "dv-ribbon";
    r.setAttribute("role", "note");
    r.innerHTML = "<b>DEV</b> SANDBOX: your real save is untouched";
    document.body.appendChild(r);
    const l = document.createElement("button");
    l.id = "dv-launch";
    l.type = "button";
    l.className = "btn small";
    l.setAttribute("aria-haspopup", "dialog");
    l.setAttribute("aria-label", "DEV tools (Ctrl+Shift+D)");
    l.title = "DEV tools (Ctrl+Shift+D)";
    l.textContent = "DEV";
    l.addEventListener("click", toggle);
    document.body.appendChild(l);
    drawer = document.createElement("aside");
    drawer.id = "dv-drawer";
    drawer.className = "hidden";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "false");
    drawer.setAttribute("aria-labelledby", "dv-drawer-title");
    drawer.tabIndex = -1;
    drawer.innerHTML = `<header class="dv-dhead"><h2 id="dv-drawer-title">DEV tools</h2>
      <button type="button" class="btn small" data-dvd="pin" aria-pressed="true" title="Unpin: open as a popup again">Unpin</button>
      <button type="button" class="btn small" data-dvd="close" aria-label="Close the DEV drawer">×</button></header><div class="dv-dbody"></div>`;
    document.body.appendChild(drawer);
    drawer.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dvd]");
      if (!b) return;
      if (b.dataset.dvd === "close") hide();
      else setPinned(false);
    });
    drawer.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        hide();
      }
    });
    const bar = document.createElement("div");
    bar.id = "dv-perf";
    bar.className = "hidden";
    bar.setAttribute("role", "status");
    document.body.appendChild(bar);
  }
  function showDrawer() {
    ensureChrome();
    drawer.classList.remove("hidden");
    document.body.classList.add("dv-docked");
    attach(drawer.querySelector(".dv-dbody"));
    ui.open = true;
    window.dispatchEvent(new Event("resize")); // the scene resizes beside the drawer
    keep();
  }
  function hideDrawer() {
    if (!drawer) return;
    drawer.classList.add("hidden");
    document.body.classList.remove("dv-docked");
    if (host.el === drawer.querySelector(".dv-dbody")) detach();
    window.dispatchEvent(new Event("resize"));
  }
  function show() {
    ensureChrome();
    if (ui.pinned || walking()) return showDrawer();
    if (G.ParkUI && G.ParkUI.park) {
      G.ParkUI.open("dev");
      ui.open = true;
    }
    keep();
  }
  function hide() {
    hideDrawer();
    if (inPopup()) closeAllPopups();
    ui.open = false;
    keep();
  }
  const visible = () =>
    inPopup() || (drawer && !drawer.classList.contains("hidden"));
  function toggle() {
    if (visible()) hide();
    else show();
  }
  function setPinned(on) {
    ui.pinned = on;
    const was = visible();
    hideDrawer();
    if (inPopup()) closeAllPopups();
    if (was) show();
    keep();
  }

  function registerPopup() {
    if (!G.ParkUI || !G.ParkUI.POPUPS || G.ParkUI.POPUPS.dev)
      return !!(G.ParkUI && G.ParkUI.POPUPS);
    G.ParkUI.POPUPS.dev = {
      title: "DEV tools",
      icon: "info",
      dismissOutside: true,
      once: true,
      body: () =>
        '<div class="dv-popbody"></div><div class="pk-actions"><button type="button" class="btn small" data-dv-pin="1" aria-pressed="false" title="Dock the DEV tools at the side so the scene stays usable">Pin as a side drawer</button></div>',
      mount: (e) => {
        const box = e.body.querySelector(".dv-popbody");
        attach(box);
        e.body
          .querySelector("[data-dv-pin]")
          .addEventListener("click", () => setPinned(true));
      },
      resume: () => {
        if (host.el && !host.el.contains(document.activeElement)) render();
      },
      unmount: () => detach(),
    };
    // The catch lab scene: the real encounter card, mounted in a popup; closing the popup closes the lab (nothing is paid or caught).
    G.ParkUI.POPUPS.catchlab = {
      title: "Catch lab: the scene",
      icon: "ball",
      dismissOutside: false,
      once: true,
      focus: "body",
      body: () => '<div id="dv-catch"></div>',
      mount: (e) =>
        G.ParkUI.mountCatch(e.body.querySelector("#dv-catch"), () =>
          G.ParkUI.close(),
        ),
      unmount: () => {
        G.ParkUI.unmountCatch();
        D.catchLab.close();
      },
    };
    return true;
  }

  // ---------------- performance meter ----------------
  let perfT = 0;
  function setPerf(on) {
    ui.perf = !!on;
    ensureChrome();
    const el = $("dv-perf");
    if (on && !perfT) {
      D.perf.start();
      el.classList.remove("hidden");
      perfT = setInterval(() => {
        const s = D.perf.stats();
        el.textContent = `${s.fps} fps · frame p50 ${s.p50} ms · p95 ${s.p95} ms · max ${s.max} ms · scene ${s.cpu} ms`;
      }, 500);
    } else if (!on && perfT) {
      clearInterval(perfT);
      perfT = 0;
      D.perf.stop();
      el.classList.add("hidden");
    }
    keep();
    say(true, "Performance meter " + (on ? "on" : "off"));
  }

  // ---------------- keyboard: Ctrl+Shift+D toggles the DEV tools ----------------
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        (e.key === "D" || e.key === "d")
      ) {
        Event.prototype.preventDefault.call(e); // (explore-host.js switches the event's own preventDefault off outside the walk)
        e.stopPropagation();
        toggle();
      }
    },
    true,
  );

  // ---------------- boot: chrome now, the popup once park-ui.js is in place ----------------
  D.onChange(() => host.el && render());
  setInterval(() => {
    // A live walk or a changing clock keeps its numbers fresh while nobody is typing.
    if (
      host.el &&
      host.el.isConnected &&
      !host.el.contains(document.activeElement) &&
      ["exp", "parks"].includes(ui.tab)
    )
      render();
  }, 1000);
  function boot() {
    ensureChrome();
    let tries = 0;
    const t = setInterval(() => {
      if (registerPopup() || ++tries > 100) {
        clearInterval(t);
        if (ui.perf) setPerf(true);
        if (ui.open && G.ParkUI && G.ParkUI.park) show();
      }
    }, 50);
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot);
  else boot();

  D.ui = {
    state: ui,
    show,
    hide,
    toggle,
    setPinned,
    render,
    get pinned() {
      return ui.pinned;
    },
    get visible() {
      return visible();
    },
  };
})();
