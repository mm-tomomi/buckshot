// Mouse and keyboard controls.
//  - Move the mouse to look. Wheel changes disc.
//  - Hold left button and drag back to build power, then flick forward past where you
//    started (still holding) to throw. Power = how far you pulled x how fast you flicked.
//    The sideways angle of the drag sets the curve (hyzer / anhyzer).
//  - Hold right button: left/right leans, down crouches. Releasing locks the stance in.
import { clamp } from './util.js';

const PULL_MAX = 240, FLICK_REF = 1.2; // px, px per ms

export class Controls {
  constructor(canvas, prefs, cb) {
    this.canvas = canvas; this.prefs = prefs; this.cb = cb;
    this.enabled = false; // true only on your own turn
    this.aim = { yaw: 0, pitch: 0.08, crouch: 0, lean: 0, pull: 0, disc: 0 };
    this.bagSize = 4;
    this.charging = false; this.stance = false;
    this.pull = 0; this.side = 0; this.maxPull = 0; this.sideAtMax = 0; this.hist = [];

    canvas.addEventListener('click', () => { if (this.active && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => this.down(e));
    window.addEventListener('mouseup', (e) => this.up(e));
    window.addEventListener('mousemove', (e) => this.move(e));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.enabled || this.charging) return;
      this.aim.disc = (this.aim.disc + (e.deltaY > 0 ? 1 : -1) + this.bagSize) % this.bagSize;
      cb.onDisc && cb.onDisc(this.aim.disc);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.repeat) return;
      if (e.code === 'Tab') { e.preventDefault(); cb.onScores && cb.onScores(true); return; }
      if (!this.enabled) return;
      if (e.code === 'Space') { e.preventDefault(); cb.onSense && cb.onSense(); }
      else if (e.code === 'KeyQ') cb.onTool && cb.onTool('call');
      else if (e.code === 'KeyE') cb.onTool && cb.onTool('bait');
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Tab') cb.onScores && cb.onScores(false); });
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  setActive(on) { this.active = on; if (!on && this.locked) document.exitPointerLock(); }
  cancel() { this.charging = false; this.aim.pull = 0; this.cb.onPower && this.cb.onPower(0, false); }

  // The aim wanders left and right while winding up. How much depends on the disc (cb.sway).
  sway(now) {
    const amp = this.cb.sway ? this.cb.sway() : 0, t = (now - this.t0) / 1000, p = this.ph;
    return amp * (0.55 * Math.sin(t * 5.3 + p[0]) + 0.3 * Math.sin(t * 11.7 + p[1]) + 0.15 * Math.sin(t * 23 + p[2]));
  }
  // Called every frame so the power bar keeps moving while the mouse is still.
  tick() {
    if (!this.charging) return;
    this.cb.onPower && this.cb.onPower(clamp(this.maxPull / PULL_MAX, 0, 1), true, clamp(this.ang + this.sway(performance.now()), -1, 1));
  }

  down(e) {
    if (!this.active) return;
    if (!this.locked) return; // first click just grabs the mouse
    if (!this.enabled) return;
    if (e.button === 0 && !this.stance) {
      this.charging = true; this.pull = 0; this.side = 0; this.maxPull = 0; this.sideAtMax = 0; this.hist = [];
      this.t0 = performance.now(); this.ph = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28]; this.ang = 0;
    } else if (e.button === 2 && !this.charging) this.stance = true;
  }
  up(e) {
    if (e.button === 0 && this.charging) this.cancel();
    if (e.button === 2) this.stance = false;
  }
  move(e) {
    if (!this.active || !this.locked) return;
    const mx = e.movementX || 0, my = e.movementY || 0, a = this.aim;
    if (this.charging && this.enabled) {
      this.pull = Math.max(-60, this.pull + my); this.side += mx;
      const now = performance.now();
      this.hist.push([now, this.pull, this.side]);
      if (this.hist.length > 40) this.hist.shift();
      if (this.pull > this.maxPull) { this.maxPull = this.pull; this.sideAtMax = this.side; }
      a.pull = clamp(Math.max(this.pull, 0) / PULL_MAX, 0, 1);
      // Live stroke angle for the HUD: while pulling it mirrors the pull line, while flicking it is the flick line.
      const fwd = this.pull < this.maxPull - 12;
      const ang = fwd ? Math.atan2(this.side - this.sideAtMax, this.maxPull - this.pull) : Math.atan2(-this.side, Math.max(this.pull, 20));
      this.ang = clamp(ang / 0.5, -1, 1);
      this.tick();
      if (this.maxPull > 30 && this.pull <= 0) this.release(now);
      return;
    }
    if (this.stance && this.enabled) {
      a.lean = clamp(a.lean + mx / 260, -1, 1);
      a.crouch = clamp(a.crouch + my / 260, 0, 1);
      return;
    }
    const k = 0.0022 * this.prefs.sens;
    a.yaw -= mx * k;
    a.pitch = clamp(a.pitch - my * k, -1.0, 1.2);
  }
  release(now) {
    // Flick speed over the last ~70 ms of the forward motion.
    let ref = this.hist[0];
    for (let i = this.hist.length - 1; i >= 0; i--) { ref = this.hist[i]; if (now - ref[0] >= 70) break; }
    const dtm = Math.max(8, now - ref[0]);
    const v = (ref[1] - this.pull) / dtm;
    const flick = clamp(v / FLICK_REF, 0.12, 1), pullF = clamp(this.maxPull / PULL_MAX, 0, 1);
    const power = pullF * (0.6 + 0.4 * flick);
    // Curve from the angle of the forward stroke: bottom-left to top-right banks right.
    const angFlick = Math.atan2(this.side - this.sideAtMax, this.maxPull);
    const bank = clamp(angFlick / 0.5 + this.sway(now), -1, 1);
    const a = this.aim;
    const out = { yaw: a.yaw, pitch: a.pitch, power, bank, crouch: a.crouch, lean: a.lean, disc: a.disc };
    this.charging = false; a.pull = 0;
    this.cb.onPower && this.cb.onPower(0, false);
    this.cb.onThrow && this.cb.onThrow(out);
  }
}
