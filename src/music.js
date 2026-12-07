// Optional YouTube playlist that replaces the built-in tune. Uses the official IFrame Player API.
// The list is saved per browser in prefs.playlist (an array of URLs).

export function parseYouTube(url) {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
    if (host !== 'youtube.com' && host !== 'youtu.be' && host !== 'youtube-nocookie.com') return null;
    const list = u.searchParams.get('list');
    let id = u.searchParams.get('v');
    if (!id && host === 'youtu.be') id = u.pathname.slice(1);
    if (!id) { const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/); if (m) id = m[1]; }
    if (id && /^[\w-]{6,20}$/.test(id)) return { kind: 'video', id };
    if (list && /^[\w-]{6,60}$/.test(list)) return { kind: 'list', id: list };
  } catch { /* not a URL */ }
  return null;
}

export class Jukebox {
  constructor(prefs, sound, el) {
    this.prefs = prefs; this.sound = sound; this.el = el;
    this.items = []; this.i = 0; this.player = null; this.ready = false; this.playing = false; this.wanted = false;
    this.setUrls(prefs.playlist || []);
    el.querySelector('[data-j=prev]').addEventListener('click', () => this.step(-1));
    el.querySelector('[data-j=next]').addEventListener('click', () => this.step(1));
    el.querySelector('[data-j=play]').addEventListener('click', () => this.toggle());
    el.querySelector('[data-j=hide]').addEventListener('click', () => el.classList.toggle('min'));
  }
  setUrls(urls) {
    this.items = urls.map(parseYouTube).filter(Boolean);
    this.i = 0;
    this.el.classList.toggle('hidden', !this.items.length);
    if (!this.items.length) this.stop();
  }
  get active() { return this.items.length > 0 && this.wanted; }

  // Must be called from a click or key press the first time (browser autoplay rules).
  start() {
    if (!this.items.length) return;
    this.wanted = true;
    this.sound.musicMuted = true; this.sound.applyVolumes();
    if (this.player) { if (this.ready) this.load(); return; }
    const make = () => {
      this.player = new window.YT.Player(this.el.querySelector('.yt'), {
        width: 200, height: 113, playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => { this.ready = true; this.volume(); this.load(); },
          onStateChange: (e) => {
            this.playing = e.data === 1;
            // The built-in tune is silent while a video plays and comes back when it is paused.
            if (e.data === 1 || e.data === 2) { this.sound.musicMuted = e.data === 1; this.sound.applyVolumes(); }
            this.el.querySelector('[data-j=play]').textContent = this.playing ? '❚❚' : '▶';
            if (e.data === 0) this.ended();
          },
          onError: () => this.step(1), // removed, private or not embeddable: skip it
        },
      });
    };
    if (window.YT && window.YT.Player) make();
    else {
      window.onYouTubeIframeAPIReady = make;
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    }
  }
  load() {
    const it = this.items[this.i]; if (!it || !this.ready) return;
    if (it.kind === 'list') this.player.loadPlaylist({ list: it.id, listType: 'playlist' });
    else this.player.loadVideoById(it.id);
    this.volume();
  }
  ended() {
    const it = this.items[this.i];
    if (it && it.kind === 'list') {
      // Let a YouTube playlist run to its last video before moving on.
      const pl = this.player.getPlaylist && this.player.getPlaylist();
      if (pl && this.player.getPlaylistIndex() < pl.length - 1) return;
    }
    this.step(1);
  }
  step(d) {
    if (!this.items.length) return;
    const it = this.items[this.i];
    if (it && it.kind === 'list' && this.ready) {
      const pl = this.player.getPlaylist && this.player.getPlaylist(), k = this.player.getPlaylistIndex();
      if (pl && k + d >= 0 && k + d < pl.length) { d > 0 ? this.player.nextVideo() : this.player.previousVideo(); return; }
    }
    this.i = (this.i + d + this.items.length) % this.items.length;
    if (!this.wanted) this.start(); else this.load();
  }
  toggle() {
    if (!this.player || !this.ready) return this.start();
    if (this.playing) this.player.pauseVideo(); else this.player.playVideo();
  }
  volume() { if (this.ready) this.player.setVolume(Math.round(this.prefs.music * 100)); }
  stop() {
    this.wanted = false;
    if (this.ready) this.player.stopVideo();
    this.sound.musicMuted = false; this.sound.applyVolumes();
  }
}
