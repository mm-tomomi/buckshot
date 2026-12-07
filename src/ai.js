// CPU hunters. They get a fuzzy sense of where the nearest deer is, try a handful of
// throws in their head, and then throw the best one with some human-like error.
import { simulateThrow, makeThrow } from './sim.js';
import { DISCS, ZONES } from './data.js';
import { gauss } from './util.js';

export function chooseCpuThrow(world, state, player, rng) {
  const deer = state.deer.filter((d) => d.alive);
  let target = null, best = 1e9;
  for (const d of deer) {
    const dist = Math.hypot(d.x - player.x, d.z - player.z);
    if (dist < best) { best = dist; target = d; }
  }
  if (!target) return { yaw: rng() * 6.28, pitch: 0.15, power: 0.9, bank: 0, crouch: 0, lean: 0, disc: 0 };
  const dist = best;
  const bearing = Math.atan2(-(target.x - player.x), -(target.z - player.z));
  const bag = player.bag.map((id) => DISCS[id]);
  const far = bag.reduce((bi, d, i) => (d.speed > bag[bi].speed ? i : bi), 0);
  const slow = bag.reduce((bi, d, i) => (d.speed < bag[bi].speed ? i : bi), 0);
  const mid = bag.findIndex((d) => d.speed >= 4 && d.speed <= 7);
  const cands = [];

  if (dist > 75) {
    // Travel shot: a vague idea of the direction, improving as they close in.
    const fuzz = dist > 300 ? 0.4 : dist > 160 ? 0.22 : 0.1;
    const guess = bearing + gauss(rng) * fuzz;
    for (let i = 0; i < 6; i++) {
      cands.push({ yaw: guess + (rng() - 0.5) * 0.3, pitch: 0.1 + rng() * 0.12, power: 0.85 + rng() * 0.15, bank: (rng() - 0.5) * 0.3, crouch: 0, lean: 0, disc: far });
    }
  } else {
    const disc = dist > 60 ? far : dist > 28 ? (mid >= 0 ? mid : far) : slow;
    const vmaxish = 17 + bag[disc].speed * 1.3;
    const need = Math.min(1, Math.max(0.25, (dist / (vmaxish * 2.6))));
    for (let i = 0; i < 48; i++) {
      cands.push({
        yaw: bearing + (rng() - 0.5) * 0.24, pitch: 0.02 + rng() * 0.22,
        power: Math.min(1, Math.max(0.2, need + (rng() - 0.3) * 0.5)),
        bank: (rng() - 0.5) * 0.4, crouch: rng() < 0.2 ? rng() * 0.6 : 0, lean: 0, disc,
      });
    }
  }

  let pick = cands[0], pickScore = -1e9;
  const ti = deer.indexOf(target);
  for (const c of cands) {
    const th = makeThrow(world, player, c, bag[c.disc], state.wind, (rng() * 1e9) | 0);
    const r = simulateThrow(world, deer, th);
    let score;
    if (r.hit) score = 5000 + ZONES[r.hit.zone].pts + (r.hit.fatal ? 300 : 0);
    else if (dist > 75) score = -Math.abs(Math.hypot(r.end.x - target.x, r.end.z - target.z) - 35) - (r.closest[ti] < 8 ? 300 : 0);
    else score = -r.closest[ti] * 20 - Math.hypot(r.end.x - target.x, r.end.z - target.z);
    if (r.outcome !== 'land') score -= 400;
    if (score > pickScore) { pickScore = score; pick = c; }
  }
  // Execution error.
  return { ...pick, yaw: pick.yaw + gauss(rng) * 0.012, pitch: pick.pitch + gauss(rng) * 0.008, power: Math.min(1, Math.max(0.1, pick.power + gauss(rng) * 0.02)) };
}
