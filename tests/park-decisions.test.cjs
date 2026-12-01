// The product decisions the owner locked on 2026-11-30 ("defaults", design doc 22.5, docs/park-product-decisions.md). A value that moves here moves
// on purpose: change the number, this test and the doc together.
//   node --test tests/park-decisions.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./park-fixtures.cjs');

const G = fx.boot();
const P = G.Park;
const clone = o => JSON.parse(JSON.stringify(o));

test('LOCKED: research prices are the authored base times RP_MUL = 9 (the whole tree 2,268 research and 1,560 coins; the first tier 1 node 54)', () => {
  const RC = P.ResearchConfig;
  assert.equal(RC.RP_MUL, 9);
  assert.equal(RC.TOTAL.rp, 2268);
  assert.equal(RC.TOTAL.coins, 1560);
  assert.equal(RC.NODES.find(n => n.tier === 1).price.rp, 54);
  assert.deepEqual(
    clone(RC.LAB.levels.slice(2).map(l => l.up.rp)),
    [135, 315],
    'the Lab upgrades are 15 and 35 times 9'
  );
});

test('LOCKED: ten parks, one per biome, priced 0, 200, 500, 1,000, 1,500, 2,200, 3,000, 4,000, 5,200, 6,500 coins; slots 5 to 10 ask 1.5k to 6.5k', () => {
  const E = P.Economy;
  assert.equal(E.MAX_PARKS, 10);
  assert.equal(P.Biomes.LIST.length, 10);
  assert.deepEqual(clone(E.PARK_UNLOCKS.map(u => u.cost)), [0, 200, 500, 1000, 1500, 2200, 3000, 4000, 5200, 6500]);
  assert.deepEqual(clone(E.PARK_UNLOCKS.map(u => u.rank)), [1, 2, 3, 4, 4, 4, 5, 5, 5, 5]);
  assert.deepEqual(
    clone(E.PARK_UNLOCKS.slice(4).map(u => u.cost)),
    [1500, 2200, 3000, 4000, 5200, 6500]
  );
  assert.deepEqual(
    clone(Object.fromEntries(Object.entries(E.BIOME_UNLOCKS).map(([k, v]) => [k, v.fee]))),
    { meadow: 0, forest: 0, lake: 0, cave: 0, power: 150, cold: 150, swamp: 250, highland: 250, coast: 250, desert: 250 }
  );
});

test('LOCKED: the legend guardians are the current table (ten legends at rank 4, five mythicals at rank 5)', () => {
  const T = P.LegendsConfig.TRAILS;
  assert.equal(T.length, 15);
  assert.equal(T.filter(t => t.tier === 'legend').length, 10);
  assert.equal(T.filter(t => t.tier === 'mythical').length, 5);
  assert.ok(T.every(t => t.rank === (t.tier === 'legend' ? 4 : 5)));
  assert.equal(
    T.map(t => `${t.biome}:${t.dex}`).join(' '),
    'meadow:492 meadow:151 forest:640 forest:251 lake:245 lake:490 cave:377 cave:719 power:145 power:807 cold:144 swamp:481 highland:645 coast:249 desert:244'
  );
});

test('OFFLINE (2026-12-01, F-OFF): a break pays at most 20 park days of 30 seconds, 10 minutes; the rest is paused, nothing is punished', () => {
  assert.equal(P.MAX_CATCHUP, 20);
  assert.equal(P.TICK_MS, 30000);
  assert.equal((P.MAX_CATCHUP * P.TICK_MS) / 60000, 10);
});

test('GOALS (2026-12-01, F-DAILY and F-CAL): small on purpose: a day pays at most 90 coins and 8 research, a week at most 190 coins, 13 research and 1 reputation, an event at most 100 coins, 6 research and half a reputation', () => {
  const GC = P.GoalsConfig;
  assert.deepEqual(clone(GC.PICK), { daily: 3, weekly: 2 });
  assert.deepEqual(clone(GC.DAILY_MAX), { coins: 90, rp: 8, rep: 0 });
  assert.deepEqual(clone(GC.WEEKLY_MAX), { coins: 190, rp: 13, rep: 1 });
  assert.deepEqual(clone(GC.EVENT_MAX), { coins: 100, rp: 6, rep: 0.5 });
  // a whole week at its best (seven days, both weeklies): under an hour and a half of the park's own income (480 to 830 coins and about 65 research an hour)
  const coins = 7 * GC.DAILY_MAX.coins + GC.WEEKLY_MAX.coins,
    rp = 7 * GC.DAILY_MAX.rp + GC.WEEKLY_MAX.rp;
  assert.ok(coins <= 830 && rp <= 70 && GC.WEEKLY_MAX.rep <= 1, `a week pays ${coins} coins, ${rp} research`);
  // the whole design can only pay as much reputation as one point a week (the daily reputation limit of the visitor requests is 3 a day)
  assert.ok(GC.WEEKLY_MAX.rep + 0 < P.RequestsConfig.REP_DAILY_CAP);
});

test('MASTERY and YARD LEVELS (2026-12-01, F-MAST and F-BLD): tiers at 3, 8 and 20 sessions, cooldowns at most 10% shorter, a park job at most 15% better; a Yard of level 3 hosts 5 sessions a day', () => {
  const FC = P.FacilitiesConfig;
  assert.deepEqual(clone(FC.MASTERY.tiers.map(t => t.at)), [3, 8, 20]);
  assert.deepEqual(clone(FC.MASTERY.tiers.map(t => t.name)), ['Apprentice', 'Skilled', 'Master']);
  assert.deepEqual(clone(FC.MASTERY.cdMul), [0.97, 0.94, 0.9]);
  assert.deepEqual(clone(FC.MASTERY.jobMul), [1.05, 1.1, 1.15]);
  assert.deepEqual(clone(FC.YARD.levels.slice(1).map(l => l.perDay)), [3, 4, 5]);
  assert.deepEqual(clone(FC.YARD.levels.slice(2).map(l => l.up)), [{ rank: 3, coins: 240, rp: 40 }, { rank: 4, coins: 480, rp: 90 }]);
  assert.equal(FC.YARD.MAX_LEVEL, 3);
});

test('RARE LEADS (2026-12-01, F-RARE): rank 4, two paid trips a day, 6 research and half a reputation each (12 research and 1 reputation a day at most)', () => {
  const L = P.GoalsConfig.LEAD;
  assert.deepEqual(clone(L), { minRank: 4, perDay: 2, rp: 6, rep: 0.5, clue: 1 });
  assert.ok(L.perDay * L.rp <= 12 && L.perDay * L.rep <= 1);
});

test('PROJECTS (2026-12-01, F-R5): rank 5, three projects of three stages, 39,500 coins and 2,070 research in all, prestige only (half a reputation a stage, one more when finished)', () => {
  const PC = P.ProjectsConfig;
  assert.equal(PC.RANK, 5);
  assert.deepEqual(clone(PC.PROJECTS.map(x => x.stages.map(s => [s.coins, s.rp]))), [
    [[2500, 120], [4000, 200], [6000, 320]],
    [[1500, 250], [2500, 400], [3500, 600]],
    [[4000, 40], [6500, 60], [9000, 80]]
  ]);
  assert.deepEqual(clone(PC.TOTAL), { coins: 39500, rp: 2070 });
  assert.deepEqual(clone(PC.REWARD), { stage: { rep: 0.5 }, done: { rep: 1 } });
});

test('PACK LEADERS and TIME OF DAY (2026-12-01, F-GRP and F-TOD): four leader species with two followers each; a pack costs the catch odds 4 points a follower; the time of day is a look and nothing else', () => {
  const GR = G.Explore.Config.GROUPS;
  assert.deepEqual(clone(Object.fromEntries(Object.entries(GR).map(([k, v]) => [k, [v.follow, v.n]]))), { 22: [21, 2], 57: [56, 2], 229: [228, 2], 625: [624, 2] });
  assert.deepEqual(clone(P.CatchConfig.GROUP), { odds: 0.04 });
  assert.deepEqual(clone(P.WildConfig.NIGHT), { from: 20, to: 6 });
  assert.deepEqual(clone(P.WildConfig.DUSK), { from: 18 });
  assert.deepEqual(Object.keys(G.Explore.Config.TOD), ['day', 'dusk', 'night']);
});

test('LOCKED: land policy B ships (one more land slot at the last size step where five buildings do not fit)', () => {
  assert.equal(P.LandPolicy.ACTIVE, 'B');
  assert.equal(P.LandPolicy.active, 'B');
});

test('LOCKED: a companion is invited once per species, ever (no re-invite window; the permanent record is pinned by link-rules.test.cjs)', () => {
  const C = G.LinkConfig;
  assert.ok(!('REINVITE' in C) && !('reinviteDays' in C.COMPANION), 'no re-invite setting exists');
  assert.equal(C.COMPANION.noLegendary, true);
});
