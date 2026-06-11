// netsync.js — in-match synchronisation. Low-risk model: every client runs its normal local sim
// (so its OWN hero is responsive), and the HOST is the hub for everyone else.
//  - Each client streams its OWN hero transform.
//  - The host streams ALL hero transforms + authoritative HP/alive, AND all lane CREEPS (since only the host
//    spawns waves). Peers render creeps as display-only GHOSTS driven entirely by the snapshot.
//  - Each client OVERRIDES (smoothly lerps) every networked entity EXCEPT its own hero toward the network
//    position — applied AFTER the local sim each frame, so it wins.
//  - Towers & keeps are HOST-AUTHORITATIVE: the host streams their HP + destruction so objectives and the
//    win/lose condition are identical on every client (peers don't damage structures locally).
// v1 = co-op: all humans are on team A (owner 0). Guarded by isSyncing() — off ⇒ identical to the offline build.
import * as net from './net.js';
import * as S from './sim.js';
import { worldHeight } from './engine.js';

let active = false, host = false, sendT = 0, _myId = null;
const SEND_DT = 0.05, LERP = 11;   // 20 Hz updates + a softer follow → smoother remote motion

export const isSyncing = () => active;
export const amHost = () => host;
// the host should NOT bot-drive a hero that a human controls (it follows that player's streamed transform)
export const humanGhost = u => active && host && u.isHero && !u._isMine && !!u._netOwner;

export function startNetSync(hostId, myId){
  active = true; host = (hostId === myId); sendT = 0; _myId = myId;
  S.state.netMatch = true;          // online match → server owns MMR
  applyRole();
  net.on('snapshot', onSnapshot);   // peers ← host: hero transforms + HP/death + creeps + building HP
  net.on('input', onInput);         // host ← peers: that peer's own hero transform
  net.on('cast', onCast);           // host ← peers: that peer's ability cast (applied authoritatively)
  net.on('skill', onSkill);         // host ← peers: that peer's skill-rank choice
  net.on('buyback', onBuyback);     // host ← peers: that peer's buyback request
  net.on('buy', onBuy);             // host ← peers: that peer's shop purchase (authoritative gold + items)
  net.on('active', onActive);       // host ← peers: that peer's active-item use (Smoke/potion/blink…) applied authoritatively
  net.on('host', onHostChange);     // authority migrated mid-match (host left)
}
// (re)apply host/peer role: peers stream casts to the host & treat HP/structures as host-authoritative; the host owns the sim
function applyRole(){
  S.state.netPeer = !host;
  if (host){ S.setCastRelay(null); S.setSkillRelay(null); S.setBuybackRelay(null); S.setBuyRelay(null); S.setActiveRelay(null); }
  else { S.setCastRelay((id, x, z) => net.sendCast({ id, x, z }));
    S.setSkillRelay((id, rank) => net.sendSkill({ id, rank }));
    S.setBuybackRelay(() => net.sendBuyback({}));
    S.setBuyRelay(key => net.sendBuy({ key }));
    S.setActiveRelay(key => net.sendActive({ key })); }
}
// the previous host left → the server promoted us. Take over the authoritative sim.
function onHostChange(m){
  if (!active || !m || m.hostId !== _myId || host) return;
  host = true; applyRole();
  for (const g of S.entities.slice()) if (g._netGhost) S.removeGhost(g);   // ghost creeps have no AI — clear them; fresh waves resume under our authority
  for (const e of S.entities) if (e.isHero && !e.alive && e._netId!=null) S.queueRespawnFromEntity(e, 6);   // heroes dead at migration: give them a respawn so no one is stuck dead
  S.state.myNetRespawn = null;   // our hero's death/respawn is now locally authoritative again
}
export function stopNetSync(){ active = false; host = false; _myId = null; S.state.netPeer = false; S.state.myNetRespawn = null; S.setCastRelay(null); S.setSkillRelay(null); S.setBuybackRelay(null); S.setActiveRelay(null); }

const heroes = () => S.units().filter(u => u.isHero);
const ghostByCid = n => S.entities.find(e => e._netGhost && e._cid === n);
// shortest-angle interpolation so a remote unit turns the short way (no 360° spin) — part of the smoothing
function lerpAngle(a, b, k){ let d = (b - a) % (Math.PI*2); if (d >  Math.PI) d -= Math.PI*2; if (d < -Math.PI) d += Math.PI*2; return a + d*k; }
// smoothly pull a networked unit toward its last-known network transform (position + optional rotation)
function applyNet(u, k, withRot){
  const t = u._netTarget; if (!t) return;
  u.mesh.position.x += (t.x - u.mesh.position.x) * k;
  u.mesh.position.z += (t.z - u.mesh.position.z) * k;
  u.mesh.position.y = worldHeight(u.mesh.position.x, u.mesh.position.z) + (u.flyH||0);
  if (withRot && t.r != null) u.mesh.rotation.y = lerpAngle(u.mesh.rotation.y, t.r, k);
  u._moved = true;
}

export function updateNetSync(dt){
  if (!active) return;
  const k = Math.min(1, dt*LERP);
  // remote heroes (everyone but my own hero; the host keeps authority over its bots)
  for (const u of heroes()){
    if (u._isMine || !u._netTarget) continue;
    if (host && !u._netOwner) continue;
    applyNet(u, k, true);
  }
  // peers also smooth the creep ghosts streamed by the host
  if (!host){ for (const g of S.entities){ if (g._netGhost && g._netTarget) applyNet(g, k, false); } }

  sendT += dt; if (sendT < SEND_DT) return; sendT = 0;
  if (host){
    net.sendSnapshot({
      h: hostHeroStates(),
      c: S.creeps().map(u => ({ n:u._cid, t:u.type, o:u.owner,
        x:r1(u.mesh.position.x), z:r1(u.mesh.position.z), h:Math.round(u.hp) })),   // creeps need no rotation (small + facing barely visible)
      b: S.netBuildings().filter(x => x.hp < x.maxHp).map(x => ({ k:S.buildingNetKey(x), h:Math.round(x.hp), a:x.alive?1:0 })),   // only damaged/destroyed structures (full-HP ones are identical everywhere)
      g: [Math.round(S.state.res[0].gold), Math.round(S.state.res[1].gold)],   // team gold is host-authoritative (consistent + survives migration)
    });
  } else {
    const me = heroes().find(u => u._isMine && u.alive);
    if (me) net.sendInput({ n:me._netId, x:r1(me.mesh.position.x), z:r1(me.mesh.position.z), r:r2(me.mesh.rotation.y), h:Math.round(me.hp) });
  }
}
// the host's authoritative state for EVERY hero — alive ones, plus dead ones (a=0 + respawn countdown) so
// death/respawn propagates by stable _netId (dead heroes drop out of units()/heroes()).
function hostHeroStates(){
  const by = {};
  for (const e of S.entities){ if (!e.isHero || e._netId==null) continue;
    const cur = by[e._netId]; if (!cur || (e.alive && !cur.alive)) by[e._netId] = e; }   // prefer the alive entity for a netId
  const out = [];
  for (const n in by){ const u = by[n];
    const o = { n:u._netId, x:r1(u.mesh.position.x), z:r1(u.mesh.position.z), h:Math.round(u.hp), m:Math.round(u.mana||0), r:r2(u.mesh.rotation.y), a:u.alive?1:0, l:u.level||1 };
    o.it = u.items || [];   // authoritative inventory (survives migration + reconnect; always sent so a sell/loss also syncs)
    if (!u.alive){ const rs = S.state.respawns.find(r => r.snap && r.snap._netId===u._netId); if (rs) o.rt = Math.ceil(rs.t); }
    out.push(o);
  }
  return out;
}
const heroByNetId = n => S.entities.find(x => x.isHero && x.alive && x._netId === n) || S.entities.find(x => x.isHero && x._netId === n);
function onSnapshot(d){                       // PEER: ALL heroes (incl. own HP/death) + creeps + buildings ← host
  if (host || !d) return;
  if (d.h) for (const s of d.h){ const u = heroByNetId(s.n); if (!u) continue;
    if (s.h != null){ if (u.alive && s.h < u.hp - 0.5) S.hitReact(u, null); u.hp = Math.max(0, s.h); }   // host-driven damage → flinch
    if (s.l) u.level = s.l;
    if (s.it !== undefined && u.alive) S.setHeroItems(u, s.it || []);   // items FIRST → maxMana correct before the mana clamp below (mana items shift max)
    if (s.m != null && u.maxMana) u.mana = Math.min(u.maxMana, s.m);   // mana is host-authoritative too (no drift on the peer's own hero)
    if (s.a === 0){                                          // host says dead → mirror it (peers never run hero death locally)
      if (u.alive){ u.alive = false; if (u.mesh) u.mesh.visible = false; }
      if (u._isMine) S.state.myNetRespawn = (s.rt != null ? s.rt : S.state.myNetRespawn);
    } else if (s.a === 1){                                   // host says alive → (re)spawn: snap to the host's position
      if (!u.alive){ u.alive = true; if (u.mesh){ u.mesh.visible = true; u.mesh.position.set(s.x, worldHeight(s.x,s.z)+(u.flyH||0), s.z); } }
      if (u._isMine) S.state.myNetRespawn = null;
    }
    if (!u._isMine) u._netTarget = { x:s.x, z:s.z, r:s.r };   // remote heroes lerp to the host position; MY hero stays locally driven while alive
  }
  if (d.c){ const seen = new Set();
    for (const s of d.c){ seen.add(s.n);
      let g = ghostByCid(s.n);
      if (!g){ g = S.spawnGhostCreep(s.t, s.o, s.x, s.z); g._cid = s.n; }   // a creep we haven't seen yet → spawn its ghost
      if (g.owner !== s.o) g.owner = s.o;   // host changed its allegiance (e.g. Enslave mind-control) → mirror the owner so minimap/side stay consistent
      g._netTarget = { x:s.x, z:s.z, r:s.r };
      if (s.h != null){ if (s.h < g.hp - 0.5) S.hitReact(g, null); g.hp = Math.max(0, s.h); if (s.h > g.maxHp) g.maxHp = s.h; }   // host damaged it → flinch
    }
    for (const g of S.entities.slice()){ if (g._netGhost && !seen.has(g._cid)) S.removeGhost(g); }   // gone on the host → died/reached base → drop the ghost
  }
  if (d.b) for (const s of d.b){ const b = S.buildingByNetKey(s.k); if (!b) continue;   // towers/keeps: host owns HP + destruction
    if (s.h != null){ if (s.h < b.hp - 0.5) S.hitReact(b, null); b.hp = Math.max(0, s.h); }   // host hit it → shudder + cracks/smoke/fire follow from hp
    if (s.a === 0 && b.alive) S.netKillBuilding(b);   // host razed it → apply here too (keep → checkKeeps → consistent win/lose)
  }
  if (d.g){ if (d.g[0]!=null) S.state.res[0].gold = d.g[0]; if (d.g[1]!=null) S.state.res[1].gold = d.g[1]; }   // host-authoritative team gold
}
function onInput(m){                          // HOST: a peer's own-hero transform
  if (!host || !m || !m.d) return; const d = m.d, u = heroes().find(x => x._netOwner === m.from); if (!u) return;
  u._netTarget = { x:d.x, z:d.z, r:d.r };
}
function onCast(m){                           // HOST: apply a peer's ability cast authoritatively (real damage/effects)
  if (!host || !m || !m.d) return; const u = heroes().find(x => x._netOwner === m.from); if (!u || !u.alive) return;
  S.castAbility(u, m.d.id, m.d.x, m.d.z);
}
function onSkill(m){                          // HOST: mirror a peer's skill-rank choice onto the host-copy of its hero
  if (!host || !m || !m.d) return; const u = heroes().find(x => x._netOwner === m.from); if (!u) return;
  u.skillLvl = u.skillLvl || {}; if ((m.d.rank||0) > (u.skillLvl[m.d.id]||0)){ u.skillLvl[m.d.id] = m.d.rank; if (u.skillPts > 0) u.skillPts--; }
}
function onBuyback(m){                        // HOST: a peer paid to respawn instantly
  if (!host || !m) return; S.buybackFor(m.from);
}
function onBuy(m){                            // HOST: a peer bought an item — apply authoritatively (gold + items stream back)
  if (!host || !m || !m.d) return; S.buyItemFor(m.from, m.d.key);
}
function onActive(m){                         // HOST: a peer used an active item — apply it authoritatively on the host-copy of its hero
  if (!host || !m || !m.d) return; S.useActiveFor(m.from, m.d.key);
}
const r1 = v => Math.round(v*10)/10, r2 = v => Math.round(v*100)/100;
