/* ============ decor.js — Pokemon Park: edit mode rules (placing, moving, removing, effects, save) ============
 * Pure functions on the park state plus the map scene (map.js), no DOM. The numbers are in decor-config.js. A park keeps:
 *
 *   pk.decor        [ { id, kind, x, y, rot, variant, placedAt } ]  the objects of the player. (x, y) is the top-left TILE of
 *                   the footprint; ids are 'd<n>' (counter pk.dseq) or the id of a seeded prop that was MOVED ('b<hash>').
 *   pk.removedBase  [ 'b<hash>' ]  seeded props the player took away. A seeded prop has a stable id, a hash of
 *                   (park seed, kind, tile) made by map.js, so removals survive a reload and a change of the generator.
 *
 * A seeded prop is visible when its id is in neither list: moving one turns it into an object with the SAME id and kind
 * (the "conversion"), removing one adds its id to removedBase. Seeded scenery is part of the biome's own look (already in its
 * base comfort), so it counts for nothing; only what the player buys changes the habitat values (see contribution()).
 *
 * Placement is on the TILE GRID. Fences snap to their neighbours (snap()). The guard against blocking: with the edits
 * applied, every tile the seed alone leaves reachable from the gate must still be reachable or occupied (scene.baseReach),
 * so nothing can wall in the gate, a building door or a site, and no pocket can trap a resident. Sanitize enforces the
 * same on load. An edit SESSION (begin) works on the live park with a ledger of exact money steps: undo and redo reverse
 * the steps, discard rolls them all back; the caller commits once, on Done.
 */
G.Park = G.Park || {};
G.Park.Decor = (() => {
  const C = () => G.Park.DecorConfig;
  const M = () => G.Park.Map;
  const E = () => G.Park.Economy;
  const H = () => G.Park.Habitats;
  const S = () => G.Park.Species;
  const B = () => G.Park.Biomes;
  const key = (x, y) => x + "," + y;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const int = (v, d, a, b) =>
    Number.isFinite(+v) ? clamp(Math.floor(+v), a, b) : d;
  const round1 = (v) => Math.round(v * 10) / 10;
  const item = (id) =>
    id && Object.prototype.hasOwnProperty.call(C().ITEMS, id)
      ? C().ITEMS[id]
      : null;
  const isBaseId = (id) => typeof id === "string" && id[0] === "b";
  const ID_PLACED = /^d\d{1,6}$/,
    ID_BASE = /^b[0-9a-f]{8}$/;
  const nowSec = () => Math.floor(Date.now() / 1000);
  const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  // ---------------- geometry ----------------

  /** Width and height in tiles of an item turned `rot` quarters. */
  const dims = (it, rot) =>
    rot & 1 ? [it.size[1], it.size[0]] : [it.size[0], it.size[1]];
  /** How many distinct turns an item has: none, two (a 2x1 piece) or four. */
  const rotCount = (it) => (!it.rot ? 1 : it.size[0] !== it.size[1] ? 2 : 4);
  const normRot = (it, rot) =>
    it.rot ? (((rot | 0) % rotCount(it)) + rotCount(it)) % rotCount(it) : 0;
  /** The tiles an item covers with its top-left tile at (x, y). */
  function tilesOf(it, x, y, rot) {
    const [w, h] = dims(it, rot),
      out = [];
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) out.push([x + dx, y + dy]);
    return out;
  }
  const isPath = (it) => C().PATHS.includes(it.id);
  const isFence = (id) => C().FENCES.includes(id);

  /** The expansion step a park has bought (park.js size): the map and the edit bounds depend on it. */
  const stepOf = (pk) => G.Park.SizeConfig.at(pk.biome, pk.size).step;

  /** The map scene of a park: the one on screen, or a built one (cached for the last park asked about). */
  let built = { k: "", scene: null };
  function sceneOf(pk) {
    const a = M().active,
      step = stepOf(pk);
    if (a && a.biome === pk.biome && a.seed === (pk.seed | 0 || 1) && a.step === step) return a;
    const k = pk.biome + ":" + pk.seed + ":" + step;
    if (built.k !== k) built = { k, scene: M().build(pk.biome, pk.seed, step) };
    return built.scene;
  }

  /** The catalog kind of a seeded prop (null for the garden's bushes, which are not editable). */
  function baseKind(scene, prop) {
    if (prop.fixed) return null;
    if (prop.type === "tree")
      return C().BASE_KIND[G.Tiles.BIOMES[scene.palette].prop] || "tree-oak";
    return C().BASE_KIND[prop.type] || null;
  }
  /** The look (a, b or c) an object gets at a tile: fixed by the tile, so a seeded prop keeps its look when art is delivered. */
  const variantFor = (it, x, y) =>
    it.variants.length
      ? it.variants[Math.floor(G.U.hash(x, y, 13) * it.variants.length)]
      : "a";

  /**
   * What stands on the map right now. → { occ: Map(tile key → record), solid: Set(tile keys that block walking),
   * hidden: Set(ids of seeded props that are not there), objs: [record] }. A record is
   * { id, kind, it, src: 'base'|'decor'|'fixed', x, y, w, h, rot, variant, tiles, solid, obj?, prop? }.
   * `ignoreId` leaves one object out (the one being moved). Placed objects win over seeded props that overlap them.
   */
  function viewOf(pk, scene, ignoreId) {
    const occ = new Map(),
      solid = new Set(),
      objs = [];
    const hidden = new Set(pk.removedBase || []);
    for (const d of pk.decor || []) {
      const it = item(d.kind);
      if (!it) continue;
      if (isBaseId(d.id)) hidden.add(d.id);
      if (d.id === ignoreId) continue;
      const [w, h] = dims(it, d.rot),
        tiles = tilesOf(it, d.x, d.y, d.rot);
      const rec = {
        id: d.id,
        kind: d.kind,
        it,
        src: isBaseId(d.id) ? "base" : "decor",
        x: d.x,
        y: d.y,
        w,
        h,
        rot: d.rot,
        variant: d.variant,
        tiles,
        solid: it.solid,
        obj: d,
      };
      objs.push(rec);
      for (const [tx, ty] of tiles) {
        occ.set(key(tx, ty), rec);
        if (it.solid) solid.add(key(tx, ty));
      }
    }
    for (const o of scene.props) {
      if (hidden.has(o.id) || o.id === ignoreId) continue;
      const k = key(o.tx, o.ty);
      if (o.fixed) {
        occ.set(k, {
          id: o.id,
          kind: "bush",
          it: null,
          name: "berry bush",
          src: "fixed",
          x: o.tx,
          y: o.ty,
          w: 1,
          h: 1,
          tiles: [[o.tx, o.ty]],
          solid: true,
          prop: o,
        });
        solid.add(k);
        continue;
      }
      if (occ.has(k)) {
        hidden.add(o.id); // a placed object stands here: it wins
        continue;
      }
      const kind = baseKind(scene, o),
        it = item(kind);
      if (!it) continue;
      const rec = {
        id: o.id,
        kind,
        it,
        src: "base",
        x: o.tx,
        y: o.ty,
        w: 1,
        h: 1,
        rot: 0,
        variant: variantFor(it, o.tx, o.ty),
        tiles: [[o.tx, o.ty]],
        solid: o.solid,
        prop: o,
      };
      occ.set(k, rec);
      if (o.solid) solid.add(k);
      objs.push(rec);
    }
    return { occ, solid, hidden, objs };
  }
  const nameOfRec = (r) => (r.it ? lc(r.it.name) : r.name);

  /** The editable object (seeded or placed) that covers a tile, or null. */
  function objectAt(pk, tx, ty, scene = sceneOf(pk)) {
    const r = viewOf(pk, scene).occ.get(key(tx, ty));
    return r && r.src !== "fixed" ? r : null;
  }
  /** One editable object by id, or null. */
  function objectById(pk, id, scene = sceneOf(pk)) {
    return viewOf(pk, scene).objs.find((r) => r.id === id) || null;
  }

  /**
   * (Re)computes the map's layout from the park: what blocks walking, the gate's reach, the sites, the drawing order.
   * Call it after any change of pk.decor or pk.removedBase (the edit session does); it is idempotent.
   */
  function apply(pk, scene = sceneOf(pk)) {
    const view = viewOf(pk, scene);
    const objects = [];
    const occ = view.occ;
    const near = (r, dx, dy) => {
      const n = occ.get(key(r.x + dx, r.y + dy));
      return !!n && isFence(n.kind);
    };
    for (const r of view.objs) {
      if (r.src === "base" && !r.obj) continue; // an untouched seeded prop is drawn by the map itself
      const it = r.it;
      const mask = isFence(r.kind)
        ? (near(r, 0, -1) ? 1 : 0) |
          (near(r, 1, 0) ? 2 : 0) |
          (near(r, 0, 1) ? 4 : 0) |
          (near(r, -1, 0) ? 8 : 0)
        : 0;
      const ax = (r.x + r.w / 2) * M().TS,
        ay = (r.y + r.h) * M().TS - 4;
      const rec = {
        kind: r.kind,
        variant: r.variant,
        rot: r.rot,
        legacy: r.src === "base",
        mask,
        ax,
        ay,
        w: r.w,
        h: r.h,
        id: r.id,
        palette: scene.palette,
        biome: pk.biome,
      };
      objects.push({
        id: r.id,
        y: ay,
        tiles: r.tiles,
        solid: it.solid,
        rest: it.rest ? [r.x + (r.w >> 1), r.y + r.h] : null,
        x: ax, // where it is, for the map to skip what is off screen
        draw: (ctx, t) => G.Park.DecorArt.draw(ctx, rec, t),
      });
    }
    scene.layout({ hidden: view.hidden, objects });
    return view;
  }

  // ---------------- checking a placement ----------------

  const bad = (code, why) => ({ ok: false, code, why });

  /** Is (tx, ty) on the water? Is it a land tile with water next to it? */
  const wet = (scene, tx, ty) => scene.terrain(tx, ty) === "liquid";
  const shore = (scene, tx, ty) =>
    [-1, 0, 1].some((dy) =>
      [-1, 0, 1].some((dx) => wet(scene, tx + dx, ty + dy)),
    );

  /** The first reason a tile cannot hold this item, or null. `occupant(tx, ty)` says what is there. */
  function tileProblem(scene, it, tx, ty, occupant) {
    // The tiles of THIS scene's walls inwards: a park only edits the land it has bought.
    if (
      tx < C().EDITABLE.x0 ||
      ty < scene.minTy + C().EDITABLE.y0 ||
      tx > scene.W - 2 ||
      ty > scene.H - 2
    )
      return bad("bounds", "Outside the park");
    const terr = scene.terrain(tx, ty);
    if (terr === "wall") return bad("wall", "Blocked by a rock wall");
    const water = terr === "liquid";
    if (it.on === "ground" && water) return bad("water", "Not on the water");
    if (it.on === "water" && !water) return bad("dry", "Needs water");
    if (it.on === "wet" && !water && !shore(scene, tx, ty))
      return bad("dry", "Needs the water's edge");
    const rs = scene.reserved(tx, ty);
    if (rs === "gate") return bad("gate", "Too close to the gate");
    if (rs === "garden") return bad("reserved", "Keep the berry garden clear");
    if (rs === "plot") return bad("reserved", "Reserved for a building");
    const o = occupant(tx, ty);
    if (o)
      return isPath(o.it || {}) && !isPath(it)
        ? bad("path", "Not on a path")
        : bad("occupied", `Blocked by the ${nameOfRec(o)}`);
    return null;
  }

  /**
   * Is this spot valid for the item, setting money and limits aside? → { ok, code, why, tiles, rot }.
   * `o.ignoreId` is the object being moved (it does not block itself); `o.view` a view to reuse.
   */
  function check(pk, id, x, y, rot, o = {}) {
    const it = item(id);
    if (!it) return bad("unknown", "Unknown item");
    if (!it.biomes.includes(pk.biome))
      return bad("biome", "Not allowed in this biome");
    const scene = o.scene || sceneOf(pk);
    rot = normRot(it, rot);
    const view = o.view || viewOf(pk, scene, o.ignoreId);
    const tiles = tilesOf(it, x, y, rot);
    for (const [tx, ty] of tiles) {
      const p = tileProblem(scene, it, tx, ty, (a, b) =>
        view.occ.get(key(a, b)),
      );
      if (p) return p;
    }
    if (it.solid) {
      // The guard: nothing the seed leaves reachable may be cut off (a covered tile is fine).
      const block = new Set(view.solid);
      for (const [tx, ty] of tiles) block.add(key(tx, ty));
      const after = scene.bfs(block);
      for (const k of scene.baseReach)
        if (!block.has(k) && !after.has(k))
          return bad("path", "Would block the path");
    }
    return { ok: true, code: "", why: "", tiles, rot };
  }

  /**
   * Would taking this object away (or lifting it to move it) leave a tile closed off? A tile an object covers does not count as
   * cut off while it stands there, so removing it can expose a pocket that the objects around it had closed. → the tile key or null.
   */
  function strandedBy(pk, scene, id) {
    const view = viewOf(pk, scene, id);
    const after = scene.bfs(view.solid);
    for (const k of scene.baseReach) if (!view.solid.has(k) && !after.has(k)) return k;
    return null;
  }

  /** Decoration capacity (slots) of a reputation rank (plus what the park's size adds: size-config.js), and what a park already uses. */
  const capacityOf = (rank, pk) =>
    C().CAPACITY[clamp(rank, 1, C().CAPACITY.length) - 1] +
    (pk ? G.Park.SizeConfig.at(pk.biome, pk.size).decor : 0);
  const slotsUsed = (pk) =>
    (pk.decor || []).reduce(
      (t, d) => t + (item(d.kind) ? item(d.kind).slots : 0),
      0,
    );
  const countOf = (pk, kind) =>
    (pk.decor || []).filter((d) => d.kind === kind).length;

  const costText = (price) =>
    [
      price.coins ? `${price.coins} coins` : "",
      price.rp ? `${price.rp} research` : "",
      price.berries ? `${price.berries} berries` : "",
    ]
      .filter(Boolean)
      .join(" + ") || "free";

  /** The first reason the player cannot buy this item at all (rank, limits, money), or null: position does not matter. */
  function lockReason(p, pk, id) {
    const it = item(id);
    if (!it) return "Unknown item";
    if (!it.biomes.includes(pk.biome))
      return "Not allowed in this biome";
    const rank = E().rank(p.rep);
    if (rank < it.rank)
      return `You need rank ${it.rank} (${E().rankName(it.rank)})`;
    if (countOf(pk, id) >= it.max)
      return `Limit reached: ${it.max} ${lc(it.name)}${it.max === 1 ? "" : "s"} per park`;
    if ((pk.decor || []).length >= C().MAX_OBJECTS)
      return `Limit reached: ${C().MAX_OBJECTS} objects per park`;
    const cap = capacityOf(rank, pk),
      used = slotsUsed(pk);
    if (used + it.slots > cap)
      return `Decoration capacity is full (${used}/${cap}); it grows with your reputation rank and the size of the park`;
    return null;
  }
  /** Can the player pay for it? → null or the reason. */
  function payReason(p, it) {
    if (p.coins < it.price.coins) return "Not enough coins";
    if (p.rp < (it.price.rp || 0)) return "Not enough research";
    if (p.berries < (it.price.berries || 0)) return "Not enough berries";
    return null;
  }

  /**
   * Can this item be placed here? Item-level reasons come first (biome, rank, limits), then the spot (outside, water, gate,
   * garden, another object, a path, blocking the way), then money. `o.moving` skips rank, limits and money (a move is free).
   * → { ok, code, why, cost, tiles, rot }
   */
  function canPlace(p, pk, id, x, y, rot, o = {}) {
    const it = item(id);
    if (!it) return bad("unknown", "Unknown item");
    if (!o.moving) {
      const lock = lockReason(p, pk, id);
      if (lock)
        return bad(
          it.biomes.includes(pk.biome)
            ? lock.startsWith("You need")
              ? "rank"
              : "limit"
            : "biome",
          lock,
        );
    } else if (!it.biomes.includes(pk.biome))
      return bad("biome", "Not allowed in this biome");
    const c = check(pk, id, x, y, rot, o);
    if (!c.ok) return c;
    if (!o.moving) {
      const pay = payReason(p, it);
      if (pay) return bad("coins", pay);
    }
    return Object.assign(c, { cost: it.price });
  }

  /**
   * The turn a fence piece should take to join its neighbours (null: no preference). A rail or gate follows the line of
   * the fences beside it; a corner turns to the two sides that connect; a post has no turn.
   */
  function snap(pk, id, x, y, scene = sceneOf(pk)) {
    if (!isFence(id) || id === "fence-post") return null;
    const view = viewOf(pk, scene);
    const has = (dx, dy) => {
      const n = view.occ.get(key(x + dx, y + dy));
      return !!n && isFence(n.kind);
    };
    const N = has(0, -1),
      E_ = has(1, 0),
      S_ = has(0, 1),
      W = has(-1, 0);
    if (id === "fence-corner") {
      // rot 0 joins south+east, 1 south+west, 2 north+west, 3 north+east
      const arms = [S_ && E_, S_ && W, N && W, N && E_];
      const i = arms.indexOf(true);
      return i < 0 ? null : i;
    }
    const horiz = E_ || W,
      vert = N || S_;
    return horiz && !vert ? 0 : vert && !horiz ? 1 : null;
  }

  /** Which sides of a tile have a fence piece next to them (N=1, E=2, S=4, W=8): how a post joins its neighbours. */
  function fenceMask(pk, x, y, scene = sceneOf(pk)) {
    const view = viewOf(pk, scene);
    const near = (dx, dy) => {
      const n = view.occ.get(key(x + dx, y + dy));
      return n && isFence(n.kind) ? 1 : 0;
    };
    return near(0, -1) | (near(1, 0) << 1) | (near(0, 1) << 2) | (near(-1, 0) << 3);
  }

  // ---------------- what placed objects do for the habitat ----------------

  /** Placed objects of the player (a seeded prop that was only moved counts for nothing). */
  const bought = (pk) => (pk.decor || []).filter((d) => ID_PLACED.test(d.id));
  function kindCounts(pk) {
    const n = {};
    for (const d of bought(pk)) n[d.kind] = (n[d.kind] || 0) + 1;
    return n;
  }

  /** How much the residents of a park like an item: the mean over them of their best-matching type (1 when nobody lives there). */
  function affinity(p, pk, it) {
    const rs = p ? H().residentsOf(p, pk) : [];
    if (!rs.length) return 1;
    const other = it.aff._ != null ? it.aff._ : 1;
    let sum = 0;
    for (const r of rs)
      sum += Math.max(
        ...S()
          .types(r.dex)
          .map((t) => (it.aff[t] != null ? it.aff[t] : other)),
      );
    return sum / rs.length;
  }
  /** Sum of the first n terms of the diminishing series 1, f, f^2... */
  const series = (f, n) => (f >= 1 ? n : (1 - Math.pow(f, n)) / (1 - f));

  /** The reasons an item's numbers are what they are, for the lists of the UI. */
  function notes(it, biome, aff) {
    const out = [];
    const fit = it.fit[biome] != null ? it.fit[biome] : 1;
    if (fit === 0) out.push(`no use in the ${B().get(biome).name}`);
    else if (fit > 1) out.push(`suits the ${B().get(biome).name}`);
    else if (fit < 1) out.push(`less use in the ${B().get(biome).name}`);
    if (aff >= 1.15) out.push("residents like it");
    else if (aff <= 0.9) out.push("few residents care");
    return out;
  }

  /**
   * What the decoration adds to a park, with the numbers behind it. Each kind counts `base x series(fall, n) x fit x
   * residents' liking`, per stat; each stat is capped (STAT_CAP). `extra` adds kinds that are not placed yet (the shop preview).
   * → { comfort, care, safety, space, lines: { stat: [{ v, text }] }, upkeep: { coins, berries }, n, slots }
   */
  function contribution(p, pk, extra) {
    const counts = kindCounts(pk);
    for (const k of extra || []) counts[k] = (counts[k] || 0) + 1;
    const total = { comfort: 0, care: 0, safety: 0, space: 0 };
    const rows = { comfort: [], care: [], safety: [], space: [] };
    for (const kind of Object.keys(counts)) {
      const it = item(kind),
        n = counts[kind];
      if (!it || !it.biomes.includes(pk.biome)) continue;
      const fit = it.fit[pk.biome] != null ? it.fit[pk.biome] : 1,
        aff = affinity(p, pk, it),
        geo = series(it.fall, n);
      for (const s of C().STATS) {
        if (!it.fx[s]) continue;
        const v = it.fx[s] * geo * fit * aff;
        total[s] += v;
        rows[s].push({ it, n, v, note: notes(it, pk.biome, aff) });
      }
    }
    const lines = { comfort: [], care: [], safety: [], space: [] };
    for (const s of C().STATS) {
      const cap = C().STAT_CAP[s];
      rows[s].sort((a, b) => b.v - a.v);
      const top = rows[s].slice(0, 3);
      for (const r of top)
        lines[s].push({
          v: round1(r.v),
          text: `${r.it.name}${r.n > 1 ? ` x${r.n}` : ""}: ${r.it.tag}${r.n > 1 ? ", each extra counts less" : ""}${r.note.length ? "; " + r.note.join(", ") : ""}`,
        });
      const rest = rows[s].slice(3).reduce((t, r) => t + r.v, 0);
      if (rows[s].length > 3)
        lines[s].push({
          v: round1(rest),
          text: `${rows[s].length - 3} other ${rows[s].length === 4 ? "kind" : "kinds"} of decoration`,
        });
      if (total[s] > cap) {
        lines[s].push({
          v: -round1(total[s] - cap),
          text: `Decoration limit: it adds at most ${cap} ${C().STAT_LABEL[s].toLowerCase()}`,
        });
        total[s] = cap;
      }
      total[s] = s === "space" ? Math.floor(total[s] + 1e-9) : round1(total[s]);
    }
    return Object.assign(total, {
      lines,
      upkeep: upkeepOf(pk, extra),
      n: (pk.decor || []).length + (extra || []).length,
      slots: slotsUsed(pk),
    });
  }

  /** Daily running cost of the placed objects (per copy, no falloff), capped so it stays modest. */
  function upkeepOf(pk, extra) {
    let coins = 0,
      berries = 0;
    for (const d of bought(pk).concat(
      (extra || []).map((k) => ({ kind: k })),
    )) {
      const it = item(d.kind);
      if (!it || !it.upkeep) continue;
      coins += it.upkeep.coins || 0;
      berries += it.upkeep.berries || 0;
    }
    const cap = C().UPKEEP_CAP;
    return {
      coins: Math.round(Math.min(coins, cap.coins) * 100) / 100,
      berries: Math.round(Math.min(berries, cap.berries) * 100) / 100,
    };
  }

  /**
   * What buying one more of an item would change, computed with the real rules (habitats.js health).
   * → { delta: { comfort, care, safety, space } (the displayed values), raw: the same before rounding, upkeep: { coins,
   *     berries }, wasted: nothing useful happens here }
   */
  function preview(p, pk, id) {
    const it = item(id),
      pk2 = Object.assign({}, pk, {
        decor: (pk.decor || []).concat([
          { id: "d0", kind: id, x: 0, y: 0, rot: 0, variant: "a", placedAt: 0 },
        ]),
      });
    const a = H().health(p, pk),
      b = H().health(p, pk2);
    const ca = contribution(p, pk),
      cb = contribution(p, pk2);
    const delta = {
      comfort: b.comfort - a.comfort,
      care: b.food - a.food,
      safety: b.safety - a.safety,
      space: b.capacity.max - a.capacity.max,
    };
    const raw = {};
    for (const s of C().STATS) raw[s] = round1(cb[s] - ca[s]);
    const fit = it.fit[pk.biome] != null ? it.fit[pk.biome] : 1;
    const useful = Object.keys(it.fx).length > 0;
    return {
      delta,
      raw,
      upkeep: {
        coins: round1((cb.upkeep.coins - ca.upkeep.coins) * 10) / 10,
        berries:
          Math.round((cb.upkeep.berries - ca.upkeep.berries) * 100) / 100,
      },
      wasted: useful && (fit === 0 || C().STATS.every((s) => raw[s] <= 0)),
    };
  }

  /** The items a biome sells, in the shop's order. */
  const catalogFor = (biome) =>
    C()
      .ORDER.map(item)
      .filter((it) => it.biomes.includes(biome));
  /** One line on what an item gives at best here: "+3 comfort, +6 safety". */
  function effectText(it, biome) {
    const fit = it.fit[biome] != null ? it.fit[biome] : 1;
    const parts = C()
      .STATS.filter((s) => it.fx[s])
      .map(
        (s) =>
          `${it.fx[s] * fit >= 0 ? "+" : ""}${round1(it.fx[s] * fit)} ${s === "care" ? "care" : s}`,
      );
    return parts.length ? parts.join(", ") : "decoration only";
  }

  // ---------------- the edit session: place, move, rotate, remove, undo, redo ----------------

  const ZERO = () => ({ coins: 0, rp: 0, berries: 0 });
  const RES = ["coins", "rp", "berries"];
  /** What the player sees of a park: the values the summary compares. */
  function snapshot(p, pk) {
    const h = H().health(p, pk);
    return {
      comfort: h.comfort,
      care: h.food,
      safety: h.safety,
      space: h.capacity.max,
      upkeep: h.upkeep.cost,
      overall: h.overall,
      coins: p.coins,
      rp: p.rp,
      berries: p.berries,
    };
  }

  /** Applies steps ('add' obj, 'del' obj, 'hide' id, 'unhide' id) to the park. */
  function runSteps(pk, steps) {
    for (const [t, a] of steps) {
      if (t === "add") pk.decor.push(Object.assign({}, a));
      else if (t === "del") pk.decor = pk.decor.filter((d) => d.id !== a.id);
      else if (t === "hide") {
        if (!pk.removedBase.includes(a)) pk.removedBase.push(a);
      } else if (t === "unhide")
        pk.removedBase = pk.removedBase.filter((x) => x !== a);
    }
  }
  const INVERSE = { add: "del", del: "add", hide: "unhide", unhide: "hide" };
  const invert = (steps) =>
    steps
      .slice()
      .reverse()
      .map(([t, a]) => [INVERSE[t], a]);

  /**
   * Starts an edit session on a park. The park is edited live (the clock keeps ticking, a reload keeps every purchase);
   * every step goes in a ledger so undo, redo and discard return the money exactly. → the session
   */
  function begin(p, pk, scene = sceneOf(pk)) {
    pk.decor = pk.decor || [];
    pk.removedBase = pk.removedBase || [];
    pk.dseq = pk.dseq || 1;
    const ses = {
      p,
      pk,
      scene,
      ops: [],
      redo: [],
      fresh: new Set(), // ids placed during this session: taking them back refunds everything
      before: snapshot(p, pk),
      onChange: null,
      get canUndo() {
        return ses.ops.length > 0;
      },
      get canRedo() {
        return ses.redo.length > 0;
      },
      get dirty() {
        return ses.ops.length > 0;
      },
      /** Net resources spent so far (negative = gained), by the steps that are applied. */
      get spent() {
        const s = ZERO();
        for (const op of ses.ops) for (const r of RES) s[r] -= op.d[r];
        return s;
      },
    };
    const done = (op) => {
      ses.ops.push(op);
      ses.redo.length = 0;
      refresh();
      return { ok: true, op };
    };
    // The ledger is what undo and discard roll back, so it is never trimmed: past the limit a new step is refused.
    const full = () =>
      ses.ops.length >= C().UNDO_LIMIT
        ? bad("limit", "That is a lot of changes in one visit: press Done, then carry on")
        : null;
    const refresh = () => {
      apply(pk, scene);
      if (ses.onChange) ses.onChange();
    };
    const pay = (d) => RES.forEach((r) => d[r] && E().add(p, r, d[r]));
    const refundOf = (rec) => {
      const f = ses.fresh.has(rec.id)
        ? C().REFUND.session
        : rec.src === "base" && !rec.obj
          ? C().REFUND.base
          : C().REFUND.placed;
      const d = ZERO();
      for (const r of RES) d[r] = Math.floor((rec.it.price[r] || 0) * f + 1e-9);
      return d;
    };
    const find = (id) => objectById(pk, id, scene);
    const stamp = (rec, x, y, rot) => ({
      id: rec.id,
      kind: rec.kind,
      x,
      y,
      rot,
      variant: rec.variant,
      placedAt: rec.obj ? rec.obj.placedAt : nowSec(),
    });

    ses.check = (id, x, y, rot, o = {}) => canPlace(p, pk, id, x, y, rot, o);
    ses.snap = (id, x, y) => snap(pk, id, x, y, scene);
    ses.refundOf = refundOf;

    /** Buys and places one item. → { ok, why?, obj } */
    ses.place = (id, x, y, rot = 0, variant) => {
      const c = full() || canPlace(p, pk, id, x, y, rot);
      if (!c.ok) return c;
      const it = item(id);
      const obj = {
        id: "d" + pk.dseq++,
        kind: id,
        x,
        y,
        rot: c.rot,
        variant: it.variants.includes(variant)
          ? variant
          : variantFor(it, x, y),
        placedAt: nowSec(),
      };
      const d = ZERO();
      for (const r of RES) d[r] = -(it.price[r] || 0);
      pay(d);
      ses.fresh.add(obj.id);
      runSteps(pk, [["add", obj]]);
      const res = done({
        label: `Placed ${it.name}`,
        steps: [["add", obj]],
        d,
        fresh: { add: [obj.id], del: [] },
      });
      res.obj = obj;
      return res;
    };

    /** Takes an object away and refunds a part of what it cost. → { ok, why?, refund } */
    ses.remove = (id) => {
      const rec = find(id);
      if (!rec) return bad("none", "Nothing to remove");
      if (full()) return full();
      if (rec.solid && strandedBy(pk, scene, id)) return bad("path", "Take away what surrounds it first: it would leave a closed-off tile");
      const d = refundOf(rec);
      const steps = rec.obj ? [["del", rec.obj]] : [];
      if (isBaseId(id)) steps.push(["hide", id]);
      pay(d);
      runSteps(pk, steps);
      const wasFresh = ses.fresh.delete(id);
      const res = done({
        label: `Removed ${rec.it.name}`,
        steps,
        d,
        fresh: { add: [], del: wasFresh ? [id] : [] },
      });
      res.refund = d;
      return res;
    };

    /** Moves an object to another tile (a seeded one becomes a placed one with the same kind). Free. → { ok, why? } */
    ses.move = (id, x, y, rot) => {
      const rec = find(id);
      if (!rec) return bad("none", "Nothing to move");
      if (full()) return full();
      rot = rot == null ? rec.rot : rot;
      const c = canPlace(p, pk, rec.kind, x, y, rot, {
        moving: true,
        ignoreId: id,
        scene,
      });
      if (!c.ok) return c;
      if (x === rec.x && y === rec.y && c.rot === rec.rot)
        return bad("same", "It is already there");
      const next = stamp(rec, x, y, c.rot);
      const steps = rec.obj
        ? [
            ["del", rec.obj],
            ["add", next],
          ]
        : [["add", next]];
      runSteps(pk, steps);
      return done({
        label: `Moved ${rec.it.name}`,
        steps,
        d: ZERO(),
        fresh: { add: [], del: [] },
      });
    };

    /** Turns an object a quarter (pieces with a 2x1 footprint flip). Free. */
    ses.rotate = (id) => {
      const rec = find(id);
      if (!rec) return bad("none", "Nothing to turn");
      if (full()) return full();
      if (!rec.it.rot || (rec.src === "base" && !rec.obj))
        return bad("fixed", `${rec.it.name} cannot be turned`);
      const rot = (rec.rot + 1) % rotCount(rec.it);
      const c = canPlace(p, pk, rec.kind, rec.x, rec.y, rot, {
        moving: true,
        ignoreId: id,
        scene,
      });
      if (!c.ok) return c;
      const next = stamp(rec, rec.x, rec.y, rot);
      const steps = [
        ["del", rec.obj],
        ["add", next],
      ];
      runSteps(pk, steps);
      return done({
        label: `Turned ${rec.it.name}`,
        steps,
        d: ZERO(),
        fresh: { add: [], del: [] },
      });
    };

    /** Can the money of an applied step be given back / taken again? */
    const afford = (d, sign) =>
      RES.every((r) => sign * d[r] >= 0 || p[r] >= -sign * d[r]);
    ses.undo = () => {
      const op = ses.ops[ses.ops.length - 1];
      if (!op) return bad("none", "Nothing to undo");
      // Undoing a refund means giving it back: the coins must still be there.
      if (!afford(op.d, -1))
        return bad("coins", "Not enough coins to undo that");
      ses.ops.pop();
      pay(RES.reduce((o, r) => ((o[r] = -op.d[r]), o), {}));
      runSteps(pk, invert(op.steps));
      op.fresh.add.forEach((id) => ses.fresh.delete(id));
      op.fresh.del.forEach((id) => ses.fresh.add(id));
      ses.redo.push(op);
      refresh();
      return { ok: true, label: op.label };
    };
    ses.redoStep = () => {
      const op = ses.redo[ses.redo.length - 1];
      if (!op) return bad("none", "Nothing to redo");
      if (!afford(op.d, 1))
        return bad("coins", "Not enough coins to do that again");
      ses.redo.pop();
      pay(op.d);
      runSteps(pk, op.steps);
      op.fresh.add.forEach((id) => ses.fresh.add(id));
      op.fresh.del.forEach((id) => ses.fresh.delete(id));
      ses.ops.push(op);
      refresh();
      return { ok: true, label: op.label };
    };

    /** Rolls every applied step back, returning the money. The park is as it was when the session began. */
    ses.discard = () => {
      while (ses.ops.length) {
        const op = ses.ops.pop();
        pay(RES.reduce((o, r) => ((o[r] = -op.d[r]), o), {}));
        runSteps(pk, invert(op.steps));
      }
      ses.redo.length = 0;
      ses.fresh.clear();
      refresh();
    };

    /** What the session changed: the values before and after, and the net money. */
    ses.summary = () => {
      const after = snapshot(p, pk);
      return {
        before: ses.before,
        after,
        spent: ses.spent,
        steps: ses.ops.length,
      };
    };
    refresh();
    return ses;
  }

  // ---------------- saving: clean a park's decoration read from storage ----------------

  /**
   * Cleans the decoration of a park read from storage: unknown kinds and biomes, bad ids, out of bounds, overlaps, blocked
   * terrain, reserved tiles, per-kind limits, the decoration capacity of the rank, a huge list, and anything that would cut the gate's
   * reach off. Older objects win over newer ones. Returns { decor, removedBase, dseq } to assign on the park.
   * Seeded props that a placed object covers are simply hidden (the player's work is never dropped for the seed's sake).
   */
  function clean(raw, pk, rank) {
    const scene = M().build(pk.biome, pk.seed, stepOf(pk)); // the bounds of the step the park owns: nothing outside them survives
    const bases = new Map();
    for (const o of scene.props) if (!o.fixed) bases.set(o.id, o);
    const list = (Array.isArray(raw && raw.decor) ? raw.decor : [])
      .slice(0, C().MAX_OBJECTS * 2)
      .filter((d) => d && typeof d === "object");
    const order = (d) => [
      int(d.placedAt, 0, 0, 4e9),
      +String(d.id).slice(1) || 0,
    ];
    list.sort((a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]);

    const keep = [],
      seen = new Set(),
      occ = new Map(),
      count = {};
    let slots = 0,
      maxN = 0;
    const cap = capacityOf(rank, pk);
    for (const d of list) {
      const it = item(d.kind);
      if (
        !it ||
        !it.biomes.includes(pk.biome) ||
        typeof d.id !== "string" ||
        seen.has(d.id)
      )
        continue;
      if (ID_BASE.test(d.id)) {
        const bp = bases.get(d.id);
        if (!bp || baseKind(scene, bp) !== d.kind) continue;
      } else if (!ID_PLACED.test(d.id)) continue;
      const x = int(d.x, -1, -99, 99),
        y = int(d.y, -1, -99, 99),
        rot = normRot(it, int(d.rot, 0, 0, 3));
      const tiles = tilesOf(it, x, y, rot);
      if (
        tiles.some(([tx, ty]) =>
          tileProblem(scene, it, tx, ty, (a, b) => occ.get(key(a, b))),
        )
      )
        continue;
      if (
        (count[d.kind] || 0) >= it.max ||
        keep.length >= C().MAX_OBJECTS ||
        slots + it.slots > cap
      )
        continue;
      const obj = {
        id: d.id,
        kind: d.kind,
        x,
        y,
        rot,
        variant: it.variants.includes(d.variant)
          ? d.variant
          : it.variants[0] || "a",
        placedAt: int(d.placedAt, 0, 0, 4e9),
      };
      keep.push(obj);
      seen.add(d.id);
      count[d.kind] = (count[d.kind] || 0) + 1;
      slots += it.slots;
      for (const [tx, ty] of tiles) occ.set(key(tx, ty), { it });
      if (ID_PLACED.test(d.id)) maxN = Math.max(maxN, +d.id.slice(1));
    }
    const converted = new Set(
      keep.filter((d) => ID_BASE.test(d.id)).map((d) => d.id),
    );
    const removedBase = [
      ...new Set(Array.isArray(raw && raw.removedBase) ? raw.removedBase : []),
    ]
      .filter(
        (id) =>
          typeof id === "string" &&
          ID_BASE.test(id) &&
          bases.has(id) &&
          !converted.has(id),
      )
      .slice(0, C().MAX_REMOVED_BASE);
    // The guard on the final state: drop the newest solid objects until nothing the seed left reachable is cut off.
    const out = {
      decor: keep,
      removedBase,
      dseq: Math.max(int(raw && raw.dseq, 1, 1, 1e6), maxN + 1),
    };
    for (let guard = 0; guard < C().MAX_OBJECTS; guard++) {
      const view = viewOf(out, scene);
      const after = scene.bfs(view.solid);
      let cut = false;
      for (const k of scene.baseReach)
        if (!view.solid.has(k) && !after.has(k)) cut = true;
      if (!cut) break;
      let i = keep.length - 1;
      while (i >= 0 && !item(keep[i].kind).solid) i--;
      if (i < 0) break;
      keep.splice(i, 1);
    }
    return out;
  }

  return {
    item,
    dims,
    rotCount,
    tilesOf,
    sceneOf,
    baseKind,
    viewOf,
    objectAt,
    objectById,
    apply,
    check,
    canPlace,
    lockReason,
    payReason,
    snap,
    fenceMask,
    capacityOf,
    slotsUsed,
    countOf,
    costText,
    contribution,
    upkeepOf,
    preview,
    catalogFor,
    effectText,
    begin,
    clean,
    isFence,
    isPath,
    isBaseId,
    variantFor,
  };
})();
