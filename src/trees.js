// Tree shapes, shared by the renderer and the disc physics so what you see is what you hit.
// Every type has a few variants. A model is a trunk cylinder, branch capsules and leaf volumes
// (ellipsoid "blob" or "cone"), all in tree-local metres with the base at y = 0.
import { mulberry32 } from './util.js';

export const TREE_TYPES = ['pine', 'fir', 'oak', 'maple', 'birch', 'dead', 'cactus', 'bush'];
export const TREE_INDEX = Object.fromEntries(TREE_TYPES.map((t, i) => [t, i]));
export const VARIANTS = 3;

function build(type, v) {
  const r = mulberry32(TREE_INDEX[type] * 97 + v * 13 + 5);
  const m = { type, trunkR: 0.3, trunkH: 8, branches: [], leaves: [], mfp: 4.5 };
  const branch = (ax, ay, az, bx, by, bz, rad) => m.branches.push([ax, ay, az, bx, by, bz, rad]);
  const blob = (x, y, z, rx, ry) => m.leaves.push({ k: 'blob', x, y, z, rx, ry });
  const tiers = (y0, H, n, r0, dr) => {
    const span = H - y0;
    for (let i = 0; i < n; i++) {
      const base = y0 + (i * span * 0.92) / n;
      m.leaves.push({ k: 'cone', x: 0, y: base, z: 0, rx: r0 - i * dr, ry: Math.min((span / n) * 1.6, H + 0.4 - base) });
    }
  };
  const stubs = (n, y0, y1) => {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, y = y0 + r() * (y1 - y0), len = 1 + r() * 0.7;
      branch(Math.cos(a) * 0.15, y, Math.sin(a) * 0.15, Math.cos(a) * len, y + 0.25, Math.sin(a) * len, 0.06);
    }
  };
  switch (type) {
    case 'pine': {
      const H = 17 + v * 2 + r() * 1.5;
      m.trunkR = 0.28; m.trunkH = H - 0.5; m.mfp = 2.8;
      stubs(3, 2.2, 4.6); tiers(5, H, 4, 3.4, 0.75);
      break;
    }
    case 'fir': {
      const H = 24 + v * 2 + r() * 2;
      m.trunkR = 0.34; m.trunkH = H - 0.5; m.mfp = 2.8;
      stubs(4, 1.8, 3.3); tiers(3.6, H, 6, 2.7, 0.36);
      break;
    }
    case 'oak': {
      const fork = 5 + r();
      m.trunkR = 0.45; m.trunkH = fork;
      const n = 4 + (v % 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r() * 0.5, rad = 3.2 + r() * 1.8, y = fork + 2.5 + r() * 3;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        branch(0, fork - 0.3, 0, x, y, z, 0.17);
        blob(x, y + 0.6, z, 2.2 + r() * 0.8, 1.6 + r() * 0.5);
      }
      branch(0, fork - 0.3, 0, 0.3, fork + 4.5, 0.2, 0.2);
      blob(0.3, fork + 5.2, 0.2, 2.6, 2);
      break;
    }
    case 'maple': {
      const fork = 4 + r() * 0.6;
      m.trunkR = 0.32; m.trunkH = fork;
      const n = 3 + (v % 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r() * 0.6, rad = 2 + r(), y = fork + 2 + r() * 1.5;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        branch(0, fork - 0.3, 0, x, y, z, 0.14);
        blob(x, y + 0.5, z, 2.3 + r() * 0.5, 1.9);
      }
      branch(0, fork - 0.3, 0, 0, fork + 3, 0, 0.16);
      blob(0, fork + 3.8, 0, 2.8, 2.2);
      break;
    }
    case 'birch': {
      const H = 10 + v + r();
      m.trunkR = 0.17; m.trunkH = H; m.mfp = 5;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * 6.283 + r(), y = 6.2 + i * 1.1 + r() * 0.5;
        const x = Math.cos(a) * 1.6, z = Math.sin(a) * 1.6;
        branch(0, y, 0, x, y + 1.8, z, 0.06);
        blob(x, y + 2.2, z, 1.3, 1.1);
      }
      blob(0, H + 0.6, 0, 1.5, 1.8);
      break;
    }
    case 'dead': {
      m.trunkR = 0.3; m.trunkH = 9 + v + r();
      for (let i = 0; i < 5; i++) {
        const a = r() * 6.283, y = 3.5 + r() * (m.trunkH - 4.5), len = 2 + r() * 1.5;
        branch(0, y, 0, Math.cos(a) * len, y + 0.8 + r() * 1.2, Math.sin(a) * len, 0.09);
      }
      break;
    }
    case 'cactus': {
      m.trunkR = 0.4; m.trunkH = 4.5 + v * 0.8;
      for (let i = 0; i < 2 + (v % 2); i++) {
        const a = (i / 3) * 6.283 + r(), y = 1.8 + r() * 1.2, x = Math.cos(a) * 1.1, z = Math.sin(a) * 1.1;
        branch(0, y, 0, x, y, z, 0.2);
        branch(x, y, z, x, y + 1.2 + r() * 0.8, z, 0.2);
      }
      break;
    }
    default: { // bush
      m.trunkR = 0.06; m.trunkH = 0.5; m.mfp = 2;
      blob(0, 0.9, 0, 1.3 + r() * 0.5, 0.9);
      blob(0.8, 0.8, 0.4, 0.9, 0.7);
    }
  }
  let rad = m.trunkR, top = m.trunkH;
  for (const b of m.branches) {
    rad = Math.max(rad, Math.hypot(b[0], b[2]) + b[6], Math.hypot(b[3], b[5]) + b[6]);
    top = Math.max(top, b[1], b[4]);
  }
  for (const l of m.leaves) {
    rad = Math.max(rad, Math.hypot(l.x, l.z) + l.rx);
    top = Math.max(top, l.k === 'cone' ? l.y + l.ry : l.y + l.ry);
  }
  m.radius = rad; m.height = top;
  return m;
}

// TREE_MODELS[typeIndex][variant]
export const TREE_MODELS = TREE_TYPES.map((t) => Array.from({ length: VARIANTS }, (_, v) => build(t, v)));
