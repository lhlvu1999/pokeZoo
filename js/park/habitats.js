/* ============ habitats.js — Pokemon Park: habitat health, species fit, buildings, upkeep ============
 * Section 3.1-3.2 of the design doc. Every park has a main habitat (its biome) with four
 * readable values:
 *   capacity  how many "size units" of residents it holds (Machop takes 2)
 *   comfort   biome + species fit + pond cleanliness + skills + weather - crowding
 *   food      berries in stock per resident (the larder is shared by all parks)
 *   safety    fence condition + skills - crowding
 * Everything here is a pure function of the park state (plus `advance`, which applies
 * one tick to ONE park). `health()` also returns the REASONS behind each value so the UI can
 * explain bonuses and penalties instead of showing opaque numbers.
 * Low health only reduces bonuses (happiness, income); it never harms a Pokémon. The same goes
 * for unpaid upkeep and for species that do not fit the biome: a penalty, never a ban on caring.
 *
 * A park is { id, biome, name, unlocked, seed, habitats, buildings, upkeep }; see park.js.
 */
G.Park = G.Park || {};
G.Park.Habitats = (() => {
  const S = () => G.Park.Species;
  const B = () => G.Park.Biomes;
  const D = () => G.Park.Decor; // the edit mode (decor.js): what placed objects add; absent in old test rigs
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** What the expansion steps a park has bought add together (size-config.js): space, land, duty, guests, decor, upkeep. */
  const grown = pk => G.Park.SizeConfig.at(pk.biome, pk.size);

  /** Biome-sized limits of a park's main habitat (see biomes.js); the duty slots already include the park's size (the space is added in health). */
  const defOf = pk => {
    const h = B().get(pk.biome).habitat,
      g = grown(pk);
    return g.duty ? Object.assign({}, h, { dutySlots: h.dutySlots + g.duty }) : h;
  };
  const biomeOf = pk => B().get(pk.biome);

  /**
   * Buildings (design doc 3.3, the small MVP subset). Each takes one land slot and works like a
   * permanent park skill: `fx` uses the same keys as the park skills (species-park.js). `art` is the id of its
   * pictures in assets/park/buildings (<art>.png built, <art>-construction.png for its plot while it is not built).
   */
  const FC = G.Park.FacilitiesConfig; // numbers of the last four buildings (facilities-config.js, loaded before this file)
  const BUILDINGS = {
    welcome: {
      art: 'welcome-center',
      name: 'Welcome Center',
      cost: 80,
      upkeep: 1,
      fx: { coins: 2 },
      text: 'Greets visitors: +2 coins per day (costs 1 coin a day to run).'
    },
    berry_garden: {
      art: 'berry-garden',
      name: 'Berry Garden',
      cost: 60,
      upkeep: 0,
      fx: { berries: 1 },
      text: 'A tended plot: +1 berry per day.'
    },
    care_center: {
      art: 'care-center',
      name: 'Care Center',
      cost: 120,
      upkeep: 1,
      fx: { rest: 0.5 },
      text: 'Every resident recovers +0.5 stamina per day (costs 1 coin a day to run).'
    },
    // The Nursery (design doc 7, nursery.js): one per park, from reputation rank 2. It holds eggs (slots grow with its level and the
    // park's size) and has no daily effect of its own. Its numbers (price, rank, levels, upkeep) are BreedingConfig.NURSERY.
    nursery: {
      art: 'nursery',
      name: 'Nursery',
      cost: 150,
      rank: 2,
      upkeep: 1,
      fx: {},
      text: 'Pair two friendly residents and raise their eggs (costs 1 coin a day to run; upgrades hold more eggs and hatch them faster).'
    },
    // The Research Lab (design doc 3.3 and 8.4, research.js): one per park, from reputation rank 3. It has no daily effect of its own: it is the
    // place where the account's research tree is bought, and its level (1..3) decides how deep. Its numbers are ResearchConfig.LAB.
    research_lab: {
      art: 'research-lab',
      name: 'Research Lab',
      cost: 240,
      rank: 3,
      upkeep: 1,
      fx: {},
      text: 'Study the park for permanent upgrades: the research tree (costs 1 coin a day to run; upgrades open its deeper tiers).'
    },
    // The four buildings of design doc 3.3 that were promised after the first five (facilities.js; their numbers: FacilitiesConfig). They sit last,
    // so the map plots of the first five (map.js PLOT_ANCHORS) never move.
    training_yard: {
      art: 'training-yard',
      name: FC.YARD.name,
      cost: FC.YARD.cost,
      rank: FC.YARD.rank,
      upkeep: FC.YARD.upkeep,
      fx: {},
      text: `Practice sessions for the residents of this park: ${FC.YARD.stamina} stamina for ${FC.YARD.xp} experience and ${FC.YARD.friend} friendship, ${FC.YARD.perDay} sessions a day, once a day each (costs ${FC.YARD.upkeep} coin a day to run).`
    },
    workshop: {
      art: 'workshop',
      name: FC.WORKSHOP.name,
      cost: FC.WORKSHOP.cost,
      rank: FC.WORKSHOP.rank,
      upkeep: FC.WORKSHOP.upkeep,
      fx: {},
      text: `Everything the Workshop crafts costs ${Math.round(FC.WORKSHOP.discount * 100)}% less in coins and berries, for the whole account (costs ${FC.WORKSHOP.upkeep} coin a day to run).`
    },
    conservation_office: {
      art: 'conservation-office',
      name: FC.OFFICE.name,
      cost: FC.OFFICE.cost,
      rank: FC.OFFICE.rank,
      upkeep: FC.OFFICE.upkeep,
      fx: {},
      text: `A release pays ${Math.round((FC.OFFICE.rpMul - 1) * 100)}% more research and the daily limit of release research is ${Math.round((FC.OFFICE.capMul - 1) * 100)}% higher, for the whole account (costs ${FC.OFFICE.upkeep} coin a day to run).`
    },
    trade_station: {
      art: 'trade-station',
      name: FC.STATION.name,
      cost: FC.STATION.cost,
      rank: FC.STATION.rank,
      upkeep: FC.STATION.upkeep,
      fx: {},
      text: `This park's visitor board holds ${FC.STATION.slots} more request and has ${FC.STATION.rerolls} more free reroll a day (it needs a Welcome Center here; costs ${FC.STATION.upkeep} coin a day to run).`
    }
  };
  const RES = () => G.Park.Research; // the research tree (research.js): small permanent bonuses, absent in old test rigs

  /** Fresh state of the main habitat: starts damaged and a bit dirty (design doc 10.2). */
  const initState = () => ({ clean: 35, fence: 0 });

  const sizeOf = r => (S().get(r.dex) || { size: 1 }).size;
  /** Residents living in a park. */
  const residentsOf = (p, pk) => p.residents.filter(r => r.park === pk.id);

  // ---------------- land: habitat and building slots ----------------

  /** Extra habitat zones built on the land (the main habitat is not one of them). */
  const zonesOf = pk => Object.keys(pk.habitats).filter(k => k !== pk.biome);
  /** Zones and buildings built on a park's land (what takes land besides the main habitat). */
  const things = pk => zonesOf(pk).length + pk.buildings.length;
  /**
   * Land slots: the main habitat takes 1 (0 under land policy C: land-policy.js), then every extra zone and every building 1. A bigger park
   * has more of them (the table of size-config.js plus what the policy adds at the last size step).
   */
  const land = pk => ({
    used: G.Park.LandPolicy.habitatCost() + things(pk),
    total: biomeOf(pk).land + grown(pk).land
  });
  /** Habitat types that count as "home" in this park: the biome itself and its extra zones. */
  const homeTypes = pk => [pk.biome, ...zonesOf(pk)];

  // ---------------- species fit ----------------

  const FIT_WEIGHT = { home: 1, fine: 0.4, away: -0.6 };

  /**
   * How well a species suits a park: 'home' (a preferred habitat is here), 'fine' (one of its
   * types likes this biome) or 'away' (neither: a comfort penalty, explained, and it counts as a
   * guest). → { level, text }
   */
  function fitOf(pk, dex, who) {
    const sp = S().get(dex),
      bio = biomeOf(pk);
    const name = who && who.nick ? who.nick : S().name(dex); // a resident's nickname when it has one (the text is about THAT Pokémon)
    const LG = G.Park.Legends; // a guardian is at home in the park of its own biome, whatever its types (legends.js): never a guest
    if (LG && LG.guardsBiome(dex, pk.biome)) return { level: 'home', text: `${name} guards this land and stays by its own choice.` };
    const homes = homeTypes(pk);
    if (sp.habitats.some(h => homes.includes(h))) return { level: 'home', text: `${name} feels at home here.` };
    const liked = S()
      .types(dex)
      .find(t => bio.likes.includes(t));
    if (liked)
      return {
        level: 'fine',
        text: `${name} is at ease: ${bio.name} suits ${liked}-types.`
      };
    const prefers = sp.habitats.map(h => (B().get(h) ? B().get(h).name : h)).join(' / ');
    return {
      level: 'away',
      text: `${name} prefers the ${prefers}; ${bio.name} is out of place for it (comfort penalty).`
    };
  }

  /** Guests of a park: residents that are out of place, and how many the biome tolerates moving in. */
  function guests(p, pk, ignoreId = 0) {
    const n = residentsOf(p, pk).filter(r => r.id !== ignoreId && fitOf(pk, r.dex).level === 'away').length;
    return { n, max: biomeOf(pk).guests + grown(pk).guests + (RES() ? RES().effect(p, 'guests') : 0) };
  }

  // ---------------- effects ----------------

  /** Residents on duty in a park (never more than its duty slots). */
  function onDuty(p, pk) {
    return residentsOf(p, pk)
      .filter(r => r.job === pk.biome)
      .slice(0, defOf(pk).dutySlots);
  }

  /** Sum of the fx of every on-duty resident's park skill and every building, plus who contributes what. */
  function effects(p, pk) {
    const fx = {
      clean: 0,
      berries: 0,
      comfort: 0,
      safety: 0,
      capacity: 0,
      coins: 0,
      rest: 0,
      discount: 0
    };
    const who = [];
    for (const r of onDuty(p, pk)) {
      const sk = S().skill(r.dex);
      if (!sk) continue;
      let jm = G.Park.Traits ? G.Park.Traits.jobMul(r) : 1; // green_thumb: its job gives a little more (traits.js)
      if (G.Park.Facilities) jm *= G.Park.Facilities.masteryEffect(r, 'jobMul'); // role mastery from the Training Yard (facilities.js)
      for (const k in sk.fx) fx[k] += sk.fx[k] * jm;
      who.push({
        name: r.nick || S().name(r.dex),
        skill: sk.name,
        text: sk.text,
        fx: sk.fx
      });
    }
    for (const id of pk.buildings) {
      const b = BUILDINGS[id];
      for (const k in b.fx) fx[k] += b.fx[k];
      who.push({ name: b.name, skill: 'Building', text: b.text, fx: b.fx });
    }
    return { fx, who };
  }

  // ---------------- upkeep ----------------

  /** Daily running cost of a park: the biome's base, a little more for every expansion step, its buildings and its decoration. */
  function upkeepOf(pk, p) {
    const base = biomeOf(pk).upkeep,
      size = grown(pk).upkeep;
    const dec = D() ? D().upkeepOf(pk) : { coins: 0, berries: 0 }; // lamps, heaters, feeders... (decor-config.js)
    const bld = id => (id === 'nursery' ? G.Park.Nursery.upkeepOf(pk) : id === 'research_lab' ? RES().labUpkeep(pk) : id === 'training_yard' && G.Park.Facilities ? G.Park.Facilities.yardUpkeep(pk) : BUILDINGS[id].upkeep);
    const cut = p && RES() ? RES().effect(p, 'upkeep') : 1; // research "energy savings": x0.9 (1 = no research)
    return {
      coins: Math.round((base.coins + size.coins + pk.buildings.reduce((t, id) => t + bld(id), 0) + dec.coins) * cut * 100) / 100,
      berries: Math.round((base.berries + size.berries + dec.berries) * cut * 100) / 100
    };
  }

  /** Upkeep status for the UI: 'ok' (paid), 'short' (could not be paid lately) or 'free'. */
  function upkeepState(pk, p) {
    const cost = upkeepOf(pk, p),
      short = pk.upkeep.short;
    return {
      cost,
      short,
      label: short > 0 ? 'Overdue' : cost.coins || cost.berries ? 'Paid' : 'Free'
    };
  }

  // ---------------- health ----------------

  const labelOf = v => (v < 35 ? 'Poor' : v < 55 ? 'Fair' : v < 75 ? 'Good' : 'Thriving');

  /**
   * The four values of a park's habitat plus the reasons behind them.
   * → { capacity:{used,max,over}, comfort, food, safety, overall, label, reasons:{comfort,food,safety},
   *     fx, who, fit:{home,fine,away,list}, weather, land, upkeep }
   */
  function health(p, pk) {
    const def = defOf(pk),
      st = pk.habitats[pk.biome],
      rs = residentsOf(p, pk),
      n = rs.length;
    const { fx, who } = effects(p, pk);
    const zoneCap = zonesOf(pk).reduce((t, z) => t + B().get(z).habitat.zone.capacity, 0);
    const used = rs.reduce((t, r) => t + sizeOf(r), 0);
    const dec = D() ? D().contribution(p, pk) : { comfort: 0, care: 0, safety: 0, space: 0, lines: { comfort: [], care: [], safety: [], space: [] } };
    const size = grown(pk);
    const rsp = RES() ? RES().effect(p, 'space') : 0; // research: space planning (+1 space; 0 without it)
    const max = def.capacity + size.space + (st.fence ? def.fenceCapacity : 0) + zoneCap + fx.capacity + dec.space + rsp;
    const over = Math.max(0, used - max);
    const fits = rs.map(r => Object.assign({ r }, fitOf(pk, r.dex, r)));
    const fit = { home: 0, fine: 0, away: 0, list: fits };
    for (const f of fits) fit[f.level]++;
    const weight = n ? fits.reduce((t, f) => t + FIT_WEIGHT[f.level], 0) / n : 1;
    const weather = B().weatherNow(pk.biome, pk.seed);
    // Research: climate control halves the comfort penalty of a bad weather (a bonus is left alone); with no research the weather is exactly as it was.
    const rcut = RES() ? RES().effect(p, 'weatherCut') : 0;
    // A guardian in the park (legends.js, "Guardian presence"): comfort and safety, and the bad weather weighs less (the larger relief of the two applies).
    const lg = G.Park.Legends ? G.Park.Legends.presence(p, pk) : null;
    const wcut = lg ? Math.max(rcut, lg.weatherCut) : rcut;
    const wComfort = wcut && weather.comfort < 0 ? Math.round(weather.comfort * (1 - wcut)) : weather.comfort;
    // Research: habitat enrichment gives a park that has comfort decoration a little more comfort.
    const rdec = RES() && dec.comfort > 0 ? RES().effect(p, 'comfortDecor') : 0;
    const short = pk.upkeep.short;
    const reasons = { comfort: [], food: [], safety: [], space: [] };
    const why = (stat, v, text) => {
      if (v) reasons[stat].push({ v, text });
    };

    // Comfort
    const fitPts = n ? Math.round(20 * (0.55 + 0.45 * weight)) : 20;
    const cleanPts = Math.round(0.25 * st.clean);
    const dueGlum = -Math.min(15, 3 * short);
    why('comfort', def.comfort, def.comfortText);
    why('comfort', fitPts, `Species fit (${fit.home} at home, ${fit.fine} at ease, ${fit.away} out of place)`);
    why('comfort', cleanPts, `Pond cleanliness ${Math.round(st.clean)}%`);
    why('comfort', fx.comfort, 'Park skills');
    for (const l of dec.lines.comfort) why('comfort', l.v, 'Decoration: ' + l.text);
    why('comfort', wComfort, `Weather: ${weather.name}${wComfort !== weather.comfort ? (lg && lg.weatherCut >= rcut ? ' (guardian presence)' : ' (research: climate control)') : ''}`);
    why('comfort', lg ? lg.comfort : 0, 'Guardian presence');
    why('comfort', rdec, 'Research: habitat enrichment');
    why('comfort', dueGlum, 'Upkeep overdue: the park looks neglected');
    why('comfort', -12 * over, `Crowding (${over} over capacity)`);
    const comfort = Math.round(clamp(def.comfort + fitPts + cleanPts + fx.comfort + dec.comfort + rdec + wComfort + (lg ? lg.comfort : 0) + dueGlum - 12 * over, 0, 100));

    // Food: 4 berries per resident is a full larder. The larder is shared by every park.
    const total = Math.max(1, p.residents.length);
    const larder = clamp(Math.round((p.berries / total) * 25), 0, 100);
    why('food', larder, `${Math.floor(p.berries)} berries for ${p.residents.length} residents in all parks`);
    for (const l of dec.lines.care) why('food', l.v, 'Decoration: ' + l.text);
    const food = Math.round(clamp(larder + dec.care, 0, 100));

    // Safety
    const fencePts = st.fence ? def.fenceSafety : 0;
    why('safety', def.safety, def.safetyText);
    why('safety', fencePts, 'Fence repaired');
    if (!st.fence)
      reasons.safety.push({
        v: 0,
        text: `Fence damaged (repair for +${def.fenceSafety})`
      });
    why('safety', fx.safety, 'Park skills');
    for (const l of dec.lines.safety) why('safety', l.v, 'Decoration: ' + l.text);
    why('safety', lg ? lg.safety : 0, 'Guardian presence');
    why('safety', -12 * over, `Crowding (${over} over capacity)`);
    const safety = Math.round(clamp(def.safety + fencePts + fx.safety + dec.safety + (lg ? lg.safety : 0) - 12 * over, 0, 100));

    // Space: what the capacity is made of (the "Why these values?" list of the park popup)
    why('space', def.capacity, `The ${def.name} itself`);
    why('space', size.space, `Park size ${size.step}/${size.max}: ${size.step} expansion${size.step === 1 ? '' : 's'} bought`);
    why('space', st.fence ? def.fenceCapacity : 0, 'Fence repaired');
    if (!st.fence) reasons.space.push({ v: 0, text: `Fence damaged (repair for +${def.fenceCapacity})` });
    why('space', zoneCap, 'Extra habitat zones');
    why('space', fx.capacity, 'Park skills');
    why('space', dec.space, 'Decoration: shelters, nests, generators');
    why('space', rsp, 'Research: space planning');

    const overall = Math.round((comfort + food + safety) / 3);
    return {
      capacity: { used, max, over },
      comfort,
      food,
      safety,
      overall,
      label: labelOf(overall),
      reasons,
      decor: dec, // what the placed objects add (decor.js), with a line per top contributor
      fx,
      who,
      fit,
      weather,
      land: land(pk),
      upkeep: upkeepState(pk, p)
    };
  }

  /**
   * Applies one tick to a park: pond cleanliness drifts down (workers push it up), berries grow
   * and are eaten, visitors leave coins, and the daily upkeep is paid from the shared balances.
   *
   * `offline` marks the catch-up after being away. There an unpayable upkeep never counts against
   * the player: the park simply pauses for that day (no income, no penalty). Online, unpaid upkeep
   * halves the visitors' tips and lowers comfort a little (see health) until it is paid again.
   * Returns what changed for the UI: { berries, coins, upkeep:{coins,berries}, paid, paused }.
   */
  function advance(p, pk, o = {}) {
    const st = pk.habitats[pk.biome],
      def = defOf(pk),
      n = residentsOf(p, pk).length;
    const h = o.h || health(p, pk);
    const E = G.Park.Economy;
    const cost = upkeepOf(pk, p);
    const berries = def.forage + h.fx.berries - def.eats * n;
    let tips = E.incomePerTick(h.overall, h.fx.coins, n);
    const flow = RES() ? RES().effect(p, 'jobCoins') : 1; // research: visitor flow (x1.1 park income; 1 = no research)
    if (flow !== 1) tips = Math.round(tips * flow * 100) / 100;
    // Can the day's income and berries cover the running costs?
    const canPay = p.coins + tips >= cost.coins && p.berries + Math.max(berries, -p.berries) >= cost.berries;
    if (!canPay && o.offline)
      return {
        berries: 0,
        coins: 0,
        upkeep: { coins: 0, berries: 0 },
        paid: false,
        paused: true
      };

    st.clean = clamp(st.clean - 3 - 0.2 * n + h.fx.clean, 0, 100);
    E.add(p, 'berries', Math.max(berries, -p.berries));
    const coins = canPay ? tips : Math.floor(tips / 2);
    E.add(p, 'coins', coins);
    if (canPay) {
      E.add(p, 'coins', -cost.coins);
      E.add(p, 'berries', -cost.berries);
      pk.upkeep.short = 0;
    } else pk.upkeep.short = Math.min(10, pk.upkeep.short + 1);
    if (h.overall >= 75 && n > 0) E.add(p, 'rep', E.REP.thriving);
    return {
      berries,
      coins,
      upkeep: canPay ? cost : { coins: 0, berries: 0 },
      paid: canPay,
      paused: false
    };
  }

  // ---------------- actions ----------------

  /** Puts a resident on duty in its own park (or off duty). → { ok, why? } */
  function setDuty(p, resId, on) {
    const r = p.residents.find(x => x.id === resId);
    if (!r) return { ok: false, why: 'No such resident.' };
    if (r.legend && on) return { ok: false, why: 'A guardian does not work: its presence is enough.' };
    if (!on) {
      r.job = null;
      return { ok: true };
    }
    const pk = p.parks.find(x => x.id === r.park);
    if (!pk) return { ok: false, why: 'This Pokémon has no park.' };
    if (!S().skill(r.dex)) return { ok: false, why: 'This Pokémon has no park skill yet.' };
    if (r.job === pk.biome) return { ok: true };
    if (onDuty(p, pk).length >= defOf(pk).dutySlots) return { ok: false, why: 'All duty slots are taken.' };
    r.job = pk.biome;
    return { ok: true };
  }

  /** Repairs the fence (once), paying with coins; "Heavy Lifting" workers lower the price. */
  function repair(p, pk) {
    const st = pk.habitats[pk.biome];
    if (st.fence) return { ok: false, why: 'The fence is already repaired.' };
    const cost = G.Park.Economy.repairCost(effects(p, pk).fx.discount);
    if (!G.Park.Economy.can(p, cost)) return { ok: false, why: `You need ${cost} coins.` };
    G.Park.Economy.add(p, 'coins', -cost);
    st.fence = 1;
    return { ok: true, cost };
  }

  /** Can this building be built here? → { ok, why?, cost } (the UI shows `why` next to the disabled button) */
  function canBuild(p, pk, id) {
    const b = BUILDINGS[id];
    if (!b) return { ok: false, why: 'Unknown building.' };
    if (pk.buildings.includes(id)) return { ok: false, why: `The ${b.name} is already built here.` };
    if (b.rank && G.Park.Economy.rank(p.rep) < b.rank) return { ok: false, why: `Needs reputation rank ${b.rank} (${G.Park.Economy.rankName(b.rank)}); you are ${G.Park.Economy.rankOf(p.rep)}.` };
    const l = land(pk);
    if (l.used >= l.total) return { ok: false, why: `${pk.name} has no free land (${l.used}/${l.total} slots used).` };
    const cost = buildCost(p, id);
    if (!G.Park.Economy.can(p, cost)) return { ok: false, why: `You need ${cost} coins.` };
    return { ok: true, cost };
  }

  /** What a building costs this player: its price, less the research "construction crew" (the plain price without it). */
  function buildCost(p, id) {
    const b = BUILDINGS[id];
    return b ? (RES() ? RES().scale(p, 'build', b.cost) : b.cost) : 0;
  }

  /** Builds a building on a free land slot (one of each kind per park). → { ok, why?, cost } */
  function build(p, pk, id) {
    const c = canBuild(p, pk, id);
    if (!c.ok) return c;
    G.Park.Economy.add(p, 'coins', -c.cost);
    pk.buildings.push(id);
    if (id === 'nursery') pk.nursery = 1; // level 1 (nursery.js)
    if (id === 'research_lab') pk.lab = 1; // level 1 (research.js)
    if (id === 'training_yard') pk.yardLv = 1; // level 1 (facilities.js)
    return c;
  }

  /** Can this habitat type be added as an extra zone? The biome decides which types it allows. */
  function canAddZone(p, pk, type) {
    const bio = biomeOf(pk),
      zb = B().get(type);
    if (!zb || !bio.zones.includes(type)) return { ok: false, why: `The ${bio.name} cannot host a ${zb ? zb.name : 'that'} zone.` };
    if (pk.habitats[type]) return { ok: false, why: `${pk.name} already has a ${zb.name} zone.` };
    const l = land(pk);
    if (l.used >= l.total) return { ok: false, why: `${pk.name} has no free land (${l.used}/${l.total} slots used).` };
    const cost = zb.habitat.zone.cost;
    if (!G.Park.Economy.can(p, cost)) return { ok: false, why: `You need ${cost} coins.` };
    return { ok: true, cost };
  }

  /** Adds an extra habitat zone (a Forest grove in a Meadow park...) on a free land slot. */
  function addZone(p, pk, type) {
    const c = canAddZone(p, pk, type);
    if (!c.ok) return c;
    G.Park.Economy.add(p, 'coins', -c.cost);
    pk.habitats[type] = { zone: 1 };
    return c;
  }

  return {
    BUILDINGS,
    initState,
    defOf,
    biomeOf,
    residentsOf,
    zonesOf,
    grown,
    things,
    land,
    homeTypes,
    fitOf,
    guests,
    onDuty,
    effects,
    upkeepOf,
    upkeepState,
    health,
    advance,
    setDuty,
    repair,
    canBuild,
    buildCost,
    build,
    canAddZone,
    addZone,
    sizeOf,
    labelOf
  };
})();
