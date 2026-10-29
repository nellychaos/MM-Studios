// The Sixes cast's own looks (art/POLISH.md): a fur tone and a build for each fielder and each bowler, so the fielding side reads
// as eleven rabbits and not one rabbit eleven times. Looks only: no sim, no position and no clip changes. Applied by rig.js
// setRabbitLook (the palette recoloured, no new draw call; the build is a factor on the family scale about the feet).
//
// Rules: the fielding side stays a side of white rabbits (SIXES-SPEC section 4), so every fur here is pale (lightness over 0.85):
// snow, cream, silver, fawn, blush, ash. None is the umpires' oat (#bfb3a7, darker and warmer) and none is near Scout's orange.
// The inner ears give a second tone. Builds stay small: the bowler's paw carries the ball to the sim's release point, so a bowler's
// height factor stays within 0.98-1.03; fielders may vary more (0.95-1.06).

// [fur, inner ear]
export const FIELD_FURS = [
  ['#f7f4ef', '#f2dcd6'],   // snow (the side's own colour)
  ['#f3e9d6', '#eecfbf'],   // cream
  ['#e8eaee', '#e6cfd3'],   // silver
  ['#f1e1c9', '#f0c9b2'],   // fawn
  ['#f6eeea', '#f2c6cb'],   // blush
  ['#e5e1d9', '#e4cdc2']    // ash
];
// [width, height]
const FIELD_BUILDS = [[1, 1], [1.06, 0.96], [0.95, 1.05], [1.03, 1.02], [0.97, 0.97], [1.07, 1.0], [0.96, 1.06], [1.02, 0.95], [0.98, 1.03], [1.05, 1.05], [1, 0.97]];

// fielder i of the side (the keeper is one of them): a tone and a build each, spread so that neighbours in the order differ in both
export function fielderLook(i) {
  return { fur: FIELD_FURS[(i * 4) % FIELD_FURS.length], build: FIELD_BUILDS[i % FIELD_BUILDS.length] };
}

// the bowlers (config.js cast ids): a build that fits the bowling, and a tone of their own
export const BOWLER_LOOKS = {
  machine:  { fur: FIELD_FURS[5], build: [1.04, 0.99] },   // the machine's minder: a solid club type
  trundler: { fur: FIELD_FURS[1], build: [1.08, 0.98] },   // club medium: a round build
  clubspin: { fur: FIELD_FURS[3], build: [1.03, 0.98] },
  quick:    { fur: FIELD_FURS[2], build: [0.97, 1.02] },   // a swing bowler: lean
  offspin:  { fur: FIELD_FURS[4], build: [0.97, 1.0] },
  bouncer:  { fur: FIELD_FURS[0], build: [1.06, 1.03] },   // the enforcer: broad and tall
  express:  { fur: FIELD_FURS[2], build: [0.95, 1.03] },   // the fastest: long and lean
  legspin:  { fur: FIELD_FURS[3], build: [1.0, 0.98] },
  mystery:  { fur: FIELD_FURS[4], build: [0.96, 0.98] },   // small and quick-wristed
  // DEPTH.md section 6 (sixes-cast)
  swingbowler: { fur: FIELD_FURS[1], build: [1.0, 1.02] },  // Pat Cummquat: the captain, square-shouldered and calm
  tearaway: { fur: FIELD_FURS[5], build: [0.94, 1.03] },    // Kagiso Rhubarba: all legs and spring
  wristspin: { fur: FIELD_FURS[3], build: [0.97, 0.99] }    // Rashid Kale: slight, quick arm
};
export const bowlerLook = id => BOWLER_LOOKS[id] || { fur: FIELD_FURS[0], build: [1, 1] };
