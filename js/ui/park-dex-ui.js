/* ============ park-dex-ui.js — Pokemon Park: the Pokédex screens ============
 * Two popups (js/ui/park-ui.js POPUPS): "pokedex", the grid of every G.DEX species with a summary header, search, sort and
 * filters, and "dexentry", the entry of one species stacked on top of it (or on top of a resident's profile). It only
 * draws: the rules are js/park/dex.js, the tables js/park/dex-config.js; clicks that open other popups are routed by
 * park-ui.js (data-act="dex-open" / "dex-resident"), the filters of the grid are handled here.
 *
 * THE GRID IS VIRTUAL: only the rows in view (plus a row above and below) exist as elements, and every cell holds ONE
 * sprite canvas, so the page never holds more than DexConfig.GRID.maxCanvases of them whatever the screen size; a canvas
 * that leaves the view is released at once (its backing store is freed). The Idle sheet of a visible species is fetched
 * through the shared sprite loader (G.Sprites.sheet: one sheet per species, under its own LRU limit), `batch` at a time,
 * and drawn once, still (frame 0, facing the viewer): nothing in the grid animates. An UNKNOWN species is drawn as a
 * silhouette, in code, with canvas compositing (`source-in` over its own sprite): nothing but the number, the silhouette
 * and a hint is ever shown of it, and no filter, search or sort looks at what the player does not know.
 * The popup keeps its filters and its scroll position for the session: opening an entry on top of the grid and closing it
 * brings the grid back exactly as it was (the grid is kept, hidden, under the entry).
 * Keyboard: Tab reaches the grid; Left/Right/Up/Down/Home/End/PageUp/PageDown move between cells (one cell is tabbable),
 * Enter or Space opens the entry. Every cell is at least 44 px; with reduced motion nothing moves (the grid never animates).
 */
G.ParkDexUI = (() => {
  const P = G.Park,
    S = P.Species,
    D = P.Dex,
    C = P.DexConfig,
    GRID = C.GRID;
  let u = null; // helpers shared by park-ui.js: esc, ico, spr, strip, stat, bar, park()
  const state = { f: null, scroll: 0, active: 0, filtersOpen: false, normal: new Set() }; // what the grid keeps while the page lives
  let view = null; // the grid on screen (null when its popup is closed)

  const esc = (s) => u.esc(s);
  const cur = () => u.park();
  const typeIds = () => Object.keys(G.U.TYPE_NAME);
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString() : "");
  /** Stop a key from also doing its default (explore-host.js turns the event's own preventDefault off outside the walk). */
  const stop = (e) => Event.prototype.preventDefault.call(e);

  function init(helpers) {
    u = helpers;
    state.f = D.blankFilter();
  }

  // ---------------- still sprites ----------------

  const queue = []; // canvases waiting for their sheet
  let inflight = 0; // sheets being fetched right now (at most GRID.batch)

  /** The "?" a sprite that cannot be loaded leaves in its place. */
  function placeholder(cv) {
    const x = cv.getContext("2d");
    x.clearRect(0, 0, cv.width, cv.height);
    x.fillStyle = "rgba(190,210,255,.5)";
    x.font = `bold ${Math.round(cv.height * 0.4)}px Pixelify, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText("?", cv.width / 2, cv.height / 2);
  }
  /**
   * Draws frame 0 of the Idle sheet facing the viewer, centred and scaled by a whole number. `mode` 'silhouette' paints
   * the shape dark with canvas compositing: `source-in` keeps the fill only where the sprite has pixels.
   * → false while the sheet is not ready.
   */
  function drawStill(cv, dex, mode) {
    const shiny = cv.dataset.sshiny === "1"; // a species Survivor owns shiny: the shiny sheet (cosmetic)
    const sh = G.Sprites.sheet(dex, "Idle", shiny),
      m = G.Sprites.animMeta(dex, "Idle", shiny);
    if (!sh || !m || !sh.ready) return false;
    const x = cv.getContext("2d");
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cv.width, cv.height);
    x.imageSmoothingEnabled = false;
    const k = Math.max(
      1,
      Math.floor(Math.min(cv.width / m.w, cv.height / m.h)),
    );
    x.drawImage(
      sh.img,
      0,
      0,
      m.w,
      m.h,
      Math.round((cv.width - m.w * k) / 2),
      Math.round((cv.height - m.h * k) / 2),
      m.w * k,
      m.h * k,
    );
    if (mode === "silhouette") {
      x.globalCompositeOperation = "source-in";
      x.fillStyle = "#0b1233";
      x.fillRect(0, 0, cv.width, cv.height);
      x.globalCompositeOperation = "source-over";
    }
    // The pixels are in the canvas now: mark the sheet as long idle, so the loader's own LRU (G.Sprites, 200 sheets) drops it
    // first when it needs room. Without this a quick scroll through the list keeps ~1000 sheets "recently used" for 20 s.
    // A sheet the park scene is drawing is touched again by the scene on its next frame, so nothing it uses is lost.
    sh.at = 0;
    return true;
  }
  const paint = (cv) => {
    if (!drawStill(cv, +cv.dataset.sdex, cv.dataset.smode)) placeholder(cv);
  };
  /** Fetches the sheets of the queued canvases `batch` at a time and paints each when it is there. */
  function pump() {
    while (inflight < GRID.batch && queue.length) {
      const cv = queue.shift();
      if (!cv.isConnected) continue; // scrolled away before its turn: never fetched
      const sh = G.Sprites.sheet(+cv.dataset.sdex, "Idle", cv.dataset.sshiny === "1");
      if (!sh || sh.failed) {
        placeholder(cv);
        continue;
      }
      if (sh.ready) {
        paint(cv);
        continue;
      }
      inflight++;
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        inflight--;
        clearTimeout(timer);
        if (cv.isConnected) paint(cv);
        pump();
      };
      const timer = setTimeout(fin, GRID.stillTimeout); // a sheet that never answers must not stall the queue
      sh.img.addEventListener("load", fin, { once: true });
      sh.img.addEventListener("error", fin, { once: true });
    }
  }
  /** Asks for one still canvas (data-sdex = species, data-smode = 'sprite' | 'silhouette') to be painted. */
  function request(cv) {
    queue.push(cv);
    pump();
  }
  /** Paints every still canvas under `root` (the entry popup calls this after each redraw). */
  function paintStills(root) {
    root.querySelectorAll("canvas[data-sdex]").forEach(request);
  }

  /**
   * Does the player own a shiny of this species: caught or hatched in a park (the record stays after a release), or owned in
   * PokéSurvivor (save.shiny, js/link/link.js)? Only an owned species says so (dex.js hasShiny), so nothing leaks about an unknown one.
   */
  const shinyOf = (dex) => !!(cur() && D.hasShiny(cur(), dex));

  // ---------------- the summary header ----------------

  function summaryHtml(p) {
    const s = D.summary(p);
    const gens = s.gens
      .map(
        (g) =>
          `<span class="pk-dex-gen" role="listitem" title="${esc(`${g.name}: ${g.owned} owned, ${g.seen} seen, of ${g.total}`)}"><b>${esc(g.name)}</b><i class="pk-dex-meter" aria-hidden="true"><u class="s" style="width:${g.pctSeen}%"></u><u class="o" style="width:${g.pct}%"></u></i><em>${g.pct}%</em></span>`,
      )
      .join("");
    return `${u.strip(u.stat("Seen", s.seen), u.stat("Owned", s.owned), u.stat("Total", s.total), u.stat("Complete", `${s.pctOwned}%`), u.stat("Shiny", s.shinies))}
      <div class="pk-dex-gens" role="list" aria-label="Owned, by generation">${gens}</div>${G.ParkLegendsUI.dexButton(p)}`;
  }

  // ---------------------------------------------------------------- the grid popup

  const chip = (f, v, label, on, extra = "") =>
    `<button type="button" class="btn small pk-dex-chip ${on ? "gold" : ""}" data-dexf="${f}" data-v="${esc(v)}" aria-pressed="${on}" ${extra}>${label}</button>`;

  /** The shell of the Pokédex popup (drawn once: the grid and its controls then live on their own). */
  function shellHtml(p) {
    const f = state.f;
    const types = typeIds()
      .map((t) => chip("type", t, esc(G.U.TYPE_NAME[t]), f.types.includes(t)))
      .join("");
    const habs = P.Biomes.LIST.map(
      (b) => `<option value="${b.id}">${esc(b.habitat.name)}</option>`,
    ).join("");
    const gens = C.GENERATIONS.map(
      (g) => `<option value="${g.gen}">${g.gen} ${esc(g.name)}</option>`,
    ).join("");
    const sorts = C.SORTS.map(
      (s) => `<option value="${s.id}">${esc(s.label)}</option>`,
    ).join("");
    return `<div class="pk-dex">
      <div class="pk-dex-sum" id="pk-dex-sum">${summaryHtml(p)}</div>
      <div class="pk-dex-tools">
        <input id="pk-dex-q" class="field" type="search" maxlength="24" placeholder="Name or #" aria-label="Search by name or number" spellcheck="false" autocomplete="off" value="${esc(f.q)}">
        <select id="pk-dex-sort" class="field" aria-label="Sort by">${sorts}</select>
        <button type="button" class="btn small" data-dexf="desc" aria-pressed="${f.desc}" aria-label="Reverse the order" title="Reverse the order">⇅</button>
      </div>
      <details class="pk-dex-more" id="pk-dex-more"><summary>Filters <span id="pk-dex-fcount" class="pk-muted"></span></summary>
        <div class="pk-dex-filters">
          <div class="pk-actions" role="group" aria-label="Discovery state">${["unknown", "seen", "owned"].map((v) => chip("state", v, v[0].toUpperCase() + v.slice(1), f.states.includes(v))).join("")}
            ${chip("evolvable", "1", u.ico("evolve", 14) + " Can evolve now", f.evolvable)}${chip("hint", "1", "Has a hint", f.hint)}${chip("shiny", "1", u.ico("shiny", 14) + " Shiny", f.shiny)}</div>
          <div class="pk-dex-pair"><label for="pk-dex-gen">Generation</label><select id="pk-dex-gen" class="field"><option value="0">All</option>${gens}</select>
            <label for="pk-dex-hab">Habitat</label><select id="pk-dex-hab" class="field"><option value="">All</option>${habs}</select></div>
          <div class="pk-actions" role="group" aria-label="Types (any of)">${types}</div>
        </div>
      </details>
      <div class="pk-dex-countrow"><p class="pk-muted pk-dex-count" id="pk-dex-count" aria-live="polite"></p>
        <button type="button" class="btn small ghost" data-dexf="clear" id="pk-dex-clear" hidden>Clear filters</button></div>
      <div class="pk-dex-vp" id="pk-dex-vp" role="group" aria-label="Pokédex entries. Arrow keys move, Enter opens an entry.">
        <div class="pk-dex-sp" id="pk-dex-sp"></div><p class="pk-dex-none pk-muted" id="pk-dex-none" hidden>No Pokémon match these filters.</p></div></div>`;
  }

  const cellHtml = (row) => {
    const { dex, state: st, d } = row;
    const badge =
      st === "owned"
        ? u.ico("ball", 14)
        : st === "seen"
          ? '<i class="pk-dex-eye"></i>'
          : "";
    const sh = st === "owned" && shinyOf(dex); // Survivor owns its shiny: the shiny sprite and a star (no effect)
    return `<canvas width="${GRID.still}" height="${GRID.still}" data-sdex="${dex}" data-smode="${st === "unknown" ? "silhouette" : "sprite"}"${sh ? ' data-sshiny="1"' : ""} aria-hidden="true"></canvas>
      <span class="pk-dex-n">${D.numberOf(dex)}</span><span class="pk-dex-nm">${esc(D.labelOf(st, dex))}</span><span class="pk-dex-bd" aria-hidden="true">${sh ? u.ico("shiny", 12) : ""}${st === "owned" ? G.ParkLegendsUI.dexMark(cur(), dex) : ""}${badge}</span>`;
  };
  const cellLabel = (row) =>
    `${D.numberOf(row.dex)} ${row.state === "unknown" ? "unknown" : row.d.name}, ${row.state}${row.state === "owned" && G.ParkLegendsUI.dexMark(cur(), row.dex) ? ", befriended guardian" : ""}`;

  /** Releases a cell: out of the page, and its canvas freed (a 0 x 0 canvas keeps no pixels). */
  function drop(idx) {
    const el = view.cells.get(idx);
    if (!el) return;
    const cv = el.querySelector("canvas");
    if (cv) cv.width = cv.height = 0;
    el.remove();
    view.cells.delete(idx);
  }
  const dropAll = () => [...view.cells.keys()].forEach(drop);

  function makeCell(idx) {
    const row = view.rows[idx];
    const b = document.createElement("button");
    b.type = "button";
    b.className = `pk-dex-cell st-${row.state}`;
    b.dataset.act = "dex-open";
    b.dataset.id = row.dex;
    b.dataset.idx = idx;
    b.setAttribute("aria-label", cellLabel(row));
    b.tabIndex = -1;
    b.innerHTML = cellHtml(row);
    const r = Math.floor(idx / view.cols),
      c = idx % view.cols;
    b.style.cssText = `width:${view.cellW}px;height:${GRID.cellH}px;transform:translate(${Math.round(c * view.cellW)}px,${r * GRID.cellH}px)`;
    view.sp.appendChild(b);
    view.cells.set(idx, b);
    request(b.querySelector("canvas"));
  }

  /**
   * Builds the cells that are in view and drops the others: the heart of the virtual grid. The window is the visible
   * rows plus `bufferRows` on each side, cut to `maxCanvases` cells at most.
   */
  function layout() {
    if (!view) return;
    const vp = view.vp,
      n = view.rows.length;
    const W = vp.clientWidth || 640,
      H = vp.clientHeight || 420;
    const cols = Math.max(1, Math.floor(W / GRID.minCell));
    if (cols !== view.cols) {
      dropAll(); // the cells' places change with the column count
      view.cols = cols;
    }
    view.cellW = W / cols;
    const rowsN = Math.ceil(n / cols);
    view.sp.style.height = rowsN * GRID.cellH + "px";
    const top = vp.scrollTop;
    let first = Math.max(0, Math.floor(top / GRID.cellH) - GRID.bufferRows),
      last = Math.min(
        rowsN - 1,
        Math.floor((top + H) / GRID.cellH) + GRID.bufferRows,
      );
    const maxRows = Math.max(1, Math.floor(GRID.maxCanvases / cols));
    if (last - first + 1 > maxRows) last = first + maxRows - 1;
    const lo = first * cols,
      hi = Math.min(n, (last + 1) * cols);
    for (const idx of [...view.cells.keys()])
      if (idx < lo || idx >= hi) drop(idx);
    for (let i = lo; i < hi; i++) if (!view.cells.has(i)) makeCell(i);
    // One cell is tabbable: the active one, or the first in view when the active one is not on screen.
    const tab = view.cells.has(state.active) ? state.active : lo;
    for (const [idx, el] of view.cells) {
      el.tabIndex = idx === tab ? 0 : -1;
      el.style.width = view.cellW + "px";
    }
    view.none.hidden = n > 0;
  }

  /** Scrolls so that cell `idx` is fully in view. */
  function reveal(idx) {
    const vp = view.vp,
      row = Math.floor(idx / view.cols),
      top = row * GRID.cellH,
      H = vp.clientHeight || 420;
    if (top < vp.scrollTop) vp.scrollTop = top;
    else if (top + GRID.cellH > vp.scrollTop + H)
      vp.scrollTop = top + GRID.cellH - H;
  }
  function moveTo(idx) {
    const n = view.rows.length;
    if (!n) return;
    state.active = Math.max(0, Math.min(n - 1, idx));
    reveal(state.active);
    layout();
    const el = view.cells.get(state.active);
    if (el) el.focus({ preventScroll: true });
  }

  const activeFilters = (f) =>
    (f.q ? 1 : 0) +
    (f.gen ? 1 : 0) +
    f.types.length +
    (f.habitat ? 1 : 0) +
    f.states.length +
    (f.evolvable ? 1 : 0) +
    (f.hint ? 1 : 0) +
    (f.shiny ? 1 : 0);

  /** Brings the controls in line with the filter state (values, pressed buttons, the count of active filters). */
  function syncTools() {
    const f = state.f,
      r = view.root;
    r.querySelector("#pk-dex-q").value = f.q;
    r.querySelector("#pk-dex-sort").value = f.sort;
    r.querySelector("#pk-dex-gen").value = String(f.gen);
    r.querySelector("#pk-dex-hab").value = f.habitat;
    r.querySelectorAll("[data-dexf]").forEach((b) => {
      const k = b.dataset.dexf,
        v = b.dataset.v;
      const on =
        k === "state"
          ? f.states.includes(v)
          : k === "type"
            ? f.types.includes(v)
            : k === "evolvable"
              ? f.evolvable
              : k === "hint"
                ? f.hint
                : k === "shiny"
                  ? f.shiny
                  : k === "desc"
                    ? f.desc
                    : null;
      if (on === null) return;
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("gold", on);
    });
    const n = activeFilters(f);
    r.querySelector("#pk-dex-fcount").textContent = n ? `(${n} on)` : "";
    r.querySelector("#pk-dex-clear").hidden = D.isPlain(f);
  }

  /** Runs the query again (the filters changed) and starts the grid from the top. */
  function refresh(keepScroll = false) {
    view.rows = D.query(cur(), state.f);
    const total = G.DEX.length;
    view.count.textContent = `Showing ${view.rows.length} of ${total}${D.isPlain(state.f) ? "" : " (filtered)"}`;
    syncTools();
    dropAll();
    if (!keepScroll) {
      view.vp.scrollTop = 0;
      state.scroll = 0;
      state.active = 0;
    }
    layout();
  }

  const toggle = (list, v) =>
    list.includes(v) ? list.filter((x) => x !== v) : list.concat(v);
  /** A click on one of the filter controls. */
  function onTools(ev) {
    const b = ev.target.closest("[data-dexf]");
    if (!b || !view) return;
    const f = state.f,
      k = b.dataset.dexf,
      v = b.dataset.v;
    if (k === "state") f.states = toggle(f.states, v);
    else if (k === "type") f.types = toggle(f.types, v);
    else if (k === "evolvable") f.evolvable = !f.evolvable;
    else if (k === "hint") f.hint = !f.hint;
    else if (k === "shiny") f.shiny = !f.shiny;
    else if (k === "desc") f.desc = !f.desc;
    else if (k === "clear")
      state.f = Object.assign(D.blankFilter(), { sort: f.sort, desc: f.desc });
    else return;
    refresh();
  }
  function onField(ev) {
    const t = ev.target,
      f = state.f;
    if (!view) return;
    if (t.id === "pk-dex-q") f.q = t.value;
    else if (t.id === "pk-dex-sort") f.sort = t.value;
    else if (t.id === "pk-dex-gen") f.gen = +t.value || 0;
    else if (t.id === "pk-dex-hab") f.habitat = t.value;
    else return;
    refresh();
  }
  /** Arrow keys between cells (Left/Right by one, Up/Down by a row), Home/End, PageUp/PageDown by a screen of rows. */
  function onKey(ev) {
    const cell = ev.target.closest && ev.target.closest(".pk-dex-cell");
    if (!cell || !view) return;
    const i = +cell.dataset.idx,
      c = view.cols;
    const page =
      Math.max(1, Math.floor((view.vp.clientHeight || 420) / GRID.cellH) - 1) *
      c;
    const to = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      ArrowUp: i - c,
      ArrowDown: i + c,
      Home: 0,
      End: view.rows.length - 1,
      PageUp: i - page,
      PageDown: i + page,
    }[ev.key];
    if (to === undefined) return;
    stop(ev);
    moveTo(to);
  }
  function onScroll() {
    state.scroll = view.vp.scrollTop;
    layout();
  }

  /** The popup is on screen (park-ui.js calls this once, after the shell is drawn). */
  function mount(e) {
    const root = e.body.querySelector(".pk-dex");
    view = {
      e,
      root,
      vp: root.querySelector("#pk-dex-vp"),
      sp: root.querySelector("#pk-dex-sp"),
      none: root.querySelector("#pk-dex-none"),
      count: root.querySelector("#pk-dex-count"),
      cells: new Map(),
      rows: [],
      cols: 0,
      cellW: GRID.minCell,
    };
    root.addEventListener("click", onTools);
    root.addEventListener("input", onField);
    root.addEventListener("change", onField);
    view.vp.addEventListener("keydown", onKey);
    view.vp.addEventListener("scroll", onScroll, { passive: true });
    if (window.ResizeObserver) {
      view.ro = new ResizeObserver(() => layout());
      view.ro.observe(view.vp);
    }
    root.querySelector("#pk-dex-more").open =
      state.filtersOpen || activeFilters(state.f) > 0;
    root
      .querySelector("#pk-dex-more")
      .addEventListener("toggle", (ev) => (state.filtersOpen = ev.target.open));
    refresh(true);
    view.vp.scrollTop = state.scroll; // the grid comes back where the player left it
    layout();
  }
  /** Called on every redraw of the park while the popup is on top: the numbers follow, the grid stays as it is. */
  function resume() {
    if (!view) return;
    const s = view.root.querySelector("#pk-dex-sum"),
      html = summaryHtml(cur());
    if (s._html !== html) {
      s.innerHTML = html;
      s._html = html;
    }
    if (view.vp.scrollTop !== state.scroll) view.vp.scrollTop = state.scroll;
    layout();
  }
  /** The popup closed: remember where the grid was, free every canvas. */
  function unmount() {
    if (!view) return;
    state.scroll = view.vp.scrollTop;
    if (view.ro && view.ro.disconnect) view.ro.disconnect();
    dropAll();
    view = null;
  }

  // ---------------------------------------------------------------- the entry popup

  const entryTitle = (dex) => {
    const p = cur(),
      st = D.stateOf(p, dex);
    return `${D.numberOf(dex)} ${D.labelOf(st, dex)}`;
  };

  /** A still sprite (or silhouette) in an entry: painted by paintStills after the popup is drawn. */
  const still = (dex, size, mode, label) =>
    `<canvas class="pk-still" width="${size}" height="${size}" data-sdex="${dex}" data-smode="${mode}" role="img" aria-label="${esc(label)}"></canvas>`;

  function familyHtml(p, dex) {
    const fam = D.family(p, dex);
    if (!fam)
      return `<p class="pk-muted">${esc(S.name(dex))} does not evolve and is not an evolution of anything.</p>`;
    const nameOf = (st, d) => (st === "unknown" ? `???` : esc(S.name(d)));
    const stageName = ["Basic", "Stage 1", "Stage 2", "Stage 3"];
    return `<ul class="pk-dex-fam">${fam.stages
      .map((s) => {
        const edges = s.edges
          .map(
            (e) =>
              `<li>Becomes <b>${nameOf(e.toState, e.to)}</b> <span class="pk-muted">${D.numberOf(e.to)}</span>: ${e.conditions.map((c) => `<span class="pk-chip${c.deferred ? " no" : ""}"${c.deferred ? ` title="${esc(c.deferred)}"` : ""}>${G.ParkEvoUI.condPic(c, 14)} ${esc(c.text)}${c.deferred ? " (not available yet)" : ""}</span>`).join(" ")}</li>`,
          )
          .join("");
        return `<li class="${s.current ? "cur" : ""}">${still(s.dex, 56, s.state === "unknown" ? "silhouette" : "sprite", s.state === "unknown" ? "Silhouette of an unknown Pokémon" : S.name(s.dex))}
          <div class="grow"><b>${nameOf(s.state, s.dex)}</b> <span class="pk-muted">${D.numberOf(s.dex)} · ${stageName[s.stage] || "Stage " + s.stage}${s.current ? " · this entry" : ""}</span>
            ${s.state === "owned" ? '<span class="pk-chip ok">Owned</span>' : s.state === "seen" ? '<span class="pk-chip">Seen</span>' : '<span class="pk-chip no">Unknown</span>'}
            ${edges ? `<ul class="pk-dex-edges">${edges}</ul>` : '<p class="pk-muted">Final form.</p>'}</div></li>`;
      })
      .join("")}</ul>`;
  }

  function progressHtml(p, dex) {
    const pr = D.progress(p, dex);
    const steps = pr.steps
      .map((s) => {
        const reward = [
          s.rp ? `+${s.rp} research` : "",
          s.rep ? `+${s.rep} reputation` : "",
        ]
          .filter(Boolean)
          .join(", ");
        return `<li class="${s.met ? "done" : ""}"><span class="pk-chip ${s.met ? "ok" : ""}">${s.met ? "Done" : "Not yet"}</span> ${esc(s.text)} <span class="pk-muted">(${reward}${s.paid ? ", paid" : ""})</span></li>`;
      })
      .join("");
    return `${u.bar("Research", pr.pct, `${pr.done}/${pr.total}`, pr.pct >= 100 ? "hi" : "mid")}<ul class="pk-dex-steps">${steps}</ul>
      <p class="pk-muted">Each step pays once per species, even if the Pokémon is released later.</p>`;
  }

  function individualsHtml(p, dex) {
    const own = D.individuals(p, dex);
    const rows = own.residents
      .map((r) => {
        const pk = P.parkOf(p, r.park);
        const away = p.expedition && p.expedition.team.includes(r.id);
        return `<div class="pk-slot full">${u.spr(r.dex, 48, { scale: 1, shiny: !!r.shiny })}<div class="grow"><b>${esc(P.nameOf(r))}</b> <span class="pk-muted">Lv ${r.lvl} · friendship ${Math.floor(r.friend)}</span>${G.ParkNurseryUI.dexTrait(r)}<br>
          <span class="pk-muted">Lives in ${esc(pk ? pk.name : "?")}${away ? " · out on an expedition" : r.job ? " · on duty" : ""}</span></div>
          <button type="button" class="btn small" data-act="dex-resident" data-id="${r.id}">Open profile</button></div>`;
      })
      .join("");
    const stored = own.stored
      .map(
        (r) =>
          `<div class="pk-slot full">${u.spr(r.dex, 48, { scale: 1, shiny: !!r.shiny })}<div class="grow"><b>${esc(P.nameOf(r))}</b> <span class="pk-chip">${u.ico("storage", 12)} In storage</span> <span class="pk-muted">Lv ${r.lvl} · friendship ${Math.floor(r.friend)}</span><br>
          <span class="pk-muted">Frozen in Storage since ${esc(fmtDate(r.storedAt))}: it counts as owned</span></div>
          <button type="button" class="btn small" data-act="store-open" data-id="${r.id}">${u.ico("storage", 14)} Open in Storage</button></div>`,
      )
      .join("");
    const waiting = own.waiting
      .map(
        (w) =>
          `<div class="pk-slot full">${u.spr(w.dex, 48, { scale: 1, shiny: !!w.shiny })}<div class="grow"><b>${esc(S.name(w.dex))}</b> <span class="pk-muted">Lv ${w.lvl} · waiting for a home</span></div>
          <button type="button" class="btn small" data-act="push" data-arg="home">Choose a home</button></div>`,
      )
      .join("");
    return (
      rows + stored + waiting ||
      '<p class="pk-muted">None of them lives in your parks right now.</p>'
    );
  }

  /** The entry of one species. An unknown one shows its number, a silhouette and a hint, and nothing else. */
  function entryHtml(dex) {
    const p = cur(),
      d = G.DEX_BY[dex];
    if (!d) return null;
    const live = D.liveSet(p),
      st = D.stateOf(p, dex, live),
      hint = D.hintOf(p, dex, live);
    if (st === "unknown")
      return `<div class="pk-card"><div class="pk-profile">${still(dex, 112, "silhouette", "Silhouette of an unknown Pokémon")}
        <div class="grow"><h3>${D.numberOf(dex)} <span class="pk-muted">Unknown</span></h3>
          <p><b>Hint:</b> ${esc(hint.text)}</p>
          <p class="pk-muted">You have not met this Pokémon yet. Nothing else is known about it.</p></div></div></div>`;
    const sp = S.get(dex),
      cnt = D.counts(p, dex);
    const habitats = sp.habitats
      .map(
        (h) =>
          `<span class="pk-chip">${u.emb(P.Biomes.get(h), 16)} ${esc(P.Biomes.get(h).name)}</span>`,
      )
      .join(" ");
    const where = D.whereText(p.dex[dex]);
    const seenLine = [
      where ? `First seen in ${esc(where)}` : "",
      p.dex[dex] && p.dex[dex].seen ? fmtDate(p.dex[dex].seen) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const hasShiny = st === "owned" && shinyOf(dex);
    const shiny = hasShiny && !state.normal.has(dex); // the switch below shows the normal colours of a species whose shiny you own
    const head = `<div class="pk-card"><div class="pk-profile">${u.spr(dex, 112, { scale: 3, shiny })}
        <div class="grow"><h3>${esc(d.name)} ${hasShiny ? `<span class="pk-shiny" title="You own its shiny" role="img" aria-label="shiny">${u.ico("shiny", 18)}</span>` : ""} <span class="pk-muted">${D.numberOf(dex)}</span></h3>${G.UI.typeChips(d.types)}
          ${hasShiny ? `<p><button type="button" class="btn small ghost" data-act="dex-shiny" data-id="${dex}" aria-pressed="${shiny}">${shiny ? "Showing: shiny. Show normal colours" : "Showing: normal. Show shiny colours"}</button></p>` : ""}
          <p>${G.UI.stars(d.rarity)} <span class="pk-muted">Rarity ${d.rarity} of 5 · generation ${d.gen}</span></p>
          <p><span class="pk-muted">Prefers:</span> ${habitats}</p>
          <p class="pk-muted">${seenLine || "Seen on an expedition."}</p>
          ${st === "seen" ? `<p><b>Where to look:</b> ${esc(hint.text)}</p><p class="pk-muted">Not owned yet: welcome one to a park to unlock the full entry.</p>` : ""}</div></div></div>`;
    if (st === "seen") return head + G.ParkLegendsUI.dexSection(p, dex); // a seen guardian says where its story is told
    const skill = S.skill(dex);
    const own = p.dex[dex] || D.blank();
    const farewells = p.released
      .filter((e) => e.dex === dex)
      .slice(-3)
      .reverse()
      .map((e) => `${esc(e.name)}${e.at ? " (" + fmtDate(e.at) + ")" : ""}`);
    const stats = `<p class="pk-muted">Welcomed ${cnt.caught} · evolved ${cnt.evolved} · knocked out ${cnt.ko} · released ${cnt.released} · hatched ${cnt.hatched}${own.own ? " · first obtained " + fmtDate(own.own) : ""}</p>${farewells.length ? `<p class="pk-muted">Released into the wild: ${farewells.join(", ")}.</p>` : ""}`;
    return `${head}
      <div class="pk-card"><h3>In the park</h3>
        <p><b>${esc(skill.name)}</b>: ${esc(skill.text)}</p>
        <p><span class="pk-muted">Expedition roles:</span> ${sp.roles.map((x) => `<span class="pk-chip">${esc(x)}</span>`).join(" ")} <span class="pk-muted">· takes ${sp.size} space</span></p></div>
      <div class="pk-card"><h3>Evolution family</h3>${familyHtml(p, dex)}</div>
      ${G.ParkNurseryUI.dexSection(p, dex)}
      ${G.ParkLegendsUI.dexSection(p, dex)}
      ${shinySection(p, dex, hasShiny)}
      ${G.ParkLinkUI.dexSection(p, dex)}
      <div class="pk-card"><h3>Research</h3>${progressHtml(p, dex)}${stats}</div>
      <div class="pk-card"><h3>Your ${esc(d.name)}</h3>${individualsHtml(p, dex)}</div>`;
  }

  /** The "Shiny" card of an entry: what the park holds of it (count, first date, where it came from) and what Survivor adds. */
  function shinySection(p, dex, has) {
    if (!has && !P.Shiny.eligible(dex)) return "";
    const r = p.dex[dex] || {};
    const here = (r.shiny || 0) > 0;
    const live = D.shinyNow(p, dex);
    const sv = D.survivorShiny(dex);
    if (!has)
      return `<div class="pk-card"><h3>${u.ico("shiny", 16)} Shiny</h3><p class="pk-muted">A shiny ${esc(S.name(dex))} can appear on an expedition (the Shiny Sign in Expedition shows your chances) or hatch from an egg. You do not own one yet.</p></div>`;
    return `<div class="pk-card"><h3>${u.ico("shiny", 16)} Shiny</h3>
      ${here ? `<p>Shinies in your parks: <b>${r.shiny}</b> · first on ${fmtDate(r.shinyAt)} · ${r.shinySrc === "egg" ? "hatched from an egg" : "found on an expedition"}.</p>` : ""}
      ${live && !here ? `<p>A shiny ${esc(S.name(dex))} lives in your park: it evolved from a shiny you found.</p>` : ""}
      ${sv ? `<p class="pk-muted">You also own its shiny in PokéSurvivor. That one stays there: a shiny of the park never goes to Survivor, and the other way round it is only a colour here.</p>` : ""}
      <p class="pk-muted">A shiny only looks different: its friendship, skills and evolution are the same.</p></div>`;
  }
  /** The switch of an entry between its normal and its shiny colours (a view setting, never saved). */
  function toggleShiny(dex) {
    dex = +dex;
    if (state.normal.has(dex)) state.normal.delete(dex);
    else state.normal.add(dex);
  }

  return {
    init,
    shellHtml,
    mount,
    resume,
    unmount,
    toggleShiny,
    entryTitle,
    entryHtml,
    paintStills,
    request,
    state,
    summaryHtml,
  };
})();
