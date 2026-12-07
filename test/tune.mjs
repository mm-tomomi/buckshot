// Prints flight distances for each disc on flat open ground, to tune the physics.
import { simulateThrow, makeThrow } from '../src/sim.js';
import { DISCS } from '../src/data.js';

const flat = {
  waterLevel: -100, cells: [], rcells: [],
  heightAt: () => 0, normalAt: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; },
};
const wind = { dir: 0, speed: 0 };
for (const d of Object.values(DISCS)) {
  const row = [];
  for (const [power, pitch, bank] of [[1, 0.1, 0], [0.6, 0.12, 0], [1, 0.1, 0.5], [1, 0.1, -0.5], [1, 0.1, 1]]) {
    const th = makeThrow(flat, { x: 0, z: 0 }, { yaw: 0, pitch, power, bank }, d, wind, 1);
    const r = simulateThrow(flat, [], th);
    // forward is -z, right is +x
    row.push(`${(-r.end.z).toFixed(0)}m ${r.end.x >= 0 ? 'R' : 'L'}${Math.abs(r.end.x).toFixed(0)} h${r.stats.maxH.toFixed(0)} ${r.dur.toFixed(1)}s`);
  }
  console.log(d.name.padEnd(20), row.join(' | '));
}
