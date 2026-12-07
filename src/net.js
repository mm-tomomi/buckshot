// Serverless multiplayer over PeerJS (WebRTC data channels, free public broker).
// Star topology: every client connects to the host, and the host is authoritative.
import { Peer } from 'peerjs';

const PREFIX = 'buckshot-v1-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export function makeCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

export class HostNet {
  // handlers: onOpen(code), onJoin(id), onData(id, msg), onLeave(id), onError(text)
  constructor(code, h) {
    this.code = code; this.h = h; this.conns = new Map(); this.n = 0;
    this.peer = new Peer(PREFIX + code);
    this.peer.on('open', () => h.onOpen && h.onOpen(code));
    this.peer.on('error', (e) => h.onError && h.onError(e.type === 'unavailable-id' ? 'code-taken' : e.type || String(e)));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* destroyed */ } });
    this.peer.on('connection', (conn) => {
      const id = 'p' + ++this.n;
      conn.on('open', () => { this.conns.set(id, conn); h.onJoin && h.onJoin(id); });
      conn.on('data', (m) => h.onData && h.onData(id, m));
      const gone = () => { if (this.conns.delete(id)) h.onLeave && h.onLeave(id); };
      conn.on('close', gone); conn.on('error', gone);
    });
  }
  send(id, msg) { const c = this.conns.get(id); if (c && c.open) c.send(msg); }
  broadcast(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open) c.send(msg); }
  kick(id) { const c = this.conns.get(id); if (c) c.close(); }
  close() { try { this.peer.destroy(); } catch { /* ignore */ } }
}

export class ClientNet {
  // handlers: onOpen(), onData(msg), onClose(), onError(text)
  constructor(code, h) {
    this.h = h; this.closed = false;
    this.peer = new Peer();
    this.peer.on('open', () => {
      this.conn = this.peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
      this.conn.on('open', () => h.onOpen && h.onOpen());
      this.conn.on('data', (m) => h.onData && h.onData(m));
      this.conn.on('close', () => { if (!this.closed) h.onClose && h.onClose(); });
      this.conn.on('error', (e) => h.onError && h.onError(String(e)));
    });
    this.peer.on('error', (e) => h.onError && h.onError(e.type === 'peer-unavailable' ? 'no-game' : e.type || String(e)));
  }
  send(msg) { if (this.conn && this.conn.open) this.conn.send(msg); }
  close() { this.closed = true; try { this.peer.destroy(); } catch { /* ignore */ } }
}
