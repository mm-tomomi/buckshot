// Static game data: discs, shop, themes, tree shapes, deer hit zones and scoring.
// All distances are metres. The design scale is 1 "unit" = 10 m, so the 200 unit
// course radius is 2000 m.

export const WORLD_R = 2000;
export const UNIT = 10;
export const MAX_THROWS = 20; // safety cap per hole
export const FINAL_TURNS = 3; // turns everyone else gets after the first hit
export const WATER_PENALTY = 2;
export const PLAYER_COLORS = ['#ff7a1a', '#3aa0ff', '#e84a8a', '#9be03a', '#b57aff', '#ffd23a'];

// Flight numbers follow disc golf convention: speed, glide, turn (negative = drifts
// right at high speed), fade (hooks left as it slows). Everyone throws right-hand backhand.
export const DISCS = {
  buster:   { id: 'buster',   name: 'Buck Buster',        type: 'Driver',    speed: 11, glide: 5, turn: -1, fade: 3, price: 0,   color: '#ff5a1f', desc: 'Starter driver. Long, with a firm left hook at the end.' },
  trailmix: { id: 'trailmix', name: 'Trail Mix',          type: 'Mid-range', speed: 5,  glide: 5, turn: -1, fade: 1, price: 0,   color: '#2f9bff', desc: 'Starter mid. Goes where you point it.' },
  hookshot: { id: 'hookshot', name: 'Hook Shot',          type: 'Mid-range', speed: 5,  glide: 4, turn: 0,  fade: 3, price: 0,   color: '#b04cff', desc: 'Starter mid. Dependable left hook for bending around trunks.' },
  tapper:   { id: 'tapper',   name: 'Doe Tapper',         type: 'Putter',    speed: 2,  glide: 3, turn: 0,  fade: 1, price: 0,   color: '#ffd23a', desc: 'Starter putter. Short, slow and accurate.' },
  laser:    { id: 'laser',    name: 'Laser Pointer',      type: 'Fairway',   speed: 7,  glide: 4, turn: 0,  fade: 1, price: 250, color: '#ff3a6a', desc: 'Dead straight fairway driver.' },
  floaty:   { id: 'floaty',   name: 'Floaty McFloatface', type: 'Mid-range', speed: 4,  glide: 7, turn: -1, fade: 0, price: 250, color: '#7affd0', desc: 'Hangs in the air forever. Hates wind.' },
  banana:   { id: 'banana',   name: 'Banana Slice',       type: 'Driver',    speed: 9,  glide: 5, turn: -4, fade: 1, price: 300, color: '#ffe84a', desc: 'Sweeps hard right when thrown fast.' },
  meathook: { id: 'meathook', name: 'Meat Hook',          type: 'Driver',    speed: 10, glide: 3, turn: 0,  fade: 5, price: 300, color: '#c22a2a', desc: 'Violently overstable. Laughs at headwinds.' },
  roller:   { id: 'roller',   name: 'Roller Derby',       type: 'Driver',    speed: 8,  glide: 3, turn: -5, fade: 0, price: 350, color: '#3affa0', desc: 'Flips over and rolls. Bowl a buck.' },
  brick:    { id: 'brick',    name: 'The Brick',          type: 'Putter',    speed: 1,  glide: 1, turn: 0,  fade: 2, price: 200, color: '#8a8a8a', mass: 0.21, desc: 'Heavy, short, and ignores the wind.' },
  ranger:   { id: 'ranger',   name: 'Long Ranger',        type: 'Driver',    speed: 13, glide: 5, turn: -2, fade: 2, price: 450, color: '#ffffff', desc: 'The longest disc in the woods.' },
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
  call: { name: 'Deer Call', key: 'Q', range: 300, levels: [{ uses: 0, price: 0 }, { uses: 1, price: 200 }, { uses: 2, price: 450 }], desc: 'Deer within 300 m come most of the way to you after the turn cycle.' },
  bait: { name: 'Deer Bait', key: 'E', range: 450, levels: [{ uses: 0, price: 0 }, { uses: 1, price: 250 }, { uses: 2, price: 500 }], desc: 'Drop bait at your feet. Deer within 450 m walk right up to it after the turn cycle.' },
};

export const TREE_LIST = [
  { id: 'pine',   trunkR: 0.22, trunkH: 12,  canY: 7.2, canRX: 2.5, canRY: 4.8, mfp: 2.2 },
  { id: 'oak',    trunkR: 0.32, trunkH: 5.5, canY: 7.6, canRX: 3.5, canRY: 3.0, mfp: 3.2 },
  { id: 'birch',  trunkR: 0.16, trunkH: 6.5, canY: 8.2, canRX: 1.9, canRY: 3.0, mfp: 3.5 },
  { id: 'dead',   trunkR: 0.26, trunkH: 8,   canY: 0,   canRX: 0,   canRY: 0,   mfp: 0 },
  { id: 'cactus', trunkR: 0.4,  trunkH: 5,   canY: 0,   canRX: 0,   canRY: 0,   mfp: 0 },
];
export const TREE_INDEX = Object.fromEntries(TREE_LIST.map((t, i) => [t.id, i]));

export const THEMES = {
  summer: {
    id: 'summer', name: 'Whitetail Pines', season: 'Summer',
    sky: 0x9fd4ef, fog: 0xc4e4f0, fogFar: 520, sun: 0xfff2d6, ambient: 0.95,
    ground: [0x4e8f3c, 0x5fa04a, 0x7fb055], sand: 0xd8c98a, rock: 0x8a8a84, water: 0x3d8fbf,
    waterLevel: -7, hill: 34, bump: 2.5, density: 0.85, spacing: 11, rocks: 0.25,
    trees: [['pine', 0.55], ['oak', 0.35], ['birch', 0.1]],
    canopy: { pine: [0x2f6b3a, 0x275c33, 0x3a7a42], oak: [0x4f9a3c, 0x5fae45, 0x418434], birch: [0x86b84a, 0x9ac85a, 0x76a840] },
    trunk: 0x6b4a2f, amb: 'birds',
  },
  autumn: {
    id: 'autumn', name: 'Rut Hollow', season: 'Autumn',
    sky: 0xeccfa6, fog: 0xe9d3b0, fogFar: 460, sun: 0xffd9a0, ambient: 0.9,
    ground: [0x7a6a35, 0x8d7a3c, 0xa08a48], sand: 0xc9b47c, rock: 0x7d756c, water: 0x4a7f9a,
    waterLevel: -8, hill: 30, bump: 2.5, density: 0.8, spacing: 11, rocks: 0.3,
    trees: [['oak', 0.55], ['birch', 0.25], ['pine', 0.2]],
    canopy: { pine: [0x2f5c36, 0x35663c, 0x29522f], oak: [0xd9772a, 0xc23b22, 0xe8b23a], birch: [0xf0d040, 0xe8b830, 0xf5e070] },
    trunk: 0x5c4030, amb: 'birds',
  },
  winter: {
    id: 'winter', name: 'Frostbite Ridge', season: 'Winter',
    sky: 0xdfe9f2, fog: 0xeef3f7, fogFar: 380, sun: 0xffffff, ambient: 1.05,
    ground: [0xe9eef2, 0xf6f8fa, 0xdde6ec], sand: 0xcfd8dd, rock: 0x8f969c, water: 0x8fc0d6,
    waterLevel: -9, hill: 44, bump: 3, density: 0.7, spacing: 12, rocks: 0.3,
    trees: [['pine', 0.6], ['dead', 0.3], ['birch', 0.1]],
    canopy: { pine: [0x2c5a44, 0x33664d, 0xdfe9ee], oak: [0xffffff, 0xffffff, 0xffffff], birch: [0xe8eef2, 0xdfe7ec, 0xf4f7f9] },
    trunk: 0x4f3d30, amb: 'wind',
  },
  swamp: {
    id: 'swamp', name: 'Skeeter Swamp', season: 'Muggy',
    sky: 0x9aa88a, fog: 0x93a184, fogFar: 300, sun: 0xe6e0b0, ambient: 0.8,
    ground: [0x3f5a30, 0x4a6636, 0x58703c], sand: 0x5c5a3a, rock: 0x5f665a, water: 0x3d5a40,
    waterLevel: -2.5, hill: 16, bump: 2, density: 0.6, spacing: 12, rocks: 0.15,
    trees: [['oak', 0.5], ['dead', 0.4], ['birch', 0.1]],
    canopy: { pine: [0x2a4a2c, 0x2a4a2c, 0x2a4a2c], oak: [0x3b5e2e, 0x47692f, 0x324f2a], birch: [0x6f8f3a, 0x7a9a40, 0x648434] },
    trunk: 0x40382a, amb: 'frogs',
  },
  desert: {
    id: 'desert', name: 'Mule Deer Mesa', season: 'Scorching',
    sky: 0xf2d6a2, fog: 0xf0d9b0, fogFar: 640, sun: 0xfff0c0, ambient: 1.05,
    ground: [0xd9b276, 0xc99a5c, 0xb9774a], sand: 0xe6cf9a, rock: 0xa8623c, water: 0x3aa0a8,
    waterLevel: -15, hill: 40, bump: 3, density: 0.35, spacing: 13, rocks: 0.6,
    trees: [['cactus', 0.5], ['dead', 0.2], ['pine', 0.3]],
    canopy: { pine: [0x5a7a3a, 0x66863f, 0x4f6e33], oak: [0x5a7a3a, 0x5a7a3a, 0x5a7a3a], birch: [0x5a7a3a, 0x5a7a3a, 0x5a7a3a] },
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
