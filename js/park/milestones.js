/* ============ milestones.js — Pokemon Park: the last twelve evolution achievements (design doc 6.3, 22.3) ============
 * Pure rules, no DOM. Numbers: milestones-config.js. evolution.js asks `derived()` for the achievements that need no storage and calls the hooks below;
 * the screens (the candy and spin blocks of a profile, the tower progress) are js/ui/park-milestones-ui.js. See milestones-config.js for the table.
 *
 *   derived(p, r)      the achievements true right now, from the state of the save (nothing is written): beauty_showcase, coop_session,
 *                      defeat_bisharp_leaders, shed_shell
 *   candy / spin       the two actions of a profile (meltan_candies, spin_treat)
 *   onTrip             the Tower trips of an expedition that ended (tower_of_darkness, tower_of_waters)
 *   onPractice         a Training Yard session at night (turn_upside_down)
 *   shellFor / spawn   the Shedinja a Nincada leaves behind when it evolves with room (shed_shell)
 *   SOURCES            how each id is earned, in words, for the "how is this earned" lists
 */
G.Park = G.Park || {};
G.Park.Milestones = (() => {
  const C = () => G.Park.MilestonesConfig;
  const P = () => G.Park;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const grant = (r, id) => {
    if (!G.ACHIEVEMENT_DEFS[id] || r.ach[id]) return false;
    r.ach[id] = 1;
    return true;
  };

  // ---------------- derived achievements (nothing stored) ----------------

  /** Did a co-op run of PokéSurvivor ever end on this account? A read of the save's own record (js/game.js sets bestGroupTime when a co-op run ends). */
  const coopPlayed = () => !!(G.DB && G.DB.save && G.DB.save.stats && +G.DB.save.stats.bestGroupTime > 0);

  /** Is this resident on show at a park showcase now? On the trainer card, in a park with a Welcome Center and a Thriving mood, happy and a friend. */
  function showcased(p, r, o = {}) {
    const S = C().SHOWCASE;
    const T = P().Trainer;
    if (!T || !T.get(p).showcase.includes(r.id)) return false;
    const pk = P().parkOf(p, r.park);
    if (!pk || !pk.buildings.includes("welcome")) return false;
    if (r.happy < S.happy || r.friend < S.friend) return false;
    const mood = o.mood != null ? o.mood : P().Habitats.health(p, pk).overall;
    return mood >= S.mood;
  }

  /** Room for the shell: could the park of this resident house one more Shedinja? */
  const shellRoom = (p, r) => !!P().parkOf(p, r.park) && P().canHouse(p, C().SHELL.shell, r.park, { skipGuests: true, ignoreId: 0 }).ok;

  /** The achievements this resident has right now without anything stored. → [achievement id] */
  function derived(p, r) {
    const out = [];
    if (coopPlayed()) out.push("coop_session");
    if ((p.ko && p.ko[C().BISHARP.dex]) >= C().BISHARP.need) out.push("defeat_bisharp_leaders");
    if (showcased(p, r)) out.push("beauty_showcase");
    if (r.dex === C().SHELL.from && shellRoom(p, r)) out.push("shed_shell");
    return out.filter((id) => G.ACHIEVEMENT_DEFS[id]);
  }

  // ---------------- meltan_candies ----------------

  const candyOf = (r) => (r.cnt && r.cnt.candy) || 0;
  /** May this resident be shared a candy now? → { ok, why?, have, need, berries } */
  function canCandy(p, resId) {
    const r = P().find(p, resId);
    const K = C().CANDY;
    const base = { have: r ? candyOf(r) : 0, need: K.need, berries: K.berries };
    if (!r) return Object.assign({ ok: false, why: "Unknown Pokémon." }, base);
    if (r.dex !== K.species) return Object.assign({ ok: false, why: `${P().nameOf(r)} has no taste for it.` }, base);
    if (p.expedition && p.expedition.team.includes(r.id)) return Object.assign({ ok: false, why: `${P().nameOf(r)} is out on an expedition.` }, base);
    if (r.ach.meltan_candies) return Object.assign({ ok: false, why: `${P().nameOf(r)} has had its fill: the candy hoard is complete.` }, base);
    if (p.berries < K.berries) return Object.assign({ ok: false, why: `A candy takes ${K.berries} berries (you have ${Math.floor(p.berries)}).` }, base);
    return Object.assign({ ok: true }, base);
  }
  /** Shares one candy (berries become candy: the Meltan Candy of the main games). → the canCandy result plus { done, earned } */
  function candy(p, resId) {
    const c = canCandy(p, resId);
    if (!c.ok) return c;
    const r = P().find(p, resId);
    P().Economy.add(p, "berries", -C().CANDY.berries);
    const n = P().Evolution.addCount(r, "candy");
    r.friend = Math.min(100, Math.round((r.friend + P().Traits.bond(r, C().CANDY.friend)) * 10) / 10);
    const earned = n >= C().CANDY.need && grant(r, "meltan_candies");
    return Object.assign({}, c, { done: true, have: n, earned: !!earned });
  }

  // ---------------- spin_treat ----------------

  /** May this resident be spun at the Care Center now? → { ok, why? } (the sweet is not used up: it is what evolves it). */
  function canSpin(p, resId) {
    const r = P().find(p, resId);
    const K = C().SPIN;
    if (!r) return { ok: false, why: "Unknown Pokémon." };
    if (r.dex !== K.species) return { ok: false, why: `${P().nameOf(r)} does not twirl.` };
    const pk = P().parkOf(p, r.park);
    if (!pk || !pk.buildings.includes(K.building)) return { ok: false, why: `${pk ? pk.name : "This park"} has no Care Center: twirling takes its soft floor.` };
    if (p.expedition && p.expedition.team.includes(r.id)) return { ok: false, why: `${P().nameOf(r)} is out on an expedition.` };
    if ((p.items[K.item] || 0) < 1) return { ok: false, why: "It needs a sweet to hold while it spins." };
    if (r.ach.spin_treat) return { ok: false, why: `${P().nameOf(r)} already knows its swirl.` };
    if (r.stamina < K.stamina) return { ok: false, why: `${P().nameOf(r)} is too tired to spin (needs ${K.stamina} stamina).` };
    return { ok: true };
  }
  /** Spins it. → { ok, why?, earned } */
  function spin(p, resId) {
    const c = canSpin(p, resId);
    if (!c.ok) return c;
    const r = P().find(p, resId);
    r.stamina = Math.max(0, Math.round((r.stamina - C().SPIN.stamina) * 10) / 10);
    return { ok: true, earned: grant(r, "spin_treat") };
  }

  // ---------------- the towers ----------------

  /** An expedition ended: every Tower trip of its region counts for the team (only a trip that was finished counts). */
  function onTrip(team, how, region) {
    const T = C().TOWER;
    const out = [];
    if (how !== "complete") return out;
    for (const tower of [T.dark, T.waters]) {
      if (tower.region !== region) continue;
      for (const r of team) {
        const n = P().Evolution.addCount(r, tower.key);
        if (n >= T.need && grant(r, tower.id)) out.push({ id: r.id, ach: tower.id });
      }
    }
    return out;
  }
  /** The tower progress of a resident for its profile: [ { name, have, need, region } ] (only the towers that matter to a Kubfu). */
  function towers(r) {
    const T = C().TOWER;
    return [T.dark, T.waters].map((t) => ({ name: t.name, have: Math.min(T.need, (r.cnt && r.cnt[t.key]) || 0), need: T.need, biome: t.biome, done: !!r.ach[t.id] }));
  }

  // ---------------- turn_upside_down ----------------

  const isNight = (now = Date.now()) => {
    const h = new Date(now).getHours();
    const U = C().UPSIDE;
    return h >= U.from || h < U.to;
  };
  /** A Training Yard session was held: at night, for an Inkay, it is the upside-down story. → true when the achievement was earned now. */
  function onPractice(r, now = Date.now()) {
    return C().UPSIDE.species.includes(r.dex) && isNight(now) && grant(r, "turn_upside_down");
  }

  // ---------------- the shell ----------------

  /** Nincada evolves into Ninjask: with room in its park a Shedinja is left behind as a newcomer. → the new resident or null */
  function spawnShell(p, r, from, to, o = {}) {
    const K = C().SHELL;
    if (from !== K.from || to === K.shell) return null;
    if (!P().parkOf(p, r.park) || !P().canHouse(p, K.shell, r.park, { skipGuests: true }).ok) return null;
    const s = P().addResident(p, K.shell, { park: r.park, from: "evolution", seed: (o.seed || r.id * 7 + 1) | 0, noRep: true, noDuty: true });
    return s;
  }

  // ---------------- in words ----------------

  const SOURCES = {
    beauty_showcase: { kind: "milestone", text: "Put it on show on your trainer card while it lives in a park with a Welcome Center and a Thriving mood (75+), happy (80+) and a friend (50+): the visitors love it." },
    coop_session: { kind: "milestone", text: "Finish one co-op run of PokéSurvivor on this account (the park reads that your record has one)." },
    defeat_bisharp_leaders: { kind: "milestone", text: "Knock out three Bisharp that lead a Pawniard pack in expedition battles (the finishing move of a battle, not a catch)." },
    meltan_candies: { kind: "milestone", text: "Share candy with a Meltan from its profile: each costs 3 berries, and 40 candies make a hoard (400 in the main games)." },
    "recoil_damage:294": { kind: "battle", text: "Use recoil moves in expedition battles (the Double-Edge and Head Smash lessons): each stamina lost to recoil counts 25, 294 in all." },
    shed_shell: { kind: "milestone", text: "Keep room in its park for one more resident: when a Nincada evolves into Ninjask, its shell becomes a Shedinja." },
    spin_treat: { kind: "milestone", text: "In a park with a Care Center, spin it from its profile while you hold a sweet." },
    "trade_with:shelmet": { kind: "exchange", text: "Complete a bond exchange with a Bug-type resident of the same park (Shelmet is not in the Pokédex of the game yet: any Bug-type friend stands in)." },
    "style_move:agile": { kind: "battle", text: "Use agile-style lessons (Double Hit, Mimic, Taunt) 20 times in expedition battles." },
    tower_of_darkness: { kind: "milestone", text: "Finish 3 expeditions from a Cave park with it on the team (the Tower of Darkness lies at the end of the echo tunnels)." },
    tower_of_waters: { kind: "milestone", text: "Finish 3 expeditions from a Lake park with it on the team (the Tower of Waters stands in the lake)." },
    turn_upside_down: { kind: "milestone", text: "Practise at a Training Yard at night (21:00 to 05:00 by your clock) with an Inkay: the world turns upside down." },
  };
  const IDS = Object.keys(SOURCES);

  return { IDS, SOURCES, coopPlayed, showcased, shellRoom, derived, canCandy, candy, candyOf, canSpin, spin, onTrip, towers, isNight, onPractice, spawnShell };
})();
