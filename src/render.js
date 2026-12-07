// three.js view: the low-poly course, deer, hunters, the disc in flight and the cameras.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD_R, DISCS } from './data.js';
import { TREE_MODELS } from './trees.js';
import { discArt, groundTexture, treeAtlas, rockTexture, waterTexture, furTexture, trackTexture } from './art.js';
import { CELL, GRID_N } from './world.js';
import { vnoise, lerp, clamp } from './util.js';
import { eyeHeight } from './sim.js';

const CHUNK = 250;
const critM = new THREE.Matrix4(), critE = new THREE.Euler(), critS = new THREE.Vector3(1, 1, 1), critQ = [0, 0, 0, 0];
const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpC = new THREE.Color();

function tex(cv, repeat) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
// Vertex-coloured part of a tree. half 0 uses the bark half of the atlas, 1 the leaf half.
function tint(geo, hex, half) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex), n = g.attributes.position.count, arr = new Float32Array(n * 3), uv = g.attributes.uv;
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
    const u = uv.getX(i); uv.setX(i, (half ? 0.53 : 0.02) + (u - Math.floor(u * 0.999)) * 0.44);
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
const Y = new THREE.Vector3(0, 1, 0);
function treeGeometry(typeIdx, variant, theme) {
  const m = TREE_MODELS[typeIdx][variant], type = m.type;
  const cactus = type === 'cactus';
  const trunkCol = type === 'birch' ? 0xe8e4d8 : cactus ? theme.cactus || 0x4f8a4a : theme.trunk;
  const leafCol = (theme.canopy[type] || [0x448844])[variant % 3];
  const snowy = theme.id === 'winter';
  const parts = [tint(new THREE.CylinderGeometry(m.trunkR * (cactus ? 0.95 : 0.55), m.trunkR * (cactus ? 1 : 1.15), m.trunkH, cactus ? 7 : 6, 1, !cactus).translate(0, m.trunkH / 2, 0), trunkCol, 0)];
  const q = new THREE.Quaternion(), d = new THREE.Vector3();
  for (const b of m.branches) {
    d.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    const len = d.length(); q.setFromUnitVectors(Y, d.normalize());
    const geo = new THREE.CylinderGeometry(b[6] * (cactus ? 1 : 0.6), b[6], len, cactus ? 6 : 4, 1, !cactus);
    geo.applyQuaternion(q); geo.translate((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
    parts.push(tint(geo, trunkCol, 0));
  }
  m.leaves.forEach((l, i) => {
    if (l.k === 'cone') {
      const top = snowy && i === m.leaves.length - 1;
      parts.push(tint(new THREE.ConeGeometry(l.rx * 1.06, l.ry, 7).rotateY(i).translate(l.x, l.y + l.ry / 2, l.z), top ? 0xf4f8fa : leafCol, 1));
    } else {
      parts.push(tint(new THREE.IcosahedronGeometry(1, 0).rotateY(i * 1.7).rotateX(i).scale(l.rx * 1.12, l.ry * 1.12, l.rx * 1.12).translate(l.x, l.y, l.z), leafCol, 1));
    }
  });
  return mergeGeometries(parts);
}

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
function paint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// Small animals, drawn larger than life so they can be seen. Forward is +x.
function critterGeo(k) {
  const B = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
  let p;
  if (k === 'squirrel') p = [B(0.5, 0.24, 0.22, 0, 0.05, 0, 0x8a5a2a), B(0.2, 0.2, 0.2, 0.32, 0.16, 0, 0x9a6a34), B(0.14, 0.5, 0.16, -0.3, 0.32, 0, 0xc07a3a), B(0.14, 0.14, 0.16, -0.38, 0.6, 0, 0xc07a3a)];
  else if (k === 'rabbit') p = [B(0.48, 0.32, 0.28, 0, 0.08, 0, 0xb8b0a0), B(0.24, 0.24, 0.22, 0.3, 0.26, 0, 0xc4bcae), B(0.07, 0.34, 0.06, 0.28, 0.54, 0.07, 0xc4bcae), B(0.07, 0.34, 0.06, 0.28, 0.54, -0.07, 0xc4bcae), B(0.14, 0.14, 0.14, -0.28, 0.14, 0, 0xffffff)];
  else p = [B(0.6, 0.2, 0.2, 0, 0, 0, 0x2f62d8), B(0.2, 0.18, 0.18, 0.36, 0.06, 0, 0x2f62d8), B(0.16, 0.06, 0.08, 0.52, 0.04, 0, 0xffb020), B(0.3, 0.04, 1.3, 0, 0.06, 0, 0x5a8af0), B(0.3, 0.04, 0.3, -0.4, 0.02, 0, 0x1f459a)];
  return mergeGeometries(p).scale(1.6, 1.6, 1.6);
}
const M = (hex) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
const MATS = { fur: new THREE.MeshLambertMaterial({ color: 0xc08a52, flatShading: true }), dark: M(0x8a5a30), belly: M(0xe6d2b0), white: M(0xffffff), black: M(0x151515), antler: M(0xe8dcc0), skin: M(0xf0c8a0), pants: M(0x4a4a3a), hat: M(0x2f5a2f) };

function makeDeer(buck) {
  const root = new THREE.Group(), body = new THREE.Group();
  body.position.y = 1.5; root.add(body);
  body.add(box(1.6, 0.85, 0.7, MATS.fur, -0.05, 0, 0));
  body.add(box(1.3, 0.2, 0.6, MATS.belly, -0.05, -0.4, 0));
  const neck = box(0.32, 0.95, 0.3, MATS.fur, 0.93, 0.55, 0); neck.rotation.z = -0.55; body.add(neck);
  const head = new THREE.Group(); head.position.set(1.3, 1.0, 0); body.add(head);
  head.add(box(0.5, 0.38, 0.38, MATS.fur));
  head.add(box(0.32, 0.24, 0.26, MATS.belly, 0.36, -0.06, 0));
  head.add(box(0.08, 0.12, 0.16, MATS.black, 0.54, -0.02, 0));
  for (const s of [-1, 1]) {
    const ear = box(0.07, 0.28, 0.16, MATS.dark, -0.16, 0.28, s * 0.24); ear.rotation.x = s * 0.5; head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), MATS.white); eye.position.set(0.08, 0.08, s * 0.19); head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4), MATS.black); pupil.position.set(0.13, 0.07, s * 0.27); head.add(pupil);
    if (buck) {
      const a = new THREE.Group(); a.position.set(-0.08, 0.2, s * 0.12); a.rotation.x = s * 0.35; head.add(a);
      const main = box(0.06, 0.75, 0.06, MATS.antler, 0, 0.37, 0); a.add(main);
      const t1 = box(0.05, 0.35, 0.05, MATS.antler, 0.14, 0.45, 0); t1.rotation.z = -0.8; a.add(t1);
      const t2 = box(0.05, 0.3, 0.05, MATS.antler, 0.1, 0.72, 0); t2.rotation.z = -0.6; a.add(t2);
    }
  }
  const tail = box(0.14, 0.32, 0.2, MATS.white, -0.88, 0.25, 0); tail.rotation.z = 0.5; body.add(tail);
  const legs = [];
  for (const x of [0.55, -0.65]) for (const z of [-0.27, 0.27]) {
    const p = new THREE.Group(); p.position.set(x, -0.4, z);
    p.add(box(0.17, 1.0, 0.17, MATS.dark, 0, -0.5, 0));
    p.add(box(0.19, 0.12, 0.19, MATS.black, 0, -1.04, 0));
    body.add(p); legs.push(p);
  }
  return { root, body, head, legs, tail, buck, mode: 'idle', t: Math.random() * 10 };
}

function makeHunter(color) {
  const g = new THREE.Group(), vest = M(color);
  g.add(box(0.2, 0.85, 0.22, MATS.pants, -0.14, 0.42, 0)); g.add(box(0.2, 0.85, 0.22, MATS.pants, 0.14, 0.42, 0));
  g.add(box(0.6, 0.7, 0.34, vest, 0, 1.2, 0));
  g.add(box(0.16, 0.62, 0.18, vest, -0.4, 1.2, 0)); g.add(box(0.16, 0.62, 0.18, vest, 0.4, 1.2, 0));
  g.add(box(0.34, 0.34, 0.34, MATS.skin, 0, 1.74, 0));
  g.add(box(0.44, 0.1, 0.6, MATS.hat, 0, 1.94, -0.08)); g.add(box(0.36, 0.16, 0.36, MATS.hat, 0, 2.02, 0));
  return g;
}

export class View {
  constructor(canvas, overlay) {
    this.canvas = canvas; this.overlay = overlay; this.octx = overlay.getContext('2d');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.12, 4600);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.0); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.7); this.sun.position.set(0.5, 1, 0.35); this.scene.add(this.sun);
    this.worldGroup = null; this.chunks = []; this.world = null;
    this.deer = new Map(); this.hunters = new Map(); this.baits = [];
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.wind = { x: 1.5, z: 0.8 };
    this.tracks = []; this.trackTex = tex(trackTexture());
    this.trackGeo = new THREE.PlaneGeometry(0.9, 1.1).rotateX(-Math.PI / 2);

    // The disc in flight, its trail, and the one held in your hand.
    this.tex = { ground: tex(groundTexture(), true), atlas: tex(treeAtlas()), rock: tex(rockTexture(), true), water: tex(waterTexture(), true) };
    this.tex.ground.repeat.set(1, 1); this.tex.water.repeat.set(260, 260);
    MATS.fur.map = tex(furTexture(), true); MATS.fur.needsUpdate = true;
    this.discTex = new Map();
    const dg = new THREE.CylinderGeometry(0.2, 0.17, 0.035, 18);
    this.discMat = M(0xff5a1f);
    this.discTop = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.discMats = [this.discMat, this.discTop, this.discMat];
    this.disc = new THREE.Mesh(dg, this.discMats); this.disc.visible = false; this.scene.add(this.disc);
    this.trailN = 40;
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trailN * 3), 3));
    this.trail = new THREE.Line(this.trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    this.trail.frustumCulled = false; this.trail.visible = false; this.scene.add(this.trail);
    this.hand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.02, 18), this.discMats);
    this.camera.add(this.hand);

    this.crit = null; this.critT = 0; this.critGone = new Set();
    this.parts = [];
    const pg = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffffff })); m.visible = false; this.scene.add(m);
      this.parts.push({ m, v: new THREE.Vector3(), life: 0 });
    }
    this.fl = null; this.sense = null; this.time = 0; this.frame = 0;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.overlay.width = w; this.overlay.height = h;
  }

  // ---------- World ----------
  loadWorld(world) {
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    }
    for (const d of this.deer.values()) this.dyn.remove(d.root);
    for (const h of this.hunters.values()) this.dyn.remove(h);
    for (const b of this.baits) this.dyn.remove(b);
    this.deer.clear(); this.hunters.clear(); this.baits = [];
    for (const t of this.tracks) { this.dyn.remove(t.im); t.im.material.dispose(); t.im.dispose(); }
    this.tracks = [];
    this.fl = null; this.disc.visible = false; this.trail.visible = false; this.sense = null;

    const th = world.theme, g = (this.worldGroup = new THREE.Group());
    this.world = world;
    this.scene.background = new THREE.Color(th.fog);
    this.scene.fog = new THREE.Fog(th.fog, 30, th.fogFar);
    this.hemi.color.set(th.sky); this.hemi.groundColor.set(th.ground[0]); this.hemi.intensity = th.ambient;
    this.sun.color.set(th.sun);

    // Terrain
    const dirt = new THREE.Color(th.dirt || th.sand);
    const uvs = new Float32Array(GRID_N * GRID_N * 2);
    const N = GRID_N, pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), H = world.heights;
    const g0 = new THREE.Color(th.ground[0]), g1 = new THREE.Color(th.ground[1]), g2 = new THREE.Color(th.ground[2]);
    const sand = new THREE.Color(th.sand), rock = new THREE.Color(th.rock);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -WORLD_R + i * CELL, z = -WORLD_R + j * CELL, h = H[k];
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      uvs[k * 2] = x / 6; uvs[k * 2 + 1] = z / 6;
      const n = vnoise(x / 70, z / 70, world.seed + 5);
      if (n < 0.5) tmpC.copy(g0).lerp(g1, n * 2); else tmpC.copy(g1).lerp(g2, (n - 0.5) * 2);
      const slope = Math.abs(H[Math.min(k + 1, N * N - 1)] - h) + Math.abs(H[Math.min(k + N, N * N - 1)] - h);
      if (slope > 5.5) tmpC.lerp(rock, clamp((slope - 5.5) / 3, 0, 0.85));
      const trl = world.trailAt(x, z);
      if (trl < 0.05) tmpC.lerp(dirt, 0.85 * clamp((0.05 - trl) / 0.028, 0, 1));
      if (h < world.waterLevel + 1.3) tmpC.lerp(sand, clamp((world.waterLevel + 1.3 - h) / 1.3, 0, 1));
      const sh = 0.93 + 0.14 * vnoise(x / 9, z / 9, world.seed + 6);
      col[k * 3] = tmpC.r * sh; col[k * 3 + 1] = tmpC.g * sh; col[k * 3 + 2] = tmpC.b * sh;
    }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let q = 0;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, d = a + 1, b = a + N, c = b + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    tg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    tg.setIndex(new THREE.BufferAttribute(idx, 1));
    tg.computeBoundingSphere();
    g.add(new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: this.tex.ground })));

    // Water and dome
    const water = new THREE.Mesh(new THREE.CircleGeometry(WORLD_R, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: th.water, transparent: true, opacity: 0.86, map: this.tex.water }));
    water.position.y = world.waterLevel; g.add(water);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(WORLD_R, 72, 36), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, wireframe: true, transparent: true, opacity: 0.16, fog: false }));
    g.add(dome);

    // Sky gradient, sun and a few clouds
    const sg = new THREE.SphereGeometry(4300, 24, 12), sp = sg.attributes.position, sc2 = new Float32Array(sp.count * 3);
    const hz = new THREE.Color(th.fog), zen = new THREE.Color(th.sky);
    for (let i = 0; i < sp.count; i++) { tmpC.copy(hz).lerp(zen, clamp(sp.getY(i) / 2600, 0, 1)); sc2[i * 3] = tmpC.r; sc2[i * 3 + 1] = tmpC.g; sc2[i * 3 + 2] = tmpC.b; }
    sg.setAttribute('color', new THREE.BufferAttribute(sc2, 3));
    const sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -2; g.add(sky);
    const sunM = new THREE.Mesh(new THREE.IcosahedronGeometry(170, 1), new THREE.MeshBasicMaterial({ color: th.sun, fog: false }));
    sunM.position.copy(this.sun.position).normalize().multiplyScalar(3900); g.add(sunM);
    this.clouds = [];
    const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, rad = 600 + ((i * 577) % 2300), cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, cy = 520 + ((i * 131) % 260);
      const cl = new THREE.Group(); cl.position.set(cx, cy, cz); g.add(cl); this.clouds.push(cl);
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(60 + ((i * 7 + k * 31) % 60), 0), cm);
        m.position.set(k * 85 - 120, (k * 37) % 30, (k * 53) % 60); m.scale.y = 0.45; cl.add(m);
      }
    }

    // Trees, batched into chunks so far-away forest is skipped entirely.
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: this.tex.atlas });
    const geos = {};
    const nC = Math.ceil((2 * WORLD_R) / CHUNK), buckets = new Map();
    for (let t = 0; t < world.treeCount; t++) {
      const cx = Math.floor((world.tx[t] + WORLD_R) / CHUNK), cz = Math.floor((world.tz[t] + WORLD_R) / CHUNK);
      const key = cz * nC + cx, kind = world.tt[t] * 3 + world.tv[t];
      let b = buckets.get(key); if (!b) buckets.set(key, (b = { cx, cz, kinds: new Map() }));
      let l = b.kinds.get(kind); if (!l) b.kinds.set(kind, (l = []));
      l.push(t);
    }
    this.chunks = [];
    const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    for (const b of buckets.values()) {
      const cg = new THREE.Group();
      for (const [kind, list] of b.kinds) {
        const geo = geos[kind] || (geos[kind] = treeGeometry(Math.floor(kind / 3), kind % 3, th));
        const im = new THREE.InstancedMesh(geo, treeMat, list.length);
        list.forEach((t, i) => {
          const s = world.ts[t];
          p.set(world.tx[t], world.ty[t], world.tz[t]); sc.set(s, s, s); e.set(0, world.trot[t], 0);
          m4.compose(p, tmpQ.setFromEuler(e), sc); im.setMatrixAt(i, m4);
        });
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
        cg.add(im);
      }
      g.add(cg);
      this.chunks.push({ g: cg, x: -WORLD_R + (b.cx + 0.5) * CHUNK, z: -WORLD_R + (b.cz + 0.5) * CHUNK });
    }
    // Disc golf baskets, each with a tall flag so it can be found.
    const steel = new THREE.MeshLambertMaterial({ color: 0xb8bcc2, flatShading: true }), band = new THREE.MeshLambertMaterial({ color: 0xffd23a, flatShading: true });
    const chain = new THREE.MeshBasicMaterial({ color: 0xdfe3e8, wireframe: true }), flagM = new THREE.MeshLambertMaterial({ color: 0xff5a1f, side: THREE.DoubleSide });
    for (const b of world.baskets || []) {
      const bg = new THREE.Group(); bg.position.set(b.x, b.y, b.z);
      const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; bg.add(m); return m; };
      add(new THREE.CylinderGeometry(0.05, 0.05, 6, 6), steel, 3);
      add(new THREE.CylinderGeometry(0.72, 0.55, 0.28, 12, 1, true), steel, 0.62).material.side = THREE.DoubleSide;
      add(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 12), steel, 0.5);
      add(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 12, 1, true), band, 1.62).material.side = THREE.DoubleSide;
      add(new THREE.CylinderGeometry(0.66, 0.12, 0.9, 10, 3, true), chain, 1.1);
      const fl = add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.6, -0.45, 0, 0, -0.9, 0], 3)), flagM, 6);
      fl.geometry.computeVertexNormals();
      g.add(bg);
    }
    // Small animals
    this.crit = {};
    const cmat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), slots = { squirrel: 0, rabbit: 0, bird: 0 };
    for (const c of world.critters || []) { c.slot = slots[c.k]++; c.hid = false; }
    for (const k of Object.keys(slots)) if (slots[k]) {
      const im = new THREE.InstancedMesh(critterGeo(k), cmat, slots[k]);
      im.frustumCulled = false; g.add(im); this.crit[k] = im;
    }
    this.critGone = new Set();
    // Rocks
    if (world.rockCount) {
      const rm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: th.rock, flatShading: true, map: this.tex.rock }), world.rockCount);
      for (let i = 0; i < world.rockCount; i++) {
        const r = world.rr[i] * 1.06;
        p.set(world.rx[i], world.ry[i], world.rz[i]); sc.set(r, r, r); e.set(i * 1.3, i * 2.1, i * 0.7);
        m4.compose(p, tmpQ.setFromEuler(e), sc); rm.setMatrixAt(i, m4);
      }
      rm.frustumCulled = false; g.add(rm);
    }
    this.scene.add(g);
  }

  // ---------- Game objects ----------
  setState(state, povId) {
    const w = this.world; if (!w) return;
    this.wind.x = Math.cos(state.wind.dir) * state.wind.speed; this.wind.z = Math.sin(state.wind.dir) * state.wind.speed;
    for (const d of state.deer) {
      let o = this.deer.get(d.id);
      if (!o) { o = makeDeer(d.buck); this.deer.set(d.id, o); this.dyn.add(o.root); o.mode = 'idle'; this.placeDeer(o, d); }
      o.data = d;
      if (o.mode === 'idle') this.placeDeer(o, d);
      if (!d.alive && o.mode !== 'rag' && o.mode !== 'dead') this.deadPose(o);
    }
    state.players.forEach((pl, i) => {
      let h = this.hunters.get(pl.id);
      if (!h) { h = makeHunter(pl.color); this.hunters.set(pl.id, h); this.dyn.add(h); }
      h.position.set(pl.x, w.heightAt(pl.x, pl.z), pl.z);
      h.visible = pl.id !== povId;
    });
    for (const b of this.baits) this.dyn.remove(b);
    this.baits = [];
    for (const l of state.lures || []) if (l.kind === 'bait') {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), M(0xd03a2a));
      b.position.set(l.x + 0.8, w.heightAt(l.x + 0.8, l.z) + 0.2, l.z); this.dyn.add(b); this.baits.push(b);
    }
  }
  placeDeer(o, d) {
    o.root.position.set(d.x, this.world.heightAt(d.x, d.z), d.z);
    o.root.rotation.set(0, d.yaw, 0);
  }
  deadPose(o) {
    o.mode = 'dead';
    o.body.rotation.set(Math.PI, 0, 0); o.body.position.y = 0.45;
    o.legs.forEach((l) => l.rotation.set(0, 0, 0));
  }
  hunterYaw(id, yaw) { const h = this.hunters.get(id); if (h) h.rotation.y = yaw; }

  deerHit(id, fatal, dir, speed) {
    const o = this.deer.get(id); if (!o) return;
    if (fatal) {
      const k = clamp(speed / 14, 0.7, 1.8);
      o.mode = 'rag';
      o.rag = { v: new THREE.Vector3(dir[0] * 5 * k, 8 + 3 * k, dir[1] * 5 * k), w: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 18), lw: o.legs.map(() => (Math.random() - 0.5) * 30), t: 0, b: 0 };
      this.puff(o.root.position.clone().setY(o.root.position.y + 1.5), 0xb07a45, 14, 6);
    } else { o.mode = 'hop'; o.hop = 0; }
  }
  // Hoof prints along each deer's path. They fade a step every round and are gone after five.
  addTracks(moves) {
    const w = this.world, pts = [];
    for (const mv of moves) {
      const dx = mv.tx - mv.fx, dz = mv.tz - mv.fz, len = Math.hypot(dx, dz); if (len < 3) continue;
      const ux = dx / len, uz = dz / len, n = Math.min(300, Math.floor(len / 1.7)), yaw = Math.atan2(-ux, -uz);
      for (let i = 1; i <= n; i++) {
        const side = i % 2 ? 0.4 : -0.4, d = i * 1.7;
        const x = mv.fx + ux * d - uz * side, z = mv.fz + uz * d + ux * side, h = w.heightAt(x, z);
        if (h > w.waterLevel + 0.05) pts.push(x, h, z, yaw, d / len);
      }
    }
    for (const t of this.tracks) t.age++;
    while (this.tracks.length && this.tracks[0].age > 4) { const t = this.tracks.shift(); this.dyn.remove(t.im); t.im.material.dispose(); t.im.dispose(); }
    if (!pts.length) return;
    const mat = new THREE.MeshBasicMaterial({ map: this.trackTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const im = new THREE.InstancedMesh(this.trackGeo, mat, pts.length / 5);
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion(), n3 = new THREE.Vector3();
    for (let i = 0; i < pts.length; i += 5) {
      w.normalAt(pts[i], pts[i + 2], n3);
      tmpQ.setFromUnitVectors(UP, n3); q.setFromAxisAngle(UP, pts[i + 3]); tmpQ.multiply(q);
      p.set(pts[i], pts[i + 1], pts[i + 2]).addScaledVector(n3, 0.05);
      m4.compose(p, tmpQ, s); im.setMatrixAt(i / 5, m4);
    }
    im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.renderOrder = 1;
    this.dyn.add(im); this.tracks.push({ im, age: 0 });
  }
  moveDeer(moves) {
    this.addTracks(moves);
    for (const mv of moves) {
      const o = this.deer.get(mv.id); if (!o || o.mode === 'dead' || o.mode === 'rag') continue;
      o.mode = 'run'; o.run = { ...mv, t: 0, dur: 2.7 };
      o.root.rotation.y = Math.atan2(-(mv.tz - mv.fz), mv.tx - mv.fx);
    }
  }
  puff(pos, color, n, speed) {
    for (const pt of this.parts) {
      if (n <= 0) break;
      if (pt.life > 0) continue;
      pt.m.position.copy(pos); pt.m.material.color.set(color); pt.m.visible = true;
      pt.v.set((Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed);
      pt.life = 0.6 + Math.random() * 0.6; n--;
    }
  }

  // ---------- Cameras ----------
  // First-person view from a player's lie. aim: { yaw, pitch, crouch, lean, pull, disc }
  aimCamera(pl, aim, discId) {
    const w = this.world; if (!w) return;
    const cy = Math.cos(aim.yaw), sy = Math.sin(aim.yaw), lean = aim.lean || 0;
    this.camera.position.set(pl.x + cy * lean * 0.5, w.heightAt(pl.x, pl.z) + eyeHeight(aim.crouch || 0), pl.z - sy * lean * 0.5);
    this.camera.rotation.set(aim.pitch, aim.yaw, -lean * 0.18);
    const pull = aim.pull || 0, d = DISCS[discId];
    if (d) this.discLook(d);
    this.hand.visible = !this.fl;
    this.hand.position.set(0.3 + lean * 0.08 - pull * 0.1, -0.26 - pull * 0.03, -0.62 + pull * 0.26);
    this.hand.rotation.set(0.25, 0, -0.15 - pull * 0.5);
  }

  discLook(d) {
    if (this.lookId === d.id) return;
    this.lookId = d.id;
    this.discMat.color.set(d.color);
    let t = this.discTex.get(d.id);
    if (!t) { t = tex(discArt(d, 256)); this.discTex.set(d.id, t); }
    this.discTop.map = t; this.discTop.needsUpdate = true;
  }

  startFlight(msg, cb) {
    const s = msg.traj.samples;
    this.fl = { s, dt: msg.traj.dt, n: s.length / 6, t: 0, dur: msg.dur, ev: msg.events, ei: 0, cb, done: false, hit: msg.res.hit, dir: new THREE.Vector3(0, 0, -1), spin: 0, seen: 0, T0: msg.res.ct || 0 };
    this.discLook(DISCS[msg.res.disc]);
    this.disc.visible = true; this.hand.visible = false;
    const a = this.trailGeo.attributes.position.array;
    for (let i = 0; i < this.trailN; i++) { a[i * 3] = s[0] / 50; a[i * 3 + 1] = s[1] / 50; a[i * 3 + 2] = s[2] / 50; }
    this.trail.visible = true;
    this.camera.rotation.z = 0;
  }
  endFlight() { if (this.fl && !this.fl.done) { this.fl.done = true; this.fl.cb.onDone && this.fl.cb.onDone(); } this.fl = null; this.trail.visible = false; }

  startSense(origin, range, dur) { this.sense = { origin, range, t: 0, dur }; this.canvas.style.filter = 'grayscale(1) contrast(1.15) brightness(0.9)'; }

  // ---------- Per frame ----------
  update(dt) {
    this.time += dt; this.frame++;
    const w = this.world; if (!w) { this.renderer.render(this.scene, this.camera); return; }
    if (this.fl) this.updateFlight(dt);

    if (this.frame % 6 === 0) {
      const far = w.theme.fogFar + CHUNK * 0.75, cp = this.camera.position;
      for (const c of this.chunks) c.g.visible = Math.hypot(c.x - cp.x, c.z - cp.z) < far;
    }
    for (const o of this.deer.values()) this.updateDeer(o, dt);
    this.updateCritters(dt);
    for (const pt of this.parts) if (pt.life > 0) {
      pt.life -= dt; pt.v.y -= 12 * dt; pt.m.position.addScaledVector(pt.v, dt);
      pt.m.rotation.x += dt * 8; pt.m.rotation.y += dt * 6;
      if (pt.life <= 0) pt.m.visible = false;
    }
    for (const t of this.tracks) { const m = t.im.material, to = [1, 0.85, 0.65, 0.45, 0.25][t.age] || 0; m.opacity += (to - m.opacity) * Math.min(1, dt * 0.9); }
    this.tex.water.offset.x = this.time * 0.004; this.tex.water.offset.y = this.time * 0.0025;
    // Clouds drift downwind and wrap round to the far side.
    if (this.clouds) for (const c of this.clouds) {
      c.position.x += this.wind.x * dt * 6; c.position.z += this.wind.z * dt * 6;
      if (c.position.x * c.position.x + c.position.z * c.position.z > 3000 * 3000) { c.position.x *= -0.97; c.position.z *= -0.97; }
    }
    this.renderer.render(this.scene, this.camera);
    this.drawSense(dt);
  }

  updateFlight(dt) {
    const f = this.fl, s = f.s;
    let rate = 1;
    if (f.hit && f.t > f.hit.t - 0.1 && f.t < f.hit.t + 0.22) rate = f.hit.fatal ? 0.15 : 0.35;
    f.t += dt * rate;
    while (f.ei < f.ev.length && f.ev[f.ei].t <= f.t) f.cb.onEvent && f.cb.onEvent(f.ev[f.ei++]);
    const u = Math.min(f.t / f.dt, f.n - 1), i0 = Math.min(Math.floor(u), f.n - 1), i1 = Math.min(i0 + 1, f.n - 1), k = u - i0;
    const a = i0 * 6, b = i1 * 6;
    const x = lerp(s[a], s[b], k) / 50, y = lerp(s[a + 1], s[b + 1], k) / 50, z = lerp(s[a + 2], s[b + 2], k) / 50;
    tmpV.set(lerp(s[a + 3], s[b + 3], k), lerp(s[a + 4], s[b + 4], k), lerp(s[a + 5], s[b + 5], k)).normalize();
    this.disc.position.set(x, y + 0.02, z);
    f.spin += dt * rate * 30 * (f.t < f.dur ? 1 : 0);
    this.disc.quaternion.setFromUnitVectors(UP, tmpV).multiply(tmpQ.setFromAxisAngle(UP, f.spin));
    // Trail
    const tr = this.trailGeo.attributes.position.array;
    tr.copyWithin(3, 0, (this.trailN - 1) * 3); tr[0] = x; tr[1] = y; tr[2] = z;
    this.trailGeo.attributes.position.needsUpdate = true;
    // Chase camera
    const hx = (s[b] - s[a]) / 50, hz = (s[b + 2] - s[a + 2]) / 50, hl = Math.hypot(hx, hz);
    if (hl > 0.03) f.dir.lerp(tmpV2.set(hx / hl, 0, hz / hl), Math.min(1, dt * 5)).normalize();
    const after = Math.max(0, f.t - f.dur);
    const ang = after * 0.35, cx = Math.cos(ang), sx = Math.sin(ang);
    const dx = f.dir.x * cx - f.dir.z * sx, dz = f.dir.x * sx + f.dir.z * cx;
    tmpV2.set(x - dx * 7, y + 2.6, z - dz * 7);
    const floor = this.world.heightAt(tmpV2.x, tmpV2.z) + 1.0;
    if (tmpV2.y < floor) tmpV2.y = floor;
    this.camera.position.lerp(tmpV2, 1 - Math.exp(-dt * (f.t < 0.5 ? 2.2 : 4.5)));
    const cf = this.world.heightAt(this.camera.position.x, this.camera.position.z) + 0.6;
    if (this.camera.position.y < cf) this.camera.position.y = cf;
    this.camera.lookAt(x, y + 0.3, z);
    if (!f.done && f.t >= f.dur + 0.5) { f.done = true; this.trail.visible = false; f.cb.onDone && f.cb.onDone(); }
  }

  // During a throw the animals follow the host's clock, so a hit lands on the animal everyone sees.
  updateCritters(dt) {
    const w = this.world; if (!this.crit || !w.critters) return;
    const T = this.fl ? this.fl.T0 + this.fl.t : (this.critT += dt), cp = this.camera.position;
    for (const c of w.critters) {
      const im = this.crit[c.k], dx = c.x - cp.x, dz = c.z - cp.z;
      if (this.critGone.has(c.id) || dx * dx + dz * dz > 280 * 280) {
        if (!c.hid) { c.hid = true; critM.makeScale(0, 0, 0); im.setMatrixAt(c.slot, critM); }
        continue;
      }
      c.hid = false;
      w.critterPos(c, T, critQ);
      critE.set(c.k === 'bird' ? Math.sin(T * 11 + c.ph) * 0.45 : 0, critQ[3], 0, 'YXZ');
      critM.compose(tmpV.set(critQ[0], critQ[1], critQ[2]), tmpQ.setFromEuler(critE), critS); im.setMatrixAt(c.slot, critM);
    }
    for (const k in this.crit) this.crit[k].instanceMatrix.needsUpdate = true;
  }

  updateDeer(o, dt) {
    o.t += dt;
    const w = this.world, r = o.root;
    if (o.mode === 'idle') {
      o.head.rotation.z = Math.sin(o.t * 0.7) * 0.12; o.head.rotation.y = Math.sin(o.t * 0.31) * 0.5;
      o.tail.rotation.x = Math.sin(o.t * 9) * (Math.sin(o.t * 0.8) > 0.7 ? 0.5 : 0);
      o.legs.forEach((l) => (l.rotation.z *= 0.9));
      o.body.rotation.x *= 0.9; o.body.position.y = lerp(o.body.position.y, 1.5, 0.2);
    } else if (o.mode === 'run') {
      const m = o.run; m.t += dt;
      const k = clamp(m.t / m.dur, 0, 1), e = k * k * (3 - 2 * k);
      const x = lerp(m.fx, m.tx, e), z = lerp(m.fz, m.tz, e);
      r.position.set(x, w.heightAt(x, z) + Math.abs(Math.sin(o.t * 14)) * 0.5, z);
      o.legs.forEach((l, i) => (l.rotation.z = Math.sin(o.t * 14 + (i < 2 ? 0 : Math.PI)) * 0.9));
      if (k >= 1) { o.mode = 'idle'; if (o.data) this.placeDeer(o, o.data); }
    } else if (o.mode === 'hop') {
      o.hop += dt;
      r.position.y = w.heightAt(r.position.x, r.position.z) + Math.abs(Math.sin(o.hop * 9)) * 1.2 * Math.max(0, 1 - o.hop / 1.2);
      o.legs.forEach((l, i) => (l.rotation.z = Math.sin(o.hop * 25 + i) * 0.7));
      o.head.rotation.z = 0.5;
      if (o.hop > 1.2) o.mode = 'idle';
    } else if (o.mode === 'rag') {
      const g = o.rag; g.t += dt;
      g.v.y -= 16 * dt; r.position.addScaledVector(g.v, dt);
      o.body.rotation.x += g.w.x * dt; o.body.rotation.y += g.w.y * dt; o.body.rotation.z += g.w.z * dt;
      o.legs.forEach((l, i) => (l.rotation.z += g.lw[i] * dt));
      const gh = w.heightAt(r.position.x, r.position.z);
      if (r.position.y < gh - 0.6) {
        r.position.y = gh - 0.6; g.b++;
        if (g.v.y < -3) this.puff(tmpV.set(r.position.x, gh + 0.3, r.position.z), w.theme.ground[1], 6, 4);
        g.v.y = Math.abs(g.v.y) * 0.45; g.v.x *= 0.55; g.v.z *= 0.55; g.w.multiplyScalar(0.6);
      }
      if (g.b >= 3 || g.t > 4) {
        r.position.y = gh; this.deadPose(o); o.twitch = 1.5;
      }
    } else if (o.mode === 'dead' && o.twitch > 0) {
      o.twitch -= dt;
      o.legs.forEach((l, i) => (l.rotation.z = Math.sin(o.t * 30 + i * 2) * 0.25 * Math.max(0, o.twitch)));
    }
  }

  // Deer sense: the 3D view goes grey and deer in range pulse red on the overlay.
  drawSense(dt) {
    const c = this.octx, W = this.overlay.width, H = this.overlay.height;
    c.clearRect(0, 0, W, H);
    const s = this.sense; if (!s) return;
    s.t += dt;
    if (s.t > s.dur) { this.sense = null; this.canvas.style.filter = ''; return; }
    const pulse = 0.55 + 0.45 * Math.sin(s.t * 7), fade = Math.min(1, (s.dur - s.t) * 2, s.t * 3);
    const tanF = Math.tan((this.camera.fov * Math.PI) / 360);
    for (const o of this.deer.values()) {
      if (!o.data || !o.data.alive) continue;
      const p = o.root.position, dist = Math.hypot(p.x - s.origin.x, p.z - s.origin.z);
      if (dist > s.range) continue;
      tmpV.set(p.x, p.y + 1.5, p.z).project(this.camera);
      if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.1 || Math.abs(tmpV.y) > 1.1) continue;
      const cd = Math.max(3, this.camera.position.distanceTo(p));
      const u = Math.max(9, (H / (2 * cd * tanF))) * (1 + 0.12 * pulse); // pixels per metre
      const sx = (tmpV.x * 0.5 + 0.5) * W, sy = (-tmpV.y * 0.5 + 0.5) * H + 1.5 * u;
      // Face left or right depending on how the deer is turned relative to the camera.
      const fx = Math.cos(o.root.rotation.y), fz = -Math.sin(o.root.rotation.y);
      const rightX = Math.cos(this.camera.rotation.y), rightZ = -Math.sin(this.camera.rotation.y);
      const flip = fx * rightX + fz * rightZ < 0 ? -1 : 1;
      c.save(); c.translate(sx, sy); c.scale(flip * u, -u);
      c.beginPath();
      const pts = [[-0.8, 2], [0.5, 2], [1.0, 2.7], [1.05, 3.0], [1.2, 2.75], [1.65, 2.45], [1.3, 2.3], [0.95, 1.7], [0.75, 1.1], [0.65, 0], [0.45, 0], [0.45, 1.0], [-0.45, 1.0], [-0.5, 0], [-0.7, 0], [-0.75, 1.0], [-0.95, 1.6], [-1.05, 2.0]];
      pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.closePath();
      if (o.buck) { c.moveTo(1.05, 2.9); c.lineTo(0.9, 3.5); c.moveTo(0.97, 3.2); c.lineTo(1.3, 3.45); c.moveTo(1.1, 2.9); c.lineTo(1.25, 3.3); }
      c.restore();
      c.lineWidth = 2.5 + 2 * pulse; c.lineJoin = 'round';
      c.strokeStyle = `rgba(255,30,30,${(0.45 + 0.55 * pulse) * fade})`;
      c.shadowColor = 'rgba(255,0,0,0.9)'; c.shadowBlur = 12 + 14 * pulse;
      c.stroke(); c.shadowBlur = 0;
    }
  }
}
