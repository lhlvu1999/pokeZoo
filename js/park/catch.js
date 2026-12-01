/* ============ catch.js — Pokemon Park: catch confidence and wild encounters ============
 * Section 5.4 of the design doc. A wild Pokémon can be won two ways and BOTH end in the
 * same readable "catch confidence" (Low / Fair / Good / Excellent + the factors behind it):
 *
 *   peaceful   Observe, Offer a berry, Calm (needs a Charmer), then Befriend.
 *              Trust builds up; timid Pokémon love it, aggressive ones lose patience.
 *   battle     A light turn-based fight: each turn one team member uses one of its two
 *              skills (type chart applies), the wild one hits back at a teammate's stamina,
 *              and when it is weakened a Poké Ball is thrown. Timid ones get spooked by hits.
 *              The ball is chosen by tier (balls.js): a better ball multiplies the odds, and the odds list it as a factor.
 *   knock out  The way out of a fight that cannot be won with a ball (no balls left, or it is nearly beaten):
 *              the wild Pokémon faints, recovers and runs off, the team is paid a little (research, berries, experience:
 *              catch-config.js KO, less each time for the same species) and there is NO catch. The walk is told 'left'.
 *
 * It is the encounter scene of the real-time expedition (js/explore/): the walk meets a wild Pokémon,
 * explore-host.js builds the scene with createFrom() from the walk's encounter payload and the UI shows it
 * over the map. The scene lives in `exp.enc` (exp = the park's expedition record) and is SELF-CONTAINED:
 *   bag  the berries and Poké Balls (per tier) packed for the trip (the park's stock is only charged when the trip ends)
 *   sta  each member's stamina inside the scene (the walk owns the real one; the cost goes back to it)
 *   temper / ambushed / calmed / trust / clues   what the walk knew when the Pokémon was met
 * Every roll is seeded from the encounter's own seed + a counter that is saved with the encounter
 * (turns, attempts, balls), so closing the page and coming back can never re-roll an outcome.
 * Functions mutate the encounter and return { ok, msg, events, over }: `events` are what the
 * UI animates (Attack / Hurt sprite sheets), `over` is set when the encounter has ended.
 */
G.Park = G.Park || {};
G.Park.Catch = (() => {
  const S = () => G.Park.Species;
  const P = () => G.Park;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const B = () => G.Park.Balls;
  const CC = () => G.Park.CatchConfig;
  const PATIENCE = { timid: 4, aggressive: 3, curious: 4, calm: 4 };

  /** "Low / Fair / Good / Excellent" for a 0..1 confidence (catch-config.js ODDS). */
  const labelOf = (v) => CC().ODDS.steps.find(([below]) => v < below)[1];

  /** A member's stamina inside the scene (the walk owns the real one; tests may run a bare scene without `sta`). */
  const staOf = (exp, r) => (exp.enc.sta ? exp.enc.sta[r.id] : r.stamina);
  const setSta = (exp, r, v) => {
    const n = Math.max(0, Math.round(v * 100) / 100);
    if (exp.enc.sta) exp.enc.sta[r.id] = n;
    else r.stamina = n;
  };
  const alive = (p, exp) =>
    exp.team
      .map((id) => P().find(p, id))
      .filter((r) => r && staOf(exp, r) >= 1);
  const hasRole = (p, exp, role) => alive(p, exp).some((r) => r.role === role);
  /** The temperament in force: the walk's (territorial counts as aggressive here) or the species' own. */
  const temperOf = (enc) => enc.temper || S().get(enc.dex).temper;
  /** Seed of the encounter: every encounter of a trip rolls its own luck. */
  const seedOf = (exp) => exp.enc.seed || exp.seed;
  /** Supplies of the scene: the packed bag. */
  const bagOf = (p, exp) => exp.enc.bag;
  const spend = (exp, key) => {
    exp.enc.bag[key] = Math.max(0, exp.enc.bag[key] - 1);
    exp.enc.used[key] = (exp.enc.used[key] || 0) + 1;
  };
  /** Takes one ball of `tier` out of the bag (the walk is charged the total, the record the tiers). */
  function spendBall(exp, tier) {
    const enc = exp.enc;
    enc.bag.tiers[tier] = Math.max(0, enc.bag.tiers[tier] - 1);
    enc.bag.balls = B().sum(enc.bag.tiers);
    enc.used.balls = (enc.used.balls || 0) + 1;
    enc.usedBalls[tier] = (enc.usedBalls[tier] || 0) + 1;
  }
  /** The ball the scene starts with and falls back to: the cheapest tier in the bag (a Master Ball only when it is all that is left). */
  function defaultBall(enc) {
    const t = enc.bag.tiers;
    return (
      B()
        .TIERS.filter((k) => !B().BALLS[k].guaranteed)
        .find((k) => t[k] > 0) || (t.master > 0 ? "master" : "poke")
    );
  }

  /**
   * The encounter the walk announced (G.Explore onEncounter payload `e`), as a scene.
   *   bag      { berries, balls | tiers: { poke, great, ultra, master } } available in the scene (a plain `balls` count is Poké Balls)
   *   members  [{ id, stamina }] the team's current stamina in the walk
   * The module's temperament `territorial` plays as `aggressive` here; being ambushed costs patience and
   * odds (see confidence), being calmed beforehand or already trusted helps.
   */
  function createFrom(exp, e, bag, members) {
    const sp = S().get(e.dex);
    const temper =
      e.temperament === "territorial"
        ? "aggressive"
        : S().TEMPERS[e.temperament]
          ? e.temperament
          : sp.temper;
    // The level follows the rank the trip left with and the species' tier (wild.js); a trip with no record of them keeps 3-5.
    const lvl = P().Wild.level(exp, e.dex, !!e.rare, (n) =>
      P().randInt(exp.seed, 11, e.wildId, n),
    );
    const maxHp = Math.round((G.DEX_BY[sp.dex].hp || 90) / 3) + lvl;
    const m = e.modifiers || {};
    const tiers = bag.tiers ? B().clean(bag.tiers) : B().fresh(bag.balls | 0);
    const enc = {
      wildId: e.wildId,
      seed: 1 + Math.floor(P().rand(exp.seed, 12, e.wildId) * 2147483645),
      dex: e.dex,
      lvl,
      maxHp,
      hp: maxHp,
      ...(e.group && G.DEX_BY[+e.group.dex] ? { group: { dex: +e.group.dex, n: clamp(Math.floor(+e.group.n) || 1, 1, 3) } } : {}), // a pack leader (the walk's GROUPS): its followers watch
      ...(e.shiny ? { shiny: 1 } : {}), // a shiny wild Pokémon (shiny.js): the same odds and rules, only more words and a stronger confirmation
      temper,
      ambushed: e.ambushed ? 1 : 0,
      calmed: m.calmed ? 1 : 0,
      soothed: 0,
      clues: Math.min(3, Math.max(0, +m.clues || 0)),
      trust: clamp(Math.round(+m.trust || 0), 0, 100),
      patience: Math.max(1, (PATIENCE[temper] || 4) - (e.ambushed ? 1 : 0)),
      observed: 0,
      turns: 0,
      tries: 0,
      balls: 0,
      over: null,
      method: "",
      bag: {
        berries: Math.max(0, bag.berries | 0),
        balls: B().sum(tiers),
        tiers,
      },
      used: { berries: 0, balls: 0 },
      usedBalls: B().fresh(0),
      ball: "poke",
      ko: null,
      sta0: Object.fromEntries(members.map((x) => [x.id, x.stamina])),
      sta: Object.fromEntries(members.map((x) => [x.id, x.stamina])),
      opts: (e.approachOptions || []).map((o) => ({
        id: o.id,
        ok: !!o.ok,
        why: String(o.why || ""),
        rec: !!o.recommended,
      })),
    };
    enc.ball = defaultBall(enc);
    return enc;
  }

  /** The module's reason an approach is closed ('observe', 'offer', 'calm'...), or '' when it is open. */
  const closedWhy = (exp, id) => {
    const o = (exp.enc.opts || []).find((x) => x.id === id);
    return o && !o.ok ? o.why || "Not possible right now." : "";
  };

  /**
   * How likely a catch attempt is right now, with the reasons. Without `o.ball` it is the odds of a peaceful
   * Befriend; with `o.ball` (a tier id) it is the odds of THROWING that ball: the ball's bonus is added as the last
   * factor and `base` keeps the odds without it.
   * → { value, base, label, factors: [{ v, text }], ball }
   */
  function confidence(p, exp, o = {}) {
    const enc = exp.enc,
      sp = S().get(enc.dex),
      name = S().name(enc.dex),
      tm = S().TEMPERS[temperOf(enc)];
    const f = [];
    const add = (v, text) => {
      if (v) f.push({ v: Math.round(v * 100), text });
      return v;
    };
    let c = add(sp.catchBase, `${name}: ${tm.label.toLowerCase()} by nature`);
    c += add((CC().PEACE.trustOdds * enc.trust) / 100, `Trust ${enc.trust}%`);
    c += add(
      CC().PEACE.weakenOdds * (1 - enc.hp / enc.maxHp),
      `Weakened (${Math.round((100 * enc.hp) / enc.maxHp)}% health)`,
    );
    if (hasRole(p, exp, "Charmer")) c += add(0.08, "A Charmer is on the team");
    if (enc.group) c += add(-CC().GROUP.odds * enc.group.n, `Its pack of ${enc.group.n} ${S().name(enc.group.dex)} stands behind it`);
    if (enc.ambushed) c += add(-0.15, "Ambushed: the team starts off balance");
    if (enc.calmed) c += add(0.1, "It was calmed on the way in");
    const clues = Math.min(3, (p.clues[enc.dex] || 0) + (enc.clues || 0));
    if (clues) c += add(0.05 * clues, `Clues from past sightings (${clues})`);
    // Weather of the park the team left from (fixed at departure).
    const pk = P().parkOf(p, exp.park) || p.parks[0];
    const wx = G.Park.Biomes.weatherById(pk.biome, exp.weather);
    if (wx && wx.catch)
      c += add(wx.catch, `Weather at ${pk.name}: ${wx.name.toLowerCase()}`);
    const room = G.Park.Habitats.health(p, pk).capacity;
    c += add(
      room.used < room.max ? 0.05 : -0.05,
      room.used < room.max ? `${pk.name} has room` : `${pk.name} is full`,
    );
    const base = clamp(c, CC().ODDS.min, CC().ODDS.max);
    let value = base;
    const tier = o.ball && B().known(o.ball) ? o.ball : null;
    if (tier) {
      value = B().chance(base, tier);
      const bl = B().BALLS[tier];
      f.push({
        v: Math.round((value - base) * 100),
        text: bl.guaranteed
          ? `${bl.name}: it never fails`
          : bl.mult === 1
            ? `${bl.name}: no bonus (x1)`
            : `${bl.name}: x${bl.mult} on the other factors`,
        ball: true,
      });
    }
    return { value, base, label: labelOf(value), factors: f, ball: tier };
  }

  /** Ends an encounter. A failed catch is not a loss: it leaves research and clues (section 2.2). `how`: caught | fled | left | calmed | observed | knocked. */
  function end(p, exp, how, method) {
    const enc = exp.enc;
    enc.over = how;
    enc.method = method || enc.method;
    if (p.flags) p.flags.catch_guide_done = 1; // the first encounter of a save is over: its step-through (catch-help.js firstCatch) never comes back
    P().Evolution.onBattleEnd(p, exp); // the per-battle damage count starts again
    // The walk owns clues and the catch count (Expedition.finish); a failed try only leaves research.
    if (how === "caught")
      exp.caught = { dex: enc.dex, lvl: enc.lvl, method: enc.method };
    else if (how === "fled" || how === "left") exp.loot.rp += 2;
    return how;
  }

  /**
   * What the scene adds when a SHINY is lost (it fled, or it was knocked out): said plainly and kindly, with the consolation the walk gives
   * (a seen shiny that got away gives the Shiny Sign a step, shiny.js afterTrip). Nothing about the odds changes.
   */
  const lostLine = (enc) =>
    !enc.shiny || !enc.over
      ? ""
      : enc.over === "knocked"
        ? " It was a shiny and it will not come back. The Shiny Sign grows a little for next time."
        : enc.over === "fled"
          ? " It was a shiny, and it got away. The Shiny Sign grows a little: the next one will come sooner."
          : "";

  const result = (p, exp, ok, msg, events = []) => ({
    ok,
    msg: ok ? msg + lostLine(exp.enc) : msg,
    events,
    over: exp.enc.over,
    conf: exp.enc.over ? null : confidence(p, exp),
  });

  // ---------------- peaceful path ----------------

  /** Trust gained by an action, scaled by temperament. */
  const trustGain = (enc, base) =>
    Math.round(base * S().TEMPERS[temperOf(enc)].trustMul);
  /** Peaceful acts wear down an aggressive Pokémon's patience. */
  function calmDown(exp) {
    const enc = exp.enc,
      t = S().TEMPERS[temperOf(enc)];
    enc.patience -= t.peacePatience;
    return enc.patience <= 0;
  }

  function observe(p, exp) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    if (enc.observed)
      return result(p, exp, false, "You already watched it closely.");
    const why = closedWhy(exp, "observe");
    if (why) return result(p, exp, false, why);
    enc.observed = 1;
    const g = CC().PEACE.gains;
    enc.trust = clamp(
      enc.trust +
        trustGain(
          enc,
          g.observe + (hasRole(p, exp, "Scout") ? g.observeScout : 0),
        ),
      0,
      100,
    );
    const t = S().TEMPERS[temperOf(enc)].label.toLowerCase();
    return result(
      p,
      exp,
      true,
      `You watch quietly. ${S().name(enc.dex)} seems ${t}.`,
    );
  }

  function offer(p, exp) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    if (bagOf(p, exp).berries < 1)
      return result(p, exp, false, "You have no berries to offer.");
    const why = closedWhy(exp, "offer");
    if (why) return result(p, exp, false, why);
    spend(exp, "berries");
    enc.trust = clamp(
      enc.trust + trustGain(enc, CC().PEACE.gains.offer),
      0,
      100,
    );
    const lost = calmDown(exp);
    if (lost) {
      end(p, exp, "fled");
      return result(
        p,
        exp,
        true,
        `${S().name(enc.dex)} loses patience and runs off.`,
        [{ t: "foe-flee" }],
      );
    }
    return result(
      p,
      exp,
      true,
      `${S().name(enc.dex)} sniffs the berry. Trust is growing.`,
    );
  }

  function calm(p, exp) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    const charmer = alive(p, exp).find((r) => r.role === "Charmer");
    if (!charmer)
      return result(p, exp, false, "You need a Charmer with stamina left.");
    const why = enc.calmed ? "" : closedWhy(exp, "calm");
    if (why) return result(p, exp, false, why);
    setSta(exp, charmer, staOf(exp, charmer) - 1);
    enc.soothed = 1; // the walk may count this encounter as 'calmed' when you leave it be
    enc.trust = clamp(
      enc.trust + trustGain(enc, CC().PEACE.gains.calm),
      0,
      100,
    );
    const lost = calmDown(exp);
    if (lost) {
      end(p, exp, "fled");
      return result(
        p,
        exp,
        true,
        `${S().name(enc.dex)} loses patience and runs off.`,
        [{ t: "foe-flee" }],
      );
    }
    return result(
      p,
      exp,
      true,
      `${P().nameOf(charmer)} speaks softly. ${S().name(enc.dex)} relaxes.`,
    );
  }

  /** Holds out a hand: succeeds when the seeded roll falls under the confidence. */
  function befriend(p, exp) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    const c = confidence(p, exp),
      roll = P().rand(seedOf(exp), 400, enc.tries++);
    if (roll < c.value) {
      end(p, exp, "caught", "peaceful");
      return result(
        p,
        exp,
        true,
        `${S().name(enc.dex)} steps closer and joins you!`,
        [{ t: "caught" }],
      );
    }
    enc.trust = clamp(enc.trust - CC().PEACE.befriendTrust, 0, 100);
    enc.patience -= CC().PEACE.befriendPatience;
    if (enc.patience <= 0) {
      end(p, exp, "fled");
      return result(
        p,
        exp,
        true,
        `${S().name(enc.dex)} backs away and disappears into the grass.`,
        [{ t: "foe-flee" }],
      );
    }
    return result(
      p,
      exp,
      true,
      `${S().name(enc.dex)} hesitates and steps back. Try building more trust.`,
    );
  }

  // ---------------- battle path ----------------

  /** One team member uses one of its two skills; then the wild Pokémon answers. */
  function attack(p, exp, memberId, moveIdx) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    const m = alive(p, exp).find((r) => r.id === memberId);
    if (!m) return result(p, exp, false, "That Pokémon is too tired to act.");
    const mv = P().Evolution.movesOf(m)[moveIdx]; // its two species skills plus the lessons it took
    if (!mv) return result(p, exp, false, "Unknown skill.");
    if (!enc.turns) p.stats.battles++;
    P().Evolution.onMove(m, mv.id); // counts toward use_move achievements
    const turn = enc.turns++,
      events = [];
    const mult = G.Types.mult(mv.type, S().types(enc.dex));
    // Wild Pokémon are weakened, never knocked out: the goal is a catch, not a faint.
    const dmg = Math.max(
      1,
      Math.round(
        mv.power *
          (1 + m.lvl * 0.12) *
          mult *
          (0.9 + 0.2 * P().rand(seedOf(exp), 200, turn)),
      ),
    );
    const dealt = Math.min(dmg, enc.hp - 1);
    enc.hp -= dealt;
    // A recoil move costs its user stamina (never its last: nobody faints), and counts toward recoil_damage (milestones-config.js).
    if (mv.recoil) {
      const paid = Math.min(mv.recoil, Math.max(0, staOf(exp, m) - 1));
      if (paid > 0) {
        setSta(exp, m, staOf(exp, m) - paid);
        P().Evolution.onRecoil(m, paid);
      }
    }
    events.push({
      t: "ally-attack",
      id: m.id,
      move: mv.name,
      dmg: dealt,
      eff: G.Types.label(mult),
    });
    events.push({ t: "foe-hurt", dmg: dealt });
    const tm = S().TEMPERS[temperOf(enc)];
    enc.patience -= tm.hitPatience;
    // Spooked or fed up: it may run before it can hit back.
    const lowHp = 1 - enc.hp / enc.maxHp;
    const flees =
      enc.patience <= 0 ||
      P().rand(seedOf(exp), 210, turn) < tm.flee * (0.2 + 0.6 * lowHp);
    if (flees) {
      end(p, exp, "fled");
      events.push({ t: "foe-flee" });
      return result(p, exp, true, `${S().name(enc.dex)} bolts away!`, events);
    }
    // Retaliation: costs a (seeded) teammate stamina, but never faints anyone.
    const pool = alive(p, exp);
    const target = pool[P().randInt(seedOf(exp), 220, turn, pool.length)];
    const HS = CC().PEACE.hitStamina;
    const hit =
      HS.base +
      (P().rand(seedOf(exp), 230, turn) <
      (temperOf(enc) === "aggressive"
        ? HS.extraChance.aggressive
        : HS.extraChance.other)
        ? 1
        : 0);
    setSta(exp, target, staOf(exp, target) - hit);
    P().Evolution.onHit(target, hit); // counts toward damage_taken achievements
    events.push(
      { t: "foe-attack" },
      { t: "ally-hurt", id: target.id, dmg: hit },
    );
    if (!alive(p, exp).length) {
      end(p, exp, "left");
      return result(
        p,
        exp,
        true,
        "Your team is exhausted and has to back off.",
        events,
      );
    }
    const tip =
      G.Types.label(mult) === "super"
        ? " It's super effective!"
        : G.Types.label(mult) === "weak"
          ? " It's not very effective."
          : "";
    return result(
      p,
      exp,
      true,
      `${P().nameOf(m)} used ${mv.name}!${tip}`,
      events,
    );
  }

  /** Chooses which ball tier the next throw uses (it must be in the bag). */
  function selectBall(p, exp, tier) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    if (!B().known(tier)) return result(p, exp, false, "Unknown ball.");
    if (enc.bag.tiers[tier] < 1)
      return result(p, exp, false, `You have no ${B().nameOf(tier)}s left.`);
    enc.ball = tier;
    return result(
      p,
      exp,
      true,
      `${B().nameOf(tier)} ready: ${B().bonusText(tier)}.`,
    );
  }

  /** Throws a ball (the chosen tier unless `tier` says otherwise): the seeded roll decides, using the confidence shown to the player. */
  function throwBall(p, exp, tier) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    if (enc.bag.balls < 1)
      return result(p, exp, false, "You are out of Poké Balls.");
    let t = tier || enc.ball;
    if (!tier && !(enc.bag.tiers[t] > 0)) t = defaultBall(enc); // the chosen tier ran out: the next one in the bag
    if (!B().known(t)) return result(p, exp, false, "Unknown ball.");
    if (enc.bag.tiers[t] < 1)
      return result(p, exp, false, `You have no ${B().nameOf(t)}s left.`);
    const ok = B().canThrow(t, enc.dex);
    if (!ok.ok) return result(p, exp, false, ok.why);
    spendBall(exp, t);
    const n = enc.balls++,
      c = confidence(p, exp, { ball: t });
    if (!(enc.bag.tiers[enc.ball] > 0)) enc.ball = defaultBall(enc);
    const label = B().nameOf(t);
    if (P().rand(seedOf(exp), 300, n) < c.value) {
      end(p, exp, "caught", "battle");
      return result(
        p,
        exp,
        true,
        `Gotcha! ${S().name(enc.dex)} was caught${t === "poke" ? "" : " with a " + label}!`,
        [{ t: "ball", ok: true, tier: t }, { t: "caught" }],
      );
    }
    const tm = S().TEMPERS[temperOf(enc)];
    if (P().rand(seedOf(exp), 310, n) < tm.flee * CC().PEACE.ballFlee) {
      end(p, exp, "fled");
      return result(
        p,
        exp,
        true,
        `${S().name(enc.dex)} broke free and ran away!`,
        [{ t: "ball", ok: false, tier: t }, { t: "foe-flee" }],
      );
    }
    return result(
      p,
      exp,
      true,
      `The ball shook... ${S().name(enc.dex)} broke free!`,
      [{ t: "ball", ok: false, tier: t }],
    );
  }

  // ---------------- knock out ----------------

  /** What a knock out of this species pays NOW: the row of KO.rewards for the knock outs it already had (park and trip). */
  function koReward(p, exp) {
    const rows = CC().KO.rewards,
      dex = exp.enc.dex;
    const prior =
      Math.max(0, Math.floor(+(p.ko && p.ko[dex]) || 0)) +
      ((exp.loot && exp.loot.kos) || []).filter((d) => d === dex).length;
    return Object.assign({ prior }, rows[Math.min(prior, rows.length - 1)]);
  }

  /**
   * Can the team knock it out? Open when someone can act and either the wild Pokémon is at or below KO.hpFraction of its
   * health ("finish"), or the bag holds no ball ("attrition": the team wears it down at a stamina cost). Never open
   * while a ball could still do the job on a healthy Pokémon: the point is a way out, not a shortcut.
   * → { ok, mode: 'finish'|'attrition'|'', why, reward, pct, noBalls }
   */
  function knockoutCheck(p, exp) {
    const enc = exp.enc,
      KO = CC().KO;
    const pct = Math.round((100 * enc.hp) / enc.maxHp),
      noBalls = enc.bag.balls < 1;
    const info = {
      ok: false,
      mode: "",
      why: "",
      reward: koReward(p, exp),
      pct,
      noBalls,
      shiny: !!enc.shiny, // the confirmation says plainly that a shiny will leave and cannot be caught afterwards
    };
    if (enc.over) return Object.assign(info, { why: "The encounter is over." });
    if (!alive(p, exp).length)
      return Object.assign(info, {
        why: "Nobody has the stamina left to act.",
      });
    if (enc.hp / enc.maxHp <= KO.hpFraction)
      return Object.assign(info, { ok: true, mode: "finish" });
    if (noBalls) return Object.assign(info, { ok: true, mode: "attrition" });
    return Object.assign(info, {
      why: `It is still at ${pct}% health. Knock out opens at ${Math.round(KO.hpFraction * 100)}% or less, or when you have no balls left.`,
    });
  }

  /** The skill of `m` that hurts this species most (power x type multiplier), as an index into its moves. */
  function bestMove(m, enc) {
    const moves = P().Evolution.movesOf(m);
    let best = 0;
    moves.forEach((mv, i) => {
      const score = (x) => x.power * G.Types.mult(x.type, S().types(enc.dex));
      if (score(mv) > score(moves[best])) best = i;
    });
    return best;
  }

  /**
   * Knocks the wild Pokémon out. `memberId` / `moveIdx` pick who strikes and with what (default: the first member who can act,
   * with the skill that hurts it most). It faints, recovers and runs off: the walk is told 'left' (host), the team gets the
   * KO.rewards row (recorded in the trip, paid when it ends), the sighting is the walk's. There is NO catch.
   * Counters: the striker's skill counts as used (use_move); above the threshold every member who acts also strikes once and
   * loses KO.attritionStamina (damage_taken); the battle counter resets as for any other end.
   */
  function knockOut(p, exp, memberId, moveIdx) {
    const enc = exp.enc,
      KO = CC().KO;
    const chk = knockoutCheck(p, exp);
    if (!chk.ok) return result(p, exp, false, chk.why);
    const crew = alive(p, exp);
    const m = crew.find((r) => r.id === memberId) || crew[0];
    const moves = P().Evolution.movesOf(m);
    const mv = moves[moveIdx] || moves[bestMove(m, enc)];
    if (!enc.turns) p.stats.battles++;
    enc.turns++;
    const events = [
      {
        t: "ally-attack",
        id: m.id,
        move: mv.name,
        dmg: enc.hp,
        eff: G.Types.label(G.Types.mult(mv.type, S().types(enc.dex))),
      },
      { t: "foe-hurt", dmg: enc.hp },
    ];
    P().Evolution.onMove(m, mv.id);
    if (chk.mode === "attrition") {
      // Above the threshold: the whole team joins in and pays for it (stamina only, nobody faints).
      for (const o of crew) {
        if (o.id !== m.id)
          P().Evolution.onMove(
            o,
            P().Evolution.movesOf(o)[bestMove(o, enc)].id,
          );
        setSta(exp, o, staOf(exp, o) - KO.attritionStamina);
        P().Evolution.onHit(o, KO.attritionStamina);
        events.push({ t: "ally-hurt", id: o.id, dmg: KO.attritionStamina });
      }
    }
    const r = chk.reward;
    exp.loot.rp += r.rp;
    exp.loot.berries = (exp.loot.berries || 0) + r.berries;
    exp.loot.xp = (exp.loot.xp || 0) + r.xp;
    exp.loot.kos = (exp.loot.kos || []).concat(enc.dex).slice(0, KO.maxPerTrip);
    enc.ko = {
      mode: chk.mode,
      rp: r.rp,
      berries: r.berries,
      xp: r.xp,
      prior: r.prior,
    };
    end(p, exp, "knocked", "knockout");
    events.push({ t: "foe-ko" });
    return result(
      p,
      exp,
      true,
      `${P().nameOf(m)} finishes it with ${mv.name}! ${S().name(enc.dex)} faints, wakes up and runs off. It is not caught.`,
      events,
    );
  }

  /**
   * Backing off is always allowed (section 5.4: "clear retreat"). Leaving it calm or after a quiet look is
   * a gentler goodbye than turning your back on a tense one: the walk is told 'calmed', 'observed' or 'left'.
   */
  function retreat(p, exp) {
    const enc = exp.enc;
    if (enc.over) return result(p, exp, false, "The encounter is over.");
    const how = enc.soothed ? "calmed" : enc.observed ? "observed" : "left";
    end(p, exp, how);
    const text = {
      calmed: `${S().name(enc.dex)} stays calm as you leave it in peace.`,
      observed: `You leave ${S().name(enc.dex)} undisturbed. You noted some details.`,
      left: `You back away from ${S().name(enc.dex)}. You noted some clues for next time.`,
    }[how];
    return result(p, exp, true, text, [{ t: "foe-flee" }]);
  }

  return {
    createFrom,
    confidence,
    labelOf,
    observe,
    offer,
    calm,
    befriend,
    attack,
    throwBall,
    retreat,
    selectBall,
    knockOut,
    knockoutCheck,
    lostLine,
    koReward,
    bestMove,
    defaultBall,
    alive,
    staOf,
  };
})();
