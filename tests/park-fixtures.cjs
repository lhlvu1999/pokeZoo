// Shared helpers of the park tests: boots the shared core, the park rules, the real-time expedition module
// and its park host in a vm (no DOM), and builds expedition records, catch scenes and walk results.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

const FILES = [
  'js/core/util.js',
  'js/data/pokedex.js',
  'js/data/evolutions.js',
  'js/data/evolution-rules.js',
  'js/data/breeding.js',
  'js/data/sprites-meta.js',
  'js/core/firebase-config.js',
  'js/core/db.js',
  'js/link/link-config.js',
  'js/link/link.js',
  'js/core/sprites.js',
  'js/data/types.js',
  'js/data/starters.js',
  'js/world/tiles.js',
  'js/park/evolution-config.js',
  'js/park/species-park.js',
  'js/park/breeding-config.js',
  'js/park/breeding.js',
  'js/park/traits.js',
  'js/park/bond-config.js',
  'js/park/dialogue-config.js',
  'js/park/dialogue.js',
  'js/park/partner.js',
  'js/park/talk.js',
  'js/park/bubbles.js',
  ...['config', 'hazard-art', 'rng', 'mapgen', 'status', 'traversal', 'supplies', 'hazards', 'camps', 'abilities', 'team', 'wild', 'objectives', 'session'].map(f => `js/explore/${f}.js`),
  'js/park/biomes.js',
  'js/park/land-policy.js',
  'js/park/size-config.js',
  'js/park/facilities-config.js',
  'js/park/economy.js',
  'js/park/research-config.js',
  'js/park/research.js',
  'js/park/balls.js',
  'js/park/bag-config.js',
  'js/park/bag.js',
  'js/park/catch-config.js',
  'js/park/wild-config.js',
  'js/park/shiny-config.js',
  'js/park/shiny.js',
  'js/park/shiny-fx.js',
  'js/park/wild.js',
  'js/park/decor-config.js',
  'js/park/legends-config.js',
  'js/park/staff-config.js',
  'js/park/staff.js',
  'js/park/seasons-config.js',
  'js/park/seasons.js',
  'js/park/clock.js',
  'js/park/goals-config.js',
  'js/park/goals.js',
  'js/park/projects-config.js',
  'js/park/projects.js',
  'js/park/trainer-config.js',
  'js/park/signing.js',
  'js/park/trainer.js',
  'js/park/published.js',
  'js/park/art-reduce.js',
  'js/park/art.js',
  'js/park/art-ui.js',
  'js/park/building-art.js',
  'js/park/egg-art.js',
  'js/park/habitats.js',
  'js/park/milestones-config.js',
  'js/park/milestones.js',
  'js/park/facilities.js',
  'js/park/map.js',
  'js/park/view.js',
  'js/park/decor-art.js',
  'js/park/decor.js',
  'js/park/park.js',
  'js/park/storage.js',
  'js/park/nursery.js',
  'js/park/requests-config.js',
  'js/park/requests.js',
  'js/park/legends.js',
  'js/park/guide.js',
  'js/park/evolution.js',
  'js/park/dex-config.js',
  'js/park/dex.js',
  'js/link/link-park.js',
  'js/park/catch.js',
  'js/park/catch-help.js',
  'js/park/expedition.js',
  'js/park/explore-host.js'
];

/** The dev-mode scripts (js/park/dev*.js): loaded only by boot({ dev: true }), with `?dev` in the address. */
const DEV_FILES = ['js/park/dev-data.js', 'js/park/dev.js', 'js/park/dev-lab.js', 'js/park/dev-nursery.js', 'js/park/dev-link.js', 'js/park/dev-shiny.js', 'js/park/dev-requests.js', 'js/park/dev-research.js', 'js/park/dev-legends.js', 'js/park/dev-bond.js', 'js/park/dev-staff-events.js'];

/**
 * Loads everything in a fresh context and returns its G. `o.dev` also loads the dev scripts with `?dev` (or `o.search`) in the
 * address; `o.store` is a plain object used as the localStorage (a test can look at what was written); `o.ctx` returns the context.
 */
function boot(o = {}) {
  const store = o.store || {};
  const ctx = {
    console,
    Math,
    Date,
    // WebCrypto for the signed codes (signing.js); o.noCrypto leaves the page without it, as an old browser is
    ...(o.noCrypto ? {} : { crypto: require('node:crypto').webcrypto }),
    TextEncoder,
    TextDecoder,
    navigator: { language: 'en-US', onLine: true },
    location: { protocol: 'file:', hostname: '', search: o.search != null ? o.search : o.dev ? '?dev' : '' },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: k => {
        delete store[k];
      },
      key: i => Object.keys(store)[i],
      get length() {
        return Object.keys(store).length;
      }
    }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = o.dev ? FILES.concat(DEV_FILES.filter(f => fs.existsSync(path.join(root, f)))) : FILES;
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  if (o.ctx) o.ctx.value = ctx;
  return vm.runInContext('G', ctx);
}

const clone = o => JSON.parse(JSON.stringify(o));

/**
 * What the walk would announce for the wild Pokémon `i` of the region of `exp` (a payload shaped like
 * G.Explore onEncounter's), with every approach open unless `o.closed` lists ids.
 */
function payload(G, exp, i = 0, o = {}) {
  const pool = G.Park.Biomes.REGIONS[exp.region].pool;
  const e = pool[i % pool.length];
  const ids = ['observe', 'offer', 'calm', 'battle', 'back'];
  return {
    wildId: i,
    dex: e.dex,
    name: G.DEX_BY[e.dex].name,
    temperament: o.temperament || e.temper,
    rare: false,
    ambushed: !!o.ambushed,
    approachOptions: ids.map(id => ({ id, label: id, hint: '', ok: !(o.closed || []).includes(id), why: (o.closed || []).includes(id) ? 'closed by test' : '', recommended: id === 'observe' })),
    position: { x: 0, y: 0, tx: 0, ty: 0 },
    modifiers: Object.assign({ calmed: false, trust: 0, clues: 0, weather: 'clear', charmer: true, scout: true }, o.modifiers)
  };
}

/** Departs from `parkId` with `team` and opens the catch scene of wild Pokémon `i` (seeded). → the park state */
function scene(G, p, team, parkId, seed, i = 0, o = {}) {
  const r = G.Park.Expedition.start(p, team, parkId, seed);
  if (!r.ok) throw new Error(r.why);
  const exp = p.expedition;
  exp.enc = G.Park.Catch.createFrom(
    exp,
    payload(G, exp, i, o),
    o.bag || { berries: exp.pack.berries, balls: exp.pack.balls },
    exp.team.map(id => ({ id, stamina: G.Park.find(p, id).stamina }))
  );
  return p;
}

/** A walk result shaped like G.Explore's onFinish, with `o` overriding any part. Stamina defaults to "nothing spent". */
function result(G, p, o = {}) {
  const exp = p.expedition;
  const team = exp.team.map(id => {
    const r = G.Park.find(p, id);
    const left = o.staminaLeft && o.staminaLeft[id] != null ? o.staminaLeft[id] : r.stamina;
    return { id, dex: r.dex, staminaStart: r.stamina, staminaLeft: left, staminaCost: Math.max(0, r.stamina - left), status: [] };
  });
  return Object.assign(
    {
      outcome: 'returned',
      trailComplete: true,
      resources: Object.assign({ berries: 0, herbs: 0, ore: 0, wood: 0, coins: 0, balls: 0, rp: 0 }, o.resources),
      team,
      suppliesUsed: Object.assign({ berries: 0, balls: 0, medicine: 0, bait: 0, tools: 0 }, o.suppliesUsed),
      suppliesLeft: {},
      clues: {},
      sightings: [],
      caught: [],
      rescued: [],
      gathered: [],
      objectives: { haul: false, sighting: false, landmark: false, rescue: false },
      reputation: 0,
      summary: ['Test trip.'],
      seed: exp.seed,
      biome: 'meadow',
      region: exp.region,
      timeSec: 120,
      stats: { dist: 40, gathers: 2, cleared: 1, rests: 0, encounters: 1 }
    },
    Object.fromEntries(Object.entries(o).filter(([k]) => !['resources', 'suppliesUsed', 'staminaLeft'].includes(k)))
  );
}

/**
 * Pokémon are released from Storage only: these send a resident (or a waiting newcomer) there and release it from there, so a test
 * that is about the reward or the log can stay about that. → the release result (or the store result when that already refused).
 */
function releaseResident(G, p, resId, o) {
  const s = G.Park.Storage.store(p, resId, o && o.now);
  return s.ok ? G.Park.Storage.release(p, s.id, o) : s;
}
function releasePending(G, p, pendingId, o) {
  const s = G.Park.Storage.storePending(p, pendingId, o && o.now);
  return s.ok ? G.Park.Storage.release(p, s.id, o) : s;
}

module.exports = { boot, clone, payload, scene, result, releaseResident, releasePending, root };
