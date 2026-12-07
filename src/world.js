// Procedural course generation. Pure data (no three.js) so the host simulation,
// the CPU players and the headless tests can all use it.
import { fbm, vnoise, hash2, smoothstep, lerp, mulberry32 } from './util.js';
import { THEMES, WORLD_R } from './data.js';
import { TREE_INDEX, VARIANTS } from './trees.js';

export const CELL = 10; // terrain grid spacing, metres
export const GRID_N = (2 * WORLD_R) / CELL + 1; // vertices per side
export const HASH_CELL = 16; // spatial hash for trees and rocks
export const HASH_N = Math.ceil((2 * WORLD_R) / HASH_CELL);

export function generateWorld(seed, themeId) {
  const theme = THEMES[themeId] || THEMES.summer;
  const N = GRID_N;
  const heights = new Float32Array(N * N);
  const wl = theme.waterLevel;

  const rawHeight = (x, z) =>
    theme.hill * (fbm(x / 520, z / 520, seed, 4) - 0.5) * 2.4 +
    theme.bump * (vnoise(x / 45, z / 45, seed + 999) - 0.5) * 2;
  const centerH = Math.max(rawHeight(0, 0), wl + 5);

  for (let j = 0; j < N; j++) {
    const z = -WORLD_R + j * CELL;
    for (let i = 0; i < N; i++) {
      const x = -WORLD_R + i * CELL;
      const d = Math.sqrt(x * x + z * z);
      let h = rawHeight(x, z);
      // The starting clearing is a gentle, dry knoll.
      h = lerp(centerH, h, smoothstep(35, 160, d));
      heights[j * N + i] = h;
    }
  }

  const world = {
    seed, theme, themeId: theme.id, heights, waterLevel: wl, N,
    tx: null, tz: null, ty: null, ts: null, tt: null, tv: null, trot: null, treeCount: 0,
    rx: null, ry: null, rz: null, rr: null, rockCount: 0,
    cells: new Array(HASH_N * HASH_N), rcells: new Array(HASH_N * HASH_N),
  };

  world.heightAt = function (x, z) {
    let gx = (x + WORLD_R) / CELL, gz = (z + WORLD_R) / CELL;
    if (gx < 0) gx = 0; else if (gx > N - 1.001) gx = N - 1.001;
    if (gz < 0) gz = 0; else if (gz > N - 1.001) gz = N - 1.001;
    const i = gx | 0, j = gz | 0, fx = gx - i, fz = gz - j;
    const a = heights[j * N + i], d = heights[j * N + i + 1];
    const b = heights[(j + 1) * N + i], c = heights[(j + 1) * N + i + 1];
    // Matches the terrain mesh triangulation (diagonal b-d).
    if (fx + fz <= 1) return a + (d - a) * fx + (b - a) * fz;
    return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
  };
  world.normalAt = function (x, z, out) {
    let gx = (x + WORLD_R) / CELL, gz = (z + WORLD_R) / CELL;
    if (gx < 0) gx = 0; else if (gx > N - 1.001) gx = N - 1.001;
    if (gz < 0) gz = 0; else if (gz > N - 1.001) gz = N - 1.001;
    const i = gx | 0, j = gz | 0, fx = gx - i, fz = gz - j;
    const a = heights[j * N + i], d = heights[j * N + i + 1];
    const b = heights[(j + 1) * N + i], c = heights[(j + 1) * N + i + 1];
    let dx, dz;
    if (fx + fz <= 1) { dx = (d - a) / CELL; dz = (b - a) / CELL; }
    else { dx = (c - b) / CELL; dz = (c - d) / CELL; }
    const l = Math.sqrt(dx * dx + 1 + dz * dz);
    out[0] = -dx / l; out[1] = 1 / l; out[2] = -dz / l;
    return out;
  };
  // Trails: winding tree-free corridors along the contour lines of a noise field.
  // Returns 0 on the middle of a trail, rising with distance from it.
  world.trailAt = function (x, z) {
    return Math.abs(fbm(x / 300, z / 300, seed + 31, 2) - 0.5);
  };
  world.isLand = function (x, z, margin = 0.3) {
    return x * x + z * z < (WORLD_R - 15) * (WORLD_R - 15) && world.heightAt(x, z) > wl + margin;
  };
  // Nearest dry ground to a point (used for water and stuck-in-tree drops).
  world.nearestLand = function (x, z) {
    if (world.isLand(x, z)) return { x, z };
    for (let r = 2; r < 600; r += 2) {
      const n = Math.max(12, Math.floor(r * 1.5));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (world.isLand(px, pz)) return { x: px, z: pz };
      }
    }
    return { x: 0, z: 0 };
  };

  // ---- Disc golf baskets ----
  const brng = mulberry32(seed ^ 0x51ed27);
  world.baskets = [];
  for (let tries = 0; tries < 4000 && world.baskets.length < 12; tries++) {
    const a = brng() * Math.PI * 2, r = 110 + brng() * (WORLD_R - 260);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!world.isLand(x, z, 1) || (tries < 2500 && world.trailAt(x, z) > 0.03)) continue;
    if (world.baskets.some((b) => Math.hypot(b.x - x, b.z - z) < 230)) continue;
    world.baskets.push({ x, z, y: world.heightAt(x, z) });
  }

  // ---- Small animals ----
  // Each runs or flies a fixed loop, so its position at time T is the same on every machine.
  const crng = mulberry32(seed ^ 0x2c1b3a);
  world.critters = [];
  for (let i = 0; i < 1300; i++) {
    const a = crng() * Math.PI * 2, d = Math.sqrt(crng()) * (WORLD_R - 80), x = Math.cos(a) * d, z = Math.sin(a) * d;
    const kr = crng(), k = kr < 0.4 ? 'squirrel' : kr < 0.65 ? 'rabbit' : 'bird';
    const r = k === 'bird' ? 14 + crng() * 22 : k === 'rabbit' ? 4 + crng() * 6 : 2 + crng() * 3.5;
    const spd = k === 'bird' ? 8 + crng() * 4 : k === 'rabbit' ? 3.5 : 2.5;
    const c = { id: world.critters.length, k, x, z, r, w: ((crng() < 0.5 ? -1 : 1) * spd) / r, ph: crng() * Math.PI * 2, h: k === 'bird' ? 4 + crng() * 9 : 0.2 };
    if (k !== 'bird' && !world.isLand(x, z, 0.5)) continue;
    world.critters.push(c);
  }
  // out = [x, y, z, heading]
  world.critterPos = function (c, T, out) {
    const a = c.ph + c.w * T;
    out[0] = c.x + Math.cos(a) * c.r; out[2] = c.z + Math.sin(a) * c.r;
    out[1] = Math.max(world.heightAt(out[0], out[2]), wl) + c.h + (c.k === 'bird' ? Math.sin(T * 0.7 + c.ph) * 1.2 : c.k === 'rabbit' ? Math.abs(Math.sin(T * 7 + c.ph)) * 0.35 : 0);
    out[3] = Math.atan2(-Math.cos(a) * c.w, -Math.sin(a) * c.w);
    return out;
  };

  // ---- Trees ----
  const sp = theme.spacing;
  const half = Math.floor(WORLD_R / sp);
  const types = theme.trees.map(([id, w]) => [TREE_INDEX[id], w]);
  const wsum = types.reduce((s, t) => s + t[1], 0);
  const tx = [], tz = [], ty = [], ts = [], tt = [], tv = [], trot = [];
  for (let j = -half; j <= half; j++) {
    for (let i = -half; i <= half; i++) {
      const r1 = hash2(i, j, seed + 11);
      const x = (i + 0.15 + 0.7 * hash2(i, j, seed + 12)) * sp;
      const z = (j + 0.15 + 0.7 * hash2(i, j, seed + 13)) * sp;
      const d2 = x * x + z * z;
      if (d2 > (WORLD_R - 12) * (WORLD_R - 12) || d2 < 38 * 38) continue;
      // Clumpy density: thick stands, thin woods and open glades.
      const dn = vnoise(x / 190, z / 190, seed + 7);
      const tr = world.trailAt(x, z);
      if (tr < 0.022) continue; // keep the trail clear
      if (world.baskets.some((b) => (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z) < 49)) continue;
      let dens = (0.15 + 0.85 * smoothstep(0.3, 0.62, dn)) * theme.density;
      if (tr < 0.07) dens = Math.max(dens, 0.95); // trees crowd the trail edges
      dens *= smoothstep(38, 110, Math.sqrt(d2)) * 0.75 + 0.25;
      if (r1 > dens) continue;
      const h = world.heightAt(x, z);
      if (h < wl + 0.5) continue;
      let pick = hash2(i, j, seed + 14) * wsum, type = types[0][0];
      for (const [ti, w] of types) { if (pick < w) { type = ti; break; } pick -= w; }
      tx.push(x); tz.push(z); ty.push(h - 0.15);
      ts.push(0.8 + 0.5 * hash2(i, j, seed + 15));
      tt.push(type);
      tv.push(Math.floor(hash2(i, j, seed + 16) * VARIANTS));
      trot.push(hash2(i, j, seed + 17) * Math.PI * 2);
    }
  }
  world.treeCount = tx.length;
  world.tx = Float32Array.from(tx); world.tz = Float32Array.from(tz); world.ty = Float32Array.from(ty);
  world.ts = Float32Array.from(ts); world.tt = Uint8Array.from(tt); world.tv = Uint8Array.from(tv);
  world.trot = Float32Array.from(trot);
  world.tcos = world.trot.map(Math.cos); world.tsin = world.trot.map(Math.sin);
  for (let k = 0; k < world.treeCount; k++) {
    const ci = hashIndex(world.tx[k], world.tz[k]);
    (world.cells[ci] || (world.cells[ci] = [])).push(k);
  }

  // ---- Rocks ----
  const rsp = 40, rhalf = Math.floor(WORLD_R / rsp);
  const rx = [], ry = [], rz = [], rr = [];
  for (let j = -rhalf; j <= rhalf; j++) {
    for (let i = -rhalf; i <= rhalf; i++) {
      if (hash2(i, j, seed + 21) > theme.rocks) continue;
      const x = (i + hash2(i, j, seed + 22)) * rsp, z = (j + hash2(i, j, seed + 23)) * rsp;
      const d2 = x * x + z * z;
      if (d2 > (WORLD_R - 20) * (WORLD_R - 20) || d2 < 30 * 30) continue;
      const r = 0.5 + 2.1 * Math.pow(hash2(i, j, seed + 24), 2);
      const h = world.heightAt(x, z);
      rx.push(x); rz.push(z); ry.push(h + r * 0.25); rr.push(r);
    }
  }
  world.rockCount = rx.length;
  world.rx = Float32Array.from(rx); world.ry = Float32Array.from(ry);
  world.rz = Float32Array.from(rz); world.rr = Float32Array.from(rr);
  for (let k = 0; k < world.rockCount; k++) {
    const ci = hashIndex(world.rx[k], world.rz[k]);
    (world.rcells[ci] || (world.rcells[ci] = [])).push(k);
  }
  return world;
}

export function hashIndex(x, z) {
  let cx = Math.floor((x + WORLD_R) / HASH_CELL), cz = Math.floor((z + WORLD_R) / HASH_CELL);
  if (cx < 0) cx = 0; else if (cx >= HASH_N) cx = HASH_N - 1;
  if (cz < 0) cz = 0; else if (cz >= HASH_N) cz = HASH_N - 1;
  return cz * HASH_N + cx;
}

