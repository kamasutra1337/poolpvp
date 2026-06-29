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
  const user = { email, name: (String(name||'').trim() || email.split('@')[0]).slice(0,16), salt, ph: hash(pass, salt), mmr: 1000, wins: 0, losses: 0, friends: [], requests: [] };
  users[email] = user; persist();
  return { user: { email, name: user.name, mmr: user.mmr, wins: user.wins, losses: user.losses } };
}
function login(email, pass){
  email = String(email||'').trim().toLowerCase();
  const u = users[email];
  if (!u || u.ph !== hash(pass, u.salt)) return { error: 'Wrong email or password' };
  return { user: { email, name: u.name, mmr: u.mmr||1000, wins: u.wins||0, losses: u.losses||0 } };
}

// ---------- friends + chat ----------
// Each user carries { friends:[email], requests:[email-of-incoming-request] }. Presence is derived
// from live sockets. Chat is relayed live to online recipients and buffered in memory so reopening
// a conversation shows recent history (lost on server restart — fine for a social-layer demo).
const chatLog = new Map();                                   // "emailA|emailB" (sorted) -> [{from,fromName,text,ts}]
const pairKey = (a, b) => [a, b].sort().join('|');
function pushChat(a, b, msg){ const k = pairKey(a, b); const arr = chatLog.get(k) || [];
  arr.push(msg); while (arr.length > 60) arr.shift(); chatLog.set(k, arr); }
function ensureFriendFields(u){ if (!u) return u; if (!Array.isArray(u.friends)) u.friends = []; if (!Array.isArray(u.requests)) u.requests = []; return u; }
const emailOnline = email => { for (const c of clients.values()) if (c.email === email) return true; return false; };
const socketsOf = email => { const out = []; for (const [ws, c] of clients) if (c.email === email) out.push(ws); return out; };
const byName = name => { name = String(name||'').trim().toLowerCase(); if (!name) return null;
  for (const e in users) if ((users[e].name||'').toLowerCase() === name) return e; return null; };
const pubUser = email => { const u = users[email]; return u
  ? { email, name: u.name, mmr: u.mmr||1000, online: emailOnline(email) }
  : { email, name: (email||'?').split('@')[0], mmr: 1000, online: false }; };
function friendsPayload(email){ const u = ensureFriendFields(users[email]); if (!u) return { friends: [], requests: [] };
  return { friends: u.friends.map(pubUser).sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name)),
           requests: u.requests.map(pubUser) }; }
const sendFriends = email => { const p = friendsPayload(email); for (const ws of socketsOf(email)) send(ws, { t: 'friends', ...p }); };
function notifyFriendsOf(email){ const u = ensureFriendFields(users[email]); if (!u) return; for (const fe of u.friends) sendFriends(fe); }
function acceptFriendship(aEmail, bEmail){
  const a = ensureFriendFields(users[aEmail]), b = ensureFriendFields(users[bEmail]); if (!a || !b) return;
  a.requests = a.requests.filter(e => e !== bEmail); b.requests = b.requests.filter(e => e !== aEmail);
  if (!a.friends.includes(bEmail)) a.friends.push(bEmail);
  if (!b.friends.includes(aEmail)) b.friends.push(aEmail);
  sendFriends(aEmail); sendFriends(bEmail);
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

function newRoom(hostClient, map, size){
  const per = (size === 5 ? 5 : 3), cap = per * 2;   // 5v5 (10 slots) or 3v3 (6 slots)
  const id = 'g' + (seq++);
  const slots = [];
  for (let i = 0; i < cap; i++) slots.push(botSlot(i, per));
  const room = { id, map: map || 'Rift Clash', mode: 'moba', cap, per, hostId: hostClient.id, slots, started: false };
  // seat the host in team-A slot 0
  seatHuman(room, hostClient, 0);
  rooms.set(id, room);
  return room;
}
const botSlot = (i, per) => ({ clientId: null, bot: true, ready: true, name: BOT_NAMES[i % BOT_NAMES.length],
  team: i < per ? 'A' : 'B', race: pick(RACES), hero: pick(HEROES), ult: pick(ULTS) });
const dcTimers = new Map();        // clientId → grace timer (reconnect window)
const RECONNECT_GRACE = 45000;     // ms a disconnected player's slot is held for them to rejoin
function seatHuman(room, client, idx){
  const s = room.slots[idx];
  s.clientId = client.id; s.bot = false; s.ready = false; s.name = client.name; s.email = client.email;
  s.race = 'human'; s.hero = 'warden'; s.ult = 'valorleap'; s.disconnected = false;
  client.roomId = room.id;
}
// PvP team-balancing: seat the next human into whichever team has fewer humans (ties → A), so both sides fill with real players
function freeSlotIndex(room){
  const humA = room.slots.filter(s => !s.bot && s.team === 'A').length;
  const humB = room.slots.filter(s => !s.bot && s.team === 'B').length;
  const want = humA <= humB ? 'A' : 'B';
  let idx = room.slots.findIndex(s => s.bot && s.team === want);
  if (idx < 0) idx = room.slots.findIndex(s => s.bot);   // chosen side full → take any open bot slot
  return idx;
}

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
      sendFriends(r.user.email); notifyFriendsOf(r.user.email);   // tell me my friends + tell my friends I'm online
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
        sendFriends(u.email); notifyFriendsOf(u.email);
        return;
      }
      const id = 'c' + (seq++); clients.set(ws, { id, email: u.email, name: u.name, roomId: null });
      send(ws, { t: 'welcome', playerId: id, name: u.name, mmr: u.mmr||1000, wins: u.wins||0, losses: u.losses||0 }); send(ws, { t: 'games', games: openGames() });
      sendFriends(u.email); notifyFriendsOf(u.email);
      return;
    }
    if (!c) return;   // everything below needs a session

    if (m.t === 'list'){ send(ws, { t: 'games', games: openGames() }); }
    else if (m.t === 'create'){ const room = newRoom(c, m.map, m.size); send(ws, { t: 'room', room: roomView(room, c) }); broadcastLobby(); }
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
    // --- friends ---
    else if (m.t === 'friends'){ sendFriends(c.email); }
    else if (m.t === 'friend_add'){
      const target = byName(m.name);
      if (!target){ send(ws, { t: 'ferror', msg: 'No player named “' + (m.name||'') + '”' }); return; }
      if (target === c.email){ send(ws, { t: 'ferror', msg: "You can't add yourself" }); return; }
      const me = ensureFriendFields(users[c.email]), them = ensureFriendFields(users[target]);
      if (me.friends.includes(target)){ send(ws, { t: 'finfo', msg: 'Already friends with ' + them.name }); return; }
      if (me.requests.includes(target)){ acceptFriendship(c.email, target); persist(); send(ws, { t: 'finfo', msg: 'You are now friends with ' + them.name }); return; }  // they'd already asked me → accept
      if (them.requests.includes(c.email)){ send(ws, { t: 'finfo', msg: 'Request already pending' }); return; }
      them.requests.push(c.email); persist();
      send(ws, { t: 'finfo', msg: 'Friend request sent to ' + them.name }); sendFriends(target);
    }
    else if (m.t === 'friend_accept'){ const me = ensureFriendFields(users[c.email]);
      if (!me.requests.includes(m.email)) return; acceptFriendship(c.email, m.email); persist(); }
    else if (m.t === 'friend_decline'){ const me = ensureFriendFields(users[c.email]);
      me.requests = me.requests.filter(e => e !== m.email); persist(); sendFriends(c.email); }
    else if (m.t === 'friend_remove'){ const me = ensureFriendFields(users[c.email]), them = ensureFriendFields(users[m.email]);
      me.friends = me.friends.filter(e => e !== m.email); if (them) them.friends = them.friends.filter(e => e !== c.email);
      persist(); sendFriends(c.email); if (them) sendFriends(m.email); }
    // --- direct chat (friends only) ---
    else if (m.t === 'chat'){ const to = String(m.to||''); const text = String(m.text||'').trim().slice(0, 500);
      const me = ensureFriendFields(users[c.email]); if (!text || !users[to] || !me.friends.includes(to)) return;
      const msg = { from: c.email, fromName: me.name, text, ts: Date.now() }; pushChat(c.email, to, msg);
      for (const w of socketsOf(to)) send(w, { t: 'chat', with: c.email, from: c.email, fromName: me.name, text, ts: msg.ts });
      for (const w of socketsOf(c.email)) if (w !== ws) send(w, { t: 'chat', with: to, from: c.email, fromName: me.name, text, ts: msg.ts }); }
    else if (m.t === 'chat_history'){ const arr = chatLog.get(pairKey(c.email, m.with)) || [];
      send(ws, { t: 'chat_history', with: m.with, msgs: arr.map(x => ({ from: x.from, fromName: x.fromName, text: x.text, ts: x.ts })) }); }
  });
  ws.on('close', () => { const c = clients.get(ws); clients.delete(ws); if (!c) return;
    notifyFriendsOf(c.email);   // last socket closed → friends see me go offline (recomputed from remaining sockets)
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
