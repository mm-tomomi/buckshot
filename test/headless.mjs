// Plays whole CPU-only games with no browser, to check the rules engine end to end.
import { Game } from '../src/game.js';
import { THEME_IDS } from '../src/data.js';

function play(theme, holes, nPlayers, seed) {
  return new Promise((resolve) => {
    const queue = [];
    const log = { throws: 0, hits: 0, fatal: 0, water: 0, stuck: 0, cycles: 0, zones: {}, maxEv: 0, maxSamples: 0 };
    const game = new Game({
      settings: { seed, theme, holes },
      players: Array.from({ length: nPlayers }, (_, i) => ({ id: 'c' + i, name: 'CPU ' + i, cpu: true, callLvl: i % 2, baitLvl: i % 3 === 0 ? 1 : 0 })),
      delay: (ms, fn) => queue.push(fn),
      emit: (m) => {
        if (m.t === 'throw') {
          log.throws++; log.maxSamples = Math.max(log.maxSamples, JSON.stringify(m).length);
          if (m.res.hit) { log.hits++; if (m.res.hit.fatal) log.fatal++; log.zones[m.res.hit.zone] = (log.zones[m.res.hit.zone] || 0) + 1; }
          if (m.res.outcome === 'water') log.water++;
          if (m.res.outcome === 'stuck') log.stuck++;
        }
        if (m.t === 'cycle') log.cycles++;
        if (m.t === 'holeEnd') queue.push(() => game.action('c0', { t: 'next', host: true }));
        if (m.t === 'gameEnd') resolve({ log, totals: m.state.players.map((p) => `${p.total}(${p.holes.join(',')})`), trees: game.world.treeCount, deer: m.state.deer.length });
      },
    });
    game.start();
    let guard = 0;
    while (queue.length && guard++ < 100000) queue.shift()();
    if (guard >= 100000) resolve({ error: 'did not finish', log });
  });
}

const t0 = Date.now();
for (const [i, theme] of THEME_IDS.entries()) {
  const r = await play(theme, 3, 2 + (i % 5), 1234 + i * 77);
  console.log(theme, JSON.stringify(r));
}
console.log('ms', Date.now() - t0);
