// Host-authoritative game rules: holes, turns, throws, deer movement, wind and scoring.
// No rendering or networking in here. The host feeds it actions and broadcasts what it emits.
import { generateWorld } from './world.js';
import { simulateThrow, makeThrow, SAMPLE_DT } from './sim.js';
import { chooseCpuThrow } from './ai.js';
import { DISCS, SENSE_LEVELS, TOOLS, ZONES, BONUS, throwPoints, WORLD_R, MAX_THROWS, FINAL_TURNS, WATER_PENALTY, STARTER_BAG, BASKET_POINTS, CRITTERS, RICOCHET_PITY } from './data.js';
import { mulberry32, hashInt, clamp, gauss } from './util.js';

export class Game {
  // players: [{ id, name, color, cpu, bag, senseLvl, callLvl, baitLvl }]
  constructor({ settings, players, emit, delay }) {
    this.emit = emit;
    this.delay = delay || ((ms, fn) => setTimeout(fn, ms));
    this.rng = mulberry32(settings.seed ^ 0x5bd1e995);
    this.world = null;
    this.turnPos = -1;
    this.token = 0;
    this.s = {
      phase: 'init', settings, hole: -1, holeSeed: 0, cycle: 0, turn: null, order: [],
      deer: [], wind: { dir: 0, speed: 0 }, lures: [], firstHit: null, critGone: [], ct: 0,
      players: players.map((p) => ({
        id: p.id, name: p.name, color: p.color, cpu: !!p.cpu,
        bag: (p.bag && p.bag.length ? p.bag : STARTER_BAG).filter((id) => DISCS[id]),
        senseLvl: clamp(p.senseLvl | 0, 0, SENSE_LEVELS.length - 1),
        callLvl: clamp(p.callLvl | 0, 0, 2),
        total: 0, holes: [], extra: 0, x: 0, z: 0, throws: 0, done: false, hit: null, basket: null, finalTurns: null,
        senseLeft: 0, callLeft: 0, baitLeft: clamp(p.baits | 0, 0, TOOLS.bait.max), // bait is used up, not refilled each hole
      })),
    };
  }
  player(id) { return this.s.players.find((p) => p.id === id); }
  // Animal clock: seconds since the hole started.
  ct() { return (Date.now() - this.ct0) / 1000; }
  snap() { this.s.ct = +this.ct().toFixed(2); return JSON.parse(JSON.stringify(this.s)); }
  start() { this.startHole(0); }

  startHole(i) {
    const s = this.s, rng = this.rng;
    s.hole = i;
    s.holeSeed = hashInt(s.settings.seed, i + 1);
    s.critGone = []; this.ct0 = Date.now();
    this.world = generateWorld(s.holeSeed, s.settings.theme);
    const ids = s.players.map((p) => p.id);
    if (i === 0) s.order = ids;
    else {
      // The leader throws first.
      const prev = s.order.slice();
      s.order = ids.sort((a, b) => this.player(b).total - this.player(a).total || prev.indexOf(a) - prev.indexOf(b));
    }
    const n = s.players.length;
    s.players.forEach((p, k) => {
      const a = (k / n) * Math.PI * 2;
      p.x = Math.cos(a) * 3; p.z = Math.sin(a) * 3;
      p.throws = 0; p.done = false; p.hit = null; p.basket = null; p.finalTurns = null; p.extra = 0;
      p.senseLeft = SENSE_LEVELS[p.senseLvl].uses;
      p.callLeft = TOOLS.call.levels[p.callLvl].uses;
    });
    // Deer: three to five per player. The circle is cut into one slice per deer so every
    // direction has some, and near, middle and far distances alternate around it.
    const count = 3 * n + Math.floor(rng() * (2 * n + 1));
    s.deer = [];
    const a0 = rng() * Math.PI * 2, shift = Math.floor(rng() * 3), bands = [[110, 220], [220, 400], [400, 650]];
    for (let d = 0; d < count; d++) {
      let x = 0, z = 0;
      const [lo, hi] = bands[(d + shift) % 3];
      for (let tries = 0; tries < 60; tries++) {
        const dist = lo + rng() * (hi - lo);
        const a = a0 + ((d + 0.15 + 0.7 * rng()) / count) * Math.PI * 2;
        x = Math.cos(a) * dist; z = Math.sin(a) * dist;
        if (this.world.isLand(x, z, 0.6) && s.deer.every((o) => Math.hypot(o.x - x, o.z - z) > 50)) break;
      }
      const l = this.world.nearestLand(x, z);
      s.deer.push({ id: d, x: l.x, z: l.z, yaw: rng() * 6.28, buck: rng() < 0.5, alive: true, wounded: false, scared: null });
    }
    s.wind = { dir: rng() * Math.PI * 2, speed: +(rng() * 7).toFixed(1) };
    s.cycle = 0; s.lures = []; s.firstHit = null; s.turn = null; s.phase = 'intro';
    this.turnPos = -1;
    this.emit({ t: 'hole', state: this.snap() });
    const tk = ++this.token;
    this.delay(3500, () => tk === this.token && this.advance());
  }

  beginTurn(pos) {
    const s = this.s;
    this.turnPos = pos;
    s.turn = s.order[pos];
    s.phase = 'turn';
    this.emit({ t: 'state', state: this.snap() });
    const p = this.player(s.turn);
    if (p.cpu) this.cpuTurn(p);
  }

  cpuTurn(p) {
    const tk = ++this.token;
    this.delay(900, () => {
      if (tk !== this.token || this.s.turn !== p.id || this.s.phase !== 'turn') return;
      const aim = chooseCpuThrow(this.world, this.s, p, this.rng);
      this.emit({ t: 'aim', pid: p.id, a: { yaw: aim.yaw, pitch: aim.pitch, crouch: aim.crouch, lean: 0, disc: aim.disc, pull: 0.8 } });
      this.delay(1100, () => tk === this.token && this.doThrow(p, aim));
    });
  }

  // Actions from players (already attributed to a player id by the host).
  action(pid, a) {
    const s = this.s, p = this.player(pid);
    if (!p || !a) return;
    if (a.t === 'next') { if (a.host) this.next(); return; }
    if (s.phase !== 'turn' || s.turn !== pid) return;
    if (a.t === 'aim') this.emit({ t: 'aim', pid, a: a.a }, pid);
    else if (a.t === 'throw') this.doThrow(p, a.a || {});
    else if (a.t === 'sense' && p.senseLeft > 0) {
      p.senseLeft--;
      this.emit({ t: 'sense', pid, range: SENSE_LEVELS[p.senseLvl].range, state: this.snap() });
    } else if (a.t === 'tool' && (a.kind === 'call' || a.kind === 'bait') && p[a.kind + 'Left'] > 0) {
      p[a.kind + 'Left']--;
      s.lures.push({ kind: a.kind, x: p.x, z: p.z, pid });
      this.emit({ t: 'tool', pid, kind: a.kind, x: p.x, z: p.z, state: this.snap() });
    }
  }

  doThrow(p, a) {
    const s = this.s;
    if (s.phase !== 'turn' || s.turn !== p.id) return;
    const num = (v, d) => (Number.isFinite(+v) ? +v : d);
    const aim = {
      yaw: num(a.yaw, 0), pitch: num(a.pitch, 0.1), power: clamp(num(a.power, 0.5), 0.05, 1),
      bank: clamp(num(a.bank, 0), -1, 1), crouch: clamp(num(a.crouch, 0), 0, 1), lean: clamp(num(a.lean, 0), -1, 1),
    };
    const di = clamp(num(a.disc, 0) | 0, 0, p.bag.length - 1);
    const disc = DISCS[p.bag[di]];
    const alive = s.deer.filter((d) => d.alive);
    const th = makeThrow(this.world, p, aim, disc, s.wind, (this.rng() * 2 ** 31) | 0);
    const T0 = this.ct();
    const r = simulateThrow(this.world, alive, th, { T0, gone: s.critGone });

    p.throws++;
    const res = { pid: p.id, disc: disc.id, outcome: r.outcome, penalty: 0, dist: Math.round(r.stats.dist), throws: 0, hit: null, ct: +T0.toFixed(3), critters: [], rico: null };
    for (const id of r.critHits) {
      const k = this.world.critters[id].k, pts = CRITTERS[k].pts;
      s.critGone.push(id); p.total += pts; p.extra += pts; res.critters.push({ k, pts });
    }
    if (!r.hit && r.outcome !== 'basket' && r.stats.ricochets >= 2) {
      const n = Math.min(5, r.stats.ricochets), pts = n * RICOCHET_PITY;
      p.total += pts; p.extra += pts; res.rico = { n, pts };
    }
    if (r.outcome === 'water' || r.outcome === 'stuck') {
      p.throws += WATER_PENALTY; res.penalty = WATER_PENALTY;
      const l = this.world.nearestLand(r.end.x, r.end.z);
      p.x = l.x; p.z = l.z;
    } else {
      const l = this.world.nearestLand(r.end.x, r.end.z);
      p.x = l.x; p.z = l.z;
    }
    for (const id of r.scared) { const d = s.deer.find((o) => o.id === id); if (d) d.scared = { x: r.end.x, z: r.end.z }; }

    if (r.hit) {
      const d = s.deer.find((o) => o.id === r.hit.deerId);
      const h = r.hit, bonuses = [];
      const first = s.firstHit === null;
      if (h.fatal) { d.alive = false; bonuses.push(['Fatal', BONUS.fatal]); } else { d.wounded = true; d.scared = { x: th.x, z: th.z }; }
      if (first) bonuses.push(['First blood', BONUS.firstBlood]);
      if (p.throws === 1) bonuses.push(['Hole in one', BONUS.ace]);
      if (h.ricochets) bonuses.push([h.ricochets > 1 ? `Ricochet x${Math.min(3, h.ricochets)}` : 'Ricochet', BONUS.ricochet * Math.min(3, h.ricochets)]);
      if (h.domeHits) bonuses.push(['Dome bank shot', BONUS.dome]);
      if (h.skips) bonuses.push(['Skip shot', BONUS.skip]);
      if (h.waterSkips) bonuses.push(['Skipped off the water', BONUS.waterSkip]);
      if (h.roller) bonuses.push(['Roller', BONUS.roller]);
      if (h.dist >= 60) bonuses.push(['Long shot', BONUS.longShot]);
      const tp = throwPoints(p.throws), zp = ZONES[h.zone].pts, spd = Math.min(300, Math.round(h.speed * 10));
      const points = tp + zp + spd + bonuses.reduce((sum, b) => sum + b[1], 0);
      p.hit = { zone: h.zone, speed: h.speed, fatal: h.fatal, points, throws: p.throws, deerId: d.id };
      p.total += points; p.done = true;
      res.hit = { ...h, points, throwPts: tp, zonePts: zp, speedPts: spd, bonuses, first };
      if (first) {
        s.firstHit = p.id;
        for (const o of s.players) if (!o.done) o.finalTurns = FINAL_TURNS;
      }
    } else if (r.outcome === 'basket') {
      p.basket = { points: BASKET_POINTS, throws: p.throws };
      p.total += BASKET_POINTS; p.done = true; res.points = BASKET_POINTS;
    } else {
      if (p.finalTurns !== null) { p.finalTurns--; if (p.finalTurns <= 0) p.done = true; }
      if (p.throws >= MAX_THROWS) p.done = true;
    }
    res.throws = p.throws;
    s.phase = 'flight';
    this.emit({ t: 'throw', pid: p.id, traj: { dt: SAMPLE_DT, samples: r.samples }, events: r.events, dur: r.dur, res, state: this.snap() });
    const tk = ++this.token;
    const extra = r.hit ? (r.hit.fatal ? 5200 : 3800) : 2300;
    this.delay(r.dur * 1000 + extra, () => tk === this.token && this.advance());
  }

  advance() {
    const s = this.s;
    if (s.players.every((p) => p.done)) return this.endHole();
    let i = this.turnPos + 1;
    while (i < s.order.length && this.player(s.order[i]).done) i++;
    if (i < s.order.length) return this.beginTurn(i);
    // Everyone has thrown: the deer and the wind get their move.
    const first = s.cycle === 0 && this.turnPos === -1;
    const go = () => {
      let k = 0;
      while (this.player(s.order[k]).done) k++;
      this.beginTurn(k);
    };
    if (first) return go();
    this.endCycle(go);
  }

  endCycle(next) {
    const s = this.s, rng = this.rng, w = this.world;
    const moved = [];
    const ok = (x, z) => w.isLand(x, z, 0.5) && x * x + z * z < (WORLD_R - 60) ** 2;
    const upwind = s.wind.dir + Math.PI; // deer drift into the wind
    for (const d of s.deer) {
      if (!d.alive) continue;
      const from = { x: d.x, z: d.z };
      let tx = d.x, tz = d.z, why = 'wander';
      const bait = s.lures.find((l) => l.kind === 'bait' && Math.hypot(l.x - d.x, l.z - d.z) <= TOOLS.bait.range);
      const call = s.lures.find((l) => l.kind === 'call' && Math.hypot(l.x - d.x, l.z - d.z) <= TOOLS.call.range);
      for (let tries = 0; tries < 16; tries++) {
        if (bait) {
          const a = rng() * 6.28, r = 5 + rng() * 8 + tries * 3;
          tx = bait.x + Math.cos(a) * r; tz = bait.z + Math.sin(a) * r; why = 'bait';
        } else if (call) {
          const dist = Math.hypot(call.x - d.x, call.z - d.z);
          const stop = Math.min(dist, 35 + rng() * 35 + tries * 5);
          const a = Math.atan2(d.z - call.z, d.x - call.x) + (rng() - 0.5) * 0.5;
          tx = call.x + Math.cos(a) * stop; tz = call.z + Math.sin(a) * stop; why = 'call';
        } else if (d.scared) {
          const a = Math.atan2(d.z - d.scared.z, d.x - d.scared.x) + (rng() - 0.5) * (1.2 + tries * 0.3);
          const r = 60 + rng() * 50; // a spooked deer bolts, but never further than a throw
          tx = d.x + Math.cos(a) * r; tz = d.z + Math.sin(a) * r; why = 'scared';
        } else {
          const a = upwind + gauss(rng) * 1.3, r = 15 + rng() * 30;
          tx = d.x + Math.cos(a) * r; tz = d.z + Math.sin(a) * r;
        }
        if (ok(tx, tz)) break;
        if (tries === 15) { tx = d.x; tz = d.z; } // nowhere to go: stay put
      }
      d.yaw = Math.atan2(-(tz - d.z), tx - d.x);
      d.x = tx; d.z = tz; d.scared = null; d.wounded = false;
      moved.push({ id: d.id, fx: from.x, fz: from.z, tx, tz, why });
    }
    s.lures = [];
    if (rng() < 0.4) {
      s.wind.dir += (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 1.2);
      s.wind.speed = +clamp(s.wind.speed + (rng() - 0.5) * 5, 0, 9).toFixed(1);
    }
    s.cycle++;
    s.phase = 'cycle'; s.turn = null;
    this.emit({ t: 'cycle', moved, state: this.snap() });
    const tk = ++this.token;
    this.delay(3000, () => tk === this.token && next());
  }

  endHole() {
    const s = this.s;
    for (const p of s.players) p.holes[s.hole] = (p.hit ? p.hit.points : p.basket ? p.basket.points : 0) + p.extra;
    s.turn = null;
    const last = s.hole + 1 >= s.settings.holes;
    s.phase = last ? 'gameEnd' : 'holeEnd';
    ++this.token;
    if (last) {
      const ranking = s.players.slice().sort((a, b) => b.total - a.total).map((p) => p.id);
      this.emit({ t: 'gameEnd', ranking, state: this.snap() });
    } else this.emit({ t: 'holeEnd', state: this.snap() });
  }
  next() { if (this.s.phase === 'holeEnd') this.startHole(this.s.hole + 1); }

  // A human left: a CPU takes over their bag.
  dropPlayer(pid) {
    const p = this.player(pid);
    if (!p || p.cpu) return;
    p.cpu = true; p.name += ' (CPU)';
    this.emit({ t: 'state', state: this.snap() });
    if (this.s.phase === 'turn' && this.s.turn === pid) this.cpuTurn(p);
  }
}
