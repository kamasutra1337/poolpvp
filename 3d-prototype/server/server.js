// server.js — STRATEGY-ONLINE realtime backend (auth + lobby + rooms + in-match relay).
//
// One WebSocket endpoint handles everything. The client (src/net.js, transport 'ws') talks this protocol:
//   auth:    register{email,pass,name} | login{email,pass} | hello{token}      → auth{token,name} | error{msg}
//   lobby:   list | create{map} | join{id} | leave                              → games[...] | room{...}
//   room:    pick{race,hero,ult} | ready{ready} | start                         → room{...} | start{roster,seed}
//   match:   snapshot{...}(host→peers) | input{...}(peer→host)                  → relayed verbatim
//
// Storage: users in a JSON file (no email confirmation while open; passwords salted+hashed).
// Rooms are server-authoritative: humans take slots, the rest are bots; the host starts when all humans are ready.
//
// Run:    cd server && npm install && npm start         (PORT env, default 8090)
// Deploy: Railway/Render/Fly — set start = "node server.js", expose the port, use wss:// from the client.

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
let WebSocketServer;
try { ({ WebSocketServer } = require('ws')); }
catch { console.error('Missing deps — run:  npm install'); process.exit(1); }

const PORT = process.env.PORT || 8090;
const CAP = 6, PER_TEAM = CAP / 2;
const USERS_FILE = path.join(__dirname, 'users.json');

// ---------- user store (persistent) ----------
let users = {};
try { users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { users = {}; }
let saveTimer = null;
const persist = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => {
  fs.writeFile(USERS_FILE, JSON.stringify(users), e => e && console.error('users save', e)); }, 400); };

const hash = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex');
function register(email, pass, name){
  email = String(email||'').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'Enter a valid email' };
  if (String(pass||'').length < 4) return { error: 'Password needs at least 4 characters' };
  if (users[email]) return { error: 'This email is already registered' };
  const salt = crypto.randomBytes(8).toString('hex');
  const user = { email, name: (String(name||'').trim() || email.split('@')[0]).slice(0,16), salt, ph: hash(pass, salt), mmr: 1000, wins: 0, losses: 0 };
  users[email] = user; persist();
  return { user: { email, name: user.name, mmr: user.mmr, wins: user.wins, losses: user.losses } };
}
function login(email, pass){
  email = String(email||'').trim().toLowerCase();
  const u = users[email];
  if (!u || u.ph !== hash(pass, u.salt)) return { error: 'Wrong email or password' };
  return { user: { email, name: u.name, mmr: u.mmr||1000, wins: u.wins||0, losses: u.losses||0 } };
}

// ---------- sessions / lobby / rooms ----------
const tokens = new Map();    // token -> email
const clients = new Map();   // ws -> { id, email, name, roomId }
const rooms = new Map();     // id -> { id, map, mode, cap, hostId, slots:[{clientId|null, bot, ready, race, hero, ult, name}] , started }
let seq = 1;

const BOT_NAMES = ['Korgath','Sable','Aelryn','Vex','Mira','Thorne','Lyra','Drak'];
const RACES = ['human','orc','elf'], HEROES = ['warden','archon','nightshade'];
const ULTS = ['valorleap','secondwind','sprint','warstomp','aegis','phaseshift','berserk','meteor','frostfield'];
const pick = a => a[(Math.random()*a.length)|0];

function newRoom(hostClient, map){
  const id = 'g' + (seq++);
  const slots = [];
  for (let i = 0; i < CAP; i++) slots.push(botSlot(i));
  const room = { id, map: map || 'Rift Clash', mode: 'moba', cap: CAP, hostId: hostClient.id, slots, started: false };
  // seat the host in team-A slot 0
  seatHuman(room, hostClient, 0);
  rooms.set(id, room);
  return room;
}
const botSlot = i => ({ clientId: null, bot: true, ready: true, name: BOT_NAMES[i % BOT_NAMES.length],
  team: i < PER_TEAM ? 'A' : 'B', race: pick(RACES), hero: pick(HEROES), ult: pick(ULTS) });
const dcTimers = new Map();        // clientId → grace timer (reconnect window)
const RECONNECT_GRACE = 45000;     // ms a disconnected player's slot is held for them to rejoin
function seatHuman(room, client, idx){
  const s = room.slots[idx];
  s.clientId = client.id; s.bot = false; s.ready = false; s.name = client.name; s.email = client.email;
  s.race = 'human'; s.hero = 'warden'; s.ult = 'valorleap'; s.disconnected = false;
  client.roomId = room.id;
}
function freeSlotIndex(room){ return room.slots.findIndex(s => s.bot && s.team === 'A'); }   // co-op v1: humans fill team A; team B stays bots

const view = s => ({ name: s.name, bot: s.bot, ready: s.ready, team: s.team, race: s.race, hero: s.hero, ult: s.ult,
  isHost: false, clientId: s.clientId });
function roomView(room, forClient){
  const slots = room.slots.map(s => { const v = view(s); v.isHost = (s.clientId === room.hostId);
    v.isMe = forClient && s.clientId === forClient.id; return v; });
  return { id: room.id, map: room.map, mode: room.mode, cap: room.cap,
    hostMe: forClient && room.hostId === forClient.id, slots };
}
const openGames = () => [...rooms.values()].filter(r => !r.started && r.slots.some(s => s.bot))
  .map(r => ({ id: r.id, map: r.map, mode: r.mode, players: r.slots.filter(s => !s.bot).length, cap: r.cap,
    host: (r.slots.find(s => s.clientId === r.hostId) || {}).name || '?' }));

// ---------- send helpers ----------
const wsOf = id => { for (const [ws, c] of clients) if (c.id === id) return ws; return null; };
const send = (ws, msg) => { try { ws && ws.readyState === 1 && ws.send(JSON.stringify(msg)); } catch {} };
const broadcastLobby = () => { for (const ws of clients.keys()) send(ws, { t: 'games', games: openGames() }); };
function broadcastRoom(room){
  for (const s of room.slots){ if (s.bot || !s.clientId) continue; const ws = wsOf(s.clientId);
    if (ws) send(ws, { t: 'room', room: roomView(room, clients.get(ws)) }); }
}
function leaveRoom(client, notify = true){
  const room = rooms.get(client.roomId); client.roomId = null; if (!room) return;
  const idx = room.slots.findIndex(s => s.clientId === client.id);
  if (idx >= 0) room.slots[idx] = botSlot(idx);
  const humans = room.slots.filter(s => !s.bot);
  if (humans.length === 0){ rooms.delete(room.id); }
  else { if (room.hostId === client.id) room.hostId = humans[0].clientId; if (notify) broadcastRoom(room); }
  broadcastLobby();
}

// ---------- match relay (host-authoritative) ----------
function roomPeers(room, exceptId){ return room.slots.filter(s => !s.bot && s.clientId && s.clientId !== exceptId)
  .map(s => wsOf(s.clientId)).filter(Boolean); }
const roomHostWs = room => wsOf(room.hostId);

// ---------- static site (landing + browser game + APK) ----------
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html':'text/html;charset=utf-8', '.js':'text/javascript;charset=utf-8', '.mjs':'text/javascript;charset=utf-8',
  '.css':'text/css', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif',
  '.svg':'image/svg+xml', '.ico':'image/x-icon', '.glb':'model/gltf-binary', '.gltf':'model/gltf+json', '.bin':'application/octet-stream',
  '.wasm':'application/wasm', '.apk':'application/vnd.android.package-archive', '.webmanifest':'application/manifest+json', '.txt':'text/plain' };
function serveStatic(req, res){
  let p = decodeURIComponent((req.url||'/').split('?')[0]);
  if (p === '/healthz'){ res.writeHead(200); return res.end('ok'); }
  if (p === '/' || p === '') p = '/index.html';
  let fp = path.normalize(path.join(PUBLIC, p));
  if (!fp.startsWith(PUBLIC)){ res.writeHead(403); return res.end('forbidden'); }   // path-traversal guard
  // APKs are stored on disk as *.apk.bin (so the *.apk deploy-ignore doesn't drop them) but served as a real apk download
  const apkServe = p.toLowerCase().endsWith('.apk');
  if (apkServe) fp += '.bin';
  fs.stat(fp, (err, st) => {
    if (!err && st.isDirectory()) fp = path.join(fp, 'index.html');
    fs.readFile(fp, (e2, data) => {
      if (e2){
        if (!PUBLIC_EXISTS){ res.writeHead(200, {'content-type':'text/plain'}); return res.end('STRATEGY-ONLINE server up'); }
        res.writeHead(404, {'content-type':'text/plain'}); return res.end('Not found');
      }
      const ext = path.extname(fp).toLowerCase();
      const head = { 'content-type': apkServe ? 'application/vnd.android.package-archive' : (MIME[ext] || 'application/octet-stream'),
        // public game assets — allow cross-origin reads so the native APK (WebView origin https://localhost)
        // can fetch version.json for the in-app update check without being CORS-blocked.
        'access-control-allow-origin': '*',
        'cache-control': (apkServe || ext === '.apk') ? 'no-cache' : 'public, max-age=600' };
      if (apkServe) head['content-disposition'] = 'attachment; filename="STRATEGY-ONLINE.apk"';
      res.writeHead(200, head);
      res.end(data);
    });
  });
}
let PUBLIC_EXISTS = false; try { PUBLIC_EXISTS = fs.statSync(PUBLIC).isDirectory(); } catch {}

// ---------- ws server ----------
const httpServer = http.createServer(serveStatic);
const wss = new WebSocketServer({ server: httpServer });

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const c = clients.get(ws);

    // --- auth (before a session exists) ---
    if (m.t === 'register' || m.t === 'login'){
      const r = m.t === 'register' ? register(m.email, m.pass, m.name) : login(m.email, m.pass);
      if (r.error){ send(ws, { t: 'error', msg: r.error }); return; }
      const token = crypto.randomBytes(16).toString('hex'); tokens.set(token, r.user.email);
      const id = 'c' + (seq++); clients.set(ws, { id, email: r.user.email, name: r.user.name, roomId: null });
      send(ws, { t: 'auth', token, name: r.user.name, email: r.user.email, mmr: r.user.mmr, wins: r.user.wins, losses: r.user.losses });
      send(ws, { t: 'games', games: openGames() });
      return;
    }
    if (m.t === 'hello'){   // reconnect with a token
      const email = tokens.get(m.token); const u = email && users[email];
      if (!u){ send(ws, { t: 'error', msg: 'Session expired — sign in again' }); return; }
      // RECONNECT: is this email holding a disconnected slot in a room/match?
      let reRoom = null, reSlot = null;
      for (const room of rooms.values()){ const s = room.slots.find(x => x.email === u.email && x.disconnected); if (s){ reRoom = room; reSlot = s; break; } }
      if (reRoom && reSlot){
        const oldId = reSlot.clientId;                    // REUSE the old id so heroes' _netOwner still routes
        const tm = dcTimers.get(oldId); if (tm){ clearTimeout(tm); dcTimers.delete(oldId); }
        reSlot.disconnected = false;
        clients.set(ws, { id: oldId, email: u.email, name: u.name, roomId: reRoom.id });
        send(ws, { t: 'welcome', playerId: oldId, name: u.name, mmr: u.mmr||1000, wins: u.wins||0, losses: u.losses||0 });
        if (reRoom.started && reRoom.roster){            // rejoin the live match
          const r2 = reRoom.roster.map(x => ({ ...x, isMe: x.clientId === oldId, host: x.clientId === reRoom.hostId }));
          send(ws, { t: 'start', roster: r2, seed: reRoom.seed || 0, hostId: reRoom.hostId, reconnect: true });
        } else send(ws, { t: 'room', room: roomView(reRoom, clients.get(ws)) });
        broadcastRoom(reRoom); broadcastLobby();
        return;
      }
      const id = 'c' + (seq++); clients.set(ws, { id, email: u.email, name: u.name, roomId: null });
      send(ws, { t: 'welcome', playerId: id, name: u.name, mmr: u.mmr||1000, wins: u.wins||0, losses: u.losses||0 }); send(ws, { t: 'games', games: openGames() });
      return;
    }
    if (!c) return;   // everything below needs a session

    if (m.t === 'list'){ send(ws, { t: 'games', games: openGames() }); }
    else if (m.t === 'create'){ const room = newRoom(c, m.map); send(ws, { t: 'room', room: roomView(room, c) }); broadcastLobby(); }
    else if (m.t === 'join'){ const room = rooms.get(m.id); if (!room || room.started){ send(ws, { t: 'error', msg: 'Game unavailable' }); return; }
      const idx = freeSlotIndex(room); if (idx < 0){ send(ws, { t: 'error', msg: 'Game is full' }); return; }
      leaveRoom(c, false); seatHuman(room, c, idx); broadcastRoom(room); broadcastLobby(); }
    else if (m.t === 'pick' || m.t === 'ready'){ const room = rooms.get(c.roomId); if (!room) return;
      const s = room.slots.find(x => x.clientId === c.id); if (!s) return;
      if (m.t === 'pick'){ if (m.race) s.race = m.race; if (m.hero) s.hero = m.hero; if (m.ult) s.ult = m.ult; }
      else s.ready = !!m.ready;
      broadcastRoom(room); }
    else if (m.t === 'team'){ const room = rooms.get(c.roomId); if (!room || room.started) return;   // PvP: move me to the other side
      const s = room.slots.find(x => x.clientId === c.id); if (!s) return;
      const target = m.team === 'B' ? 'B' : 'A'; if (s.team === target) return;
      const bot = room.slots.find(x => x.bot && x.team === target); if (!bot) return;   // target side has no free slot
      bot.team = s.team; s.team = target; s.ready = false; broadcastRoom(room); }
    else if (m.t === 'start'){ const room = rooms.get(c.roomId); if (!room || room.hostId !== c.id) return;
      if (!room.slots.filter(s => !s.bot).every(s => s.ready)) return;   // all humans must be ready
      room.started = true;
      const seed = (Math.random() * 1e9) | 0; room.seed = seed; room.roster = null;
      const roster = room.slots.map(s => ({ team: s.team, bot: s.bot, race: s.race, hero: s.hero, ult: s.ult, name: s.name, clientId: s.clientId }));
      room.roster = roster;
      for (const s of room.slots){ if (s.bot || !s.clientId) continue; const w = wsOf(s.clientId); if (!w) continue;
        const r2 = roster.map(x => ({ ...x, isMe: x.clientId === s.clientId, host: s.clientId === room.hostId }));
        send(w, { t: 'start', roster: r2, seed, hostId: room.hostId }); }
      broadcastLobby(); }
    else if (m.t === 'leave'){ leaveRoom(c); }
    // --- in-match relay ---
    else if (m.t === 'snapshot'){ const room = rooms.get(c.roomId); if (room && room.hostId === c.id)
      for (const w of roomPeers(room, c.id)) send(w, { t: 'snapshot', d: m.d }); }
    else if (m.t === 'input'){ const room = rooms.get(c.roomId); if (room){ const w = roomHostWs(room);
      if (w) send(w, { t: 'input', from: c.id, d: m.d }); } }
    else if (m.t === 'cast'){ const room = rooms.get(c.roomId); if (room){ const w = roomHostWs(room);   // peer ability cast → host applies it
      if (w) send(w, { t: 'cast', from: c.id, d: m.d }); } }
    else if (m.t === 'skill' || m.t === 'buyback' || m.t === 'buy' || m.t === 'active'){ const room = rooms.get(c.roomId); if (room){ const w = roomHostWs(room);   // peer skill-up / buyback / shop buy / active-item use → host
      if (w) send(w, { t: m.t, from: c.id, d: m.d }); } }
    else if (m.t === 'ping'){ const room = rooms.get(c.roomId); if (room)   // map ping → every other human in the room
      for (const w of roomPeers(room, c.id)) send(w, { t: 'ping', d: m.d }); }
    else if (m.t === 'result'){ const room = rooms.get(c.roomId);   // ANY human in the room reports the winner once (survives host drop); resolved + per-email dedup
      if (!room || room.resolved || !room.slots.some(s => s.clientId === c.id && !s.bot)) return; room.resolved = true;
      const winner = m.winner === 'B' ? 'B' : 'A', processed = new Set();
      for (const s of room.slots){ if (s.bot || !s.email || processed.has(s.email)) continue; processed.add(s.email);
        const u = users[s.email]; if (!u) continue;
        const won = s.team === winner, delta = won ? 25 : -20;
        u.mmr = Math.max(0, (u.mmr||1000) + delta); if (won) u.wins = (u.wins||0)+1; else u.losses = (u.losses||0)+1;
        const w = wsOf(s.clientId); if (w) send(w, { t: 'mmr', mmr: u.mmr, delta, wins: u.wins, losses: u.losses }); }
      persist(); }
  });
  ws.on('close', () => { const c = clients.get(ws); clients.delete(ws); if (!c) return;
    const room = rooms.get(c.roomId);
    const slot = room && room.slots.find(s => s.clientId === c.id && !s.bot);
    if (room && slot){                                   // hold the slot for a grace period so they can reconnect
      slot.disconnected = true;
      if (room.started && room.hostId === c.id){          // HOST MIGRATION: hand authority to a connected human immediately so the match keeps going
        const next = room.slots.find(s => !s.bot && !s.disconnected && s.clientId && wsOf(s.clientId));
        if (next){ room.hostId = next.clientId;
          for (const s2 of room.slots){ if (s2.bot || !s2.clientId) continue; const w2 = wsOf(s2.clientId); if (w2) send(w2, { t: 'host', hostId: room.hostId }); } }
      }
      broadcastRoom(room);
      const t = setTimeout(() => { dcTimers.delete(c.id);
        if (slot.clientId === c.id && slot.disconnected) leaveRoom(c, true); }, RECONNECT_GRACE);
      dcTimers.set(c.id, t);
    } else leaveRoom(c, true);
  });
});

httpServer.listen(PORT, () => console.log('STRATEGY-ONLINE server on :' + PORT + '  (ws + http)'));
