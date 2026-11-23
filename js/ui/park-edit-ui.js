/* ============ park-edit-ui.js — Pokemon Park: the edit mode screens ============
 * The player edits the park on the TILE GRID: buy things in the Shop, place them with a ghost that shows whether the spot is
 * valid, select an object to move, turn or remove it, undo and redo, and leave with Done (a summary of what changed). The rules
 * are in js/park/decor.js (pure); this file draws and routes input. It follows the popup architecture of park-ui.js:
 *
 *   the bar        a launcher "Edit" (park-ui.js) enters the mode; while editing a slim toolbar takes the bar's place:
 *                  Done, Undo, Redo, Rotate, Move, Remove, the coins, Shop, Discard
 *   popups         Shop (the palette), Done (the summary) and Discard (a confirmation): real popups of the POPUPS registry,
 *                  with `dismissOutside`; closing one never commits or cancels anything permanent
 *   the scene      a faint grid, the building plots as blocks that cannot be moved, the ghost of the armed item (green or red
 *                  with the reason) and a selection outline; residents keep living and walk around the edits
 *   the panel      a small panel beside the selected object (Move, Rotate, Remove with its refund, Info), clamped to the stage
 *
 * Input. Mouse: hover moves the ghost, click places or selects, drag moves an object, right click or Esc cancels. Touch: tap
 * places, drag moves, long press selects. Keyboard: arrows move the ghost a tile, Enter places or selects, R turns, Delete removes,
 * Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z redoes, Esc cancels the armed action, then the selection.
 * Edit mode is off during an expedition and while a catch scene is open (canEnter says why).
 *
 * The map can be bigger than the screen (park size, size-config.js): every pointer, ghost, panel and grid computation goes through the scene's
 * ONE view (js/park/view.js, handed in as X.view): a drag on empty ground pans it (park-ui.js decides: a press that starts on an object
 * belongs to this file, see holding()), Shift + arrows pan it, the keyboard ghost drags it along, and the grid is only drawn over what is on screen.
 */
G.ParkEditUI = (() => {
  const C = () => G.Park.DecorConfig;
  const D = () => G.Park.Decor;
  const M = () => G.Park.Map;
  const E = () => G.Park.Economy;
  const H = () => G.Park.Habitats;
  const R = () => G.Park.Residents;
  const $ = (id) => document.getElementById(id);
  const key = (x, y) => x + "," + y;
  const snd = (name) => G.Park.Audio && G.Park.Audio.onEvent(name); // the park's sound (js/park/audio.js), optional

  let X = null; // what park-ui.js lends us: { park(), cur(), esc, ico, toast, popups, render, commit, host, canvas, view }
  let on = false;
  let ses = null; // the edit session (decor.js begin)
  let tool = "select"; // 'select' | 'place' (an item is armed) | 'move' (an object is being carried)
  let armed = null; // { kind, rot, manual }: the item to place; `manual` = the player turned it, so fences stop snapping
  let selId = null; // the selected object
  let moveRot = 0;
  let cursor = null; // the tile under the pointer (or the keyboard cursor)
  let ghostCache = null;
  let down = null; // a press in progress { t, id, moved, timer, x0, y0 }
  let shopCat = "all"; // filter of the shop: all | decor | functional | terrain
  let shopAll = false; // false: only this biome's catalog; true: every item, the others locked
  let infoOpen = false;
  let status = "";
  let reservedMap = null; // tile key -> 'gate' | 'garden' | 'plot' of the scene on edit

  const pk = () => X.cur();
  const TS = () => M().TS;

  // ---------------- state: entering and leaving ----------------

  /** May the player edit now? → { ok, why } (the Edit launcher shows `why` when it is off). */
  function canEnter() {
    const p = X.park();
    if (!p) return { ok: false, why: "No park yet." };
    if (X.host.active)
      return {
        ok: false,
        why: "The expedition walk is on screen. Edit the park when the team is home.",
      };
    if (p.expedition && p.expedition.enc)
      return {
        ok: false,
        why: "A catch scene is open. Finish the encounter first.",
      };
    if (p.expedition)
      return {
        ok: false,
        why: "An expedition is in progress. Bring the team home to edit the park.",
      };
    return { ok: true, why: "" };
  }

  /** Enters the edit mode on the park on screen. */
  function enter() {
    if (on) return true;
    const c = canEnter();
    if (!c.ok) {
      X.toast(c.why, 3500);
      return false;
    }
    X.popups.closeAll();
    const p = X.park(),
      park = pk();
    ses = D().begin(p, park, M().active);
    ses.onChange = changed;
    on = true;
    tool = "select";
    armed = selId = cursor = ghostCache = down = null;
    infoOpen = false;
    reservedMap = new Map();
    const sc = M().active; // the land the park owns: from the walls of its own step inwards
    for (let ty = sc.minTy + 1; ty < sc.H - 1; ty++)
      for (let tx = 1; tx < sc.W - 1; tx++)
        if (sc.reserved(tx, ty)) reservedMap.set(key(tx, ty), sc.reserved(tx, ty));
    $("park-app").classList.add("editing");
    snd("edit.enter");
    say(
      "Pick something in the Shop, or select an object to move, turn or remove it.",
    );
    X.render();
    R().revalidate();
    focusBar();
    return true;
  }

  /**
   * Leaves the mode. `commit` keeps the changes (the save is written once, here); otherwise every step is rolled back and the
   * money returned. Residents are told about the new layout either way.
   */
  function exit(commit) {
    if (!on) return;
    if (commit) X.commit();
    else ses.discard();
    on = false;
    ses = null;
    tool = "select";
    armed = selId = cursor = ghostCache = down = null;
    reservedMap = null;
    $("park-app").classList.remove("editing");
    snd("edit.exit");
    $("park-edit-panel").classList.add("hidden");
    $("park-edit-status").classList.add("hidden");
    R().revalidate();
    X.popups.closeAll();
    X.render();
    const back = document.querySelector('#park-bar [data-act="edit-toggle"]');
    if (back) back.focus({ preventScroll: true }); // the launcher that opened the mode gets the focus back
  }

  /** The layout changed (a step, an undo, a redo): residents re-route, the toolbar and panel catch up. */
  function changed() {
    ghostCache = null;
    R().revalidate();
    if (selId && !selRec()) selId = null;
    refresh();
  }

  const selRec = () =>
    ses && selId ? D().objectById(pk(), selId, ses.scene) : null;

  // ---------------- messages ----------------

  function say(msg) {
    status = msg;
    const el = $("park-edit-status");
    if (el.textContent !== msg) el.textContent = msg;
    el.classList.toggle("hidden", !on || !msg);
  }

  // ---------------- the toolbar ----------------

  /** Sets the html of an element only when it changed, keeping the focus on the same button. */
  function put(el, html) {
    if (el._html === html) return;
    const f = el.contains(document.activeElement)
      ? document.activeElement.dataset.act
      : "";
    el.innerHTML = html;
    el._html = html;
    const again = f && el.querySelector(`[data-act="${f}"]`);
    if (again && !again.disabled) again.focus({ preventScroll: true });
  }
  const btn = (act, icon, label, o = {}) =>
    `<button type="button" class="btn small pk-eb ${o.cls || ""}" data-act="${act}" ${o.off ? "disabled" : ""} ${o.title ? `title="${X.esc(o.title)}"` : ""} aria-label="${X.esc(o.aria || label)}">${X.ico(icon, 18)}<span class="pk-lbl">${label}</span></button>`;

  /** Redraws the toolbar, the panel and the hint from the session. */
  function refresh() {
    if (!on) return;
    const p = X.park(),
      sum = ses.spent,
      net = sum.coins;
    const rec = selRec();
    const canRot = !!(rec && rec.it.rot && !(rec.src === "base" && !rec.obj));
    const coins = `<span class="pk-edit-coins" title="Your coins. This session: ${net > 0 ? "spent " + net : net < 0 ? "gained " + -net : "no change"}">${X.ico("coin", 18)}<b>${Math.floor(p.coins)}</b>${net ? `<small>${net > 0 ? "−" + net : "+" + -net}</small>` : ""}</span>`;
    put(
      $("park-edit-bar"),
      `<div class="pk-eb-main">${btn("edit-done", "check", "Done", { cls: "gold", aria: "Done: review and keep the changes" })}
        ${btn("edit-undo", "undo", "Undo", { off: !ses.canUndo, aria: "Undo (Ctrl+Z)" })}${btn("edit-redo", "redo", "Redo", { off: !ses.canRedo, aria: "Redo (Shift+Ctrl+Z)" })}
        ${btn("edit-rotate", "rotate", "Rotate", { off: !(canRot || (armed && D().item(armed.kind).rot) || (tool === "move" && rec && rec.it.rot)), aria: "Rotate (R)" })}
        ${btn("edit-move", "move", "Move", { off: !rec, cls: tool === "move" ? "on" : "", aria: "Move the selected object" })}
        ${btn("edit-remove", "trash", "Remove", { off: !rec, aria: "Remove the selected object (Delete)" })}</div>
        <div class="pk-eb-side">${coins}${btn("edit-shop", "shop", "Shop", { cls: tool === "place" ? "on" : "", aria: "Open the shop" })}${btn("edit-discard", "ban", "Discard", { aria: "Discard all changes" })}</div>`,
    );
    renderPanel();
    X.hint(hintText());
  }
  function hintText() {
    const park = pk();
    const left = ses
      ? D().capacityOf(E().rank(X.park().rep), park) - D().slotsUsed(park)
      : 0;
    return `${park.name} · editing · ${tool === "place" ? "click to place, right click or Esc to stop" : tool === "move" ? "click to drop, Esc to cancel" : "click an object to edit it"} · ${Math.max(0, Math.floor(left))} decoration slots free`;
  }
  function focusBar() {
    const b = $("park-edit-bar").querySelector("button:not([disabled])");
    if (b) b.focus({ preventScroll: true });
  }

  // ---------------- the selection panel ----------------

  const coinsText = (d) =>
    [
      d.coins ? `${d.coins} coins` : "",
      d.rp ? `${d.rp} research` : "",
      d.berries ? `${d.berries} berries` : "",
    ]
      .filter(Boolean)
      .join(" + ") || "nothing";

  function panelHtml(rec) {
    const it = rec.it,
      refund = ses.refundOf(rec);
    const p = X.park();
    const where =
      rec.src === "base" && !rec.obj
        ? "Scenery that came with the park"
        : rec.src === "base"
          ? "Scenery that came with the park (moved)"
          : ses.fresh.has(rec.id)
            ? "Placed in this visit: free to take back"
            : "Placed by you";
    const eff = D().effectText(it, pk().biome);
    const own =
      rec.src === "base"
        ? "Part of the biome's own look: it counts for nothing, so moving or removing it changes no value."
        : `Adds ${eff}.`;
    const info = infoOpen
      ? `<div class="pk-ep-info"><p>${X.esc(own)}</p>
          <p>${X.esc(it.cat === "functional" ? "Functional" : it.cat === "terrain" ? "Terrain" : "Decor")} · ${it.size[0]}x${it.size[1]} tiles · ${it.solid ? "residents walk around it" : "residents walk over it"}${it.upkeep ? ` · upkeep ${X.esc(upkeepText(it.upkeep))}` : ""}</p>
          ${rec.src === "base" ? "" : `<p>Each extra ${X.esc(it.name.toLowerCase())} counts ${Math.round(it.fall * 100)}% of the one before.</p>`}</div>`
      : "";
    return `<div class="pk-ep-head"><b>${X.esc(it.name)}</b><button type="button" class="pk-ep-x" data-act="edit-deselect" aria-label="Close this panel">×</button></div>
      <p class="pk-muted">${X.esc(where)}</p>
      <div class="pk-ep-actions">
        <button type="button" class="btn small pk-eb" data-act="edit-move">${X.ico("move", 16)} Move</button>
        ${it.rot && !(rec.src === "base" && !rec.obj) ? `<button type="button" class="btn small pk-eb" data-act="edit-rotate">${X.ico("rotate", 16)} Rotate</button>` : ""}
        <button type="button" class="btn small pk-eb" data-act="edit-remove" aria-label="Remove, refund ${X.esc(coinsText(refund))}">${X.ico("trash", 16)} Remove <small>+${X.esc(refundShort(refund))}</small></button>
        <button type="button" class="btn small ghost pk-eb" data-act="edit-info" aria-pressed="${infoOpen}">${X.ico("shop", 16)} Info</button>
      </div>${info}`;
  }
  const refundShort = (d) =>
    (d.coins ? d.coins + " coins" : "") +
      (d.rp ? ` ${d.rp} rp` : "") +
      (d.berries ? ` ${d.berries} berries` : "") || "0";
  const upkeepText = (u) =>
    [
      u.coins ? `${u.coins} coin${u.coins === 1 ? "" : "s"}` : "",
      u.berries ? `${u.berries} berries` : "",
    ]
      .filter(Boolean)
      .join(" + ") + " a day";

  /** Shows the panel beside the selected object (above it, or below when there is no room), clamped inside the stage. */
  function renderPanel() {
    const el = $("park-edit-panel"),
      rec = selRec();
    if (!on || !rec || tool === "place" || tool === "move") return el.classList.add("hidden"); // it would cover the tiles being aimed at
    const html = panelHtml(rec);
    put(el, html);
    el.classList.remove("hidden");
    const stage = $("park-stage");
    const sw = stage.clientWidth,
      sh = stage.clientHeight;
    if (!sw) return;
    // Where the object is on screen (the same view as the scene: pan and zoom move the panel with it).
    const sx = X.view.screenAt((rec.x + rec.w / 2) * TS(), 0).x,
      sTop = X.view.screenAt(0, rec.y * TS()).y,
      sBottom = X.view.screenAt(0, (rec.y + rec.h) * TS()).y;
    const w = el.offsetWidth || 230,
      h = el.offsetHeight || 120;
    let left = sx - w / 2,
      y = sTop - h - 14;
    if (y < 6) y = sBottom + 14;
    left = Math.max(6, Math.min(sw - w - 6, left));
    y = Math.max(6, Math.min(sh - h - 6, y));
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(y) + "px";
  }

  // ---------------- the ghost ----------------

  const ghostKind = () =>
    tool === "place" && armed
      ? armed.kind
      : tool === "move" && selRec()
        ? selRec().kind
        : null;

  /** The ghost: the armed item (or the carried object) snapped to the tile under the pointer, with its check. */
  function ghost() {
    if (!on || !cursor) return null;
    const kind = ghostKind();
    if (!kind) return null;
    const it = D().item(kind),
      rec = tool === "move" ? selRec() : null;
    let rot = tool === "place" ? armed.rot : moveRot;
    const manual = tool === "place" ? armed.manual : true;
    const k = `${tool}|${kind}|${cursor.x}|${cursor.y}|${rot}|${manual}|${selId}|${ses.ops.length}|${X.park().coins}`;
    if (ghostCache && ghostCache.k === k) return ghostCache;
    if (!manual) {
      const snap = ses.snap(kind, cursor.x, cursor.y);
      if (snap != null) rot = snap;
    }
    const [w, h] = D().dims(it, rot);
    const x = cursor.x - ((w - 1) >> 1),
      y = cursor.y - ((h - 1) >> 1);
    const c = rec
      ? ses.check(kind, x, y, rot, { moving: true, ignoreId: rec.id })
      : ses.check(kind, x, y, rot);
    ghostCache = { k, kind, it, x, y, rot, w, h, c };
    return ghostCache;
  }

  /** The ghost as a drawable of the scene (Y-sorted with the residents and the objects). */
  function drawables() {
    const g = ghost();
    if (!g) return [];
    const ay = (g.y + g.h) * TS() - 4;
    const park = pk();
    return [
      {
        y: ay,
        draw(ctx, t) {
          ctx.save();
          ctx.globalAlpha = g.c.ok ? 0.78 : 0.5;
          const mask = D().isFence(g.kind)
            ? D().fenceMask(park, g.x, g.y, ses.scene)
            : 0;
          G.Park.DecorArt.draw(
            ctx,
            {
              kind: g.kind,
              variant: g.it.variants[0] || "a",
              rot: g.rot,
              legacy: false,
              mask,
              ax: (g.x + g.w / 2) * TS(),
              ay,
              w: g.w,
              h: g.h,
              biome: park.biome,
            },
            t,
          );
          ctx.restore();
        },
      },
    ];
  }

  /** The grid, the reserved tiles, the building plots, the selection and the ghost's tint and reason, above the scene. */
  function overlay(ctx, t, v) {
    if (!on) return;
    const sc = ses.scene,
      ts = TS(),
      W = sc.W,
      Hh = sc.H,
      top = sc.minTy + 1;
    // Only what is on screen is drawn (the grid of a big map would be thousands of lines): the visible tiles, clipped to the land.
    const vx0 = v ? Math.max(1, Math.floor(v.x0 / ts)) : 1,
      vx1 = v ? Math.min(W - 1, Math.ceil(v.x1 / ts)) : W - 1,
      vy0 = v ? Math.max(top, Math.floor(v.y0 / ts)) : top,
      vy1 = v ? Math.min(Hh - 1, Math.ceil(v.y1 / ts)) : Hh - 1;
    ctx.save();
    // reserved: the gate apron and the berry garden stay clear; the plots are drawn below
    for (const [k, why] of reservedMap) {
      if (why === "plot") continue;
      const [tx, ty] = k.split(",").map(Number);
      if (tx < vx0 - 1 || tx > vx1 || ty < vy0 - 1 || ty > vy1) continue;
      ctx.fillStyle =
        why === "gate" ? "rgba(255,95,109,.16)" : "rgba(95,224,138,.13)";
      ctx.fillRect(tx * ts, ty * ts, ts, ts);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,.14)";
    ctx.beginPath();
    for (let x = vx0; x <= vx1; x++) {
      ctx.moveTo(x * ts + 0.5, vy0 * ts);
      ctx.lineTo(x * ts + 0.5, vy1 * ts);
    }
    for (let y = vy0; y <= vy1; y++) {
      ctx.moveTo(vx0 * ts, y * ts + 0.5);
      ctx.lineTo(vx1 * ts, y * ts + 0.5);
    }
    ctx.stroke();
    // building plots: the built ones (they cannot be moved) get a solid outline, the free ones a dashed one, over what the map draws
    const ids = Object.keys(H().BUILDINGS),
      park = pk();
    ctx.font = "bold 10px " + G.FONT.sans;
    ctx.textAlign = "center";
    sc.plots.forEach((pl, i) => {
      if (!pl) return;
      const built = park.buildings.includes(ids[i]),
        b = H().BUILDINGS[ids[i]];
      const x = pl.tx * ts,
        y = pl.ty * ts;
      // The map always draws something on a plot (the delivered art, else the code-drawn building or construction site: see
      // map.js drawPlot), so the plot only gets a light tint and an outline, and its label sits under it on the door row.
      if (built) {
        ctx.fillStyle = "rgba(44,81,159,.18)";
        ctx.fillRect(x, y, pl.w * ts, pl.h * ts);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, pl.w * ts - 2, pl.h * ts - 2);
      } else {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = "rgba(255,255,255,.45)";
        ctx.strokeRect(x + 1, y + 1, pl.w * ts - 2, pl.h * ts - 2);
        ctx.setLineDash([]);
      }
      const label = built ? "built · fixed" : "free plot",
        cx = x + (pl.w * ts) / 2;
      ctx.fillStyle = "rgba(10,18,38,.82)";
      ctx.fillRect(x - 10, y + pl.h * ts + 4, pl.w * ts + 20, 28);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(b.name, cx, y + pl.h * ts + 16);
      ctx.fillText(label, cx, y + pl.h * ts + 28);
      // the door row below the plot stays clear
      ctx.fillStyle = "rgba(255,255,255,.07)";
      ctx.fillRect(x, y + pl.h * ts, pl.w * ts, ts);
    });
    // the selected object
    const rec = selRec();
    if (rec) {
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 3]);
      ctx.lineDashOffset = -t * 12;
      ctx.strokeRect(
        rec.x * ts + 1,
        rec.y * ts + 1,
        rec.w * ts - 2,
        rec.h * ts - 2,
      );
      ctx.setLineDash([]);
    }
    // the tile under the pointer (keyboard users see where Enter acts)
    if (cursor && !ghostKind()) {
      ctx.strokeStyle = "rgba(255,255,255,.5)";
      ctx.lineWidth = 2;
      ctx.strokeRect(cursor.x * ts + 2, cursor.y * ts + 2, ts - 4, ts - 4);
    }
    // the ghost's footprint: green when it can go there, red with the reason when not
    const g = ghost();
    if (g) {
      ctx.fillStyle = g.c.ok ? "rgba(80,224,138,.38)" : "rgba(255,95,109,.45)";
      ctx.strokeStyle = g.c.ok ? "#5fe08a" : "#ff5f6d";
      ctx.lineWidth = 2;
      ctx.fillRect(g.x * ts, g.y * ts, g.w * ts, g.h * ts);
      ctx.strokeRect(g.x * ts + 1, g.y * ts + 1, g.w * ts - 2, g.h * ts - 2);
      const label = g.c.ok ? "" : g.c.why;
      if (label) {
        ctx.font = "bold 13px " + G.FONT.sans;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#0a1430";
        const cx = Math.max(
            70,
            Math.min(sc.world.w - 70, (g.x + g.w / 2) * ts),
          ),
          ly = Math.max(sc.world.y + 14, g.y * ts - 6);
        ctx.strokeText(label, cx, ly);
        ctx.fillStyle = "#ff9aa5";
        ctx.fillText(label, cx, ly);
      }
      say(
        g.c.ok
          ? tool === "move"
            ? `${g.it.name}: click to drop it here (moving is free).`
            : `${g.it.name}: click to place${g.c.cost ? " (" + D().costText(g.c.cost) + ")" : ""}.`
          : `${g.it.name}: ${g.c.why}.`,
      );
    }
    ctx.restore();
  }

  // ---------------- doing things ----------------

  const failToast = (c) => {
    snd("edit.invalid"); // a refused spot or action: the buzz
    return X.toast(c.why, 2600);
  };

  function select(id) {
    selId = id;
    tool = "select";
    armed = null;
    moveRot = (selRec() || { rot: 0 }).rot;
    infoOpen = false;
    refresh();
  }
  function deselect() {
    selId = null;
    tool = "select";
    refresh();
  }
  function cancelAction() {
    if (tool === "place" || tool === "move") {
      tool = "select";
      armed = null;
      ghostCache = null;
      say("Cancelled.");
      refresh();
      return true;
    }
    if (selId) {
      deselect();
      return true;
    }
    return false;
  }

  /** Arms an item of the shop for placement. */
  function pick(kind) {
    const park = pk(),
      p = X.park();
    const lock = D().lockReason(p, park, kind);
    if (lock) return X.toast(lock, 3000);
    const it = D().item(kind);
    armed = { kind, rot: 0, manual: false };
    tool = "place";
    selId = null;
    cursor = cursor || centreTile();
    ghostCache = null;
    X.popups.closeAll();
    say(
      `${it.name} armed: click a free tile to place it${it.rot ? ", R turns it" : ""}.`,
    );
    refresh();
  }

  function placeAt() {
    const g = ghost();
    if (!g) return false;
    if (!g.c.ok) {
      failToast(g.c);
      return false;
    }
    const r = ses.place(
      g.kind,
      g.x,
      g.y,
      g.rot,
      g.it.variants.includes(armed.variant) ? armed.variant : undefined,
    );
    if (!r.ok) return (failToast(r), false);
    snd("edit.place");
    say(
      `Placed ${g.it.name} (${coinsText(Object.fromEntries(Object.entries(r.op.d).map(([k, v]) => [k, -v])))}).`,
    );
    return true;
  }
  function dropMove() {
    const g = ghost(),
      rec = selRec();
    if (!g || !rec) return false;
    if (!g.c.ok) {
      failToast(g.c);
      return false;
    }
    const r = ses.move(rec.id, g.x, g.y, g.rot);
    if (!r.ok) return (failToast(r), false);
    tool = "select";
    snd("edit.place");
    say(`Moved ${rec.it.name}.`);
    refresh();
    return true;
  }
  function removeSel() {
    const rec = selRec();
    if (!rec) return false;
    const r = ses.remove(rec.id);
    if (!r.ok) return (failToast(r), false);
    selId = null;
    tool = "select";
    snd("edit.remove");
    say(
      `Removed ${rec.it.name}${r.refund.coins ? ": +" + r.refund.coins + " coins back" : ""}.`,
    );
    refresh();
    return true;
  }
  function rotate() {
    if (tool === "place" && armed) {
      const it = D().item(armed.kind);
      if (!it.rot) return;
      armed.rot = (armed.rot + 1) % D().rotCount(it);
      armed.manual = true;
      ghostCache = null;
      snd("edit.rotate");
      return;
    }
    if (tool === "move" && selRec()) {
      const rec = selRec();
      if (!rec.it.rot) return;
      moveRot = (moveRot + 1) % D().rotCount(rec.it);
      ghostCache = null;
      snd("edit.rotate");
      return;
    }
    const rec = selRec();
    if (!rec) return;
    const r = ses.rotate(rec.id);
    if (!r.ok) failToast(r);
    else {
      snd("edit.rotate");
      say(`Turned ${rec.it.name}.`);
    }
  }
  function startMove() {
    const rec = selRec();
    if (!rec) return;
    tool = "move";
    moveRot = rec.rot;
    cursor = cursor || { x: rec.x, y: rec.y };
    ghostCache = null;
    say(`Carrying ${rec.it.name}: click a tile to drop it, Esc to cancel.`);
    refresh();
  }
  function undo() {
    const r = ses.undo();
    if (!r.ok) return X.toast(r.why, 2500);
    say(`Undone: ${r.label}.`);
  }
  function redo() {
    const r = ses.redoStep();
    if (!r.ok) return X.toast(r.why, 2500);
    say(`Redone: ${r.label}.`);
  }
  /** Done: a summary of the changes in a popup; with nothing changed the mode just closes. */
  function done() {
    if (!ses.dirty) {
      exit(true);
      X.toast("No changes made.", 1800);
      return;
    }
    X.popups.push("editsum");
  }
  function discard() {
    if (!ses.dirty) return exit(false);
    X.popups.push("editdiscard");
  }

  /** Clicks of the toolbar, the panel and the popups. Returns true when `a` is one of ours. */
  function act(a, el) {
    switch (a) {
      case "edit-toggle":
        on ? done() : enter();
        break;
      case "edit-done":
        done();
        break;
      case "edit-undo":
        undo();
        break;
      case "edit-redo":
        redo();
        break;
      case "edit-rotate":
        rotate();
        break;
      case "edit-move":
        tool === "move" ? cancelAction() : startMove();
        break;
      case "edit-remove":
        removeSel();
        break;
      case "edit-shop":
        X.popups.push("shop");
        break;
      case "edit-discard":
        discard();
        break;
      case "edit-info":
        infoOpen = !infoOpen;
        refresh();
        break;
      case "edit-deselect":
        deselect();
        break;
      case "edit-keep":
        exit(true);
        X.toast("Park saved.", 2200);
        break;
      case "edit-discard-do":
        exit(false);
        X.toast("Changes discarded.", 2200);
        break;
      case "shop-cat":
        shopCat = el.dataset.arg;
        X.render();
        break;
      case "shop-scope":
        shopAll = el.dataset.arg === "all";
        X.render();
        break;
      case "shop-pick":
        pick(el.dataset.arg);
        break;
      default:
        return false;
    }
    if (on) refresh();
    return true;
  }
  const handles = (a) =>
    typeof a === "string" && (a.startsWith("edit-") || a.startsWith("shop-"));

  // ---------------- pointer and keyboard ----------------

  /** The map tile under a pointer event. */
  function tileAt(e) {
    const rect = X.canvas().getBoundingClientRect();
    return X.view.tileAt(e.clientX - rect.left, e.clientY - rect.top, TS()); // the one transform of the scene (pan and zoom included)
  }
  /** The tile in the middle of what is on screen: where a keyboard ghost starts. */
  function centreTile() {
    const c = X.view.center;
    return { x: Math.floor(c.x / TS()), y: Math.floor(c.y / TS()) };
  }
  const objAt = (t) => D().objectAt(pk(), t.x, t.y, ses.scene);
  const setCursor = (t) => {
    if (!cursor || cursor.x !== t.x || cursor.y !== t.y) {
      cursor = t;
      ghostCache = null;
    }
  };

  function pointerDown(e) {
    if (!on) return;
    if (e.pointerType === "mouse" && e.button === 2) return void cancelAction();
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const t = tileAt(e),
      rec = objAt(t);
    setCursor(t);
    down = {
      t,
      id: rec ? rec.id : null,
      moved: false,
      x0: e.clientX,
      y0: e.clientY,
      timer: 0,
      long: false,
    };
    if (e.target && e.target.setPointerCapture) {
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch (err) {
        /* a synthetic event has no active pointer */
      }
    }
    // A long press on an object selects it, even while an item is armed (a plain tap would place).
    if (e.pointerType === "touch" && rec) {
      down.timer = setTimeout(() => {
        if (!down || down.moved) return;
        down.long = true;
        select(rec.id);
      }, 450);
    }
    if (tool === "select") {
      if (rec) select(rec.id);
      else deselect();
    }
  }
  function pointerMove(e) {
    if (!on) return;
    const t = tileAt(e);
    setCursor(t);
    if (!down) return;
    if (
      Math.abs(e.clientX - down.x0) + Math.abs(e.clientY - down.y0) > 8 &&
      !down.moved
    ) {
      down.moved = true;
      clearTimeout(down.timer);
      // Dragging an object picks it up.
      if (tool === "select" && down.id) {
        select(down.id);
        startMove();
        down.carry = true;
      }
    }
  }
  function pointerUp(e) {
    if (!on || !down) return;
    clearTimeout(down.timer);
    const d = down;
    down = null;
    setCursor(tileAt(e));
    if (d.long) return;
    if (tool === "place") placeAt();
    else if (tool === "move") {
      if (!dropMove() && d.carry) {
        tool = "select"; // a drag dropped on a bad tile: the object stays where it was
        ghostCache = null;
        refresh();
      }
    }
  }
  function pointerLeave() {
    if (!down) {
      cursor = tool === "select" ? null : cursor;
      ghostCache = null;
    }
  }
  /** A press that never ended (the pointer was cancelled): forget it. */
  function pointerCancel() {
    if (down) clearTimeout(down.timer);
    down = null;
  }

  const ARROWS = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  /**
   * Keys of the edit mode (no popup open). Returns true when the key was used. Enter and Space on a focused button
   * belong to the button.
   */
  function key_(e) {
    if (!on) return false;
    const tag = e.target && e.target.tagName;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag || "")) return false;
    const ctrl = e.ctrlKey || e.metaKey,
      k = e.key;
    if (ctrl && (k === "z" || k === "Z")) {
      e.shiftKey ? redo() : undo();
      return true;
    }
    if (ctrl && (k === "y" || k === "Y")) {
      redo();
      return true;
    }
    if (ctrl || e.altKey) return false;
    if (ARROWS[k]) {
      // Arrow keys move the ghost a tile; with an object selected they pick it up first.
      const [dx, dy] = ARROWS[k];
      const rec = selRec();
      if (tool === "select" && rec) {
        startMove();
        cursor = { x: rec.x, y: rec.y };
      }
      const c = cursor || centreTile(),
        sc = ses.scene;
      setCursor({
        x: Math.max(1, Math.min(sc.W - 2, c.x + dx)),
        y: Math.max(sc.minTy + 1, Math.min(sc.H - 2, c.y + dy)),
      });
      X.view.reveal((cursor.x + 0.5) * TS(), (cursor.y + 0.5) * TS()); // the view follows a cursor that leaves the screen
      refresh();
      return true;
    }
    if (k === "Enter" && tag !== "BUTTON") {
      if (!cursor) return false;
      if (tool === "place") placeAt();
      else if (tool === "move") dropMove();
      else {
        const rec = objAt(cursor);
        rec ? select(rec.id) : deselect();
      }
      return true;
    }
    if (k === "r" || k === "R") {
      rotate();
      refresh();
      return true;
    }
    if (k === "Delete" || k === "Backspace") {
      if (!selRec()) return false;
      removeSel();
      return true;
    }
    if (k === "Escape") return cancelAction();
    return false;
  }

  // ---------------- popups: the shop, the summary, the confirmation ----------------

  const fx = (v) => (v > 0 ? "+" : "") + v;
  /** One card of the shop: sprite, name, price, effects with their diminishing note, upkeep, lock reason, delta preview, button. */
  function itemCard(it) {
    const p = X.park(),
      park = pk();
    const here = it.biomes.includes(park.biome);
    const lock = D().lockReason(p, park, it.id);
    const pay = !lock && D().payReason(p, it);
    const pv = here ? D().preview(p, park, it.id) : null;
    const deltas = pv
      ? C()
          .STATS.filter((s) => it.fx[s])
          .map(
            (s) =>
              `<span class="${pv.raw[s] > 0 ? "pos" : "zero"}">${fx(pv.raw[s])} ${s === "care" ? "food &amp; care" : s}${pv.delta[s] === 0 && pv.raw[s] > 0 ? " (value already full)" : ""}</span>`,
          )
          .join(" · ")
      : "";
    const wasted =
      pv && pv.wasted
        ? `<span class="neg">No use in the ${X.esc(H().biomeOf(park).name)}: it would not change any value.</span>`
        : "";
    const upkeep = it.upkeep
      ? `Upkeep ${X.esc(upkeepText(it.upkeep))}`
      : "No upkeep";
    const owned = D().countOf(park, it.id);
    const note =
      it.fx && Object.keys(it.fx).length
        ? `Each extra one counts ${Math.round(it.fall * 100)}% of the one before.`
        : "Looks only.";
    const price = D().costText(it.price);
    const reason = lock || pay || "";
    return `<div class="pk-item ${reason ? "locked" : ""}" data-item="${it.id}">
      <canvas class="pk-item-art" width="88" height="88" data-decor="${it.id}" data-biome="${park.biome}" aria-hidden="true"></canvas>
      <div class="pk-item-body">
        <div class="pk-item-top"><b>${X.esc(it.name)}</b> <span class="pk-chip">${it.cat === "functional" ? "Functional" : it.cat === "terrain" ? "Terrain" : "Decor"}</span> <span class="pk-muted">${it.size[0]}x${it.size[1]} · ${owned}/${it.max}</span></div>
        <div class="pk-item-fx">${deltas ? "Preview: " + deltas : "Looks only"}${wasted ? "<br>" + wasted : ""}</div>
        <div class="pk-muted pk-item-note">${X.esc(note)} ${upkeep}. ${X.esc(it.tag ? "For: " + it.tag + "." : "")}</div>
        ${reason ? `<div class="pk-item-lock">${X.ico("lock", 14)} ${X.esc(reason)}</div>` : ""}
      </div>
      <button type="button" class="btn ${reason ? "ghost" : "gold"} pk-item-buy" data-act="shop-pick" data-arg="${it.id}" ${here && !lock ? "" : "disabled"} aria-label="${X.esc(`Select ${it.name}, ${price}`)}">${pay ? "Select" : "Select"}<small>${X.esc(price)}</small></button></div>`;
  }

  /** The shop popup: filters by category and by biome, then the cards. */
  function shopBody() {
    const p = X.park(),
      park = pk(),
      bio = H().biomeOf(park);
    const cap = D().capacityOf(E().rank(p.rep), park),
      used = D().slotsUsed(park);
    const items = (
      shopAll ? C().ORDER.map(D().item) : D().catalogFor(park.biome)
    ).filter((it) => shopCat === "all" || it.cat === shopCat);
    const chip = (act, arg, label, on_) =>
      `<button type="button" class="btn small ${on_ ? "gold" : "ghost"}" data-act="${act}" data-arg="${arg}" aria-pressed="${on_}">${label}</button>`;
    const strip = X.strip(
      X.stat("Coins", `${Math.floor(p.coins)}`),
      X.stat(
        "Decoration",
        `${used}/${cap} <small class="pk-muted">slots</small>`,
      ),
      X.stat("Research", Math.floor(p.rp)),
      X.stat("Berries", Math.floor(p.berries)),
    );
    const groups = ["decor", "functional", "terrain"]
      .map((cat) => ({ cat, list: items.filter((it) => it.cat === cat) }))
      .filter((g) => g.list.length);
    const label = {
      decor: "Decor",
      functional: "Functional: they change care, safety, comfort and space",
      terrain: "Terrain: fences, paths and ponds",
    };
    return `${strip}
      <div class="pk-shop-filters" role="group" aria-label="Filter the shop">
        <div>${chip("shop-cat", "all", "All", shopCat === "all")}${chip("shop-cat", "decor", "Decor", shopCat === "decor")}${chip("shop-cat", "functional", "Functional", shopCat === "functional")}${chip("shop-cat", "terrain", "Terrain", shopCat === "terrain")}</div>
        <div>${chip("shop-scope", "here", `This biome (${X.esc(bio.name)})`, !shopAll)}${chip("shop-scope", "all", "All biomes", shopAll)}</div>
      </div>
      <p class="pk-muted">Seeded scenery counts for nothing; only what you place changes the park's values. A refund is half the price (everything back if you placed it in this visit). Pick an item, then click a tile.</p>
      ${groups.map((g) => `<h3 class="pk-shop-h">${label[g.cat]}</h3><div class="pk-items">${g.list.map(itemCard).join("")}</div>`).join("") || '<p class="pk-muted">Nothing here.</p>'}`;
  }

  /** The Done popup: net money and the change of every value, before and after. */
  function summaryBody() {
    if (!ses) return null;
    const s = ses.summary(),
      b = s.before,
      a = s.after;
    const row = (label, x, y, o = {}) => {
      const d = Math.round((y - x) * 100) / 100;
      const good = o.inverse ? d < 0 : d > 0;
      return `<li class="${d === 0 ? "" : good ? "pos" : "neg"}"><b>${label}</b> ${x} → ${y} <span>${d === 0 ? "no change" : fx(d)}</span></li>`;
    };
    const sp = s.spent;
    const money =
      [
        sp.coins
          ? `${sp.coins > 0 ? "spent" : "gained"} ${Math.abs(sp.coins)} coins`
          : "",
        sp.rp
          ? `${sp.rp > 0 ? "spent" : "gained"} ${Math.abs(sp.rp)} research`
          : "",
        sp.berries
          ? `${sp.berries > 0 ? "spent" : "gained"} ${Math.abs(sp.berries)} berries`
          : "",
      ]
        .filter(Boolean)
        .join(", ") || "no money spent";
    const cost = (u) => `${u.coins} ${u.coins === 1 ? "coin" : "coins"}${u.berries ? ` + ${u.berries} berries` : ""}`;
    return `<p class="pk-lead">${s.steps} change${s.steps === 1 ? "" : "s"} to ${X.esc(pk().name)}: <b>${X.esc(money)}</b>.</p>
      <ul class="pk-limits pk-sum">${row("Comfort", b.comfort, a.comfort)}${row("Food and care", b.care, a.care)}${row("Safety", b.safety, a.safety)}${row("Space", b.space, a.space)}${row("Overall health", b.overall, a.overall)}
        <li class="${cost(b.upkeep) === cost(a.upkeep) ? "" : "neg"}"><b>Upkeep a day</b> ${cost(b.upkeep)} → ${cost(a.upkeep)}</li></ul>
      <p class="pk-muted">Placed objects add to the values by their kind, with less for each extra copy; upkeep is paid like the park's own, and never harms a Pokémon.</p>
      <div class="pk-actions"><button type="button" class="btn gold" data-act="edit-keep">Keep the changes</button>
        <button type="button" class="btn ghost" data-act="popup-close">Back to editing</button>
        <button type="button" class="btn ghost" data-act="edit-discard">Discard…</button></div>`;
  }
  function discardBody() {
    if (!ses) return null;
    const s = ses.summary();
    return `<p>Discard <b>${s.steps} change${s.steps === 1 ? "" : "s"}</b>? The park goes back to how it was when you started editing, and the money comes back.</p>
      <div class="pk-actions"><button type="button" class="btn gold" data-act="popup-close">Keep editing</button>
        <button type="button" class="btn ghost" data-act="edit-discard-do">Discard everything</button></div>`;
  }

  /** Paints the sprites of the shop's cards (their <canvas data-decor>). */
  function paintThumbs(root) {
    root
      .querySelectorAll("canvas[data-decor]")
      .forEach((cv) =>
        G.Park.DecorArt.paintThumb(cv, cv.dataset.decor, "a", cv.dataset.biome),
      );
  }

  const POPUPS = {
    shop: { title: "Shop", icon: "shop", dismissOutside: true, body: shopBody },
    editsum: {
      title: "Keep these changes?",
      icon: "check",
      dismissOutside: true,
      focus: "body",
      body: summaryBody,
    },
    editdiscard: {
      title: "Discard the changes?",
      icon: "ban",
      dismissOutside: true,
      focus: "body",
      body: discardBody,
    },
  };

  return {
    POPUPS,
    init(deps) {
      X = deps;
      // Closing the page mid-edit keeps the work: purchases are made as they happen, so what is on the map is saved
      // as it stands (the money already paid is paid) instead of being lost. Done and Discard are for the player's own review.
      window.addEventListener("pagehide", () => on && X.commit());
      // Hand-made art loads the first time something asks for it: the shop's sprites are painted again when a file arrives.
      G.Park.Art.onLoad(() => paintThumbs(document));
    },
    get active() {
      return on;
    },
    get session() {
      return ses;
    },
    get state() {
      return {
        tool,
        armed: armed && Object.assign({}, armed),
        selId,
        cursor: cursor && Object.assign({}, cursor),
        status,
      };
    },
    canEnter,
    enter,
    exit,
    refresh,
    handles,
    act,
    pick,
    ghost,
    drawables,
    overlay,
    pointerDown,
    pointerMove,
    pointerUp,
    pointerLeave,
    pointerCancel,
    key: key_,
    paintThumbs,
    cancel: cancelAction,
    /** Does the press in progress belong to an object (it is picked up when dragged) or is one being carried? Then the view must not pan. */
    holding: () => !!(down && down.id) || tool === "move",
    /** The panel beside the selected object follows it after the view moved. */
    follow: () => on && renderPanel(),
    select,
    placeAt,
  };
})();
