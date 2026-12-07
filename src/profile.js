// Player profiles. Everything goes through the async ProfileStore interface so a cloud
// backend (Firebase, Supabase) can replace LocalProfileStore later without touching the game.
import { STARTER_BAG, DISCS, SENSE_LEVELS, TOOLS } from './data.js';

const KEY = 'buckshot.profiles.v1', ACTIVE = 'buckshot.activeProfile', PREFS = 'buckshot.prefs';

class LocalProfileStore {
  _all() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
  async list() { return Object.values(this._all()); }
  async get(id) { return this._all()[id] || null; }
  async save(p) { const all = this._all(); all[p.id] = p; localStorage.setItem(KEY, JSON.stringify(all)); return p; }
  async remove(id) { const all = this._all(); delete all[id]; localStorage.setItem(KEY, JSON.stringify(all)); }
  async getActiveId() { return localStorage.getItem(ACTIVE); }
  async setActiveId(id) { localStorage.setItem(ACTIVE, id); }
}
export const store = new LocalProfileStore();

export function newProfile(name) {
  return {
    id: 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
    name: name.trim().slice(0, 16) || 'Hunter', color: 0, points: 0,
    discs: STARTER_BAG.slice(), senseLvl: 0, callLvl: 0, baits: 0,
    stats: { games: 0, wins: 0, deer: 0, fatal: 0, best: 0 },
  };
}

// What the host needs to know about a player joining a game.
export function loadout(p) {
  return { name: p.name, color: p.color, bag: p.discs.filter((id) => DISCS[id]), senseLvl: p.senseLvl, callLvl: p.callLvl, baits: baitCount(p) };
}

export function baitCount(p) { return Math.min(TOOLS.bait.max, Math.max(0, p.baits | 0)); }

// Shop catalogue for a profile: [{ key, title, desc, price, owned, max }]
export function shopItems(p) {
  const items = [];
  for (const d of Object.values(DISCS)) {
    if (!d.price) continue;
    items.push({ key: 'disc:' + d.id, group: 'Discs', title: `${d.name} (${d.type})`, desc: `${d.speed} / ${d.glide} / ${d.turn} / ${d.fade}. ${d.desc}`, price: d.price, owned: p.discs.includes(d.id) });
  }
  const sn = SENSE_LEVELS[p.senseLvl + 1];
  items.push({ key: 'sense', group: 'Skills', title: `Deer Sense level ${p.senseLvl + 2}`, desc: sn ? `Range ${sn.range} m, ${sn.uses} use${sn.uses > 1 ? 's' : ''} per hole.` : 'Max level.', price: sn ? sn.price : 0, owned: !sn, now: `Now: ${SENSE_LEVELS[p.senseLvl].range} m, ${SENSE_LEVELS[p.senseLvl].uses} per hole` });
  {
    const t = TOOLS.call, lvl = p.callLvl, nx = t.levels[lvl + 1];
    items.push({ key: 'call', group: 'Tools', title: nx ? `${t.name}: ${nx.uses} per hole` : t.name, desc: t.desc + ` Key: ${t.key}.`, price: nx ? nx.price : 0, owned: !nx, now: lvl ? `Now: ${t.levels[lvl].uses} per hole` : 'Not owned' });
    const b = TOOLS.bait, n = baitCount(p);
    items.push({ key: 'bait', group: 'Tools', title: b.name, desc: b.desc + ` Key: ${b.key}.`, price: b.price, owned: n >= b.max, ownedText: 'Full', now: `Carrying ${n} of ${b.max}` });
  }
  return items;
}
export function buy(p, key) {
  const it = shopItems(p).find((i) => i.key === key);
  if (!it || it.owned || p.points < it.price) return false;
  p.points -= it.price;
  if (key.startsWith('disc:')) p.discs.push(key.slice(5));
  else if (key === 'sense') p.senseLvl++;
  else if (key === 'bait') p.baits = baitCount(p) + 1;
  else p.callLvl++;
  return true;
}

const DEFAULT_PREFS = { ambience: 0.6, music: 0.25, sfx: 0.8, sens: 1, playlist: [] };
export function loadPrefs() { try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS)) }; } catch { return { ...DEFAULT_PREFS }; } }
export function savePrefs(p) { localStorage.setItem(PREFS, JSON.stringify(p)); }
