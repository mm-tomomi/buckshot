// Procedural artwork drawn on 2D canvases: disc stamps, surface textures and HUD icons.
// No image files. The same disc art is used in the shop, the HUD and on the 3D disc.
import { mulberry32 } from './util.js';

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const TAU = Math.PI * 2;

const DESIGNS = {
  buster(c, R) { // sunburst and antlers
    for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#ff7a1a' : '#b8300c'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, (i / 16) * TAU, ((i + 1) / 16) * TAU); c.fill(); }
    c.fillStyle = '#2a1206'; c.beginPath(); c.arc(0, 0, R * 0.42, 0, TAU); c.fill();
    c.strokeStyle = '#ffe2b0'; c.lineWidth = R * 0.06; c.lineCap = 'round';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * R * 0.05, R * 0.2); c.lineTo(s * R * 0.2, -R * 0.25); c.moveTo(s * R * 0.12, 0); c.lineTo(s * R * 0.3, -R * 0.05); c.moveTo(s * R * 0.17, -R * 0.14); c.lineTo(s * R * 0.05, -R * 0.3); c.stroke(); }
  },
  trailmix(c, R) { // scattered trail mix
    c.fillStyle = '#2f7fd8'; c.fillRect(-R, -R, 2 * R, 2 * R);
    const r = mulberry32(7), cols = ['#f2d28a', '#8a5a30', '#d83a2a', '#ffd23a', '#3aa85a'];
    for (let i = 0; i < 46; i++) { c.fillStyle = cols[i % 5]; c.beginPath(); c.ellipse((r() - 0.5) * 1.8 * R, (r() - 0.5) * 1.8 * R, R * 0.09, R * 0.06, r() * 3, 0, TAU); c.fill(); }
  },
  hookshot(c, R) { // spiral
    c.fillStyle = '#7a2fd0'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#f0dcff'; c.lineWidth = R * 0.1; c.lineCap = 'round'; c.beginPath();
    for (let a = 0; a < 3.2 * TAU; a += 0.1) { const rr = (a / (3.2 * TAU)) * R * 0.85; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; a ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  },
  tapper(c, R) { // target with a hoof print
    ['#ffd23a', '#ffffff', '#ffd23a', '#ffffff'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, R * (1 - i * 0.22), 0, TAU); c.fill(); });
    c.fillStyle = '#5a3a10';
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * R * 0.09, 0, R * 0.08, R * 0.2, s * 0.25, 0, TAU); c.fill(); }
  },
  laser(c, R) {
    c.fillStyle = '#16060c'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#ff3a6a'; c.lineWidth = R * 0.035;
    for (let i = -5; i <= 5; i++) { c.globalAlpha = 1 - Math.abs(i) * 0.15; c.beginPath(); c.moveTo(-R, i * R * 0.14); c.lineTo(R, i * R * 0.14); c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, R * 0.13, 0, TAU); c.fill();
    c.strokeStyle = '#ff3a6a'; c.lineWidth = R * 0.06; c.beginPath(); c.arc(0, 0, R * 0.22, 0, TAU); c.stroke();
  },
  floaty(c, R) { // clouds
    const g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, '#3ad0c0'); g.addColorStop(1, '#bff5e8'); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.fillStyle = '#ffffff';
    for (const [x, y, s] of [[-0.35, -0.3, 1], [0.35, 0.05, 1.2], [-0.2, 0.45, 0.9]]) for (const [dx, dy, rr] of [[0, 0, 0.2], [0.2, 0.03, 0.15], [-0.2, 0.04, 0.14], [0.05, -0.1, 0.15]]) { c.beginPath(); c.arc((x + dx * s) * R, (y + dy * s) * R, rr * s * R, 0, TAU); c.fill(); }
  },
  banana(c, R) {
    c.fillStyle = '#fff1a0'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.fillStyle = '#ffd400'; c.strokeStyle = '#7a5200'; c.lineWidth = R * 0.05;
    c.beginPath(); c.arc(0, -R * 0.25, R * 0.75, 0.25, Math.PI - 0.25); c.arc(0, -R * 0.6, R * 0.72, Math.PI - 0.5, 0.5, true); c.closePath(); c.fill(); c.stroke();
  },
  meathook(c, R) {
    c.fillStyle = '#8a1414'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#f2e6e6'; c.lineWidth = R * 0.13; c.lineCap = 'round';
    c.beginPath(); c.moveTo(R * 0.15, -R * 0.6); c.lineTo(R * 0.15, R * 0.1); c.arc(-R * 0.1, R * 0.1, R * 0.25, 0, Math.PI); c.lineTo(-R * 0.35, -R * 0.05); c.stroke();
    c.lineWidth = R * 0.07; c.beginPath(); c.arc(R * 0.15, -R * 0.68, R * 0.09, 0, TAU); c.stroke();
  },
  roller(c, R) { // chequered ring
    c.fillStyle = '#16c070'; c.fillRect(-R, -R, 2 * R, 2 * R);
    for (let i = 0; i < 24; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#101010' : '#ffffff'; c.beginPath(); c.arc(0, 0, R * (0.8 - j * 0.16), (i / 24) * TAU, ((i + 1) / 24) * TAU); c.arc(0, 0, R * (0.64 - j * 0.16), ((i + 1) / 24) * TAU, (i / 24) * TAU, true); c.fill(); }
  },
  brick(c, R) {
    c.fillStyle = '#b8b0a8'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.fillStyle = '#8a4a3a'; const bh = R * 0.24, bw = R * 0.5;
    for (let row = -5; row <= 5; row++) for (let col = -3; col <= 3; col++) c.fillRect(col * bw + (row % 2 ? bw / 2 : 0) + 2, row * bh + 2, bw - 4, bh - 4);
  },
  needle(c, R) { // crosshair
    c.fillStyle = '#eef0f6'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#20242c'; c.lineWidth = R * 0.04;
    for (const rr of [0.3, 0.6]) { c.beginPath(); c.arc(0, 0, R * rr, 0, TAU); c.stroke(); }
    c.beginPath(); c.moveTo(-R * 0.8, 0); c.lineTo(R * 0.8, 0); c.moveTo(0, -R * 0.8); c.lineTo(0, R * 0.8); c.stroke();
    c.fillStyle = '#e02a2a'; c.beginPath(); c.arc(0, 0, R * 0.09, 0, TAU); c.fill();
  },
  sidewind(c, R) { // snake
    c.fillStyle = '#e6c878'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#3a7a2a'; c.lineWidth = R * 0.2; c.lineCap = 'round'; c.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40, x = (u - 0.5) * 1.4 * R, y = Math.sin(u * TAU * 1.5) * R * 0.32; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(R * 0.7, -R * 0.02, R * 0.05, 0, TAU); c.fill();
    c.strokeStyle = '#d02020'; c.lineWidth = R * 0.04; c.beginPath(); c.moveTo(R * 0.8, 0); c.lineTo(R * 0.93, -R * 0.06); c.moveTo(R * 0.8, 0); c.lineTo(R * 0.93, R * 0.06); c.stroke();
  },
  skipper(c, R) { // ripples
    c.fillStyle = '#2a86b8'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#d8f2ff'; c.lineWidth = R * 0.05;
    for (const [x, s] of [[-0.45, 1], [0.1, 0.7], [0.5, 0.45]]) for (let i = 1; i <= 3; i++) { c.globalAlpha = 1 - i * 0.25; c.beginPath(); c.ellipse(x * R, R * 0.1, R * 0.13 * i * s, R * 0.06 * i * s, 0, 0, TAU); c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#6a6a70'; c.beginPath(); c.ellipse(-R * 0.1, -R * 0.45, R * 0.2, R * 0.09, -0.3, 0, TAU); c.fill();
  },
  cloud(c, R) { // one big cloud with a 9
    const g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, '#5aa8f0'); g.addColorStop(1, '#d8eeff'); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.fillStyle = '#fff';
    for (const [x, y, rr] of [[0, 0.05, 0.38], [-0.38, 0.15, 0.26], [0.38, 0.15, 0.28], [-0.15, -0.2, 0.28], [0.2, -0.18, 0.26]]) { c.beginPath(); c.arc(x * R, y * R, rr * R, 0, TAU); c.fill(); }
    c.fillStyle = '#5aa8f0'; c.font = `900 ${R * 0.6}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('9', 0, R * 0.06);
  },
  boomer(c, R) {
    c.fillStyle = '#ffb060'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#7a3a10'; c.lineWidth = R * 0.24; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-R * 0.5, R * 0.4); c.lineTo(0, -R * 0.4); c.lineTo(R * 0.5, R * 0.4); c.stroke();
    c.strokeStyle = '#ffe2b0'; c.lineWidth = R * 0.05; c.setLineDash([R * 0.08, R * 0.1]);
    c.beginPath(); c.moveTo(-R * 0.5, R * 0.4); c.lineTo(0, -R * 0.4); c.lineTo(R * 0.5, R * 0.4); c.stroke(); c.setLineDash([]);
  },
  cork(c, R) { // candy swirl
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? '#ffffff' : '#e03a8a'; c.beginPath(); c.moveTo(0, 0);
      for (let u = 0; u <= 1.001; u += 0.1) { const a = (i / 12) * TAU + u * 2.2; c.lineTo(Math.cos(a) * R * u * 1.1, Math.sin(a) * R * u * 1.1); }
      for (let u = 1; u >= -0.001; u -= 0.1) { const a = ((i + 1) / 12) * TAU + u * 2.2; c.lineTo(Math.cos(a) * R * u * 1.1, Math.sin(a) * R * u * 1.1); }
      c.fill();
    }
  },
  cannon(c, R) { // bomb
    c.fillStyle = '#3a3a44'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.fillStyle = '#0c0c10'; c.beginPath(); c.arc(-R * 0.05, R * 0.1, R * 0.5, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(-R * 0.22, -R * 0.08, R * 0.12, 0, TAU); c.fill();
    c.strokeStyle = '#c8a060'; c.lineWidth = R * 0.07; c.lineCap = 'round'; c.beginPath(); c.moveTo(R * 0.25, -R * 0.3); c.quadraticCurveTo(R * 0.45, -R * 0.6, R * 0.6, -R * 0.45); c.stroke();
    c.fillStyle = '#ffd23a'; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, rr = R * (i % 2 ? 0.07 : 0.17); c.lineTo(R * 0.62 + Math.cos(a) * rr, -R * 0.45 + Math.sin(a) * rr); }
    c.fill();
  },
  warp(c, R) { // star streaks
    const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, '#f0f0ff'); g.addColorStop(0.15, '#6a4ae0'); g.addColorStop(1, '#0a0624'); c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
    const r = mulberry32(15); c.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const a = r() * TAU, r0 = R * (0.2 + r() * 0.5), r1 = r0 + R * (0.08 + r() * 0.3); c.strokeStyle = r() < 0.3 ? '#9fe8ff' : '#ffffff'; c.lineWidth = R * (0.015 + r() * 0.03); c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); }
  },
  ranger(c, R) { // star
    c.fillStyle = '#f6f6f2'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.strokeStyle = '#1c2f6a'; c.lineWidth = R * 0.1; c.beginPath(); c.arc(0, 0, R * 0.72, 0, TAU); c.stroke();
    c.fillStyle = '#e8b020'; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, rr = R * (i % 2 ? 0.24 : 0.56); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fill();
  },
};

const artCache = new Map();
export function discArt(disc, size = 128) {
  const key = disc.id + ':' + size;
  if (artCache.has(key)) return artCache.get(key);
  const cv = canvas(size), c = cv.getContext('2d'), R = size / 2 - 2;
  c.translate(size / 2, size / 2);
  c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
  (DESIGNS[disc.id] || ((cc) => { cc.fillStyle = disc.color; cc.fillRect(-R, -R, 2 * R, 2 * R); }))(c, R);
  // Flight plate shading and rim
  const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
  g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.6, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
  c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = Math.max(2, size * 0.035); c.beginPath(); c.arc(0, 0, R - c.lineWidth / 2, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, R * 0.86, 0, TAU); c.stroke();
  artCache.set(key, cv);
  return cv;
}
const urlCache = new Map();
export function discArtUrl(disc, size = 128) {
  const key = disc.id + ':' + size;
  if (!urlCache.has(key)) urlCache.set(key, discArt(disc, size).toDataURL());
  return urlCache.get(key);
}

// ---- Surface textures (greyscale-ish, multiplied with vertex colours) ----
export function groundTexture() {
  const s = 128, cv = canvas(s), c = cv.getContext('2d'), r = mulberry32(11);
  c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const x = r() * s, y = r() * s, l = 2 + r() * 5, v = 150 + Math.floor(r() * 105);
    c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 3, y - l); c.stroke();
  }
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.2})`; c.fillRect(Math.floor(r() * s), Math.floor(r() * s), 2, 2); }
  return cv;
}
// Left half: bark. Right half: leaves.
export function treeAtlas() {
  const cv = canvas(256, 128), c = cv.getContext('2d'), r = mulberry32(23);
  c.fillStyle = '#d0d0d0'; c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) { const x = r() * 128, v = 110 + Math.floor(r() * 120); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, r() * 128, 2 + r() * 3, 10 + r() * 50); }
  for (let i = 0; i < 12; i++) { c.fillStyle = 'rgba(40,40,40,0.5)'; c.beginPath(); c.ellipse(r() * 128, r() * 128, 3, 5, 0, 0, TAU); c.fill(); }
  c.fillStyle = '#c4c4c4'; c.fillRect(128, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = 128 + r() * 128, y = r() * 128, v = 150 + Math.floor(r() * 105);
    c.fillStyle = `rgb(${v},${v},${v})`; c.beginPath(); c.ellipse(x, y, 3 + r() * 5, 2 + r() * 3, r() * 3, 0, TAU); c.fill();
  }
  // keep the halves from bleeding into each other at the seam
  c.fillStyle = '#d0d0d0'; c.fillRect(124, 0, 4, 128); c.fillStyle = '#c4c4c4'; c.fillRect(128, 0, 4, 128);
  return cv;
}
export function rockTexture() {
  const s = 128, cv = canvas(s), c = cv.getContext('2d'), r = mulberry32(31);
  c.fillStyle = '#cfcfcf'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 500; i++) { const v = 130 + Math.floor(r() * 125); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(r() * s, r() * s, 1 + r() * 4, 1 + r() * 4); }
  c.strokeStyle = 'rgba(50,50,50,0.6)'; c.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) { let x = r() * s, y = r() * s; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; c.lineTo(x, y); } c.stroke(); }
  return cv;
}
export function waterTexture() {
  const s = 128, cv = canvas(s), c = cv.getContext('2d'), r = mulberry32(41);
  c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, s, s);
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; c.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const x = r() * s, y = r() * s, w = 8 + r() * 18; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 3, x + w, y); c.stroke(); }
  return cv;
}
// Cloven hoof print, pointing up the canvas.
export function trackTexture() {
  const s = 64, cv = canvas(s), c = cv.getContext('2d');
  c.fillStyle = '#17100a';
  for (const sx of [-1, 1]) {
    c.beginPath(); c.moveTo(32 + sx * 3, 56); c.bezierCurveTo(32 + sx * 24, 50, 32 + sx * 20, 18, 32 + sx * 5, 6); c.bezierCurveTo(32 + sx * 2, 22, 32 + sx * 2, 40, 32 + sx * 3, 56); c.closePath();
    c.strokeStyle = 'rgba(245,235,205,0.6)'; c.lineWidth = 5; c.lineJoin = 'round'; c.stroke(); c.fill();
  }
  return cv;
}
export function furTexture() {
  const s = 64, cv = canvas(s), c = cv.getContext('2d'), r = mulberry32(51);
  c.fillStyle = '#e0e0e0'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 300; i++) { const v = 170 + Math.floor(r() * 85); c.strokeStyle = `rgb(${v},${v},${v})`; const x = r() * s, y = r() * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3, y + 1); c.stroke(); }
  return cv;
}

// ---- HUD icons (inline SVG) ----
export const ICONS = {
  sense: '<svg viewBox="0 0 48 48"><path d="M4 26c6-9 13-13 20-13s14 4 20 13c-6 9-13 13-20 13S10 35 4 26z" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="24" cy="26" r="6.5" fill="#ff3030"/><path d="M17 12l-4-8m4 8l-7-3M31 12l4-8m-4 8l7-3" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/></svg>',
  call: '<svg viewBox="0 0 48 48"><path d="M6 20h8l16-9v26l-16-9H6z" fill="currentColor"/><path d="M35 17c3 3 3 11 0 14M40 12c6 6 6 18 0 24" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/></svg>',
  bait: '<svg viewBox="0 0 48 48"><path d="M24 15c-6-5-16-2-16 9 0 9 7 17 12 17 2 0 3-1 4-1s2 1 4 1c5 0 12-8 12-17 0-11-10-14-16-9z" fill="currentColor"/><path d="M24 15c0-5 2-8 6-10" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M27 9c4-3 8-2 9 0-3 3-7 3-9 0z" fill="#7ad04a"/></svg>',
  deer: '<svg viewBox="0 0 48 48"><path d="M18 22l-3-9m3 9l-8-5m8 5c2-2 10-2 12 0m0 0l3-9m-3 9l8-5" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M16 22c0 10 3 20 8 20s8-10 8-20z" fill="currentColor"/></svg>',
  wind: '<svg viewBox="0 0 48 48"><path d="M24 3l11 15h-7.5v25h-7V18H13z" fill="currentColor"/></svg>',
  disc: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13" rx="10" ry="5" fill="none" stroke="currentColor" stroke-width="2.4"/><ellipse cx="12" cy="12" rx="5" ry="2" fill="currentColor"/></svg>',
  basket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M5 5h14M6 5l4 9M18 5l-4 9M9 5l2 9M15 5l-2 9M5 14h14l-2 5H7z"/></svg>',
  solo: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="7" r="4.5"/><path d="M3 22c0-6 4-9 9-9s9 3 9 9z"/></svg>',
  host: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M7 7a7 7 0 000 10M17 7a7 7 0 010 10M3.5 4a11.5 11.5 0 000 16M20.5 4a11.5 11.5 0 010 16"/></svg>',
  join: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1.5 1.5M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1.5-1.5"/></svg>',
};
