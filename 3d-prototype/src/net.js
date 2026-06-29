// net.js — multiplayer client. ONE seam for the whole game; transport is either the built-in local mock
// (offline: bots fill the room) or a real WebSocket server (server/server.js). Swap with setServer(url).
//
// Online flow:  setServer(wss) → registerOnline/loginOnline (over ws) → connect/list → createRoom/joinRoom
//               → setMyPick/setMyReady → host startMatch → 'start' → in match: sendSnapshot/sendInput.
import { HERO_PICKS, RACE_PICKS, ULTIMATE_PICKS } from './data.js';

const listeners = {};
export function on(ev, fn){ (listeners[ev] ||= []).push(fn); return () => { listeners[ev] = (listeners[ev]||[]).filter(f=>f!==fn); }; }
function emit(ev, data){ (listeners[ev]||[]).forEach(fn => { try { fn(data); } catch(e){ console.error('[net]', ev, e); } }); }

let transport = 'local';            // 'local' | 'ws'
let wsUrl = null, ws = null, token = null, sessioned = false, authWaiter = null;
let _games = [], room = null, _name = 'You';

export const netState = { connected:false, playerId:null, game:null, mode:'local' };
export function setServer(url){ wsUrl = url || null; transport = wsUrl ? 'ws' : 'local'; netState.mode = transport; }
export const isOnline = () => transport === 'ws';
export const getRoom = () => room;
export function setName(n){ _name = n || 'You'; if (!netState.playerId) netState.playerId = _name; }
const currentName = () => _name;
export function listGames(){ return _games.slice(); }

// ---------- WebSocket plumbing ----------
function ensureSocket(){
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === 1) return resolve(ws);
    if (!wsUrl) return reject(new Error('No server configured'));
    let done = false;
    const to = setTimeout(() => { if (!done){ done = true; try { ws && ws.close(); } catch{} reject(new Error('Connection timed out')); } }, 8000);
    try { ws = new WebSocket(wsUrl); } catch(e){ clearTimeout(to); return reject(e); }
    ws.onopen = () => { netState.connected = true; done = true; clearTimeout(to); resolve(ws); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } handleServer(m); };
    ws.onerror = err => { emit('error', err); if (!done){ done = true; clearTimeout(to); reject(err); } };
    ws.onclose = () => { netState.connected = false; sessioned = false; emit('disconnected', {});
      if (room && token && wsUrl) tryReconnect(0); };   // dropped mid-match → try to rejoin
  });
}
// auto-reconnect after a drop while in a match: re-open the socket and re-auth with the token (server holds the slot ~45s)
function tryReconnect(n){
  if (n > 7 || sessioned || !room) return;
  setTimeout(() => {
    if (sessioned || !room) return;
    ensureSocket().then(() => { token && sendWs({ t:'hello', token }); }).catch(() => tryReconnect(n+1));
  }, Math.min(4000, 700*(n+1)));
}
export const hasSession = () => sessioned;
// guarantee an authenticated server session from stored credentials (login, else register). Returns {ok}|{error}.
export async function ensureAuth(email, pass, name){
  if (transport !== 'ws') return { ok:true };
  if (sessioned) return { ok:true };
  const c = (_cred && _cred.pass) ? _cred : { email, pass, name };   // prefer the in-memory credentials we authed with
  if (!c.pass) return { error:'Please sign in again' };
  let r;
  try { r = await loginOnline(c.email, c.pass); } catch(e){ return { error:'Server unavailable' }; }
  if (r && r.error){ try { r = await registerOnline(c.email, c.pass, c.name); } catch(e){ return { error:'Server unavailable' }; } }
  return (r && r.user) ? { ok:true } : { error:(r && r.error) || 'Auth failed' };
}
function handleServer(m){
  switch (m.t){
    case 'auth':    token = m.token; sessioned = true; netState.playerId = m.name; setName(m.name); storeRank(m);
                    if (authWaiter){ authWaiter.resolve({ user:{ email:m.email, name:m.name } }); authWaiter = null; }
                    emit('welcome', { playerId:m.name }); break;
    case 'welcome': sessioned = true; netState.playerId = m.name || netState.playerId; storeRank(m); emit('welcome', m); break;
    case 'mmr':     storeRank(m); emit('mmr', m); break;
    case 'error':   if (authWaiter){ authWaiter.resolve({ error:m.msg }); authWaiter = null; } emit('error', m.msg); break;
    case 'games':   _games = m.games || []; emit('games', listGames()); break;
    case 'room':    room = m.room; emit('room', room); break;
    case 'start':   emit('start', m); break;
    case 'snapshot':emit('snapshot', m.d); break;
    case 'input':   emit('input', m); break;
    case 'cast':    emit('cast', m); break;
    case 'skill':   emit('skill', m); break;
    case 'buyback': emit('buyback', m); break;
    case 'buy':     emit('buy', m); break;
    case 'active':  emit('active', m); break;   // peer active-item use → host applies it
    case 'host':    emit('host', m); break;   // authority migrated to a new host mid-match
    case 'ping':    emit('ping', m.d); break;
    // --- social layer (friends + chat) ---
    case 'friends':      emit('friends', { friends: m.friends||[], requests: m.requests||[] }); break;
    case 'chat':         emit('chat', { with: m.with, from: m.from, fromName: m.fromName, text: m.text, ts: m.ts }); break;
    case 'chat_history': emit('chathistory', { with: m.with, msgs: m.msgs||[] }); break;
    case 'finfo':        emit('finfo', m.msg); break;
    case 'ferror':       emit('ferror', m.msg); break;
  }
}
const sendWs = msg => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };

// ---------- auth (online via server) ----------
let _cred = null;   // credentials we authed with, kept in memory to re-establish the session after a drop
async function authOnline(kind, email, pass, name){
  await ensureSocket();
  _cred = { email, pass, name };
  return new Promise(resolve => { authWaiter = { resolve }; sendWs({ t:kind, email, pass, name }); });
}
export const registerOnline = (email, pass, name) => authOnline('register', email, pass, name);
export const loginOnline    = (email, pass)       => authOnline('login', email, pass);

// connect: local → instant mock; ws → ensure the socket, re-establish the session if needed, then list
export function connect(name){
  if (name) setName(name);
  if (transport === 'local'){ netState.connected = true; netState.playerId = name || _name; seedMockGames();
    emit('welcome', { playerId: netState.playerId }); emit('games', listGames()); return Promise.resolve(netState); }
  return ensureSocket().then(() => {
    if (!sessioned && token) sendWs({ t:'hello', token });   // fresh socket but we have a token → re-auth the session
    sendWs({ t:'list' }); return netState;
  });
}
function seedMockGames(){ _games = [
  { id:'g1', map:'Rift Clash', mode:'moba', players:1, cap:6, host:'Aelryn' },
  { id:'g2', map:'Rift Clash', mode:'moba', players:4, cap:6, host:'Korgath' },
  { id:'g3', map:'Rift Clash', mode:'moba', players:2, cap:6, host:'Sable' } ]; }

// ---------- lobby / room ----------
const BOT_NAMES = ['Korgath','Sable','Aelryn','Vex','Mira','Thorne','Lyra','Drak'];
const pick = a => a[(Math.random()*a.length)|0];
function buildLocalRoom(map, asHost, size){
  const per = (size===5 ? 5 : 3), cap = per*2, slots = [];   // 5v5 (10 slots) or 3v3 (6 slots)
  for (let i=0;i<cap;i++) slots.push({ id:'bot'+i, team:i<per?'A':'B', bot:true, ready:true,
    name:BOT_NAMES[i%BOT_NAMES.length], race:pick(RACE_PICKS), hero:pick(HERO_PICKS), ult:pick(ULTIMATE_PICKS) });
  const me = slots[0]; me.bot=false; me.ready=false; me.isMe=true; me.isHost=asHost; me.name=currentName();
  me.race='human'; me.hero='warden'; me.ult='valorleap';
  room = { id:'room'+(_games.length+1), map, mode:'moba', cap, hostMe:asHost, slots, local:true };
  emit('room', room);
}
const liveWs = () => transport === 'ws' && sessioned;   // a real, authenticated server session
export function createRoom(map='Rift Clash', size=5){ if (liveWs()){ sendWs({ t:'create', map, mode:'moba', size }); return; } buildLocalRoom(map, true, size); }
export function joinRoom(id){ if (liveWs()){ sendWs({ t:'join', id }); return; } buildLocalRoom('Rift Clash', false, 5); }
export const joinGame = joinRoom, createGame = createRoom;
export function autoConnect(){ const open=_games.filter(g=>g.players<g.cap).sort((a,b)=>b.players-a.players)[0]; return open?joinRoom(open.id):createRoom(); }
export function setMyPick(p){ if (liveWs() && room && !room.local){ sendWs({ t:'pick', ...p }); return; }
  if (!room) return; const me=room.slots.find(s=>s.isMe); if (!me) return;
  if (p.race) me.race=p.race; if (p.hero) me.hero=p.hero; if (p.ult) me.ult=p.ult; emit('room', room); }
export function setMyReady(b){ if (liveWs() && room && !room.local){ sendWs({ t:'ready', ready:!!b }); return; }
  if (!room) return; const me=room.slots.find(s=>s.isMe); if (!me) return; me.ready=!!b; emit('room', room); }
// switch the local player to the other team (PvP). Swaps a bot from the target side over to the vacated slot.
export function setMyTeam(team){ if (liveWs() && room && !room.local){ sendWs({ t:'team', team }); return; }
  if (!room) return; const me=room.slots.find(s=>s.isMe); if (!me || me.team===team) return;
  const bot=room.slots.find(s=>s.bot && s.team===team); if (!bot) return;   // target side has no free slot
  bot.team=me.team; me.team=team; me.ready=false; emit('room', room); }
export const canStart = () => !!(room && room.hostMe && room.slots.filter(s=>!s.bot).every(s=>s.ready));
export function startMatch(){
  if (liveWs() && room && !room.local){ sendWs({ t:'start' }); return true; }
  if (!canStart()) return false;
  emit('start', { roster: room.slots.map(s => ({ team:s.team, bot:s.bot, isMe:!!s.isMe, race:s.race, hero:s.hero, ult:s.ult, name:s.name })) });
  return true;
}
export function leaveGame(){ if (transport==='ws') sendWs({ t:'leave' }); netState.game=null; room=null; emit('left', {}); }

// ---------- in-match relay (host-authoritative) ----------
export const sendSnapshot = d => sendWs({ t:'snapshot', d });
export const sendInput = d => sendWs({ t:'input', d });
export const sendPing = d => sendWs({ t:'ping', d });   // map ping → all teammates in the room
export const sendResult = winner => sendWs({ t:'result', winner });   // host reports the winning team → server updates MMR
// the server is the source of truth for online rank — mirror it into localStorage (the menu + post-match read from there)
function storeRank(m){ try { if (m.mmr!=null) localStorage.setItem('so_mmr', String(m.mmr));
  if (m.wins!=null) localStorage.setItem('so_wins', String(m.wins)); if (m.losses!=null) localStorage.setItem('so_losses', String(m.losses)); } catch(e){} }
export const sendCast = d => sendWs({ t:'cast', d });   // peer ability cast → host (executes it authoritatively)
export const sendSkill = d => sendWs({ t:'skill', d }); // peer skill-rank choice → host
export const sendBuyback = d => sendWs({ t:'buyback', d }); // peer buyback request → host
export const sendBuy = d => sendWs({ t:'buy', d });         // peer shop purchase → host (authoritative gold + items)
export const sendActive = d => sendWs({ t:'active', d });   // peer active-item use → host (applies it authoritatively, e.g. Smoke/potion/blink)
export const myClientId = () => netState.playerId;

// ---------- social layer (friends + chat) — online only ----------
// All friend/chat actions go straight to the server (no local mock); they no-op offline. Subscribe via
// on('friends'|'chat'|'chathistory'|'finfo'|'ferror', fn) to receive pushes.
export const socialAvailable = () => transport === 'ws';
export function refreshFriends(){ if (liveWs()) sendWs({ t: 'friends' }); }
export function addFriend(name){ if (liveWs()) sendWs({ t: 'friend_add', name }); }
export function acceptFriend(email){ if (liveWs()) sendWs({ t: 'friend_accept', email }); }
export function declineFriend(email){ if (liveWs()) sendWs({ t: 'friend_decline', email }); }
export function removeFriend(email){ if (liveWs()) sendWs({ t: 'friend_remove', email }); }
export function sendChat(to, text){ if (liveWs()) sendWs({ t: 'chat', to, text }); }
export function loadChat(withEmail){ if (liveWs()) sendWs({ t: 'chat_history', with: withEmail }); }
