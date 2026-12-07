// Static game data: discs, shop, themes, tree shapes, deer hit zones and scoring.
// All distances are metres. The design scale is 1 "unit" = 10 m, so the 200 unit
// course radius is 1400 m.

export const WORLD_R = 1400;
export const UNIT = 10;
export const MAX_THROWS = 20; // safety cap per hole
export const FINAL_TURNS = 3; // turns everyone else gets after the first hit
export const WATER_PENALTY = 2;
// Small animals. Always moving; a disc that touches one scores and flies on.
export const CRITTERS = {
  squirrel: { label: 'Squirrel', pts: 75, hit: 0.55 },
  rabbit: { label: 'Rabbit', pts: 100, hit: 0.6 },
  bird: { label: 'Bird', pts: 200, hit: 0.8 },
};
export const RICOCHET_PITY = 20; // per bounce, from two bounces up, when the throw hits no deer
export const BASKET_POINTS = 150; // bailout: far less than any deer
// How far the aim wanders left and right during the windup. Putters have none, drivers the most.
export function discSway(d) { return Math.min(1, Math.max(0, (d.speed - 3) / 9)) * 0.5; }
export const PLAYER_COLORS = ['#ff7a1a', '#3aa0ff', '#e84a8a', '#9be03a', '#b57aff', '#ffd23a'];

// Flight numbers follow disc golf convention: speed, glide, turn (negative = drifts
// right at high speed), fade (hooks left as it slows). Everyone throws right-hand backhand.
export const DISCS = {
  buster:   { id: 'buster',   name: 'Buck Buster',        type: 'Driver',    speed: 11, glide: 5, turn: -1, fade: 3, price: 0,   color: '#ff5a1f', desc: 'Distance. Needs full power, then fades left.' },
  trailmix: { id: 'trailmix', name: 'Trail Mix',          type: 'Mid-range', speed: 5,  glide: 5, turn: -1, fade: 1, price: 0,   color: '#2f9bff', desc: 'Straight at any power.' },
  hookshot: { id: 'hookshot', name: 'Hook Shot',          type: 'Mid-range', speed: 5,  glide: 4, turn: 0,  fade: 3, price: 0,   color: '#b04cff', desc: 'Dependable left hook. Steady in a headwind.' },
  tapper:   { id: 'tapper',   name: 'Doe Tapper',         type: 'Putter',    speed: 2,  glide: 3, turn: 0,  fade: 1, price: 0,   color: '#ffd23a', desc: 'Short and accurate. No sway.' },
  needle:   { id: 'needle',   name: 'Needle',             type: 'Putter',    speed: 3,  glide: 2, turn: 0,  fade: 0, price: 200, color: '#e8e8f0', desc: 'Dead straight. Drops where you aim.' },
  brick:    { id: 'brick',    name: 'The Brick',          type: 'Putter',    speed: 1,  glide: 1, turn: 0,  fade: 2, price: 200, color: '#8a8a8a', mass: 0.21, desc: 'Heavy and short. Wind barely moves it.' },
  laser:    { id: 'laser',    name: 'Laser Pointer',      type: 'Fairway',   speed: 7,  glide: 4, turn: 0,  fade: 1, price: 250, color: '#ff3a6a', desc: 'Straight through tight gaps.' },
  floaty:   { id: 'floaty',   name: 'Floaty McFloatface', type: 'Mid-range', speed: 4,  glide: 7, turn: -1, fade: 0, price: 250, color: '#7affd0', desc: 'Hangs in the air. Rides a tailwind, flips in a headwind.' },
  sidewind: { id: 'sidewind', name: 'Sidewinder',         type: 'Fairway',   speed: 7,  glide: 5, turn: -3, fade: 0, price: 300, color: '#d8b060', desc: 'Bends right and never comes back.' },
  banana:   { id: 'banana',   name: 'Banana Slice',       type: 'Driver',    speed: 9,  glide: 5, turn: -4, fade: 1, price: 300, color: '#ffe84a', desc: 'Hard right at full power.' },
  meathook: { id: 'meathook', name: 'Meat Hook',          type: 'Driver',    speed: 10, glide: 3, turn: 0,  fade: 5, price: 300, color: '#c22a2a', desc: 'Hard left. Cuts through a headwind.' },
  roller:   { id: 'roller',   name: 'Roller Derby',       type: 'Driver',    speed: 8,  glide: 3, turn: -5, fade: 0, price: 350, color: '#3affa0', desc: 'Flips over and rolls under the branches.' },
  skipper:  { id: 'skipper',  name: 'Skipping Stone',     type: 'Fairway',   speed: 8,  glide: 2, turn: 1,  fade: 4, price: 350, color: '#4ab0d8', desc: 'Flies low. Skips off ground and water.' },
  cloud:    { id: 'cloud',    name: 'Cloud Nine',         type: 'Putter',    speed: 2,  glide: 9, turn: -2, fade: 0, price: 350, color: '#bfe4ff', mass: 0.14, desc: 'Floats forever. Goes where the wind goes.' },
  boomer:   { id: 'boomer',   name: 'Boomerang',          type: 'Mid-range', speed: 6,  glide: 5, turn: 1,  fade: 8, price: 400, color: '#ff8a3a', desc: 'Curls left around anything.' },
  cork:     { id: 'cork',     name: 'Corkscrew',          type: 'Driver',    speed: 10, glide: 4, turn: -7, fade: 5, price: 450, color: '#e03a8a', desc: 'S-curve. Hard right, then hard left.' },
  ranger:   { id: 'ranger',   name: 'Long Ranger',        type: 'Driver',    speed: 13, glide: 5, turn: -2, fade: 2, price: 450, color: '#ffffff', desc: 'Long and forgiving of a little wind. Useless below full power.' },
  cannon:   { id: 'cannon',   name: 'Cannonball',         type: 'Driver',    speed: 9,  glide: -2, turn: 0, fade: 0, price: 500, color: '#2a2a30', mass: 0.32, desc: 'No lift, no curve. A fast, heavy line drive.' },
  warp:     { id: 'warp',     name: 'Warp Drive',         type: 'Driver',    speed: 15, glide: -1, turn: 1, fade: 5, price: 600, color: '#3a2a8a', desc: 'Fastest and longest. No glide and a brutal left hook.' },
};
export const STARTER_BAG = ['buster', 'trailmix', 'hookshot', 'tapper'];

// Deer sense: Space bar. Range in metres (100 m = 10 units), uses per hole.
export const SENSE_LEVELS = [
  { range: 100, uses: 1, price: 0 },
  { range: 160, uses: 1, price: 150 },
  { range: 230, uses: 2, price: 300 },
  { range: 320, uses: 2, price: 500 },
  { range: 420, uses: 3, price: 800 },
];
export const TOOLS = {
  call: { name: 'Deer Call', key: 'Q', range: 120, levels: [{ uses: 0, price: 0 }, { uses: 1, price: 200 }, { uses: 2, price: 450 }], desc: 'Deer within 120 m move toward you after the round.' },
  bait: { name: 'Deer Bait', key: 'E', range: 60, price: 60, max: 5, desc: 'Single use. Deer within 60 m come to it after the round.' },
};

// Course themes. canopy lists three leaf colours per tree type (one per variant).
export const THEMES = {
  summer: {
    id: 'summer', name: 'Whitetail Pines', season: 'Summer',
    sky: 0x6fb6e8, fog: 0xc4e4f0, fogFar: 520, sun: 0xfff2d6, ambient: 0.95,
    ground: [0x4e8f3c, 0x5fa04a, 0x7fb055], dirt: 0x8a6f48, sand: 0xd8c98a, rock: 0x8a8a84, water: 0x3d8fbf,
    waterLevel: -7, hill: 34, bump: 2.5, density: 0.9, spacing: 8.5, rocks: 0.25,
    trees: [['pine', 0.3], ['fir', 0.15], ['oak', 0.2], ['maple', 0.15], ['birch', 0.1], ['bush', 0.1]],
    canopy: { pine: [0x2f6b3a, 0x275c33, 0x3a7a42], fir: [0x1f4f33, 0x24583a, 0x1a4630], oak: [0x4f9a3c, 0x5fae45, 0x418434], maple: [0x62a83e, 0x74b848, 0x529636], birch: [0x86b84a, 0x9ac85a, 0x76a840], bush: [0x4a8a3a, 0x5a9a40, 0x3f7a34] },
    trunk: 0x6b4a2f, amb: 'birds',
  },
  autumn: {
    id: 'autumn', name: 'Rut Hollow', season: 'Autumn',
    sky: 0xd9a86a, fog: 0xe9d3b0, fogFar: 460, sun: 0xffd9a0, ambient: 0.9,
    ground: [0x7a6a35, 0x8d7a3c, 0xa08a48], dirt: 0x6b4f33, sand: 0xc9b47c, rock: 0x7d756c, water: 0x4a7f9a,
    waterLevel: -8, hill: 30, bump: 2.5, density: 0.88, spacing: 8.5, rocks: 0.3,
    trees: [['oak', 0.3], ['maple', 0.3], ['birch', 0.15], ['pine', 0.1], ['fir', 0.05], ['bush', 0.1]],
    canopy: { pine: [0x2f5c36, 0x35663c, 0x29522f], fir: [0x234a30, 0x285236, 0x1e422b], oak: [0xd9772a, 0xc23b22, 0xe8b23a], maple: [0xd8402a, 0xf08a2a, 0xb82a22], birch: [0xf0d040, 0xe8b830, 0xf5e070], bush: [0xa86a2a, 0xb8802f, 0x8a5a2a] },
    trunk: 0x5c4030, amb: 'birds',
  },
  winter: {
    id: 'winter', name: 'Frostbite Ridge', season: 'Winter',
    sky: 0xa9c6e0, fog: 0xeef3f7, fogFar: 380, sun: 0xffffff, ambient: 1.05,
    ground: [0xe9eef2, 0xf6f8fa, 0xdde6ec], dirt: 0xb9c4cc, sand: 0xcfd8dd, rock: 0x8f969c, water: 0x8fc0d6,
    waterLevel: -9, hill: 44, bump: 3, density: 0.8, spacing: 9, rocks: 0.3,
    trees: [['pine', 0.35], ['fir', 0.35], ['dead', 0.15], ['birch', 0.1], ['bush', 0.05]],
    canopy: { pine: [0x2c5a44, 0x33664d, 0xcfdde4], fir: [0x244f3e, 0xdfe9ee, 0x2a5844], oak: [0xffffff, 0xffffff, 0xffffff], maple: [0xffffff, 0xffffff, 0xffffff], birch: [0xe8eef2, 0xdfe7ec, 0xf4f7f9], bush: [0xdfe7ec, 0xeef3f7, 0xcfd8dd] },
    trunk: 0x4f3d30, amb: 'wind',
  },
  swamp: {
    id: 'swamp', name: 'Skeeter Swamp', season: 'Muggy',
    sky: 0x7f9070, fog: 0x93a184, fogFar: 300, sun: 0xe6e0b0, ambient: 0.8,
    ground: [0x3f5a30, 0x4a6636, 0x58703c], dirt: 0x4a4230, sand: 0x5c5a3a, rock: 0x5f665a, water: 0x3d5a40,
    waterLevel: -2.5, hill: 16, bump: 2, density: 0.7, spacing: 9, rocks: 0.15,
    trees: [['oak', 0.3], ['dead', 0.35], ['maple', 0.15], ['birch', 0.1], ['bush', 0.1]],
    canopy: { pine: [0x2a4a2c, 0x2a4a2c, 0x2a4a2c], fir: [0x2a4a2c, 0x2a4a2c, 0x2a4a2c], oak: [0x3b5e2e, 0x47692f, 0x324f2a], maple: [0x4a6a30, 0x55753a, 0x3f5e2c], birch: [0x6f8f3a, 0x7a9a40, 0x648434], bush: [0x3f5a2c, 0x4a6632, 0x35502a] },
    trunk: 0x40382a, amb: 'frogs',
  },
  desert: {
    id: 'desert', name: 'Mule Deer Mesa', season: 'Scorching',
    sky: 0x6fb0e0, fog: 0xf0d9b0, fogFar: 640, sun: 0xfff0c0, ambient: 1.05,
    ground: [0xd9b276, 0xc99a5c, 0xb9774a], dirt: 0xe2c690, sand: 0xe6cf9a, rock: 0xa8623c, water: 0x3aa0a8,
    waterLevel: -15, hill: 40, bump: 3, density: 0.45, spacing: 10, rocks: 0.6,
    trees: [['cactus', 0.45], ['dead', 0.2], ['bush', 0.25], ['pine', 0.1]],
    canopy: { pine: [0x5a7a3a, 0x66863f, 0x4f6e33], fir: [0x5a7a3a, 0x5a7a3a, 0x5a7a3a], oak: [0x5a7a3a, 0x5a7a3a, 0x5a7a3a], maple: [0x5a7a3a, 0x5a7a3a, 0x5a7a3a], birch: [0x5a7a3a, 0x5a7a3a, 0x5a7a3a], bush: [0x8a9a5a, 0x9aa860, 0x7a8a4a] },
    trunk: 0x7a5a3a, cactus: 0x4f8a4a, amb: 'wind',
  },
};
export const THEME_IDS = Object.keys(THEMES);
export const HOLE_OPTIONS = [1, 3, 9, 18];

// Deer hit zones, in deer-local metres: +x is the way the deer faces, +y is up.
// The deer are roughly 1.5x life size because hitting a real one with a disc is hard.
export const DEER = {
  body: { ax: -0.75, bx: 0.65, y: 1.5, r: 0.48 },
  neck: { ax: 0.8, ay: 1.75, bx: 1.15, by: 2.35, r: 0.2 },
  head: { x: 1.35, y: 2.5, r: 0.3 },
  antlers: { x: 1.25, y: 3.0, r: 0.45 },
  legs: { xs: [0.55, -0.65], z: 0.27, h: 1.1, r: 0.12 },
  vitalsX: 0.4, vitalsHalf: 0.3, rumpX: -0.55,
  fatalSpeed: 9,
};

export const ZONES = {
  vitals:  { label: 'Vitals',        pts: 500, vital: true },
  head:    { label: 'Headshot',      pts: 400, vital: true },
  neck:    { label: 'Neck',          pts: 300, vital: true },
  body:    { label: 'Body shot',     pts: 200 },
  rump:    { label: 'Butt shot',     pts: 120 },
  legs:    { label: 'Leg tap',       pts: 80 },
  antlers: { label: 'Rack rattler',  pts: 60 },
};

// Points for a hit = throw points + zone + speed + bonuses.
export function throwPoints(throws) {
  return Math.max(100, 1000 - 120 * (throws - 1));
}
export const BONUS = {
  fatal: 250, firstBlood: 200, ricochet: 150, dome: 300, skip: 100, waterSkip: 200,
  longShot: 200, roller: 250, ace: 500,
};
// Shop points handed out at the end of a game, by finishing place.
export const RANK_POINTS = [100, 70, 50, 40, 30, 25];
export const HOLE_FACTOR = { 1: 1, 3: 2, 9: 4.5, 18: 8 };
export function gameAward(rank, holes, totalScore) {
  const base = RANK_POINTS[Math.min(rank, RANK_POINTS.length - 1)] * (HOLE_FACTOR[holes] || 1);
  return Math.round(base + totalScore / 50);
}
