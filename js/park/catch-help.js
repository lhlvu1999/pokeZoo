/* ============ catch-help.js — Pokemon Park: the notes, the "what to do" line and the help of the catch scene ============
 * Design doc 5.4. Pure functions over the park and the scene in `exp.enc` (nothing is changed here), so the words the
 * player reads can be tested: the UI (js/ui/park-ui.js) only draws what these return.
 *
 *   noteFor(p, exp, key, actorId)   the note of ONE action: what it does, its cost, its cooldown, who it works best and
 *                                   worst against, the type multiplier against THIS wild Pokémon, how it changes the
 *                                   catch odds, and the expected effect BEFORE it is committed
 *   notes(p, exp, actorId)          { key: note } for every action of the scene (a test proves none is missing)
 *   guidance(p, exp, actorId)       one short line that reacts to the situation, the action it points to, and every
 *                                   valid way forward: there is ALWAYS at least one (backing off is never closed)
 *   suggestBall(p, exp)             a better owned ball when the odds are Low, or null
 *   HELP                            the short explanation behind the Help button
 *
 * Action keys: 'observe' 'offer' 'calm' 'befriend' 'move:<index of the acting member's skill>' 'ball:<tier>' 'ko' 'retreat'.
 * What the wild Pokémon's temperament changes is only quoted once the player knows it (observed, or a Scout on the team):
 * the notes never reveal a hidden temperament.
 */
G.Park = G.Park || {};
G.Park.CatchHelp = (() => {
  const S = () => G.Park.Species;
  const P = () => G.Park;
  const B = () => G.Park.Balls;
  const C = () => G.Park.Catch;
  const CC = () => G.Park.CatchConfig;
  const pct = (v) => Math.round(v * 100);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const typeNames = (list) => list.map(cap).join(", ");
  const temperOf = (enc) => enc.temper || S().get(enc.dex).temper;

  /** Does the player know how this one reacts (a quiet look, or a Scout on the team)? Same rule as the scene's header. */
  const isKnown = (p, exp) =>
    !!exp.enc.observed ||
    exp.team.some((id) => (P().find(p, id) || {}).role === "Scout");

  /** The members who can act, the one acting and the odds, computed once per call. */
  function ctx(p, exp, actorId) {
    const enc = exp.enc;
    const crew = C().alive(p, exp);
    const actor = crew.find((r) => r.id === actorId) || crew[0] || null;
    return {
      p,
      exp,
      enc,
      crew,
      actor,
      known: isKnown(p, exp),
      tm: S().TEMPERS[temperOf(enc)],
      name: S().name(enc.dex),
      conf: C().confidence(p, exp),
      hpFrac: enc.hp / enc.maxHp,
    };
  }

  // ---------------- arithmetic the notes quote (the same formulas as catch.js) ----------------

  /** Trust a peaceful action adds for this temperament (catch.js trustGain). */
  const trustGain = (c, base) => Math.round(base * c.tm.trustMul);
  /** The Befriend odds after trust rises by `gain`. */
  const oddsAfterTrust = (c, gain) =>
    Math.min(
      CC().ODDS.max,
      c.conf.value +
        (CC().PEACE.trustOdds * Math.min(100 - c.enc.trust, gain)) / 100,
    );
  /** Damage range of a skill (the seeded 0.9..1.1 spread is the rule's): never more than health - 1. */
  function damageOf(c, mv) {
    const mult = G.Types.mult(mv.type, S().types(c.enc.dex));
    const base = mv.power * (1 + c.actor.lvl * 0.12) * mult;
    const cut = (v) => Math.min(Math.max(1, Math.round(v)), Math.max(0, c.enc.hp - 1));
    return { lo: cut(base * 0.9), hi: cut(base * 1.1), mult };
  }
  const oddsLine = (c, v) => `${C().labelOf(v)} (${pct(v)}%)`;

  /** Types a skill is strong / weak against (the chart, softened: x1.6 / x0.6 / x0.3). */
  function typeSides(type) {
    const row = G.Types.CHART[type] || {};
    const strong = Object.keys(row).filter((t) => row[t] > 1),
      weak = Object.keys(row).filter((t) => row[t] > 0 && row[t] < 1),
      immune = Object.keys(row).filter((t) => row[t] === 0);
    return { strong, weak, immune };
  }
  const multText = (m) => `x${Math.round(m * 100) / 100}`;

  // ---------------- is the action open right now? ----------------

  /** → { ok, why } for an action key. `why` is what the button says when it is closed. */
  function stateOf(c, key) {
    const { p, exp, enc } = c;
    if (enc.over) return { ok: false, why: "The encounter is over." };
    const closed = (id) =>
      (enc.opts.find((o) => o.id === id && !o.ok) || {}).why || "";
    const no = (why) => ({ ok: false, why });
    const [kind, arg] = key.split(":");
    switch (kind) {
      case "observe":
        return enc.observed
          ? no("You already watched it closely.")
          : closed("observe")
            ? no(closed("observe"))
            : { ok: true, why: "" };
      case "offer":
        return enc.bag.berries < 1
          ? no("You have no berries to offer.")
          : closed("offer")
            ? no(closed("offer"))
            : { ok: true, why: "" };
      case "calm": {
        if (!c.crew.some((r) => r.role === "Charmer"))
          return no("You need a Charmer with stamina left.");
        const why = enc.calmed ? "" : closed("calm");
        return why ? no(why) : { ok: true, why: "" };
      }
      case "befriend":
        return { ok: true, why: "" };
      case "move": {
        if (!c.actor) return no("Nobody has the stamina left to act.");
        return P().Evolution.movesOf(c.actor)[+arg]
          ? { ok: true, why: "" }
          : no("Unknown skill.");
      }
      case "ball": {
        if (!B().known(arg)) return no("Unknown ball.");
        if (enc.bag.tiers[arg] < 1)
          return no(`You have no ${B().nameOf(arg)}s left.`);
        const t = B().canThrow(arg, enc.dex);
        return t.ok ? { ok: true, why: "" } : no(t.why);
      }
      case "ko": {
        const k = C().knockoutCheck(p, exp);
        return { ok: k.ok, why: k.why };
      }
      case "retreat":
        return { ok: true, why: "" };
      default:
        return no("Unknown action.");
    }
  }

  // ---------------- the notes ----------------

  /** The note of one action (see the header). Every field is a plain string (or a list of them for `preview`). */
  function noteFor(p, exp, key, actorId) {
    const c = ctx(p, exp, actorId);
    const { enc } = c;
    const st = stateOf(c, key);
    const PE = CC().PEACE;
    const [kind, arg] = key.split(":");
    const unknown =
      "Depends on its temperament: observe it, or bring a Scout, to see the numbers.";
    const note = {
      key,
      kind,
      ok: st.ok,
      why: st.why,
      title: "",
      what: "",
      cost: "Free.",
      cooldown: "None.",
      best: "",
      worst: "",
      type: "",
      odds: "",
      preview: [],
    };

    if (kind === "observe") {
      const gain = trustGain(
        c,
        PE.gains.observe +
          (c.crew.some((r) => r.role === "Scout") ? PE.gains.observeScout : 0),
      );
      Object.assign(note, {
        title: "Observe",
        what: "Watch it quietly. You learn how it reacts and build a little trust. Nothing is risked.",
        cooldown: "Once per encounter.",
        best: "Timid Pokémon (trust x1.3). Curious and calm ones too (x1).",
        worst: "Aggressive Pokémon (trust x0.35).",
        odds: `Every point of trust adds ${PE.trustOdds}% to the odds.`,
        preview: c.known
          ? [
              `Trust +${gain} (${enc.trust}% to ${Math.min(100, enc.trust + gain)}%).`,
              `Befriend odds ${oddsLine(c, c.conf.value)} to ${oddsLine(c, oddsAfterTrust(c, gain))}.`,
            ]
          : [
              `Trust goes up by ${PE.gains.observe} (${PE.gains.observe + PE.gains.observeScout} with a Scout), scaled by its temperament. ${unknown}`,
            ],
      });
    } else if (kind === "offer") {
      const gain = trustGain(c, PE.gains.offer);
      Object.assign(note, {
        title: "Offer a berry",
        what: "Share a berry: a good boost of trust.",
        cost: `1 berry (the bag holds ${enc.bag.berries}).`,
        cooldown: "None. An aggressive Pokémon loses patience each time.",
        best: "Timid Pokémon (trust x1.3). Curious and calm ones (x1).",
        worst:
          "Aggressive Pokémon (trust x0.35 and 1 patience lost each time).",
        odds: `Every point of trust adds ${PE.trustOdds}% to the odds.`,
        preview: c.known
          ? [
              `Trust +${gain} (${enc.trust}% to ${Math.min(100, enc.trust + gain)}%).`,
              `Befriend odds ${oddsLine(c, c.conf.value)} to ${oddsLine(c, oddsAfterTrust(c, gain))}.`,
              c.tm.peacePatience
                ? `Patience ${enc.patience} to ${enc.patience - c.tm.peacePatience}.`
                : `Patience stays at ${enc.patience}.`,
            ]
          : [
              `Trust +${PE.gains.offer} before its temperament scales it. ${unknown}`,
            ],
      });
    } else if (kind === "calm") {
      const gain = trustGain(c, PE.gains.calm);
      const charmer = c.crew.find((r) => r.role === "Charmer");
      Object.assign(note, {
        title: "Calm",
        what: "A Charmer speaks softly: the biggest trust boost, and it counts as calming it for the walk.",
        cost: charmer
          ? `1 stamina from ${P().nameOf(charmer)} (the Charmer).`
          : "1 stamina from a Charmer. You have none who can act.",
        cooldown: "None. An aggressive Pokémon loses patience each time.",
        best: "Timid Pokémon (trust x1.3). Curious and calm ones (x1).",
        worst:
          "Aggressive Pokémon (trust x0.35 and 1 patience lost each time).",
        odds: `Every point of trust adds ${PE.trustOdds}% to the odds. A Charmer on the team already adds 8%.`,
        preview: c.known
          ? [
              `Trust +${gain} (${enc.trust}% to ${Math.min(100, enc.trust + gain)}%).`,
              `Befriend odds ${oddsLine(c, c.conf.value)} to ${oddsLine(c, oddsAfterTrust(c, gain))}.`,
              c.tm.peacePatience
                ? `Patience ${enc.patience} to ${enc.patience - c.tm.peacePatience}.`
                : `Patience stays at ${enc.patience}.`,
            ]
          : [
              `Trust +${PE.gains.calm} before its temperament scales it. ${unknown}`,
            ],
      });
    } else if (kind === "befriend") {
      Object.assign(note, {
        title: "Befriend",
        what: "Hold out a hand. If it trusts you enough it joins you. No ball is used.",
        cooldown: "None. Each failure costs trust and patience.",
        best: "High trust. Timid, curious and calm Pokémon.",
        worst: "Low trust, or an aggressive Pokémon with little patience.",
        odds: "These ARE the catch odds without a ball: nature, trust, health, team, weather and room in the park.",
        preview: [
          `Success chance ${oddsLine(c, c.conf.value)}.`,
          `If it hesitates: trust -${PE.befriendTrust}% and patience -${PE.befriendPatience} (${enc.patience} left).`,
        ],
      });
    } else if (kind === "move") {
      const mv = c.actor ? P().Evolution.movesOf(c.actor)[+arg] : null;
      if (!mv) {
        Object.assign(note, {
          title: "Skill",
          what: "Nobody has the stamina left to use a skill.",
          preview: [],
        });
      } else {
        const d = damageOf(c, mv),
          sides = typeSides(mv.type);
        const lbl = G.Types.label(d.mult);
        const after = Math.max(0, enc.hp - d.hi);
        const lowAfter = 1 - (enc.hp - d.hi) / enc.maxHp;
        const bolt = Math.min(1, c.tm.flee * (0.2 + 0.6 * lowAfter));
        const oddsPts = Math.round(
          PE.weakenOdds * ((d.lo + d.hi) / 2 / enc.maxHp) * 100,
        );
        const hit = PE.hitStamina;
        Object.assign(note, {
          title: mv.name,
          short: `${d.hi < 1 ? "no damage left" : "about " + Math.round((d.lo + d.hi) / 2) + " damage"}${lbl === "super" ? " (strong)" : lbl === "weak" ? " (weak)" : ""}`,
          what: `${P().nameOf(c.actor)} uses a ${cap(mv.type)} skill of power ${mv.power}. It weakens ${c.name}; then ${c.name} hits back.`,
          cost: `Free for ${P().nameOf(c.actor)}. A random teammate loses ${hit.base} stamina when it hits back (a second point is possible). Nobody faints.`,
          cooldown: "None: one skill per turn.",
          best: `${cap(mv.type)} is strong against ${sides.strong.length ? typeNames(sides.strong) : "no type"}. Best on aggressive Pokémon: hits do not wear down their patience.`,
          worst: `${cap(mv.type)} is weak against ${sides.weak.length ? typeNames(sides.weak) : "no type"}${sides.immune.length ? " and does little to " + typeNames(sides.immune) : ""}. Worst on timid ones: a hit costs them patience and may spook them.`,
          type: `Against ${c.name} (${typeNames(S().types(enc.dex))}): ${multText(d.mult)}${lbl === "super" ? ", super effective" : lbl === "weak" ? ", not very effective" : ", normal"}.`,
          odds: `Lower health raises the odds: ${pct(PE.weakenOdds)}% of the health lost. About +${oddsPts}% for this hit.`,
          preview: [
            d.hi < 1
              ? `It is already at 1 health, and a skill never knocks it out: nothing more to gain. Throw a ball, Befriend or Knock out.`
              : `About ${d.lo}-${d.hi} damage: health ${enc.hp} to ${Math.max(1, after)} of ${enc.maxHp}. It is never knocked out by a skill; it stops at 1.`,
            c.known
              ? c.tm.hitPatience
                ? `It loses ${c.tm.hitPatience} patience (${enc.patience} to ${enc.patience - c.tm.hitPatience}). Chance it bolts: about ${pct(enc.patience - c.tm.hitPatience <= 0 ? 1 : bolt)}%.`
                : `It does not lose patience from hits. Chance it bolts: about ${pct(bolt)}%.`
              : `How it takes a hit depends on its temperament. ${unknown}`,
          ],
        });
      }
    } else if (kind === "ball") {
      const bl = B().BALLS[arg];
      const conf = C().confidence(p, exp, { ball: arg });
      const left = enc.bag.tiers[arg] || 0;
      const flee = c.tm.flee * PE.ballFlee;
      Object.assign(note, {
        title: bl ? bl.name : "Ball",
        short: `${pct(conf.value)}% ${conf.label}`,
        what: `${bl ? bl.blurb : ""} Thrown at ${c.name}: it is used up whether it works or not.`,
        cost: `1 ${bl ? bl.name : "ball"} (${left} left in the bag).`,
        cooldown: "None: one throw per turn.",
        best: "A weakened or trusting Pokémon: its health and your trust raise the odds before the ball multiplies them.",
        worst: "A healthy, wary one: the ball only multiplies a low number.",
        odds:
          bl && bl.guaranteed
            ? "Never fails: the odds become 100%."
            : `The ball multiplies the odds: ${bl ? multText(bl.mult) : ""}. Without it: ${pct(conf.base)}%.`,
        preview: [
          `Catch chance with this ball: ${oddsLine(c, conf.value)}.`,
          bl && bl.guaranteed
            ? "It will not break free."
            : c.known
              ? `If it breaks free it may run off (about ${pct(flee)}%).`
              : `If it breaks free it may run off. ${unknown}`,
        ],
      });
      if (!st.ok) note.preview.unshift(st.why);
    } else if (kind === "ko") {
      const k = C().knockoutCheck(p, exp);
      const r = k.reward;
      Object.assign(note, {
        title: "Knock out",
        what: `Finish the fight: ${c.name} faints, wakes up and runs off. It is not caught and nothing is hurt for good.`,
        cost:
          k.mode === "attrition"
            ? `${plural(CC().KO.attritionStamina, "stamina", "stamina")} from each member who acts (nobody faints).`
            : "Free.",
        cooldown: "None. It ends the encounter, with a confirm step first.",
        best: `No balls left, or it is at ${Math.round(CC().KO.hpFraction * 100)}% health or less.`,
        worst: "When you want it as a resident: a knock out never catches.",
        odds: "No catch: the odds do not matter. You trade the Pokémon for a small reward.",
        preview: [
          ...(enc.shiny ? [`It is a SHINY: it will leave and you will not catch it. Only the Shiny Sign grows a little.`] : []),
          `Reward: +${r.rp} research, +${r.berries} berries and +${r.xp} experience for each team member. The sighting is recorded once.`,
          r.prior
            ? `Reduced: ${c.name} was knocked out ${plural(r.prior, "time", "times")} before.`
            : "The first knock out of a species pays the most.",
        ],
      });
      if (!st.ok) note.preview.unshift(st.why);
    } else if (kind === "retreat") {
      const how = enc.soothed ? "calm" : enc.observed ? "observed" : "left";
      Object.assign(note, {
        title: "Back away",
        what: `Leave ${c.name} in peace. It is always possible and nothing is lost.`,
        best: "Any time: a tired team, no balls, or a Pokémon you would rather not disturb.",
        worst: "It stays wild: no catch.",
        odds: "No catch. Backing away leaves clues for next time.",
        preview: [
          how === "calm"
            ? "It stays calm: you noted some details."
            : how === "observed"
              ? "You noted some details and leave it undisturbed."
              : "You note some clues for next time.",
        ],
      });
    } else {
      note.title = "Unknown action";
      note.what = "No note.";
    }
    note.text = [
      `${note.title}. ${note.what}`,
      `Cost: ${note.cost}`,
      `Cooldown: ${note.cooldown}`,
      note.best && `Works best: ${note.best}`,
      note.worst && `Works worst: ${note.worst}`,
      note.type,
      note.odds && `Odds: ${note.odds}`,
      note.preview.length && `Expected: ${note.preview.join(" ")}`,
      !note.ok && note.why && `Not available: ${note.why}`,
    ]
      .filter(Boolean)
      .join(" ");
    return note;
  }

  /** The keys of every action of the scene: the acting member's skills, every ball tier, and the rest. */
  function keysFor(p, exp, actorId) {
    const c = ctx(p, exp, actorId);
    const moves = c.actor
      ? P()
          .Evolution.movesOf(c.actor)
          .map((_, i) => "move:" + i)
      : [];
    return [
      "observe",
      "offer",
      "calm",
      "befriend",
      ...moves,
      ...B().TIERS.map((t) => "ball:" + t),
      "ko",
      "retreat",
    ];
  }
  /** { key: note } for the whole scene. */
  function notes(p, exp, actorId) {
    return Object.fromEntries(
      keysFor(p, exp, actorId).map((k) => [k, noteFor(p, exp, k, actorId)]),
    );
  }

  // ---------------- a better ball ----------------

  /**
   * When the odds with the chosen ball are Low (GUIDE.suggestBelow), the owned ball to use instead: the cheapest better one
   * that reaches GUIDE.suggestTarget, else the best better one; a Master Ball only when nothing else lifts the odds out of Low.
   * → { tier, name, from: odds with the chosen ball, to: odds with the suggested one, text } or null
   */
  function suggestBall(p, exp) {
    const enc = exp.enc,
      G_ = CC().GUIDE;
    if (enc.over || enc.bag.balls < 1) return null;
    const cur = C().confidence(p, exp, { ball: enc.ball });
    if (cur.value >= G_.suggestBelow) return null;
    const idx = B().TIERS.indexOf(enc.ball);
    const usable = B()
      .TIERS.filter(
        (t, i) =>
          i > idx && enc.bag.tiers[t] > 0 && B().canThrow(t, enc.dex).ok,
      )
      .map((t) => ({ tier: t, conf: C().confidence(p, exp, { ball: t }) }))
      .filter((x) => x.conf.value > cur.value);
    const normal = usable.filter((x) => !B().BALLS[x.tier].guaranteed);
    let pick =
      normal.find((x) => x.conf.value >= G_.suggestTarget) ||
      normal[normal.length - 1] ||
      null;
    if (!pick || pick.conf.value < G_.suggestBelow)
      pick = usable.find((x) => B().BALLS[x.tier].guaranteed) || pick;
    if (!pick) return null;
    const name = B().nameOf(pick.tier);
    return {
      tier: pick.tier,
      name,
      from: { value: cur.value, label: cur.label },
      to: { value: pick.conf.value, label: pick.conf.label },
      text: `${/^[aeiou]/i.test(name) ? "An" : "A"} ${name} would lift the odds from ${cur.label} (${pct(cur.value)}%) to ${pick.conf.label} (${pct(pick.conf.value)}%).`,
    };
  }

  // ---------------- what to do ----------------

  /** Every action that can be done right now (backing off is always among them). */
  function validKeys(p, exp, actorId) {
    const c = ctx(p, exp, actorId);
    return keysFor(p, exp, actorId).filter((k) => stateOf(c, k).ok);
  }

  /**
   * The "what to do" line. → { variant, text, primary, keys }
   *   variant  which situation produced it (tests list them all)
   *   primary  the action key it points to (always one of `keys`)
   *   keys     every valid action key: there is always at least one
   */
  function guidance(p, exp, actorId) {
    const g = guide(p, exp, actorId);
    // A shiny adds one gentle line in front of the usual advice (the variant and the primary action stay the same).
    return exp.enc.shiny && !exp.enc.over ? { ...g, text: `${G.Park.ShinyConfig.CATCH.guide} ${g.text}`, shiny: true } : g;
  }
  function guide(p, exp, actorId) {
    const c = ctx(p, exp, actorId);
    const { enc } = c,
      GU = CC().GUIDE;
    const keys = validKeys(p, exp, actorId);
    if (enc.over)
      return {
        variant: "over",
        text: "The encounter is over. Continue the walk.",
        primary: "",
        keys,
      };
    const open = (k) => keys.includes(k);
    const sug = suggestBall(p, exp);
    const hint = sug ? " " + sug.text : "";
    const ballKey = sug ? "ball:" + sug.tier : "ball:" + enc.ball;
    const goodAt = GU.suggestTarget;
    const bestMove = c.actor ? "move:" + C().bestMove(c.actor, enc) : "";
    const pick = (...ks) => ks.find((k) => k && open(k)) || "retreat";
    const out = (variant, text, primary) => ({ variant, text, primary, keys });

    if (!c.crew.length)
      return out(
        "no_crew",
        "Your team has no energy left to act. Back away: nothing is lost.",
        "retreat",
      );
    if (enc.bag.balls < 1) {
      if (c.conf.value >= goodAt)
        return out(
          "no_balls_trust",
          `No balls left: Befriend it (your odds are ${c.conf.label}), or Knock out (no catch) or retreat.`,
          pick("befriend", "ko"),
        );
      return out(
        "no_balls",
        "No balls left: Knock out (no catch, a small reward) or retreat. Building trust and Befriend still work without a ball.",
        pick("ko", "retreat"),
      );
    }
    if (enc.patience <= GU.lastPatience)
      return out(
        "patience",
        `Its patience is almost gone: Befriend or throw a ball now, or back away.${hint}`,
        pick(c.hpFrac <= GU.lowHp ? ballKey : "befriend", ballKey),
      );
    if (c.hpFrac <= GU.lowHp)
      return out(
        "low_hp",
        `It is low on HP: throw a ball now.${hint}`,
        pick(ballKey),
      );
    if (enc.trust >= GU.goodTrust && c.conf.value >= goodAt)
      return out(
        "trust",
        `Trust is high (${enc.trust}%): Befriend it now.`,
        pick("befriend"),
      );
    if (!c.known) {
      if (open("observe"))
        return out(
          "unknown",
          "You do not know how it reacts yet: Observe first. It is safe.",
          "observe",
        );
      return out(
        "closed",
        `Quiet options are closed here. Weaken it with a skill, then throw a ball, or back away.${hint}`,
        pick(bestMove, "retreat"),
      );
    }
    const t = temperOf(enc);
    if (t === "timid")
      return out(
        "timid",
        "This Pokémon is timid: try Observe or Offer a berry. Hits can spook it.",
        pick("observe", "offer", "befriend"),
      );
    if (t === "aggressive")
      return out(
        "aggressive",
        `This Pokémon is aggressive: quiet tricks wear out its patience. Weaken it with a strong skill, then throw a ball.${hint}`,
        pick(bestMove, ballKey),
      );
    if (open("observe") || open("offer"))
      return out(
        "gentle",
        `This Pokémon is ${c.tm.label.toLowerCase()}: Observe or Offer a berry builds trust well. Then Befriend.`,
        pick("observe", "offer", "befriend"),
      );
    return out(
      "default",
      `Weaken it with a skill, then throw a ball, or keep building trust.${hint}`,
      pick(bestMove, "befriend"),
    );
  }

  // ---------------- the Help button ----------------

  /** Short sections: [title, text]. All numbers are quoted from the config tables. */
  function help() {
    const PE = CC().PEACE,
      KO = CC().KO;
    const bl = B().BALLS;
    return [
      [
        "Catch odds",
        `The odds are Low, Fair, Good or Excellent. They add up: the nature of the Pokémon, your trust (${pct(PE.trustOdds)}% of the trust bar), its lost health (${pct(PE.weakenOdds)}%), a Charmer on the team, calming it, clues from past sightings, the weather and room in your park. An ambush takes 15%. Open "What affects the odds?" for the exact list.`,
      ],
      [
        "Balls",
        `A better ball multiplies the odds: Poké Ball x1, Great Ball x${bl.great.mult}, Ultra Ball x${bl.ultra.mult}. A Master Ball always catches, except legendary Pokémon. Great and Ultra Balls are made at the Workshop. A ball is used up whether it works or not, and a ball that breaks free can make it run.`,
      ],
      [
        "Patience",
        "Every wild Pokémon has a little patience (the dots). Aggressive ones lose it when you offer or calm. Timid, curious and calm ones lose it when they are hit and when a Befriend fails. At zero it leaves.",
      ],
      [
        "Turns",
        "You act once per turn: pick who acts, then one skill, one peaceful action or one ball. After a skill the wild Pokémon hits back and a teammate loses stamina. Nobody faints. Peaceful actions get no hit back. Hover or focus a button, or tap its (i), to read what it will do first.",
      ],
      [
        "Knock out",
        `If it is at ${Math.round(KO.hpFraction * 100)}% health or less, or you have no balls left, you can knock it out: it faints, wakes up and runs off. You do not catch it; you get a small reward, less each time for the same species. You always confirm first.`,
      ],
      [
        "Backing away",
        "You can always back away. Nothing is lost, and you note clues for next time.",
      ],
      [
        "Shiny",
        "A shiny Pokémon has the same odds as any other: no trick makes it easier or harder. It just does not wait forever on the trail, so use your best ball. If it gets away, or you knock it out, the Shiny Sign (Expedition popup) grows a little, so the next one comes sooner. A Master Ball works on it too.",
      ],
    ];
  }

  /**
   * The step-through of the FIRST catch scene of a save (design 11.4: a new player catches without developer help). Pure and read-only: the
   * three steps follow the scene as it is (what the Pokémon's reactions are known, how much it trusts, whether the odds reached the target the
   * suggested ball aims at), so the card shows where the player is and never asks for anything twice. `on` is false once the guide was skipped
   * or a first encounter ended (`flags.catch_guide_done`, written by catch.js end and by the Skip button) and while the scene is over.
   * → { on, steps: [{ id, text, done }], current: id | '' }
   */
  function firstCatch(p, exp) {
    const enc = exp && exp.enc;
    if (!enc || enc.over || enc.kind === "legend" || (p.flags && p.flags.catch_guide_done)) return { on: false, steps: [], current: "" };
    const goodAt = CC().GUIDE.suggestTarget;
    const peace = C().confidence(p, exp),
      conf = enc.bag.balls > 0 ? C().confidence(p, exp, { ball: enc.ball }) : peace;
    const steps = [
      { id: "observe", done: isKnown(p, exp), text: "Look first: press Observe (or bring a Scout) to learn how it reacts. Its patience is the dots under the bars." },
      { id: "trust", done: enc.trust >= 30, text: "Win its trust: Offer a berry or Calm it and watch the Trust bar climb. Aggressive ones do not like a battle first." },
      {
        id: "throw",
        done: false,
        text: enc.bag.balls > 0 ? `When the Catch odds read ${C().labelOf ? C().labelOf(goodAt) : "Good"} or better, pick a ball and throw it. A better ball is suggested when the odds are low.` : "No balls left: Befriend works when the Befriend odds are good.",
        ready: conf.value >= goodAt,
      },
    ];
    const current = (steps.find((s) => !s.done) || {}).id || "";
    return { on: true, steps: steps.map(({ id, text, done }) => ({ id, text, done })), current };
  }

  return {
    isKnown,
    firstCatch,
    stateOf: (p, exp, key, actorId) => stateOf(ctx(p, exp, actorId), key),
    noteFor,
    notes,
    keysFor,
    validKeys,
    suggestBall,
    guidance,
    help,
  };
})();
