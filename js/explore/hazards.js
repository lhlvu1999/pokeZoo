/* ============ explore/hazards.js — terrain hazards and weather ============
 * Design doc 5.6.7. Hazard zones (poison marsh, lava edge, thorn patch, cold wind) are PASSABLE: they
 * cost energy and give a status, unless the member's type is spared. Weather is chosen once from the
 * seed (or passed in by the park) and never changes mid-run, except that a thunderstorm keeps
 * scheduling lightning from the run's own RNG, so a reload continues the same storm.
 */
G.Explore = G.Explore || {};
G.Explore.Hazards = (() => {
  const C = G.Explore.Config,
    Status = G.Explore.Status,
    R = G.Explore.Rng;
  const TS = C.TS;
  const spared = (m, list) => !!list && m.types.some((t) => list.includes(t));

  /** Hazard kind at a world position (or null). */
  function kindAt(sess, x, y) {
    const mp = sess.map,
      tx = Math.floor(x / TS),
      ty = Math.floor(y / TS);
    if (tx < 0 || ty < 0 || tx >= mp.w || ty >= mp.h) return null;
    const k = mp.haz[ty * mp.w + tx];
    return k ? mp.hazKinds[k - 1] : null;
  }

  /** Picks the weather of a run: the caller's (mapped from park ids) or a seeded pick for the biome. */
  function pickWeather(map, rules) {
    const B = C.BIOMES[map.biome];
    if (B.indoors) return "clear";
    const given = rules && rules.weather ? C.weatherFrom(rules.weather) : null;
    if (given) return given;
    return R.make(R.mix("weather", map.seed, map.biome)).weighted(B.weather);
  }

  const def = (sess) => C.WEATHER[sess.weather.id] || C.WEATHER.clear;
  const weatherNotice = (sess) => def(sess).notice || 1;
  const weatherVision = (sess) => def(sess).vision || 1;
  const weatherSpeed = (sess, m) =>
    def(sess).speed && !spared(m, def(sess).immune) ? def(sess).speed : 1;

  /** Terrain hazards: per member, so a mixed team can split up the risk. */
  function updateZones(sess, dt) {
    const n = sess.members.length;
    sess.hazSpeed = 1;
    if (sess.debug && sess.debug.noHazards) return; // debug hook: hazards deal no harm
    sess.members.forEach((m, i) => {
      m.inHaz = null;
      const k = kindAt(sess, m.x, m.y);
      if (!k) return;
      const h = C.HAZARDS[k];
      if (spared(m, h.immune)) return;
      m.inHaz = k;
      sess.spend((h.drain * dt) / n);
      const dur = h.applyDur || C.STATUS[h.apply].dur;
      if ((m.st[h.apply] || 0) < dur * 0.6) Status.give(m, h.apply, dur);
      // Soaked in the cold chills to the bone.
      if (Status.has(m, "soaked") && k === "cold_wind")
        Status.give(m, "slow", 8);
      if (i === sess.leaderIdx) sess.hazSpeed = h.speed;
    });
  }

  /** Weather effects. Sheltered at a camp (the tent) nobody gets wet. */
  function updateWeather(sess, dt) {
    const w = sess.weather,
      d = def(sess),
      n = sess.members.length;
    if (!d || w.id === "clear" || (sess.debug && sess.debug.noHazards)) return;
    for (const m of sess.members) {
      if (d.soak) {
        const sheltered = G.Explore.Camps.near(sess, m.x, m.y, 0.6);
        if (spared(m, ["water"]) || sheltered) m.wet = 0;
        else if ((m.wet += dt) >= d.soak) {
          m.wet = 0;
          Status.give(m, "soaked");
        }
        if (d.refresh && spared(m, d.refresh))
          sess.gain((d.refreshRate * dt) / n);
      }
      if (d.drain && !spared(m, d.immune)) sess.spend((d.drain * dt) / n);
    }
    if (d.strikeEvery) {
      if (!w.strike && (w.strikeT -= dt) <= 0) {
        const l = sess.leader(),
          a = sess.rng.range(0, 6.2832),
          dist = sess.rng.range(2, 5) * TS;
        w.strike = {
          x: l.x + Math.cos(a) * dist,
          y: l.y + Math.sin(a) * dist,
          t: d.warn,
        };
        w.strikeT = sess.rng.range(d.strikeEvery[0], d.strikeEvery[1]);
        sess.fx({
          t: "warn",
          x: w.strike.x,
          y: w.strike.y,
          r: d.strikeR * TS,
          life: d.warn,
        });
      }
      if (w.strike && (w.strike.t -= dt) <= 0) {
        const s = w.strike;
        w.strike = null;
        sess.fx({ t: "bolt", x: s.x, y: s.y });
        C.sound("lightning");
        let hit = false;
        for (const m of sess.members) {
          if (Math.hypot(m.x - s.x, m.y - s.y) > d.strikeR * TS) continue;
          if (spared(m, d.absorb)) {
            sess.gain(d.absorbGain);
            sess.say(
              `${sess.nameOf(m)} soaks up the lightning! +${d.absorbGain} energy.`,
              "good",
            );
          } else if (!spared(m, d.immune)) {
            hit = true;
            Status.give(m, "slow", 8);
          }
        }
        if (hit) {
          sess.spend(d.strikeEnergy);
          sess.say("Lightning strikes close by! The team is shaken.", "bad");
        }
      }
    }
  }

  return {
    kindAt,
    pickWeather,
    weatherNotice,
    weatherVision,
    weatherSpeed,
    updateZones,
    updateWeather,
    spared,
    def,
  };
})();
