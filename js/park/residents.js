/* ============ residents.js — Pokemon Park: visible resident behaviour ============
 * The runtime side of a resident: where it stands, what it is doing and which sprite
 * animation to play. Saved data (levels, jobs...) lives in G.DB.save.park.residents;
 * an Actor only holds the transient scene state and is rebuilt from the records.
 *
 * States: idle · walk · rest (slow idle, little "z") · work (at the skill's site, plays the
 * skill animation now and then) · leave (walking to the gate for an expedition) · away.
 * Personalities (Curious, Calm, Energetic, Shy, Protective) only weight what a Pokémon
 * chooses to do next, so the park feels alive without costing any rules.
 * Visual randomness uses Math.random on purpose: outcomes that matter are seeded elsewhere.
 *
 * BOND VARIATIONS (design doc 6.2, partner.js anim rules; only with the sheets a species has, Sprites.animName falls back): a resident of bond tier 1+
 * sometimes turns to face the camera when it is picked, tier 2+ plays a short joy flourish (its Charge, Attack or Shoot animation once, facing down, a
 * small hop) when it is happy or after good news (cheer), and the favourite partner at tier 3 stays near the player's focus instead of wandering far.
 * Flourishes are capped (BondConfig.ANIM.maxJoy), never happen in the edit mode (setQuiet), and with calm / reduced motion they are still: no hop, no
 * animation, only a small heart for a moment. The partner wears a small heart over its head.
 */
G.Park = G.Park || {};
G.Park.Residents = (() => {
  const M = () => G.Park.Map;
  const actors = new Map(); // resident id -> Actor
  let selected = 0;
  let away = new Set(); // ids currently on an expedition
  let ready = new Set(); // ids that can evolve right now (set by the UI): they wear a little badge
  let partnerId = 0; // the favourite partner (set by the UI): it wears a heart
  let follow = false; // ...and, at tier 3, stays near `focus`
  let focus = null; // the player's focus point in the world (the middle of the view), or null: the gate
  let quiet = false; // the edit mode (or a preview) is on: no flourishes
  const BC = () => G.Park.BondConfig;
  const tierOf = rec => G.Park.Partner.tierOf(rec.friend);
  const fx = []; // little particles: { x, y, vx, vy, life, max, col, size }

  // Weights of idle / wander / rest per personality.
  const MOOD = {
    Energetic: [1, 6, 1],
    Calm: [3, 2, 4],
    Shy: [3, 2, 4],
    Curious: [2, 5, 1],
    Protective: [3, 4, 1]
  };
  // Particle colour by skill effect, so each job is recognisable at a glance.
  const FX_COLOR = {
    clean: '#7fd0ff',
    berries: '#ff8ad8',
    comfort: '#ffb347',
    safety: '#ffe14d',
    capacity: '#d6b25c',
    coins: '#ffd23f',
    rest: '#9fe0a0',
    discount: '#c9d2de'
  };

  function burst(x, y, col, n = 6, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832,
        v = 20 + Math.random() * 30;
      fx.push({
        x,
        y: y - 14,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 25,
        life: 0.7 + Math.random() * 0.4,
        max: 1.1,
        col,
        size
      });
    }
  }

  class Actor {
    constructor(rec, at) {
      this.id = rec.id;
      this.dex = rec.dex;
      this.rec = rec;
      this.a = new G.Sprites.Animator(rec.dex, 1, !!rec.shiny); // the shiny sheets for a companion of a species Survivor owns shiny
      this.x = at.x;
      this.y = at.y;
      this.state = 'idle';
      this.t = 0.3 + Math.random() * 1.5;
      this.workT = 0;
      this.target = null;
      this.path = []; // corners to pass on the way to the target when a pond, a tree or an object is in the way (map.js route)
      this.next = 'idle';
      const spd = (G.DEX_BY[rec.dex] || {}).spd || 100;
      this.speed = 26 + spd * 0.17; // world units per second
      this.a.dir = Math.floor(Math.random() * 8);
      this.joy = null; // a joy flourish in progress: { t, calm }
      this.hop = 0; // the flourish's lift in world units
      this.joyIn = this.nextJoy();
    }

    nextJoy() {
      const r = BC().ANIM.joyEverySec;
      return r[0] + Math.random() * (r[1] - r[0]);
    }

    /** Starts a joy flourish when the bond rules allow it (see the header). `force` ignores the happiness (good news). → true when it started. */
    startJoy(force) {
      if (this.joy || (this.state !== 'idle' && this.state !== 'rest')) return false;
      const active = [...actors.values()].filter(a => a.joy).length;
      if (!G.Park.Partner.anim.joyReady(tierOf(this.rec), this.rec.happy, { force, edit: quiet, active })) return false;
      const calm = G.Park.Bubbles.calm();
      const has = n => G.Sprites.animName(this.dex, n, !!this.rec.shiny) === n;
      const anim = G.Park.Partner.anim.joyAnim(has);
      this.joy = { t: 0, calm };
      this.state = 'idle';
      this.a.dir = 0; // rows facing down: towards the player
      if (!calm && anim) this.a.play(anim);
      else this.a.loop('Idle');
      return true;
    }

    /** The player picked it: a friend sometimes turns to look at the player. */
    onSelect() {
      if (this.state !== 'idle' && this.state !== 'rest') return;
      if (G.Park.Partner.anim.face(tierOf(this.rec), Math.random())) this.a.dir = 0;
    }

    get hidden() {
      return this.state === 'away';
    }
    get h() {
      return G.Sprites.bodyHeight(this.dex);
    }

    /**
     * Starts walking to a point; `then` is the state to enter on arrival. On a big map the straight line is often blocked, so
     * the way round is planned first; a spot nobody can reach is given up at once (the resident thinks again).
     */
    walkTo(pt, then) {
      this.target = pt;
      this.next = then;
      this.state = 'walk';
      this.path = M().route(this.x, this.y, pt.x, pt.y);
      if (this.path === null) {
        this.path = [];
        if (then !== 'away') {
          this.state = 'idle';
          this.t = 0.6;
        }
      }
    }

    /** Picks what to do next. */
    decide() {
      const r = this.rec;
      if (away.has(this.id)) {
        this.walkTo(M().sites.gate[0], 'away');
        this.state = 'leave';
        return;
      }
      const sk = r.job && G.Park.Species.skill(r.dex);
      if (sk) {
        const list = M().sites[sk.site] || M().sites.meadow;
        if (list.length) {
          // Short site lists (the gate, the garden) would stack workers: spread them sideways.
          const site = list[this.id % list.length],
            off = list.length < 3 ? ((this.id % 3) - 1) * 14 : 0;
          this.walkTo(Object.assign({}, site, { x: site.x + off }), 'work');
          return;
        }
      }
      const w = MOOD[r.pers] || MOOD.Calm;
      let roll = Math.random() * (w[0] + w[1] + w[2]);
      if ((roll -= w[0]) < 0) {
        this.state = 'idle';
        this.t = 1.5 + Math.random() * 3;
        return;
      }
      if ((roll -= w[1]) < 0) {
        // Curious ones like the pond and the garden, Protective ones stay near the gate.
        let spot = null;
        if (follow && this.id === partnerId) spot = M().randomSpot((focus || M().sites.gate[0]).x, (focus || M().sites.gate[0]).y, Math.random, Math.max(20, BC().ANIM.followRadius - 40)); // a best friend stays close
        else if (r.pers === 'Curious' && Math.random() < 0.5) spot = G.U.pick(M().sites.pond.concat(M().sites.garden));
        else if (r.pers === 'Protective' && Math.random() < 0.5) spot = G.U.pick(M().sites.gate.concat(M().sites.meadow));
        else spot = M().randomSpot(this.x, this.y, Math.random);
        if (spot) {
          this.walkTo(spot, 'idle');
          return;
        }
        this.state = 'idle';
        this.t = 1;
        return;
      }
      const rest = M().sites.rest;
      if (rest.length) this.walkTo(rest[Math.floor(Math.random() * rest.length)], 'rest');
      else {
        this.state = 'rest';
        this.t = 4;
      }
    }

    arrive() {
      this.state = this.next;
      if (this.state === 'work') {
        this.workT = 0.6;
        if (this.target.dir != null) this.a.dir = this.target.dir;
      }
      if (this.state === 'rest') {
        this.t = 5 + Math.random() * 6;
        if (this.target.dir != null) this.a.dir = this.target.dir;
      }
      if (this.state === 'idle') this.t = 1 + Math.random() * 3;
      if (this.state === 'away') this.target = null;
    }

    update(dt) {
      this.a.update(dt);
      const s = this.state;
      if (s === 'away') return;
      // Marked as away (or called back) at any moment.
      if (away.has(this.id) && s !== 'leave') {
        this.decide();
        return;
      }
      if (this.joy) {
        const j = this.joy;
        j.t += dt * 1000;
        this.hop = j.calm ? 0 : Math.sin(Math.PI * Math.min(1, j.t / BC().ANIM.joyMs)) * BC().ANIM.hopPx;
        if (j.t >= BC().ANIM.joyMs) {
          this.joy = null;
          this.hop = 0;
          this.t = 1 + Math.random() * 2;
          this.joyIn = this.nextJoy();
        }
        return;
      }
      if (s === 'idle' || s === 'rest') {
        if (!quiet && tierOf(this.rec) >= BC().ANIM.joyTier && (this.joyIn -= dt) <= 0) {
          this.joyIn = this.nextJoy();
          if (this.startJoy(false)) return;
        }
      }
      if (s === 'idle') {
        this.a.loop('Idle');
        if ((this.t -= dt) <= 0) this.decide();
      } else if (s === 'rest') {
        this.a.loop('Idle', 0.4);
        if ((this.t -= dt) <= 0 || this.rec.job) this.decide();
      } else if (s === 'work') {
        this.a.loop('Idle');
        const sk = G.Park.Species.skill(this.dex);
        if (!this.rec.job || !sk) {
          this.decide();
          return;
        }
        if ((this.workT -= dt) <= 0) {
          this.workT = 2.4 + Math.random() * 1.6;
          this.a.play(sk.anim);
          const key = Object.keys(sk.fx)[0];
          burst(this.x + (Math.random() - 0.5) * 18, this.y - this.h * 0.6, FX_COLOR[key] || '#fff', 7);
        }
      } else {
        // walk / leave
        if (s === 'leave' && !away.has(this.id)) {
          this.decide(); // called back before reaching the gate
          return;
        }
        const t = this.path.length ? this.path[0] : this.target,
          dx = t.x - this.x,
          dy = t.y - this.y,
          d = Math.hypot(dx, dy);
        if (d < 4) {
          this.x = t.x;
          this.y = t.y;
          if (this.path.length) this.path.shift(); // a corner passed: on to the next
          else this.arrive();
          return;
        }
        this.a.dir = G.Sprites.dirFromAngle(Math.atan2(dy, dx));
        const speed = s === 'leave' ? this.speed * 1.8 : this.speed; // expedition teams hurry to the gate
        this.a.loop('Walk', speed / 48);
        const step = Math.min(d, speed * dt),
          nx = this.x + (dx / d) * step,
          ny = this.y + (dy / d) * step;
        // Stuck behind something: give up and think again.
        if (!M().walkable(nx, ny) && s !== 'leave') {
          this.state = 'idle';
          this.t = 0.4;
          return;
        }
        this.x = nx;
        this.y = ny;
      }
    }

    draw(ctx, t) {
      if (this.hidden) return;
      G.Sprites.drawShadow(ctx, this.dex, this.x, this.y);
      if (selected === this.id) {
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(this.x, this.y, 20, 8, 0, 0, 6.2832);
        ctx.stroke();
        // Name plate above the head while selected.
        const label = G.Park.nameOf(this.rec);
        ctx.font = 'bold 13px ' + G.FONT.sans;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0a1430';
        ctx.strokeText(label, this.x, this.y - this.h - 6);
        ctx.fillStyle = '#ffd23f';
        ctx.fillText(label, this.x, this.y - this.h - 6);
        ctx.textAlign = 'start';
      }
      this.a.draw(ctx, this.x, this.y - this.hop);
      // The favourite partner wears a small heart over its head (over the name plate while it is picked); a calm joy is a heart too.
      if (partnerId === this.id || (this.joy && this.joy.calm)) {
        const hy = this.y - this.h - (selected === this.id ? 26 : 10);
        G.Park.Bubbles.heart(ctx, this.x - (ready.has(this.id) ? 14 : 0), hy, t);
      }
      // A shiny resident glints a little (code-drawn, subtle; still when the player asked for calm): cosmetic only.
      if (this.rec.shiny && G.Park.ShinyFx) G.Park.ShinyFx.mark(ctx, this.x, this.y - this.h * 0.5, t, this.id, this.h);
      if (ready.has(this.id)) {
        // "Evolution ready": a bobbing green arrow over the head (a shape as well as a colour).
        const bob = Math.sin(t * 4 + this.id) * 2,
          by = this.y - this.h - (selected === this.id ? 28 : 16) + bob;
        ctx.fillStyle = 'rgba(10,20,50,.75)';
        ctx.beginPath();
        ctx.arc(this.x, by + 8, 11, 0, 6.2832);
        ctx.fill();
        G.Icons.draw(ctx, 'up', this.x - 8, by, 16);
      }
      if (this.state === 'rest') {
        ctx.fillStyle = '#e6f4ff';
        ctx.font = 'bold 12px Pixelify, sans-serif';
        const k = (t * 0.8 + this.id) % 1;
        ctx.globalAlpha = 1 - k;
        ctx.fillText('z', this.x + 10 + k * 6, this.y - this.h - k * 10);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------------- scene-level API ----------------

  /**
   * Makes sure there is exactly one Actor per resident of the ACTIVE park (`parkId`). New residents
   * appear at the gate; residents of other parks have no actor and cost nothing.
   */
  function sync(p, parkId, freshIds = []) {
    const here = p.residents.filter(r => r.park === parkId);
    const ids = new Set(here.map(r => r.id));
    for (const id of actors.keys()) if (!ids.has(id)) actors.delete(id);
    here.forEach((rec, i) => {
      let a = actors.get(rec.id);
      if (a && a.dex !== rec.dex) {
        // It evolved: a new sprite in the same spot, with a little sparkle.
        const old = a,
          spot = { x: old.x, y: old.y };
        a = new Actor(rec, spot);
        a.state = old.state === 'away' ? 'away' : 'idle';
        a.t = 0.8;
        actors.set(rec.id, a);
        burst(spot.x, spot.y, '#ffffff', 16, 4);
        return;
      }
      if (a) {
        a.rec = rec;
        return;
      }
      const fresh = freshIds.includes(rec.id),
        m = M();
      // Start-up residents are spread around the meadow; newcomers walk in through the gate.
      const at = fresh
        ? m.sites.gate[0]
        : m.randomSpot(m.sites.meadow[i % m.sites.meadow.length].x, m.sites.meadow[i % m.sites.meadow.length].y, Math.random, 80) ||
          m.sites.meadow[i % m.sites.meadow.length];
      a = new Actor(rec, at);
      actors.set(rec.id, a);
      if (away.has(rec.id))
        a.state = 'away'; // already out on an expedition: not in the scene
      else if (fresh) {
        burst(at.x, at.y, rec.shiny ? '#fff6c0' : '#ffd23f', rec.shiny ? 22 : 14, 4);
        a.decide();
      }
    });
  }

  /** Forgets the whole scene (a switch to another park): actors, particles and the selection. */
  function clear() {
    actors.clear();
    fx.length = 0;
    selected = 0;
  }

  /**
   * The map's layout changed (the edit mode placed, moved or removed something). A resident standing on a tile that is now blocked
   * steps to the nearest tile the gate can reach, and everybody picks a new destination, so nobody walks to a spot that is gone.
   */
  function revalidate() {
    const m = M(),
      sc = m.active;
    if (!sc) return;
    for (const a of actors.values()) {
      if (a.hidden) continue;
      if (!m.walkable(a.x, a.y)) {
        const tx = Math.floor(a.x / m.TS),
          ty = Math.floor(a.y / m.TS);
        search: for (let r = 1; r < 14; r++)
          for (let dy = -r; dy <= r; dy++)
            for (let dx = -r; dx <= r; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !sc.reach.has(tx + dx + "," + (ty + dy))) continue;
              a.x = (tx + dx) * m.TS + m.TS / 2;
              a.y = (ty + dy) * m.TS + m.TS - 6;
              break search;
            }
      }
      a.decide();
    }
  }

  /** The favourite partner (0 = none) and whether it follows the player's focus (tier 3): set by the UI after every change. */
  function setPartner(id, follows) {
    partnerId = id || 0;
    follow = !!follows && !!id;
  }
  /** The player's focus point in the world (the middle of the view); null falls back to the gate. */
  function setFocus(x, y) {
    focus = x == null ? null : { x, y };
  }
  /** The edit mode (or a preview) is on: no joy flourishes. A flourish in progress ends at once. */
  function setQuiet(on) {
    quiet = !!on;
    if (quiet) for (const a of actors.values()) if (a.joy) ((a.joy = null), (a.hop = 0));
  }
  /** Good news (a catch, a hatch, a request): the given residents (or all of them) of tier 2+ may cheer, whatever their mood. → how many started */
  function cheer(ids) {
    if (quiet) return 0;
    let n = 0;
    for (const a of actors.values()) if ((!ids || ids.includes(a.id)) && a.startJoy(true)) n++;
    return n;
  }
  /** Where a resident stands: { x, y, h, state } in world units (null when it is not in the scene). */
  function positionOf(id) {
    const a = actors.get(id);
    return a && !a.hidden ? { x: a.x, y: a.y - a.hop, h: a.h, state: a.state, marked: id === partnerId || id === selected } : null; // marked: a heart or a name plate is over its head
  }
  /** What every resident of the scene is doing: { id: state } (the chatter reads it). */
  function states() {
    const o = {};
    for (const a of actors.values()) if (!a.hidden) o[a.id] = a.state;
    return o;
  }
  /** How many joy flourishes are playing (the cap's counter, tests). */
  const joyCount = () => [...actors.values()].filter(a => a.joy).length;

  /** The residents that can evolve now (an "Evolution ready" badge is drawn over them). */
  function setReady(ids) {
    ready = new Set(ids);
  }

  /** Marks residents that left on an expedition; returning ones reappear at the gate. */
  function setAway(ids) {
    const next = new Set(ids);
    for (const id of away) {
      if (next.has(id)) continue;
      const a = actors.get(id);
      if (a && a.state === 'away') {
        const g = M().sites.gate[0];
        a.x = g.x;
        a.y = g.y;
        a.state = 'idle';
        a.t = 0.5;
        burst(g.x, g.y, '#9fe0a0', 8);
      }
    }
    away = next;
  }

  function update(dt) {
    for (const a of actors.values()) a.update(dt);
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 60 * dt;
      if (f.life <= 0) fx.splice(i, 1);
    }
  }

  function drawFx(ctx) {
    for (const f of fx) {
      ctx.globalAlpha = Math.min(1, (f.life / f.max) * 1.6);
      ctx.fillStyle = f.col;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
    }
    ctx.globalAlpha = 1;
  }

  /** The resident under a world-space point (feet-based hit box), or 0. */
  function pick(wx, wy) {
    let best = 0,
      bd = 1e9;
    for (const a of actors.values()) {
      if (a.hidden) continue;
      const cx = a.x,
        cy = a.y - a.h / 2,
        d = Math.hypot(wx - cx, (wy - cy) * 0.8);
      if (d < Math.max(20, a.h * 0.55) && d < bd) {
        bd = d;
        best = a.id;
      }
    }
    return best;
  }

  return {
    sync,
    clear,
    revalidate,
    setAway,
    setReady,
    update,
    drawFx,
    pick,
    burst,
    /** The residents to draw: all of them, or only those inside `view` (a world rect with a margin for their size). */
    drawables: view =>
      [...actors.values()].filter(a => !a.hidden && (!view || (a.x > view.x0 - 70 && a.x < view.x1 + 70 && a.y > view.y0 - 20 && a.y < view.y1 + 150))),
    setPartner,
    setFocus,
    setQuiet,
    cheer,
    positionOf,
    states,
    joyCount,
    actorOf: id => actors.get(id) || null,
    select(id) {
      selected = id;
      const a = actors.get(id);
      if (a) a.onSelect();
    },
    get selected() {
      return selected;
    }
  };
})();
