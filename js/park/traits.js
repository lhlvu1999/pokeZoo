/* ============ traits.js — Pokemon Park: the inherited traits and where they act ============
 * One trait per Pokémon at most (`resident.trait`, an id of BreedingConfig.TRAITS), inherited from an egg and never visible as a
 * stat. Every effect is small and every hook is OPTIONAL: a Pokémon with no trait (the wild-caught and rescued ones, the starter)
 * gets exactly 1 from every function here, so nothing changes for them. The rules that use them:
 *
 *   friendMul   quick_bond      evolution.js (berries, expeditions, exchanges), park.js (the daily bond of a healthy park)
 *   xpMul       bright_mind     park.js gainXp
 *   jobMul      green_thumb     habitats.js effects (every number of the park skill of a resident on duty)
 *   homeRegen   swift_recovery  park.js tick (stamina per park day at home)
 *   restMul     swift_recovery  the camps of the walk (explore-host.js passes it; explore/camps.js reads it)
 *   cdMul       keen_scout      the abilities of the walk (explore-host.js passes it; explore/abilities.js reads it)
 *   happyAdd    sunny_mood      park.js tick (the happiness a Pokémon settles at)
 * The walk (js/explore) never imports this file: the host hands it plain numbers (`cdMul`, `restMul`) on the team members.
 */
G.Park = G.Park || {};
G.Park.Traits = (() => {
  const T = () => G.Park.BreedingConfig.TRAITS;
  const valid = (id) =>
    typeof id === "string" && Object.prototype.hasOwnProperty.call(T(), id);
  /** The trait definition of a resident (or an egg), or null. */
  const of = (r) => (r && valid(r.trait) ? T()[r.trait] : null);
  const has = (r, id) => !!r && r.trait === id && valid(id);

  /** Friendship multiplier. */
  const friendMul = (r) =>
    1 + ((has(r, "quick_bond") && T().quick_bond.friend) || 0);
  /** A friendship gain with the trait: a whole number stays whole (rounded half up), a fraction (the daily bond) stays exact. */
  const bond = (r, n) =>
    Number.isInteger(n) ? Math.round(n * friendMul(r)) : n * friendMul(r);
  const xpMul = (r) => 1 + ((has(r, "bright_mind") && T().bright_mind.xp) || 0);
  const jobMul = (r) =>
    1 + ((has(r, "green_thumb") && T().green_thumb.job) || 0);
  const homeRegen = (r) =>
    (has(r, "swift_recovery") && T().swift_recovery.home) || 0;
  const restMul = (r) =>
    1 + ((has(r, "swift_recovery") && T().swift_recovery.camp) || 0);
  const cdMul = (r) => 1 - ((has(r, "keen_scout") && T().keen_scout.cd) || 0);
  const happyAdd = (r) => (has(r, "sunny_mood") && T().sunny_mood.happy) || 0;

  return {
    valid,
    of,
    has,
    friendMul,
    bond,
    xpMul,
    jobMul,
    homeRegen,
    restMul,
    cdMul,
    happyAdd,
  };
})();
