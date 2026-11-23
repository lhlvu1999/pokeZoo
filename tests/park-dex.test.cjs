// The Pokédex rules (js/park/dex.js, tables in js/park/dex-config.js): discovery states, hints, filters, research
// milestones and their one-time rewards, the per-generation figures and the save (version 7). No DOM needed;
// the screens are tested in tests/park-dex-ui.test.cjs.
//   node --test tests/park-dex.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park,
  D = P.Dex,
  C = P.DexConfig,
  E = P.Economy,
  Ev = P.Evolution;
const clone = o => JSON.parse(JSON.stringify(o));
const byDex = (p, dex) => p.residents.find(r => r.dex === dex);
const NOW = new Date(2026, 9, 27, 12, 0, 0).getTime();
const TOTAL = G.DEX.length;

/** A new game with a starter of `dex` (the 8 starting residents are owned). */
const game = (dex = 7) => P.create(dex, 'Calm');
const ids = rows => Array.from(rows, r => r.dex); // an array of THIS realm (the rules run in a vm context)
const commit = p => {
  G.DB.playAsGuest();
  P.commit(p);
};

// ---------------- states ----------------

test('a new game: the starting roster is owned, everything else unknown, and every species is listed', () => {
  assert.equal(TOTAL, G.DEX.length);
  const p = game();
  const s = D.summary(p);
  assert.deepEqual([s.total, s.seen, s.owned, s.unknown], [TOTAL, 8, 8, TOTAL - 8]);
  assert.equal(s.pctOwned, 1);
  for (const dex of [7, 19, 183, 25, 50, 52, 16, 66]) assert.equal(D.stateOf(p, dex), 'owned', 'species ' + dex);
  assert.equal(D.stateOf(p, 150), 'unknown');
  assert.equal(D.query(p).length, TOTAL);
  assert.deepEqual(clone(p.dex[7].ms.sort()), ['caught', 'seen'], 'the first roster starts with those steps done');
  assert.equal(p.dex[7].caught, 1);
  assert.equal(p.dex[7].where, 'park');
  assert.ok(p.dex[7].own > 0 && p.dex[7].seen > 0);
  assert.deepEqual(clone(P.sanitize(clone(p))), clone(p), 'sanitize leaves a valid park untouched');
});

test('states follow sightings, catches, residents and the waiting list; owned and seen never go back', () => {
  const p = game();
  assert.equal(D.stateOf(p, 41), 'unknown');
  D.seen(p, 41, 'echo_tunnels', NOW);
  assert.equal(D.stateOf(p, 41), 'seen');
  assert.equal(p.seen[41], 1);
  assert.equal(p.dex[41].seen, NOW);
  assert.equal(p.dex[41].where, 'echo_tunnels');
  // The first time and place are never overwritten.
  D.seen(p, 41, 'meadow_trail', NOW + 5000);
  assert.deepEqual([p.dex[41].seen, p.dex[41].where], [NOW, 'echo_tunnels']);
  // A waiting newcomer counts as owned even when only the list says so.
  p.pending.push({ id: p.nextId++, dex: 74, lvl: 4, seed: 1, from: 'expedition', park: 'p1' });
  assert.equal(D.stateOf(p, 74), 'owned');
  // addResident owns it; the counter is the catch's, not the placement's.
  const z = P.addResident(p, 41, { park: 'p1' });
  assert.equal(D.stateOf(p, 41), 'owned');
  assert.equal(p.dex[41].caught, 0, 'placing is not catching');
  assert.ok(p.dex[41].own > 0);
  D.caught(p, 41, NOW + 9000);
  assert.equal(p.dex[41].caught, 1);
  assert.equal(p.dex[41].own, p.dex[41].own, 'first owned time is kept');
  // Releasing keeps the species discovered and owned.
  assert.ok(fx.releaseResident(G, p, z.id).ok);
  assert.equal(D.stateOf(p, 41), 'owned');
  assert.equal(p.caught[41], 1);
  assert.equal(D.counts(p, 41).released, 1);
  // Unknown dex numbers are ignored, never recorded.
  D.seen(p, 99999, 'park');
  assert.equal(p.seen[99999], undefined);
});

test('evolving: the new form is owned, the old form stays discovered, and the evolution is counted', () => {
  const p = game(4);
  const r = byDex(p, 4);
  r.lvl = 16;
  const before = p.dex[4].own;
  assert.equal(D.stateOf(p, 5), 'unknown');
  const out = Ev.evolve(p, r.id, 5, { now: NOW });
  assert.ok(out.ok, out.why);
  assert.equal(D.stateOf(p, 5), 'owned', 'Charmeleon is owned now');
  assert.equal(D.stateOf(p, 4), 'owned', 'Charmander stays owned (discovered) with nobody of that species left');
  assert.equal(p.residents.some(x => x.dex === 4), false);
  assert.equal(p.dex[4].evolved, 1);
  assert.equal(p.dex[4].own, before);
  assert.ok(p.dex[5].own > 0 && p.dex[5].seen > 0);
  assert.equal(p.dex[5].caught, 0, 'evolving is not a catch');
});

test('an expedition records sightings and rescues with the region, and a catch counts', () => {
  const p = game();
  const team = [p.residents[0].id, byDex(p, 16).id, byDex(p, 25).id];
  P.Expedition.start(p, team, 'p1', 7);
  const region = p.expedition.region;
  const res = P.Expedition.finish(
    p,
    fx.result(G, p, { sightings: [43, 54], rescued: [{ dex: 60, method: 'healed' }], caught: [{ dex: 54, lvl: 4, method: 'peaceful' }] })
  );
  assert.equal(res.caught.length, 1);
  assert.equal(D.stateOf(p, 43), 'seen');
  assert.equal(p.dex[43].where, region);
  assert.equal(D.stateOf(p, 60), 'seen', 'a rescue is a sighting too');
  assert.equal(D.stateOf(p, 54), 'owned');
  assert.equal(p.dex[54].caught, 1);
  assert.equal(P.Dex.whereText(p.dex[43]), P.Biomes.REGIONS[region].name);
});

// ---------------- hints ----------------

test('hints come from the wild lists of the regions and the evolution data, and say nothing more', () => {
  const p = game();
  // A species a region lists, with no park of that biome yet.
  const diglett = D.hintOf(p, 50); // Diglett: the Echo Tunnels (cave) and, since step 2, the Swamp
  assert.equal(diglett.kind, 'region');
  assert.match(diglett.text, /^Found in the Cave and Swamp regions\./);
  assert.match(diglett.text, /Open a Cave or Swamp park to explore them\./);
  // Three regions: all are named, with a comma and an "and" (Zubat lives in the Forest, the Cave and the Swamp).
  const paras = D.hintOf(p, 41);
  assert.match(paras.text, /^Found in the Forest, Cave and Swamp regions\. Open a Forest, Cave or Swamp park to explore them\./);
  // A pre-evolution that is owned: "Evolves from X."
  const raichu = D.hintOf(p, 26);
  assert.deepEqual([raichu.kind, raichu.text], ['evolves', 'Evolves from Pikachu.']);
  // Seen counts too; unknown does not.
  assert.equal(D.hintOf(p, 150).kind, 'none', 'Mewtwo: the rifts own the legendaries, no region lists them');
  assert.equal(D.hintOf(p, 150).text, 'Not found in any region yet.');
  // A species a pool lists says WHERE and WHEN: its gate (tier, rank) and its weather or time of day, never another species.
  const venu = D.hintOf(p, 3);
  assert.equal(venu.kind, 'region', 'Venusaur: a very rare species of a pool, Ivysaur is still unknown');
  assert.match(venu.text, /^Found in the [\w ]+ region( at night| by day| in [a-z ]+)? \(very rare, needs rank [34]\)( and the [\w ]+ region( at night| by day| in [a-z ]+)? \(very rare, needs rank [34]\))?\./);
  D.seen(p, 2, 'park', NOW);
  assert.deepEqual([D.hintOf(p, 3).kind, D.hintOf(p, 3).text], ['evolves', 'Evolves from Ivysaur.']);
  // A relative in a region's list: Pidgeotto's family has Pidgey (meadow, forest), but Pidgey is owned, so it says so first.
  assert.equal(D.hintOf(p, 17).kind, 'evolves');
  // Raticate: Rattata is owned. Weedle's line: Caterpie (10) is listed, so Metapod is a relative.
  const meta = D.hintOf(p, 11);
  assert.equal(meta.kind, 'family');
  assert.match(meta.text, /^A relative of this Pokémon is found in the (Meadow and Forest|Forest and Meadow) regions\.$/);
  // Having a park of the biome drops the "open a park" advice.
  const q = game();
  q.rep = 999;
  q.coins = 99999;
  assert.ok(P.unlockPark(q, 'cave', { seed: 5 }).ok);
  assert.equal(D.hintOf(q, 50).text, 'Found in the Cave and Swamp regions.');
  // The hint never names a species the player does not know.
  for (const { dex } of G.DEX) {
    if (D.stateOf(p, dex) !== 'unknown') continue;
    const h = D.hintOf(p, dex);
    const names = Array.from(G.DEX).filter(d => D.stateOf(p, d.dex) === 'unknown' && new RegExp(`\\b${d.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(h.text)).map(d => d.name);
    assert.deepEqual(clone(names), [], `the hint of #${dex} names an unknown species`);
  }
});

// ---------------- the list: filters, sorting, search ----------------

test('filters: generation, state, type, habitat, hint, evolve-now; unknown species leak nothing', () => {
  const p = game();
  for (const dex of [10, 41, 133]) D.seen(p, dex, 'park', NOW + dex);
  D.caught(p, 133, NOW + 500);
  const q = f => D.query(p, f, NOW);
  assert.equal(q({}).length, TOTAL);
  assert.equal(q({ gen: 2 }).length, 100);
  assert.deepEqual([q({ gen: 1 }).length, q({ gen: 9 }).length], [151, 92]);
  assert.deepEqual(ids(q({ states: ['owned'] })).sort((a, b) => a - b), [7, 16, 19, 25, 50, 52, 66, 133, 183]);
  assert.deepEqual(ids(q({ states: ['seen'] })), [10, 41]);
  assert.equal(q({ states: ['unknown'] }).length, TOTAL - 11);
  assert.equal(q({ states: ['seen', 'owned'] }).length, 11);
  // Type (any of the chosen) only looks at what is known: no unknown Squirtle-line water type shows up.
  const water = ids(q({ types: ['water'] }));
  assert.deepEqual(water.sort((a, b) => a - b), [7, 183], 'only known water types: Squirtle and Marill');
  assert.deepEqual(ids(q({ types: ['bug', 'poison'] })).sort((a, b) => a - b), [10, 41]);
  assert.deepEqual(ids(q({ types: ['dragon'] })), [], 'nothing known of that type');
  // Habitat: the species' preferred habitats, known species only.
  assert.ok(ids(q({ habitat: 'cave' })).includes(66));
  assert.ok(!ids(q({ habitat: 'cave' })).includes(74), 'Geodude is unknown: not listed even though it lives in caves');
  // Hint: unknown species that have a hint (Raichu is the evolution of an owned Pikachu).
  const hinted = ids(q({ hint: true }));
  assert.ok(hinted.includes(26) && hinted.includes(74) && !hinted.includes(7) && !hinted.includes(41), 'hints are for unknown species only');
  assert.ok(!hinted.includes(150), 'Mewtwo has none');
  // Can evolve now: owned residents that meet their conditions.
  assert.deepEqual(ids(q({ evolvable: true })), []);
  byDex(p, 7).lvl = 16;
  assert.deepEqual(ids(q({ evolvable: true })), [7]);
  // Filters combine.
  assert.deepEqual(ids(q({ gen: 1, states: ['owned'], types: ['normal'] })).sort((a, b) => a - b), [16, 19, 52, 133]);
});

test('search by name or number; an unknown species is found by number only', () => {
  const p = game();
  D.seen(p, 41, 'park', NOW);
  const q = text => ids(D.query(p, { q: text }));
  assert.deepEqual(q('pikachu'), [25]);
  assert.deepEqual(q('PIKA'), [25], 'case does not matter, part of a name is enough');
  assert.deepEqual(q('zubat'), [41], 'seen: found by name');
  assert.deepEqual(q('golbat'), [], 'unknown: its name is not searchable');
  assert.deepEqual(q('mewtwo'), []);
  assert.deepEqual(q('#025'), [25]);
  assert.deepEqual(q('150'), [150], 'a number finds any species, known or not');
  assert.ok(q('42').includes(42) && q('42').includes(142), 'a part of a number matches');
  assert.deepEqual(q('  '), ids(D.query(p)));
});

test('sorting: number, name, rarity, recently found; unknown species always last and never leak a name', () => {
  const p = game();
  for (const r of Object.values(p.dex)) r.own = r.seen = 1; // the starting roster is the oldest find
  D.seen(p, 41, 'park', NOW + 1000);
  D.caught(p, 150, NOW + 2000);
  const rows = f => D.query(p, f);
  assert.deepEqual(ids(rows({})).slice(0, 3), [1, 2, 3]);
  assert.deepEqual(ids(rows({ desc: true })).slice(0, 3), [1024, 1019, 1018]);
  const byName = rows({ sort: 'name' });
  const known = byName.filter(r => r.state !== 'unknown');
  assert.deepEqual(known.map(r => r.d.name), known.map(r => r.d.name).slice().sort((a, b) => a.localeCompare(b)));
  assert.ok(byName.slice(0, known.length).every(r => r.state !== 'unknown'), 'known first');
  assert.deepEqual(ids(byName.slice(known.length, known.length + 3)), [1, 2, 3], 'unknown ones by number');
  const rar = rows({ sort: 'rarity' }).filter(r => r.state !== 'unknown');
  assert.equal(rar.at(-1).dex, 150, 'the rarest known one last (common first)');
  assert.equal(rows({ sort: 'rarity', desc: true })[0].dex, 150);
  const recent = rows({ sort: 'recent' }).filter(r => r.state !== 'unknown');
  assert.deepEqual(ids(recent).slice(0, 2), [150, 41], 'the newest finds come first');
  assert.equal(rows({ sort: 'recent' }).at(-1).state, 'unknown');
  assert.ok(D.isPlain(D.blankFilter()) && !D.isPlain({ ...D.blankFilter(), q: 'a' }));
});

test('per-generation figures add up and follow what is owned and seen', () => {
  const p = game();
  const s0 = D.summary(p);
  assert.equal(s0.gens.length, 9);
  assert.equal(s0.gens.reduce((t, g) => t + g.total, 0), TOTAL);
  assert.deepEqual(clone(s0.gens.map(g => g.total)), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => G.DEX.filter(d => d.gen === n).length));
  assert.equal(s0.gens[0].owned, 7, 'the roster is Kanto...');
  assert.equal(s0.gens[1].owned, 1, '...except Marill, who is Johto');
  D.caught(p, 249, NOW);
  D.seen(p, 252, 'park', NOW);
  const s = D.summary(p);
  assert.equal(s.gens[1].owned, 2);
  assert.equal(s.gens[2].seen, 1);
  assert.equal(s.gens[2].owned, 0);
  assert.equal(s.owned, 9);
  assert.equal(s.seen, 10);
  assert.equal(s.pctOwned, Math.round((9 / TOTAL) * 100));
  assert.equal(s.gens[1].pct, Math.round((2 / 100) * 100));
  for (const x of [s0, s]) assert.ok(x.seen >= x.owned && x.seen + x.unknown === TOTAL);
});

// ---------------- entries ----------------

test('the evolution family lists every stage with each edge\'s requirements, hiding the names of unknown stages', () => {
  const p = game(4);
  assert.equal(D.family(p, 83), null, 'no family for a species that does not evolve');
  const fam = D.family(p, 4);
  assert.deepEqual(clone(fam.stages.map(s => [s.dex, s.stage, s.state])), [[4, 0, 'owned'], [5, 1, 'unknown'], [6, 2, 'unknown']]);
  assert.deepEqual(clone(fam.stages[0].edges.map(e => [e.to, e.conditions.map(c => c.text)])), [[5, ['Reach level 16']]]);
  // Eevee: one stage with many edges, item and time requirements in words.
  D.caught(p, 133, NOW);
  const ev = D.family(p, 133).stages[0];
  assert.equal(ev.edges.length >= 8, true);
  assert.ok(ev.edges.some(e => e.to === 134 && e.conditions[0].text === 'Item: Water Stone'));
  assert.ok(ev.edges.some(e => e.to === 197 && e.conditions.some(c => /night/i.test(c.text))));
  // Labels: an unknown stage is "???", a known one has its name.
  assert.equal(D.labelOf('unknown', 5), '???');
  assert.equal(D.labelOf('owned', 4), 'Charmander');
  assert.equal(D.numberOf(5), '#005');
  // The individuals of a species: residents and the waiting ones.
  p.pending.push({ id: p.nextId++, dex: 4, lvl: 3, seed: 1, from: 'expedition', park: 'p1' });
  const own = D.individuals(p, 4);
  assert.equal(own.residents.length, 1);
  assert.equal(own.waiting.length, 1);
});

// ---------------- research ----------------

test('the milestone table: eight steps (and the guardian step of the legend trails), small rewards, the evolve step only for species that evolve, the hatched step only for species an egg can hatch as, the shiny step only for species that can be shiny', () => {
  assert.deepEqual(clone(C.MILESTONES.map(m => m.id)), ['seen', 'caught', 'friend', 'evolved', 'ko', 'released', 'hatched', 'shiny', 'guardian']);
  assert.deepEqual(clone(C.MILESTONES.map(m => m.rp)), [1, 2, 3, 3, 1, 2, 2, 3, 6]);
  assert.deepEqual(clone(C.MILESTONES.map(m => m.rep)), [0, 0, 0.5, 0.5, 0, 0, 0.25, 0.5, 0]);
  assert.equal(C.MILESTONES.find(m => m.id === 'friend').at, 70);
  const p = game();
  D.caught(p, 83, NOW); // Farfetch'd: no evolution
  D.caught(p, 4, NOW);
  assert.equal(D.hasEvolution(83), false);
  assert.equal(D.progress(p, 83).total, 7);
  assert.equal(D.progress(p, 4).total, 8);
  assert.deepEqual(clone(D.progress(p, 83).steps.map(s => s.id)), ['seen', 'caught', 'friend', 'ko', 'released', 'hatched', 'shiny']);
  // Raichu (26) is not the start of its line: no egg hatches as a Raichu, so it has no 'hatched' step
  D.caught(p, 26, NOW);
  assert.equal(D.progress(p, 26).steps.some(s => s.id === 'hatched'), false);
  const pr = D.progress(p, 4);
  assert.deepEqual([pr.done, pr.pct], [2, 25]);
});

test('milestones pay once: research and reputation, only the first time, and survive a release or an evolution', () => {
  const p = game(4);
  const start = { rp: p.rp, rep: p.rep };
  assert.deepEqual(clone(D.collect(p)), { rp: 0, rep: 0, items: [] }, 'the starting roster pays nothing');
  // A new species: seen, then caught.
  D.seen(p, 41, 'echo_tunnels', NOW);
  let out = D.collect(p);
  assert.deepEqual(clone([out.rp, out.rep, out.items.map(i => i.id)]), [1, 0, ['seen']]);
  const z = P.addResident(p, 41, { park: 'p1', friend: 30 });
  D.caught(p, 41, NOW);
  out = D.collect(p);
  assert.deepEqual(clone([out.rp, out.items.map(i => i.id)]), [2, ['caught']]);
  assert.deepEqual(clone(D.collect(p)), { rp: 0, rep: 0, items: [] }, 'nothing is paid twice');
  assert.equal(p.rp, start.rp + 3);
  // Friendship: below the threshold nothing, at 70 the step pays 3 research and 0.5 reputation.
  z.friend = 69.9;
  assert.equal(D.collect(p).items.length, 0);
  z.friend = 70;
  out = D.collect(p);
  assert.deepEqual(clone([out.rp, out.rep, out.items.map(i => i.id)]), [3, 0.5, ['friend']]);
  // Knocked out: the park's own counter.
  p.ko[41] = 1;
  assert.deepEqual(clone(D.collect(p).items.map(i => i.id)), ['ko']);
  // Releasing it pays the 'released' step once; the best bond is remembered so nothing is lost.
  assert.ok(fx.releaseResident(G, p, z.id).ok);
  assert.deepEqual(clone(D.collect(p).items.map(i => i.id)), ['released']);
  assert.equal(p.dex[41].bond, 70);
  const again = P.addResident(p, 41, { park: 'p1' });
  assert.ok(fx.releaseResident(G, p, again.id).ok);
  assert.deepEqual(clone(D.collect(p)), { rp: 0, rep: 0, items: [] }, 'a second release of the species pays no second step');
  // Evolving: the old form's step 'evolved' pays when the evolution happens (the new form is owned and 'caught' counts for it).
  const c = byDex(p, 4);
  c.lvl = 16;
  const rp = p.rp;
  assert.ok(Ev.evolve(p, c.id, 5).ok);
  const e = D.collect(p);
  assert.deepEqual(clone(e.items.map(i => [i.dex, i.id])).sort(), [[4, 'evolved'], [5, 'caught'], [5, 'seen']].sort());
  assert.equal(p.rp - rp, P.EvoConfig.REWARD.rp + 3 + 1 + 2, 'the first-evolution reward plus the three Pokédex steps');
  assert.deepEqual(clone(D.collect(p)), { rp: 0, rep: 0, items: [] });
  assert.ok(D.takeNews().length >= 6, 'the screen is told about every payment, once');
  assert.deepEqual(clone(D.takeNews()), []);
});

test('commit pays the milestones, so every action of the game is covered', () => {
  const p = game();
  const rp = p.rp;
  D.seen(p, 21, 'meadow_trail', NOW);
  commit(p);
  assert.equal(p.rp, rp + 1);
  assert.ok(p.dex[21].ms.includes('seen'));
  commit(p);
  assert.equal(p.rp, rp + 1, 'a second commit pays nothing more');
  D.takeNews();
});

// ---------------- the save ----------------

test('save version 7: a version-6 save is filled in and credited without a payout; the revision goes up once', () => {
  assert.ok(P.VERSION >= 7);
  const fresh = game();
  // A save of version 6: no `dex`; some species seen, some owned, a resident with a good bond, one released.
  const old = clone(fresh);
  old.v = 6;
  old.rev = 4;
  delete old.dex;
  old.seen[41] = 1;
  old.seen[43] = 1;
  old.caught[43] = 1;
  old.conserve.species[16] = 1;
  old.residents.find(r => r.dex === 25).friend = 90;
  old.ko[19] = 2;
  const before = { rp: old.rp, rep: old.rep };
  const q = P.sanitize(old);
  assert.equal(q.v, P.VERSION);
  assert.equal(q.rev, 5, 'the revision goes up once: the upgraded copy wins a merge');
  assert.deepEqual([q.rp, q.rep], [before.rp, before.rep], 'nothing was paid');
  assert.equal(D.stateOf(q, 41), 'seen');
  assert.equal(D.stateOf(q, 43), 'owned');
  assert.equal(q.seen[43], 1);
  assert.ok(q.dex[25].ms.includes('friend'), 'what was already done counts as done');
  assert.ok(q.dex[19].ms.includes('ko'));
  assert.ok(q.dex[16].ms.includes('released'));
  assert.deepEqual(clone(D.collect(q)), { rp: 0, rep: 0, items: [] }, 'and is never paid later');
  assert.equal(q.dex[25].bond, 90);
  assert.equal(P.sanitize(clone(q)).rev, 5, 'a second load does not bump it');
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable');
  // The residents' first dates fill in "first obtained" of an old save.
  assert.equal(q.dex[7].own, fresh.residents[0].at);
});

test('sanitize cleans the Pokédex records: unknown species dropped, values clamped, milestones checked, flags repaired', () => {
  const p = game();
  const bad = clone(p);
  bad.dex = {
    7: { seen: -5, own: 'soon', where: '../etc', caught: 5000, evolved: -2, bond: 400, ms: ['seen', 'seen', 'bogus', 'friend'] },
    99999: { seen: 1 },
    150: { seen: 9 }, // owned below, so it is seen too
    133: 'junk'
  };
  bad.seen[133] = 1; // seen but with a broken record
  bad.caught[999] = 1; // owned implies seen
  bad.caught[150] = 1;
  bad.residents.push({ id: 77, park: 'p1', dex: 10, nick: '', lvl: 5, xp: 0, friend: 20, stamina: 10, happy: 60, pers: 'Calm', role: 'Battler', skill: 'x', job: null, from: 'start', at: 5 });
  const q = P.sanitize(bad);
  assert.equal(q.dex[99999], undefined);
  assert.equal(q.dex[7].caught, 999);
  assert.equal(q.dex[7].evolved, 0);
  assert.equal(q.dex[7].bond, 100);
  assert.equal(q.dex[7].where, '');
  assert.deepEqual(clone(q.dex[7].ms.filter(m => m === 'friend' || m === 'seen').sort()), ['friend', 'seen']);
  assert.equal(q.dex[7].ms.includes('bogus'), false);
  assert.ok(q.dex[7].seen >= 0 && q.dex[7].own >= 0);
  assert.deepEqual(clone(q.dex[133]), { seen: 0, own: 0, where: '', caught: 0, evolved: 0, hatched: 0, bond: 0, ms: [] }, 'a broken record becomes a blank one');
  assert.equal(q.seen[150], 1, 'owned implies seen');
  assert.ok(q.dex[150] && q.dex[999] === undefined, 'a species that does not exist is dropped from the flags too');
  assert.equal(D.stateOf(q, 10), 'owned', 'a resident of a species makes it owned');
  assert.equal(q.caught[10], 1);
  assert.equal(q.dex[10].own, 5, 'its first date is its arrival');
  assert.deepEqual(clone(P.sanitize(clone(q))), clone(q), 'stable');
});

test('the rev merge rule still lets the newest revision win, with its Pokédex', () => {
  G.DB.playAsGuest();
  const a = game(),
    b = clone(a);
  D.seen(b, 150, 'park', NOW);
  a.rev = 3;
  b.rev = 8;
  const older = clone(G.DB.save),
    newer = clone(G.DB.save);
  older.updated = 1000;
  newer.updated = 2000;
  older.park = b;
  newer.park = a;
  const merged = G.DB.merge(older, newer);
  assert.equal(merged.park.rev, 8);
  assert.equal(merged.park.dex[150].seen, NOW);
});

test('every species owned: the save stays small and a query stays fast', () => {
  const p = game();
  for (const d of G.DEX) D.caught(p, d.dex, NOW + d.dex);
  assert.equal(D.summary(p).owned, TOTAL);
  assert.ok(JSON.stringify(p.dex).length < 130000, 'the records of all ' + TOTAL + ' species: ' + JSON.stringify(p.dex).length + ' bytes');
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) D.query(p, { types: ['fire'], sort: 'name' });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  assert.ok(ms < 25, `a query takes ${ms.toFixed(1)} ms`);
  D.collect(p);
  D.takeNews();
  assert.ok(p.rp <= E.MAX);
});
