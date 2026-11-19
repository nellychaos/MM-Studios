// MM Studios venues: one art style for every ground (spec: art/venues/STYLE.md). Realism falls off with distance from the play:
// the playing surface gets material detail (grain, wear, mowing, marks), everything behind the fence is flat, cel shaded and
// quieter the further it is from the ball. The module builds a whole venue as one group and gives the renderer its hooks.
//   buildVenue(THREE, surfaceKey, cfg, opts) -> { group, props, update(dt, state), updateScoreboard(score), setNet, cheer(v), env, info, dispose }
// surfaceKey: 'grass' | 'hard' | 'clay' | 'nyc' | 'carpet' (Smash) or 'kolkata' | 'nw8' | 'mcg' | 'nets' | 'village' | 'bridgetown' (Sixes; cfg may be {}).
// Coordinates: the sim is x across, y along the court, z up. three.js is y up, so sim (x, y, z) -> (x, z, -y).
// opts: { tier: 'phone' | 'desktop' (auto), base: asset folder, style: 'falloff' (default) | 'graphic' | 'real' (explorations),
//         scene, renderer, keyLight (the venue sets fog, clear colour and the key light when they are given) }
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';

// ---------------------------------------------------------------- shared look (the same numbers as the Scout model)
export const LOOK = { shadeFG: 0.62, shadeBG: 0.76, shadeCrowd: 0.70, rim: '#ffd2b0', outlinePx: 1.5 };
// the ball owns the yellow-green hue; nothing else in a venue may use it at high saturation (STYLE.md 4.1)
export const BALL = { color: '#e6ff3a', outline: '#1b2208', minPx: 6 };

// ---------------------------------------------------------------- the three Smash venues (invented names only, city labels)
const VENUES = {
  grass: {
    city: 'LONDON SW19', mood: 'late afternoon, soft sun', bgL: 0.22,
    sky: { top: '#6f93bf', mid: '#a9c0d6', horizon: '#e2e4da', cloud: '#f6f3ec', cloudShade: '#dfe3e6', cover: 0.42, sun: '#fff2d8', stars: 0 },
    sun: { dir: [-0.62, 0.56, 0.55], color: '#fff3e0' }, air: '#cdd6cf', fog: [70, 260],
    court: { surf: 0, a: '#3f7d34', b: '#4d8f3e', out: '#3f7d34', worn: '#b2a175', worn2: '#9a8860', line: '#e9e8de', stripe: 1.34, detailM: 1.6 },
    shadow: { c: 6.0, soft: 0.35, k: 0.45 },              // the stand on the sun side throws its shadow over the near corner
    stands: { seat: '#1f4a33', seat2: '#245039', riser: '#2c4638', aisle: '#55635a', wall: '#1b3f2c', trim: '#d9d3c0', roof: '#1f3e2e', roofUnder: '#252b27', rows: 18 },
    crowd: [['#e4ded2', 3], ['#cfc8bb', 3], ['#a9b4bf', 2], ['#8a97a6', 2], ['#c9a9a4', 1.5], ['#b3a07e', 1.5], ['#5e6d62', 2], ['#3c4652', 2], ['#7b6f8a', 0.6]],
    kit: { post: '#1c4a31', chair: '#1c4a31', bench: '#1c4a31', kids: '#2c4f8a', umpire: '#e8e2d4', outline: '#0f2418' },
    boards: { bg: '#1b3f2c', fg: '#ece6d2' }, score: { bg: '#143323', fg: '#f1ecdf', dim: '#8fae98', frame: '#ece6d2' },
    roof: 'truss', skyline: 'sw19', ivy: true, clock: true, flowers: true
  },
  hard: {
    city: 'MELBOURNE', mood: 'night session under the lights', bgL: 0.18,
    sky: { top: '#0a1330', mid: '#1b2f63', horizon: '#56598a', cloud: '#1d2c5a', cloudShade: '#142048', cover: 0.18, sun: '#000000', stars: 1, glow: '#c77a4f' },
    sun: { dir: [0.18, 0.95, 0.25], color: '#f4f6ff' }, air: '#1a2650', fog: [80, 230],
    court: { surf: 1, a: '#2f5f9e', b: '#2f5f9e', out: '#4f86c0', worn: '#3a6aa8', worn2: '#1c1c22', line: '#eeeee8', stripe: 0, detailM: 1.2 },
    shadow: null, pool: 0.22,
    stands: { seat: '#1d2f5c', seat2: '#22376a', riser: '#3c4668', aisle: '#59627f', wall: '#132247', trim: '#5fb6e0', roof: '#151d36', roofUnder: '#0e1428', rows: 18 },
    crowd: [['#e9e6e0', 3], ['#c6cbd6', 2], ['#5e7bb0', 2], ['#33456e', 2], ['#9fb4d0', 1.5], ['#d9a98a', 1], ['#b14e45', 0.6], ['#e6c86d', 0.4], ['#2a2f3d', 2]],
    kit: { post: '#16264d', chair: '#16264d', bench: '#16264d', kids: '#16264d', umpire: '#e8e2d4', outline: '#081026' },
    boards: { bg: '#0f1d40', fg: '#8fd3f2' }, score: { bg: '#0a1430', fg: '#ffffff', dim: '#6f8fc8', frame: '#5fb6e0' },
    roof: 'arch', skyline: 'melbourne', floods: true
  },
  clay: {
    city: 'PARIS', mood: 'golden late sun', bgL: 0.26,
    sky: { top: '#5d8cc8', mid: '#9fbbd8', horizon: '#f1dcbf', cloud: '#fbf1e2', cloudShade: '#e0c6aa', cover: 0.28, sun: '#ffe2b0', stars: 0 },
    sun: { dir: [0.74, 0.42, -0.30], color: '#ffe8c8' }, air: '#e8d6c0', fog: [70, 260],
    court: { surf: 2, a: '#b5603a', b: '#c98a63', out: '#b5603a', worn: '#9a4c2c', worn2: '#7f3d22', line: '#efe9de', stripe: 0, detailM: 1.4 },
    shadow: { c: 3.0, soft: 0.25, k: 0.40 },              // a low sun: the shadow covers the whole sun-side alley
    stands: { seat: '#2b4f3c', seat2: '#30573f', riser: '#6c675a', aisle: '#8a8270', wall: '#1f4532', trim: '#e9e0cc', roof: '#2a4a39', roofUnder: '#2a2f2a', rows: 14 },
    crowd: [['#f1ebe0', 4], ['#d9cfbf', 3], ['#2f3e5c', 2], ['#7d8fa8', 1.5], ['#c79a7c', 1.5], ['#a9a08d', 1.5], ['#5b4a3e', 1], ['#e2b9a6', 1], ['#3d5c48', 1]],
    kit: { post: '#1f4532', chair: '#1f4532', bench: '#1f4532', kids: '#2a3a5e', umpire: '#e8e2d4', outline: '#2a140a' },
    boards: { bg: '#1f4532', fg: '#efe6d3' }, score: { bg: '#18382a', fg: '#f3ecdd', dim: '#9fb3a0', frame: '#c98a63' },
    roof: 'open', skyline: 'paris', flags: true
  },
  // added 2026-10-22 (more content): a daylight hard court and an indoor carpet court. tex: the detail and wear maps to use
  nyc: {
    city: 'NEW YORK', mood: 'hot hazy afternoon, roof open', bgL: 0.24, tex: 'hard', skyCol: '#59606f',
    sky: { top: '#4f86c4', mid: '#9dbbd6', horizon: '#e6e1d2', cloud: '#f7f4ec', cloudShade: '#dedfe0', cover: 0.12, sun: '#fff1d0', stars: 0 },
    sun: { dir: [0.62, 0.6, -0.5], color: '#fff1d8' }, air: '#dcd8cc', fog: [90, 300],
    court: { surf: 1, a: '#5c4d96', b: '#5c4d96', out: '#3b6d6a', worn: '#6b5ca6', worn2: '#1c1c22', line: '#f3f1ea', stripe: 0, detailM: 1.2 },
    shadow: { c: 4.5, soft: 0.3, k: 0.45 },               // the high west stand shades the far side line
    stands: { seat: '#2a4f9a', seat2: '#2f58a8', riser: '#384561', aisle: '#6b7389', wall: '#1d2a4a', trim: '#c9cfdb', roof: '#d3d6dc', roofUnder: '#5b6070', rows: 24, rise: 0.5 },
    crowd: [['#f1ede4', 4], ['#d7dbe2', 2], ['#7fa6d6', 2], ['#2f3b55', 2], ['#d98f8f', 1], ['#c9b48a', 1.5], ['#6a5a8a', 1], ['#3d4a3d', 1]],
    kit: { post: '#252a40', chair: '#252a40', bench: '#252a40', kids: '#4a3d80', umpire: '#e8e2d4', outline: '#120d24' },
    boards: { bg: '#241d45', fg: '#e9e4ff' }, score: { bg: '#14102b', fg: '#ffffff', dim: '#9a92c8', frame: '#c9cfdb' },
    roof: 'ring', skyline: 'nyc', planes: true
  },
  carpet: {
    city: 'STOCKHOLM', mood: 'indoor winter session', bgL: 0.12, indoor: true,
    sky: { top: '#050608', mid: '#0b0d12', horizon: '#15171e', cloud: '#0b0d12', cloudShade: '#0b0d12', cover: 0, sun: '#000000', stars: 0 },
    sun: { dir: [0.12, 1.0, 0.18], color: '#f3f5ff' }, air: '#0e1016', fog: [60, 170],
    court: { surf: 1, a: '#2f6f73', b: '#2f6f73', out: '#2a3239', worn: '#3a7c80', worn2: '#1a1d22', line: '#f2f1ea', stripe: 0, detailM: 0.9, sheen: 0.12 },
    shadow: null, pool: 0.32,
    stands: { seat: '#1b1d24', seat2: '#1f2129', riser: '#2a2d36', aisle: '#3a3e48', wall: '#1a1c22', trim: '#d9c7a4', roof: '#0c0d11', roofUnder: '#0c0d11', rows: 16, back: '#c9b48e' },
    crowd: [['#d9d6cf', 2], ['#9aa3b0', 2], ['#3b4252', 3], ['#1f2430', 3], ['#6f88a8', 1.5], ['#a8584f', 0.8], ['#e0d6c0', 1], ['#4a5a4a', 1]],
    kit: { post: '#1a1c22', chair: '#1a1c22', bench: '#b9a47e', kids: '#2f6f73', umpire: '#e8e2d4', outline: '#05070a' },
    boards: { bg: '#0b0d12', fg: '#7fe0e6' }, score: { bg: '#07080b', fg: '#ffffff', dim: '#7fa3a6', frame: '#d9c7a4' },
    roof: 'indoor', skyline: null, rig: true
  },
  // added 2026-10-29 (new-venues, DEPTH.md section 6): a clay court above a harbour, and an indoor hard court with a blossom banner
  montecarlo: {
    city: 'MONTE CARLO', mood: 'bright Mediterranean afternoon', bgL: 0.3, tex: 'clay', skyCol: '#7d8a80',
    sky: { top: '#3f7fc8', mid: '#8fb8de', horizon: '#e3e8e6', cloud: '#fbfaf6', cloudShade: '#e2e6ea', cover: 0.12, sun: '#fff4dc', stars: 0 },
    sun: { dir: [0.45, 0.82, -0.35], color: '#fff6e6' }, air: '#d9e3e6', fog: [90, 300],
    court: { surf: 2, a: '#c46a3c', b: '#d6905f', out: '#c46a3c', worn: '#a8552f', worn2: '#8a4424', line: '#f3eee4', stripe: 0, detailM: 1.4 },
    shadow: { c: 4.0, soft: 0.3, k: 0.42 },
    stands: { seat: '#2f6a5a', seat2: '#357462', riser: '#d9cfb8', aisle: '#b9ae96', wall: '#244f43', trim: '#f1ebdd', roof: '#2a5c4e', roofUnder: '#2a2f2a', rows: 9 },
    crowd: [['#f4efe4', 4], ['#dfe6ee', 2], ['#8fb3d9', 2], ['#2f3e5c', 1.5], ['#e8c9b0', 1.5], ['#c9a56e', 1], ['#5d7f6e', 1], ['#d6a0a8', 0.8]],
    kit: { post: '#244f43', chair: '#244f43', bench: '#244f43', kids: '#2f4a7a', umpire: '#e8e2d4', outline: '#2a140a' },
    boards: { bg: '#244f43', fg: '#f1ebdd' }, score: { bg: '#1b3d34', fg: '#f4efe4', dim: '#9fbcae', frame: '#d6905f' },
    roof: 'open', skyline: 'monaco', flags: true, flagCols: ['#f1ebdd', '#3f7fc8', '#2f6a5a'], harbour: 2.12
  },
  tokyo: {
    city: 'TOKYO', mood: 'indoor arena, lights from the roof', bgL: 0.14, indoor: true, tex: 'hard',
    sky: { top: '#060709', mid: '#0c0e14', horizon: '#171923', cloud: '#0c0e14', cloudShade: '#0c0e14', cover: 0, sun: '#000000', stars: 0 },
    sun: { dir: [-0.1, 1.0, 0.12], color: '#fff8f0' }, air: '#111219', fog: [60, 170],
    court: { surf: 1, a: '#34508f', b: '#34508f', out: '#3d7a6b', worn: '#40609e', worn2: '#1c1c22', line: '#f2f1ea', stripe: 0, detailM: 1.1, sheen: 0.6 },
    shadow: null, pool: 0.28,
    stands: { seat: '#232a45', seat2: '#27304d', riser: '#2c3450', aisle: '#454c63', wall: '#1c2238', trim: '#c8463a', roof: '#0d0e13', roofUnder: '#0d0e13', rows: 16, back: '#d4c3a0' },
    crowd: [['#e6e2da', 2.5], ['#b9c0cc', 2], ['#3b4258', 3], ['#1f2433', 3], ['#e8b7c4', 1.2], ['#6f88a8', 1.5], ['#f2ece0', 1], ['#4a5a4a', 0.8]],
    kit: { post: '#1c2238', chair: '#1c2238', bench: '#c8463a', kids: '#34508f', umpire: '#e8e2d4', outline: '#05070a' },
    boards: { bg: '#1c2238', fg: '#f3c4d2' }, score: { bg: '#0b0d16', fg: '#ffffff', dim: '#c99aa8', frame: '#c8463a' },
    roof: 'indoor', skyline: null, rig: 'halo', led: '#f3c4d2', blossom: true
  }
};
// ---------------------------------------------------------------- the Sixes grounds: the same style on a cricket ground (SIXES-SPEC.md)
// The pitch and the creases get the material detail; the outfield is mown grass with less detail; the bowl and crowd are stylised.
// field: half extents of the boundary (m). screen: the sightscreen colour, the contrast device for the ball (white ball: black).
Object.assign(VENUES, {
  kolkata: {
    sport: 'cricket', city: 'KOLKATA', mood: 'T20 under lights', bgL: 0.17, field: { rx: 63, ry: 69 }, ball: 'white', screen: '#101116',
    sky: { top: '#0a0f26', mid: '#18214c', horizon: '#4d4262', cloud: '#1a2250', cloudShade: '#141b42', cover: 0.12, sun: '#000000', stars: 1, glow: '#cf8a4c' },
    sun: { dir: [0.12, 0.95, 0.25], color: '#f6f4ff' }, air: '#1c2146', fog: [140, 360], skyCol: '#05070f',
    breeze: { x: 1.5, y: 1.2 }, lampGlow: 1.0, court: { surf: 3, mow: 2, a: '#3c7a34', b: '#48893c', out: '#3c7a34', worn: '#b9a77a', worn2: '#7f6c48', line: '#f1f0ea', stripe: 3.2, detailM: 1.6, pitch: '#cdb68a', pitch2: '#ad9466', live: 0.12, circle: 27.43 },
    shadow: null, pool: 0.12,
    stands: { seat: '#25305a', seat2: '#2a3666', riser: '#363f63', aisle: '#4f5878', wall: '#141c3c', trim: '#7fa8d8', roof: '#141a33', roofUnder: '#0e1328', rows: 16 },
    crowd: [['#e9e6e0', 3], ['#c9ced8', 2], ['#3d6fb3', 2.5], ['#2a3f73', 2], ['#9fb4d0', 1.5], ['#d29a55', 1], ['#7a4f8f', 0.6], ['#2a2f3d', 2]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#081026', rope: '#dfe6f2' },
    boards: { bg: '#121a3a', fg: '#9fc6ef' }, score: { bg: '#0a1230', fg: '#ffffff', dim: '#7f97c8', frame: '#7fa8d8' },
    skyline: 'kolkata', pylons: 4
  },
  nw8: {
    sport: 'cricket', city: 'LONDON NW8', mood: 'Test match, cloud cover', bgL: 0.24, field: { rx: 61, ry: 67 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#8696ab', mid: '#b1bac4', horizon: '#dcdcd5', cloud: '#eeeee9', cloudShade: '#c6cacd', cover: 0.72, sun: '#fff6e2', stars: 0 },
    sun: { dir: [-0.45, 0.72, 0.52], color: '#f3f1e8' }, air: '#c8ccc6', fog: [140, 360], skyCol: '#3a4d41',
    breeze: { x: -1.8, y: 0.8 }, court: { surf: 3, a: '#4a873c', b: '#589846', out: '#4a873c', worn: '#b3a37a', worn2: '#7d6c4b', line: '#f1f0ea', stripe: 3.0, detailM: 1.6, pitch: '#b9ae80', pitch2: '#9a8d5e', live: 0.6, circle: 0 },
    shadow: { c: 40, soft: 2.0, k: 0.22 },
    stands: { seat: '#d9d3c3', seat2: '#cfc8b6', riser: '#e8e3d6', aisle: '#bdb6a3', wall: '#2c4a38', trim: '#ece6d2', roof: '#d6d0c0', roofUnder: '#8a8a82', rows: 13 },
    crowd: [['#efe9dc', 3], ['#cfc8bb', 2], ['#a9b4bf', 2], ['#3c4652', 2], ['#c79a92', 1.2], ['#b3a07e', 1.5], ['#5e6d62', 2], ['#8a3f3a', 0.6]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#14261b', rope: '#efe9dc' },
    boards: { bg: '#2c4a38', fg: '#ece6d2' }, score: { bg: '#1f3a2b', fg: '#f1ecdf', dim: '#9fb3a0', frame: '#ece6d2' },
    skyline: 'sw19', pavilion: true
  },
  nets: {
    sport: 'cricket', nets: true, bank: true, noScore: true, city: 'SCOUT NETS', mood: 'club practice nets', bgL: 0.26, field: { rx: 34, ry: 44 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#3f7fc8', mid: '#86b3df', horizon: '#dbe6ea', cloud: '#f7f7f4', cloudShade: '#dfe5ea', cover: 0.3, sun: '#fff4dc', stars: 0 },
    sun: { dir: [-0.4, 0.8, 0.45], color: '#fff6e6' }, air: '#c9d6de', fog: [120, 330], skyCol: '#3d5a45',
    court: { surf: 3, a: '#4f8f3c', b: '#5c9e46', out: '#4f8f3c', worn: '#b9a77a', worn2: '#7b6845', line: '#f1f0ea', stripe: 2.6, detailM: 1.6, pitch: '#c9b585', pitch2: '#a48e5f', live: 0.35, circle: 0 },
    shadow: null,
    stands: { seat: '#3f7a35', seat2: '#478640', riser: '#3f7a35', aisle: '#3f7a35', wall: '#2f5a3c', trim: '#e9e3d0', roof: '#2f5a3c', roofUnder: '#2a2f2a', rows: 0, bank: '#4a8a3a' },
    crowd: [['#efe9dc', 1]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#14261b', rope: '#efe9dc', poles: '#2b3b30', net: '#3a4146' },
    boards: { bg: '#2c4a38', fg: '#ece6d2' }, score: { bg: '#1f3a2b', fg: '#f1ecdf', dim: '#9fb3a0', frame: '#ece6d2' },
    skyline: 'sw19', clubhouse: true
  },
  mcg: {
    sport: 'cricket', city: 'MELBOURNE', mood: 'Test match, hot clear day', bgL: 0.22, field: { rx: 66, ry: 72 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#3f7fc8', mid: '#86b3df', horizon: '#dbe6ea', cloud: '#f7f7f4', cloudShade: '#dfe5ea', cover: 0.18, sun: '#fff4dc', stars: 0 },
    sun: { dir: [0.35, 0.86, 0.3], color: '#fff6e6' }, air: '#c9d6de', fog: [140, 380], skyCol: '#4f6178',
    breeze: { x: 2.2, y: -0.6 }, court: { surf: 3, mow: 1, a: '#4f8f3c', b: '#5c9e46', out: '#4f8f3c', worn: '#c2b088', worn2: '#8b7650', line: '#f1f0ea', stripe: 3.4, detailM: 1.6, pitch: '#d3bf92', pitch2: '#b29b6c', live: 0.22, circle: 0 },
    shadow: { c: 46, soft: 1.5, k: 0.3 },
    stands: { seat: '#2b3a5a', seat2: '#30416a', riser: '#4a5470', aisle: '#69728a', wall: '#1d2a48', trim: '#d9dde6', roof: '#e2e4e8', roofUnder: '#6f7686', rows: 17 },
    crowd: [['#efeae0', 3], ['#d8d3c8', 2], ['#3a5f9e', 2], ['#9fb4d0', 1.5], ['#c9a98a', 1.5], ['#e2d29a', 0.6], ['#3a4250', 2], ['#7d8fa8', 1.5]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#101a30', rope: '#efe9dc' },
    boards: { bg: '#1d2a48', fg: '#d9e6f5' }, score: { bg: '#121c33', fg: '#ffffff', dim: '#8fa6c8', frame: '#d9dde6' },
    skyline: 'melbourne', pylons: 6
  },
  // added 2026-10-22 (more content): an English village green and a Caribbean ground at sunset
  village: {
    sport: 'cricket', city: 'NETHER SNUFFLING', mood: 'village green, Sunday afternoon', bgL: 0.26, field: { rx: 50, ry: 54 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#4f86c4', mid: '#9dbbd6', horizon: '#e6e6d8', cloud: '#f7f7f4', cloudShade: '#dfe5ea', cover: 0.3, sun: '#fff4dc', stars: 0 },
    sun: { dir: [-0.55, 0.7, 0.45], color: '#fff3de' }, air: '#dcdcd0', fog: [120, 330], skyCol: '#45663f',
    court: { surf: 3, a: '#5a9a42', b: '#67a84d', out: '#5a9a42', worn: '#bfae7c', worn2: '#7d6a45', line: '#f1f0ea', stripe: 2.4, detailM: 1.6, pitch: '#c4b07c', pitch2: '#a08a58', live: 0.5, circle: 0 },
    shadow: null,
    stands: { seat: '#3f7a35', seat2: '#478640', riser: '#3f7a35', aisle: '#3f7a35', wall: '#2f5a3c', trim: '#e9e3d0', roof: '#2f5a3c', roofUnder: '#2a2f2a', rows: 0, bank: '#5a9443' },
    crowd: [['#f3efe6', 3], ['#d8cfbf', 2], ['#8fa9c8', 2], ['#c97f7f', 1], ['#3c4652', 1.5], ['#e2cf8a', 1], ['#6f8f6a', 1], ['#9a7fb0', 0.6]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#1d2a17', rope: '#efe9dc' },
    boards: { bg: '#2c4a38', fg: '#ece6d2' }, score: { bg: '#20291e', fg: '#f4f1e8', dim: '#a8b89a', frame: '#cdb98f' },
    bank: true, picnic: true, skyline: 'village', villagePav: true, oaks: true, scoreHut: true
  },
  bridgetown: {
    sport: 'cricket', city: 'BRIDGETOWN', mood: 'T20 at sunset, lights on', bgL: 0.2, field: { rx: 64, ry: 68 }, ball: 'white', screen: '#101116',
    sky: { top: '#5d6a9e', mid: '#a58fb0', horizon: '#f2c7a6', cloud: '#f6d9c4', cloudShade: '#b994a4', cover: 0.25, sun: '#ffcf94', stars: 0 },
    sun: { dir: [0.8, 0.2, -0.55], color: '#ffd6b0' }, air: '#c49a9a', fog: [140, 380], skyCol: '#2c4a3a',
    breeze: { x: 2.6, y: 1.0 }, lampGlow: 0.5, court: { surf: 3, mow: 2, a: '#4f9a3a', b: '#5cab44', out: '#4f9a3a', worn: '#c9b98a', worn2: '#8a7550', line: '#f1f0ea', stripe: 3.0, detailM: 1.6, pitch: '#e0cfa0', pitch2: '#c2ad7a', live: 0.08, circle: 27.43 },
    shadow: null, pool: 0.08,
    stands: { seat: '#3b7f9a', seat2: '#4a8fa8', riser: '#d9d2c0', aisle: '#a8a294', wall: '#1f5a6a', trim: '#f2ece0', roof: '#e9a091', roofUnder: '#5a4a48', rows: 9, bank: '#4f9a3a' },
    crowd: [['#f2ece0', 2.5], ['#3fa7d6', 2], ['#e76f8a', 1.5], ['#2a9d8f', 1.5], ['#8e5ea2', 1], ['#264653', 2], ['#d9c8a9', 1.5], ['#c1121f', 0.6]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#101a24', rope: '#f2ece0' },
    boards: { bg: '#14324a', fg: '#ffe8c2' }, score: { bg: '#0f2436', fg: '#ffffff', dim: '#9fc3d8', frame: '#f2ece0' },
    roof: 'canopy', skyline: 'caribbean', pylons: 4, sea: true, palms: true
  },
  // added 2026-10-29 (new-venues, DEPTH.md section 6): a windy bank ground, a ground under a flat-topped mountain, and a hill ground under snow peaks
  wellington: {
    sport: 'cricket', city: 'WELLINGTON', mood: 'Test match, a strong crosswind', bgL: 0.25, field: { rx: 60, ry: 64 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#5d86b4', mid: '#a3bcd2', horizon: '#dfe4e2', cloud: '#f4f4f0', cloudShade: '#c4ccd3', cover: 0.55, sun: '#fff6e2', stars: 0 },
    sun: { dir: [-0.5, 0.7, 0.5], color: '#f6f3ea' }, air: '#cdd5d8', fog: [140, 360], skyCol: '#4c6650',
    court: { surf: 3, a: '#4b8c3f', b: '#59a049', out: '#4b8c3f', worn: '#b6a67a', worn2: '#7c6a48', line: '#f1f0ea', stripe: 3.0, detailM: 1.6, pitch: '#c8bc88', pitch2: '#a89a68', live: 0.5, circle: 0 },
    shadow: null,
    stands: { seat: '#e4e1d8', seat2: '#d8d4c8', riser: '#eeebe3', aisle: '#c2beb2', wall: '#2f4f44', trim: '#eeebe3', roof: '#d9dcde', roofUnder: '#6f7478', rows: 0, bank: '#559447' },
    crowd: [['#f1ece2', 2.5], ['#2b3a55', 2], ['#cfd6de', 2], ['#7d97b4', 1.5], ['#3c4652', 2], ['#e2cf8a', 1], ['#6f8f6a', 1], ['#9a7fb0', 0.5]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#14261b', rope: '#efe9dc' },
    boards: { bg: '#2f4f44', fg: '#eeebe3' }, score: { bg: '#1f342d', fg: '#f4f1e8', dim: '#a5b8ad', frame: '#eeebe3' },
    bank: true, picnic: true, scoreHut: true, bankStand: Math.PI, windFlags: true, skyline: 'wellington', wind: { x: 6, y: 0 }
  },
  capetown: {
    sport: 'cricket', city: 'CAPE TOWN', mood: 'Test match, clear afternoon', bgL: 0.24, field: { rx: 64, ry: 70 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#3d7cc6', mid: '#86b3df', horizon: '#dde6ea', cloud: '#fbfaf6', cloudShade: '#dfe5ea', cover: 0.14, sun: '#fff4dc', stars: 0 },
    sun: { dir: [0.4, 0.8, 0.45], color: '#fff6e6' }, air: '#cfdbe2', fog: [140, 380], skyCol: '#4f6a52',
    breeze: { x: -2.4, y: -1.2 }, court: { surf: 3, mow: 1, a: '#4c8f3b', b: '#5aa046', out: '#4c8f3b', worn: '#bfae84', worn2: '#86724d', line: '#f1f0ea', stripe: 3.2, detailM: 1.6, pitch: '#ccb47e', pitch2: '#ab9566', live: 0.4, circle: 0 },
    shadow: { c: 44, soft: 1.5, k: 0.28 },
    stands: { seat: '#25476b', seat2: '#2a5078', riser: '#d9d4c6', aisle: '#a8a294', wall: '#1d3a57', trim: '#e9e6dc', roof: '#e4e2dc', roofUnder: '#6f7686', rows: 11, bank: '#4f9443' },
    crowd: [['#f2ede2', 3], ['#3f7a52', 2], ['#e5c85a', 1.5], ['#2a4f7a', 2], ['#d9d3c6', 2], ['#9fb4d0', 1.5], ['#3c4652', 1.5], ['#b9a27a', 0.8]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#101a24', rope: '#efe9dc' },
    boards: { bg: '#1d3a57', fg: '#e9e6dc' }, score: { bg: '#132a40', fg: '#ffffff', dim: '#93acc8', frame: '#e9e6dc' },
    roof: 'truss', scoreHut: true, skyline: 'capetown', mountain: Math.PI / 2 - 0.38, openAt: Math.PI / 2, openW: 0.62, pylons: 4   // the bowler's end is +y in the venue frame (the far scoreboard's end): a grass bank there, the mountain behind it to one side
  },
  dharamsala: {
    sport: 'cricket', city: 'DHARAMSALA', mood: 'Test match, mountain light', bgL: 0.24, field: { rx: 64, ry: 70 }, ball: 'red', screen: '#f2efe6',
    sky: { top: '#2f6fc8', mid: '#7fb0e6', horizon: '#dbe7f0', cloud: '#fbfbf8', cloudShade: '#dde4ec', cover: 0.16, sun: '#fff6e6', stars: 0 },
    sun: { dir: [0.3, 0.85, 0.42], color: '#fffaf0' }, air: '#d3e0ea', fog: [140, 380], skyCol: '#36513e',
    breeze: { x: 1.8, y: -1.4 }, court: { surf: 3, mow: 1, a: '#4f9a42', b: '#5dab4d', out: '#4f9a42', worn: '#c4b286', worn2: '#89744f', line: '#f1f0ea', stripe: 3.0, detailM: 1.6, pitch: '#d2bc88', pitch2: '#b19b6a', live: 0.25, circle: 0 },
    shadow: { c: 44, soft: 1.4, k: 0.3 },
    stands: { seat: '#2d5aa8', seat2: '#2a52a0', riser: '#d8d2c4', aisle: '#a8a294', wall: '#24364f', trim: '#ece8de', roof: '#5f6f86', roofUnder: '#3a4048', rows: 10, bank: '#55a048', bays: ['#2d5aa8', '#e0b23c', '#2f8f6a', '#4f7fc0', '#7a4fa0'] },
    crowd: [['#f3eee4', 3], ['#2d5aa8', 2], ['#e0b23c', 1.2], ['#3c4652', 2], ['#d9d3c6', 2], ['#8fb3d9', 1.5], ['#2f8f6a', 1], ['#a87fb8', 0.6]],
    kit: { stumps: '#efe8d8', umpire: '#e8e2d4', outline: '#101a24', rope: '#efe9dc' },
    boards: { bg: '#24364f', fg: '#ece8de' }, score: { bg: '#172538', fg: '#ffffff', dim: '#93acc8', frame: '#ece8de' },
    roof: 'canopy', canopyCols: ['#5f6f86', '#3f5a80', '#7f8fa6', '#2d5aa8'], scoreHut: true, skyline: 'himalaya', peaks: Math.PI / 2, openAt: Math.PI / 2, openW: 0.7   // the peaks behind the far sightscreen (the bowler's end, +y in the venue frame), over a grass bank there
  }
});
// ---------------------------------------------------------------- atmosphere: the one photoreal layer of the background (STYLE.md 4.1)
// photo: a tone-mapped CC0 HDRI (upper hemisphere, sky_<photo>_2k/4k.webp); az/el: its sun in the three.js frame (convert_skies.py);
// air: the colour just above its horizon (fog, skyline). proc: the three.js Sky addon plus a lit cloud layer, baked once to a cube.
const ATMOS = {
  grass: { photo: 'sw19', az: 0.528, el: 0.405, air: '#888c95', overcast: true, sunColor: '#f1efe9', shadowK: 0.22, shadowSoft: 1.6,
    proc: { el: 0.42, turbidity: 9, rayleigh: 1.0, mie: 0.02, mieG: 0.75, cover: 0.82, sharp: 0.55, lum: 0.85, exposure: 0.62 } },
  hard: { photo: 'melbourne_night', az: 0.626, el: null, air: '#2f3441', night: true,
    proc: { el: -0.3, turbidity: 2, rayleigh: 0.5, mie: 0.005, mieG: 0.8, cover: 0.5, sharp: 0.4, lum: 0.022, exposure: 1.0, night: true } },
  clay: { photo: 'paris', az: 0.65, el: 0.209, air: '#a0848b', sunColor: '#ffd6a0', shadowK: 0.45, shadowSoft: 0.4,
    proc: { el: 0.2, turbidity: 3.5, rayleigh: 2.6, mie: 0.006, mieG: 0.86, cover: 0.32, sharp: 0.3, lum: 1.1, exposure: 0.42 } },
  kolkata: { photo: 'melbourne_night', az: 0.626, el: null, air: '#2f3441', night: true,
    proc: { el: -0.3, turbidity: 2, rayleigh: 0.5, mie: 0.005, mieG: 0.8, cover: 0.45, sharp: 0.4, lum: 0.022, exposure: 1.0, night: true } },
  nw8: { photo: 'sw19', az: 0.528, el: 0.405, air: '#888c95', overcast: true, sunColor: '#f1efe9', shadowK: 0.18, shadowSoft: 4,
    proc: { el: 0.5, turbidity: 9, rayleigh: 1.0, mie: 0.02, mieG: 0.75, cover: 0.85, sharp: 0.55, lum: 0.85, exposure: 0.62 } },
  nets: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#c9d6de', sunColor: '#fff6e6',
    proc: { el: 0.9, turbidity: 2.5, rayleigh: 1.4, mie: 0.004, mieG: 0.85, cover: 0.3, sharp: 0.25, lum: 1.3, exposure: 0.45 } },
  mcg: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#c9d6de', sunColor: '#fff6e6', shadowK: 0.32, shadowSoft: 1.5,
    proc: { el: 1.05, turbidity: 2.5, rayleigh: 1.4, mie: 0.004, mieG: 0.85, cover: 0.18, sharp: 0.25, lum: 1.3, exposure: 0.45 } },
  // the new venues reuse the four photos with a grade (tint, saturation): no new downloads. Stockholm is indoors: no sky.
  nyc: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#dcd8cc', sunColor: '#fff0d4', shadowK: 0.4, shadowSoft: 0.5, tint: [1.06, 1.0, 0.9], sat: 0.8,
    proc: { el: 0.8, turbidity: 7, rayleigh: 1.2, mie: 0.012, mieG: 0.8, cover: 0.1, sharp: 0.3, lum: 1.2, exposure: 0.5 } },
  village: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#dedfd4', sunColor: '#fff3de', tint: [1.04, 1.02, 0.95], sat: 1.05,
    proc: { el: 0.75, turbidity: 3, rayleigh: 1.4, mie: 0.005, mieG: 0.85, cover: 0.35, sharp: 0.3, lum: 1.3, exposure: 0.45 } },
  bridgetown: { photo: 'paris', az: 0.65, el: 0.209, air: '#b88b8c', sunColor: '#ffd4a8', tint: [1.1, 0.95, 0.92], sat: 1.25,
    proc: { el: 0.18, turbidity: 4, rayleigh: 3.0, mie: 0.008, mieG: 0.88, cover: 0.35, sharp: 0.3, lum: 1.1, exposure: 0.42 } },
  // new-venues (2026-10-29): the same four photos, graded. Tokyo is indoors: no sky
  montecarlo: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#d6e1e6', sunColor: '#fff6e2', shadowK: 0.42, shadowSoft: 0.4, tint: [1.0, 1.02, 1.05], sat: 1.15,
    proc: { el: 0.85, turbidity: 2.2, rayleigh: 1.5, mie: 0.004, mieG: 0.85, cover: 0.12, sharp: 0.25, lum: 1.3, exposure: 0.46 } },
  wellington: { photo: 'sw19', az: 0.528, el: 0.405, air: '#9aa3ab', overcast: true, sunColor: '#f4f2ea', shadowK: 0.2, shadowSoft: 3, tint: [0.97, 1.0, 1.05], sat: 1.05,
    proc: { el: 0.5, turbidity: 6, rayleigh: 1.2, mie: 0.012, mieG: 0.78, cover: 0.6, sharp: 0.45, lum: 1.0, exposure: 0.55 } },
  capetown: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#cfdbe2', sunColor: '#fff3de', shadowK: 0.3, shadowSoft: 1.5, tint: [1.04, 1.01, 0.95], sat: 1.05,
    proc: { el: 0.95, turbidity: 2.5, rayleigh: 1.4, mie: 0.004, mieG: 0.85, cover: 0.14, sharp: 0.25, lum: 1.3, exposure: 0.45 } },
  dharamsala: { photo: 'melbourne_day', az: 0.626, el: 0.749, air: '#d3e0ea', sunColor: '#fffaf0', shadowK: 0.32, shadowSoft: 1.3, tint: [0.95, 1.0, 1.08], sat: 1.18,
    proc: { el: 1.0, turbidity: 1.8, rayleigh: 1.6, mie: 0.003, mieG: 0.85, cover: 0.16, sharp: 0.25, lum: 1.35, exposure: 0.45 } }
};
// ---------------------------------------------------------------- light per venue: the colour grade (STYLE.md 4.3, art/POLISH.md)
// One grade per venue on every venue material (court, bowl, crowd, skyline, sky, fog and clear colour), never on Scout, the cast or the
// ball: Scout stays brand orange and the ball keeps its hue. In linear light: lift adds to the darks (a tint in the shadows), gain
// multiplies (a tint in the lights), sat is the saturation, con the contrast about mid grey (0.18). Small numbers: a grade, not a filter.
const GRADE = {
  grass:      { lift: [0.000, 0.006, 0.008], gain: [0.99, 1.00, 1.02], sat: 0.94, con: 0.94 },   // overcast afternoon: soft, a cool green shade
  hard:       { lift: [0.000, 0.006, 0.026], gain: [0.98, 1.00, 1.05], sat: 1.02, con: 1.10 },   // night under LED floods: blue shade, crisp
  clay:       { lift: [0.018, 0.004, 0.022], gain: [1.05, 1.00, 0.93], sat: 1.02, con: 1.04 },   // low evening sun: gold light, violet shade
  nyc:        { lift: [0.022, 0.019, 0.013], gain: [1.03, 1.00, 0.94], sat: 0.94, con: 0.92 },   // hot haze: lifted darks, warm, flat
  carpet:     { lift: [0.000, 0.010, 0.014], gain: [0.97, 1.00, 1.03], sat: 0.94, con: 1.12 },   // indoor arena: teal shade, a hard stage light
  kolkata:    { lift: [0.022, 0.010, 0.020], gain: [1.05, 1.00, 0.93], sat: 1.04, con: 1.06 },   // T20 night in a warm smog: sodium glow
  nw8:        { lift: [0.012, 0.014, 0.014], gain: [0.98, 1.00, 1.00], sat: 0.86, con: 0.92 },   // Test match under cloud: muted and soft
  nets:       { lift: [0.000, 0.006, 0.012], gain: [1.00, 1.01, 1.03], sat: 0.98, con: 1.00 },   // early nets: fresh, a little cool
  mcg:        { lift: [0.000, 0.000, 0.004], gain: [1.04, 1.02, 0.97], sat: 1.06, con: 1.07 },   // hot clear day: bright and punchy
  village:    { lift: [0.012, 0.012, 0.000], gain: [1.04, 1.02, 0.94], sat: 1.03, con: 0.96 },   // Sunday afternoon: warm and gentle
  bridgetown: { lift: [0.020, 0.000, 0.026], gain: [1.04, 0.98, 0.96], sat: 1.0, con: 1.04 },    // sunset T20: warm light, magenta shade
  montecarlo: { lift: [0.000, 0.004, 0.012], gain: [1.04, 1.02, 0.99], sat: 1.08, con: 1.06 },   // Mediterranean noon: clean, saturated, a sea-blue shade
  tokyo:      { lift: [0.010, 0.004, 0.016], gain: [1.02, 0.99, 1.00], sat: 1.0, con: 1.1 },     // indoor arena: a warm stage light, a plum shade
  wellington: { lift: [0.004, 0.010, 0.016], gain: [0.98, 1.00, 1.02], sat: 0.96, con: 1.0 },    // a cold wind: cool, clear, a little grey
  capetown:   { lift: [0.006, 0.004, 0.006], gain: [1.04, 1.01, 0.96], sat: 1.05, con: 1.05 },   // clear Cape afternoon: warm and bright
  dharamsala: { lift: [0.000, 0.006, 0.018], gain: [0.99, 1.00, 1.04], sat: 1.08, con: 1.08 }    // mountain air: crisp, a cold blue shade
};
const GRADE_GLSL = `uniform vec3 uGLift, uGGain; uniform vec2 uGSC;
  vec3 vgrade(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, uGSC.x), 0.0);
    c = 0.18 * pow(c / 0.18 + 1e-5, vec3(uGSC.y)); return c * uGGain + uGLift * (1.0 - clamp(c, 0.0, 1.0)); }`;
export const VENUE_KEYS = Object.keys(VENUES);
// cricket balls: the same contrast rule, inverted for each colour
export const CRICKET_BALL = { red: { color: '#c3142c', outline: '#f6efe2' }, white: { color: '#f7f5ef', outline: '#14161c' } };
const BOARDS = ['SCOUT SMASH', 'MM STUDIOS', 'EARS UP', 'SWEET SPOT', 'DAILY TIEBREAK', 'FOLLOW THE RABBIT'];
const BOARDS_CRICKET = ['SCOUT SIXES', 'MM STUDIOS', 'DAILY FIELD', 'HOWZAT', 'LEG BEFORE WHISKER', 'TEA AND CLOVER'];   // no joke shared with Smash

// ---------------------------------------------------------------- small helpers
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function pickWeighted(list, u) { const t = list.reduce((s, c) => s + c[1], 0); let a = u * t; for (const c of list) { a -= c[1]; if (a <= 0) return c[0]; } return list[0][0]; }

export function buildVenue(THREE, surfaceKey, cfg, opts = {}) {
  const V = VENUES[surfaceKey] || VENUES.hard, CR = V.sport === 'cricket', K = cfg.court || {}, style = opts.style || 'falloff';
  const tier = opts.tier || ((typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) || (typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 700) ? 'phone' : 'desktop');
  const phone = tier === 'phone', base = opts.base || 'assets/venues/';
  const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);
  const C = h => new THREE.Color(h);
  // the sky mode: 'photo' (default), 'procedural', or 'toon' (the first cel sky). A real sky sets the air, the sun height and the light
  const AT = ATMOS[surfaceKey] || {}, skyMode = opts.sky || 'photo', realSky = skyMode !== 'toon' && !!AT.photo;
  const air = C(realSky ? AT.air : V.air);
  // layer falloff: saturation and contrast fall, and colours lean to the air colour, with distance from the play (STYLE.md 3)
  // per layer: [saturation kept, lean to the air colour, value compression toward the venue's background lightness]
  const LAYER = style === 'real' ? [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [0.9, 0.35, 0]]
    : style === 'graphic' ? [[1, 0, 0], [1, 0, 0], [1, 0.05, 0], [0.95, 0.1, 0.1], [0.9, 0.15, 0.1], [0.6, 0.55, 0]]
    : [[1, 0, 0], [0.92, 0.02, 0], [0.85, 0.03, 0.15], [0.7, 0.04, 0.5], [0.55, 0.10, 0.55], [0.35, 0.5, 0]];
  const hsl = {}, bgL = V.bgL ?? 0.3;
  const layer = (hex, L) => { const c = C(hex), [s, a, vc] = LAYER[L]; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s * s, hsl.l + (bgL - hsl.l) * vc); return c.lerp(air, a); };

  const group = new THREE.Group(); group.name = 'venue_' + surfaceKey;
  const props = new THREE.Group(); props.name = 'venue_props'; group.add(props);       // turns 180 degrees at a change of ends
  const disposables = [];
  const track = o => (disposables.push(o), o);
  const loader = new THREE.TextureLoader();
  const tex = (name, srgb, rep) => { const t = track(loader.load(base + name + '.webp')); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = phone ? 2 : 8; return t; };

  // ---- materials: two-band toon (vertex colours) for everything off the court; the foreground adds the rim and the outline
  const ramp = s => { const t = new THREE.DataTexture(new Uint8Array([Math.round(s * 255), 255]), 2, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return track(t); };
  // the venue's grade (GRADE above): the same numbers in the shaders (vgrade) and here, for the colours that never reach a shader
  // (the fog the grade has already passed through, the clear colour). opts.grade === false turns it off (the before shots in art/POLISH.md)
  const GR = opts.grade === false ? { lift: [0, 0, 0], gain: [1, 1, 1], sat: 1, con: 1 } : (GRADE[surfaceKey] || { lift: [0, 0, 0], gain: [1, 1, 1], sat: 1, con: 1 });
  const gradeU = { uGLift: { value: new THREE.Vector3(...GR.lift) }, uGGain: { value: new THREE.Vector3(...GR.gain) }, uGSC: { value: new THREE.Vector2(GR.sat, GR.con) } };
  const gradeColor = c => { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, o = c.clone();
    for (const [k, i] of [['r', 0], ['g', 1], ['b', 2]]) { let v = Math.max(0, l + (c[k] - l) * GR.sat); v = 0.18 * Math.pow(v / 0.18 + 1e-5, GR.con); o[k] = v * GR.gain[i] + GR.lift[i] * (1 - Math.min(1, v)); } return o; };
  // grade a three.js material: the grade runs just before the light leaves the shader (before the fog, which is graded already)
  const graded = m => { if (!m || m.userData.graded) return m; m.userData.graded = true; const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); Object.assign(sh.uniforms, gradeU);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GRADE_GLSL).replace('#include <opaque_fragment>', 'outgoingLight = vgrade(outgoingLight);\n#include <opaque_fragment>'); };
    m.customProgramCacheKey = () => key + '|grade'; return m; };
  const airG = gradeColor(air);
  const fogU = { uFogC: { value: airG.clone() }, uFogN: { value: V.fog[0] }, uFogF: { value: V.fog[1] } };
  // stand hiding: every bowl triangle carries the side it belongs to (aSide 0 east, 1 west, 2 far end, 3 near end, -1 none); a side
  // the camera sits in or behind collapses in the vertex shader, as a TV camera in the stands never shows the seats under it
  const hideU = { uHide: { value: new THREE.Vector4() } };
  // the same stands as the renderer's hideStands() expects: [{ g, axis, sign, front }]; g.visible drives the shader switch
  const stands = [['x', 1], ['x', -1], ['y', 1], ['y', -1]].map(([axis, sign], k) => ({ axis, sign, front: axis === 'x' ? (CR ? V.field.rx : K.fenceX) : (CR ? V.field.ry : K.fenceY),
    g: { get visible() { return hideU.uHide.value.getComponent(k) < 0.5; }, set visible(v) { hideU.uHide.value.setComponent(k, v ? 0 : 1); } } }));
  const SIDE_GLSL = `{ if (aSide > -0.5) { float h = aSide < 0.5 ? uHide.x : aSide < 1.5 ? uHide.y : aSide < 2.5 ? uHide.z : uHide.w; if (h > 0.5) transformed *= 0.0; } }`;
  const withSides = m => { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); Object.assign(sh.uniforms, hideU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide; uniform vec4 uHide;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SIDE_GLSL); }; return m; };
  const toon = (shade, rim) => {
    if (style === 'real') return track(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const m = track(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp(style === 'graphic' ? Math.min(shade, 0.7) : shade) }));
    if (rim) m.onBeforeCompile = sh => {
      sh.uniforms.uRim = { value: C(LOOK.rim) };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
        .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float facing = abs(dot(normal, vd)); outgoingLight = mix(outgoingLight, uRim, step(facing, 0.3) * 0.25); }\n#include <opaque_fragment>`);
    };
    return m;
  };
  const matFG = toon(LOOK.shadeFG, true), matBG = withSides(toon(LOOK.shadeBG, false));
  // screen-space inverted hull: a constant width in pixels at any distance (Scout's hull is in world units; see STYLE.md 5)
  const resU = { value: new THREE.Vector2(1280, 720) };
  const hullMat = (col, px) => track(new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uCol: { value: C(col) }, uPx: { value: px }, uRes: resU },
    vertexShader: `uniform float uPx; uniform vec2 uRes;
      void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal);
        vec2 d = (projectionMatrix * vec4(n, 0.0)).xy; float l = length(d); if (l > 1e-5) c.xy += d / l * uPx * 2.0 / uRes * c.w; gl_Position = c; }`,
    fragmentShader: `uniform vec3 uCol; void main() { gl_FragColor = vec4(uCol, 1.0);
      #include <colorspace_fragment>
      }`
  }));

  // ---- geometry builders: everything static is merged into a few meshes with vertex colours (one draw call per material)
  const bucket = { fg: [], fx: [], bg: [] }; const flatGeos = [], glowP = [];   // glowP (smash-polish): each lamp's glow, [x, y, z (three), size m], drawn only with opts.q.air   // flatGeos: every unlit flat-colour part (skyline, lamps, sightscreens): one mesh   // fg turns with the ends (umpire side), fx never turns, bg is the bowl
  const paint = (g, col) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const clean = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; };
  const put = (which, g, col, m) => { g = clean(g); if (m) g.applyMatrix4(m); bucket[which].push(paint(g, col)); return g; };
  const M = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  const box = (which, col, x, y, z, w, d, h, ry = 0) => put(which, new THREE.BoxGeometry(w, h, d), col, M(x, y, z + h / 2, ry));
  const cyl = (which, col, x, y, z, r, h, seg = 8, r2) => put(which, new THREE.CylinderGeometry(r2 ?? r, r, h, seg), col, M(x, y, z + h / 2));
  const ball = (which, col, x, y, z, r, sx = 1, sy = 1, sz = 1, seg = 8) => put(which, new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1)), col, M(x, y, z, 0, sx, sz, sy));
  // a quad strip from two rows of sim points with one colour per quad (flat shading suits the toon look)
  function strip(which, A, B, cols, closed) { const g = stripGeo(A, B, cols, closed); bucket[which].push(g); return g; }
  function stripGeo(A, B, cols, closed) {
    const P = [], Cc = [], n = A.length - (closed ? 0 : 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % A.length, q = [A[i], B[i], B[j], A[j]].map(p => v3(p[0], p[1], p[2])), c = typeof cols === 'function' ? cols(i) : cols;
      for (const k of [0, 1, 2, 0, 2, 3]) { P.push(q[k].x, q[k].y, q[k].z); Cc.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.computeVertexNormals();
    return g;
  }

  // ================================================================ 1. the court (one shader: surface, lines, wear, light)
  // opts.boundary (cricket): the rope is a circle of that radius (the sim's boundary), the ground a circle just outside it
  const BND = CR && opts.boundary > 0 ? opts.boundary : 0;
  const FX = CR ? (BND ? BND + 3 : V.field.rx) : K.fenceX, FY = CR ? (BND ? BND + 3 : V.field.ry) : K.fenceY, Lc = CR ? 10.06 : K.L;
  const TK = V.tex || surfaceKey, IN = !!V.indoor;
  const detail = tex('detail_' + (CR ? 'grass' : TK) + (phone ? '' : '_hi'), false, true);
  const pitchTex = CR ? tex('detail_pitch' + (phone ? '' : '_hi'), false, true) : detail;
  const wear = tex(CR ? 'wear_pitch' : 'wear_' + TK, false, false); wear.wrapS = wear.wrapT = THREE.ClampToEdgeWrapping; wear.flipY = false;
  const sunV = new THREE.Vector3(...V.sun.dir).normalize();
  const sunEl = realSky ? (skyMode === 'procedural' ? AT.proc.el : AT.el) : null;
  if (sunEl != null && !AT.night && sunEl > 0) { const az = Math.atan2(sunV.z, sunV.x); sunV.set(Math.cos(az) * Math.cos(sunEl), Math.sin(sunEl), Math.sin(az) * Math.cos(sunEl)); }
  const sunCol = C(realSky && AT.sunColor ? AT.sunColor : V.sun.color);
  const cs = V.court, sh = V.shadow;
  // smash-polish (smash/quality.js; Smash passes opts.q, Sixes does not, so these stay off there): PS = the players' shadows cast on the
  // court (render3d.js draws the two players' silhouettes from the sun into tPS each frame and sets uPM0/uPM1, the two silhouette
  // cameras); NS = the net's shadow in the sun (worked out here from the sun and the net's shape, no draw call)
  const Q = opts.q || {}, PS = !CR && !!Q.shadows, NS = !CR && !!Q.netShadow && !!sh, FINE = !CR && !!Q.courtFine;
  const PSK = sh ? Math.max(0.3, realSky && AT.shadowK != null ? AT.shadowK : sh.k) : 0.36, NSK = sh ? (realSky && AT.shadowK != null ? AT.shadowK : sh.k) : 0;
  const courtU = {
    tDetail: { value: detail }, tWear: { value: wear }, uSurf: { value: cs.surf }, uFlat: { value: style === 'graphic' ? 1 : 0 },
    cA: { value: C(cs.a) }, cB: { value: C(cs.b) }, cOut: { value: C(cs.out) }, cWorn: { value: C(cs.worn) }, cWorn2: { value: C(cs.worn2) }, cLine: { value: C(cs.line) },
    uSun: { value: sunV.clone() }, uSunC: { value: sunCol }, uSky: { value: realSky ? air.clone() : C(V.sky.mid) }, uAmbK: { value: realSky && AT.overcast ? 0.46 : 0.30 }, uDirK: { value: realSky && AT.overcast ? 0.58 : 0.74 },
    uShadow: { value: sh ? new THREE.Vector4(...new THREE.Vector2(sunV.x, -sunV.z).normalize().toArray(), sh.c, realSky && AT.shadowSoft ? AT.shadowSoft : sh.soft) : new THREE.Vector4(0, 0, 1e4, 1) }, uShadowK: { value: sh ? (realSky && AT.shadowK != null ? AT.shadowK : sh.k) : 0 }, uEnds: { value: 1 },
    tPitch: { value: pitchTex }, cP: { value: C(cs.pitch || cs.a) }, cP2: { value: C(cs.pitch2 || cs.a) }, uLive: { value: cs.live || 0 }, uCircle: { value: cs.circle || 0 },
    uCourt: { value: CR ? new THREE.Vector4(10.06, 1.32, 1.83, 1.22) : new THREE.Vector4(Lc, K.W, K.WD, K.svc) }, uFence: { value: new THREE.Vector2(FX, FY) }, uStripe: { value: cs.stripe }, uDetailK: { value: 1 / cs.detailM },
    uPool: { value: V.pool || 0 }, uSheen: { value: cs.sheen ?? 1 }, uMow: { value: new THREE.Vector2(cs.mow || 0, cs.mowView ?? 0.3) }, uBnd: { value: BND }, ...fogU, ...gradeU,
    ...(PS ? { tPS: { value: null }, uPM0: { value: new THREE.Matrix4() }, uPM1: { value: new THREE.Matrix4() }, uPSK: { value: PSK }, uPSoft: { value: (AT.overcast ? 2.6 : 1.1) / Q.shadowRes } } : {}),
    ...(NS ? { uNet: { value: new THREE.Vector4(K.netH, K.postH, K.stickX, 6.4) }, uNetK: { value: NSK } } : {})
  };
  const courtMat = track(new THREE.ShaderMaterial({
    uniforms: courtU,
    vertexShader: `varying vec2 vP; varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vP = vec2(w.x, -w.z); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tDetail, tWear, tPitch; uniform vec3 cP, cP2; uniform float uLive, uCircle, uBnd; uniform vec2 uMow; uniform float uAmbK, uDirK; uniform float uSurf, uFlat, uShadowK, uEnds, uStripe, uDetailK, uPool, uSheen, uFogN, uFogF;
      uniform vec3 cA, cB, cOut, cWorn, cWorn2, cLine, uSun, uSunC, uSky, uFogC; uniform vec4 uShadow, uCourt; uniform vec2 uFence;
      varying vec2 vP; varying vec3 vW;
      ${GRADE_GLSL}
      float bx(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y); }
      ${PS ? `uniform sampler2D tPS; uniform mat4 uPM0, uPM1; uniform float uPSK, uPSoft;
      float psTap(vec2 uv) { return 1.0 - texture2D(tPS, uv).r; }
      float psOne(mat4 M, float off) { vec4 c = M * vec4(vW, 1.0); vec2 uv = c.xy * 0.5 + 0.5; float s = uPSoft * 2.0;
        if (uv.x < s || uv.x > 1.0 - s || uv.y < s || uv.y > 1.0 - s) return 0.0; uv.x = (uv.x + off) * 0.5; float h = uPSoft;
        return 0.2 * (psTap(uv) + psTap(uv + vec2(h, h * 2.0)) + psTap(uv + vec2(-h, -h * 2.0)) + psTap(uv + vec2(h, -h * 2.0)) + psTap(uv + vec2(-h, h * 2.0))); }
      float pshadow() { return max(psOne(uPM0, 0.0), psOne(uPM1, 1.0)); }` : ''}
      ${NS ? `uniform vec4 uNet; uniform float uNetK;
      // the net's shadow: follow the sun from this point of the court back to the net's plane (sim y = 0) and see what it meets there:
      // the mesh (a light shade, the cells on near points), the tape (a dark line), the posts. p is in the sim frame of the stadium (ends)
      float netShadow(vec2 p, vec3 sun) {
        vec3 s = vec3(sun.x, -sun.z, sun.y); if (abs(s.y) < 1e-3) return 0.0; float t = -p.y / s.y; if (t <= 0.0) return 0.0;
        float xc = p.x + t * s.x, h = t * s.z, ax = abs(xc); if (ax > uNet.w + 0.06) return 0.0;
        float top = ax > uNet.z ? uNet.y : uNet.x + (uNet.y - uNet.x) * ax / uNet.z; if (h > top + 0.01 || h < 0.0) return 0.0;
        float tape = smoothstep(top - 0.075, top - 0.055, h), post = 1.0 - smoothstep(0.035, 0.05, abs(ax - uNet.w));
        vec2 g = abs(fract(vec2(xc, h) / 0.045) - 0.5); float fw = fwidth(xc) / 0.045, cell = mix(step(0.4, max(g.x, g.y)), 0.36, clamp(fw * 2.0 - 0.5, 0.0, 1.0));
        float strap = 1.0 - smoothstep(0.02, 0.03, ax);
        return max(max(tape * 0.95, post * 0.95), max(cell * 0.55, strap * 0.9)) * smoothstep(0.0, 0.02, top - h + 0.01); }` : ''}
      float lines(vec2 p) {
        vec2 q = abs(p); float L = uCourt.x, W = uCourt.y, WD = uCourt.z, S = uCourt.w;
        float d = bx(q, vec2(WD * 0.5, L - 0.05), vec2(WD * 0.5, 0.05));
        d = min(d, bx(q, vec2(WD - 0.025, L * 0.5), vec2(0.025, L * 0.5)));
        d = min(d, bx(q, vec2(W - 0.025, L * 0.5), vec2(0.025, L * 0.5)));
        d = min(d, bx(q, vec2(W * 0.5, S), vec2(W * 0.5, 0.025)));
        d = min(d, bx(q, vec2(0.0, S * 0.5), vec2(0.025, S * 0.5)));
        d = min(d, bx(q, vec2(0.0, L - 0.15), vec2(0.025, 0.1)));
        return d;
      }
      // cricket: bowling and popping creases, return creases, and the dashed fielding circle (two semicircles and two straights)
      float linesC(vec2 p) {
        vec2 q = abs(p); float S = uCourt.x, P = S - uCourt.w, w = 0.025;
        float d = bx(q, vec2(0.0, S), vec2(uCourt.y, w));
        d = min(d, bx(q, vec2(0.0, P), vec2(uCourt.z, w)));
        d = min(d, bx(q, vec2(uCourt.y, S), vec2(w, uCourt.w)));
        if (uCircle > 0.0) {
          float o = q.y < S ? q.x - uCircle : length(q - vec2(0.0, S)) - uCircle;
          float t = q.y < S ? p.y : sign(p.y) * (S + uCircle * atan(q.x, q.y - S));
          d = min(d, max(abs(o) - 0.06, (abs(fract(t / 2.6) - 0.5) - 0.175) * 2.6));   // a dash in the middle of each 2.6 m: no jump at the wrap (fwidth there drew a cross tick on every dash)
        }
        return d;
      }
      void main() {
        vec2 uvW = uSurf > 2.5 ? vec2(vP.x / 4.0 + 0.5, vP.y / 24.0 + 0.5) : vP / (2.0 * uFence) + 0.5; vec3 wr = texture2D(tWear, uvW).rgb;
        vec2 uv = vP * uDetailK; vec3 dt = texture2D(tDetail, uv).rgb; vec3 dt2 = texture2D(tDetail, uv * 0.27 + 0.37).rgb;
        float v1 = (dt.r - 0.5) * 2.0, v2 = (dt2.r - 0.5) * 2.0, mac = (wr.b - 0.5) * 2.0, w = wr.r;
        float fl = uFlat; float dk = 1.0 - fl;
        vec3 col; vec3 lineC = cLine; float lineFade = 1.0;
        if (uSurf < 0.5) {                       // grass: mown stripes, bare earth behind the baselines
          float s = sin(vP.y / uStripe * 3.14159);
          float stripe = fl > 0.5 ? step(0.0, s) : smoothstep(-0.18, 0.18, s);
          col = mix(cA, cB, stripe) * (1.0 + (dt.g - 0.5) * 0.25 * dk + (wr.g - 0.5) * 0.10 * dk);
          // wear in two stages: thin, yellowed grass over most of the patch, bare earth only in its core (STYLE.md 2.2)
          float wn = w + v1 * 0.18 + v2 * 0.08;
          float thin = fl > 0.5 ? step(0.45, w) : smoothstep(0.18, 0.55, wn);
          float bare = fl > 0.5 ? step(0.8, w) : smoothstep(0.62, 0.92, wn) * smoothstep(0.35, 0.65, dt.g + 0.25);
          vec3 straw = mix(cA, cWorn, 0.38) * 1.08;
          vec3 earth = mix(cWorn, cWorn2, clamp(dt.g * 1.4 - 0.2, 0.0, 1.0) * dk + fl * 0.3);
          col = mix(col, straw, thin * 0.75); col = mix(col, earth, bare * 0.85);
          lineFade = 1.0 - 0.5 * bare - 0.15 * thin; lineC = mix(cLine, earth * 1.3, 0.35 * bare);
          col *= 1.0 + (v1 * 0.20 + v2 * 0.10) * dk * (1.0 - bare * 0.4);
        } else if (uSurf < 1.5) {                // hard: two-tone acrylic, sand grain, polished wear, rubber scuffs
          float inside = step(bx(vP, vec2(0.0), vec2(uCourt.z + 0.0, uCourt.x)), 0.0);
          col = mix(cOut, cA, inside);
          col = mix(col, col * 1.08, w * 0.6 * dk);
          col = mix(col, cWorn2, wr.g * 0.30 * dk);
          col *= 1.0 + (v1 * 0.10 * (1.0 - w * 0.5) + v2 * 0.05 + (dt.g - 0.5) * 0.06) * dk;
        } else if (uSurf > 2.5) {                // cricket: mown outfield, the paler square, and the strip with its own life
          // the mowing (Sixes quality pass, 2026-11-19): the ground's pattern (uMow.x: 0 bands across the pitch, 1 a check, 2 diagonal
          // bands), and the stripes' strength follows the view, as on a broadcast: strongest looking along the mowing at a distance, softer
          // across it and close by (uMow.y: how much); they never fade out
          vec2 mp = uMow.x > 1.5 ? vec2(vP.x + vP.y, vP.y - vP.x) * 0.7071 : vP, ax = uMow.x > 1.5 ? vec2(-0.7071, 0.7071) : vec2(0.0, 1.0);
          float sw = uStripe * (uMow.x > 0.5 && uMow.x < 1.5 ? 2.2 : 1.0), s = sin(mp.y / sw * 3.14159); if (uMow.x > 0.5 && uMow.x < 1.5) s *= sign(sin(mp.x / sw * 3.14159) + 1e-4);   // a check: squares about 7 m
          float band = smoothstep(-0.25, 0.25, s); vec2 ev = vec2(cameraPosition.x - vW.x, vW.z - cameraPosition.z); float evl = length(ev);
          float kv = 1.0 + uMow.y * (abs(dot(ev / max(evl, 1e-3), ax)) * (0.4 + 0.6 * smoothstep(4.0, 40.0, evl)) * 2.0 - 0.8);
          if (uMow.x > 0.5 && uMow.x < 1.5) kv *= 0.6;   // a check reads louder than bands: softer
          col = mix(cA, cB, 0.5 + (band - 0.5) * kv) * (1.0 + (dt.g - 0.5) * 0.22 + v1 * 0.16 + v2 * 0.08);
          float sq = 1.0 - smoothstep(-0.6, 0.6, bx(vP, vec2(0.0), vec2(9.0, 13.5)));
          col = mix(col, col * vec3(1.07, 1.05, 0.9), sq * 0.6);
          col *= 1.0 + sq * 0.035 * sign(sin(vP.x / 1.52 * 3.14159) + 1e-4) * (ev.x / max(evl, 1e-3));   // the square, mown along the pitch
          // the bowlers' run-ups: a worn track behind each popping crease, just off the stumps' line, thinning out up the run
          float ay = abs(vP.y), rx = abs(vP.x - 0.45 - (ay - 11.0) * 0.02), ru = step(11.1, ay) * (1.0 - smoothstep(12.5, 21.0, ay)) * (1.0 - smoothstep(0.3, 0.6 + (ay - 11.0) * 0.02, rx));
          ru *= smoothstep(0.25, 0.75, ru * (0.75 + v1 * 0.5 + (dt.g - 0.5) * 0.8));
          col = mix(col, mix(cA, cWorn, 0.4) * 1.04, ru * 0.45); col = mix(col, cWorn2, ru * smoothstep(13.0, 11.2, ay) * 0.35);
          // past the rope: the unmown strip to the boards, a deeper green with no stripes
          if (uBnd > 0.0) { float rim = smoothstep(uBnd + 0.25, uBnd + 0.9, length(vP)); col = mix(col, mix(cA, cB, 0.5) * vec3(0.86, 0.9, 0.86) * (1.0 + v1 * 0.12), rim); }
          vec3 pd = texture2D(tPitch, vP / 2.2).rgb, pd2 = texture2D(tPitch, vP / 7.0 + 0.3).rgb;
          float strip = 1.0 - smoothstep(-0.03, 0.03, bx(vP, vec2(0.0), vec2(1.52, 11.0)));
          float edge = 1.0 - smoothstep(0.0, 0.22, bx(vP, vec2(0.0), vec2(1.52, 11.0)));      // a thin worn edge round the strip
          vec3 pc = mix(cP, cP2, clamp(pd2.r * 1.3 - 0.15, 0.0, 1.0));
          pc = mix(pc, mix(cA, cB, 0.5) * 0.92, clamp(wr.g * uLive * 1.4, 0.0, 0.85));          // live grass left on the strip
          pc *= 1.0 + (pd.r - 0.5) * 0.4;
          pc = mix(pc, cWorn2, clamp(wr.r * 0.8, 0.0, 0.75));                                     // footmarks, the rough, guard marks
          pc *= 1.0 - (1.0 - pd.b) * (0.35 + wr.b * 0.3) * (1.0 - uLive * 0.6);                  // cracks
          col = mix(col, mix(col, cWorn, 0.18), edge * (1.0 - strip));
          col = mix(col, pc, strip); w = 0.0;
        } else {                                 // clay: crushed brick, loose dust, compacted wear, drag-mat loops, dusty tapes
          float dust = clamp(dt.g * 0.9 + wr.g * 0.5 - w * 0.5, 0.0, 1.0);
          col = mix(cA, cB, dust * 0.35 * dk + fl * 0.0);
          col = mix(col, cWorn, w * 0.55 * (fl > 0.5 ? step(0.5, w) : 1.0));
          col *= 1.0 + (v1 * 0.18 * (1.0 - w * 0.4) + v2 * 0.08) * dk;
          lineC = mix(cLine, cB * 1.15, (0.22 + dt.g * 0.35 + w * 0.15) * dk);
        }
        col *= 1.0 + mac * 0.10 * dk;
        ${FINE ? `{ // smash-polish (Q.courtFine): the grain under the detail map, only where a cell is bigger than about two pixels (no shimmer far off)
          vec2 gp = vP * vec2(uSurf < 0.5 ? 70.0 : 110.0, uSurf < 0.5 ? 9.0 : 110.0); vec2 gi = floor(gp);
          float hn = fract(sin(dot(gi, vec2(12.9898, 78.233))) * 43758.5453), hn2 = fract(hn * 17.13 + 0.31);
          float vis = (1.0 - smoothstep(0.25, 0.7, max(fwidth(gp.x), fwidth(gp.y)))) * dk;
          if (uSurf < 0.5) col *= 1.0 + (hn - 0.5) * 0.16 * vis * (1.0 - w * 0.6);                      // grass: blade streaks along the mowing
          else if (uSurf < 1.5) col *= 1.0 + ((hn - 0.5) * 0.05 + step(0.985, hn2) * 0.22 * (1.0 - w * 0.5)) * vis;   // acrylic: sand grain and a few bright grains
          else col *= 1.0 + ((hn - 0.5) * 0.14 + step(0.93, hn2) * 0.16 - step(hn2, 0.05) * 0.18) * vis;   // clay: brick grit, pale granules, dark crumbs
        }` : ''}
        float d = uSurf > 2.5 ? linesC(vP) : lines(vP); float aa = fwidth(d) * 0.8 + 1e-4; float ln = (1.0 - smoothstep(-aa, aa, d)) * lineFade;
        col = mix(col, lineC * (1.0 + v1 * 0.04 * dk), ln);
        // light: sky ambient + sun with a micro bump from the height channel, the stand shadow, and a sheen on the hard court
        vec2 e = vec2(1.0 / 512.0, 0.0); float h0 = dt.b, hx = texture2D(tDetail, uv + e.xy).b - h0, hy = texture2D(tDetail, uv + e.yx).b - h0;
        vec3 n = normalize(vec3(-hx * 3.0 * dk, 1.0, hy * 3.0 * dk));
        vec2 ps = vP * uEnds; float shd = uShadowK * smoothstep(uShadow.z - uShadow.w, uShadow.z + uShadow.w, dot(ps, uShadow.xy));
        float ndl = max(dot(n, uSun), 0.0) / max(uSun.y, 0.35);
        ${NS ? 'shd = max(shd, uNetK * netShadow(ps, uSun));' : ''}
        ${PS ? 'shd = max(shd, uPSK * pshadow());' : ''}
        vec3 light = fl > 0.5 ? vec3(1.0 - shd * 0.6) : uSky * uAmbK + uSunC * (uDirK * ndl * max(0.0, 1.0 - shd * 1.6));
        if (uSurf > 0.5 && uSurf < 1.5) { vec3 vd = normalize(cameraPosition - vW); vec3 hv = normalize(vd + uSun); light += uSunC * pow(max(dot(n, hv), 0.0), 40.0) * (0.10 + w * 0.18) * dk * uSheen; }
        light *= 1.0 + uPool * (1.0 - smoothstep(6.0, 26.0, length(vP * vec2(1.5, 1.0))));
        col = vgrade(col * light);
        float f = smoothstep(uFogN, uFogF, length(vW - cameraPosition)); col = mix(col, uFogC, f);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  const GE = CR ? 1.2 : 40;   // tennis: a wide skirt past the fence (the near stand hides when the camera sits in it)
  const courtGeo = track(new THREE.PlaneGeometry(2 * FX + GE, 2 * FY + GE)); courtGeo.rotateX(-Math.PI / 2);
  const courtMesh = new THREE.Mesh(courtGeo, courtMat); courtMesh.name = 'court'; group.add(courtMesh);

  const kit = V.kit, fur = layer('#e6dccd', 1);
  // a rabbit in beads: the umpire, the ball kids and the cricket umpire share it (outlined like everything inside the fence)
  const rabbit = (x, y, z, f, body, crouch = 0, b = 'fg') => {
    ball(b, body, x, y, z + 0.32 - crouch * 0.12, 0.2, 1, 1, crouch ? 1.0 : 1.4, 10);
    ball(b, fur, x, y, z + 0.68 - crouch * 0.26, 0.15, 1, 1, 1, 10);
    for (const s of [-1, 1]) put(b, new THREE.CapsuleGeometry(0.04, 0.2, 3, 6), fur, new THREE.Matrix4().compose(v3(x + s * 0.06, y, z + 0.93 - crouch * 0.26), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * -0.25)), new THREE.Vector3(1, 1, 1)));
  };
  let setNet = () => {};
  // ---- court marks: clay ball marks (from the sim) and footprints and slides (from the players), one draw call each
  const decal = (img, n, col, op) => {
    const g = track(new THREE.PlaneGeometry(1, 1)); g.rotateX(-Math.PI / 2);
    const m = track(new THREE.MeshBasicMaterial({ map: tex(img, true), color: C(col), transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; group.add(im); return im;
  };
  const clay = cs.surf === 2;
  const marks = clay ? decal('mark_clay', 48, '#6e2f16', 0.75) : null;   // ball marks show on clay only
  // footprints and slide streaks: soft marks drawn in code (white on clear; the instance colour gives the tone and fades it into the court).
  // They were the ball mark's ring repeated (a slide read as a chain of circles) and a hard striped sole stamped every 0.55 m of the sim's path
  const softDecal = (texture, n, op) => { const g = track(new THREE.PlaneGeometry(1, 1)); g.rotateX(-Math.PI / 2);
    const m = track(new THREE.MeshBasicMaterial({ map: texture, color: 0xffffff, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); group.add(im); return im; };
  const feet = clay && typeof document !== 'undefined' ? softDecal(track(clayMarkTex(THREE, 'foot')), phone ? 120 : 240, 0.8) : null;
  const slides = clay && typeof document !== 'undefined' ? softDecal(track(clayMarkTex(THREE, 'slide')), 24, 0.7) : null;

  // ================================================================ 2. the net (wobbles), posts and sticks
  if (!CR) {
  const netH = K.netH, postH = K.postH, P = 6.4, NX = phone ? 28 : 44, NZ = 5;
  const netPos = new Float32Array((NX + 1) * (NZ + 1) * 3), netUV = new Float32Array((NX + 1) * (NZ + 1) * 2), nIdx = [];
  const topH = x => Math.abs(x) > K.stickX ? postH : netH + (postH - netH) * Math.abs(x) / K.stickX;
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
    const x = -P + 2 * P * i / NX, k = i * (NZ + 1) + j, z = topH(x) * j / NZ;
    netPos.set([x, z, 0], k * 3); netUV.set([(x + P) / 0.045, z / 0.045], k * 2);
    if (i < NX && j < NZ) { const a = k, b = k + NZ + 1; nIdx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const netGeo = track(new THREE.BufferGeometry()); netGeo.setAttribute('position', new THREE.BufferAttribute(netPos, 3)); netGeo.setAttribute('uv', new THREE.BufferAttribute(netUV, 2)); netGeo.setIndex(nIdx);
  const netBase = netPos.slice();
  const cell = tex('net_cell', true, true); cell.anisotropy = phone ? 4 : 16;
  const netMat = track(new THREE.MeshBasicMaterial({ map: cell, color: C('#2a2a2c'), transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.02 }));
  const netMesh = new THREE.Mesh(netGeo, netMat); netMesh.name = 'net'; netMesh.renderOrder = 2; group.add(netMesh);
  // the white tape along the top, the centre strap, and a flat cap on the tape (so the Top camera, looking straight down, still sees the net line)
  const tapeN = NX + 1, tapePos = new Float32Array(tapeN * 4 * 3 + 4 * 3), tIdx = [];
  const sA = tapeN * 2, cA = sA + 4;
  for (let i = 0; i < NX; i++) { const a = i * 2, c = cA + i * 2; tIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3, c, c + 2, c + 1, c + 1, c + 2, c + 3); }
  tIdx.push(sA, sA + 2, sA + 1, sA + 1, sA + 2, sA + 3);
  const tapeGeo = track(new THREE.BufferGeometry()); tapeGeo.setAttribute('position', new THREE.BufferAttribute(tapePos, 3)); tapeGeo.setIndex(tIdx);
  const tapeMat = track(new THREE.MeshBasicMaterial({ color: layer('#f3f1ea', 0), side: THREE.DoubleSide }));
  const tapeMesh = new THREE.Mesh(tapeGeo, tapeMat); tapeMesh.frustumCulled = false; group.add(tapeMesh);
  setNet = function (dfun) {
    const p = netGeo.attributes.position;
    for (let i = 0; i <= NX; i++) {
      const x = netBase[i * (NZ + 1) * 3], d = dfun ? dfun(x) : 0;
      for (let j = 0; j <= NZ; j++) { const v = j / NZ, prof = 0.45 * v + 0.75 * Math.sin(Math.PI * v); p.setZ(i * (NZ + 1) + j, -d * prof * 0.8); }
      const h = topH(x), dz = -d * 0.45; tapePos.set([x, h, dz, x, h - 0.06, dz], i * 6); tapePos.set([x, h, dz - 0.03, x, h, dz + 0.03], (cA + i * 2) * 3);
    }
    const dc = dfun ? dfun(0) : 0, dz = -dc * 0.45, dm = -dc * 0.8 * (0.45 * 0.5 + 0.75);
    tapePos.set([-0.025, netH, dz, -0.025, 0, 0, 0.025, netH, dz, 0.025, 0, 0], sA * 3);
    p.needsUpdate = true; tapeGeo.attributes.position.needsUpdate = true; tapeGeo.computeBoundingSphere();
  };
  setNet(null);
  for (const x of [-P, P]) { cyl('fg', layer(kit.post, 1), x, 0, 0, 0.05, postH + 0.04, 10); ball('fg', layer(kit.post, 1), x, 0, postH + 0.04, 0.055, 1, 1, 1, 8); }
  for (const x of [-K.stickX, K.stickX]) cyl('fg', layer('#f3f1ea', 1), x, 0, 0, 0.018, postH, 6);

  // ================================================================ 3. inside the fence: umpire, benches, ball kids (outlined)
  const ux = K.WD + 1.5;
  const chairC = layer(kit.chair, 1), umpC = layer(kit.umpire, 1), kidC = layer(kit.kids, 1);
  for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) put('fg', new THREE.CylinderGeometry(0.035, 0.035, 1.95, 6), chairC, M(ux + a * 0.8, b * 0.8, 0.975));
  box('fg', chairC, ux, 0, 1.9, 0.78, 0.78, 0.08); box('fg', chairC, ux + 0.36, 0, 1.98, 0.06, 0.78, 0.6); box('fg', chairC, ux - 0.42, 0, 1.0, 0.04, 0.6, 0.9);
  for (let s = 0; s < 6; s++) box('fg', chairC, ux - 0.42, 0, 0.2 + s * 0.3, 0.3, 0.5, 0.04);
  rabbit(ux - 0.05, 0, 1.98, 0, umpC);
  for (const s of [-1, 1]) {                                                  // player benches with a towel and a drinks box
    box('fg', chairC, ux - 0.1, s * 2.6, 0, 0.5, 1.6, 0.45); box('fg', layer('#e9e5da', 1), ux - 0.1, s * 2.6 + 0.4, 0.45, 0.42, 0.3, 0.05);
    box('fg', layer('#d9d5c8', 1), ux + 0.4, s * 3.7, 0, 0.45, 0.45, 0.5);
  }
  const kids = phone ? [[0, 1], [0, -1]] : [[0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  // ball kids: two crouch by the net post opposite the umpire; on desktop two more crouch in the far corners (fixed, so the near
  // end, under the cameras, stays empty)
  for (const ky of [-1, 1]) rabbit(-(K.WD + 0.6), 0.5 * ky, 0, 0, kidC, 1);
  if (!phone) for (const kx of [-1, 1]) rabbit(kx * (K.WD + 1.4), FY - 0.9, 0, 0, kidC, 1, 'fx');
  } else {
  // ================================================================ 2-3 (cricket). stumps and bails, the umpire, the rope, sightscreens
  const st = layer(kit.stumps, 0), S0 = 10.06;
  if (opts.stumps !== false) for (const e of [-1, 1]) {
    for (const x of [-0.114, 0, 0.114]) cyl('fx', st, x, e * S0, 0, 0.026, 0.71, 8);
    for (const x of [-0.057, 0.057]) put('fx', new THREE.CylinderGeometry(0.014, 0.014, 0.11, 6), st, new THREE.Matrix4().compose(v3(x, e * S0, 0.725), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), new THREE.Vector3(1, 1, 1)));
  }
  if (!V.nets && opts.umpires !== false) { rabbit(-0.6, S0 + 1.4, 0, 0, layer(kit.umpire, 1), 0, 'fx'); rabbit(-28, -S0 + 2, 0, 0, layer(kit.umpire, 1), 0, 'fx'); }   // bowler's end, square leg
  }

  // ================================================================ 4. the bowl: front walls, boards, stepped stands, the crowd
  const S = V.stands, ROWS = phone ? Math.round(S.rows * 0.7) : S.rows, TREAD = S.tread ?? (CR ? 0.9 : 0.82), RISE = S.rise ?? (CR ? 0.5 : 0.44), Z0 = CR ? 1.0 : 1.25, R0 = CR ? (BND ? FX + 0.25 : Math.min(FX, FY) * 0.82) : 3.2;   // BND: corner radius = half size, a circle
  const HX = FX + 0.25, HY = FY + 0.25;
  // a rounded rectangle around the court (an oval round a cricket field), offset o; the same number of points for every offset
  const ARC = CR ? (phone ? 10 : 16) : (phone ? 5 : 8), SIDE_X = BND ? 1 : CR ? 3 : 6, SIDE_Y = BND ? 1 : CR ? 3 : 12;
  function ring(o) {
    const hx = HX + o, hy = HY + o, r = R0 + o, pts = [];
    const corners = [[hx - r, hy - r, 0], [-(hx - r), hy - r, 1], [-(hx - r), -(hy - r), 2], [hx - r, -(hy - r), 3]];
    for (let c = 0; c < 4; c++) {
      const [cx, cy] = corners[c], a0 = c * Math.PI / 2;
      for (let k = 0; k <= ARC; k++) { const a = a0 + (Math.PI / 2) * k / ARC; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      const [nx, ny] = corners[(c + 1) % 4], a1 = a0 + Math.PI / 2, n = c % 2 === 0 ? SIDE_X : SIDE_Y;
      const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1), fx = nx + r * Math.cos(a1), fy = ny + r * Math.sin(a1);
      for (let k = 1; k < n; k++) pts.push([ex + (fx - ex) * k / n, ey + (fy - ey) * k / n]);
    }
    return pts;
  }
  const at = (pts, z) => pts.map(p => [p[0], p[1], z]);
  const sideOf = (x, y) => (Math.abs(x) <= FX + 0.05 && Math.abs(y) <= FY + 0.05) ? -1 : Math.abs(x) / HX > Math.abs(y) / HY ? (x > 0 ? 0 : 1) : (y > 0 ? 2 : 3);
  const base0 = ring(0), NP = base0.length;
  // the ends (behind the baselines) stay low: the game cameras sit above the near end, so no roof or board may stand there
  const isEnd = base0.map(p => Math.abs(p[0]) < HX - R0 - 0.01);
  const runs = keep => { const out = []; let cur = []; const start = base0.findIndex((p, j) => !keep(j)); for (let k = 1; k <= NP; k++) { const i = (start + k) % NP; if (keep(i)) cur.push(i); else if (cur.length) { out.push(cur); cur = []; } } if (cur.length) out.push(cur); return out; };
  const sub = (pts, idx) => idx.map(i => pts[i]);
  // Bridgetown: no stand on the sunset side, so the sea shows past a low bank (isOpen marks those ring points)
  // (new-venues: V.openAt / V.openW open a sector the same way, a bank in place of the stand: Cape Town and Dharamsala, so the backdrop shows over it)
  const thSun0 = Math.atan2(-sunV.z, sunV.x), thOpen = V.sea ? thSun0 : V.openAt, wOpen = V.sea ? 0.7 : V.openW ?? 0.7;
  const isOpen = i => thOpen != null && Math.abs(Math.atan2(Math.sin(Math.atan2(base0[i][1], base0[i][0]) - thOpen), Math.cos(Math.atan2(base0[i][1], base0[i][0]) - thOpen))) < wOpen;
  const bowl = (A, B, cols) => { if (thOpen == null) return strip('bg', A, B, cols, true); for (const run of runs(i => !isOpen(i))) strip('bg', sub(A, run), sub(B, run), k => typeof cols === 'function' ? cols(run[k]) : cols, false); };
  // aisles: every few points along the ring; portals (vomitories) on a few risers
  const isAisle = i => i % 7 === 3, isPortal = (i, r) => r === Math.round(ROWS * 0.45) && i % 7 === 0;
  const bayC = S.bays ? S.bays.map(c => layer(c, 3)) : null;   // Dharamsala: a colour for each bay of seats
  const seat = layer(S.seat, 3), seat2 = layer(S.seat2, 3), riser = layer(S.riser, 3), aisle = layer(S.aisle, 3), dark = layer('#141414', 3).lerp(seat, 0.3);
  // front wall (the fence line): wall colour, a light trim, and the board strip on top of it
  const wallC = layer(S.wall, 2), trimC = layer(S.trim, 2);
  if (V.bank) {   // the club ground: a low grass bank round the outfield, in mown bands, no seats and no crowd
    const b1 = layer(S.bank, 3), b2 = layer(S.bank, 3).multiplyScalar(1.08), bands = i => (i % 2 ? b1 : b2);
    strip('bg', at(ring(0), 0.0), at(ring(4), 0.8), bands, true); strip('bg', at(ring(4), 0.8), at(ring(9), 1.5), bands, true); strip('bg', at(ring(9), 1.5), at(ring(14), 1.25), bands, true);
  } else {
  strip('bg', at(ring(-0.25), 0), at(ring(-0.25), 1.1), wallC, true);
  strip('bg', at(ring(-0.25), 1.1), at(ring(0), 1.1), trimC, true);
  strip('bg', at(ring(0), 1.1), at(ring(0), Z0), wallC, true);
  }
  for (let r = 0; r < ROWS; r++) {
    const o = r * TREAD, z = Z0 + r * RISE, A = ring(o), B = ring(o + TREAD);
    bowl(at(A, z), at(B, z), i => isAisle(i) ? aisle : bayC ? bayC[Math.floor(i / 7) % bayC.length] : (r % 2 ? seat2 : seat));
    bowl(at(B, z), at(B, z + RISE), i => isPortal(i, r) ? dark : isAisle(i) ? aisle : riser);
  }
  if (thOpen != null) { const b1 = layer(S.bank || V.court.a, 3), b2 = layer(S.bank || V.court.a, 3).multiplyScalar(1.08);   // the open side: a grass bank in mown bands
    for (const run0 of runs(isOpen)) { const run = [(run0[0] - 1 + NP) % NP, ...run0, (run0[run0.length - 1] + 1) % NP], bands = k => (run[k] % 2 ? b1 : b2);
      strip('bg', sub(at(ring(0), Z0), run), sub(at(ring(5), 1.6), run), bands, false); strip('bg', sub(at(ring(5), 1.6), run), sub(at(ring(14), 1.2), run), bands, false); } }
  const TOP_O = V.bank ? 14 : ROWS * TREAD, TOP_Z = V.bank ? 1.25 : Z0 + ROWS * RISE;
  // the back wall above the last row
  if (!V.bank) { bowl(at(ring(TOP_O), TOP_Z), at(ring(TOP_O), TOP_Z + 1.6), layer(S.wall, 4));
    bowl(at(ring(TOP_O), TOP_Z + 1.6), at(ring(TOP_O + 0.4), TOP_Z + 1.6), layer(S.trim, 4)); }
  if (IN) {
    // Stockholm (indoors): birch panels from the back wall to the ceiling, a ceiling that faces down only (the Top camera looks
    // through it from above), a cyan LED ribbon round the bowl, and a light rig over the side and far fences (the near end stays clear)
    const zC = TOP_Z + 7, birch = [layer(S.back, 4), layer(S.back, 4).multiplyScalar(0.9)];
    strip('bg', at(ring(TOP_O), TOP_Z + 1.6), at(ring(TOP_O), zC), i => birch[i % 2], true);
    const rim = ring(TOP_O + 0.4), P = [], ceil = layer(S.roof, 4);
    for (let i = 0; i < NP; i++) { const a = rim[i], b = rim[(i + 1) % NP]; for (const q of [v3(0, 0, zC), v3(b[0], b[1], zC), v3(a[0], a[1], zC)]) P.push(q.x, q.y, q.z); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.computeVertexNormals();
    if (cg.attributes.normal.getY(0) > 0) { const pa = cg.attributes.position.array; for (let k = 0; k < pa.length; k += 9) for (let c = 0; c < 3; c++) { const t = pa[k + 3 + c]; pa[k + 3 + c] = pa[k + 6 + c]; pa[k + 6 + c] = t; } cg.computeVertexNormals(); }
    bucket.bg.push(paint(cg, ceil)); cg.userData.side = -1;
    flatGeos.push(stripGeo(at(ring(TOP_O - 0.02), TOP_Z + (V.blossom ? 1.7 : 2.3)), at(ring(TOP_O - 0.02), TOP_Z + (V.blossom ? 2.0 : 2.8)), C(V.led || '#62d6dd').lerp(air, 0.15), true));
    const zR = 12.5, bar = layer('#20232b', 2), lamps = [], lampC = C('#fffaf0');
    if (V.rig === 'halo') {
      // Tokyo: the light from the roof. A ring truss hung over the court (not over the near end, where the cameras sit) with lamps
      // along it, and the ceiling's light panels in rows over the court and the stands
      const zH = 13.6, hr = ring(-2.2), keepH = i => hr[i][1] > -FY * 0.35;
      for (const run of runs(keepH)) { strip('bg', at(sub(hr, run), zH), at(sub(hr, run), zH + 0.4), bar, false); strip('bg', at(sub(hr, run), zH + 0.4), at(sub(ring(-1.6), run), zH + 0.4), bar, false); }
      hr.forEach((q, i) => { if (!keepH(i) || i % 2) return; const g = new THREE.BoxGeometry(0.5, 0.22, 0.5); g.translate(q[0], zH - 0.12, -q[1]); flatGeos.push(paint(clean(g), lampC)); glowP.push([q[0], zH - 0.3, -q[1], 2.4]); });
      for (const [x, y] of [[-(HX - 2.2), FY * 0.2], [HX - 2.2, FY * 0.2], [-(HX - 2.2), FY - 2], [HX - 2.2, FY - 2]]) cyl('bg', bar, x, y, zH + 0.4, 0.04, zC - zH - 0.4, 4);
      const panC = C('#fff4e6').lerp(air, 0.1);
      for (let x = -FX - 8; x <= FX + 8.01; x += 4.6) for (let y = -FY * 0.3; y <= FY + 9; y += 4.6) { const g = new THREE.PlaneGeometry(2.6, 1.0); g.rotateX(Math.PI / 2); g.translate(x, zC - 0.06, -y); flatGeos.push(paint(clean(g), panC)); }
    } else {
    for (const sx of [-1, 1]) { box('bg', bar, sx * (FX + 0.6), (FY - 6) / 2, zR, 0.35, FY + 6, 0.35); for (let y = -5; y <= FY; y += 2.2) lamps.push([sx * (FX + 0.6), y]); }
    box('bg', bar, 0, FY + 0.6, zR, 2 * FX + 1.55, 0.35, 0.35); for (let x = -FX + 1; x <= FX - 1; x += 2.2) lamps.push([x, FY + 0.6]);
    for (const [x, y] of lamps) { const g = new THREE.BoxGeometry(0.45, 0.3, 0.45); g.translate(x, zR - 0.3, -y); flatGeos.push(paint(clean(g), lampC)); glowP.push([x, zR - 0.5, -y, 2.2]); }
    for (const [x, y] of [[-(FX + 0.6), -5], [FX + 0.6, -5], [-(FX + 0.6), FY + 0.6], [FX + 0.6, FY + 0.6]]) cyl('bg', bar, x, y, zR, 0.05, zC - zR, 4);
    }
  }

  // ---- the crowd: Nelson's abstract dots, seated in rows, cel shaded, never the ball hue and never Scout orange
  // crowd detail: 'full' (default) or 'low' (fewer people and rounder dots, for a slow phone). opts.crowd, else ?crowd=low, else the
  // saved choice (localStorage mms.crowd; a settings toggle can write it). The motion costs nothing on the CPU, so it stays in both
  let crowdDetail = opts.crowd; try { crowdDetail = crowdDetail || new URLSearchParams(location.search).get('crowd') || localStorage.getItem('mms.crowd'); } catch (e) { /* no storage */ }
  const lowCrowd = crowdDetail === 'low';
  const occ = (phone ? 0.62 : (CR ? 0.78 : 0.84)) * (lowCrowd ? 0.6 : 1), step = CR ? (phone ? 1.1 : 0.85) : (phone ? 0.62 : 0.5);
  const seatsXYZ = [], seatsCol = [];
  for (let r = 0; r < ROWS; r++) {
    const pts = ring(r * TREAD + TREAD * 0.58), z = Z0 + r * RISE + 0.36;
    for (let i = 0; i < NP; i++) {
      if (isAisle(i) || isOpen(i) || isOpen((i + 1) % NP)) continue;
      const a = pts[i], b = pts[(i + 1) % NP], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(len / step)); if (len < 0.01) continue;
      for (let k = 0; k < n; k++) {
        const id = r * 10007 + i * 131 + k; if (rnd(id) > occ) continue;
        const t = (k + 0.5) / n + (rnd(id + 7) - 0.5) * 0.3 / n;
        seatsXYZ.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z + (rnd(id + 3) - 0.5) * 0.08]);
        seatsCol.push(pickWeighted(V.crowd, rnd(id + 11)));
      }
    }
  }
  if (V.picnic) {
    // the village: spectators on the bank in deckchairs and on rugs, thin and never behind the sightscreens
    const bz = o => o < 4 ? o / 4 * 0.8 : o < 9 ? 0.8 + (o - 4) / 5 * 0.7 : 1.5 - (o - 9) / 5 * 0.25;
    const canvas = ['#2f6f9e', '#c74a4a', '#e9d7a8', '#3f7f5a', '#f2efe6'].map(c => layer(c, 3)), frame = layer('#8a6a48', 3);
    for (const o of [1.6, 3.2, 5.4]) { const pts = ring(o);
      for (let i = 0; i < NP; i++) {
        const a = pts[i], b = pts[(i + 1) % NP], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(len / 1.7);
        for (let k = 0; k < n; k++) {
          const id = 70001 + Math.round(o * 10) * 977 + i * 131 + k; if (rnd(id) > (phone ? 0.22 : 0.32)) continue;
          const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = bz(o);
          if (Math.abs(x) < 9 && Math.abs(y) > HY - 3) continue;
          const chair = rnd(id + 5) < 0.55, yaw = Math.atan2(-x, -y);
          seatsXYZ.push([x, y, z + (chair ? 0.55 : 0.32)]); seatsCol.push(pickWeighted(V.crowd, rnd(id + 11)));
          if (chair) { const ry = Math.atan2(-x, y), cc = canvas[Math.floor(rnd(id + 9) * canvas.length)], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.45, ry, 0, 'YXZ'));   // faces the pitch, leans back
            put('bg', new THREE.BoxGeometry(0.6, 0.75, 0.06), cc, new THREE.Matrix4().compose(v3(x - Math.sin(yaw) * 0.32, y - Math.cos(yaw) * 0.32, z + 0.55), q, new THREE.Vector3(1, 1, 1))).userData.side = sideOf(x, y);
            box('bg', cc, x, y, z + 0.28, 0.6, 0.5, 0.05, ry).userData.side = sideOf(x, y);
          } else if (rnd(id + 13) < 0.5) box('bg', canvas[Math.floor(rnd(id + 17) * canvas.length)], x + 0.4, y, z, 1.4, 1.2, 0.03).userData.side = sideOf(x, y);   // a rug
        }
      }
    }
  }
  if (V.bankStand != null) {
    // Wellington: one covered stand on the bank, square of the wicket; the rest of the ground is the grass bank. Seats on 8 rows from the
    // top of the bank, a back wall, and a light roof on posts
    const thS = V.bankStand, inS = i => { const a = Math.atan2(base0[i][1], base0[i][0]); return Math.abs(Math.atan2(Math.sin(a - thS), Math.cos(a - thS))) < 0.42; };
    const R8 = phone ? 6 : 8, o0 = 14, sz = r => 1.25 + r * 0.5, seatC = layer(S.seat, 3), seat2C = layer(S.seat2, 3), riserC = layer(S.riser, 3);
    for (const run of runs(inS)) {
      for (let r = 0; r < R8; r++) { const A = ring(o0 + r * 0.9), B = ring(o0 + (r + 1) * 0.9);
        strip('bg', sub(at(A, sz(r)), run), sub(at(B, sz(r)), run), r % 2 ? seat2C : seatC, false); strip('bg', sub(at(B, sz(r)), run), sub(at(B, sz(r + 1)), run), riserC, false); }
      const oT = o0 + R8 * 0.9, zT = sz(R8);
      strip('bg', sub(at(ring(oT), zT), run), sub(at(ring(oT), zT + 3.2), run), layer(S.wall, 4), false);
      strip('bg', sub(at(ring(o0 + 1.5), zT + 3.0), run), sub(at(ring(oT + 0.3), zT + 3.4), run), layer(S.roof, 4), false);
      for (const i of run) if (i % 2 === 0) { const q = ring(o0 + 1.6)[i]; cyl('bg', layer(S.trim, 4), q[0], q[1], sz(1), 0.07, zT + 3.0 - sz(1), 5); }
      for (let r = 0; r < R8; r++) { const pts = ring(o0 + r * 0.9 + 0.5), z = sz(r) + 0.36;
        for (const i of run) { const a = pts[i], b = pts[(i + 1) % NP]; if (!inS((i + 1) % NP)) continue; const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(len / step));
          for (let k = 0; k < n; k++) { const id = 50003 + r * 10007 + i * 131 + k; if (rnd(id) > occ) continue; const t = (k + 0.5) / n;
            seatsXYZ.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z]); seatsCol.push(pickWeighted(V.crowd, rnd(id + 11))); } } }
    }
  }
  const dotGeo = track(new THREE.SphereGeometry(CR ? 0.26 : 0.17, lowCrowd ? 5 : phone ? 6 : 7, lowCrowd ? 3 : 4)); dotGeo.scale(1, 1.18, 1);      // bigger dots far away
  const crowdMat = withSides(style === 'real' ? track(new THREE.MeshLambertMaterial()) : track(new THREE.MeshToonMaterial({ gradientMap: ramp(LOOK.shadeCrowd) })));
  // the crowd's life, all in the vertex shader (no CPU cost, still one draw call; art/POLISH.md): every dot has its own habits from a
  // hash of its instance id, so no two move in step. Idle: a breath, a slow lean (fidgeters), bursts of nods (chatters), now and then
  // one gets up and sits down again. Tennis hushes while the ball is in play. A reaction (uReact: seconds since it started, its
  // strength, the angle round the bowl it starts from, its kind) ripples out from that side: applause first, then hops, and for a
  // big moment the seats stand up; each dot settles in its own time. Cricket adds cards held up for a four or a six and, after a
  // quiet spell, a Mexican wave (uWave: the front's angle and its strength).
  const crowdU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uDR: { value: CR ? 0.26 : 0.17 }, uHush: { value: 0 },
    uReact: { value: new THREE.Vector4(99, 0, 0, 0) }, uWave: { value: new THREE.Vector2(0, 0) },
    uCardA: { value: C('#f6f3ea') }, uCardB: { value: C('#cfe0f0') } };   // cards: cream and a pale blue, never orange
  const crowdSides = crowdMat.onBeforeCompile;
  crowdMat.onBeforeCompile = (sh, r) => {
    crowdSides(sh, r); Object.assign(sh.uniforms, crowdU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uDR, uHush; uniform vec4 uReact; uniform vec2 uWave; uniform vec3 uCam; varying vec2 vCard;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]); float id = float(gl_InstanceID), t = uTime, r = uDR;
          float h1 = fract(sin(id * 12.9898) * 43758.5453), h2 = fract(sin(id * 78.233) * 24634.6345), h3 = fract(sin(id * 39.425) * 13758.937), h4 = fract(sin(id * 93.989) * 35791.113);
          vec2 rad = normalize(-ip.xz + vec2(1e-4)), tng = vec2(-rad.y, rad.x);   // toward the play, and along the row
          float ang = atan(-ip.z, ip.x), calm = 1.0 - uHush * 0.75; vec3 off = vec3(0.0); float sy = 1.0;
          // idle: everyone breathes at their own rate; then one habit each
          off.y += sin(t * (1.5 + h1 * 1.9) + h2 * 40.0) * 0.05 * r;
          if (h2 < 0.3) off.xz += tng * sin(t * (0.3 + h3 * 0.45) + h1 * 20.0) * sin(t * (0.8 + h4 * 0.6) + h3 * 7.0) * 0.4 * r * calm;
          else if (h2 < 0.46) off.y += abs(sin(t * (8.0 + h4 * 5.0))) * 0.13 * r * calm * smoothstep(0.55, 0.85, sin(t * (0.2 + h3 * 0.25) + h1 * 30.0));
          else if (h2 < 0.51) { float up = smoothstep(0.93, 0.985, sin(t * (0.04 + h3 * 0.05) + h1 * 60.0)) * (1.0 - uHush); off.y += up * 0.9 * r; sy += up * 0.3; off.xz += tng * up * sin(t * 1.3 + h4 * 9.0) * 0.5 * r; }
          // a reaction: it reaches this seat after a ripple delay, swells, holds and settles in the seat's own time
          float aD = abs(atan(sin(ang - uReact.z), cos(ang - uReact.z))), s = uReact.y;
          float tr = uReact.x - aD * 0.3 - h1 * 0.4, hold = 0.6 + h4 * 1.4 + s * 1.8;
          float env = smoothstep(0.0, 0.3, tr) * (1.0 - smoothstep(hold, hold + 0.8 + h2 * 1.2, tr)) * step(h3, 0.2 + s * 0.8);
          float clap = abs(sin(t * (24.0 + h4 * 10.0) + h1 * 9.0));
          off.y += clap * 0.1 * r * env;                                                           // applause: a fast shimmer
          float hop = max(0.0, sin(t * (12.0 + h2 * 6.0) + h1 * 6.2832)) * smoothstep(0.35, 0.75, s);
          off.y += hop * (0.3 + 0.4 * s) * r * env; sy += (hop - 0.4) * 0.12 * env * smoothstep(0.35, 0.75, s);   // stretch up, squash down
          float stand = env * smoothstep(0.55, 0.95, s) * step(h4, s * 0.95);                      // the big moments bring the seats up
          off.y += stand * 0.85 * r; sy += stand * 0.3;
          // cricket: cards up for a four or a six (about one seat in eight), flat toward the play, waved above the head
          vCard = vec2(0.0, step(0.5, h4));
          if (uReact.w > 1.5 && h1 > 0.87) { float c = smoothstep(0.1, 0.5, tr) * (1.0 - smoothstep(hold + 0.6, hold + 1.4, tr));
            vec3 rd = vec3(rad.x, 0.0, rad.y), td = vec3(tng.x, 0.0, tng.y); float a = dot(transformed, rd), b = dot(transformed, td);
            transformed += rd * a * -0.85 * c + td * b * 1.1 * c; transformed.y *= 1.0 + 0.1 * c;
            off.y += c * (1.5 + 0.15 * sin(t * (7.0 + h2 * 4.0))) * r; off.xz += tng * c * sin(t * (5.0 + h3 * 3.0) + h2 * 9.0) * 0.3 * r; vCard.x = c; }
          // the Mexican wave: the seats near the front stand and lift their arms (a tall stretch), in a band that runs round the bowl
          float wd = abs(atan(sin(ang - uWave.x), cos(ang - uWave.x))) + (h3 - 0.5) * 0.08, wv = (1.0 - smoothstep(0.05, 0.3, wd)) * uWave.y;
          off.y += wv * 1.1 * r; sy += wv * 0.45;
          transformed.y *= sy; transformed += off;
          if (distance((modelMatrix * vec4(ip, 1.0)).xyz, uCam) < 5.0) transformed *= 0.0; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCardA, uCardB; varying vec2 vCard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, mix(uCardA, uCardB, vCard.y), vCard.x);');
  };
  const crowd = new THREE.InstancedMesh(dotGeo, crowdMat, seatsXYZ.length); crowd.name = 'crowd'; crowd.frustumCulled = false;
  const mtx = new THREE.Matrix4(), q0 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  seatsXYZ.forEach((p, i) => { const s = 0.9 + rnd(i * 3 + 1) * 0.25; crowd.setMatrixAt(i, mtx.compose(v3(p[0], p[1], p[2]), q0, one.set(s, s, s))); crowd.setColorAt(i, style === 'real' ? C(seatsCol[i]).offsetHSL(rnd(i) * 0.6, 0.3, 0) : layer(seatsCol[i], 3).lerp(seat, style === 'graphic' ? 0.1 : 0.3)); });
  crowd.instanceMatrix.needsUpdate = true; if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  dotGeo.setAttribute('aSide', new THREE.InstancedBufferAttribute(new Float32Array(seatsXYZ.map(p => sideOf(p[0], p[1]))), 1));
  props.add(crowd);

  // ---- boards: one canvas atlas for every board message, one mesh along the front walls
  const atlas = document.createElement('canvas'); atlas.width = 1024; atlas.height = 512; const ac = atlas.getContext('2d');
  const title = opts.title || (CR ? 'SCOUT SIXES' : 'SCOUT SMASH');
  // opts.boards: up to six messages for the board atlas (the venue city and SCOUT GAMES fill the last two rows)
  const msgs = [...(opts.boards || (CR ? BOARDS_CRICKET : BOARDS)).slice(0, 6), V.city, 'SCOUT GAMES'], RW = 1024, RH = 64;
  msgs.forEach((t, i) => { const y = i * RH; ac.fillStyle = V.boards.bg; ac.fillRect(0, y, RW, RH); ac.fillStyle = V.boards.fg; ac.textAlign = 'center'; ac.textBaseline = 'middle';
    let fs = 40; ac.font = `700 ${fs}px Inter, system-ui, sans-serif`; while (ac.measureText(t).width > 900 && fs > 16) { fs -= 2; ac.font = `700 ${fs}px Inter, system-ui, sans-serif`; } ac.fillText(t, RW / 2, y + RH / 2 + 2); });
  const atlasTex = track(new THREE.CanvasTexture(atlas)); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = phone ? 2 : 8;
  {
    const P2 = [], U2 = [], I2 = []; let vi = 0;
    const board = (x0, y0, x1, y1, z0, z1, m) => { const v = (m % 8) / 8, v1 = v + 1 / 8, a = v3(x0, y0, z0), b = v3(x1, y1, z0), c = v3(x1, y1, z1), d = v3(x0, y0, z1);
      for (const p of [a, b, c, d]) P2.push(p.x, p.y, p.z); U2.push(0, 1 - v1, 1, 1 - v1, 1, 1 - v, 0, 1 - v); I2.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4; };
    const yb = FY - 0.01, xb = FX - 0.01;
    // a board faces the court: its left edge (seen from the court) comes first
    if (CR && V.bank) { /* the club ground has a rope and no boards */ }
    else if (CR) { const pts = ring(-0.27); for (let i = 0; i < NP; i++) { if (isAisle(i)) continue; const a = pts[i], b = pts[(i + 1) % NP]; board(b[0], b[1], a[0], a[1], 0.08, 0.88, i); } }
    else if (!V.ivy) for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const x0 = -6 + i * 4; board(e > 0 ? x0 : x0 + 4, e * yb, e > 0 ? x0 + 4 : x0, e * yb, 0.12, 0.95, i + (e > 0 ? 0 : 3)); }
    if (!CR) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const y0 = -15 + i * 5; board(s * xb, s > 0 ? y0 + 5 : y0, s * xb, s > 0 ? y0 : y0 + 5, 0.12, 0.95, i + (s > 0 ? 2 : 5)); }
    const g = track(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); g.setIndex(I2);
    const bm = new THREE.Mesh(g, track(new THREE.MeshBasicMaterial({ map: atlasTex, color: layer('#ffffff', 2), side: THREE.FrontSide }))); bm.name = 'boards'; props.add(bm);
  }

  // ---- the scoreboard: one canvas, two faces (one at each end, so it shows after the change of ends)
  const sbc = document.createElement('canvas'); sbc.width = 1024; sbc.height = 320; const sbx = sbc.getContext('2d');
  const scoreTex = track(new THREE.CanvasTexture(sbc)); scoreTex.colorSpace = THREE.SRGBColorSpace; scoreTex.anisotropy = phone ? 2 : 8;
  let scoreKey = null, clockMin = -1; const farEnd = [];   // fixed far-end objects, hidden when the camera is behind that end
  // the match board (Smash): name | finished sets (dim) | games | points (cream cell), a ball-coloured dot for the server,
  // TIEBREAK over the points in a tiebreak; the daily (tiebreak only) shows the points alone. The order and colours follow the
  // in-game scorebug (smash-menus): Scout's name in brand orange, points on a cream cell, the HUD face if it has loaded.
  const HUD = "'MMS HUD', 'Barlow Condensed', Inter, system-ui, sans-serif";
  function drawMatch(M, names) {
    const B = V.score, c = sbx, Sc = window.SmashScore, L = Sc.label(M, names), srv = Sc.serverOf(M), tbOnly = !!M.fmt.tiebreakOnly;
    drawScore(null);                                                            // frame, background and the SW19 clock
    const x0 = V.clock ? 290 : 30, right = 1000, rowY = [118, 228], cellW = 120, cellX = right - cellW;
    const sets = tbOnly ? [] : L.sets, colW = 70, gamesX = cellX - 24, setsX0 = gamesX - (tbOnly ? 0 : colW) - sets.length * colW;
    c.textBaseline = 'middle';
    if (M.tiebreak) { c.font = `800 30px ${HUD}`; c.fillStyle = B.dim; c.textAlign = 'right'; c.fillText(tbOnly ? 'DAILY TIEBREAK' : 'TIEBREAK', right, 46); }
    for (let i = 0; i < 2; i++) {
      const y = rowY[i];
      if (srv === i && M.winner == null) { c.fillStyle = BALL.color; c.beginPath(); c.arc(x0 + 12, y, 11, 0, Math.PI * 2); c.fill(); }
      c.textAlign = 'left'; c.font = `800 64px ${HUD}`; c.fillStyle = i === 0 ? '#FF5408' : B.fg;
      let nm = String(names[i]).toUpperCase(); const maxW = setsX0 - (x0 + 36) - 16; while (c.measureText(nm).width > maxW && nm.length > 3) nm = nm.slice(0, -1);
      c.fillText(nm, x0 + 36, y + 2);
      c.textAlign = 'center';
      sets.forEach((st, k) => { c.font = `800 56px ${HUD}`; c.fillStyle = B.dim; c.fillText(String(st[i]), setsX0 + k * colW + colW / 2, y + 2); });
      if (!tbOnly) { c.font = `800 64px ${HUD}`; c.fillStyle = B.fg; c.fillText(String(L.games[i]), gamesX - colW / 2, y + 2); }
      // points: a cream cell; against AD the other side reads 40 (as the HUD)
      const pt = L.pts[i] === '' ? '40' : L.pts[i];
      c.fillStyle = '#F2EBE8'; c.fillRect(cellX, y - 46, cellW, 92); c.fillStyle = '#0A0805'; c.font = `800 62px ${HUD}`; c.fillText(M.winner != null ? '' : pt, cellX + cellW / 2, y + 3);
    }
    if (sets.length) { c.fillStyle = B.dim; c.fillRect(gamesX - colW - 4, 72, 3, 200); }    // the line between finished sets and this set
    scoreTex.needsUpdate = true;
  }
  let matchKey = '';
  function drawScore(text) {
    const B = V.score, c = sbx; c.fillStyle = B.frame; c.fillRect(0, 0, 1024, 320); c.fillStyle = B.bg; c.fillRect(10, 10, 1004, 300);
    c.textBaseline = 'middle'; c.textAlign = 'center';
    let x0 = 0;
    if (V.clock) {                                   // SW19: a plain clock face over the board, set to the player's local time
      x0 = 150; const cx = 150, cy = 160, r = 112, d = new Date(), mi = d.getMinutes(), hr = d.getHours() % 12 + mi / 60;
      c.fillStyle = '#f4efe2'; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill(); c.strokeStyle = B.bg; c.lineWidth = 6; c.stroke();
      c.fillStyle = '#1b1b1b'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.fillRect(cx + Math.sin(a) * (r - 18) - 4, cy - Math.cos(a) * (r - 18) - 4, 8, 8); }
      const hand = (a, len, w) => { c.save(); c.translate(cx, cy); c.rotate(a); c.fillRect(-w / 2, -len, w, len + 12); c.restore(); };
      hand(hr / 12 * Math.PI * 2, 58, 12); hand(mi / 60 * Math.PI * 2, 88, 7); clockMin = mi;
    }
    if (text === null) return;                       // the match board draws the rest
    const parts = String(text || '').trim();
    if (parts.includes('\n')) {                     // two free lines (the Sixes board: score, then overs)
      const [a, b] = parts.split('\n'); c.textAlign = 'center'; c.fillStyle = B.fg; c.font = '800 76px Inter, system-ui, sans-serif'; c.fillText(a, 512, 112);
      c.fillStyle = B.dim; c.font = '700 48px Inter, system-ui, sans-serif'; c.fillText(b, 512, 222); scoreTex.needsUpdate = true; return;
    }
    const m = parts.match(/^(\S+)\s+(.*?)\s*:\s*(.*?)\s+(\S+)$/);
    const cxT = x0 ? 640 : 512, nameX = x0 ? 300 : 90, numX = x0 ? 980 : 934;
    if (m) {
      const L = m[2].trim().split(/\s+/), R = m[3].trim().split(/\s+/);
      c.font = '700 54px Inter, system-ui, sans-serif'; c.textAlign = 'left'; c.fillStyle = B.dim;
      c.fillText(m[1], nameX, 108); c.fillText(m[4], nameX, 222);
      c.textAlign = 'right'; c.fillStyle = B.fg; c.font = '800 80px Inter, system-ui, sans-serif';
      c.fillText(L.join('  '), numX, 108); c.fillText(R.reverse().join('  '), numX, 222);
    } else { c.font = '700 64px Inter, system-ui, sans-serif'; c.fillStyle = B.fg; c.fillText(parts || V.city, cxT, 120); c.fillStyle = B.dim; c.font = '700 40px Inter, system-ui, sans-serif'; c.fillText(parts ? V.city : title, cxT, 210); }
    scoreTex.needsUpdate = true;
  }
  function updateScoreboard(score) { const k = score || ''; const mi = new Date().getMinutes(); if (k === scoreKey && (!V.clock || mi === clockMin)) return; scoreKey = k; drawScore(k); }
  drawScore('');
  // a font that arrives after the first draw (Google's Inter loads without blocking, smash/index.html): draw the boards again
  if (typeof document !== 'undefined' && document.fonts) { const again = () => { matchKey = ''; scoreKey = null; }; document.fonts.ready.then(again); if (document.fonts.addEventListener) { document.fonts.addEventListener('loadingdone', again); disposables.push({ dispose: () => document.fonts.removeEventListener('loadingdone', again) }); } }
  {
    // one board at the far end, fixed (it does not turn with the ends: the near end must stay clear for the cameras)
    if (!V.noScore) {
    // the village has a timber score hut on the bank, beside the far sightscreen
    const hut = V.scoreHut, sw = hut ? 7 : CR ? 16 : 9.0, shh = hut ? 2.6 : CR ? 5 : 2.8, xS = hut ? -16 : 0;
    const yE = hut ? HY + 10 : HY + TREAD * Math.round(ROWS * 0.55), zE = hut ? 2.3 : Z0 + RISE * ROWS + 0.6, zM = Z0 + RISE * Math.round(ROWS * 0.55);
    const p = track(new THREE.PlaneGeometry(sw, shh)); p.translate(xS, zE + shh / 2, -yE);
    const sb = new THREE.Mesh(p, track(new THREE.MeshBasicMaterial({ map: scoreTex }))); sb.name = 'scoreboard'; group.add(sb); farEnd.push(sb);
    if (hut) { const wood = layer('#8c6a4a', 3), roofG = new THREE.CylinderGeometry(2.4, 2.4, sw + 1.6, 3); roofG.rotateX(-Math.PI / 2); roofG.rotateY(Math.PI / 2);
      box('bg', wood, xS, yE + 1.45, 1.45, sw + 0.8, 2.8, shh + 1.8); put('bg', roofG, layer('#2f5a3c', 3), M(xS, yE + 1.45, 1.45 + shh + 1.8 + 0.5, 0, 1, 0.42, 1)); }
    else for (const s of [-1, 1]) box('fx', layer(S.wall, 3), s * 3.2, yE + 0.4, zM, 0.3, 0.3, zE - zM);   // the posts (the canvas draws the frame)
    }
  }

  // ================================================================ 5. venue signatures: roof, ivy, flowers, flags, trees, floods
  const roofC = layer(S.roof, 4), underC = layer(S.roofUnder, 4);
  if (V.roof === 'truss' || V.roof === 'arch' || V.roof === 'ring') {
    // a cantilever canopy over the upper rows of the side stands: fascia, underside, and a light truss rhythm
    // ('ring', New York: the deep, high frame of an open retractable roof)
    const z1 = TOP_Z + (V.roof === 'ring' ? 4.5 : 2.4), inner = TOP_O - (V.roof === 'arch' ? 7.5 : V.roof === 'ring' ? 11 : 5.5);
    for (const run of runs(i => !isEnd[i] && !isOpen(i))) {
      const A = at(sub(ring(TOP_O + 0.4), run), z1), B = at(sub(ring(inner), run), z1 - 0.25), B2 = at(sub(ring(inner), run), z1 - 1.1);
      strip('bg', B, A, roofC, false); strip('bg', A.map(p => [p[0], p[1], p[2] - 0.35]), B, underC, false);
      strip('bg', B2, B, i => (run[i] % 3 === 0 ? layer(S.trim, 4) : roofC), false);
      for (const i of run) if (i % (V.roof === 'truss' ? 3 : 2) === 0) { const a = ring(TOP_O)[i], b = ring(inner)[i]; put('bg', new THREE.CylinderGeometry(0.06, 0.06, 1, 4), layer(S.trim, 4), lineM(a[0], a[1], TOP_Z + 1.6, b[0], b[1], z1 - 1.1)); }
    }
    // the roof shades the top rows
  }
  if (V.roof === 'canopy') {
    // Bridgetown: pastel canopies on thin posts over the side stands, one colour for each bay
    const z1 = TOP_Z + 3.0, inner = TOP_O - 4.6, r0 = Math.round(inner / TREAD), pastel = (V.canopyCols || ['#e9a091', '#9fd8cb', '#f3e2a6', '#a9c6ea', '#e8b4cf']).map(c => layer(c, 4));
    for (const run of runs(i => !isEnd[i] && !isOpen(i))) {
      const A = at(sub(ring(TOP_O + 0.5), run), z1), B = at(sub(ring(inner), run), z1 - 0.8);
      strip('bg', B, A, i => pastel[Math.floor(run[i] / 3) % pastel.length], false);
      strip('bg', A.map(q => [q[0], q[1], q[2] - 0.15]), B.map(q => [q[0], q[1], q[2] - 0.15]), underC, false);
      for (const i of run) if (i % 3 === 0) { const b = ring(inner + 0.3)[i], zb = Z0 + r0 * RISE; cyl('bg', layer(S.trim, 4), b[0], b[1], zb, 0.07, z1 - 0.8 - zb, 5); }
    }
  }
  function lineM(x0, y0, z0, x1, y1, z1) { const a = v3(x0, y0, z0), b = v3(x1, y1, z1), d = b.clone().sub(a), l = d.length(); return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, l, 1)); }
  let lightsMesh = null, glowMat = null;
  if (V.floods) {
    // Melbourne: a ring of flood lamps under the canopy edge (unlit, bright), and the court pool of light in the court shader
    const pts = ring(TOP_O - 7.5), g = [];
    for (let i = 0; i < NP; i += 1) { if (isEnd[i]) continue; const p = pts[i], s = track(new THREE.SphereGeometry(0.22, 6, 4)); s.translate(p[0], TOP_Z + 2.4 - 1.25, -p[1]); g.push(clean(s)); glowP.push([p[0], TOP_Z + 1.15, -p[1], 2.6]); }
    const lampC = C('#fff7e6'); g.forEach(x => flatGeos.push(paint(x, lampC)));
  }
  let ivyMesh = null;
  if (V.ivy) {
    // SW19: ivy over the end walls, behind each baseline (cel leaves, alpha cut; a mid-ground layer behind the opponent)
    const t = tex('ivy', true, true); t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(4, 1);
    const g = [];
    for (const e of [-1, 1]) { const p = track(new THREE.PlaneGeometry(2 * (HX - R0) + 0.2, 1.25)); p.rotateY(e > 0 ? 0 : Math.PI); p.translate(0, 0.62, -e * (FY - 0.02 + 0.0)); g.push(p); }
    ivyMesh = new THREE.Mesh(mergeGeometries(g), track(new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, color: layer('#ffffff', 2) }))); ivyMesh.name = 'ivy'; ivyMesh.position.y = 0.001; props.add(ivyMesh);
    ivyMesh.visible = true;
  }
  if (V.flowers) {
    // SW19: flower boxes along the trim of the front wall at the corners (pink and white, kept pale)
    const pts = ring(-0.12), fl = [layer('#e7b3c4', 2), layer('#f3eee6', 2), layer('#c98aa8', 2)];
    for (let i = 0; i < NP; i++) { const p = pts[i]; if (Math.abs(p[1]) < FY - 1 && Math.abs(p[0]) < FX - 1) continue; if (i % 2) continue;
      const sd = sideOf(p[0] * 1.2, p[1] * 1.2);   // a box straddles the fence line: it hides with the stand behind it, as one piece
      box('bg', layer('#2b4a35', 2), p[0], p[1], 1.1, 0.5, 0.5, 0.18).userData.side = sd;
      if (!phone) for (let k = 0; k < 3; k++) ball('bg', fl[(i + k) % 3], p[0] + (k - 1) * 0.15, p[1], 1.34, 0.12, 1, 1, 0.8, 6).userData.side = sd; }
  }
  if (V.blossom) {
    // Tokyo: blossom clusters along the trim of the front wall all round the court (the broadcast camera sees the court walls, not the
    // banners up on the back wall); each cluster hides with the stand behind it, as SW19's flower boxes do
    const pts = ring(-0.12), fl = ['#f4b6c8', '#f9d9e3', '#e88fab'].map(c => layer(c, 2));
    for (let i = 0; i < NP; i++) { if (phone && i % 2) continue; const p = pts[i], sd = sideOf(p[0] * 1.2, p[1] * 1.2);
      for (let k = 0; k < 3; k++) ball('bg', fl[(i + k) % 3], p[0] + (k - 1) * 0.16, p[1], 1.22 + (k % 2) * 0.1, 0.12, 1, 1, 0.8, 6).userData.side = sd; }
  }
  if (V.flags) {
    // Paris: pennants on poles along the rim (venue colours, no national or event flags)
    const pts = ring(TOP_O + 0.2), cols = (V.flagCols || ['#efe6d3', '#c98a63', '#2a4a39']).map(c => layer(c, 4));
    for (let i = 0; i < NP; i += 4) { if (isEnd[i]) continue; const p = pts[i]; cyl('bg', layer('#d8d2c4', 4), p[0], p[1], TOP_Z + 1.6, 0.04, 3.0, 4);
      put('bg', new THREE.PlaneGeometry(0.9, 0.5), cols[(i / 4) % 3], M(p[0] + 0.45, p[1], TOP_Z + 4.3, 0)); }
  }
  if (CR) {
    // the boundary rope: a low cream prism a few metres inside the boards
    const oR = BND ? BND - HX : -3.0, A = ring(oR - 0.2), B = ring(oR), Cc = ring(oR + 0.2), rc = layer(kit.rope, 1);   // with BND the rope's centre is exactly at the boundary
    strip('fx', at(A, 0.0), at(B, 0.14), rc, true); strip('fx', at(B, 0.14), at(Cc, 0.0), rc, true);
    // sightscreens behind each end, beyond the boundary: flat colour, unlit, the ball's backdrop (SIXES-SPEC 3)
    const sc = []; const scC = C(V.screen);
    for (const e of [-1, 1]) { const g = new THREE.BoxGeometry(14, 7.5, 0.4); g.translate(0, 3.75 + 0.3, -e * (HY + 0.6)); sc.push(paint(clean(g), scC)); }
    // a frame round each screen and its legs (Sixes quality pass, 2026-11-19: it read as a flat slab); the face the ball shows against is unchanged
    { const dark = scC.r + scC.g + scC.b < 1.2, frC = dark ? C(S.trim).lerp(air, 0.25) : C('#3d464b').lerp(air, 0.15);
      for (const e of [-1, 1]) { const z = -e * (HY + 0.6 + 0.08), f = new THREE.BoxGeometry(14.5, 8.0, 0.36); f.translate(0, 3.75 + 0.3, z); sc.push(paint(clean(f), frC));
        for (const x of [-6.4, -2.2, 2.2, 6.4]) { const l = new THREE.BoxGeometry(0.22, 0.4, 0.5); l.translate(x, 0.2, z); sc.push(paint(clean(l), frC)); } } }
    flatGeos.push(...sc);   // in the flat mesh (cricket grounds never turn with the ends)
  }
  let pylonMesh = null;
  if (V.pylons) {
    // floodlight towers outside the bowl: a tapering mast (bowl colours) and a bright lamp bank leaning in
    const n = V.pylons, lamps = [], R2 = Math.max(HX, HY) + TOP_O + 6;
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * Math.PI * 2 + (n === 4 ? 0 : 0.2), x = Math.cos(a) * (HX + TOP_O + 6), y = Math.sin(a) * (HY + TOP_O + 6), h = TOP_Z + 34;
      put('bg', new THREE.CylinderGeometry(0.6, 1.4, h, 6), layer(S.trim, 4), M(x, y, h / 2));
      const g = new THREE.BoxGeometry(9, 4.5, 0.6); g.rotateX(0.5); g.rotateY(Math.atan2(-x, y)); g.translate(x, h + 1.5, -y); lamps.push(clean(g));
    }
    const pyC = C(V.sky.stars ? '#fff8e8' : '#e8ecf0'); lamps.forEach(x => flatGeos.push(paint(x, pyC)));
    // the lamps lit (Sixes quality pass, 2026-11-19): a soft glow round each lamp bank on a ground that plays under lights (V.lampGlow:
    // the strength). Quads facing the middle, added light, one draw call; none on a day ground
    if (V.lampGlow && typeof document !== 'undefined') {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const gx = cv.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,250,236,1)'); gr.addColorStop(0.18, 'rgba(255,244,220,0.55)'); gr.addColorStop(0.5, 'rgba(255,236,205,0.14)'); gr.addColorStop(1, 'rgba(255,230,200,0)');
      gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
      const gt = track(new THREE.CanvasTexture(cv)); gt.colorSpace = THREE.SRGBColorSpace;
      const quads = [];
      for (let k = 0; k < n; k++) {
        const a = (k + 0.5) / n * Math.PI * 2 + (n === 4 ? 0 : 0.2), x = Math.cos(a) * (HX + TOP_O + 6), y = Math.sin(a) * (HY + TOP_O + 6), h = TOP_Z + 34, l = Math.hypot(x, y);
        const g = new THREE.PlaneGeometry(30, 18); g.rotateY(Math.atan2(-x, y)); g.translate(x - x / l * 1.2, h + 1.5, -(y - y / l * 1.2)); quads.push(g);
      }
      const gm = track(new THREE.MeshBasicMaterial({ map: gt, color: new THREE.Color(1, 1, 1).multiplyScalar(V.lampGlow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      const gmesh = new THREE.Mesh(track(mergeGeometries(quads)), gm); gmesh.name = 'lampGlow'; gmesh.renderOrder = 4; props.add(gmesh); quads.forEach(g => g.dispose());
    }
  }
  let netsMesh = null, backNet = null;
  if (V.nets) {
    // practice nets: a lane round the batter's end (open toward the bowler), poles outlined as L1 props, netting as the tennis net.
    // Desktop adds a lane on each side. backNet is its own mesh, so a camera behind the batter can hide it.
    const W2 = 1.7, Y0 = -13.2, Y1 = 3.0, HN = 3.2, lanes = phone ? [0] : [-1, 0, 1], poleC = layer(kit.poles, 1), sides = [], backs = [];
    const quadNet = (list, ax, ay, az, bx, by, bz, cx, cy, cz) => {          // a net panel from three corners (a, b, c; d = a + c - b)
      const g = new THREE.BufferGeometry(), A = v3(ax, ay, az), B = v3(bx, by, bz), Cn = v3(cx, cy, cz), D = A.clone().add(Cn).sub(B);
      g.setAttribute('position', new THREE.Float32BufferAttribute([A, B, Cn, D].flatMap(p => [p.x, p.y, p.z]), 3));
      const lu = A.distanceTo(B) / 0.05, lv = B.distanceTo(Cn) / 0.05; g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, lu, 0, lu, lv, 0, lv], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); list.push(g); };
    for (const l of lanes) {
      const xc = l * W2 * 2;
      for (const sx of [-1, 1]) quadNet(sides, xc + sx * W2, Y0, 0, xc + sx * W2, Y1, 0, xc + sx * W2, Y1, HN);
      quadNet(sides, xc - W2, Y0, HN, xc - W2, Y1, HN, xc + W2, Y1, HN);
      quadNet(backs, xc - W2, Y0, 0, xc + W2, Y0, 0, xc + W2, Y0, HN);
      for (const sx of [-1, 1]) for (let y = Y0; y <= Y1 + 0.01; y += (Y1 - Y0) / 4) cyl('fx', poleC, xc + sx * W2, y, 0, 0.035, HN, 8);
    }
    const netM = track(new THREE.MeshBasicMaterial({ map: tex('net_cell', true, true), color: C(kit.net), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.02 }));   // a veil, not a wall
    netsMesh = new THREE.Mesh(track(mergeGeometries(sides)), netM); netsMesh.name = 'nets'; netsMesh.renderOrder = 2; group.add(netsMesh);
    backNet = new THREE.Mesh(track(mergeGeometries(backs)), netM); backNet.name = 'nets_back'; backNet.userData.y = Y0; backNet.renderOrder = 2; group.add(backNet);
    sides.concat(backs).forEach(g => g.dispose());
  }
  if (V.clubhouse) {
    // the club pavilion beyond the bank at the far end: a timber hut, a veranda and a pitched green roof
    const y0 = HY + 16, wood = layer('#e9e1cc', 3), green = layer('#2f5a3c', 3), white = layer('#f4f1e8', 3);
    box('bg', wood, 0, y0, 0, 16, 7, 4.2); box('bg', green, 0, y0, 4.2, 17, 8, 0.4); put('bg', new THREE.ConeGeometry(6, 3, 4), green, M(0, y0, 5.9, Math.PI / 4, 2.0, 1, 0.95));
    for (let k = -3; k <= 3; k++) box('bg', white, k * 2.4, y0 - 4, 0, 0.18, 0.18, 3.0); box('bg', white, 0, y0 - 4, 3.0, 16, 0.3, 0.25);
  }
  if (V.pavilion) {
    // NW8: a red-brick pavilion with cream trim and two corner towers, set into the far stand
    const y0 = HY + TOP_O * 0.35, brick = layer('#8a4a3a', 3), cream = layer('#ece4cf', 3), zinc = layer('#6f7a7a', 3);
    box('bg', brick, 0, y0 + 6, 0, 46, 12, 15); box('bg', cream, 0, y0 + 0.2, 4.8, 46.4, 0.6, 0.5); box('bg', cream, 0, y0 + 0.2, 9.6, 46.4, 0.6, 0.5);
    for (let k = -5; k <= 5; k++) box('bg', cream, k * 4, y0 - 0.05, 1.2, 0.5, 0.3, 13);
    for (const sx of [-1, 1]) { box('bg', brick, sx * 21, y0 + 5, 0, 6, 6, 21); put('bg', new THREE.ConeGeometry(4.4, 5, 4), zinc, M(sx * 21, y0 + 5, 23.5, Math.PI / 4)); }
    box('bg', cream, 0, y0 + 6, 15, 47, 12.6, 0.8); box('bg', zinc, 0, y0 + 7, 15.8, 40, 8, 1.6);
  }
  // a part that hides as one piece with the stand nearest to it (big props beyond the fence)
  const whole = (g, x, y) => { g.userData.side = sideOf(x, y); return g; };
  if (V.villagePav) {
    // the village pavilion, square of the wicket on the bank: cream weatherboard, a white veranda, a green gabled roof, a clock
    // cupola on the ridge, and a flag on a white pole
    const x0 = HX + 16, z0 = 1.25, wood = layer('#efe6cf', 3), green = layer('#2f5a3c', 3), white = layer('#f6f3ea', 3), ink = layer('#22261f', 3);
    const W = (g) => whole(g, x0, 0);
    W(box('bg', wood, x0 + 2, 0, z0, 7, 18, 4.2));
    const rg = new THREE.CylinderGeometry(4.6, 4.6, 19.2, 3); rg.rotateX(-Math.PI / 2); W(put('bg', rg, green, M(x0 + 2, 0, z0 + 4.2 + 0.5 * 4.6 * 0.42, 0, 1, 0.42, 1)));
    W(box('bg', white, x0 - 2.1, 0, z0 + 3.0, 2.6, 18, 0.16));
    for (let k = 0; k < 7; k++) W(box('bg', white, x0 - 3.2, -8.4 + k * 2.8, z0, 0.18, 0.18, 3.0));
    W(box('bg', white, x0 - 2.0, 0, z0, 3.0, 18, 0.22));                                        // the veranda deck
    W(box('bg', wood, x0 + 2, 0, z0 + 6.1, 1.8, 1.8, 1.6)); put('bg', new THREE.ConeGeometry(1.5, 1.6, 4), green, M(x0 + 2, 0, z0 + 8.5, Math.PI / 4)).userData.side = 0;
    const face = new THREE.CylinderGeometry(0.62, 0.62, 0.06, 14); face.rotateZ(Math.PI / 2); W(put('bg', face, white, M(x0 + 1.07, 0, z0 + 6.9)));
    W(box('bg', ink, x0 + 1.03, 0, z0 + 6.9, 0.04, 0.06, 0.42)); W(box('bg', ink, x0 + 1.03, 0.14, z0 + 6.88, 0.04, 0.32, 0.06));
    W(cyl('bg', white, x0 - 1, 11, z0, 0.07, 9, 5)); W(put('bg', new THREE.PlaneGeometry(1.8, 1.1), green, M(x0 - 1, 11.9, z0 + 8.3, -Math.PI / 2)));
  }
  if (V.oaks) {
    // the village: big oaks beyond the bank and a hedge along its top; the ends behind the sightscreens and the pavilion stay open
    const leaf = [layer('#3d6b33', 3), layer('#4a7a3c', 3), layer('#355e2e', 3)], bark = layer('#4a3b2c', 3), hedge = layer('#33582c', 3);
    strip('bg', at(ring(14), 1.25), at(ring(14), 2.2), hedge, true); strip('bg', at(ring(14), 2.2), at(ring(14.9), 2.2), hedge, true);
    strip('bg', at(ring(14.9), 1.2), at(ring(55), 1.2), layer('#6a9a50', 4), true);                // the fields past the hedge
    const n = phone ? 10 : 16;
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * Math.PI * 2 + (rnd(k) - 0.5) * 0.25; if (Math.abs(Math.sin(a)) > 0.9 || Math.cos(a) > 0.9) continue;
      const R = 19 + rnd(k + 3) * 9, x = Math.cos(a) * (HX + R), y = Math.sin(a) * (HY + R), h = 4.5 + rnd(k + 1) * 2, sc = 1 + rnd(k + 5) * 0.45;
      whole(cyl('bg', bark, x, y, 1.2, 0.45 * sc, h, 6), x, y);
      for (let j = 0; j < 4; j++) whole(ball('bg', leaf[(j + k) % 3], x + (rnd(k * 7 + j) - 0.5) * 4.5 * sc, y + (rnd(k * 11 + j) - 0.5) * 4.5 * sc, 1.2 + h + 1.2 + j * 1.1 * sc, 3.3 * sc, 1, 1, 0.8, phone ? 7 : 9), x, y);
    }
  }
  if (V.palms) {
    // Bridgetown: palms outside the bowl, leaning, with drooping fronds; never behind the sightscreens
    const trunkC = layer('#8a7558', 3), frond = [layer('#3f7a3a', 3), layer('#4f8c44', 3)], n = phone ? 9 : 16;
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * Math.PI * 2 + (rnd(k + 40) - 0.5) * 0.3; if (Math.abs(Math.sin(a)) > 0.92) continue;
      const R = TOP_O + 3 + rnd(k + 41) * 7, x = Math.cos(a) * (HX + R), y = Math.sin(a) * (HY + R), h = 9 + rnd(k + 42) * 4, lean = 0.12 + rnd(k + 43) * 0.18;
      const la = a + (rnd(k + 44) - 0.5) * 1.5, tx = x + Math.cos(la) * Math.sin(lean) * h, ty = y + Math.sin(la) * Math.sin(lean) * h, tz = Math.cos(lean) * h;
      whole(put('bg', new THREE.CylinderGeometry(0.17, 0.27, 1, 6), trunkC, lineM(x, y, 0, tx, ty, tz)), x, y);
      for (let j = 0; j < 7; j++) { const g = new THREE.BoxGeometry(0.9, 0.06, 4.0); g.translate(0, 0, 2.0); g.rotateX(0.45 + rnd(k * 9 + j) * 0.3); g.rotateY(j / 7 * Math.PI * 2 + k);
        whole(put('bg', g, frond[j % 2], M(tx, ty, tz)), x, y); }
    }
  }
  if (V.sea) {
    // Bridgetown: the sea past the bowl on the sunset side (unlit flat colour): deep near the beach, the air colour at the horizon,
    // and a glitter path under the sun
    const thS = Math.atan2(-sunV.z, sunV.x), Rin = Math.max(HX, HY) + 20, Rout = 136, NA = phone ? 32 : 56, NR = 8, P = [], Cc = [], N3 = [];
    // (the sea tilts up toward the horizon, so it reads over the bank from the low cameras)
    const deep = C('#1f6b7d').lerp(air, 0.2), glit = C('#ffe6c2'), sand = C('#e6d3ab').lerp(air, 0.2);
    const colAt = (th, R) => { const f = (R - Rin) / (Rout - Rin); if (f < 0) return sand; const c = deep.clone().lerp(air, Math.pow(f, 0.8) * 0.85); let d = th - thS; d = Math.atan2(Math.sin(d), Math.cos(d));
      return c.lerp(glit, Math.exp(-((d / (0.05 + f * 0.06)) ** 2)) * (0.25 + f * 0.6)); };
    const radii = [Rin - 6, ...Array.from({ length: NR + 1 }, (_, r) => Rin + (Rout - Rin) * Math.pow(r / NR, 1.4))];
    for (let ia = 0; ia < NA; ia++) for (let ir = 0; ir < radii.length - 1; ir++) {
      const t0 = thS - 1.15 + 2.3 * ia / NA, t1 = thS - 1.15 + 2.3 * (ia + 1) / NA, r0 = radii[ir], r1 = radii[ir + 1];
      const q = [[t0, r0], [t1, r0], [t1, r1], [t0, r1]], cs2 = q.map(([t, r]) => ir === 0 ? sand : colAt(t, r));
      for (const k of [0, 2, 1, 0, 3, 2]) { const [t, r] = q[k], w = v3(Math.cos(t) * r, Math.sin(t) * r, 0.9 + 2.6 * Math.max(0, (r - Rin) / (Rout - Rin)) ** 1.2); P.push(w.x, w.y, w.z); Cc.push(cs2[k].r, cs2[k].g, cs2[k].b); N3.push(0, 1, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); flatGeos.push(g);
  }
  // ---- new-venues (2026-10-29): helpers for the backdrops. flatAt: a flat shape (local x along the ring, y up) standing at radius R and
  // angle th, its base at height z0; ridge: a silhouette along an arc from z0 up to h(th). Both go in the one flat mesh (no draw call)
  // (a shape for the bowl mesh, list = bucket.bg, faces the court: that material draws front faces only)
  const flatAt = (R, th, z0, pts, col, list = flatGeos) => { const inw = list !== flatGeos, g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(inw ? -q[0] : q[0], q[1])))); g.translate(0, z0, 0); g.rotateY(th + (inw ? -1 : 1) * Math.PI / 2); g.translate(Math.cos(th) * R, 0, -Math.sin(th) * R); list.push(paint(clean(g), col)); };
  const ridge = (R, th0, th1, n, h, col, z0 = -2) => { const A = [], B = []; for (let k = 0; k <= n; k++) { const th = th0 + (th1 - th0) * k / n, z = h(th); A.push([Math.cos(th) * R, Math.sin(th) * R, Math.min(z0, z)]); B.push([Math.cos(th) * R, Math.sin(th) * R, z]); } flatGeos.push(stripGeo(A, B, col, false)); };
  const angD = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  if (V.harbour != null) {
    // Monte Carlo: the harbour below the hill, seen past the stands on one side: the sea (deep blue near the quay, the air colour at the
    // horizon; it rises toward the horizon so it reads over the low stands), a stone quay and boats at anchor
    const thH = V.harbour, span = 0.85, R0 = 62, R1 = 136, z0 = 7.5, z1 = 25, NA = phone ? 22 : 40, NR = 6, P = [], Cc = [], N3 = [];
    // the far shore falls to the quay at both ends of the sector (a coastline curving away, not a cut)
    const edge = t => { const u = Math.min(1, (span - Math.abs(angD(t, thH))) / 0.3); return u * u * (3 - 2 * u); };
    const seaZ = (R, t = thH) => z0 + (z1 - z0) * Math.pow((R - R0) / (R1 - R0), 1.1) * edge(t), deep = C('#1d6a9a').lerp(air, 0.12), far = C('#7fb2d4').lerp(air, 0.55);
    const colAt = R => deep.clone().lerp(far, Math.pow((R - R0) / (R1 - R0), 0.9));
    const radii = Array.from({ length: NR + 1 }, (_, r) => R0 + (R1 - R0) * Math.pow(r / NR, 1.3));
    for (let ia = 0; ia < NA; ia++) for (let ir = 0; ir < NR; ir++) {
      const t0 = thH - span + 2 * span * ia / NA, t1 = thH - span + 2 * span * (ia + 1) / NA, q = [[t0, radii[ir]], [t1, radii[ir]], [t1, radii[ir + 1]], [t0, radii[ir + 1]]];
      for (const k of [0, 2, 1, 0, 3, 2]) { const [t, r] = q[k], w = v3(Math.cos(t) * r, Math.sin(t) * r, seaZ(r, t)), c = colAt(r); P.push(w.x, w.y, w.z); Cc.push(c.r, c.g, c.b); N3.push(0, 1, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); flatGeos.push(g);
    ridge(R0 - 0.5, thH - span, thH + span, 24, th => z0 + 0.6 + Math.sin(th * 37) * 0.3, C('#7f8f6e').lerp(air, 0.25), -2);   // the olive hillside and the quay below the sea
    const hull = C('#f7f5ef').lerp(air, 0.2), cabin = C('#dfe4e8').lerp(air, 0.3), navy = C('#22344f').lerp(air, 0.35), mast = C('#e9ebec').lerp(air, 0.35), nB = phone ? 16 : 28;
    for (let k = 0; k < nB; k++) {
      const th = thH + (rnd(k + 300) - 0.5) * 1.1, R = R0 + 8 + Math.pow(rnd(k + 301), 0.8) * 52, z = seaZ(R, th) + 0.05, L = 5 + rnd(k + 302) * 9 * (1 - (R - R0) / 120), big = rnd(k + 303) > 0.72;
      flatAt(R, th, z, [[-L / 2, 0.9], [L / 2, 0.9], [L * 0.42, 0], [-L * 0.46, 0]], rnd(k + 304) > 0.8 ? navy : hull);
      if (big) flatAt(R - 0.1, th, z + 0.9, [[-L * 0.3, 0], [L * 0.25, 0], [L * 0.18, L * 0.16], [-L * 0.22, L * 0.16]], cabin);
      else if (rnd(k + 305) > 0.35) flatAt(R - 0.1, th, z + 0.9, [[-0.12, 0], [0.12, 0], [0.06, L * 1.1], [-0.06, L * 1.1]], mast);
    }
  }
  if (V.blossom) {
    // Tokyo: cherry-blossom banners along the back wall above the stands, on each end and each side (the stadium turns at a change of
    // ends, so one is always behind the far player): deep indigo cloth, dark branches, pink and white blossoms. In the bowl mesh, so the banner over the near stand hides
    // with that stand when the camera sits in it
    const ends = runs(i => isEnd[i]), cloth = layer('#1e2547', 4), branch = C('#2b1f24').lerp(air, 0.1), pinks = ['#f4b6c8', '#f9d9e3', '#e88fab'].map(c => C(c).lerp(air, 0.08)), heart = C('#b9506e').lerp(air, 0.1);
    const zb0 = TOP_Z + 3.6, zb1 = TOP_Z + 6.8, o = TOP_O - 0.06;   // above the far scoreboard (its top is TOP_Z + 3.4)
    // the end walls and (new) the side walls: each straight run of the back wall is one flat banner; u = the along-wall coordinate
    const walls = ends.concat(runs(i => Math.abs(base0[i][1]) < HY - R0 - 0.01));
    for (const run of walls) {
      strip('bg', sub(at(ring(o), zb0), run), sub(at(ring(o), zb1), run), cloth, false);   // bottom to top faces the court (as the back wall)
      const pts = sub(ring(o - 0.04), run), mid = pts[pts.length >> 1], end = Math.abs(mid[0]) < HX - R0;
      const us = pts.map(q => end ? q[0] : q[1]), x0 = Math.min(...us), W = Math.max(...us) - x0;
      const th = end ? (mid[1] > 0 ? Math.PI / 2 : -Math.PI / 2) : (mid[0] > 0 ? 0 : Math.PI), R = end ? Math.abs(mid[1]) - 0.04 : Math.abs(mid[0]) - 0.04;
      const sx = end ? (mid[1] > 0 ? -1 : 1) : (mid[0] > 0 ? 1 : -1);   // a flat shape on the wall: local x runs along it
      const twig = (xa, za, xb, zb, w) => { const dx = xb - xa, dz = zb - za, l = Math.hypot(dx, dz), nx = -dz / l * w, nz = dx / l * w; flatAt(R, th, 0, [[sx * (xa + nx), za + nz], [sx * (xb + nx), zb + nz], [sx * (xb - nx), zb - nz], [sx * (xa - nx), za - nz]], branch, bucket.bg); };
      const flower = (x, z, r, c) => { const P5 = []; for (let k = 0; k < 15; k++) { const a = k / 15 * Math.PI * 2, rr = r * (0.62 + 0.38 * Math.abs(Math.cos(a * 2.5))); P5.push([sx * (x + Math.cos(a) * rr), z + Math.sin(a) * rr]); } flatAt(R - 0.02, th, 0, P5, c, bucket.bg); flatAt(R - 0.03, th, 0, [[sx * (x - r * 0.18), z - r * 0.18], [sx * (x + r * 0.18), z - r * 0.18], [sx * (x + r * 0.18), z + r * 0.18], [sx * (x - r * 0.18), z + r * 0.18]], heart, bucket.bg); };
      // two branches reach in from the corners, with twigs; blossoms cluster along them
      let nF = 0;
      for (const side of [0, 1]) { let x = side ? x0 + W : x0, z = zb0 + 0.6 + side * 1.2; const dir = side ? -1 : 1;
        const nK = Math.max(4, Math.round(7 * W / 12.4));
        for (let k = 0; k < nK; k++) { const nx = x + dir * W / (2 * nK) * (0.8 + rnd(k + side * 9) * 0.4), nz = Math.min(zb1 - 0.5, Math.max(zb0 + 0.4, z + (rnd(k + side * 9 + 3) - 0.45) * 0.8)); twig(x, z, nx, nz, 0.09 - k * 0.008);
          if (k % 2) twig(nx, nz, nx + dir * 0.7, nz + 0.6 * (rnd(k + 70) > 0.5 ? 1 : -1), 0.035);
          for (let j = 0; j < (phone ? 3 : 5); j++) { flower(nx + (rnd(nF * 3 + 1) - 0.5) * 1.3, Math.min(zb1 - 0.25, Math.max(zb0 + 0.25, nz + (rnd(nF * 3 + 2) - 0.5) * 1.1)), 0.18 + rnd(nF * 3 + 4) * 0.14, pinks[nF % 3]); nF++; }
          x = nx; z = nz; } }
      for (let k = 0; k < Math.round((phone ? 10 : 18) * W / 12.4); k++) flower(x0 + rnd(k + 500) * W, zb0 + 0.3 + rnd(k + 501) * (zb1 - zb0 - 0.6), 0.09, pinks[1]);   // loose petals
    }
  }
  let flagU = null;
  // the Sixes stadiums (quality pass, 2026-11-19): flags on poles along the top of the side stands, in a light air (V.breeze, sim frame:
  // presentation only, the sim has no wind there; soft, so it never reads as Wellington's crosswind). Same shader, no draw call
  if (CR && !V.windFlags && !V.bank && V.breeze && ROWS > 0) {
    const WD = { x: V.breeze.x, y: -V.breeze.y }, wl = Math.hypot(WD.x, WD.y) || 1, wx = WD.x / wl, wy = WD.y / wl, yaw = Math.atan2(wy, wx);
    const cols = (V.flagCols || [S.trim, S.seat, S.wall, '#f4f1e8']).map(c => C(c).lerp(air, 0.2)), pole = layer('#d9dcde', 4), pts = ring(TOP_O + 0.2), z0 = TOP_Z + 1.6;
    flagU = { uTime: { value: 0 }, uFlagN: { value: new THREE.Vector3(wy, 0, wx) }, uGust: { value: Math.min(0.7, wl / 5) } };
    pts.forEach((q, i) => {
      if (i % (phone ? 4 : 3) || Math.abs(q[0]) < HX * 0.42 || isOpen(i)) return;   // the sides only: never behind the sightscreens
      const h = 3.2 + rnd(i + 940) * 0.8; cyl('bg', pole, q[0], q[1], z0, 0.06, h, 5).userData.side = sideOf(q[0], q[1]);
      const g = new THREE.PlaneGeometry(2.2, 1.25, 8, 1);
      g.translate(1.1, 0, 0); g.rotateY(yaw); const w = v3(q[0], q[1], z0 + h - 0.65); g.translate(w.x, w.y, w.z);
      const pg = paint(clean(g), cols[(i / (phone ? 4 : 3) | 0) % cols.length]); pg.setAttribute('aFlag', new THREE.BufferAttribute(new Float32Array(pg.attributes.position.count), 1));
      const pp = pg.attributes.position, af = pg.attributes.aFlag; for (let k = 0; k < pp.count; k++) af.setX(k, Math.max(0, Math.min(1, ((pp.getX(k) - w.x) * wx + (-(pp.getZ(k) - w.z)) * wy) / 2.2)));
      flatGeos.push(pg);
    });
  }
  if (V.windFlags) {
    // Wellington: flags round the top of the bank, all streaming the way the wind blows (the sim's wind, cfg.wind). They ripple in the flat
    // mesh's vertex shader (aFlag: 0 at the pole, 1 at the tip), so they cost no draw call. Never on the ends behind the sightscreens
    // cfg.wind is in the game's sim frame; Sixes draws sim y as -y (app3d.js t3), so a cricket wind's y turns over
    const WD = cfg.wind ? { x: cfg.wind.x, y: CR ? -cfg.wind.y : cfg.wind.y } : V.wind || { x: 1, y: 0 }, wl = Math.hypot(WD.x, WD.y) || 1, wx = WD.x / wl, wy = WD.y / wl, yaw = Math.atan2(wy, wx);
    const cols = ['#f4f1e8', '#2b4a8a', '#e3c25a', '#2f7d6a', '#f4f1e8', '#5b7fb8'].map(c => C(c).lerp(air, 0.15)), pole = layer('#d9dcde', 3), pts = ring(14.6);
    flagU = { uTime: { value: 0 }, uFlagN: { value: new THREE.Vector3(wy, 0, wx) }, uGust: { value: Math.min(1.4, wl / 5) } };
    pts.forEach((q, i) => {
      // poles of 5-6 m, so the flags sit in the band a game camera shows over the far bank (about 1 degree above the sightscreen on a desktop)
      if (i % (phone ? 3 : 2) || Math.abs(q[0]) < 11 || (V.bankStand != null && Math.abs(angD(Math.atan2(q[1], q[0]), V.bankStand)) < 0.5)) return;
      const h = 5 + rnd(i + 900) * 1.0; cyl('bg', pole, q[0], q[1], 1.25, 0.07, h, 5).userData.side = sideOf(q[0], q[1]);
      const g = new THREE.PlaneGeometry(2.8, 1.6, 8, 1);
      g.translate(1.4, 0, 0); g.rotateY(yaw); const w = v3(q[0], q[1], 1.25 + h - 0.85); g.translate(w.x, w.y, w.z);
      const pg = paint(clean(g), cols[i % cols.length]); pg.setAttribute('aFlag', new THREE.BufferAttribute(new Float32Array(pg.attributes.position.count), 1));
      // the flag share per vertex again after toNonIndexed (clean): from the distance to the pole along the wind
      const pp = pg.attributes.position, af = pg.attributes.aFlag; for (let k = 0; k < pp.count; k++) af.setX(k, Math.max(0, Math.min(1, ((pp.getX(k) - w.x) * wx + (-(pp.getZ(k) - w.z)) * wy) / 2.8)));
      flatGeos.push(pg);
    });
  }
  if (V.mountain != null) {
    // Cape Town: a flat-topped mountain behind the stands (a generic silhouette): cliffs to a long level top, a sharp peak on one
    // shoulder and a rounded head on the other, and the white cloud that drapes the top
    const th0 = V.mountain, rock = layer('#5f6a7e', 5).lerp(air, 0.18), rock2 = rock.clone().lerp(C('#3f4a5a'), 0.25), cloud = C('#f6f7f6').lerp(air, 0.18), R = 134;
    // sized to the game cameras: from behind the batter a phone frame ends about 3 degrees above the far sightscreen and a desktop frame about 1,
    // so the shape is low and wide: the level top at 9 m, 134 m out, in the band over the far bank in both frames
    const top = 50, k = 0.15, h0 = th => { const d = angD(th, th0), ad = Math.abs(d);
      let z = ad < 0.3 ? top - Math.pow(ad / 0.3, 6) * 3 : top - 3 - (ad - 0.3) * 115;
      z = Math.max(z, 46 - Math.abs(d + 0.42) * 140);           // the peak on one shoulder
      z = Math.max(z, 30 - Math.pow((d - 0.66) / 0.07, 2) * 6);  // the head on the other
      return Math.max(z + Math.sin(th * 90) * 0.5, 9 + Math.sin(th * 23) * 2); }, h = th => 1.5 + k * h0(th);
    ridge(R, th0 - 1.0, th0 + 0.95, phone ? 60 : 110, h, rock);
    ridge(R - 0.4, th0 - 0.29, th0 + 0.29, 40, th => h(th) - 1.4 - Math.abs(Math.sin(th * 61)) * 0.5, rock2, -2);   // the cliff band under the top (a darker face)
    ridge(R - 0.8, th0 - 0.3, th0 + 0.3, 50, th => h(th) + 0.45 + Math.sin(th * 140) * 0.1, cloud, -2);         // the cloud on the top...
    ridge(R - 0.9, th0 - 0.3, th0 + 0.3, 50, th => h(th) - 0.5 - Math.abs(Math.sin(th * 47)) * 0.7, rock, -2);   // ...draped over its edge
  }
  if (V.peaks != null) {
    // Dharamsala: a range of snow peaks behind the far sightscreen (above it, never in front of it), pine hills in front of the range
    // sized to the game cameras as the Cape Town mountain (the peaks at 7-11 m, 135 m out, the snow above 8 m)
    const th0 = V.peaks, rock = layer('#5e6a84', 5).lerp(air, 0.2), snow = C('#f7f9fc').lerp(air, 0.1), pine = layer('#27402f', 5).lerp(air, 0.12), R = 135, snowL = 7.2;
    const pk = [[-1.3, 34], [-1.05, 44], [-0.82, 38], [-0.55, 52], [-0.3, 46], [-0.08, 58], [0.18, 49], [0.42, 55], [0.68, 41], [0.92, 47], [1.18, 36], [1.4, 30]];
    const h = th => { const d = angD(th, th0); let z = 14; for (const [a, H] of pk) z = Math.max(z, H - Math.abs(d - a) * (95 + (H % 7) * 6)); return 1 + 0.16 * (z + Math.sin(th * 97) * 0.9 + Math.sin(th * 41) * 1.6); };
    ridge(R, th0 - 1.55, th0 + 1.6, phone ? 90 : 160, h, rock);
    // the snow: from the snowline (lower in the gullies) up to the ridge
    { const A = [], B = [], n = phone ? 90 : 160; for (let k = 0; k <= n; k++) { const th = th0 - 1.55 + 3.15 * k / n, z = h(th), sl = snowL + Math.sin(th * 53) * 0.4 - Math.abs(Math.sin(th * 131)) * 0.6;
        A.push([Math.cos(th) * (R - 0.3), Math.sin(th) * (R - 0.3), Math.min(z, sl)]); B.push([Math.cos(th) * (R - 0.3), Math.sin(th) * (R - 0.3), Math.max(Math.min(z, sl), z)]); }
      flatGeos.push(stripGeo(A, B, snow, false)); }
    ridge(118, th0 - 1.7, th0 + 1.7, phone ? 50 : 90, th => 3.6 + Math.sin(th * 7.3) * 0.7 + Math.sin(th * 19) * 0.35, pine);   // the pine hills
    for (let k = 0; k < (phone ? 40 : 80); k++) { const th = th0 + (rnd(k + 700) - 0.5) * 3.3, z = 3.3 + Math.sin(th * 7.3) * 0.7 + Math.sin(th * 19) * 0.35, w = 0.8 + rnd(k + 701) * 0.5, hh = 1.2 + rnd(k + 702) * 1.2;
      flatAt(117.5, th, z, [[-w / 2, 0], [w / 2, 0], [0, hh]], pine); }   // deodars on the ridge
  }
  // ================================================================ 6. sky and skyline (flat; the air colour takes most of their contrast)
  const sk = V.sky;
  const skyMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cTop: { value: C(sk.top) }, cMid: { value: C(sk.mid) }, cHor: { value: C(sk.horizon) }, cCl: { value: C(sk.cloud) }, cCs: { value: C(sk.cloudShade) },
      uCover: { value: sk.cover }, uSun: { value: sunV.clone() }, cSun: { value: C(sk.sun) }, uStars: { value: sk.stars }, cGlow: { value: C(sk.glow || sk.horizon) }, uReal: { value: style === 'real' ? 1 : 0 }, uEnds: courtU.uEnds, ...gradeU },
    vertexShader: `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 cTop, cMid, cHor, cCl, cCs, uSun, cSun, cGlow; uniform float uCover, uStars, uReal, uEnds; varying vec3 vD;
      ${GRADE_GLSL}
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(vD); d.xz *= uEnds; float y = d.y;
        vec3 col = y < 0.12 ? mix(cHor, cMid, smoothstep(-0.02, 0.12, y)) : mix(cMid, cTop, smoothstep(0.12, 0.6, y));
        vec2 p = d.xz / (y + 0.25) * 1.5; float n = vn(p) * 0.55 + vn(p * 2.1 + 3.0) * 0.3 + vn(p * 4.3) * 0.15;
        float cov = n - (1.0 - uCover); float band = smoothstep(0.0, 0.25, y);
        if (uReal > 0.5) col = mix(col, mix(cCs, cCl, smoothstep(0.0, 0.25, cov)), smoothstep(-0.05, 0.2, cov) * band);
        else { float c1 = step(0.0, cov) * band, c2 = step(0.07, cov + (vn(p * 3.0 + 9.0) - 0.5) * 0.05); col = mix(col, mix(cCs, cCl, c2), c1); }
        float s = max(dot(d, uSun), 0.0); col += cSun * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.12);
        if (uStars > 0.5) { vec2 q = floor(d.xz / (y + 0.3) * 170.0); col += step(0.9975, h2(q)) * smoothstep(0.25, 0.6, y) * 0.7; col = mix(col, cGlow, (1.0 - smoothstep(-0.02, 0.10, y)) * 0.45); }
        gl_FragColor = vec4(vgrade(col), 1.0);
        #include <colorspace_fragment>
      }`
  }));
  // the real sky: a photo (equirect of the upper hemisphere) or the Sky addon baked once into a cube, with the same horizon calm
  let realMat = null;
  if (realSky) {
    let cube = null;
    if (skyMode === 'procedural') cube = bakeSky(AT.proc);
    const eq = cube ? null : tex('sky_' + AT.photo + (phone ? '_2k' : '_4k'), true, false);
    if (eq) { eq.wrapS = THREE.RepeatWrapping; eq.generateMipmaps = false; eq.minFilter = THREE.LinearFilter; eq.anisotropy = 1; }
    const az = Math.atan2(sunV.z, sunV.x);
    realMat = track(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { tEq: { value: eq }, tCube: { value: cube }, uMode: { value: cube ? 1 : 0 }, uRot: { value: AT.night ? 0 : az - AT.az }, uEnds: courtU.uEnds,
        uExp: { value: AT.proc.exposure }, cHor: { value: air.clone() }, uNight: { value: AT.night ? 1 : 0 }, uTint: { value: new THREE.Vector3(...(AT.tint || [1, 1, 1])) }, uSat: { value: AT.sat ?? 1 }, ...gradeU },
      vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tEq; uniform samplerCube tCube; uniform float uMode, uRot, uEnds, uExp, uNight, uSat; uniform vec3 cHor, uTint; varying vec3 vD;
        ${GRADE_GLSL}
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        void main() {
          vec3 d = normalize(vD); d.xz *= uEnds; float y = d.y; vec3 col;
          if (uMode < 0.5) { float a = atan(d.z, d.x) - uRot; col = texture2D(tEq, vec2(fract(a / 6.2831853 + 0.5), asin(clamp(y, 0.0, 1.0)) / 1.5707963)).rgb; }
          else { col = aces(textureCube(tCube, d).rgb * uExp);
            if (uNight > 0.5) { col += mix(vec3(0.025, 0.03, 0.06), vec3(0.006, 0.009, 0.025), smoothstep(0.0, 0.7, y)); vec2 q = floor(d.xz / (y + 0.3) * 170.0); col += step(0.9975, h2(q)) * smoothstep(0.25, 0.6, y) * 0.5 * (1.0 - smoothstep(0.02, 0.08, dot(col, vec3(0.33)))); } }
          col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, uSat) * uTint;   // the venue's grade of a shared photo
          // the horizon calm: less contrast low down, where the ball flies against the sky (STYLE.md 4.1)
          col = mix(cHor, col, mix(0.55, 1.0, smoothstep(0.02, 0.4, y)));
          col = mix(cHor, col, smoothstep(-0.03, 0.0, y));
          gl_FragColor = vec4(vgrade(col), 1.0);
          #include <colorspace_fragment>
        }`
    }));
  }
  function bakeSky(P) {
    const r = opts.renderer; if (!r) return null;
    const bs = new THREE.Scene(), sky = new Sky(); sky.scale.setScalar(1000); bs.add(sky);
    const u = sky.material.uniforms; u.turbidity.value = P.turbidity; u.rayleigh.value = P.rayleigh; u.mieCoefficient.value = P.mie; u.mieDirectionalG.value = P.mieG;
    const sd = P.night ? new THREE.Vector3(0.4, -0.3, 0.5).normalize() : sunV.clone(); u.sunPosition.value.copy(sd);
    // a lit cloud layer: domain-warped noise on a high plane, self-shadowed toward the sun, silver at thin edges, glow under at night
    const cm = new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false,
      uniforms: { uSun: { value: sd }, cSun: { value: P.night ? C('#ffb36b') : sunCol.clone() }, cAmb: { value: P.night ? C('#2a2f45') : air.clone() }, uCover: { value: P.cover }, uSharp: { value: P.sharp }, uLum: { value: P.lum }, uNight: { value: P.night ? 1 : 0 } },
      vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uSun, cSun, cAmb; uniform float uCover, uSharp, uLum, uNight; varying vec3 vD;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 6; k++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vD); if (d.y < 0.0) discard;
          vec2 p = d.xz / (d.y + 0.12) * 1.6; vec2 q = vec2(fbm(p + 1.7), fbm(p + 9.2));
          float n = fbm(p + q * 1.5), den = smoothstep(1.0 - uCover, 1.0 - uCover + uSharp, n);
          vec2 so = normalize(uSun.xz + 1e-4) * 0.25; float sh = clamp((fbm(p + so + q * 1.5) - n) * 4.0 + 0.5, 0.0, 1.0);
          float fwd = pow(max(dot(d, normalize(uSun)), 0.0), 6.0);
          vec3 col = uNight > 0.5 ? cAmb * (0.6 + 0.4 * sh) + cSun * 0.5 * (1.0 - smoothstep(0.0, 0.35, d.y))
                                  : mix(cAmb * 0.9, cSun * (1.25 - 0.55 * sh), 0.7) + cSun * fwd * 1.4 * (1.0 - den);
          gl_FragColor = vec4(col * uLum * 3.0, den * smoothstep(0.0, 0.15, d.y));
        }`
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 64, 32), cm); bs.add(dome);
    const rt = track(new THREE.WebGLCubeRenderTarget(phone ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }));
    new THREE.CubeCamera(1, 3000, rt).update(r, bs);
    sky.geometry.dispose(); sky.material.dispose(); dome.geometry.dispose(); cm.dispose();
    return rt.texture;
  }
  const skyMesh = new THREE.Mesh(track(new THREE.SphereGeometry(140, 32, 16)), realMat || skyMat); skyMesh.name = 'sky'; skyMesh.renderOrder = -10; skyMesh.frustumCulled = false; group.add(skyMesh);
  // skyline: two flat layers of silhouettes at 110 m and 135 m; the far one sits closer to the horizon colour
  {
    const near = [], far = [], win = [];
    const hor = C(sk.horizon), nearC = layer(V.skyCol || (V.skyline === 'melbourne' ? '#060912' : V.skyline === 'paris' ? '#5f6b62' : '#5b6e62'), 5).lerp(realSky ? air : C(sk.mid), (realSky ? AT.night : V.sky.stars) ? 0 : 0.3), farC = nearC.clone().lerp(realSky ? air : hor, 0.45);
    const shape = (list, R, th, pts) => { const sh2 = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ShapeGeometry(sh2); g.translate(0, -2, 0); g.rotateY(th + Math.PI / 2); g.translate(Math.cos(th) * R, 0, -Math.sin(th) * R); list.push(clean(g)); };
    const rectT = (list, R, th, w, h, cap) => shape(list, R, th, cap === 'spire' ? [[-w / 2, 0], [w / 2, 0], [w / 2, h], [0.0, h + w * 3.2], [-w / 2, h]] : cap === 'step' ? [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.8], [w * 0.3, h * 0.8], [w * 0.3, h], [-w * 0.3, h], [-w * 0.3, h * 0.8], [-w / 2, h * 0.8]] : cap === 'roof' ? [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w * 0.38, h + w * 0.18], [-w * 0.38, h + w * 0.18], [-w / 2, h]] : [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]);
    const treeT = (list, R, th, w, h) => { const P3 = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; P3.push([Math.cos(a) * w / 2 * (0.96 + rnd(th * 99 + k) * 0.08), h * 0.45 + Math.sin(a) * h * 0.55 * (0.94 + rnd(th * 77 + k) * 0.12)]); } shape(list, R, th, [[-w / 2, 0], [w / 2, 0], ...P3]); };
    const N = phone ? 70 : 110, thSea = Math.atan2(-sunV.z, sunV.x);
    if (V.skyline) for (let i = 0; i < N; i++) {
      const th = i / N * Math.PI * 2 + rnd(i) * 0.03, u = rnd(i + 50);
      if (V.skyline === 'sw19') {
        treeT(far, 135, th, 8 + u * 7, 10 + u * 6); if (u > 0.55) treeT(near, 112, th + 0.02, 6 + u * 5, 9 + u * 4);
        if (i === 17) rectT(near, 112, th, 3, 15, 'spire');
        if (i % 23 === 5) rectT(far, 135, th, 14, 20, 'roof');
      } else if (V.skyline === 'kolkata') {
        rectT(u > 0.5 ? near : far, u > 0.5 ? 112 : 135, th, 7 + u * 8, 9 + rnd(i + 3) * 16 + (rnd(i + 8) > 0.9 ? 25 : 0), rnd(i + 5) > 0.75 ? 'step' : null);   // dense mid-rise blocks
        if (rnd(i + 21) > 0.6) { const pw = 3, ph = 14 + u * 4; shape(near, 110, th + 0.015, [[-0.2, 0], [0.2, 0], [0.25, ph], [pw, ph + 1.2], [0, ph + 0.6], [-pw, ph + 1.2], [-0.25, ph]]); }   // palms
      } else if (V.skyline === 'nyc') {
        const mid = (Math.cos(th - 2.3) + 1) * 0.5;                                     // Manhattan across the river on one side
        if (mid > 0.62) { const f = (mid - 0.62) / 0.38, h = 12 + u * 8 + f * f * (8 + rnd(i + 9) * 10), w = 4 + rnd(i + 4) * 5;   // capped: the towers stay under the roof line
          rectT(near, 114, th, rnd(i + 2) > 0.94 ? 2.2 : w, h, rnd(i + 2) > 0.94 ? 'spire' : rnd(i + 2) > 0.55 ? 'step' : null);
          if (rnd(i + 6) > 0.4) rectT(far, 135, th + 0.012, w * 1.3, h * 0.8, 'step'); }
        else rectT(far, 135, th, 9 + u * 9, 5 + u * 6, rnd(i + 2) > 0.6 ? 'roof' : null);  // the boroughs: low and wide
      } else if (V.skyline === 'village') {
        treeT(far, 135, th, 9 + u * 8, 9 + u * 6); if (u > 0.5) treeT(near, 114, th + 0.02, 7 + u * 5, 8 + u * 4);
        if (i % 17 === 6) rectT(near, 116, th + 0.01, 9, 5, 'roof');                    // cottages
        if (i === Math.round(N * 0.62)) { rectT(near, 112, th, 4.5, 15, null); rectT(near, 112, th, 2.4, 15, 'spire'); }   // the church tower and its spire
      } else if (V.skyline === 'caribbean') {
        const dS = Math.abs(Math.atan2(Math.sin(th - thSea), Math.cos(th - thSea))); if (dS < 1.3) continue;   // the sea side stays open
        treeT(far, 135, th, 16 + u * 8, 7 + Math.pow(Math.max(0, Math.cos(th - thSea - Math.PI)), 1.5) * 20 + u * 4);   // green hills behind the town
        if (u > 0.45) rectT(near, 114, th + 0.01, 6 + u * 5, 4 + u * 4, 'roof');
        if (rnd(i + 21) > 0.55) { const pw = 3.2, ph = 11 + u * 4;                       // a palm: a thin trunk and a crown of drooping fronds
          shape(near, 110, th + 0.015, [[-0.2, 0], [0.2, 0], [0.25, ph], [pw, ph - 1.1], [0.7, ph + 0.4], [pw * 0.8, ph + 1.5], [0.25, ph + 0.7], [0, ph + 2.0], [-0.25, ph + 0.7], [-pw * 0.8, ph + 1.5], [-0.7, ph + 0.4], [-pw, ph - 1.1], [-0.25, ph]]); }
      } else if (V.skyline === 'monaco') {
        // Monte Carlo: the town climbs the hill on the land side (the harbour side stays open): stacked pastel blocks, a few towers, umbrella pines
        if (V.harbour != null && Math.abs(angD(th, V.harbour)) < 0.68) continue;   // the town overlaps the ends of the sea: a coastline, not a cut
        const hill = 6 + 16 * Math.pow((Math.cos(th - (V.harbour ?? 0) - Math.PI) + 1) / 2, 1.6);
        treeT(far, 135, th, 18 + u * 6, hill + 6 + u * 4);
        if (u > 0.25) { const pc = ['#efe3c8', '#e8c9a0', '#f1d6c4', '#f4ecd0', '#e3d3b8', '#f6f2ea'][Math.floor(rnd(i + 31) * 6)], w = 5 + u * 6, hb = 4 + rnd(i + 32) * 7 + (rnd(i + 33) > 0.9 ? 12 : 0);
          flatAt(118, th, hill * 0.75 - 2, [[-w / 2, 0], [w / 2, 0], [w / 2, hb], [-w / 2, hb]], C(pc).lerp(air, 0.4)); }
        if (rnd(i + 34) > 0.6) { const w = 6 + u * 3; flatAt(112, th + 0.01, hill * 0.5 - 2, [[-0.3, 0], [0.3, 0], [0.3, 5], [w / 2, 6.2], [w * 0.35, 7.4], [-w * 0.35, 7.4], [-w / 2, 6.2], [-0.3, 5]], nearC); }
      } else if (V.skyline === 'wellington') {
        // Wellington: green hills round the harbour city with houses on their slopes, and the trees bent by the wind
        const W0 = V.wind || { x: 1, y: 0 }, lean = Math.max(-1, Math.min(1, (-W0.x * Math.sin(th) + W0.y * Math.cos(th)) / (Math.hypot(W0.x, W0.y) || 1)));
        const hill = 10 + 9 * Math.pow((Math.sin(th * 2 + 1) + 1) / 2, 1.4) + u * 3;
        treeT(far, 135, th, 20 + u * 6, hill);
        if (u > 0.4) rectT(near, 120, th + 0.01, 3 + u * 2, hill * 0.55 + u * 2, 'roof');
        if (rnd(i + 41) > 0.45) { const hh = 7 + u * 5, w = 4 + u * 2, d = lean * hh * 0.45;   // a wind-bent tree: the crown thrown downwind
          shape(near, 111, th + 0.02, [[-0.35, 0], [0.35, 0], [0.4 + d * 0.6, hh * 0.55], [w / 2 + d, hh * 0.7], [w * 0.3 + d * 1.15, hh], [-w * 0.2 + d * 1.1, hh * 0.95], [-w / 2 + d * 0.7, hh * 0.72], [-0.3 + d * 0.55, hh * 0.55]]); }
      } else if (V.skyline === 'capetown') {
        // Cape Town: the oaks round the ground and the houses below the mountain (the mountain itself is V.mountain, above)
        const lowM = Math.abs(angD(th, V.mountain ?? 9)) < 1.05;   // below the mountain the oaks and houses stay low, so it shows over them
        if (rnd(i + 51) > 0.3) treeT(near, 112, th, (lowM ? 6 : 9) + u * 6, lowM ? 3.5 + u * 1.5 : 11 + u * 5);
        if (u > 0.55) rectT(far, 128, th + 0.01, 7 + u * 6, lowM ? 2.5 + u * 1.5 : 6 + u * 4, 'roof');
      } else if (V.skyline === 'himalaya') {
        // Dharamsala: the hill town on the slopes round the ground (the peaks and the pine hills are V.peaks, above)
        if (u > 0.45 && Math.abs(angD(th, V.peaks ?? 9)) > 0.75) rectT(near, 112, th, 5 + u * 5, 4 + u * 3, rnd(i + 61) > 0.5 ? 'roof' : null);
        if (rnd(i + 62) > 0.5 && Math.abs(angD(th, V.peaks ?? 9)) > 0.75) { const w = 2 + u * 1.2, hh = 5 + u * 3; shape(near, 110, th + 0.015, [[-w / 2, 0], [w / 2, 0], [0, hh]]); }   // a deodar (not in front of the peaks)
      } else if (V.skyline === 'paris') {
        rectT(far, 135, th, 8 + u * 6, 15 + u * 5, 'roof');                          // Haussmann blocks: one height, zinc roofs
        if (u > 0.35) treeT(near, 112, th + 0.01, 8 + u * 5, 13 + u * 4);             // clipped plane trees in front of them
      } else {
        const tall = (Math.cos(th - 2.3) + 1) * 0.5;                                    // the CBD sits on one side
        const h = 8 + u * 8 + Math.pow(tall, 3) * (8 + rnd(i + 9) * 10), w = 5 + rnd(i + 4) * 7;   // capped: a skyline stays low over the rim
        rectT(tall > 0.6 ? near : far, tall > 0.6 ? 112 : 135, th, w, h, rnd(i + 2) > 0.7 ? 'step' : null);
        if (!phone && sk.stars && tall > 0.6) for (let k = 0; k < 6; k++) { const wx = (rnd(i * 13 + k) - 0.5) * w * 0.7, wy = 4 + rnd(i * 17 + k) * (h - 8), g = new THREE.PlaneGeometry(0.6, 0.8); g.translate(wx, wy - 2, 0.2); g.rotateY(th + Math.PI / 2); g.translate(Math.cos(th) * 111.5, 0, -Math.sin(th) * 111.5); win.push(clean(g)); }
      }
    }
    if (V.skyline === 'nyc') {
      // a suspension bridge across the river, side on: the deck, two towers and the main cables
      const th = 2.3 + 0.8, R = 128, sp = 64, tw = 24, dk = 7, cab = []; shape(far, R, th, [[-sp / 2 - 22, dk], [sp / 2 + 22, dk], [sp / 2 + 22, dk + 1.3], [-sp / 2 - 22, dk + 1.3]]);
      for (const sx of [-1, 1]) shape(far, R, th, [[sx * sp / 2 - 1.3, 0], [sx * sp / 2 + 1.3, 0], [sx * sp / 2 + 1, tw], [sx * sp / 2 - 1, tw]]);
      for (let k = 0; k <= 16; k++) { const x = -sp / 2 + sp * k / 16, yv = dk + 1.6 + (tw - dk - 1.6) * Math.pow(2 * x / sp, 2); cab.push([x, yv + 0.45]); }
      shape(far, R, th, [...cab, ...cab.slice().reverse().map(q => [q[0], q[1] - 0.9])]);
      for (const sx of [-1, 1]) shape(far, R, th, [[sx * sp / 2, tw], [sx * (sp / 2 + 22), dk + 1.3], [sx * (sp / 2 + 21), dk + 1.3], [sx * sp / 2, tw - 1.2]]);
    }
    if (V.skyline === 'paris') {
      // an iron lattice tower far off (a generic silhouette)
      const th = Math.PI / 2 + 0.42, w = 17, h = 40, T = [[-w / 2, 0], [-w * 0.26, 0], [-w * 0.2, h * 0.08], [0, h * 0.16], [w * 0.2, h * 0.08], [w * 0.26, 0], [w / 2, 0], [w * 0.3, h * 0.2], [w * 0.17, h * 0.4], [w * 0.1, h * 0.56], [w * 0.05, h * 0.8], [0.35, h], [-0.35, h], [-w * 0.05, h * 0.8], [-w * 0.1, h * 0.56], [-w * 0.17, h * 0.4], [-w * 0.3, h * 0.2]];
      shape(near, 140, th, T);
    }
    const winC = layer('#f3d995', 4).lerp(nearC, 0.35);
    far.forEach(x => flatGeos.push(paint(x, farC))); near.forEach(x => flatGeos.push(paint(x, nearC))); win.forEach(x => flatGeos.push(paint(x, winC)));
  }
  if (CR) {
    // the land round the ground (Sixes quality pass, 2026-11-19): the high read cameras looked down past the stands into the clear colour, a
    // grey void. A flat ring under everything from just outside the bowl, the skyline's near colour fading into the air 15-70 m out
    const rIn = R0 + TOP_O + 1, rOut = 420, NA = phone ? 48 : 72, radii = [rIn, rIn + 15, rIn + 40, rIn + 70, rOut], P = [], Cc = [], N3 = [];
    const land = C(V.skyCol || '#5b6e62').multiplyScalar(0.9).lerp(air, realSky && AT.night ? 0.08 : 0.22), colR = r => land.clone().lerp(air, Math.min(1, Math.max(0, (r - rIn - 15) / 55)));   // land just outside the stands, the air from 70 m out (the skyline and the title view keep their sky)
    for (let ia = 0; ia < NA; ia++) for (let ir = 0; ir < radii.length - 1; ir++) {
      const t0 = ia / NA * 2 * Math.PI, t1 = (ia + 1) / NA * 2 * Math.PI, q = [[t0, radii[ir]], [t1, radii[ir]], [t1, radii[ir + 1]], [t0, radii[ir + 1]]];
      for (const k of [0, 2, 1, 0, 3, 2]) { const [t, r] = q[k], w = v3(Math.cos(t) * r, Math.sin(t) * r, -0.25), c = colR(r); P.push(w.x, w.y, w.z); Cc.push(c.r, c.g, c.b); N3.push(0, 1, 0); }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    flatGeos.push(lg);
  }
  if (flatGeos.length) {   // the skyline, the lamps and the sightscreens: unlit, no fog, one draw call
    if (flagU) for (const g of flatGeos) if (!g.attributes.aFlag) g.setAttribute('aFlag', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    const flatMat = track(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    if (flagU) flatMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, flagU);   // Wellington's flags: a travelling ripple and a gust, out from the pole
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFlag; uniform float uTime, uGust; uniform vec3 uFlagN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (aFlag > 0.0) { float ph = position.x * 0.37 + position.z * 0.23, g = 0.75 + 0.25 * sin(uTime * 0.9 + ph * 3.0);
            transformed += uFlagN * aFlag * uGust * g * (0.26 * sin(uTime * 8.0 - aFlag * 5.5 + ph) + 0.06 * sin(uTime * 15.0 + ph * 2.0));
            transformed.y -= aFlag * aFlag * 0.12 * (1.2 - g); }`); };
    const fm = new THREE.Mesh(track(mergeGeometries(flatGeos)), flatMat);
    fm.name = 'flat'; fm.renderOrder = -5; props.add(fm); flatGeos.forEach(g => g.dispose());
  }
  if (!CR && Q.air && glowP.length) {   // smash-polish: the air round each lamp at night and indoors, a soft additive halo (one draw call)
    const P = new Float32Array(glowP.length * 3), Z = new Float32Array(glowP.length);
    glowP.forEach((q, i) => { P.set(q.slice(0, 3), i * 3); Z[i] = q[3]; });
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(P, 3)); gg.setAttribute('aS', new THREE.BufferAttribute(Z, 1));
    const gm = track(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uH: { value: 800 }, cG: { value: C(AT.night ? '#ffe2b8' : '#fff1dc') }, uA: { value: AT.night ? 0.42 : 0.3 } },
      vertexShader: `attribute float aS; uniform float uH; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float z = max(0.5, -mv.z), d = length(mv.xyz);
        gl_PointSize = clamp(aS * uH * projectionMatrix[1][1] * 0.5 / z, 2.0, 96.0);
        mv.xyz *= max(0.3, d - aS) / d; gl_Position = projectionMatrix * mv; }`,   // the sprite is drawn its own size nearer the eye, so the truss or the ceiling by the lamp never cuts it
      fragmentShader: `uniform vec3 cG; uniform float uA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
        float a = exp(-r * r * 5.0) * 0.8 + exp(-r * r * 40.0) * 0.6; gl_FragColor = vec4(cG * a * uA, 1.0); }` }));
    const gl = new THREE.Points(gg, gm); gl.name = 'glow'; gl.frustumCulled = false; gl.renderOrder = 2; props.add(gl); glowMat = gm;
  }

  let plane = null;
  if (V.planes) {
    // New York: an airliner crosses high over the bowl now and then (a flat silhouette seen from below, the haze takes its contrast)
    const o = [[14, 0], [11, 1.2], [4, 1.6], [-1, 15], [-4, 15], [-2, 1.6], [-10, 1.4], [-12, 6], [-14, 6], [-13.5, 0.6], [-14, 0]];
    const sh2 = new THREE.Shape([...o, ...o.slice(1, -1).reverse().map(q => [q[0], -q[1]])].map(q => new THREE.Vector2(q[0], q[1])));
    const g = track(new THREE.ShapeGeometry(sh2)); g.rotateX(-Math.PI / 2);
    plane = new THREE.Mesh(g, track(new THREE.MeshBasicMaterial({ color: C('#4d5462').lerp(air, 0.45), side: THREE.DoubleSide, fog: false })));
    plane.name = 'plane'; plane.frustumCulled = false; plane.visible = false; group.add(plane);
  }

  // ================================================================ 7. merge the static buckets
  // the bowl's side per triangle (by its centre), or per part where the part sets userData.side
  for (const g of bucket.bg) { const P4 = g.attributes.position, n = P4.count, a = new Float32Array(n), sd = g.userData.side;
    for (let i = 0; i < n; i += 3) { const x = (P4.getX(i) + P4.getX(i + 1) + P4.getX(i + 2)) / 3, y = -(P4.getZ(i) + P4.getZ(i + 1) + P4.getZ(i + 2)) / 3; a[i] = a[i + 1] = a[i + 2] = sd ?? sideOf(x, y); }
    g.setAttribute('aSide', new THREE.BufferAttribute(a, 1)); }
  const fgGeo = bucket.fg.length ? mergeGeometries(bucket.fg) : null, bgGeo = mergeGeometries(bucket.bg);
  const bgMesh = new THREE.Mesh(bgGeo, matBG); bgMesh.name = 'venue_bg'; props.add(bgMesh);
  // the umpire side turns with the ends, so the fg bucket lives in props (the net posts are symmetric); cricket has no fg bucket
  const hullOf = (geo, parent, name) => { if (style === 'real' || (phone && !opts.outlines)) return; /* phones: no prop outlines (2 draw calls) */ const hg = geo.clone(); hg.deleteAttribute('color'); hg.deleteAttribute('normal'); const hm = mergeVertices(hg, 1e-3); hm.computeVertexNormals(); hg.dispose();
    const hull = new THREE.Mesh(hm, hullMat(kit.outline, LOOK.outlinePx)); hull.name = name; parent.add(hull); track(hm); };
  if (fgGeo) { const fgMesh = new THREE.Mesh(fgGeo, matFG); fgMesh.name = 'venue_fg'; props.add(fgMesh); hullOf(fgGeo, props, 'venue_fg_outline'); }
  if (bucket.fx.length) { const fxGeo = track(mergeGeometries(bucket.fx)); const fxMesh = new THREE.Mesh(fxGeo, matFG); fxMesh.name = 'venue_fixed'; group.add(fxMesh); hullOf(fxGeo, group, 'venue_fixed_outline'); bucket.fx.forEach(g => g.dispose()); }
  if (fgGeo) track(fgGeo); track(bgGeo); bucket.fg.concat(bucket.bg).forEach(g => g.dispose());

  // ================================================================ 8. environment, hooks and the per-frame update
  // every venue material takes the grade (the hulls stay ink, the court, sky and fog have it built in)
  group.traverse(o => { if (!o.material) return; for (const m of [].concat(o.material)) if (!m.isShaderMaterial) graded(m); });
  const env = { clear: gradeColor(realSky ? air : C(sk.horizon)), fog: { color: airG.clone(), near: V.fog[0], far: V.fog[1] }, sun: sunV.clone(), sunColor: sunCol.clone(), grade: GR };
  if (opts.scene) opts.scene.fog = new THREE.Fog(env.fog.color, env.fog.near, env.fog.far);
  if (opts.renderer) opts.renderer.setClearColor(env.clear);
  const keyLight = opts.keyLight || null;
  const setKey = ends => { if (!keyLight) return; const s = ends ? -1 : 1; keyLight.position.set(sunV.x * 30 * s, sunV.y * 30, sunV.z * 30 * s); keyLight.color.copy(env.sunColor); keyLight.intensity = Math.PI; if (keyLight.target) { keyLight.target.position.set(0, 0, 0); keyLight.target.updateMatrixWorld(); } };
  setKey(false);

  let netMoving = false, ends = null, moodT = { H: 0, O: 0 }, marksRef = null, marksN = -1, t = 0;
  // the crowd's reactions (art/POLISH.md): one at a time; a new one replaces an older one only when it is at least as big or the old
  // one has settled. kind: 0 a point, 1 a game or a set, 2 a four, 3 a six (cards up), 4 a wicket. ang: where round the bowl it starts
  // (sim angle, radians), else a random side. The Mexican wave (cricket, not the nets) starts after a quiet spell and runs two laps
  const RX = { t0: -99, s: 0 }; let hush = 0, rallyMax = 0, lastScore = null, wave = null, nextWave = 45 + rnd(seatsXYZ.length) * 30;
  function react(s, ang, kind = 0) {
    if (t - RX.t0 < 1.2 + RX.s * 2 && s < RX.s) return;
    RX.t0 = t; RX.s = s; const a = ang ?? rnd(t * 7.3) * Math.PI * 2;
    crowdU.uReact.value.set(0, s, (ends ? a + Math.PI : a), kind); wave = null; nextWave = t + 40 + rnd(t) * 35;
  }
  let footI = 0, slideI = 0, stepId = 0, slideRec = null, fadeT = 0; const born = { feet: [], slides: [] }, markCol = C('#4f2210'), courtCol = C(cs.a || '#b5603a'), _c = new THREE.Color();
  const MARK_FADE = [6, 25]; // seconds: a mark holds its tone, then fades into the court
  const stamp = (im, i, x, y, ang, sx, sy) => { im.setMatrixAt(i, mtx.compose(v3(x, y, 0.004), q0.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang), one.set(sx, 1, sy))); im.instanceMatrix.needsUpdate = true; im.count = Math.max(im.count, i + 1); };
  const tmpV = new THREE.Vector3();

  function update(dt, st = {}) {
    const G = st.G || {}, S = st.S || {}, vis = G.vis || {}, now = st.now ?? performance.now();
    t += dt || 0; crowdU.uTime.value = t; if (glowMat && opts.renderer) glowMat.uniforms.uH.value = opts.renderer.domElement.height; if (flagU) flagU.uTime.value = t;
    if (st.W && st.H) resU.value.set(st.W * Math.min(2, devicePixelRatio || 1), st.H * Math.min(2, devicePixelRatio || 1));
    if (st.camera) { const cp = st.camera.position; crowdU.uCam.value.copy(cp);
      const ph = G.ends ? -1 : 1, cx = cp.x * ph, cy = -cp.z * ph;                 // the camera in the props frame
      hideU.uHide.value.set(cx > FX - 0.3 ? 1 : 0, -cx > FX - 0.3 ? 1 : 0, cy > FY - 0.3 ? 1 : 0, -cy > FY - 0.3 ? 1 : 0);
      for (const o of farEnd) o.visible = -cp.z < FY - 0.3;
      if (backNet) backNet.visible = -cp.z > backNet.userData.y + 0.2; }   // a camera behind the batter looks through, not at, the back net
    if (plane) { const k = ((t + 12) % 46) / 18 - 1, hd = 2.75; plane.visible = k < 1;   // 36 s across, then 10 s of empty sky
      if (k < 1) { plane.position.set(Math.cos(hd) * k * 95 - Math.sin(hd) * 38, 82, Math.sin(hd) * k * 95 + Math.cos(hd) * 38); plane.rotation.y = -hd; } }
    // change of ends: the stadium, its shadow and the sun turn together
    const e = !!G.ends; if (e !== ends) { ends = e; props.rotation.y = e ? Math.PI : 0; courtU.uEnds.value = e ? -1 : 1; setKey(e); }
    // net wobble (the same impulse the 2D renderer uses)
    const W0 = vis.net, tn = W0 ? (now - W0.t0) / 1000 : 9;
    if (W0 && tn < 1.3) setNet(x => W0.amp * W0.dir * Math.exp(-((x - W0.x0) ** 2) / 1.5) * Math.exp(-tn * 4) * Math.sin(tn * 30)); else if (netMoving) setNet(null);
    netMoving = !!(W0 && tn < 1.3);
    // scoreboard
    // the scoreboard: the live match when the game passes one (Smash), else the score string (Sixes, attract, practice)
    const Mt = G.match;
    if (Mt && typeof window !== 'undefined' && window.SmashScore && !CR) {
      const opp = cfg.opponents && G.cur && cfg.opponents[G.cur.opp], sur = opp ? String(opp.name).split(' ').pop() : 'OPPONENT';
      const key = JSON.stringify([Mt.sets, Mt.games, Mt.points, Mt.tiebreak, Mt.server, Mt.winner, sur, V.clock ? new Date().getMinutes() : 0]);
      if (key !== matchKey) { matchKey = key; scoreKey = null; drawMatch(Mt, ['Scout', sur]); }
    } else if (st.score !== undefined) { matchKey = ''; updateScoreboard(st.score); }
    // crowd: hushed while the ball is in play (tennis); after each point a reaction from the side where it ended: applause for the
    // opponent's point, a cheer for Scout's, bigger after a long rally, the seats up for a game, a set and the match
    const Sb = S.ball, live = !CR && S.phase === 'play' && !!Sb;
    hush += ((live ? 1 : 0) - hush) * Math.min(1, (dt || 0) * (live ? 1.5 : 4)); crowdU.uHush.value = hush;
    if (G.rally > rallyMax) rallyMax = G.rally;
    const mood = vis.mood || {}, mH = mood.H || mood.O;
    if (mH && mH.t0 !== moodT.H) { moodT.H = mH.t0;
      const scout = mood.H ? mood.H.v > 0 : mood.O.v < 0, Mt2 = G.match, sc = Mt2 ? { g: String(Mt2.games), s: String(Mt2.setsWon), w: Mt2.winner } : null;
      const big = !sc || !lastScore ? 0 : sc.w != null && lastScore.w == null ? 2 : sc.s !== lastScore.s ? 1.5 : sc.g !== lastScore.g ? 1 : 0;
      const at = Sb ? Math.atan2(Sb.y, Sb.x) : null, s0 = (scout ? 0.68 : 0.42) + Math.min(0.25, Math.max(0, rallyMax - 4) * 0.03);   // a long rally: a bigger roar
      react(big ? Math.max(s0, big >= 2 ? 1.25 : big > 1 ? 1.1 : 0.95) : s0, at, big ? 1 : 0);
      lastScore = sc; rallyMax = 0; }
    if (!lastScore && G.match) lastScore = { g: String(G.match.games), s: String(G.match.setsWon), w: G.match.winner };
    crowdU.uReact.value.x = t - RX.t0;
    if (CR && !V.nets && !V.bank && seatsXYZ.length) {
      if (!wave && t > nextWave && t - RX.t0 > 14) wave = { t0: t, a0: rnd(t * 3.1) * Math.PI * 2, dir: rnd(t * 5.7) > 0.5 ? 1 : -1 };
      if (wave) { const k = t - wave.t0, L = 2 * Math.PI * 2 / 0.6;   // two laps at 0.6 rad/s
        crowdU.uWave.value.set(wave.a0 + wave.dir * k * 0.6, Math.min(1, k / 1.5) * Math.min(1, Math.max(0, (L - k) / 2)));
        if (k > L) { wave = null; nextWave = t + 60 + rnd(t) * 40; crowdU.uWave.value.y = 0; } }
    }
    // clay ball marks from the sim
    const MK = vis.marks;
    if (marks && MK && (MK !== marksRef || MK.length !== marksN)) {
      // (a new point clears the ball marks only; the footprints and slides fade by themselves)
      marksRef = MK; marksN = MK.length; const n = Math.min(MK.length, 48), off = MK.length - n;
      for (let i = 0; i < n; i++) { const k = MK[off + i]; stamp(marks, i, k.x, k.y, k.ang || 0, 0.22, 0.10); }
      marks.count = n;
    }
    // footprints and slides on clay, from the drawn feet: render3d.js pushes vis.steps ({ id, x, y, ang }) as a foot comes down while a
    // player moves, and keeps vis.slide ({ id, x0, y0, x1, y1 }) growing while a slide plays. A mark holds its tone, then fades into the court
    if (feet && vis.steps) { const ST = vis.steps; for (const k of ST) { if (k.id <= stepId) continue; stepId = k.id; stamp(feet, footI, k.x, k.y, k.ang, 0.095, 0.19); born.feet[footI] = t; footI = (footI + 1) % feet.instanceMatrix.count; } }
    if (slides && vis.slide) { const k = vis.slide; if (!slideRec || slideRec.id !== k.id) { slideRec = { id: k.id, i: slideI }; slideI = (slideI + 1) % slides.instanceMatrix.count; }
      const dx = k.x1 - k.x0, dy = k.y1 - k.y0, L = Math.hypot(dx, dy); stamp(slides, slideRec.i, (k.x0 + k.x1) / 2, (k.y0 + k.y1) / 2, Math.atan2(dx, -dy), 0.17, Math.max(0.25, L + 0.2)); born.slides[slideRec.i] = t; }
    if (feet && t - fadeT > 0.25) { fadeT = t; for (const [im, B] of [[feet, born.feet], [slides, born.slides]]) { if (!im) continue;
      for (let i = 0; i < im.count; i++) { const a = t - (B[i] ?? t), k = Math.min(1, Math.max(0, (a - MARK_FADE[0]) / (MARK_FADE[1] - MARK_FADE[0]))); im.setColorAt(i, _c.copy(markCol).lerp(courtCol, k * k * (3 - 2 * k))); }
      if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
  }

  // budget report: triangles and draw calls of the venue, and its texture memory (RGBA8 with mipmaps, in MB)
  const info = () => { let tris = 0, calls = 0; group.traverse(o => { if (!o.visible || !(o.isMesh || o.isLine)) return; const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; tris += (o.isInstancedMesh ? o.count : 1) * n / 3; calls++; });
    let tex = 0; for (const d of disposables) if (d.isTexture && d.image && d.image.width) tex += d.image.width * d.image.height * 4 * (d.generateMipmaps === false ? 1 : 1.33);
    return { key: surfaceKey, tier, style, tris: Math.round(tris), calls, crowd: seatsXYZ.length, texMB: +(tex / 1048576).toFixed(1) }; };
  const dispose = () => { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); disposables.forEach(d => d.dispose && d.dispose()); };
  // a crowd reaction from any game event (Sixes: a boundary, a wicket). v: strength (0.4 polite, 0.7 a cheer, 1 and over the seats
  // stand up); o.kind: 'point' | 'game' | 'four' | 'six' (cards up) | 'wicket'; o.at: [x, y] in sim metres, where it starts round the bowl
  const KINDS = { point: 0, game: 1, four: 2, six: 3, wicket: 4 };
  const cheer = (v = 1, o = {}) => react(v, o.at ? Math.atan2(o.at[1], o.at[0]) : null, KINDS[o.kind] ?? (CR && v >= 1 ? 2 : 0));
  const pshadow = PS ? { tex: courtU.tPS, m0: courtU.uPM0.value, m1: courtU.uPM1.value } : null;   // the players' shadows: render3d.js fills these each frame
  return { group, props, stands, netsMesh, backNet, update, updateScoreboard, setNet, cheer, env, info, dispose, pshadow, venue: V, sky: realSky ? skyMode : 'toon', crowdDetail: lowCrowd ? 'low' : 'full' };
}

// ---------------------------------------------------------------- soft clay marks (Smash), drawn once in code
// foot: a sole scuff, heel and forefoot as two soft ovals with a little grain, the toe at the bottom of the canvas (the decal's +Z, the way
// the foot points); slide: a long ragged streak, more clay heaped at its front end (the bottom). Alpha only: the colour comes per instance
export function clayMarkTex(THREE, kind) {
  const foot = kind === 'foot', W = 32, H = foot ? 64 : 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const blob = (cx, cy, rx, ry, a) => { g.save(); g.translate(cx, cy); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.7, `rgba(255,255,255,${a * 0.9})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); /* solid, soft only at the rim */ g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
  if (foot) { blob(16, 15, 8.5, 11, 0.85); blob(16, 43, 11, 18, 0.9); }
  else { blob(16, 60, 11, 58, 0.6); blob(16, 112, 13, 13, 0.85); }
  const im = g.getImageData(0, 0, W, H), d = im.data; let r = 9871; // grain: the alpha broken up a little (a fixed sequence, the same every load)
  for (let i = 3; i < d.length; i += 4) { r = (r * 16807) % 2147483647; d[i] = Math.round(d[i] * (0.72 + 0.28 * (r / 2147483647))); }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// ---------------------------------------------------------------- the ball: the highest contrast in the frame (STYLE.md 4.1)
// decorateBall adds a dark 1.5 px screen-space ring; ballMinSize keeps it at least BALL.minPx wide on any screen.
// opts: { outline: ring colour (the cricket balls: CRICKET_BALL.red.outline / .white.outline), color: the ball colour, or null to keep it }
export function decorateBall(THREE, ballMesh, opts = {}) {
  if (opts.color !== null) ballMesh.material.color = new THREE.Color(opts.color || BALL.color);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uCol: { value: new THREE.Color(opts.outline || BALL.outline) }, uPx: { value: 1.5 }, uRes: { value: new THREE.Vector2(1280, 720) } },
    vertexShader: `uniform float uPx; uniform vec2 uRes; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vec2 d = (projectionMatrix * vec4(n, 0.0)).xy; float l = length(d); if (l > 1e-5) c.xy += d / l * uPx * 2.0 / uRes * c.w; gl_Position = c; }`,
    fragmentShader: `uniform vec3 uCol; void main() { gl_FragColor = vec4(uCol, 1.0);
      #include <colorspace_fragment>
      }`
  });
  const hull = new THREE.Mesh(ballMesh.geometry, m); hull.name = 'ball_outline'; ballMesh.add(hull);
  return { setResolution: (w, h) => m.uniforms.uRes.value.set(w, h), setOutline: c => m.uniforms.uCol.value.set(c) };
}
// opts.soft: the square root of the full factor (Smash, 2026-10-21). A full 6 px floor drew the far ball about 3x its true size, so
// it shrank as it came in and lost its perspective against the far player; the soft floor keeps it growing as it nears, and the
// dark ring keeps it visible. Without opts the hard floor applies (unchanged).
export function ballMinSize(ballMesh, camera, viewH, baseR = 0.052, opts = {}) {
  const d = camera.position.distanceTo(ballMesh.position), px = (2 * baseR) / (2 * d * Math.tan(camera.fov * Math.PI / 360)) * viewH;
  const k = px < BALL.minPx ? BALL.minPx / px : 1;
  return opts.soft ? Math.sqrt(k) : k;
}
