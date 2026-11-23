/* Specialist staff (design doc 8.3): hired account-wide once the reputation rank is met. Numbers only; rules in staff.js. */
G.Park = G.Park || {};
G.Park.StaffConfig = (() => {
  /** Effect keys (additive 0 = none, multipliers 1 = none). Bounds keep bonuses small. */
  const KEYS = {
    medic: { kind: "add", min: 0, max: 2, text: "stamina from medicine" },
    tripRest: { kind: "add", min: 0, max: 2, text: "stamina after a safe return" },
    migration: { kind: "mul", min: 1, max: 1.35, text: "seasonal migration weight" },
    event: { kind: "mul", min: 1, max: 1.5, text: "conservation event progress" },
  };

  /**
   * One row per specialist. Rank is the reputation rank that unlocks hiring (8.3). Upkeep is coins per park day for the whole roster
   * (summed in staff.js).
   */
  const STAFF = [
    {
      id: "ranger",
      rank: 2,
      name: "Park ranger",
      short: "Welcomes returning teams with a short rest.",
      cost: { coins: 120 },
      upkeep: 0.5,
      fx: { tripRest: 1 },
    },
    {
      id: "vet",
      rank: 3,
      name: "Veterinarian",
      short: "Medicine at home restores a little more stamina.",
      cost: { coins: 200 },
      upkeep: 0.75,
      fx: { medic: 1 },
    },
    {
      id: "naturalist",
      rank: 4,
      name: "Field naturalist",
      short: "Seasonal migrants are easier to meet on the trail.",
      cost: { coins: 320 },
      upkeep: 1,
      fx: { migration: 1.15 },
    },
    {
      id: "coordinator",
      rank: 5,
      name: "Conservation coordinator",
      short: "Conservation spotlights pay progress a little faster.",
      cost: { coins: 480 },
      upkeep: 1.25,
      fx: { event: 1.25 },
    },
  ];
  const BY_ID = Object.fromEntries(STAFF.map((s) => [s.id, s]));

  return { KEYS, STAFF, BY_ID };
})();