# BuckShot

Disc golf, but the basket has antlers. A lightweight low-poly browser game built with three.js:
single player against CPU hunters, or 2 to 6 players online with no server.

## Run it

```
npm install
npm run dev
```

Open the address Vite prints (usually http://localhost:5173). `npm run build` makes a static
site in `dist/` that can be hosted anywhere (Cloudflare Pages, Netlify, a LAN share).

`npm test` plays whole CPU-only games without a browser to check the rules engine.

## Playing online

One player picks **Host online game** and shares the four letter code or the invite link.
Everyone else picks **Join online game**. Connections are peer to peer through PeerJS and its
free public broker, so the host's browser tab has to stay open. If a player drops, a CPU
takes over their bag.

## Controls

- Look: move the mouse. Change disc: mouse wheel.
- Throw: hold the left button, drag back to build power, flick forward past where you started
  while still holding. Flick off to one side to bank the disc.
- Stance: hold the right button, move left or right to lean, down to crouch. Release to lock.
- Space: deer sense. Q: deer call. E: deer bait. (Call and bait are bought in the shop.)

## Where things are

| File | What it does |
| --- | --- |
| `src/data.js` | Discs, shop prices, course themes, deer hit zones, scoring. Most tuning lives here. |
| `src/world.js` | Procedural course from a seed: terrain, water, trees, rocks. |
| `src/sim.js` | Disc flight physics and collisions. The host simulates a whole throw at once. |
| `src/game.js` | Rules: holes, turn order, penalties, deer movement, wind, scoring. |
| `src/ai.js` | CPU hunters. |
| `src/net.js` | PeerJS host and client. |
| `src/render.js` | three.js scene, deer, ragdoll, cameras, deer sense overlay. |
| `src/input.js` | Mouse throw gesture and stance. |
| `src/audio.js` | Synthesised ambience, music and effects (no audio files). |
| `src/profile.js` | Local profiles and the shop, behind a store interface so a cloud backend can replace it. |
| `src/main.js` | Menus, lobby, HUD and glue. |

Scale: distances are in metres, 1 design unit = 10 m, so the 200 unit course radius is 2 km.
