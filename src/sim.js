// Disc flight simulation. Pure and deterministic for a given seed: the host runs a
// whole throw at once and sends the recorded path to everyone for playback.
import { mulberry32, clamp } from './util.js';
import { DEER, ZONES, WORLD_R, CRITTERS } from './data.js';
import { TREE_MODELS } from './trees.js';
import { HASH_CELL, HASH_N } from './world.js';

const G = 9.81, RHO = 1.2, AREA = 0.057, DT = 1 / 240, DISC_R = 0.11;
const SAMPLE_EVERY = 8; // 30 Hz
export const SAMPLE_DT = DT * SAMPLE_EVERY;
const MAX_T = 26;
const K_TURN = 0.06, K_FADE = 0.042;

export function discPhys(d) {
  return {
    vmax: 22 + d.speed * 2.9,
    cd0: 0.074 - d.speed * 0.0033,
    cl0: 0.03 + d.glide * 0.016,
    // How badly the disc flies when thrown below the speed it is built for.
    lowpen: clamp((d.speed - 4) / 10, 0, 0.6),
    cla: 1.25, cda: 2.3,
    turn: d.turn, fade: d.fade, mass: d.mass || 0.175,
  };
}

// Builds the launch state from a player's position and aim.
// aim: { yaw, pitch, power 0..1, bank -1..1, crouch 0..1, lean -1..1 }
export function makeThrow(world, pos, aim, disc, wind, seed) {
  const ph = discPhys(disc);
  const yaw = aim.yaw, pitch = clamp(aim.pitch, -0.7, 1.25);
  const power = clamp(aim.power, 0, 1), crouch = clamp(aim.crouch || 0, 0, 1), lean = clamp(aim.lean || 0, -1, 1);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const dx = -sy * Math.cos(pitch), dy = Math.sin(pitch), dz = -cy * Math.cos(pitch);
  const rx = cy, rz = -sy; // right vector
  const eye = eyeHeight(crouch);
  const ground = world.heightAt(pos.x, pos.z);
  let x = pos.x + rx * (0.3 + lean * 0.55) - sy * 0.5;
  let z = pos.z + rz * (0.3 + lean * 0.55) - cy * 0.5;
  let y = ground + eye * 0.78;
  const gh = world.heightAt(x, z);
  if (y < gh + 0.2) y = gh + 0.2;
  // Disc normal: perpendicular to a flattened launch direction (half the pitch), then banked.
  const hp = pitch * 0.5;
  const fx = -sy * Math.cos(hp), fy = Math.sin(hp), fz = -cy * Math.cos(hp);
  let nx = -fy * fx, ny = 1 - fy * fy, nz = -fy * fz;
  const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
  const bank = clamp(aim.bank || 0, -1, 1) * 0.75 + lean * 0.3;
  const n = rotate([nx, ny, nz], dx, dy, dz, bank);
  return {
    x, y, z, dx, dy, dz, speed: ph.vmax * (0.3 + 0.7 * power),
    nx: n[0], ny: n[1], nz: n[2], disc,
    wind: { x: Math.cos(wind.dir) * wind.speed, z: Math.sin(wind.dir) * wind.speed },
    seed: seed | 0,
  };
}
export function eyeHeight(crouch) { return 1.65 - 1.15 * crouch; }

function rotate(v, ax, ay, az, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), d = (v[0] * ax + v[1] * ay + v[2] * az) * (1 - c);
  return [
    v[0] * c + (ay * v[2] - az * v[1]) * s + ax * d,
    v[1] * c + (az * v[0] - ax * v[2]) * s + ay * d,
    v[2] * c + (ax * v[1] - ay * v[0]) * s + az * d,
  ];
}

function segDist2(px, py, pz, ax, ay, az, bx, by, bz, out) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  let t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / (abx * abx + aby * aby + abz * abz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out[0] = ax + abx * t; out[1] = ay + aby * t; out[2] = az + abz * t;
  const dx = px - out[0], dy = py - out[1], dz = pz - out[2];
  return dx * dx + dy * dy + dz * dz;
}

// Which part of the deer does a disc at deer-local (lx, ly, lz) touch? Returns zone or null.
const _c = [0, 0, 0];
function deerZone(lx, ly, lz, buck, cp) {
  const D = DEER, pad = DISC_R;
  let r = D.head.r + pad;
  let dx = lx - D.head.x, dy = ly - D.head.y;
  if (dx * dx + dy * dy + lz * lz < r * r) { cp[0] = D.head.x; cp[1] = D.head.y; cp[2] = 0; return 'head'; }
  if (buck) {
    r = D.antlers.r + pad; dx = lx - D.antlers.x; dy = ly - D.antlers.y;
    if (dx * dx + dy * dy + lz * lz < r * r) { cp[0] = D.antlers.x; cp[1] = D.antlers.y; cp[2] = 0; return 'antlers'; }
  }
  r = D.neck.r + pad;
  if (segDist2(lx, ly, lz, D.neck.ax, D.neck.ay, 0, D.neck.bx, D.neck.by, 0, _c) < r * r) { cp[0] = _c[0]; cp[1] = _c[1]; cp[2] = _c[2]; return 'neck'; }
  r = D.body.r + pad;
  if (segDist2(lx, ly, lz, D.body.ax, D.body.y, 0, D.body.bx, D.body.y, 0, _c) < r * r) {
    cp[0] = _c[0]; cp[1] = _c[1]; cp[2] = _c[2];
    if (Math.abs(lx - D.vitalsX) < D.vitalsHalf) return 'vitals';
    if (lx < D.rumpX) return 'rump';
    return 'body';
  }
  if (ly < D.legs.h + 0.05) {
    r = D.legs.r + pad;
    for (const x of D.legs.xs) for (const z of [-D.legs.z, D.legs.z]) {
      const ddx = lx - x, ddz = lz - z;
      if (ddx * ddx + ddz * ddz < r * r) { cp[0] = x; cp[1] = ly; cp[2] = z; return 'legs'; }
    }
  }
  return null;
}

// deer: [{ id, x, z, yaw, buck }] (alive only). Returns the recorded flight.
// crit: { T0, gone } = animal clock at release and ids already hit this hole (optional).
export function simulateThrow(world, deer, th, crit) {
  const ph = discPhys(th.disc);
  const rng = mulberry32(th.seed);
  const wl = world.waterLevel;
  let px = th.x, py = th.y, pz = th.z;
  let vx = th.dx * th.speed, vy = th.dy * th.speed, vz = th.dz * th.speed;
  let n = [th.nx, th.ny, th.nz];
  let spin = 50 + th.speed * 2.2;
  const wx = th.wind.x, wz = th.wind.z;
  const vcruise = ph.vmax * 0.8;
  // A fast disc thrown soft wobbles: more drag and an early, hard fade. Slow discs do not care.
  const weak = ph.lowpen * clamp(1 - (th.speed / ph.vmax - 0.3) / 0.7, 0, 1);
  const samples = [], events = [];
  const closest = deer.map(() => 1e9);
  const dpre = deer.map((d) => ({ c: Math.cos(d.yaw), s: Math.sin(d.yaw), y: world.heightAt(d.x, d.z) }));
  const N = [0, 1, 0], cp = [0, 0, 0];
  let t = 0, step = 0, outcome = 'land', hit = null;
  let ricochets = 0, skips = 0, domeHits = 0, waterSkips = 0, branches = 0, lastGroundT = -9, rollTime = 0, maxH = 0;
  const sx0 = px, sz0 = pz;

  const wobble = (amt) => {
    const a = rng() * Math.PI * 2;
    n = rotate(n, Math.cos(a), 0, Math.sin(a), (rng() - 0.5) * 2 * amt);
  };
  const ev = (k, s, i) => { if (events.length < 80) { const e = { t: +t.toFixed(3), k, x: +px.toFixed(2), y: +py.toFixed(2), z: +pz.toFixed(2), s: +s.toFixed(1) }; if (i !== undefined) e.i = i; events.push(e); } };
  const near = [], critHits = [], cq = [0, 0, 0, 0];
  if (crit && world.critters) for (const c of world.critters) {
    if (crit.gone.includes(c.id)) continue;
    const dx = c.x - th.x, dz = c.z - th.z;
    if (dx * dx + dz * dz < 320 * 320) near.push(c);
  }
  const sample = () => samples.push(Math.round(px * 50), Math.round(py * 50), Math.round(pz * 50), Math.round(n[0] * 100), Math.round(n[1] * 100), Math.round(n[2] * 100));

  sim: while (t < MAX_T) {
    if (step % SAMPLE_EVERY === 0) sample();

    // --- Aerodynamics ---
    let ax = 0, ay = -G, az = 0;
    const rvx = vx - wx, rvz = vz - wz;
    const s = Math.sqrt(rvx * rvx + vy * vy + rvz * rvz);
    if (s > 0.5) {
      const ux = rvx / s, uy = vy / s, uz = rvz / s;
      const sinA = clamp(-(n[0] * ux + n[1] * uy + n[2] * uz), -1, 1);
      const alpha = Math.asin(sinA);
      let cl = ph.cl0 + ph.cla * clamp(alpha, -0.3, 0.42);
      if (alpha > 0.42 || alpha < -0.3) cl *= 0.55; // stalled
      const cd = ph.cd0 * (1 + 1.6 * weak) + ph.cda * alpha * alpha;
      const q = (0.5 * RHO * s * s * AREA) / ph.mass;
      let lx = n[0] + sinA * ux, ly = n[1] + sinA * uy, lz = n[2] + sinA * uz;
      const ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
      if (ll > 1e-5) { lx /= ll; ly /= ll; lz /= ll; ax += q * cl * lx; ay += q * cl * ly; az += q * cl * lz; }
      ax -= q * cd * ux; ay -= q * cd * uy; az -= q * cd * uz;
      // Turn (rolls right at high speed) and fade (rolls left as it slows): the tilted lift bends the path.
      const hf = Math.sqrt(ux * ux + uz * uz);
      if (hf > 0.3 && spin > 8 && t - lastGroundT > 0.1) {
        const sN = s / vcruise;
        const rate = K_TURN * -ph.turn * clamp((sN - 0.8) / 0.4, 0, 1.3) - K_FADE * ph.fade * (1 + 2 * weak) * clamp((1.02 - sN) / 0.5, 0, 1);
        n = rotate(n, ux / hf, 0, uz / hf, rate * DT);
      }
    }
    vx += ax * DT; vy += ay * DT; vz += az * DT;
    px += vx * DT; py += vy * DT; pz += vz * DT;
    spin *= 1 - 0.035 * DT;

    const h = world.heightAt(px, pz);
    if (py - h > maxH) maxH = py - h;

    // --- Water ---
    if (py < wl && h < wl - 0.05) {
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (waterSkips < 2 && sp > 11 && Math.abs(n[1]) > 0.9 && vy < 0 && -vy / sp < 0.3) {
        vy = -vy * 0.5; vx *= 0.8; vz *= 0.8; py = wl + 0.01; waterSkips++;
        ev('waterskip', sp);
      } else { py = wl; outcome = 'water'; ev('splash', sp); break; }
    }

    // --- Ground ---
    if (py <= h + 0.03) {
      world.normalAt(px, pz, N);
      py = h + 0.03;
      const vn = vx * N[0] + vy * N[1] + vz * N[2];
      const ndn = n[0] * N[0] + n[1] * N[1] + n[2] * N[2];
      const edge = 1 - Math.abs(ndn);
      const mu = 0.55 - 0.47 * edge;
      if (vn < 0) {
        const impact = -vn;
        const e = impact > 1.2 ? 0.2 + 0.25 * edge : 0;
        vx -= (1 + e) * vn * N[0]; vy -= (1 + e) * vn * N[1]; vz -= (1 + e) * vn * N[2];
        const vn2 = vx * N[0] + vy * N[1] + vz * N[2];
        const tx = vx - vn2 * N[0], ty = vy - vn2 * N[1], tz = vz - vn2 * N[2];
        const vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
        if (vt > 1e-6) {
          const k = Math.max(0, 1 - (mu * (1 + e) * impact) / vt);
          vx = vn2 * N[0] + tx * k; vy = vn2 * N[1] + ty * k; vz = vn2 * N[2] + tz * k;
        }
        if (impact > 1.2) {
          ev('ground', impact);
          if (!hit && impact > 2.5) skips++;
          const b = 0.3 * (1 - edge) + 0.04, sg = ndn < 0 ? -1 : 1;
          n = norm3([n[0] + (sg * N[0] - n[0]) * b, n[1] + (sg * N[1] - n[1]) * b, n[2] + (sg * N[2] - n[2]) * b]);
          wobble(0.12);
          spin *= 0.8;
        }
      }
      lastGroundT = t;
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      // Lying discs settle flat; rollers stay up while they have speed.
      const rate = (1 - edge) * 8 + (sp < 4 ? 2.5 : 0.25);
      const sg = ndn < 0 ? -1 : 1, b = Math.min(1, rate * DT);
      n = norm3([n[0] + (sg * N[0] - n[0]) * b, n[1] + (sg * N[1] - n[1]) * b, n[2] + (sg * N[2] - n[2]) * b]);
      if (edge > 0.45 && sp > 2) rollTime += DT;
      spin *= 1 - 1.5 * DT;
      if (sp < 0.2 && mu * N[1] > Math.sqrt(1 - N[1] * N[1])) break; // at rest
    }

    // --- Trees and rocks ---
    const cx = Math.floor((px + WORLD_R) / HASH_CELL), cz = Math.floor((pz + WORLD_R) / HASH_CELL);
    for (let oz = -1; oz <= 1; oz++) {
      const zz = cz + oz; if (zz < 0 || zz >= HASH_N) continue;
      for (let ox = -1; ox <= 1; ox++) {
        const xx = cx + ox; if (xx < 0 || xx >= HASH_N) continue;
        const ci = zz * HASH_N + xx;
        const arr = world.cells[ci];
        if (arr) for (let a = 0; a < arr.length; a++) {
          const ti = arr[a], sc = world.ts[ti], tm = TREE_MODELS[world.tt[ti]][world.tv[ti]];
          const dx = px - world.tx[ti], dz = pz - world.tz[ti], d2 = dx * dx + dz * dz;
          const reach = tm.radius * sc + 0.3;
          if (d2 > reach * reach) continue;
          const base = world.ty[ti], hy = py - base;
          if (hy < -0.5 || hy > tm.height * sc + 0.3) continue;
          const tr = tm.trunkR * sc + DISC_R;
          if (d2 < tr * tr && hy < tm.trunkH * sc) {
            const d = Math.sqrt(d2) || 1e-4, nxh = dx / d, nzh = dz / d;
            px = world.tx[ti] + nxh * tr; pz = world.tz[ti] + nzh * tr;
            const vn = vx * nxh + vz * nzh;
            if (vn < 0) {
              vx -= 1.45 * vn * nxh; vz -= 1.45 * vn * nzh;
              vx *= 0.9; vy *= 0.9; vz *= 0.9;
              wobble(0.5); spin *= 0.7;
              ev('trunk', -vn);
              if (!hit && -vn > 2) ricochets++;
            }
            continue;
          }
          // Branches and leaves are tested in the tree's own space, the same shapes that are drawn.
          const tc = world.tcos[ti], tsn = world.tsin[ti];
          const lx = (dx * tc - dz * tsn) / sc, lz = (dx * tsn + dz * tc) / sc, ly = hy / sc;
          let bounced = false;
          for (let bi = 0; bi < tm.branches.length; bi++) {
            const br = tm.branches[bi], rr = br[6] + DISC_R / sc;
            if (segDist2(lx, ly, lz, br[0], br[1], br[2], br[3], br[4], br[5], cp) >= rr * rr) continue;
            let nlx = lx - cp[0], nly = ly - cp[1], nlz = lz - cp[2];
            const nl = Math.hypot(nlx, nly, nlz) || 1e-4; nlx /= nl; nly /= nl; nlz /= nl;
            const nx = nlx * tc + nlz * tsn, nz = -nlx * tsn + nlz * tc, ny = nly;
            const push = (rr - nl) * sc; px += nx * push; py += ny * push; pz += nz * push;
            const vn = vx * nx + vy * ny + vz * nz;
            if (vn < 0) {
              vx -= 1.4 * vn * nx; vy -= 1.4 * vn * ny; vz -= 1.4 * vn * nz;
              vx *= 0.88; vy *= 0.88; vz *= 0.88;
              wobble(0.5); spin *= 0.7;
              ev('trunk', -vn);
              if (!hit && -vn > 2) ricochets++;
            }
            bounced = true; break;
          }
          if (bounced) continue;
          for (let li = 0; li < tm.leaves.length; li++) {
            const l = tm.leaves[li], ex = lx - l.x, ez = lz - l.z;
            if (l.k === 'cone') {
              const u = (ly - l.y) / l.ry; if (u < 0 || u > 1) continue;
              const rad = l.rx * (1 - u); if (ex * ex + ez * ez >= rad * rad) continue;
            } else {
              const ey = (ly - l.y) / l.ry; if ((ex * ex + ez * ez) / (l.rx * l.rx) + ey * ey >= 1) continue;
            }
            // Inside foliage: leaf drag, and now and then a twig knocks the disc about.
            const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
            const f = 1 - 0.5 * DT; vx *= f; vy *= f; vz *= f;
            if (rng() < (sp * DT) / tm.mfp) {
              const k = 0.5 + 0.3 * rng(), j = sp * k * 0.3;
              vx = vx * k + (rng() - 0.5) * 2 * j; vy = vy * k + (rng() - 0.5) * 2 * j; vz = vz * k + (rng() - 0.5) * 2 * j;
              wobble(0.6); spin *= 0.7; branches++;
              ev('branch', sp);
              const sp2 = Math.sqrt(vx * vx + vy * vy + vz * vz);
              if (sp2 < 3 && py - h > 2.5 && rng() < 0.5) { outcome = 'stuck'; ev('stuck', sp2); break sim; }
            }
            break;
          }
        }
        const rarr = world.rcells[ci];
        if (rarr) for (let a = 0; a < rarr.length; a++) {
          const ri = rarr[a], rr = world.rr[ri] + DISC_R;
          const dx = px - world.rx[ri], dy = py - world.ry[ri], dz = pz - world.rz[ri];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 1e-4, nx = dx / d, ny = dy / d, nz = dz / d;
            px = world.rx[ri] + nx * rr; py = world.ry[ri] + ny * rr; pz = world.rz[ri] + nz * rr;
            const vn = vx * nx + vy * ny + vz * nz;
            if (vn < 0) {
              vx -= 1.5 * vn * nx; vy -= 1.5 * vn * ny; vz -= 1.5 * vn * nz;
              vx *= 0.92; vy *= 0.92; vz *= 0.92;
              wobble(0.4); spin *= 0.75;
              if (-vn > 1) ev('rock', -vn);
              if (!hit && -vn > 2) ricochets++;
            }
          }
        }
      }
    }

    // --- Small animals ---
    for (let i = 0; i < near.length; i++) {
      const c = near[i]; if (!c) continue;
      const dx = px - c.x, dz = pz - c.z, reach = c.r + 1.5;
      if (dx * dx + dz * dz > reach * reach) continue;
      world.critterPos(c, crit.T0 + t, cq);
      const ex = px - cq[0], ey = py - cq[1], ez = pz - cq[2], hr = CRITTERS[c.k].hit;
      if (ex * ex + ey * ey + ez * ez < hr * hr) { critHits.push(c.id); near[i] = null; ev('critter', Math.sqrt(vx * vx + vy * vy + vz * vz), c.id); }
    }

    // --- Baskets ---
    const bk = world.baskets;
    if (bk) for (let i = 0; i < bk.length; i++) {
      const b = bk[i], dx = px - b.x, dz = pz - b.z, d2 = dx * dx + dz * dz, hy = py - b.y;
      if (d2 < 0.72 * 0.72 && hy > 0.5 && hy < 1.65) { outcome = 'basket'; px = b.x; pz = b.z; py = b.y + 0.75; ev('basket', Math.sqrt(vx * vx + vy * vy + vz * vz)); break sim; }
    }

    // --- Dome ---
    const dd = Math.sqrt(px * px + py * py + pz * pz);
    if (dd > WORLD_R - 0.3) {
      const nx = -px / dd, ny = -py / dd, nz = -pz / dd, k = (WORLD_R - 0.3) / dd;
      px *= k; py *= k; pz *= k;
      const vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) {
        vx -= 1.85 * vn * nx; vy -= 1.85 * vn * ny; vz -= 1.85 * vn * nz;
        ev('dome', -vn);
        if (!hit) domeHits++;
      }
    }

    // --- Deer ---
    for (let i = 0; i < deer.length; i++) {
      const d = deer[i], p = dpre[i];
      const dx = px - d.x, dz = pz - d.z, hd2 = dx * dx + dz * dz;
      if (hd2 > 400) continue;
      const ly = py - p.y;
      const dist = Math.sqrt(hd2 + (ly - 1.5) * (ly - 1.5));
      if (dist < closest[i]) closest[i] = dist;
      if (hit || hd2 > 10) continue;
      const lx = dx * p.c - dz * p.s, lz = dx * p.s + dz * p.c;
      const zone = deerZone(lx, ly, lz, d.buck, cp);
      if (!zone) continue;
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const fatal = !!ZONES[zone].vital && sp >= DEER.fatalSpeed;
      hit = {
        deerId: d.id, zone, speed: +sp.toFixed(1), fatal, t: +t.toFixed(3),
        dist: +Math.hypot(px - sx0, pz - sz0).toFixed(1),
        dir: [+(vx / (sp || 1)).toFixed(2), +(vz / (sp || 1)).toFixed(2)],
        ricochets, skips, domeHits, waterSkips, branches,
        roller: t - lastGroundT < 0.3 && rollTime > 0.3,
      };
      // Bounce off (normal from the zone's closest point, back in world space).
      let nlx = lx - cp[0], nly = ly - cp[1], nlz = lz - cp[2];
      const nl = Math.hypot(nlx, nly, nlz) || 1; nlx /= nl; nly /= nl; nlz /= nl;
      const nx = nlx * p.c + nlz * p.s, nz = -nlx * p.s + nlz * p.c, ny = nly;
      const vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) { vx -= 1.3 * vn * nx; vy -= 1.3 * vn * ny; vz -= 1.3 * vn * nz; }
      vx *= 0.6; vy *= 0.6; vz *= 0.6;
      wobble(0.7);
      ev('deer', sp);
    }

    step++; t += DT;
  }
  sample();
  const scared = [];
  for (let i = 0; i < deer.length; i++) if (closest[i] < 7 && !(hit && hit.deerId === deer[i].id)) scared.push(deer[i].id);
  return {
    samples, events, dur: +t.toFixed(3), outcome, hit, scared, closest, critHits,
    end: { x: px, y: py, z: pz },
    stats: { dist: Math.hypot(px - sx0, pz - sz0), maxH, ricochets, skips, domeHits, waterSkips, branches },
  };
}

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= l; v[1] /= l; v[2] /= l;
  return v;
}
