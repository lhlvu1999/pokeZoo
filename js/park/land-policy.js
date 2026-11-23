/* ============ land-policy.js — Pokemon Park: how much land a park has for buildings (design doc 22.5) ============
 * ONE SWITCH. `ACTIVE` below picks the policy; nothing else in the game needs to change when it is flipped:
 *
 *   'A'  Accept it. A park holds `total land - 1 (the habitat) - extra zones` buildings; the land of every biome is the table of
 *        size-config.js, so Forest, Cave, Cold Reserve, Swamp and Desert never hold five buildings (the player picks which to skip).
 *   'B'  (THE DEFAULT) One more land slot at the biome's LAST size step for every biome that would still be short of five buildings
 *        (Forest, Cave, Cold Reserve, Swamp and Desert today; any biome added later is covered by the same rule): the land of that
 *        step is raised until `1 + TARGET_BUILDINGS` slots exist, exactly the pattern the Desert's fifth slot started. Five buildings
 *        fit everywhere at the largest size; of the nine buildings a park still holds only five, plus no extra zone.
 *   'C'  The habitat is free. The main habitat no longer pays a land slot, so land is only for extra zones and buildings: a park holds
 *        `total land - extra zones` buildings (one more than A at every step). The tables are untouched and so are the maps (a building
 *        plot is reserved on the map for every building from the start, whatever the policy).
 *
 * What a flip does to a save that is already on disk: the repair of a save (park.js) keeps as many zones and buildings as the ACTIVE policy
 * allows for that biome and size, so land is never over-used. Flipping to a MORE generous policy (A to B, A or B to C) loses nothing. Flipping to
 * a LESS generous one (C to B or A, B to A) trims the last zone or building of a park that had used the extra slot, at its next load: decide
 * before a release, not after. (Nothing in a save names the policy it was made under.)
 *
 * Limits of C (and of the whole land model): zones and buildings still share one pool, so nine buildings never fit anywhere (the most
 * land any biome has is 7: Power Garden at its largest); a separate pool of building plots would be a table of its own, which this
 * module can grow into (`habitatCost`, `things`, `lastStepBonus` are the only places that know about it).
 */
G.Park = G.Park || {};
G.Park.LandPolicy = (() => {
  const ACTIVE = "B";
  const TARGET_BUILDINGS = 5; // policy B: the buildings every biome can hold at its largest size

  const POLICIES = {
    A: { id: "A", name: "Accept: the habitat takes a slot, no extra land", habitat: 1, ensure: 0 },
    B: { id: "B", name: "One more slot at the last size step where five buildings do not fit", habitat: 1, ensure: TARGET_BUILDINGS },
    C: { id: "C", name: "The habitat is free: land is for zones and buildings only", habitat: 0, ensure: 0 },
  };
  let active = POLICIES[ACTIVE] ? ACTIVE : "B";

  const pick = (id) => POLICIES[id] || POLICIES[active];

  /** The active policy id, or switches it (tests and the dev mode only: the game ships with ACTIVE). → the id that was active. */
  function use(id) {
    const before = active;
    if (id && POLICIES[id]) active = id;
    return before;
  }

  /** Land slots the main habitat takes (1, or 0 under C). */
  const habitatCost = (id) => pick(id).habitat;
  /** Zones and buildings a park of `total` land slots can hold. */
  const things = (total, id) => Math.max(0, total - habitatCost(id));

  /**
   * Land slots the policy adds at the biome's last size step: enough to reach `1 + TARGET` slots where the table is short of it, else 0.
   * `base` is the biome's land, `rows` the land its steps add up to, `step` the step of the park and `maxStep` the last one.
   */
  function lastStepBonus(base, rows, step, maxStep, id) {
    const p = pick(id);
    if (!p.ensure || !maxStep || step < maxStep) return 0;
    return Math.max(0, p.habitat + p.ensure - (base + rows));
  }

  return { ACTIVE, TARGET_BUILDINGS, POLICIES, use, get active() { return active; }, habitatCost, things, lastStepBonus };
})();
