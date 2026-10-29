// Per-venue match format (kit, ball, sightscreens, circle, umpire dress) + bowler pun names. Visual only — never read by the sim.
// Venue ids stay subcontinent/english/aussie (sim multipliers live in config.js); display names are city-only pending licences.
export const FORMATS = {
  nets: {
    city: 'Nets', region: 'Club ground', format: 'Practice', fmtLabel: 'Practice nets · bowling machine or rabbit',
    ball: 0xc8102e, seam: 0xf2ece0, ballName: 'net ball', kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
    sightscreen: 0xf6f4ee, circle: false, umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
    scoreStyle: 'runs-first', boardLine: 'NETS', practice: true,
    blurb: 'Practice nets. No fielders, no running. Ghost shot map after every ball.'
  },
  subcontinent: {
    city: 'Kolkata', region: 'India', format: 'T20', fmtLabel: 'T20 · under lights',
    ball: 0xf4f1ea, seam: 0x8a8a8a, ballName: 'white ball',
    kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea } // Test whites everywhere for now (Nelson 16 Oct); T20 colours were { fielder: 0x1d3f8f, trim: 0xf2c230 }
   ,
    sightscreen: 0x0b0b0b, circle: true,
    umpire: { coat: 0x2a2f3a, trousers: 0x111111, sleeves: 0x2a2f3a, label: 'T20 shirt' },
    scoreStyle: 'runs-first',
    // In-world board seed (HUD stays runs-first). No real sponsor copy.
    boardLine: 'KOLKATA · T20',
    blurb: 'White ball under lights. Black sightscreens, 30-yard circle, spin on a dry deck.'
  },
  english: {
    city: 'London NW8', region: 'England', format: 'Test', fmtLabel: 'Test · Bucks red ball',
    ball: 0x8c1a1a, seam: 0xf2ece0, ballName: 'Bucks',
    kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
    sightscreen: 0xf6f4ee, circle: false,
    umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
    scoreStyle: 'runs-first',
    boardLine: 'LONDON NW8 · TEST',
    blurb: 'Red-ball Test. Cloud cover, Bucks swing and seam, white sightscreens.'
  },
  aussie: {
    city: 'Melbourne', region: 'Australia', format: 'Test', fmtLabel: 'Melbourne Test · Boomerang',
    ball: 0xc8102e, seam: 0xf2ece0, ballName: 'Boomerang',
    kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
    sightscreen: 0xf6f4ee, circle: false,
    umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
    // Australian grounds: wickets-first on the in-world board (approved); HUD stays 47/2.
    scoreStyle: 'wickets-first',
    boardLine: 'MELBOURNE · BOXING DAY',
    blurb: 'Melbourne Test. Hard deck, pace and bounce, 2/47 on the board.'
  }
};
FORMATS.village = {
  city: 'Nether Snuffling', region: 'England', format: '20 overs', fmtLabel: 'Village green · Bucks red ball',
  ball: 0x8c1a1a, seam: 0xf2ece0, ballName: 'Bucks', kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
  sightscreen: 0xf6f4ee, circle: false, umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
  scoreStyle: 'runs-first', boardLine: 'NETHER SNUFFLING CC',
  blurb: 'A Sunday on the green. A short rope, a slow and low pitch, deckchairs and a church spire.'
};
FORMATS.bridgetown = {
  city: 'Bridgetown', region: 'Barbados', format: 'T20', fmtLabel: 'T20 at sunset · Boomerang white ball',
  ball: 0xf4f1ea, seam: 0x8a8a8a, ballName: 'Boomerang white', kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
  sightscreen: 0x0b0b0b, circle: true, umpire: { coat: 0x2a2f3a, trousers: 0x111111, sleeves: 0x2a2f3a, label: 'T20 shirt' },
  scoreStyle: 'runs-first', boardLine: 'BRIDGETOWN · T20',
  blurb: 'A T20 at sunset. A big rope, a true pitch with pace and bounce, the sea past one end.'
};
// new-venues (2026-10-29): three free-play grounds (venue3d.js 'wellington', 'capetown', 'dharamsala'; config.js venues, the same keys)
FORMATS.wellington = {
  city: 'Wellington', region: 'New Zealand', format: 'Test', fmtLabel: 'Test match · Boomerang Turf red ball',
  ball: 0x8c1a1a, seam: 0xf2ece0, ballName: 'Boomerang Turf', kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
  sightscreen: 0xf6f4ee, circle: false, umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
  scoreStyle: 'runs-first', boardLine: 'WELLINGTON · TEST',
  blurb: 'A Test on the bank in a crosswind. The flags show which way the ball will carry.'
};
FORMATS.capetown = {
  city: 'Cape Town', region: 'South Africa', format: 'Test', fmtLabel: 'Test match · Boomerang Turf red ball',
  ball: 0x8c1a1a, seam: 0xf2ece0, ballName: 'Boomerang Turf', kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
  sightscreen: 0xf6f4ee, circle: false, umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
  scoreStyle: 'runs-first', boardLine: 'CAPE TOWN · TEST',
  blurb: 'A Test under the flat-topped mountain. A quick, green deck with steep bounce.'
};
FORMATS.dharamsala = {
  city: 'Dharamsala', region: 'India', format: 'Test', fmtLabel: 'Test match · Boomerang Turf red ball',
  ball: 0x8c1a1a, seam: 0xf2ece0, ballName: 'Boomerang Turf', kit: { fielder: null, trim: null, batterCuff: 0xf5f2ea },
  sightscreen: 0xf6f4ee, circle: false, umpire: { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' },
  scoreStyle: 'runs-first', boardLine: 'DHARAMSALA · TEST',
  blurb: 'A Test at altitude under snow peaks. The thin air carries the big hits.'
};
export const getFormat = vid => FORMATS[vid] || FORMATS.aussie;

// Fictional rabbit puns on great bowlers. Base by bowler type, with per-venue overrides.
export const BOWLER_PUNS = {
  machine: 'Fred Truehutch', trundler: 'Glenn McGrass', quick: 'Dale Burrow',
  offspin: 'Muttiah Muralitwitch', express: 'Jasprit Binkrah', legspin: 'Shane Lawn', clubspin: 'Saqlain Mustard', mystery: 'Ajantha Mendisnack', bouncer: 'Shoaib Akhtail', // the registry (core/games.js) lists them in this order
  swingbowler: 'Pat Cummquat', tearaway: 'Kagiso Rhubarba', wristspin: 'Rashid Kale' // DEPTH.md section 6 (sixes-cast)
};
const VENUE_PUNS = {
  subcontinent: { offspin: 'Anil Crumble', quick: 'Wasim Hakram' },
  english: { trundler: 'Jimmy Andersprout', quick: 'Jimmy Andersprout' },
  aussie: { express: 'Curtly Ambush' }
};
// the free-play grounds' own bowlers (not daily grounds, so not in the registry's castAt)
const GROUND_PUNS = {
  village: { offspin: 'Monty Parsnipsar', clubspin: 'Jack Leachberry' },
  bridgetown: { express: 'Malcolm Marshmallow', quick: 'Joel Garnip', bouncer: 'Courtney Wallflower' },
  wellington: { quick: 'Richard Hadleek', trundler: 'Ewen Chatfennel' },
  capetown: { express: 'Allan Donaldduck', quick: 'Shaun Pollencount' },
  dharamsala: { quick: 'Ishant Sharmalade', legspin: 'Piyush Chawlaflower' }
};
export const bowlerPun = (id, vid) => (VENUE_PUNS[vid] && VENUE_PUNS[vid][id]) || (GROUND_PUNS[vid] && GROUND_PUNS[vid][id]) || BOWLER_PUNS[id] || id;

// Overwrite display labels at runtime (config.js is owned by the rules worker; ids unchanged).
export function applyVenueLabels(C0) {
  for (const id in FORMATS) {
    if (C0 && C0.venues && C0.venues[id]) {
      C0.venues[id].label = `${FORMATS[id].city} (${FORMATS[id].region})`;
    }
  }
}

/** Format an in-world scoreboard string for a venue (Melbourne = wickets-first). */
export function boardScore(vid, runs = 47, wickets = 2) {
  const F = getFormat(vid);
  return F.scoreStyle === 'wickets-first' ? `${wickets}/${runs}` : `${runs}/${wickets}`;
}
