# STRATEGY-ONLINE — server

Realtime backend: **auth + lobby + rooms + in-match relay** over one WebSocket endpoint.

## Do I need a domain / rented server?

**No, not necessarily.**

- **Same Wi-Fi (you + friends in one room):** just run it on your Mac. Devices connect to `ws://<your-mac-LAN-IP>:8090`. No domain, no rental.
- **Over the internet (friends anywhere):** deploy to a free host — **Railway / Render / Fly.io** — which gives you a free `https`/`wss` subdomain (e.g. `your-app.up.railway.app`). **No custom domain needed**, no separate VPS to rent. A custom domain is optional polish only.

## Run locally

```bash
cd server
npm install
npm start            # listens on :8090 (ws + http)
```

Then point the game client at it (in the browser console or before boot):

```js
window.SO_SERVER = 'ws://192.168.1.50:8090';   // your Mac's LAN IP
```

Flip the **ONLINE** toggle in the menu → the client connects, you see the real lobby.

## Deploy (Railway, free)

1. Push this `server/` folder to a GitHub repo (or use `railway up`).
2. Railway → New Project → Deploy from repo → it runs `npm start`.
3. Railway gives you a domain like `strategy-online-production.up.railway.app`.
4. In the client set `window.SO_SERVER = 'wss://strategy-online-production.up.railway.app'` (note **wss**, not ws — Railway terminates TLS).

`PORT` is provided by the host via env; the server reads `process.env.PORT`.

## Protocol (client ↔ server)

```
auth:   register{email,pass,name} | login{email,pass} | hello{token}   → auth{token,name} | error{msg}
lobby:  list | create{map} | join{id} | leave                          → games[...] | room{...}
room:   pick{race,hero,ult} | ready{ready} | start                     → room{...} | start{roster,seed}
match:  snapshot{...}(host→peers) | input{...}(peer→host)              → relayed verbatim
```

- Users persist in `users.json` (passwords salted + scrypt-hashed; **no email confirmation** while registration is open).
- Rooms are server-authoritative: humans take slots, the rest are bots; the host may **start** once all humans are ready. Empty slots ship as bots in the `start` roster.
- In-match networking is **host-authoritative relay**: the room host streams `snapshot`s (server fans out to peers); peers send `input`s (server forwards to the host). The host runs the simulation; peers render it and send their hero inputs.

## Notes / next steps

- This server handles matchmaking + relay. The client (`src/net.js`, transport `ws`) implements the matching side.
- For production: add rate-limiting, validate message shapes, move users to a real DB (Postgres), and add reconnection/seed-resync for dropped peers.
