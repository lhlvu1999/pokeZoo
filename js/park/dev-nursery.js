/* ============ dev-nursery.js — Pokemon Park DEV MODE: eggs, breeding and the Nursery (rules, no DOM) ============
 * DEVELOPMENT PAGE ONLY (see dev-data.js and dev.js): loaded by dev-park.html inside the `dev:begin` / `dev:end` markers, stripped from the
 * release by tools/build_park.js, and a no-op without `?dev`. It adds G.ParkDev.nursery, which the Pokémon tab of the DEV popup shows
 * (js/ui/park-dev-ui.js, "Nursery and eggs"). Everything works on the SANDBOX park through the very same rules as the game (Nursery.pair,
 * hatch, sanitize); it only bypasses what the action says (cooldowns, the pair's conditions, time).
 *
 *   give(o)          an egg of any species, in a park (a Nursery is added when it has none): { park, dex, trait, pers, prog, ready }
 *   setProgress(id, days | 'ready')   the progress of an egg, bounded          remove(id)   takes an egg away
 *   skipDays(n)      every egg develops n park days (no other part of the park ticks)
 *   fastForward(n)   n real park ticks (income, upkeep, stamina, eggs), at most 300
 *   hatch(id)        makes the egg ready and hatches it with the game's rule (no scene; the UI's "with the scene" button opens the real one)
 *   pair(a, b)       two residents make an egg ignoring the cooldowns and the conditions (compatibility is still the rule)
 *   explain(a, b)    every reason the pair would be refused by the GAME's rules (the screen lists them)
 *   resetCooldowns() every resident can parent again
 *   selfCheck()      every breedable species: a Ditto pairing makes an egg of its line, it hatches and the newborn survives sanitize
 */
(() => {
  if (!window.G || !G.ParkDev) return; // dev mode is off
  const D = G.ParkDev,
    P = G.Park,
    N = P.Nursery,
    B = P.Breeding,
    S = P.Species;
  const park = () => D.sandbox.park;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (why) => ({ ok: false, why });
  const clamp = (v, a, b) =>
    Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const egg = (id) => N.eggs(park()).find((e) => e.id === +id) || null;

  const nursery = {
    /** Adds an egg. `o.park` defaults to the park on screen. */
    give(o = {}) {
      const p = park();
      const pk = P.parkOf(p, o.park) || P.currentPark(p);
      const r = N.giveEgg(p, pk.id, {
        dex: +o.dex || 1,
        trait: o.trait || "",
        pers: o.pers,
        prog: o.prog,
        ready: !!o.ready,
        pa: o.pa,
        pb: o.pb,
        from: o.from,
        shiny: o.shiny, // true: a shiny egg (js/park/dev-shiny.js)
      });
      if (!r.ok) return r;
      if (
        !N.slots(p, pk).free &&
        N.eggsIn(p, pk).length > N.slots(p, pk).total
      ) {
        // the dev egg may exceed the Nursery's slots: a notice, not a refusal (sanitize would move it on a reload)
        D.sandbox.done(p);
        return ok({
          egg: r.egg,
          note: "More eggs than slots: a reload moves the surplus to another Nursery or the waiting list.",
        });
      }
      D.sandbox.done(p);
      return ok({ egg: r.egg });
    },
    setProgress(id, v) {
      const e = egg(id);
      if (!e) return fail("No such egg.");
      e.prog =
        v === "ready" ? e.need : Math.round(clamp(v, 0, e.need) * 100) / 100;
      D.sandbox.done(park());
      return ok({ egg: e });
    },
    remove(id) {
      const p = park(),
        e = egg(id);
      if (!e) return fail("No such egg.");
      N.eggs(p).splice(N.eggs(p).indexOf(e), 1);
      D.sandbox.done(p);
      return ok();
    },
    skipDays(n) {
      N.skipDays(park(), clamp(n, 0, 200));
      D.sandbox.done(park());
      return ok();
    },
    fastForward(n) {
      const p = park();
      const days = Math.floor(clamp(n, 1, 300));
      P.tick(p, days);
      D.sandbox.done(p);
      return ok({ days });
    },
    hatch(id) {
      const p = park(),
        e = egg(id);
      if (!e) return fail("No such egg.");
      e.prog = e.need;
      const r = N.hatch(p, e.id);
      if (!r.ok) return r;
      D.sandbox.done(p, { scene: true });
      return ok({ dex: r.dex, where: r.where, name: r.name });
    },
    pair(a, b) {
      const p = park();
      const r = N.pair(p, +a, +b, {
        ignore: { cooldown: true, conditions: true },
      });
      if (!r.ok) return r;
      D.sandbox.done(p);
      return ok({ egg: r.egg });
    },
    explain(a, b) {
      const c = N.canPair(park(), +a, +b);
      return {
        ok: c.ok,
        reasons: c.reasons,
        eggBase: c.eggBase,
        days: c.days,
        berries: c.berries,
      };
    },
    resetCooldowns() {
      for (const r of park().residents) delete r.parent;
      D.sandbox.done(park());
      return ok();
    },

    /**
     * The self-check of the whole breeding data (the DEV button, mirrored by a test): for EVERY breedable species, on a scratch copy of the
     * sandbox (the real sandbox is never touched), a Ditto pairs with a resident of the species, the egg must be a valid species of the data
     * (the line's first stage, or the sibling), with sprites, bounded hatch time and a known trait; it is made ready and hatched; the
     * newborn must be housed, hold a valid trait, and survive a sanitize round trip unchanged. → { ok, checked, failures: [{ dex, why }], ms, eggs }
     */
    selfCheck() {
      const t0 = Date.now();
      const failures = [];
      const kinds = {};
      const list = B.breedable();
      const base = clone(park());
      for (const dex of list) {
        const why = [];
        try {
          const p = clone(base);
          p.parks = [p.parks[0]];
          p.residents = p.residents
            .filter((r) => r.park === p.parks[0].id)
            .slice(0, 1);
          p.pending = [];
          p.box = [];
          p.eggs = [];
          p.expedition = null;
          p.team = [];
          const pk = p.parks[0];
          pk.size = 7;
          pk.nursery = 3;
          if (!pk.buildings.includes("nursery")) pk.buildings.push("nursery");
          pk.habitats[pk.biome].fence = 1;
          p.berries = 500;
          const a = P.addResident(p, dex, { seed: 3 * dex, park: pk.id });
          const d = P.addResident(p, dex === B.DITTO ? 19 : B.DITTO, { seed: dex, park: pk.id }); // a Ditto pairs with anything (a Ditto itself with a Rattata)
          for (const r of [a, d]) Object.assign(r, { friend: 90, happy: 95 });
          const r1 = N.pair(p, a.id, d.id, {
            seed: 7 * dex + 1,
            ignore: { conditions: true },
          });
          if (!r1.ok) why.push("pair refused: " + r1.why);
          else {
            const e = r1.egg;
            if (!S.has(e.dex))
              why.push("egg species " + e.dex + " is not in the Pokédex");
            if (!G.SPRITE_META[e.dex])
              why.push("egg species " + e.dex + " has no sprites");
            const line = B.data(dex === B.DITTO ? 19 : dex).e, // (a Ditto pairs with a Rattata: its egg is the Rattata line)
              sib = P.BreedingConfig.SIBLING[line];
            if (e.dex !== line && !(sib && sib.dex === e.dex))
              why.push("the egg is not of the line of the parent");
            if (
              e.need < P.BreedingConfig.MIN_DAYS ||
              e.need > P.BreedingConfig.MAX_DAYS
            )
              why.push("hatch time out of bounds: " + e.need);
            if (e.trait && !P.Traits.valid(e.trait))
              why.push("invalid trait " + e.trait);
            kinds[e.dex] = 1;
            e.prog = e.need;
            const h = N.hatch(p, e.id, { now: 1 });
            if (!h.ok) why.push("hatch refused: " + h.why);
            else {
              const born = h.resident || h.waiting || h.stored;
              if (!born) why.push("the newborn was not housed");
              else {
                const q = clone(p);
                P.sanitize(q);
                const after =
                  q.residents.concat(q.box).find((r) => r.id === born.id) ||
                  q.pending.find((w) => w.id === born.id);
                const pers = after && (after.pers || (after.b && after.b.pers));
                if (!after) why.push("the newborn is gone after sanitize");
                else if (after.dex !== e.dex || pers !== e.pers)
                  why.push("the newborn changed in sanitize");
                const ids = [
                  ...q.residents.map((r) => r.id),
                  ...q.pending.map((w) => w.id),
                  ...q.box.map((r) => r.id),
                  ...q.eggs.map((x) => x.id),
                ];
                if (new Set(ids).size !== ids.length)
                  why.push("duplicate ids after sanitize");
              }
            }
          }
        } catch (err) {
          why.push("threw: " + (err && err.message));
        }
        if (why.length) failures.push({ dex, why: why.join("; ") });
      }
      return {
        ok: !failures.length,
        checked: list.length,
        failures,
        ms: Date.now() - t0,
        eggs: Object.keys(kinds).length,
      };
    },
  };
  D.nursery = nursery;
})();
