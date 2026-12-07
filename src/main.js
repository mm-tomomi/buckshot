// App shell: menus, lobby, HUD, and the glue between the rules engine, network and view.
import { View } from './render.js';
import { Controls } from './input.js';
import { Sound } from './audio.js';
import { Game } from './game.js';
import { HostNet, ClientNet, makeCode } from './net.js';
import { generateWorld } from './world.js';
import { store, newProfile, loadout, shopItems, buy, loadPrefs, savePrefs } from './profile.js';
import { DISCS, THEMES, THEME_IDS, HOLE_OPTIONS, PLAYER_COLORS, SENSE_LEVELS, TOOLS, ZONES, gameAward, MAX_THROWS } from './data.js';
import { angDiff, escapeHtml as esc, lerp } from './util.js';

const $ = (s) => document.querySelector(s);
const prefs = loadPrefs();
const sound = new Sound(prefs);
const view = new View($('#gl'), $('#overlay'));
let profile = null;

const app = {
  inGame: false, isHost: false, online: false, myId: 'p0', net: null, game: null, lobby: null,
  state: null, pending: null, sentThrow: false, remote: null, shown: null, lastTurn: null,
  lastAimSent: 0, myHits: 0, myFatal: 0, cpuN: 0,
};

const controls = new Controls($('#gl'), prefs, {
  onThrow: (a) => {
    if (!myTurn() || app.sentThrow) return;
    app.sentThrow = true; controls.enabled = false;
    send({ t: 'throw', a });
  },
  onPower: (p, on) => { $('#power').style.display = on ? 'block' : 'none'; $('#powerFill').style.height = Math.round(p * 100) + '%'; },
  onDisc: () => { sound.sfx('click'); drawDisc(); },
  onSense: () => { const me = meP(); if (me && me.senseLeft > 0) send({ t: 'sense' }); else toast('No deer sense left this hole'); },
  onTool: (kind) => { const me = meP(); if (me && me[kind + 'Left'] > 0) send({ t: 'tool', kind }); else toast(`No ${TOOLS[kind].name.toLowerCase()} available`); },
  onScores: () => {},
});
window.addEventListener('resize', () => view.resize());
window.addEventListener('pointerdown', () => sound.unlock(), { once: false });
document.addEventListener('pointerlockchange', updateGrab);

const meP = () => app.state && app.state.players.find((p) => p.id === app.myId);
const P = (id) => app.state && app.state.players.find((p) => p.id === id);
const myTurn = () => !!app.state && app.state.phase === 'turn' && app.state.turn === app.myId && !view.fl;

// ---------------------------------------------------------------- screens
function screen(html) { $('#screen').innerHTML = html ? `<div class="card">${html}</div>` : ''; }
function on(sel, fn, ev = 'click') { const el = $(sel); if (el) el.addEventListener(ev, fn); }

async function showProfiles() {
  const list = await store.list();
  screen(`
    <h1>BuckShot</h1><div class="tag">Disc golf. But the basket has antlers.</div>
    <h3>Who's hunting?</h3>
    <div class="list">${list.map((p) => `<div class="item"><b class="grow">${esc(p.name)}</b><span class="sub"><span class="pts">${p.points}</span> pts</span><button class="small" data-id="${p.id}">Play</button></div>`).join('') || '<p>No profiles yet. Make one below.</p>'}</div>
    <h3>New profile</h3>
    <div class="row"><input id="pname" class="grow" maxlength="16" placeholder="Your name" /><button id="pnew">Create</button></div>
    <p>Profiles are saved in this browser.</p>`);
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
    <h1>BuckShot</h1><div class="tag">Hunting as <b>${esc(profile.name)}</b> with <span class="pts">${profile.points}</span> shop points</div>
    <div class="col">
      <button id="m-solo">Single player vs CPU</button>
      <button id="m-host">Host online game</button>
      <button id="m-join">Join online game</button>
      <div class="row"><button class="ghost grow" id="m-shop">Shop</button><button class="ghost grow" id="m-set">Settings</button><button class="ghost grow" id="m-help">How to play</button></div>
      <button class="ghost small" id="m-prof">Switch profile</button>
    </div>`);
  on('#m-solo', () => openLobby(false)); on('#m-host', () => openLobby(true)); on('#m-join', () => showJoin(''));
  on('#m-shop', showShop); on('#m-set', showSettings); on('#m-help', showHelp); on('#m-prof', showProfiles);
}

function showHelp() {
  screen(`
    <h2>How to play</h2>
    <p>Everyone starts in the clearing. Somewhere out in the woods are deer. Hit one with a disc in as few throws as you can. You throw again from wherever your disc stops.</p>
    <h3>Controls</h3>
    <p><b>Look:</b> move the mouse. <b>Change disc:</b> mouse wheel.<br>
    <b>Throw:</b> hold the left button, drag the mouse <i>back</i> to build power, then flick it <i>forward</i> past where you started while still holding. A longer pull and a faster flick both add speed. Flick off to one side to bank the disc so it curves that way.<br>
    <b>Stance:</b> hold the right button and move left or right to lean, down to crouch. Let go to lock it in.<br>
    <b>Deer sense:</b> <kbd>Space</kbd>. The world goes grey and any deer in range pulses red. <b>Call:</b> <kbd>Q</kbd>. <b>Bait:</b> <kbd>E</kbd>.</p>
    <h3>Rules</h3>
    <p>After everyone has thrown, the deer move. They drift into the wind, bolt if a disc nearly hit them, and come to calls and bait. The wind can shift too.<br>
    Water or a disc stuck in a tree costs 2 extra throws. The dome around the course bounces discs back.<br>
    When the first hunter tags a deer, everyone else gets 3 more throws. A fast hit to the head, neck or vitals is fatal and that deer is gone. Anything else just annoys it.<br>
    Points: fewer throws, better hit zone, more speed, and trick shots like ricochets, skips and rollers.</p>
    <div class="row"><button id="back">Back</button></div>`);
  on('#back', showMenu);
}

function showSettings() {
  const sl = (k, label, max = 1) => `<div><div class="row between"><span>${label}</span><span class="sub" id="v-${k}">${Math.round((prefs[k] / max) * 100)}%</span></div><input type="range" id="r-${k}" min="0" max="${max}" step="0.01" value="${prefs[k]}"></div>`;
  screen(`<h2>Settings</h2><div class="col">${sl('ambience', 'Forest ambience')}${sl('music', 'Music')}${sl('sfx', 'Sound effects')}
    <div><div class="row between"><span>Mouse sensitivity</span><span class="sub" id="v-sens">${prefs.sens.toFixed(2)}x</span></div><input type="range" id="r-sens" min="0.3" max="2.5" step="0.05" value="${prefs.sens}"></div>
    <div class="row"><button id="back">Done</button></div></div>`);
  for (const k of ['ambience', 'music', 'sfx', 'sens']) on('#r-' + k, (e) => {
    prefs[k] = +e.target.value; savePrefs(prefs); sound.applyVolumes();
    $('#v-' + k).textContent = k === 'sens' ? prefs.sens.toFixed(2) + 'x' : Math.round(prefs[k] * 100) + '%';
  }, 'input');
  on('#back', showMenu);
}

function showShop() {
  const items = shopItems(profile), groups = [...new Set(items.map((i) => i.group))];
  screen(`<div class="row between"><h2>Shop</h2><div><span class="pts">${profile.points}</span> points</div></div>
    <p>Earn points by finishing games. Better placings pay more, and last place still gets paid.</p>
    ${groups.map((g) => `<h3>${g}</h3><div class="list">${items.filter((i) => i.group === g).map((i) => `<div class="item"><div class="grow"><b>${esc(i.title)}</b><div class="sub">${esc(i.desc)}${i.now ? ' ' + esc(i.now) + '.' : ''}</div></div>${i.owned ? '<span class="sub">Owned</span>' : `<button class="small" data-buy="${i.key}" ${profile.points < i.price ? 'disabled' : ''}>${i.price} pts</button>`}</div>`).join('')}</div>`).join('')}
    <h3>Your bag</h3><p>${profile.discs.map((id) => esc(DISCS[id].name)).join(', ')}</p>
    <div class="row"><button id="back">Back</button></div>`);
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
      else if (!app.lobby.code) { app.lobby.error = 'Could not reach the matchmaking service (' + e + '). Check your connection and try again.'; showLobby(); }
    },
    onJoin: () => {},
    onData: (id, m) => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'join') {
        if (app.lobby.started || app.lobby.players.length >= 6) { app.net.send(id, { t: 'reject', why: app.lobby.started ? 'That game has already started.' : 'That game is full.' }); return; }
        const lo = m.lo || {};
        app.lobby.players.push({ id, name: String(lo.name || 'Hunter').slice(0, 16), bag: Array.isArray(lo.bag) ? lo.bag.filter((d) => DISCS[d]).slice(0, 12) : [], senseLvl: lo.senseLvl | 0, callLvl: lo.callLvl | 0, baitLvl: lo.baitLvl | 0, cpu: false });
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
  app.lobby.players.push({ id: 'cpu' + ++app.cpuN, name, cpu: true, bag: [], senseLvl: 0, callLvl: 0, baitLvl: 0 });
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
    <h3>Hunters (${L.players.length}/6)</h3>
    <div class="list">${L.players.map((p) => `<div class="item"><span class="dot" style="background:${p.color}"></span><b class="grow">${esc(p.name)}${p.id === app.myId ? ' (you)' : ''}</b><span class="sub">${p.cpu ? 'CPU' : p.id === 'p0' ? 'Host' : 'Online'}</span>${host && p.id !== 'p0' ? `<button class="ghost small" data-kick="${p.id}">Remove</button>` : ''}</div>`).join('')}</div>
    ${host ? `<div class="row" style="margin-top:8px"><button class="ghost small" id="cpu" ${L.players.length >= 6 ? 'disabled' : ''}>Add CPU hunter</button></div>` : ''}
    <h3>Course</h3>
    <div class="row">
      <select id="theme" class="grow" ${host ? '' : 'disabled'}>${THEME_IDS.map((id) => `<option value="${id}" ${L.settings.theme === id ? 'selected' : ''}>${THEMES[id].name} (${THEMES[id].season})</option>`).join('')}</select>
      <select id="holes" ${host ? '' : 'disabled'}>${HOLE_OPTIONS.map((h) => `<option value="${h}" ${L.settings.holes === h ? 'selected' : ''}>${h} hole${h > 1 ? 's' : ''}</option>`).join('')}</select>
    </div>
    <div class="row" style="margin-top:18px">${host ? `<button id="go" ${L.players.length < 2 || (L.online && !L.code) ? 'disabled' : ''}>Start the hunt</button>` : '<span class="sub">Waiting for the host to start...</span>'}<button class="ghost" id="back">Leave</button></div>
    ${host && L.players.length < 2 ? '<p>You need at least two hunters. Add a CPU or invite a friend.</p>' : ''}`);
  on('#back', () => { leaveNet(); showMenu(); });
  if (!host) return;
  on('#copy', () => { navigator.clipboard?.writeText(link); $('#copy').textContent = 'Copied!'; });
  on('#cpu', () => { addCpu(); pushLobby(); });
  on('#theme', (e) => { L.settings.theme = e.target.value; pushLobby(); }, 'change');
  on('#holes', (e) => { L.settings.holes = +e.target.value; pushLobby(); }, 'change');
  document.querySelectorAll('[data-kick]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.kick;
    L.players = L.players.filter((p) => p.id !== id);
    if (app.net && !id.startsWith('cpu')) { app.net.send(id, { t: 'reject', why: 'The host removed you from the game.' }); setTimeout(() => app.net && app.net.kick(id), 300); }
    pushLobby();
  }));
  on('#go', startGame);
}

function showJoin(code, auto) {
  screen(`<h2>Join online game</h2><p>Enter the four letter code from the host.</p>
    <div class="row"><input id="code" maxlength="4" value="${esc(code)}" placeholder="CODE" style="text-transform:uppercase;font-size:28px;width:150px;letter-spacing:6px;text-align:center" /><button id="join">Join</button><button class="ghost" id="back">Back</button></div>
    <div class="err" id="jerr"></div>`);
  const go = () => {
    const c = $('#code').value.trim().toUpperCase();
    if (c.length !== 4) return;
    $('#jerr').textContent = 'Connecting...'; $('#join').disabled = true;
    leaveNet();
    app.isHost = false; app.online = true;
    const fail = (msg) => { leaveNet(); if (!$('#jerr')) showJoin(c); $('#jerr').textContent = msg; $('#join').disabled = false; };
    const timer = setTimeout(() => !app.lobby && fail('Could not connect. Check the code, or the host may be behind a strict firewall.'), 15000);
    app.net = new ClientNet(c, {
      onOpen: () => app.net.send({ t: 'join', lo: loadout(profile) }),
      onData: (m) => { clearTimeout(timer); handle(m); },
      onClose: () => {
        clearTimeout(timer);
        if (app.state && app.state.phase === 'gameEnd') return; // the final scores stay up
        const was = app.inGame || app.lobby; exitGame(); if (was) { showMenu(); alertCard('Disconnected', 'The connection to the host was lost.'); }
      },
      onError: (e) => { clearTimeout(timer); if (!app.inGame && !app.lobby) fail(e === 'no-game' ? 'No game found with that code.' : 'Connection problem: ' + e); },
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
  if (m.t === 'reject') { leaveNet(); showMenu(); alertCard('Could not join', m.why || 'The host turned you away.'); return; }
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
      toast(`${m.pid === app.myId ? 'You focus' : esc(pl.name) + ' focuses'}... deer sense (${m.range} m)`);
      break;
    }
    case 'tool': {
      applyState(m.state);
      const pl = P(m.pid), who = m.pid === app.myId ? 'You' : esc(pl.name);
      sound.sfx(m.kind);
      toast(m.kind === 'call' ? `${who} blew a deer call` : `${who} dropped some deer bait`);
      break;
    }
    case 'cycle': {
      const oldWind = app.state && app.state.wind;
      applyState(m.state);
      view.moveDeer(m.moved);
      sound.sfx('hoof');
      toast('The deer are on the move...');
      if (oldWind && (Math.abs(angDiff(oldWind.dir, m.state.wind.dir)) > 0.05 || oldWind.speed !== m.state.wind.speed)) setTimeout(() => toast('The wind is shifting'), 900);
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
$('#leave').addEventListener('click', () => {
  if (document.pointerLockElement) document.exitPointerLock();
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card" style="width:min(440px,92vw)"><h2>Leave the hunt?</h2><p>${app.isHost && app.online ? 'You are the host, so this ends the game for everyone.' : 'A CPU will take over your bag.'}</p><div class="row"><button id="yes">Leave</button><button class="ghost" id="no">Keep playing</button></div></div>`;
  $('#yes').addEventListener('click', () => { exitGame(); showMenu(); });
  $('#no').addEventListener('click', () => $('#modal').classList.add('hidden'));
});

function loadHole(state) {
  $('#modal').classList.add('hidden');
  const world = generateWorld(state.holeSeed, state.settings.theme);
  view.loadWorld(world);
  sound.setAmbience(world.theme.amb);
  app.state = null; app.lastTurn = null; app.remote = null; app.shown = null;
  applyState(state);
  const th = world.theme;
  toast(`Hole ${state.hole + 1} of ${state.settings.holes}: ${th.name}`);
  setTimeout(() => toast(`${state.deer.length} deer are out there somewhere`), 1200);
}

function applyState(s) {
  app.state = s;
  const turning = s.phase === 'turn';
  view.setState(s, turning ? s.turn : null);
  const key = turning ? s.turn + ':' + s.cycle + ':' + s.hole + ':' + (P(s.turn) || {}).throws : null;
  if (turning && key !== app.lastTurn) {
    app.lastTurn = key; app.sentThrow = false; app.remote = null;
    const pl = P(s.turn);
    if (s.turn === app.myId) {
      controls.bagSize = pl.bag.length; controls.aim.disc = Math.min(controls.aim.disc, pl.bag.length - 1);
      controls.aim.pull = 0; sound.sfx('turn');
    } else app.shown = { yaw: (app.shown && app.shown.pid === s.turn ? app.shown.yaw : Math.atan2(pl.x, pl.z)), pitch: 0.05, crouch: 0, lean: 0, pull: 0, disc: 0, pid: s.turn };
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
      else if (e.k === 'splash') { sound.sfx('splash'); at(0xd8f0ff, 16, 7); }
      else if (e.k === 'waterskip') { sound.sfx('waterskip'); at(0xd8f0ff, 6, 4); }
      else if (e.k === 'dome') { sound.sfx('dome'); at(0x9fe8ff, 10, 6); toast('Off the dome!'); }
      else if (e.k === 'deer' && hit) {
        view.deerHit(hit.deerId, hit.fatal, hit.dir, hit.speed);
        sound.sfx(hit.fatal ? 'fatal' : 'bleat');
        showHit(pl, hit);
      }
    },
    onDone: () => {
      const r = m.res, who = mine ? 'You' : esc(pl.name);
      if (r.outcome === 'water') { toast(`SPLASH! ${who} found the water. +${r.penalty} throws`); sound.sfx('sad'); }
      else if (r.outcome === 'stuck') { toast(`${mine ? 'Your' : esc(pl.name) + "'s"} disc is stuck in a tree. +${r.penalty} throws`); sound.sfx('sad'); }
      else if (!hit) toast(`${who} threw ${r.dist} m`);
      if (mine && hit) { app.myHits++; if (hit.fatal) app.myFatal++; }
      if (app.pending) { const s = app.pending; app.pending = null; s.phase = s.phase === 'flight' ? 'flight' : s.phase; applyState(s); }
    },
  });
}
// Tiny vector shim so this file does not need three.js.
function THREEV(x, y, z) { return { x, y, z, clone() { return this; } }; }

function showHit(pl, h) {
  const el = $('#hitcard'), z = ZONES[h.zone];
  el.innerHTML = `<div class="big">${h.fatal ? 'FATAL! ' : ''}${esc(z.label)}</div><div class="sub" style="margin-bottom:6px">${esc(pl.name)} tagged a ${h.fatal ? 'very dead' : 'mildly offended'} deer at ${h.speed} m/s</div>
    <div class="ln"><span>Throws</span><span>+${h.throwPts}</span></div><div class="ln"><span>${esc(z.label)}</span><span>+${h.zonePts}</span></div><div class="ln"><span>Impact speed</span><span>+${h.speedPts}</span></div>
    ${h.bonuses.map((b) => `<div class="ln"><span>${esc(b[0])}</span><span>+${b[1]}</span></div>`).join('')}<div class="tot">${h.points} points</div>`;
  el.classList.remove('hidden');
  clearTimeout(showHit.t); showHit.t = setTimeout(() => el.classList.add('hidden'), h.fatal ? 5200 : 3800);
  if (h.first) setTimeout(() => toast('First blood! Everyone else has 3 throws left'), 1500);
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
  $('#scores').innerHTML = `<div class="hd">Hole ${s.hole + 1}/${s.settings.holes} &middot; round ${s.cycle + 1}</div>` + order.map((p) => `<div class="r ${p.id === s.turn ? 'turn' : ''} ${p.id === app.myId ? 'me' : ''}"><span class="dot" style="background:${p.color}"></span><span class="n">${p.id === s.turn ? '&#9656; ' : ''}${esc(p.name)}</span><span class="sub">${p.hit ? '&#129420;' : p.done ? '&#10006;' : p.throws + (p.finalTurns !== null ? ` (${p.finalTurns} left)` : '')}</span><b>${p.total}</b></div>`).join('');
  const tp = s.turn && P(s.turn), me = meP();
  let b = '';
  if (s.phase === 'turn' && tp) b = s.turn === app.myId ? `Your throw<small>Throw ${tp.throws + 1}${tp.finalTurns !== null ? ` &middot; ${tp.finalTurns} left to find a deer` : ''}</small>` : `Watching ${esc(tp.name)}<small>You see what they see</small>`;
  else if (s.phase === 'intro') b = `Hole ${s.hole + 1}<small>${THEMES[s.settings.theme].name}</small>`;
  else if (s.phase === 'cycle') b = 'The deer are moving';
  else if (s.phase === 'flight' && tp) b = s.turn === app.myId ? 'Your disc' : esc(tp.name) + ' is airborne';
  $('#banner').innerHTML = b;
  $('#windText').innerHTML = `Wind<br><b>${s.wind.speed.toFixed(1)} m/s</b>`;
  if (me) {
    const sn = SENSE_LEVELS[me.senseLvl];
    $('#tools').innerHTML = `<div class="${me.senseLeft ? '' : 'off'}"><kbd>Space</kbd> Deer sense x${me.senseLeft} <span class="sub">(${sn.range} m)</span></div>` +
      (me.callLvl ? `<div class="${me.callLeft ? '' : 'off'}"><kbd>Q</kbd> Deer call x${me.callLeft}</div>` : '') + (me.baitLvl ? `<div class="${me.baitLeft ? '' : 'off'}"><kbd>E</kbd> Deer bait x${me.baitLeft}</div>` : '');
  }
  drawDisc();
  updateGrab();
}
function drawDisc() {
  const s = app.state; if (!s) return;
  const mine = s.turn === app.myId || !s.turn, pl = mine ? meP() : P(s.turn);
  if (!pl) return;
  const idx = mine ? controls.aim.disc : (app.remote && app.remote.pid === pl.id ? app.remote.disc | 0 : 0);
  const d = DISCS[pl.bag[Math.min(idx, pl.bag.length - 1)]];
  $('#disc').innerHTML = `<div class="nm" style="color:${d.color}">${esc(d.name)} <span class="sub">${d.type}</span></div>
    <div class="st"><span><b>${d.speed}</b>speed</span><span><b>${d.glide}</b>glide</span><span><b>${d.turn}</b>turn</span><span><b>${d.fade}</b>fade</span></div>
    <div class="pips">${pl.bag.map((id, i) => `<span class="pip ${i === idx ? 'on' : ''}" style="background:${DISCS[id].color}"></span>`).join('')}</div>${mine ? '<div class="sub">Wheel changes disc</div>' : ''}`;
}

function scoreTable(s, holeCol) {
  const rows = s.players.slice().sort((a, b) => b.total - a.total);
  return `<table><tr><th>#</th><th>Hunter</th>${holeCol ? '<th>This hole</th><th class="num">Throws</th><th class="num">Points</th>' : ''}<th class="num">Total</th></tr>
    ${rows.map((p, i) => `<tr><td>${i + 1}</td><td><span class="dot" style="background:${p.color};display:inline-block;margin-right:6px"></span>${esc(p.name)}${p.id === app.myId ? ' (you)' : ''}</td>${holeCol ? `<td>${p.hit ? (p.hit.fatal ? 'Fatal ' : '') + ZONES[p.hit.zone].label : p.throws >= MAX_THROWS ? 'Gave up' : 'No deer'}</td><td class="num">${p.throws}</td><td class="num">${p.hit ? p.hit.points : 0}</td>` : ''}<td class="num"><b>${p.total}</b></td></tr>`).join('')}</table>`;
}
function showHoleEnd() {
  const s = app.state;
  if (document.pointerLockElement) document.exitPointerLock();
  $('#modal').classList.remove('hidden');
  $('#modal').innerHTML = `<div class="card"><h2>Hole ${s.hole + 1} complete</h2>${scoreTable(s, true)}<p>Next hole: last place throws first.</p><div class="row">${app.isHost ? '<button id="next">Next hole</button>' : '<span class="sub">Waiting for the host...</span>'}</div></div>`;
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
  $('#modal').innerHTML = `<div class="card"><h2>${rank === 0 ? 'You win the hunt!' : esc(win.name) + ' wins the hunt'}</h2>${scoreTable(s, true)}
    <p>You finished ${['1st', '2nd', '3rd', '4th', '5th', '6th'][rank]} and earned <span class="pts">${award}</span> shop points. You now have <span class="pts">${profile.points}</span>.</p>
    <div class="row"><button id="done">Main menu</button><button class="ghost" id="shop">Shop</button></div></div>`;
  on('#done', () => { exitGame(); showMenu(); });
  on('#shop', () => { exitGame(); showShop(); });
  updateGrab();
}

// ---------------------------------------------------------------- frame loop
let last = performance.now(), menuAng = 0;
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
    $('#windArrow').style.transform = `rotate(${Math.atan2(wr, wf) - Math.PI / 2}rad)`;
    const a = controls.aim;
    $('#stance').innerHTML = myTurn() ? `Hold <kbd>LMB</kbd>, pull back, flick forward<br>Hold <kbd>RMB</kbd> to lean and crouch<br>Crouch ${Math.round(a.crouch * 100)}% &middot; Lean ${a.lean > 0.05 ? 'right' : a.lean < -0.05 ? 'left' : 'none'}` : '';
    $('#stance').style.display = myTurn() ? 'block' : 'none';
    $('#crosshair').style.display = myTurn() ? 'block' : 'none';
  } else if (view.world) {
    // Menu backdrop: a slow orbit over the clearing.
    menuAng += dt * 0.05;
    const h = view.world.heightAt(0, 0);
    view.camera.position.set(Math.cos(menuAng) * 70, h + 26, Math.sin(menuAng) * 70);
    view.camera.lookAt(0, h + 6, 0);
    view.hand.visible = false;
  }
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
