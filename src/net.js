// Serverless multiplayer over PeerJS (WebRTC data channels, free public broker).
// Star topology: every client connects to the host, and the host is authoritative.
import { Peer } from 'peerjs';

const PREFIX = 'buckshot-v1-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PING_MS = 2000, DEAD_MS = 12000; // WebRTC does not reliably report a closed tab, so we heartbeat
export function makeCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

export class HostNet {
  // handlers: onOpen(code), onJoin(id), onData(id, msg), onLeave(id), onError(text)
  constructor(code, h) {
    this.code = code; this.h = h; this.conns = new Map(); this.seen = new Map(); this.n = 0;
    this.peer = new Peer(PREFIX + code);
    this.peer.on('open', () => h.onOpen && h.onOpen(code));
    this.peer.on('error', (e) => h.onError && h.onError(e.type === 'unavailable-id' ? 'code-taken' : e.type || String(e)));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* destroyed */ } });
    this.peer.on('connection', (conn) => {
      const id = 'p' + ++this.n;
      const gone = () => { this.seen.delete(id); if (this.conns.delete(id)) { try { conn.close(); } catch { /* ignore */ } h.onLeave && h.onLeave(id); } };
      conn.on('open', () => { this.conns.set(id, conn); this.seen.set(id, Date.now()); h.onJoin && h.onJoin(id); });
      conn.on('data', (m) => {
        this.seen.set(id, Date.now());
        if (!m || m.t === 'ping') return;
        if (m.t === 'bye') return gone();
        h.onData && h.onData(id, m);
      });
      conn.on('close', gone); conn.on('error', gone);
      conn._gone = gone;
    });
    this.timer = setInterval(() => {
      const now = Date.now();
      for (const [id, c] of this.conns) {
        if (now - (this.seen.get(id) || now) > DEAD_MS) c._gone();
        else if (c.open) c.send({ t: 'ping' });
      }
    }, PING_MS);
  }
  send(id, msg) { const c = this.conns.get(id); if (c && c.open) c.send(msg); }
  broadcast(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open) c.send(msg); }
  kick(id) { const c = this.conns.get(id); if (c) c._gone(); }
  close() { clearInterval(this.timer); try { this.peer.destroy(); } catch { /* ignore */ } }
}

export class ClientNet {
  // handlers: onOpen(), onData(msg), onClose(), onError(text)
  constructor(code, h) {
    this.h = h; this.closed = false; this.seen = 0;
    const lost = () => { if (!this.closed) { this.closed = true; this.stop(); h.onClose && h.onClose(); } };
    this.peer = new Peer();
    this.peer.on('open', () => {
      this.conn = this.peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
      this.conn.on('open', () => { this.seen = Date.now(); h.onOpen && h.onOpen(); });
      this.conn.on('data', (m) => { this.seen = Date.now(); if (m && m.t !== 'ping') h.onData && h.onData(m); });
      this.conn.on('close', lost);
      this.conn.on('error', (e) => h.onError && h.onError(String(e)));
    });
    this.peer.on('error', (e) => h.onError && h.onError(e.type === 'peer-unavailable' ? 'no-game' : e.type || String(e)));
    this.timer = setInterval(() => {
      if (!this.seen) return;
      if (Date.now() - this.seen > DEAD_MS) lost(); else this.send({ t: 'ping' });
    }, PING_MS);
    this.bye = () => this.send({ t: 'bye' });
    window.addEventListener('pagehide', this.bye);
  }
  send(msg) { if (this.conn && this.conn.open) this.conn.send(msg); }
  stop() { clearInterval(this.timer); window.removeEventListener('pagehide', this.bye); try { this.peer.destroy(); } catch { /* ignore */ } }
  close() { if (this.conn && this.conn.open) this.bye(); this.closed = true; this.stop(); }
}
