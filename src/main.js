// App shell: menus, lobby, HUD, and the glue between the rules engine, network and view.
import { View } from './render.js';
import { Controls } from './input.js';
import { Sound } from './audio.js';
import { Game } from './game.js';
import { HostNet, ClientNet, makeCode } from './net.js';
import { generateWorld } from './world.js';
import { store, newProfile, loadout, shopItems, buy, loadPrefs, savePrefs } from './profile.js';
import { DISCS, THEMES, THEME_IDS, HOLE_OPTIONS, PLAYER_COLORS, SENSE_LEVELS, TOOLS, ZONES, gameAward, MAX_THROWS, FINAL_TURNS, WORLD_R, BASKET_POINTS, discSway, CRITTERS } from './data.js';
import { angDiff, escapeHtml as esc, lerp, clamp } from './util.js';
import { discArtUrl, ICONS } from './art.js';
import { Jukebox, parseYouTube } from './music.js';

const $ = (s) => document.querySelector(s);
const prefs = loadPrefs();
const sound = new Sound(prefs);
const view = new View($('#gl'), $('#overlay'));
const jukebox = new Jukebox(prefs, sound, $('#jukebox'));
$('#windArrow').innerHTML = ICONS.wind;
let profile = null;

const app = {
  inGame: false, isHost: false, online: false, myId: 'p0', net: null, game: null, lobby: null,
  state: null, pending: null, sentThrow: false, remote: null, shown: null, lastTurn: null,
  lastAimSent: 0, myHits: 0, myFatal: 0, cpuN: 0, paths: {},
};

const controls = new Controls($('#gl'), prefs, {
  onThrow: (a) => {
    if (!myTurn() || app.sentThrow) return;
    app.sentThrow = true; controls.enabled = false;
    send({ t: 'throw', a });
  },
  onPower: (p, on, ang = 0) => { const el = $('#power'); el.style.display = on ? 'block' : 'none'; el.style.transform = `rotate(${ang * 28}deg)`; $('#powerFill').style.height = Math.round(p * 100) + '%'; },
  onDisc: () => { sound.sfx('click'); drawDisc(); },
  sway: () => { const me = meP(); return me ? discSway(DISCS[me.bag[Math.min(controls.aim.disc, me.bag.length - 1)]]) : 0; },
  onSense: () => { const me = meP(); if (me && me.senseLeft > 0) send({ t: 'sense' });  },
  onTool: (kind) => { const me = meP(); if (me && me[kind + 'Left'] > 0) send({ t: 'tool', kind });  },
  onScores: () => {},
});
window.addEventListener('resize', () => view.resize());
window.addEventListener('pointerdown', () => { sound.unlock(); if (jukebox.items.length && !jukebox.wanted) jukebox.start(); });
document.addEventListener('pointerlockchange', updateGrab);

const meP = () => app.state && app.state.players.find((p) => p.id === app.myId);
const P = (id) => app.state && app.state.players.find((p) => p.id === id);
const myTurn = () => !!app.state && app.state.phase === 'turn' && app.state.turn === app.myId && !view.fl;

// ---------------------------------------------------------------- screens
function screen(html, cls = '') { $('#screen').innerHTML = html ? `<div class="card ${cls}">${html}</div>` : ''; }
function on(sel, fn, ev = 'click') { const el = $(sel); if (el) el.addEventListener(ev, fn); }

async function showProfiles() {
  const list = await store.list();
  screen(`
    <div class="logo"><div class="badge">${ICONS.deer}</div><div class="word">BUCK<b>SHOT</b></div></div>
    <h3>Profile</h3>
    <div class="list">${list.map((p) => `<div class="item"><b class="grow">${esc(p.name)}</b><span class="sub"><span class="pts">${p.points}</span> pts</span><button class="small" data-id="${p.id}">Play</button></div>`).join('')}</div>
    <h3>New profile</h3>
    <div class="row"><input id="pname" class="grow" maxlength="16" placeholder="Name" /><button id="pnew">Create</button></div>`);
  document.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', async () => { profile = await store.get(b.dataset.id); await store.setActiveId(profile.id); afterProfile(); }));
  const make = async () => { const n = $('#pname').value.trim(); if (!n) return; profile = newProfile(n); await store.save(profile); await store.setActiveId(profile.id); afterProfile(); };
  on('#pnew', make); on('#pname', (e) => e.key === 'Enter' && make(), 'keydown');
}
function afterProfile() {
  const code = new URLSearchParams(location.search).get('join');
  if (code && !app.usedLink) { app.usedLink = true; showJoin(code.toUpperCase().slice(0, 4), true); } else showMenu();
}

function showMenu() {
  screen(`
    <div class="logo"><div class="badge">${ICONS.deer}</div><div class="word">BUCK<b>SHOT</b></div></div>
    <button class="pchip" id="m-prof"><span class="dot" style="background:var(--orange)"></span><b>${esc(profile.name)}</b><span class="pts">${profile.points} pts</span></button>
    <div class="mbtns">
      <button class="mbtn main" id="m-solo">${ICONS.solo}<span>Single player</span></button>
      <button class="mbtn" id="m-host">${ICONS.host}<span>Host online</span></button>
      <button class="mbtn" id="m-join">${ICONS.join}<span>Join online</span></button>
    </div>
    <div class="mrow"><button id="m-shop">Shop</button><button id="m-set">Settings</button><button id="m-help">How to play</button></div>`, 'menu');
  on('#m-solo', () => openLobby(false)); on('#m-host', () => openLobby(true)); on('#m-join', () => showJoin(''));
  on('#m-shop', showShop); on('#m-set', showSettings); on('#m-help', showHelp); on('#m-prof', showProfiles);
}

function showHelp() {
  screen(`
    <h2>How to play</h2>
    <h3>Controls</h3>
    <table>
      <tr><td>Look</td><td>Mouse</td></tr>
      <tr><td>Change disc</td><td>Mouse wheel</td></tr>
      <tr><td>Throw</td><td>Hold <kbd>LMB</kbd>, pull back, flick forward past the start point. Longer pull and faster flick add speed. Flick sideways to curve.</td></tr>
      <tr><td>Stance</td><td>Hold <kbd>RMB</kbd>: left/right to lean, down to crouch. Release to lock.</td></tr>
      <tr><td>Deer sense</td><td><kbd>Space</kbd></td></tr>
      <tr><td>Call / bait</td><td><kbd>Q</kbd> / <kbd>E</kbd></td></tr>
    </table>
    <h3>Disc numbers</h3>
    <table>
      <tr><td>Speed</td><td>How hard it must be thrown. Fast discs go far at full power and fly badly when thrown soft.</td></tr>
      <tr><td>Glide</td><td>Time in the air. High glide carries further and gets pushed around by wind.</td></tr>
      <tr><td>Turn</td><td>Negative numbers drift right at high speed. A headwind makes it stronger.</td></tr>
      <tr><td>Fade</td><td>Hook to the left as the disc slows. High fade holds its line in a headwind and skips.</td></tr>
    </table>
    <h3>Rules</h3>
    <table>
      <tr><td>Goal</td><td>Hit a deer in the fewest throws. You throw from where your disc stops.</td></tr>
      <tr><td>Deer</td><td>Move after each round: into the wind, away from near misses, toward calls and bait.</td></tr>
      <tr><td>Penalty</td><td>Water or stuck in a tree: +2 throws.</td></tr>
      <tr><td>Baskets</td><td>Land in a basket to finish the hole for ${BASKET_POINTS} points. Flags mark them.</td></tr>
      <tr><td>Sway</td><td>The power bar shakes during the windup. Drivers shake most, putters not at all.</td></tr>
      <tr><td>First hit</td><td>3 rounds remain for everyone else.</td></tr>
      <tr><td>Animals</td><td>Squirrel ${CRITTERS.squirrel.pts}, rabbit ${CRITTERS.rabbit.pts}, bird ${CRITTERS.bird.pts}. The disc keeps flying.</td></tr>
      <tr><td>Ricochet</td><td>Two or more bounces off trees or rocks without a deer: 20 points each.</td></tr>
      <tr><td>Tracks</td><td>Hoof prints show where deer moved. They fade after 5 rounds.</td></tr>
      <tr><td>Calls</td><td>The nearest deer call at the start of each turn. Listen for direction and distance.</td></tr>
      <tr><td>Fatal</td><td>Fast hit to the head, neck or vitals. That deer is gone.</td></tr>
      <tr><td>Points</td><td>Fewer throws, hit zone, impact speed, trick shots.</td></tr>
    </table>
    <div class="row"><button id="back">Back</button></div>`);
  on('#back', showMenu);
}

function settingsHtml() {
  const sl = (k, label) => `<div><div class="row between"><span>${label}</span><span class="sub" id="v-${k}">${Math.round(prefs[k] * 100)}%</span></div><input type="range" id="r-${k}" min="0" max="1" step="0.01" value="${prefs[k]}"></div>`;
  return `<div class="col">${sl('ambience', 'Ambience')}${sl('music', 'Music')}${sl('sfx', 'Effects')}
    <div><div class="row between"><span>Mouse sensitivity</span><span class="sub" id="v-sens">${prefs.sens.toFixed(2)}x</span></div><input type="range" id="r-sens" min="0.3" max="2.5" step="0.05" value="${prefs.sens}"></div>
    <div><h3>YouTube playlist</h3>
      <textarea id="yt-urls" rows="4" placeholder="Video or playlist links, one per line">${esc((prefs.playlist || []).join('\n'))}</textarea>
      <div class="row" style="margin-top:8px"><button class="small" id="yt-save">Save and play</button><button class="ghost small" id="yt-clear">Built-in music</button><span class="sub" id="yt-msg"></span></div></div></div>`;
}
function bindSettings() {
  for (const k of ['ambience', 'music', 'sfx', 'sens']) on('#r-' + k, (e) => {
    prefs[k] = +e.target.value; savePrefs(prefs); sound.applyVolumes(); jukebox.volume();
    $('#v-' + k).textContent = k === 'sens' ? prefs.sens.toFixed(2) + 'x' : Math.round(prefs[k] * 100) + '%';
  }, 'input');
  on('#yt-save', () => {
    const lines = $('#yt-urls').value.split(/\s+/).filter(Boolean), good = lines.filter(parseYouTube);
    prefs.playlist = good; savePrefs(prefs); jukebox.setUrls(good);
    if (good.length) { jukebox.wanted = false; jukebox.start(); }
    $('#yt-msg').textContent = `${good.length} saved` + (lines.length > good.length ? `, ${lines.length - good.length} not recognised` : '');
  });
  on('#yt-clear', () => { prefs.playlist = []; savePrefs(prefs); jukebox.setUrls([]); $('#yt-urls').value = ''; $('#yt-msg').textContent = ''; });
}
function showSettings() {
  screen(`<h2>Settings</h2>${settingsHtml()}<div class="row" style="margin-top:16px"><button id="back">Done</button></div>`);
  bindSettings(); on('#back', showMenu);
}

function showShop() {
  const items = shopItems(profile).filter((i) => i.group !== 'Discs'), groups = [...new Set(items.map((i) => i.group))];
  const discs = Object.values(DISCS).sort((a, b) => a.price - b.price);
  screen(`<div class="row between"><h2>Shop</h2><div><span class="pts">${profile.points}</span> pts</div></div>
    <h3>Discs &middot; speed / glide / turn / fade</h3>
    <div class="shopgrid">${discs.map((d) => { const own = profile.discs.includes(d.id); return `<div class="dcard ${own ? 'owned' : ''}"><img src="${discArtUrl(d, 192)}" alt=""><div class="nm">${esc(d.name)}</div><div class="sub" style="min-height:0">${d.type}</div><span class="fn"><b>${d.speed}</b><b>${d.glide}</b><b>${d.turn}</b><b>${d.fade}</b></span><div class="sub">${esc(d.desc)}</div>${own ? '<span class="pts">In bag</span>' : `<button class="small" data-buy="disc:${d.id}" ${profile.points < d.price ? 'disabled' : ''}>${d.price} pts</button>`}</div>`; }).join('')}</div>
    ${groups.map((g) => `<h3>${g}</h3><div class="list">${items.filter((i) => i.group === g).map((i) => `<div class="item"><div style="width:34px;height:34px;flex:none">${ICONS[i.key] || ''}</div><div class="grow"><b>${esc(i.title)}</b><div class="sub">${esc(i.desc)}${i.now ? ' ' + esc(i.now) + '.' : ''}</div></div>${i.owned ? `<span class="sub">${i.ownedText || 'Owned'}</span>` : `<button class="small" data-buy="${i.key}" ${profile.points < i.price ? 'disabled' : ''}>${i.price} pts</button>`}</div>`).join('')}</div>`).join('')}
    <div class="row" style="margin-top:16px"><button id="back">Back</button></div>`);
  document.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', async () => { if (buy(profile, b.dataset.buy)) { sound.sfx('ding'); await store.save(profile); showShop(); } }));
  on('#back', showMenu);
}

// ---------------------------------------------------------------- lobby
function openLobby(online) {
  leaveNet();
  app.isHost = true; app.online = online; app.myId = 'p0'; app.cpuN = 0;
  app.lobby = { code: null, online, started: false, settings: { theme: 'summer', holes: 3, seed: 0 }, players: [{ id: 'p0', ...loadout(profile), cpu: false }] };
  if (!online) addCpu();
  else startHosting(0);
  showLobby();
}
function startHosting(tries) {
  const code = makeCode();
  app.net = new HostNet(code, {
    onOpen: (c) => { app.lobby.code = c; showLobby(); },
    onError: (e) => {
      if (e === 'code-taken' && tries < 5) { app.net.close(); startHosting(tries + 1); }
      else if (!app.lobby.code) { app.lobby.error = 'Could not open a room (' + e + ').'; showLobby(); }
    },
    onJoin: () => {},
    onData: (id, m) => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'join') {
        if (app.lobby.started || app.lobby.players.length >= 6) { app.net.send(id, { t: 'reject', why: app.lobby.started ? 'Game already started.' : 'Game is full.' }); return; }
        const lo = m.lo || {};
        app.lobby.players.push({ id, name: String(lo.name || 'Hunter').slice(0, 16), bag: Array.isArray(lo.bag) ? lo.bag.filter((d) => DISCS[d]).slice(0, 12) : [], senseLvl: lo.senseLvl | 0, callLvl: lo.callLvl | 0, baits: lo.baits | 0, cpu: false });
        pushLobby();
      } else if (app.game) app.game.action(id, { ...m, host: false });
    },
    onLeave: (id) => {
      if (app.game) app.game.dropPlayer(id);
      else { app.lobby.players = app.lobby.players.filter((p) => p.id !== id); pushLobby(); }
    },
  });
}
function addCpu() {
  if (app.lobby.players.length >= 6) return;
  const names = ['Bucky', 'Doe-reen', 'Sir Antlers', 'Camo Carl', 'Venison Val', 'Elmer'];
  const used = app.lobby.players.map((p) => p.name);
  const name = names.find((n) => !used.includes(n)) || 'CPU';
  app.lobby.players.push({ id: 'cpu' + ++app.cpuN, name, cpu: true, bag: [], senseLvl: 0, callLvl: 0, baits: 0 });
}
function pushLobby() {
  app.lobby.players.forEach((p, i) => (p.color = PLAYER_COLORS[i]));
  if (app.net && app.isHost) for (const p of app.lobby.players) if (!p.cpu && p.id !== 'p0') app.net.send(p.id, { t: 'lobby', lobby: app.lobby, you: p.id });
  if (!app.inGame) showLobby();
}
function showLobby() {
  const L = app.lobby, host = app.isHost;
  L.players.forEach((p, i) => (p.color = p.color || PLAYER_COLORS[i]));
  const link = L.code ? `${location.origin}${location.pathname}?join=${L.code}` : '';
  screen(`
    <h2>${L.online ? 'Online game' : 'Single player'}</h2>
    ${L.online ? (L.code ? `<div class="row between"><div><div class="sub">Game code</div><div class="code">${L.code}</div></div>${host ? '<button class="ghost small" id="copy">Copy invite link</button>' : ''}</div>` : `<p>${L.error ? `<span class="err">${esc(L.error)}</span>` : 'Opening a room...'}</p>`) : ''}
    <h3>Players (${L.players.length}/6)</h3>
    <div class="list">${L.players.map((p) => `<div class="item"><span class="dot" style="background:${p.color}"></span><b class="grow">${esc(p.name)}${p.id === app.myId ? ' (you)' : ''}</b><span class="sub">${p.cpu ? 'CPU' : p.id === 'p0' ? 'Host' : 'Online'}</span>${host && p.id !== 'p0' ? `<button class="ghost small" data-kick="${p.id}">Remove</button>` : ''}</div>`).join('')}</div>
    ${host ? `<div class="row" style="margin-top:8px"><button class="ghost small" id="cpu" ${L.players.length >= 6 ? 'disabled' : ''}>Add CPU</button></div>` : ''}
    <h3>Course</h3>
    <div class="row">
      <select id="theme" class="grow" ${host ? '' : 'disabled'}>${THEME_IDS.map((id) => `<option value="${id}" ${L.settings.theme === id ? 'selected' : ''}>${THEMES[id].name} (${THEMES[id].season})</option>`).join('')}</select>
      <select id="holes" ${host ? '' : 'disabled'}>${HOLE_OPTIONS.map((h) => `<option value="${h}" ${L.settings.holes === h ? 'selected' : ''}>${h} hole${h > 1 ? 's' : ''}</option>`).join('')}</select>
    </div>
    <div class="row" style="margin-top:18px">${host ? `<button id="go" ${L.players.length < 2 || (L.online && !L.code) ? 'disabled' : ''}>Start</button>` : '<span class="sub">Waiting for host</span>'}<button class="ghost" id="back">Leave</button></div>`);
  on('#back', () => { leaveNet(); showMenu(); });
  if (!host) return;
  on('#copy', () => { navigator.clipboard?.writeText(link); $('#copy').textContent = 'Copied!'; });
  on('#cpu', () => { addCpu(); pushLobby(); });
  on('#theme', (e) => { L.settings.theme = e.target.value; pushLobby(); }, 'change');
  on('#holes', (e) => { L.settings.holes = +e.target.value; pushLobby(); }, 'change');
  document.querySelectorAll('[data-kick]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.kick;
    L.players = L.players.filter((p) => p.id !== id);
    if (app.net && !id.startsWith('cpu')) { app.net.send(id, { t: 'reject', why: 'Removed by host.' }); setTimeout(() => app.net && app.net.kick(id), 300); }
    pushLobby();
  }));
  on('#go', startGame);
}

function showJoin(code, auto) {
  screen(`<h2>Join online</h2>
    <div class="row"><input id="code" maxlength="4" value="${esc(code)}" placeholder="CODE" style="text-transform:uppercase;font-size:28px;width:150px;letter-spacing:6px;text-align:center" /><button id="join">Join</button><button class="ghost" id="back">Back</button></div>
    <div class="err" id="jerr"></div>`);
  const go = () => {
    const c = $('#code').value.trim().toUpperCase();
    if (c.length !== 4) return;
    $('#jerr').textContent = 'Connecting...'; $('#join').disabled = true;
    leaveNet();
    app.isHost = false; app.online = true;
    const fail = (msg) => { leaveNet(); if (!$('#jerr')) showJoin(c); $('#jerr').textContent = msg; $('#join').disabled = false; };
    const timer = setTimeout(() => !app.lobby && fail('Could not connect.'), 15000);
    app.net = new ClientNet(c, {
      onOpen: () => app.net.send({ t: 'join', lo: loadout(profile) }),
      onData: (m) => { clearTimeout(timer); handle(m); },
      onClose: () => {
        clearTimeout(timer);
        if (app.state && app.state.phase === 'gameEnd') return; // the final scores stay up
        const was = app.inGame || app.lobby; exitGame(); if (was) { showMenu(); alertCard('Disconnected', 'Lost connection to host.'); }
      },
      onError: (e) => { clearTimeout(timer); if (!app.inGame && !app.lobby) fail(e === 'no-game' ? 'No game with that code.' : 'Connection problem: ' + e); },
    });
  };
  on('#join', go); on('#back', () => { leaveNet(); showMenu(); });
  on('#code', (e) => e.key === 'Enter' && go(), 'keydown');
  if (auto && code.length === 4) go();
}
function alertCard(title, text) {
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card" style="width:min(440px,92vw)"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button id="ok">OK</button></div></div>`;
  $('#ok').addEventListener('click', () => $('#modal').classList.add('hidden'));
}
function leaveNet() {
  if (app.net) { app.net.close(); app.net = null; }
  if (app.game) { app.game.token = -1; app.game.emit = () => {}; app.game.delay = () => {}; app.game = null; }
  app.lobby = null;
}

// ---------------------------------------------------------------- host / client plumbing
function startGame() {
  const L = app.lobby;
  L.started = true;
  L.settings.seed = (Math.random() * 2 ** 31) | 0;
  app.game = new Game({
    settings: { ...L.settings },
    players: L.players.map((p) => ({ ...p })),
    emit: (msg, except) => {
      if (app.net) app.net.broadcast(msg, except);
      if (except !== app.myId) Promise.resolve().then(() => handle(msg));
    },
  });
  app.game.start();
}
function send(a) {
  if (app.isHost) app.game && app.game.action(app.myId, { ...a, host: true });
  else app.net && app.net.send(a);
}

function handle(m) {
  if (!m || !m.t) return;
  if (m.t === 'lobby') { app.lobby = m.lobby; app.myId = m.you; if (!app.inGame) showLobby(); return; }
  if (m.t === 'reject') { leaveNet(); showMenu(); alertCard('Could not join', m.why || 'Rejected by host.'); return; }
  if (m.t === 'aim') { app.remote = { pid: m.pid, ...m.a }; return; }
  // Anything else means the last throw is over, even if our playback is lagging.
  if (view.fl && m.t !== 'throw') view.endFlight();
  switch (m.t) {
    case 'hole': enterGame(); loadHole(m.state); break;
    case 'state': applyState(m.state); break;
    case 'throw': startThrow(m); break;
    case 'sense': {
      applyState(m.state);
      const pl = P(m.pid);
      view.startSense({ x: pl.x, z: pl.z }, m.range, 6);
      sound.sfx('sense');
      if (m.pid !== app.myId) toast('Deer sense');
      break;
    }
    case 'tool': {
      applyState(m.state);
      sound.sfx(m.kind);
      if (m.pid !== app.myId) toast(m.kind === 'call' ? 'Deer call' : 'Bait placed');
      else if (m.kind === 'bait') { profile.baits = Math.max(0, (profile.baits | 0) - 1); store.save(profile); }
      break;
    }
    case 'cycle': {
      const oldWind = app.state && app.state.wind;
      applyState(m.state);
      view.moveDeer(m.moved);
      sound.sfx('hoof');
      if (oldWind && (Math.abs(angDiff(oldWind.dir, m.state.wind.dir)) > 0.05 || oldWind.speed !== m.state.wind.speed)) toast('Wind changed');
      break;
    }
    case 'holeEnd': applyState(m.state); showHoleEnd(false); break;
    case 'gameEnd': applyState(m.state); finishGame(m); break;
  }
}

// ---------------------------------------------------------------- in game
function enterGame() {
  if (app.inGame) return;
  app.inGame = true; app.myHits = 0; app.myFatal = 0;
  screen(''); $('#hud').classList.remove('hidden'); $('#modal').classList.add('hidden');
  controls.setActive(true);
  controls.aim.yaw = 0; controls.aim.pitch = 0.08; controls.aim.crouch = 0; controls.aim.lean = 0; controls.aim.disc = 0;
  updateGrab();
}
function exitGame() {
  leaveNet();
  app.inGame = false; app.state = null; app.pending = null;
  controls.setActive(false); controls.enabled = false;
  view.endFlight(); view.sense = null; $('#gl').style.filter = '';
  $('#hud').classList.add('hidden'); $('#modal').classList.add('hidden');
}
function showPause() {
  if (document.pointerLockElement) document.exitPointerLock();
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card" style="width:min(520px,92vw)"><h2>Menu</h2>${settingsHtml()}<div class="row between" style="margin-top:18px"><button id="resume">Resume</button><button class="ghost" id="quit">Leave game</button></div></div>`;
  bindSettings();
  on('#resume', () => { $('#modal').classList.add('hidden'); updateGrab(); });
  on('#quit', confirmLeave);
  updateGrab();
}
$('#leave').addEventListener('click', showPause);
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || !app.inGame || document.pointerLockElement) return;
  const m = $('#modal');
  if (m.classList.contains('hidden')) showPause(); else if ($('#resume')) { m.classList.add('hidden'); updateGrab(); }
});
function confirmLeave() {
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card" style="width:min(440px,92vw)"><h2>Leave game?</h2><p>${app.isHost && app.online ? 'This ends the game for everyone.' : 'A CPU takes over for you.'}</p><div class="row"><button id="yes">Leave</button><button class="ghost" id="no">Keep playing</button></div></div>`;
  $('#yes').addEventListener('click', () => { exitGame(); showMenu(); });
  $('#no').addEventListener('click', showPause);
}

function loadHole(state) {
  $('#modal').classList.add('hidden');
  const world = generateWorld(state.holeSeed, state.settings.theme);
  view.loadWorld(world);
  sound.setAmbience(world.theme.amb);
  app.state = null; app.lastTurn = null; app.remote = null; app.shown = null; app.paths = {};
  buildMapImage(world);
  applyState(state);
  toast(`${state.deer.length} deer`);
}

function applyState(s) {
  app.state = s;
  const turning = s.phase === 'turn';
  view.setState(s, turning ? s.turn : null);
  if (!view.fl) view.critT = s.ct || 0;
  view.critGone = new Set(s.critGone || []);
  const key = turning ? s.turn + ':' + s.cycle + ':' + s.hole + ':' + (P(s.turn) || {}).throws : null;
  if (turning && key !== app.lastTurn) {
    app.lastTurn = key; app.sentThrow = false; app.remote = null;
    const pl = P(s.turn);
    // Start level, facing the way the last throw went.
    const lp = (app.paths[s.turn] || []).at(-1), ldx = lp ? lp[lp.length - 2] - lp[0] : 0, ldz = lp ? lp[lp.length - 1] - lp[1] : 0;
    const face = ldx * ldx + ldz * ldz > 1 ? Math.atan2(-ldx, -ldz) : null;
    if (s.turn === app.myId) {
      controls.bagSize = pl.bag.length; controls.aim.disc = Math.min(controls.aim.disc, pl.bag.length - 1);
      controls.aim.pull = 0; controls.aim.pitch = 0.05; if (face !== null) controls.aim.yaw = face;
      sound.sfx('turn');
      if (pl.finalTurns === 1) announce('Final round');
    } else app.shown = { yaw: face !== null ? face : app.shown && app.shown.pid === s.turn ? app.shown.yaw : Math.atan2(pl.x, pl.z), pitch: 0.05, crouch: 0, lean: 0, pull: 0, disc: 0, pid: s.turn };
    // The three nearest deer give a short call, placed where they stand.
    s.deer.filter((d) => d.alive).map((d) => [Math.hypot(d.x - pl.x, d.z - pl.z), d]).sort((a, b) => a[0] - b[0]).slice(0, 3)
      .forEach(([, d], i) => sound.deerCall(d.x, view.world.heightAt(d.x, d.z) + 1.5, d.z, 0.5 + i * 1.9, d.buck));
  }
  controls.enabled = myTurn() && !app.sentThrow;
  if (!controls.enabled && controls.charging) controls.cancel();
  drawHud();
}

function startThrow(m) {
  app.pending = m.state;
  controls.enabled = false; controls.cancel();
  const pl = P(m.pid), mine = m.pid === app.myId, hit = m.res.hit;
  sound.sfx('throw');
  if (!mine) app.remote = { ...(app.remote || {}), pid: m.pid, disc: Math.max(0, pl.bag.indexOf(m.res.disc)) };
  if (app.state) { app.state.phase = 'flight'; view.setState(app.state, null); }
  drawHud();
  view.startFlight(m, {
    onEvent: (e) => {
      const v = e.s / 14, pos = { x: e.x, y: e.y, z: e.z }, th = view.world.theme;
      const at = (c, n, sp) => view.puff(new THREEV(pos.x, pos.y, pos.z), c, n, sp);
      if (e.k === 'trunk') { sound.sfx('trunk', v); at(th.trunk, 5, 4); }
      else if (e.k === 'rock') { sound.sfx('rock', v); at(th.rock, 4, 4); }
      else if (e.k === 'ground') { sound.sfx('ground', v); at(th.ground[1], 4, 3); }
      else if (e.k === 'branch') { sound.sfx('branch', v); at((th.canopy.oak || [0x448844])[0], 6, 4); }
      else if (e.k === 'stuck') sound.sfx('stuck');
      else if (e.k === 'critter') {
        const c = view.world.critters[e.i], info = CRITTERS[c.k];
        view.critGone.add(e.i); sound.sfx('squeak'); at(c.k === 'bird' ? 0x5a8af0 : 0xc8b090, 10, 5);
        toast(`${info.label} +${info.pts}`);
      }
      else if (e.k === 'basket') { sound.sfx('basket'); at(0xffd23a, 10, 5); }
      else if (e.k === 'splash') { sound.sfx('splash'); at(0xd8f0ff, 16, 7); }
      else if (e.k === 'waterskip') { sound.sfx('waterskip'); at(0xd8f0ff, 6, 4); }
      else if (e.k === 'dome') { sound.sfx('dome'); at(0x9fe8ff, 10, 6); }
      else if (e.k === 'deer' && hit) {
        view.deerHit(hit.deerId, hit.fatal, hit.dir, hit.speed);
        sound.sfx(hit.fatal ? 'fatal' : 'bleat');
        showHit(pl, hit);
      }
    },
    onDone: () => {
      const sm = m.traj.samples, pts = [];
      for (let q = 0; q < sm.length; q += 30) pts.push(sm[q] / 50, sm[q + 2] / 50);
      pts.push(sm[sm.length - 6] / 50, sm[sm.length - 4] / 50);
      (app.paths[m.pid] || (app.paths[m.pid] = [])).push(pts);
      const r = m.res, who = mine ? '' : esc(pl.name) + ': ';
      if (r.outcome === 'water') { toast(`${who}Water +${r.penalty}`); sound.sfx('sad'); }
      else if (r.outcome === 'stuck') { toast(`${who}Stuck in tree +${r.penalty}`); sound.sfx('sad'); }
      else if (r.outcome === 'basket') { toast(`${who}Basket +${r.points}`); sound.sfx('ding'); }
      else if (!hit) toast(`${who}${r.dist} m`);
      if (r.rico) toast(`Ricochet x${r.rico.n} +${r.rico.pts}`);
      if (mine && hit) { app.myHits++; if (hit.fatal) app.myFatal++; }
      if (app.pending) { const s = app.pending; app.pending = null; s.phase = s.phase === 'flight' ? 'flight' : s.phase; applyState(s); }
    },
  });
}
// Tiny vector shim so this file does not need three.js.
function THREEV(x, y, z) { return { x, y, z, clone() { return this; } }; }

function showHit(pl, h) {
  const el = $('#hitcard'), z = ZONES[h.zone];
  el.innerHTML = `<div class="big">${h.fatal ? 'FATAL! ' : ''}${esc(z.label)}</div><div class="sub" style="margin-bottom:6px">${esc(pl.name)} &middot; ${h.speed} m/s</div>
    <div class="ln"><span>Throws</span><span>+${h.throwPts}</span></div><div class="ln"><span>${esc(z.label)}</span><span>+${h.zonePts}</span></div><div class="ln"><span>Impact speed</span><span>+${h.speedPts}</span></div>
    ${h.bonuses.map((b) => `<div class="ln"><span>${esc(b[0])}</span><span>+${b[1]}</span></div>`).join('')}<div class="tot">${h.points} points</div>`;
  el.classList.remove('hidden');
  clearTimeout(showHit.t); showHit.t = setTimeout(() => el.classList.add('hidden'), h.fatal ? 5200 : 3800);
  if (h.first) setTimeout(() => announce(FINAL_TURNS + ' rounds remaining'), 1500);
}
function announce(text) {
  const el = $('#alert'); el.textContent = text;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

function toast(html) {
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = html;
  const box = $('#toasts'); box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.remove(), 3600);
}
function updateGrab() { $('#grab').classList.toggle('hidden', !app.inGame || controls.locked || !$('#modal').classList.contains('hidden')); }

function drawHud() {
  const s = app.state; if (!s) return;
  const order = s.order.map(P);
  const sc = `<div class="hd"><span>HOLE ${s.hole + 1}/${s.settings.holes}</span><span>ROUND ${s.cycle + 1}</span></div>` + order.map((p) => {
    const pips = p.finalTurns !== null && !p.done ? `<span class="pips">${[0, 1, 2].map((i) => `<i class="${i < p.finalTurns ? 'on' : ''}"></i>`).join('')}</span>` : '';
    const st = p.hit ? `<span class="th got">${ICONS.deer}${p.hit.throws}</span>` : p.basket ? `<span class="th got">${ICONS.basket}${p.basket.throws}</span>` : `${pips}<span class="th ${p.done ? 'out' : ''}">${ICONS.disc}${p.throws}</span>`;
    return `<div class="sr ${p.id === s.turn ? 'turn' : ''} ${p.id === app.myId ? 'me' : ''}" style="--c:${p.color}"><span class="pd"></span><span class="nm">${esc(p.name)}</span><span class="st">${st}</span><span class="tot">${p.total}</span></div>`;
  }).join('');
  if (sc !== drawHud.sc) $('#scores').innerHTML = drawHud.sc = sc;
  const tp = s.turn && P(s.turn), me = (s.turn && P(s.turn)) || meP();
  const chip = (c, t, sub) => `<div class="chip">${c ? `<span class="pd" style="background:${c}"></span>` : ''}<span>${t}</span>${sub ? `<em>${sub}</em>` : ''}</div>`;
  let b = '';
  if (s.phase === 'turn' && tp) b = s.turn === app.myId ? chip(tp.color, 'Your throw') : chip(tp.color, esc(tp.name));
  else if (s.phase === 'intro') b = chip('', `Hole ${s.hole + 1}`, THEMES[s.settings.theme].name);
  else if (s.phase === 'cycle') b = chip('', 'Deer moving');
  else if (s.phase === 'flight' && tp && s.turn !== app.myId) b = chip(tp.color, esc(tp.name));
  if (b !== drawHud.b) $('#banner').innerHTML = drawHud.b = b;
  const wk = s.wind.speed / 9;
  $('#windText').innerHTML = `<b>${s.wind.speed.toFixed(1)}</b> m/s`;
  $('#wind').style.setProperty('--w', wk < 0.34 ? '#9fe8ff' : wk < 0.67 ? '#ffd23a' : '#ff6a3a');
  document.querySelectorAll('#windBars i').forEach((el, i) => el.classList.toggle('on', s.wind.speed > 0.2 && i <= Math.floor(wk * 4.99)));
  if (me) {
    const sn = SENSE_LEVELS[me.senseLvl];
    const tile = (icon, key, n, sub) => `<div class="ab ${n ? '' : 'off'}"><div class="ic">${ICONS[icon]}</div><span class="cnt">${n}</span><kbd>${key}</kbd><span class="lb">${sub}</span></div>`;
    $('#abilities').innerHTML = tile('sense', 'SPACE', me.senseLeft, sn.range + ' m') + (me.callLvl ? tile('call', 'Q', me.callLeft, TOOLS.call.range + ' m') : '') + (me.baitLeft ? tile('bait', 'E', me.baitLeft, TOOLS.bait.range + ' m') : '');
  }
  drawDisc();
  updateGrab();
}
function drawDisc() {
  const s = app.state; if (!s) return;
  const mine = s.turn === app.myId || !s.turn, pl = mine ? meP() : P(s.turn);
  if (!pl) return;
  const idx = Math.min(mine ? controls.aim.disc : (app.remote && app.remote.pid === pl.id ? app.remote.disc | 0 : 0), pl.bag.length - 1);
  const d = DISCS[pl.bag[idx]];
  $('#disc').innerHTML = `<img class="art" src="${discArtUrl(d, 192)}" alt=""><div><div class="nm">${esc(d.name)}</div><div class="ty">${d.type}</div>
    <div class="st"><span><b>${d.speed}</b>speed</span><span><b>${d.glide}</b>glide</span><span><b>${d.turn}</b>turn</span><span><b>${d.fade}</b>fade</span></div></div>
    <div class="bag">${pl.bag.map((id, i) => `<img class="${i === idx ? 'on' : ''}" src="${discArtUrl(DISCS[id], 48)}" alt="">`).join('')}</div>`;
}

// ---------------------------------------------------------------- minimap
const mm = { cv: $('#minimap'), img: null };
function buildMapImage(world) {
  const S = 500, R = WORLD_R, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), id = c.createImageData(S, S), th = world.theme;
  const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  const lo = rgb(th.ground[0]), hi = rgb(th.ground[2]), wt = rgb(th.water), dr = rgb(th.dirt || th.sand);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = -R + ((i + 0.5) / S) * 2 * R, z = -R + ((j + 0.5) / S) * 2 * R, k = (j * S + i) * 4;
    if (x * x + z * z > R * R) continue;
    const h = world.heightAt(x, z);
    let col;
    if (h < world.waterLevel) col = wt;
    else {
      const t = clamp((h - world.waterLevel) / 45, 0, 1);
      col = [lerp(lo[0], hi[0], t), lerp(lo[1], hi[1], t), lerp(lo[2], hi[2], t)];
      const tr = world.trailAt(x, z);
      if (tr < 0.03) col = dr;
    }
    id.data[k] = col[0] * 0.8; id.data[k + 1] = col[1] * 0.8; id.data[k + 2] = col[2] * 0.8; id.data[k + 3] = 255;
  }
  c.putImageData(id, 0, 0);
  mm.img = cv;
}
function drawMinimap(pov, yaw) {
  const c = mm.cv.getContext('2d'), W = mm.cv.width, half = W / 2, RANGE = 320, k = half / RANGE, s = app.state;
  c.clearRect(0, 0, W, W);
  c.save();
  c.beginPath(); c.arc(half, half, half, 0, 6.283); c.clip();
  c.fillStyle = '#101810'; c.fillRect(0, 0, W, W);
  c.translate(half, half); c.rotate(yaw); c.scale(k, k); c.translate(-pov.x, -pov.z);
  if (mm.img) { c.imageSmoothingEnabled = true; c.drawImage(mm.img, -WORLD_R, -WORLD_R, 2 * WORLD_R, 2 * WORLD_R); }
  c.strokeStyle = 'rgba(159,232,255,0.9)'; c.lineWidth = 3 / k; c.beginPath(); c.arc(0, 0, WORLD_R, 0, 6.283); c.stroke();
  for (const bk of view.world.baskets || []) { c.fillStyle = '#ffd23a'; c.strokeStyle = '#1a1a14'; c.lineWidth = 2 / k; c.beginPath(); c.rect(bk.x - 5 / k, bk.z - 5 / k, 10 / k, 10 / k); c.fill(); c.stroke(); }
  // start clearing
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2 / k; c.beginPath(); c.arc(0, 0, 14, 0, 6.283); c.stroke();
  // this player's throws, newest brightest
  const paths = app.paths[pov.id] || [];
  c.lineCap = 'round'; c.lineJoin = 'round';
  paths.forEach((pts, i) => {
    const age = paths.length - 1 - i; if (age > 7) return;
    c.strokeStyle = `rgba(255,255,255,${0.9 * Math.pow(0.62, age)})`; c.lineWidth = (age ? 2.5 : 3.5) / k;
    c.beginPath(); for (let q = 0; q < pts.length; q += 2) q ? c.lineTo(pts[q], pts[q + 1]) : c.moveTo(pts[q], pts[q + 1]); c.stroke();
    c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(pts[0], pts[1], 3 / k, 0, 6.283); c.fill();
  });
  for (const l of s.lures || []) if (l.kind === 'bait') { c.fillStyle = '#e04030'; c.beginPath(); c.arc(l.x, l.z, 5 / k, 0, 6.283); c.fill(); }
  for (const p of s.players) if (p.id !== pov.id) { c.fillStyle = p.color; c.strokeStyle = '#000'; c.lineWidth = 1.5 / k; c.beginPath(); c.arc(p.x, p.z, 6 / k, 0, 6.283); c.fill(); c.stroke(); }
  c.restore();
  // you, always pointing up
  c.fillStyle = pov.color; c.strokeStyle = '#fff'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(half, half - 16); c.lineTo(half + 11, half + 12); c.lineTo(half, half + 5); c.lineTo(half - 11, half + 12); c.closePath(); c.fill(); c.stroke();
  // north marker
  const nx = half + Math.sin(yaw) * (half - 16), ny = half - Math.cos(yaw) * (half - 16);
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.arc(nx, ny, 13, 0, 6.283); c.fill();
  c.fillStyle = '#ff6a4a'; c.font = '900 18px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 1);
}

function scoreTable(s, holeCol) {
  const rows = s.players.slice().sort((a, b) => b.total - a.total);
  return `<table><tr><th>#</th><th>Hunter</th>${holeCol ? '<th>This hole</th><th class="num">Throws</th><th class="num">Points</th>' : ''}<th class="num">Total</th></tr>
    ${rows.map((p, i) => `<tr><td>${i + 1}</td><td><span class="dot" style="background:${p.color};display:inline-block;margin-right:6px"></span>${esc(p.name)}${p.id === app.myId ? ' (you)' : ''}</td>${holeCol ? `<td>${p.hit ? (p.hit.fatal ? 'Fatal ' : '') + ZONES[p.hit.zone].label : p.basket ? 'Basket' : 'No deer'}</td><td class="num">${p.throws}</td><td class="num">${(p.hit ? p.hit.points : p.basket ? p.basket.points : 0) + (p.extra || 0)}</td>` : ''}<td class="num"><b>${p.total}</b></td></tr>`).join('')}</table>`;
}
function showHoleEnd() {
  const s = app.state;
  if (document.pointerLockElement) document.exitPointerLock();
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card"><h2>Hole ${s.hole + 1} complete</h2>${scoreTable(s, true)}<div class="row">${app.isHost ? '<button id="next">Next hole</button>' : '<span class="sub">Waiting for host</span>'}</div></div>`;
  on('#next', () => { $('#next').disabled = true; send({ t: 'next' }); });
  updateGrab();
}
async function finishGame(m) {
  const s = app.state, rank = m.ranking.indexOf(app.myId), me = meP();
  const award = gameAward(rank, s.settings.holes, me.total);
  profile.points += award;
  profile.stats.games++; if (rank === 0) profile.stats.wins++;
  profile.stats.deer += app.myHits; profile.stats.fatal += app.myFatal; profile.stats.best = Math.max(profile.stats.best, me.total);
  await store.save(profile);
  if (document.pointerLockElement) document.exitPointerLock();
  sound.sfx('ding');
  const win = P(m.ranking[0]);
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card"><h2>${rank === 0 ? 'You win' : esc(win.name) + ' wins'}</h2>${scoreTable(s, true)}
    <p>${['1st', '2nd', '3rd', '4th', '5th', '6th'][rank]} place: <span class="pts">+${award}</span> pts (<span class="pts">${profile.points}</span> total)</p>
    <div class="row"><button id="done">Main menu</button><button class="ghost" id="shop">Shop</button></div></div>`;
  on('#done', () => { exitGame(); showMenu(); });
  on('#shop', () => { exitGame(); showShop(); });
  updateGrab();
}

// ---------------------------------------------------------------- frame loop
let last = performance.now(), menuAng = 0, frameN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const s = app.state;
  if (app.inGame && s && view.world) {
    if (!view.fl) {
      const turning = s.phase === 'turn', tp = turning && P(s.turn);
      if (tp && s.turn !== app.myId) {
        // Spectating: ease towards what the active player is doing.
        const sh = app.shown || (app.shown = { yaw: 0, pitch: 0.05, crouch: 0, lean: 0, pull: 0, disc: 0, pid: s.turn });
        const r = app.remote && app.remote.pid === s.turn ? app.remote : null;
        if (r) {
          const k = 1 - Math.exp(-dt * 12);
          sh.yaw += angDiff(r.yaw, sh.yaw) * k; sh.pitch = lerp(sh.pitch, r.pitch, k);
          sh.crouch = lerp(sh.crouch, r.crouch || 0, k); sh.lean = lerp(sh.lean, r.lean || 0, k); sh.pull = lerp(sh.pull, r.pull || 0, k);
          if (sh.disc !== (r.disc | 0)) { sh.disc = r.disc | 0; drawDisc(); }
        }
        view.aimCamera(tp, sh, tp.bag[Math.min(sh.disc, tp.bag.length - 1)]);
      } else {
        const me = meP();
        if (me) {
          view.aimCamera(me, controls.aim, me.bag[Math.min(controls.aim.disc, me.bag.length - 1)]);
          view.hand.visible = turning;
          if (turning && now - app.lastAimSent > 80) {
            app.lastAimSent = now;
            const a = controls.aim;
            send({ t: 'aim', a: { yaw: +a.yaw.toFixed(3), pitch: +a.pitch.toFixed(3), crouch: +a.crouch.toFixed(2), lean: +a.lean.toFixed(2), pull: +a.pull.toFixed(2), disc: a.disc } });
          }
        }
      }
    }
    // Wind arrow relative to where the camera is looking: up = blowing the way you face.
    const yaw = view.camera.rotation.y, wx = Math.cos(s.wind.dir), wz = Math.sin(s.wind.dir);
    const wf = -Math.sin(yaw) * wx - Math.cos(yaw) * wz, wr = Math.cos(yaw) * wx - Math.sin(yaw) * wz;
    $('#windArrow').style.transform = `rotate(${Math.atan2(wr, wf)}rad)`;
    if (frameN++ % 2 === 0) {
      const povP = (s.turn && P(s.turn)) || meP();
      if (povP) drawMinimap(povP, view.camera.rotation.y);
    }
    const a = controls.aim;
    $('#stance').style.display = myTurn() ? 'block' : 'none';
    $('#mCrouch').style.width = Math.round(a.crouch * 100) + '%';
    { const lw = Math.abs(a.lean) * 50; $('#mLean').style.cssText = `width:${lw}%;left:${a.lean < 0 ? 50 - lw : 50}%`; }
    $('#crosshair').style.display = myTurn() ? 'block' : 'none';
  } else if (view.world) {
    // Menu backdrop: a slow orbit over the clearing.
    menuAng += dt * 0.05;
    const h = view.world.heightAt(0, 0);
    view.camera.position.set(Math.cos(menuAng) * 70, h + 26, Math.sin(menuAng) * 70);
    view.camera.lookAt(0, h + 6, 0);
    view.hand.visible = false;
  }
  controls.tick();
  { const c = view.camera, r = c.rotation, cp = Math.cos(r.x); sound.listen(c.position.x, c.position.y, c.position.z, -Math.sin(r.y) * cp, Math.sin(r.x), -Math.cos(r.y) * cp); }
  view.update(dt);
}

if (import.meta.env.DEV) window.__bs = { app, controls, view, send, handle };

// ---------------------------------------------------------------- boot
(async function boot() {
  view.loadWorld(generateWorld(20261, 'summer'));
  requestAnimationFrame(frame);
  const id = await store.getActiveId();
  profile = id ? await store.get(id) : null;
  if (profile) afterProfile(); else showProfiles();
})();
