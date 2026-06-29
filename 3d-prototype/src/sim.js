// sim.js — game state & entity simulation: economy, production, movement, combat, food, win/lose.
import { THREE, scene, worldHeight, MAP, onWater, addShake } from './engine.js';
import { UNIT, BUILDING, START, DIFFICULTY, NODE_AMOUNT, GATHER, PLAYER, ENEMY, NEUTRAL, HERO, HERO_CLASSES, HERO_ABILITIES, ULTIMATES, RACES, ABILITIES, TALENTS, TOWER, VET, TRAINS,
  ATK_TYPE, ARMOR, ARMOR_MUL, RACE_LOCK, TOWER_ATK, TOWER_BRANCHES, TIER_REQ, KEEP_UP, FORGE_UP, SPIRE_UP, SELL_REFUND, BUILDING_UP,
  TOWER_GARRISON, GARRISON_DMG,
  ITEMS, ITEM_DROPS, ITEM_DROP_CHANCE, ITEM_MAX, SHOP_MERCS, SHOP_RANGE, ACTIVES,
  HERO_UPGRADES, HERO_UPGRADE_KEYS,
  OBELISK, OBELISK_CAP_TIME, OBELISK_RANGE, CAMP_RESPAWN, ECON } from './data.js';
import * as MODELS from './models.js';
import * as FX from './fx.js';
import { sfx } from './audio.js';

let _id = 1;
let _heroKeySeq = 0;   // stable per-hero id for the scoreboard (survives respawns via the death snapshot)
export const state = {
  status: 'play',                 // 'play' | 'won' | 'lost'
  res: { [PLAYER]:{ gold:START[PLAYER].gold, wood:START[PLAYER].wood },
         [ENEMY]:{ gold:START[ENEMY].gold, wood:START[ENEMY].wood } },
  food: { [PLAYER]:{ cap:0, used:0 }, [ENEMY]:{ cap:0, used:0 } },
  upg:  { [PLAYER]:{ weapon:0, armor:0, edge:0, arcane:0, divine:0, armyHp:0, armySpeed:0 }, [ENEMY]:{ weapon:0, armor:0, edge:0, arcane:0, divine:0, armyHp:0, armySpeed:0 } },
  bup:  { [PLAYER]:{}, [ENEMY]:{} },     // one-time building-upgrade flags (drill/banner)
  diff: { trainMul:1, waveMul:1, income:0 },   // set by the chosen difficulty
  talentPending: [],                            // player hero talent picks awaiting a choice
  race: { [PLAYER]:'human', [ENEMY]:'orc' },    // chosen races (set at intro / world build)
  mode: 'skirmish',                             // 'skirmish' (full RTS) | 'moba' (hero-only lane push) — see GAME_MODES
  obstacles: [],                                // {x,z,r} impassable terrain (MOBA jungle/cliffs) — units slide around them
  deadHero: { [PLAYER]:null, [ENEMY]:null },
  heroDeaths: { [PLAYER]:0, [ENEMY]:0 },          // death counter → escalating auto-respawn timer (skirmish legacy)
  heroRespawn: { [PLAYER]:null, [ENEMY]:null },   // seconds until the hero auto-revives (null = no pending revive)
  respawns: [],                                   // MOBA: one pending auto-revive PER dead hero {owner, snap, t, total} — so a 3v3 team revives each hero independently
  myOwner: PLAYER,                                // which side the LOCAL player controls (PLAYER=team A / ENEMY=team B for PvP)
  netPeer: false,                                 // true on a non-host client: towers/keeps + hero HP/death are host-authoritative
  myNetRespawn: null,                              // peer: respawn countdown for MY hero, streamed from the host (no local respawn entry)
  netMatch: false,                                 // true during an online match (server owns MMR; result reported by host)
  killFeed: [],                                    // recent hero kills {killer, victim, ko, vo, t} for the kill-feed UI
  pings: [],                                       // active map pings {x, z, t, owner}
  megaCreep: { [PLAYER]:0, [ENEMY]:0 },            // lane-creep buff stacks (grows when the ENEMY loses a tower) — anti-snowball
  runes: [],                                       // bounty runes on the map {x, z, mesh}
  wards: [],                                        // vision/sentry wards {owner, x, z, kind, t, sight, mesh}
  warBuff: { [PLAYER]:false, [ENEMY]:false },   // set by held War Obelisks each frame
  alert: { x:0, z:0, age:99 },                  // last "under attack" location (age in seconds)
  stats: { kills:0, lost:0 },
  streak: { [PLAYER]:{ n:0, t:-99 }, [ENEMY]:{ n:0, t:-99 } },   // rolling kill streaks per side
  firstBlood: false,
  announce: { text:'', color:'#fff', owner:0, age:99 },          // transient center-screen banner
  time: 0,
};
export const ownerTier = owner => { let t=1; for (const b of entities) if (b.alive && b.kind==='building' && b.owner===owner && b.type==='keep') t=Math.max(t, b.tier||1); return t; };
export const entities = [];   // units + buildings
export const nodes = [];      // resource nodes
export const pickups = [];     // dropped hero items lying on the ground
export const obelisks = [];    // capturable map-control structures
export const units = () => entities.filter(e => e.kind==='unit' && e.alive);
// the local player's hero. Tagged matches (online room / 3v3): ALWAYS the _isMine hero — and NEVER a bot ally while
// it's dead. You wait out the respawn timer instead of seizing an ally (the way DOTA / Mobile Legends work).
// Untagged offline skirmish (no _isMine in the world): the owner-0 hero.
export const playerHero = () => {
  const mine = entities.find(e => e.isHero && e.alive && e._isMine);
  if (mine) return mine;
  // tagged match, my hero is dead/respawning → return null so controls/camera don't hijack a bot ally
  if (state.respawns.some(r => r.snap && r.snap._isMine)) return null;
  if (entities.some(e => e.isHero && e._isMine)) return null;
  return entities.find(e => e.isHero && e.alive && e.owner===PLAYER) || null;
};
// seconds until the LOCAL player's hero auto-revives (null = alive / no pending revive) — drives the respawn countdown
export const myRespawnTime = () => { const r = state.respawns.find(r => r.snap && r.snap._isMine); if (r) return r.t; return state.netPeer ? state.myNetRespawn : null; };
// ---- BUYBACK: pay gold to respawn instantly (DOTA-style clutch base defense) ----
export const buybackCost = snap => Math.round(180 + (snap && snap.level || 1) * 55);
export function myBuybackInfo(){
  const r = state.respawns.find(r => r.snap && r.snap._isMine);
  if (r){ const cost = buybackCost(r.snap), gold = state.res[r.owner] ? state.res[r.owner].gold : 0; return { cost, afford: gold >= cost }; }
  if (state.netPeer && state.myNetRespawn != null){   // peer: own hero is dead on the host — show buyback, ask the host on tap
    const dead = entities.find(e => e.isHero && e._isMine), lvl = dead ? dead.level : 1, cost = buybackCost({ level:lvl });
    const gold = state.res[state.myOwner] ? state.res[state.myOwner].gold : 0;
    return { cost, afford: gold >= cost };
  }
  return null;
}
function doBuyback(r, idx){
  const cost = buybackCost(r.snap);
  if (!state.res[r.owner] || state.res[r.owner].gold < cost) return false;
  const keep = buildings().find(b => b.owner===r.owner && b.type==='keep' && b.alive); if (!keep) return false;
  state.res[r.owner].gold -= cost; state.respawns.splice(idx, 1);
  spawnFromSnapshot(r.owner, keep, r.snap, 'BOUGHT BACK');
  return true;
}
export function buyback(){
  if (state.netPeer){ if (_buybackRelay) _buybackRelay(); return false; }   // peer: ask the host to buy my hero back
  const idx = state.respawns.findIndex(r => r.snap && r.snap._isMine); if (idx < 0) return false;
  return doBuyback(state.respawns[idx], idx);
}
// host: apply a peer's relayed buyback (find their pending respawn by network owner)
export function buybackFor(netOwner){
  const idx = state.respawns.findIndex(r => r.snap && r.snap._netOwner === netOwner); if (idx < 0) return false;
  return doBuyback(state.respawns[idx], idx);
}
// host: apply a peer's relayed shop purchase on the host-copy of its hero (authoritative gold + items → streamed back)
export function buyItemFor(netOwner, key){
  const u = entities.find(e => e.isHero && e.alive && e._netOwner === netOwner); if (!u) return false;
  if (typeof key==='string' && key.startsWith('upg:')) return buyUpgrade(u, key.slice(4));   // permanent stat upgrade relayed over the same buy channel
  return buyItem(u, key);
}
export function useActiveFor(netOwner, key){   // HOST: apply a peer's active-item use on the host-copy of its hero (authoritative)
  const u = entities.find(e => e.isHero && e.alive && e._netOwner === netOwner); if (!u) return false;
  return useActive(u, key);
}
// host migration: a hero is dead but has no pending respawn (the old host owned it) — queue one from the entity's known state
export function queueRespawnFromEntity(e, wait){
  if (!e || !e.isHero || state.respawns.some(r => r.snap && r.snap._netId===e._netId)) return;
  const snap = { level:e.level||1, xp:e.xp||0, maxHp:e.maxHp, dmg:e.dmg, heroClass:e.heroClass, items:e.items?e.items.slice():[],
    speed:e.speed, range:e.range, lifesteal:e.lifesteal, crit:e.crit, regen:e.regen, reflect:e.reflect, cdMul:e.cdMul, radMul:e.radMul, _tal:e._tal, aspd:e.aspd||0,
    ult:(e.ult&&e.ult.key)||null, race:e.race, actives:e.actives?e.actives.map(a=>({key:a.key,charges:a.charges,cd:0})):[],
    _isMine:!!e._isMine, _netId:e._netId, _netOwner:e._netOwner||null, _bot:!!e._bot,
    kills:e.kills||0, deaths:Math.max(1,e.deaths||1), assists:e.assists||0, _heroKey:e._heroKey, maxMana:e.maxMana, manaRegen:e.manaRegen,
    skillLvl:Object.assign({}, e.skillLvl||{}), skillPts:e.skillPts||0, upgrades:Object.assign({}, e.upgrades||{}) };
  const t = wait!=null ? wait : 6; state.respawns.push({ owner:e.owner, snap, t, total:t });
}
// display name for a hero (class name) — used by the kill feed + scoreboard
export const heroName = h => (h && HERO_CLASSES[h.heroClass] && HERO_CLASSES[h.heroClass].name) || (h && h.heroClass) || 'Hero';
// rough team net worth (levels + item value + banked gold) — drives the comeback bonus
export function teamNetWorth(owner){
  let w = (state.res[owner] ? state.res[owner].gold : 0);
  for (const e of entities) if (e.isHero && e.alive && e.owner===owner){ w += (e.level||1)*90; for (const k of (e.items||[])) w += (ITEMS[k]?ITEMS[k].cost:0); }
  for (const r of state.respawns) if (r.owner===owner && r.snap){ w += (r.snap.level||1)*90; for (const k of (r.snap.items||[])) w += (ITEMS[k]?ITEMS[k].cost:0); }
  return w;
}
const MULTI_KILL = { 2:'DOUBLE KILL', 3:'TRIPLE KILL', 4:'ULTRA KILL', 5:'RAMPAGE' };
// every hero in the match (alive + waiting to respawn) for the scoreboard, with persistent KDA
const itemWorth = (items) => (items||[]).reduce((sum,k)=> sum + ((ITEMS[k]&&ITEMS[k].cost)||0), 0);
export function scoreboard(){
  const rows = [];
  for (const e of entities) if (e.isHero && e.alive) rows.push({ key:e._heroKey, owner:e.owner, cls:e.heroClass, name:heroName(e), level:e.level||1, k:e.kills||0, d:e.deaths||0, a:e.assists||0, items:(e.items||[]).slice(), worth:itemWorth(e.items), mine:!!e._isMine, alive:true });
  for (const r of state.respawns){ const s=r.snap; if (s && s.heroClass) rows.push({ key:s._heroKey, owner:r.owner, cls:s.heroClass, name:(HERO_CLASSES[s.heroClass]&&HERO_CLASSES[s.heroClass].name)||s.heroClass, level:s.level||1, k:s.kills||0, d:s.deaths||0, a:s.assists||0, items:(s.items||[]).slice(), worth:itemWorth(s.items), mine:!!s._isMine, alive:false, respawn:Math.ceil(r.t) }); }
  return rows;
}
export const buildings = () => entities.filter(e => e.kind==='building' && e.alive);

export const buildMaker = t => (o) => MODELS.makeBuilding(t, o);

const COMBAT_COOLDOWN = 4;   // seconds a unit counts as "in combat" after taking damage (Shrine heal-aura only sustains out-of-combat units)
const dotHp = (e, dmg) => { if (e.shield>0){ const ab=Math.min(e.shield, dmg); e.shield-=ab; dmg-=ab; } e.hp-=dmg; };   // DoT tick that respects an absorb shield (burn/bleed don't bypass a Shieldbearer's shield)
const d2 = (a, b) => Math.hypot(a.mesh.position.x-b.mesh.position.x, a.mesh.position.z-b.mesh.position.z);
const dxz = (p, x, z) => Math.hypot(p.x-x, p.z-z);
export const enemyOf = o => o===PLAYER ? ENEMY : PLAYER;

// ---------------- spawn ----------------
export function spawnUnit(type, owner, x, z, heroClass){
  const s = UNIT[type];
  const mesh = MODELS.makeUnit(type, owner, heroClass, state.race[owner]);
  const flyH = s.flying ? 7 : 0;
  mesh.position.set(x, worldHeight(x,z) + flyH, z);
  const ring = MODELS.selectionRing(owner, 1.0); mesh.add(ring);
  const e = { id:_id++, kind:'unit', type, owner, mesh, ring, alive:true, selected:false, _baseScale:mesh.scale.x||1,
    hp:s.hp, maxHp:s.hp, dmg:s.dmg, range:s.range, speed:s.speed, atkCd:s.atkCd, atk:s.atk, food:s.food,
    barH:3.2, st:'idle', tx:0, tz:0, target:null, node:null, carry:0, carryType:null, gtimer:0,
    cool:0, attackMove:false, bob:Math.random()*6, kills:0, vet:0, heal:s.heal||0,
    flying:!!s.flying, flyH, shield:0, stance:'aggressive', guard:null,
    atkType:ATK_TYPE[type]||'normal', armor:ARMOR[type]||'medium',
    evasion:s.evasion||0, rage:s.rage||null, formation:s.formation||null };   // race-unit mechanics: Glaivedancer dodge / Berserker fury / Legionnaire phalanx
  if (e.flying) e.barH = 4.0;
  if (s.hero){
    const HC = HERO_CLASSES[heroClass] || HERO_CLASSES.warden;
    e.heroClass = HC.key; e.isHero=true; e.level=1; e.xp=0; e.xpNext=HERO.xpNext(1); e.barH=5.6;   // taller bar to clear the bigger (1.5×) hero rig
    e.maxHp=HC.hp; e.hp=HC.hp; e.dmg=HC.dmg; e.range=HC.range; e.speed=HC.speed;
    e.atk=HC.atk; e.atkType=HC.atkType; e.armor=HC.armor;
    const arace = state.race[owner] || 'human';                               // abilities differ per (class × race)
    const aset = (HERO_ABILITIES[HC.key] && HERO_ABILITIES[HC.key][arace]) || HC.abilities;
    e.abilities = aset.slice(); e.cds={}; for (const id of e.abilities) e.cds[id]=0;
    e.maxMana = HC.mana || 300; e.mana = e.maxMana; e.manaRegen = HC.manaRegen || 8;   // ability resource (regenerates)
    e.kills = 0; e.deaths = 0; e.assists = 0; e._heroKey = ++_heroKeySeq;               // KDA + stable identity for the scoreboard (carried across respawns)
    e.skillPts = 1; e.skillLvl = {};                                                    // MOBA skill points: 1 at level 1, +1 per level; rank an ability to use/strengthen it
    e.upgrades = {};                                                                    // permanent stat upgrades bought at the Merchant for gold (might/vigor/…)
  }
  e.dmg += ((state.upg[owner]&&state.upg[owner].weapon)||0) * FORGE_UP.weaponBonus;   // researched weapon bonus (players only)
  if (type==='mage' || type==='galewing') e.dmg += ((state.upg[owner]&&state.upg[owner].arcane)||0) * SPIRE_UP.arcaneBonus;
  if (type==='cleric') e.heal += ((state.upg[owner]&&state.upg[owner].divine)||0) * SPIRE_UP.divineBonus;
  if (type!=='worker' && !s.hero){ const au=state.upg[owner];   // Barracks army upgrades (Drill/Banner)
    if (au){ if (au.armyHp){ e.maxHp+=au.armyHp; e.hp+=au.armyHp; } if (au.armySpeed) e.speed+=au.armySpeed; } }
  if (RACES[state.race[owner]]){                               // racial balance profile (Orc tanky, Elf fast/fragile)
    const R = RACES[state.race[owner]]; e.race = state.race[owner];
    e.maxHp = Math.round(e.maxHp * R.hpMul); e.hp = e.maxHp;
    e.dmg = Math.round(e.dmg * R.dmgMul); e.speed = e.speed * R.speedMul;
    if (R.perk==='range' && e.atk==='ranged') e.range += 2;
  }
  if (s.bounty){ e.bounty=s.bounty; e.xpReward=s.xp; e.isBoss=!!s.boss; }
  mesh.userData.ent = e;
  scene.add(mesh); entities.push(e); return e;
}
// ---- lane-creep network sync: the host streams its real creeps; peers render display-only GHOSTS ----
export const creeps = () => entities.filter(e => e.kind==='unit' && e.alive && e.isCreep);
// a creep that exists only to be SEEN on a peer — its position/HP come entirely from the host snapshot,
// the local sim never drives or damages it (host stays authoritative for all creep combat)
export function spawnGhostCreep(type, owner, x, z){
  const s = UNIT[type] || UNIT.soldier;
  const mesh = MODELS.makeUnit(type, owner, undefined, state.race[owner]);
  mesh.position.set(x, worldHeight(x,z), z);
  const e = { id:_id++, kind:'unit', type, owner, mesh, alive:true, isCreep:true, _netGhost:true, selected:false, _baseScale:mesh.scale.x||1,
    hp:s.hp, maxHp:s.hp, barH:3.2, st:'idle', atk:s.atk, range:s.range, speed:s.speed,
    atkType:ATK_TYPE[type]||'normal', armor:ARMOR[type]||'medium', flying:!!s.flying, flyH:0 };
  mesh.userData.ent = e; scene.add(mesh); entities.push(e); return e;
}
export function removeGhost(e){ e.alive=false; if (e.mesh) scene.remove(e.mesh); FX.dropBar(e); const i=entities.indexOf(e); if (i>=0) entities.splice(i,1); }
// ---- building network sync: towers + keeps are host-authoritative (HP + destruction → consistent objectives & win/lose) ----
// stable id from type+owner+rounded position (buildings never move and are placed identically on every client)
export const buildingNetKey = b => b.type + '#' + b.owner + '@' + Math.round(b.mesh.position.x) + ',' + Math.round(b.mesh.position.z);
export const netBuildings = () => entities.filter(e => e.kind==='building' && e.owner!==NEUTRAL);   // player/enemy structures (the Merchant is neutral & invulnerable)
export const buildingByNetKey = k => entities.find(e => e.kind==='building' && buildingNetKey(e)===k);
export function netKillBuilding(b){ if (b && b.alive){ b.hp = 0; die(b, null); } }   // apply a host-reported destruction locally (→ checkKeeps → win/lose)
export const heroAlive = owner => units().some(u => u.owner===owner && u.isHero);
// choose/change a race: re-stat + re-skin all of that owner's existing units
export function setRace(owner, key){
  const newR = RACES[key]; if (!newR) return;
  const oldR = RACES[state.race[owner]] || RACES.human;
  state.race[owner] = key;
  for (const u of units()){ if (u.owner!==owner) continue;
    // heroes carry level/talent/item stats that race ratios must NOT rescale — just reskin + retag them
    if (u.isHero){ u.race = key; reskinUnit(u, key); continue; }
    const frac = u.maxHp>0 ? u.hp/u.maxHp : 1;
    u.maxHp = Math.round(u.maxHp * newR.hpMul/oldR.hpMul); u.hp = Math.round(u.maxHp * frac);
    u.dmg = Math.round(u.dmg * newR.dmgMul/oldR.dmgMul); u.speed = u.speed * newR.speedMul/oldR.speedMul;
    if (u.atk==='ranged'){ if (newR.perk==='range' && oldR.perk!=='range') u.range += 2;       // reversible elf range perk
      else if (oldR.perk==='range' && newR.perk!=='range') u.range -= 2; }
    u.race = key; reskinUnit(u, key);
  }
  for (const b of buildings()){ if (b.owner===owner) reskinBuilding(b, key); }   // racial building look
}
function reskinBuilding(b, race){
  if (!b.mesh) return;
  const pos=b.mesh.position.clone(), rot=b.mesh.rotation.clone(), sel=b.selected;
  scene.remove(b.mesh);
  const m = MODELS.makeBuilding(b.type, b.owner, b.branch, b.tlvl, race); m.position.copy(pos); m.rotation.copy(rot);
  if (b.state==='building') m.scale.multiplyScalar(Math.min(1, 0.4+0.6*(b.prog||0)));
  else if (b.type==='keep' && (b.tier||1)>1) m.scale.multiplyScalar(1+0.06*(b.tier-1));
  const ring = MODELS.selectionRing(b.owner, 5.5); ring.visible=sel; m.add(ring);
  b.mesh=m; b.ring=ring; m.userData.ent=b; scene.add(m);
}
function reskinUnit(u, race){
  if (!u.mesh) return;
  const pos = u.mesh.position.clone(), rot = u.mesh.rotation.clone(), sel = u.selected;
  u.mesh.traverse(c => { if (c.isMesh && c.geometry) c.geometry.dispose(); });   // free per-unit geometries (materials are shared/cached — do NOT dispose)
  scene.remove(u.mesh);
  const m = MODELS.makeUnit(u.type, u.owner, u.heroClass, race); m.position.copy(pos); m.rotation.copy(rot);
  const ring = MODELS.selectionRing(u.owner, 1.0); ring.visible = sel; m.add(ring);
  u.mesh = m; u.ring = ring; m.userData.ent = u; scene.add(m);
  if (u.inTower) m.visible = false;   // keep garrisoned units sheltered (hidden) across a re-skin
  if (u.vet>0) MODELS.markVeterancy(m, u.vet);
}
// apply a difficulty preset: resets the enemy economy + AI tuning (called from the intro)
export function setDifficulty(key){
  const d = DIFFICULTY[key] || DIFFICULTY.captain;
  state.res[ENEMY].gold = d.gold; state.res[ENEMY].wood = d.wood;
  state.diff = { trainMul:d.trainMul, waveMul:d.waveMul, income:d.income };
  state.difficulty = key;
}
// frequency map of armour types among an owner's living combat units (for AI counter-picking)
export function armyComposition(owner){
  const m = {};
  for (const u of units()){ if (u.owner!==owner || u.type==='worker' || u.inTower) continue; const a=u.armor||'medium'; m[a]=(m[a]||0)+1; }
  return m;
}
// neutral creep camp: a monster that guards a spot, aggros nearby, and leashes back home
export function spawnCreep(type, x, z, home){
  const e = spawnUnit(type, NEUTRAL, x, z);
  e.st='guard'; e.home = home || { x, z }; e.leash = e.isBoss ? 30 : 20; e.aggro = e.isBoss ? 20 : 15;
  // RIFT LORD: in MOBA the jungle boss scales with match time, so an early Roshan is a skirmish and a late one is a game-ender
  if (e.isBoss && state.mode==='moba'){
    const m = 1 + Math.min(0.96, (state.time/240) * 0.6);   // +60% per 4 min, capped at +96% (cap reached ~6.4 min)
    e.maxHp = Math.round(e.maxHp*m); e.hp = e.maxHp;
    e.dmg = Math.round(e.dmg*m); e.bounty = Math.round((e.bounty||0)*m);
    e._riftLord = m;
    if (m > 1.05){ e.mesh.scale.multiplyScalar(Math.min(1.35, 0.9 + m*0.28)); e._baseScale = e.mesh.scale.x; }   // visibly bigger; re-base so the hit-flinch doesn't snap it back to size 1
  }
  return e;
}
// ---- monster camps that respawn after being wiped out ----
export const camps = [];
function spawnCampMembers(c){
  c.members = [];
  if (c.kind==='boss'){ c.members.push(spawnCreep('behemoth', c.x, c.z, { x:c.x, z:c.z })); }
  else if (c.kind==='golem'){ c.members.push(spawnCreep('golem', c.x, c.z, { x:c.x, z:c.z }));   // lone stone guardian (+ a couple of small creep escorts)
    for (let i=0;i<Math.max(0,(c.count||1)-1);i++){ const a=i/Math.max(1,(c.count-1))*6.283, r=6;
      c.members.push(spawnCreep('creep', c.x+Math.cos(a)*r, c.z+Math.sin(a)*r, { x:c.x, z:c.z })); } }
  else for (let i=0;i<c.count;i++){ const a=i/c.count*6.283, r=4+(i%2)*2;
    c.members.push(spawnCreep('creep', c.x+Math.cos(a)*r, c.z+Math.sin(a)*r, { x:c.x, z:c.z })); }
}
export function registerCamp(kind, x, z, count){
  const c = { kind, x, z, count, members:[], respawnT: CAMP_RESPAWN };
  spawnCampMembers(c); camps.push(c); return c;
}
// wipe every entity/node/pickup/obelisk/camp from the sim + scene (used to swap into the MOBA map)
export function resetWorld(){
  for (const arr of [entities, nodes, pickups, obelisks]) for (const e of arr) if (e.mesh) scene.remove(e.mesh);
  entities.length=0; nodes.length=0; pickups.length=0; obelisks.length=0; camps.length=0; state.obstacles.length=0;
  state.status='play'; state.firstBlood=false;
  state.streak={ [PLAYER]:{n:0,t:-99}, [ENEMY]:{n:0,t:-99} };
  state.deadHero={ [PLAYER]:null, [ENEMY]:null };
  state.heroDeaths={ [PLAYER]:0, [ENEMY]:0 }; state.heroRespawn={ [PLAYER]:null, [ENEMY]:null };
  state.respawns=[]; state.myOwner=PLAYER; state.netPeer=false; state.myNetRespawn=null; state.netMatch=false; state.killFeed=[]; state.pings=[]; state.megaCreep={ [PLAYER]:0, [ENEMY]:0 };
  for (const r of state.runes) if (r.mesh) scene.remove(r.mesh); state.runes=[];
  for (const w of state.wards) if (w.mesh) scene.remove(w.mesh); state.wards=[];
  state.alert={ x:0, z:0, age:99 }; state.talentPending.length=0;
  state.time=0;   // fresh match clock — else the Rift Lord (scales with state.time) spawns maxed on match 2+ in the same page load
  // fresh research/upgrade state each match (Forge weapon/armor/edge, Spire arcane/divine, army upgrades) — else it leaked into game 2 in the same page load
  state.upg={ [PLAYER]:{ weapon:0, armor:0, edge:0, arcane:0, divine:0, armyHp:0, armySpeed:0 }, [ENEMY]:{ weapon:0, armor:0, edge:0, arcane:0, divine:0, armyHp:0, armySpeed:0 } };
  state.bup={ [PLAYER]:{}, [ENEMY]:{} };
}
function updateCamps(dt){
  for (const c of camps){
    const anyAlive = c.members.some(m => m.alive);
    if (anyAlive){ c.respawnT = CAMP_RESPAWN; }                 // keep timer primed while guards live
    else { c.respawnT -= dt; if (c.respawnT <= 0){ spawnCampMembers(c); c.respawnT = CAMP_RESPAWN; } }
  }
}
// air layer: only ranged units / non-siege towers / other flyers can target flying units
function canHitAir(e){ return e.kind==='building' ? (!!e.proj && e.proj!=='siege') : (e.atk==='ranged'); }
const groundY = e => worldHeight(e.mesh.position.x, e.mesh.position.z) + (e.flyH||0);
export function spawnBuilding(type, owner, x, z, instant=false){
  const s = BUILDING[type];
  const mesh = MODELS.makeBuilding(type, owner, undefined, undefined, state.race[owner]);
  mesh.position.set(x, worldHeight(x,z), z);
  const ring = MODELS.selectionRing(owner, 5.5); mesh.add(ring);
  const e = { id:_id++, kind:'building', type, owner, mesh, ring, alive:true, selected:false,
    hp: instant? s.hp : Math.max(1, s.hp*0.1), maxHp:s.hp, food:s.food||0, sight:s.sight,
    dmg:s.dmg||0, range:s.range||0, atkCd:s.atkCd||1, cool:0,
    state: instant?'done':'building', prog: instant?1:0, buildT:s.build||1,
    queue:[], ptimer:0, rally:null, barH: type==='wall'||type==='gate'?7:14, armor:'fortified' };
  if (type==='keep') e.tier = 1;
  if (s.shop) e.isShop = true;     // neutral merchant: invulnerable, never targeted
  if (type==='tower'){ e.branch='dart'; e.tlvl=1; e.garrison=[]; e.targetMode='near'; applyTowerStats(e); }
  if (!e.isShop){ e._dmgMarks = MODELS.damageMarks(type); mesh.add(e._dmgMarks); e._dmgTier = -1; }   // battle-damage cracks (revealed as HP falls)
  mesh.userData.ent = e;
  scene.add(mesh); entities.push(e); return e;
}
function applyTowerStats(b){ const st = (TOWER[b.branch]||TOWER.dart)[b.tlvl] || TOWER.dart[1];
  b.dmg=st.dmg; b.range=st.range; b.atkCd=st.atkCd; b.proj=st.proj; b.splash=st.splash||0; b.chain=st.chain||0; b.burn=st.burn||0; b.slow=st.slow||0; b.slowT=st.slowT||0; b.tcolor=st.color; b.atkType=TOWER_ATK[b.branch]||'pierce'; b.amp=st.amp||0; }
// Beacon amplifier: the strongest friendly Beacon whose aura covers this tower → +amp% damage to its shots
export function towerAmp(b){
  let amp = 0;
  if (b.branch==='beacon') return 0;
  for (const o of buildings()){ if (o.owner!==b.owner || o.branch!=='beacon' || o.state!=='done' || !(o.amp>0)) continue;
    if (dxz(o.mesh.position, b.mesh.position.x, b.mesh.position.z) <= o.range && o.amp > amp) amp = o.amp; }
  return amp;
}
export function towerUpgrades(b){
  // returns the list of available upgrades {branch, lvl, cost, label}
  if (b.type!=='tower' || b.state!=='done') return [];
  if (b.branch==='dart') return TOWER_BRANCHES.map(br => ({ branch:br, lvl:2, cost:TOWER[br][2].cost, label:br[0].toUpperCase()+br.slice(1) }));   // single source of truth (data.TOWER_BRANCHES)
  const next = TOWER[b.branch][b.tlvl+1];
  return next ? [{ branch:b.branch, lvl:b.tlvl+1, cost:next.cost, label:'Upgrade Lv'+(b.tlvl+1) }] : [];
}
export function upgradeTower(b, branch, lvl){
  const st = TOWER[branch] && TOWER[branch][lvl]; if (!st || !st.cost) return false;
  if (state.res[b.owner].gold < st.cost.gold || state.res[b.owner].wood < st.cost.wood) return false;
  state.res[b.owner].gold -= st.cost.gold; state.res[b.owner].wood -= st.cost.wood;
  b.branch=branch; b.tlvl=lvl; applyTowerStats(b);
  // re-skin: swap the mesh for the branch model at the same transform
  const old=b.mesh, pos=old.position.clone(), rot=old.rotation.clone();
  scene.remove(old);
  const nm = MODELS.makeBuilding('tower', b.owner, branch, lvl, state.race[b.owner]); nm.position.copy(pos); nm.rotation.copy(rot);
  const ring = MODELS.selectionRing(b.owner, 5.5); ring.visible=b.selected; nm.add(ring);
  b.mesh=nm; b.ring=ring; nm.userData.ent=b; scene.add(nm);
  if (b.owner===PLAYER) sfx('done');
  FX.burst(pos.clone().setY(pos.y+9), b.tcolor, 18, 5, 4);
  return true;
}
// pre-build a tower at a given branch+level for free (MOBA lane towers ship at level 5)
export function setTowerTier(b, branch, lvl){
  if (!b || b.type!=='tower') return false;
  b.branch=branch; b.tlvl=lvl; applyTowerStats(b);
  const old=b.mesh, pos=old.position.clone(), rot=old.rotation.clone(); scene.remove(old);
  const nm = MODELS.makeBuilding('tower', b.owner, branch, lvl, state.race[b.owner]); nm.position.copy(pos); nm.rotation.copy(rot);
  const ring = MODELS.selectionRing(b.owner, 5.5); ring.visible=b.selected; nm.add(ring);
  b.mesh=nm; b.ring=ring; nm.userData.ent=b; scene.add(nm);
  return true;
}
export function spawnNode(kind, x, z, rich){
  const mesh = kind==='gold' ? MODELS.makeGoldNode(rich) : MODELS.makeTreeNode();
  mesh.position.set(x, worldHeight(x,z), z);
  const ring = MODELS.selectionRing(0, rich?4.6:3.2); mesh.add(ring);
  const amount = NODE_AMOUNT[kind] * (rich ? 4 : 1);     // super-mines hold 4× gold
  const n = { id:_id++, kind:'node', type:kind, rich:!!rich, mesh, ring, amount, max:amount, alive:true, selected:false };
  mesh.userData.ent = n; scene.add(mesh); nodes.push(n); return n;
}

// link meshes back to entities for picking
export function linkPick(e){ e.mesh.userData.ent = e; }

// ---------------- hero items ----------------
export function spawnPickup(key, x, z){
  const isActive = !ITEMS[key] && !!ACTIVES[key];   // actives (e.g. Cheese) can drop as contestable ground pickups too
  const def = ITEMS[key] || ACTIVES[key]; if (!def) return null;
  const mesh = MODELS.makePickup(def); mesh.position.set(x, worldHeight(x,z), z);
  const p = { id:_id++, kind:'pickup', item:key, active:isActive, mesh, alive:true, bob:Math.random()*6 };
  mesh.userData.ent = p; scene.add(mesh); pickups.push(p); return p;
}
export function equipItem(hero, key, silent){
  const it = ITEMS[key]; if (!it || !hero || !hero.alive || !hero.isHero) return false;   // artifacts are hero-only
  hero.items = hero.items || [];
  if (hero.items.length >= ITEM_MAX) return false;
  if (it.boss && hero.items.includes(key)) return false;   // boss trophies are unique — no stacking a second Riftcrown by re-farming the boss (campaign hero-carry made that a route)
  hero.items.push(key);
  if (it.dmg) hero.dmg += it.dmg;
  if (it.hp){ hero.maxHp += it.hp; hero.hp += it.hp; }
  if (it.speed) hero.speed = Math.max(2, hero.speed + it.speed);
  if (it.range) hero.range += it.range;
  if (it.lifesteal) hero.lifesteal = (hero.lifesteal||0) + it.lifesteal;
  if (it.crit) hero.crit = (hero.crit||0) + it.crit;
  if (it.regen) hero.regen = (hero.regen||0) + it.regen;
  if (it.mana && hero.maxMana){ hero.maxMana += it.mana; hero.mana += it.mana; }
  if (it.manaReg) hero.manaRegen = (hero.manaRegen||0) + it.manaReg;
  if (it.aspd) hero.aspd = (hero.aspd||0) + it.aspd;   // permanent attack-speed (stacks with buffHaste in the cool calc)
  if (silent) return true;   // network re-sync: no FX/sound
  FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+2), it.boss?'#c79bff':'#ffe07a', 16, 3, 4);
  if (hero.owner===state.myOwner){ FX.floatText(hero.mesh.position.clone().setY(hero.barH), it.name, '#ffe07a'); sfx('done'); }
  return true;
}
// re-sync a hero's whole inventory to exactly `keys` (clears + re-equips silently) — used by peers to mirror the host's authoritative items
export function setHeroItems(hero, keys){
  if (!hero || !hero.isHero) return;
  const cur = (hero.items||[]).join(','), want = (keys||[]).join(',');
  if (cur === want) return;   // already in sync — no churn
  const manaFrac = (hero.maxMana>0) ? hero.mana/hero.maxMana : 0;   // preserve mana % across the clear+re-equip (mana items shift maxMana)
  while (hero.items && hero.items.length) removeItemAt(hero, hero.items.length-1);   // clear all + reverse stats
  for (const k of (keys||[])) if (ITEMS[k]) equipItem(hero, k, true);
  if (hero.maxMana>0) hero.mana = Math.min(hero.maxMana, manaFrac*hero.maxMana);
}
function updatePickups(dt){
  for (const p of pickups){ if (!p.alive) continue;
    if (p.mesh.userData.spin) p.mesh.userData.spin.rotation.y += dt*2.2;
    p.bob += dt*2; p.mesh.position.y = worldHeight(p.mesh.position.x, p.mesh.position.z) + Math.sin(p.bob)*0.22;
    for (const u of units()){ if (!u.isHero) continue;
      if (dxz(u.mesh.position, p.mesh.position.x, p.mesh.position.z) < 3.2){
        if (p.active){ u.actives = u.actives || [];   // contestable active drop (Cheese): any hero can grab it, capped to one
          if (u.actives.some(x=>x.key===p.item)) continue;   // already holding one → leave it for someone else
          u.actives.push({ key:p.item, charges:ACTIVES[p.item].charges||1, cd:0 });
          if (u.owner===state.myOwner) FX.floatText(u.mesh.position.clone().setY(u.barH+1), '🧀 '+ACTIVES[p.item].name, '#ffe07a'); }
        else equipItem(u, p.item);
        p.alive=false; scene.remove(p.mesh); break; } }
  }
  for (let i=pickups.length-1;i>=0;i--) if (!pickups[i].alive) pickups.splice(i,1);
}

// ---- Mystic Merchant shop ----
export function nearMerchant(u){ if (!u) return null; for (const b of buildings()) if (b.isShop && d2(u,b) <= SHOP_RANGE) return b; return null; }
// the player's hero standing near a given shop (so you can buy by selecting the shop itself)
export function heroAtShop(shop){ if (!shop) return null; for (const u of units()) if (u.isHero && u.owner===PLAYER && d2(u,shop) <= SHOP_RANGE) return u; return null; }
export function buyItem(hero, key){
  if (!hero || !hero.isHero || !hero.alive || !nearMerchant(hero)) return false;
  const it = ITEMS[key]; if (!it || !it.cost) return false;
  if (state.netPeer && hero._isMine && _buyRelay) _buyRelay(key);   // host applies the authoritative purchase; gold + items stream back (the local buy below is optimistic)
  if (it.recipe){                                            // RECIPE: must own both components, pay the combine cost (frees a slot 2→1)
    const r = it.recipe; const items = hero.items || [];
    if (!r.from.every(c => items.includes(c))) return false;
    if (state.res[hero.owner].gold < r.combine) return false;
    for (const c of r.from){ const i = hero.items.indexOf(c); if (i>=0) removeItemAt(hero, i); }   // consume components
    state.res[hero.owner].gold -= r.combine; equipItem(hero, key);
    if (hero.owner===state.myOwner) sfx('buy');
    return true;
  }
  if ((hero.items ? hero.items.length : 0) >= ITEM_MAX) return false;
  if (state.res[hero.owner].gold < it.cost) return false;
  state.res[hero.owner].gold -= it.cost; equipItem(hero, key);
  if (hero.owner===state.myOwner) sfx('buy');
  return true;
}
// ---- permanent hero upgrades (gold-only stat levels; persist through death via the stored maxHp/dmg/… ) ----
export const upgradeCost = (key, lvl) => { const u=HERO_UPGRADES[key]; return u ? Math.round(u.base * Math.pow(u.grow, lvl)) : 0; };
export const heroUpgradeLevel = (hero, key) => (hero && hero.upgrades && hero.upgrades[key]) || 0;
function applyUpgradeStat(hero, u){
  switch (u.stat){
    case 'dmg':   hero.dmg += u.per; break;
    case 'maxHp': hero.maxHp += u.per; hero.hp = Math.min(hero.maxHp, hero.hp + u.per); break;   // grant the new HP immediately
    case 'armor': hero.armor = (hero.armor||0) + u.per; break;
    case 'speed': hero.speed += u.per; break;
    case 'aspd':  hero.aspd  = (hero.aspd||0)  + u.per; break;
  }
}
export function buyUpgrade(hero, key){
  if (!hero || !hero.isHero || !hero.alive || !nearMerchant(hero)) return false;
  const u = HERO_UPGRADES[key]; if (!u) return false;
  const lvl = heroUpgradeLevel(hero, key); if (lvl >= u.max) return false;
  const cost = upgradeCost(key, lvl);
  if (state.netPeer && hero._isMine && _buyRelay) _buyRelay('upg:'+key);   // host applies the authoritative purchase; gold streams back (local buy is optimistic)
  if (state.res[hero.owner].gold < cost) return false;
  state.res[hero.owner].gold -= cost;
  hero.upgrades = hero.upgrades || {}; hero.upgrades[key] = lvl + 1;
  applyUpgradeStat(hero, u);
  if (hero.owner===state.myOwner){ sfx('buy'); FX.floatText(hero.mesh.position.clone().setY(hero.barH), u.icon+' '+u.name+' '+(lvl+1), '#7fe0ff'); }
  return true;
}
export function buyUpgradeFor(netOwner, key){
  const u = entities.find(e => e.isHero && e.alive && e._netOwner === netOwner); if (!u) return false;
  return buyUpgrade(u, key);
}
// refund value for selling an equipped artifact (50% of its cost)
export const itemSellValue = key => Math.round((ITEMS[key] && ITEMS[key].cost || 0) * SELL_REFUND);
// sell the artifact in inventory slot `idx`: remove it, REVERSE its stat bonuses, refund gold
// remove the item at idx and reverse its stat bonuses (no gold) — shared by selling and recipe-combining
function removeItemAt(hero, idx){
  const key = hero.items[idx], it = ITEMS[key]; if (!it) return;
  hero.items.splice(idx, 1);
  if (it.dmg) hero.dmg -= it.dmg;
  if (it.hp){ hero.maxHp -= it.hp; hero.hp = Math.min(hero.hp, hero.maxHp); }
  if (it.speed) hero.speed = Math.max(2, hero.speed - it.speed);
  if (it.range) hero.range -= it.range;
  if (it.lifesteal) hero.lifesteal = Math.max(0, (hero.lifesteal||0) - it.lifesteal);
  if (it.crit) hero.crit = Math.max(0, (hero.crit||0) - it.crit);
  if (it.regen) hero.regen = Math.max(0, (hero.regen||0) - it.regen);
  if (it.mana && hero.maxMana){ hero.maxMana = Math.max(50, hero.maxMana - it.mana); hero.mana = Math.min(hero.mana, hero.maxMana); }
  if (it.manaReg) hero.manaRegen = Math.max(0, (hero.manaRegen||0) - it.manaReg);
  if (it.aspd) hero.aspd = Math.max(0, (hero.aspd||0) - it.aspd);
}
export function sellItem(hero, idx){
  if (!hero || !hero.isHero || !hero.alive || !hero.items || idx<0 || idx>=hero.items.length) return false;
  const key = hero.items[idx], it = ITEMS[key]; if (!it) return false;
  const refund = itemSellValue(key); removeItemAt(hero, idx);
  if (refund) state.res[hero.owner].gold += refund;
  if (hero.owner===state.myOwner){ sfx('coin'); FX.floatText(hero.mesh.position.clone().setY(hero.barH), '+'+refund+'g · sold '+it.name, '#f6c453'); }
  return true;
}
// can this hero combine the recipe `key` right now? → { owned:bool, afford:bool, combine, from }
export function recipeStatus(hero, key){
  const it = ITEMS[key]; const r = it && it.recipe; if (!r) return null;
  const items = hero.items || [];
  const owned = r.from.every(c => items.includes(c));
  return { owned, afford: state.res[hero.owner].gold >= r.combine, combine:r.combine, from:r.from };
}
// ---- active/consumable items ----
function nearestKeep(e){ let best=null,bd=1e9; for (const b of buildings()){ if (b.owner!==e.owner||b.type!=='keep'||b.state!=='done') continue; const d=d2(e,b); if(d<bd){bd=d;best=b;} } return best; }
export function buyActive(hero, key){
  if (!hero || !hero.isHero || !hero.alive || !nearMerchant(hero)) return false;
  const a = ACTIVES[key]; if (!a || state.res[hero.owner].gold < a.cost) return false;
  hero.actives = hero.actives || [];
  const ex = hero.actives.find(x => x.key===key);
  if (ex && !a.charges) return false;        // cd-based active already owned → don't burn gold on a no-op re-buy
  state.res[hero.owner].gold -= a.cost;
  if (ex){ ex.charges = (ex.charges||0) + (a.charges||0); }
  else hero.actives.push({ key, charges:a.charges||0, cd:0 });
  if (hero.owner===PLAYER) sfx('buy');
  return true;
}
export function useActive(hero, key){
  if (!hero || !hero.alive) return false;
  const a = ACTIVES[key], slot = (hero.actives||[]).find(x => x.key===key);
  if (!a || !slot || (slot.cd||0) > 0) return false;
  if (a.charges && (slot.charges||0) <= 0) return false;
  if (state.netPeer && hero._isMine && _activeRelay) _activeRelay(key);   // peer: tell the host to apply this active for real (the local effect below is optimistic)
  if (key==='potion'){ hero.hp = Math.min(hero.maxHp, hero.hp + a.heal);
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+1.5), '#7fe0a0', 14, 3, 4); }
  else if (key==='scroll'){ const keep = nearestKeep(hero); if (!keep) return false;
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+2), '#9fd0ff', 22, 4, 5);
    const ex = exitPoint(keep); hero.mesh.position.set(ex.x, worldHeight(ex.x,ex.z), ex.z); hero.st='idle'; hero.target=null;
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+2), '#9fd0ff', 22, 4, 5); }
  else if (key==='blink'){ const t = nearestEnemy(hero, 60);
    let dx, dz; if (t){ dx=t.mesh.position.x-hero.mesh.position.x; dz=t.mesh.position.z-hero.mesh.position.z; }
    else { dx=Math.sin(hero.mesh.rotation.y); dz=Math.cos(hero.mesh.rotation.y); }
    const d=Math.hypot(dx,dz)||1, dist=Math.min(a.range, d-2 > 0 ? d-2 : d);
    const nx=hero.mesh.position.x+dx/d*dist, nz=hero.mesh.position.z+dz/d*dist;
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+1), '#c79bff', 10, 3, 3);
    hero.mesh.position.set(nx, worldHeight(nx,nz)+(hero.flyH||0), nz);
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+1), '#c79bff', 10, 3, 3); }
  else if (key==='glyph'){ hero._invuln = a.invuln; hero.slow=null; if (hero.burn) hero.burn=null;   // invulnerable + cleanse
    FX.pillar(hero.mesh.position.x, worldHeight(hero.mesh.position.x,hero.mesh.position.z), hero.mesh.position.z, '#ffe07a', 4, 0.8, 1);
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+1.6), '#ffe07a', 22, 3, 5);
    if (hero.owner===state.myOwner) FX.floatText(hero.mesh.position.clone().setY(hero.barH), 'INVULNERABLE', '#ffe07a'); }
  else if (key==='forcestaff'){ const R=a.radius||9;                                                // shove nearby enemies away + self heal
    for (const o of units()){ if (o.owner===hero.owner || !o.alive || o.kind!=='unit') continue;
      if (dxz(o.mesh.position, hero.mesh.position.x, hero.mesh.position.z) > R) continue;
      const ang = Math.atan2(o.mesh.position.x-hero.mesh.position.x, o.mesh.position.z-hero.mesh.position.z);
      o._knock = { vx: Math.sin(ang)*a.push, vz: Math.cos(ang)*a.push, t:0, dur:0.3 };
      FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.2), '#cfe0ff', 6, 2, 4); }
    if (a.heal) hero.hp = Math.min(hero.maxHp, hero.hp + a.heal);
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+1.4), '#cfe0ff', 16, 3, 5); }
  else if (key==='soulbolt'){ const tgt = nearestEnemy(hero, a.range); if (!tgt) return false;   // offensive nuke — bolt the nearest enemy
    const from = hero.mesh.position.clone().setY(hero.mesh.position.y+1.6);
    const to = tgt.mesh.position.clone().setY(tgt.mesh.position.y+1.2);
    FX.projectile(from, to, { kind:'bolt', color:'#b98bff', speed:95, onHit:()=>{ FX.burst(to,'#b98bff',14,2.5,4); } });
    dealDamage(tgt, a.dmg, hero, {spell:true});   // instant magic burst — the bolt is cosmetic
    sfx('zap'); }
  else if (key==='warhorn'){ const R=a.radius||12;                                                // rally: timed dmg + haste aura on self & nearby allies
    for (const o of units()){ if (o.owner!==hero.owner || !o.alive || o.kind!=='unit') continue;
      if (dxz(o.mesh.position, hero.mesh.position.x, hero.mesh.position.z) > R) continue;
      o.buffHaste = Math.max(o.buffHaste||0, a.haste||0); o.buffDmg = Math.max(o.buffDmg||0, a.dmg||0);
      o.buffT = Math.max(o.buffT||0, a.dur||6);
      FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.3), '#ffd06a', 6, 2, 4); }
    FX.pillar(hero.mesh.position.x, worldHeight(hero.mesh.position.x,hero.mesh.position.z), hero.mesh.position.z, '#ffd06a', 4, 0.8, 1);
    if (hero.owner===state.myOwner) FX.floatText(hero.mesh.position.clone().setY(hero.barH), 'RALLY', '#ffd06a'); }
  else if (key==='cheese'){ hero.hp = hero.maxHp; hero.shield = Math.max(hero.shield||0, a.shield||0);   // Roshan Cheese: instant full heal + big shield
    FX.pillar(hero.mesh.position.x, worldHeight(hero.mesh.position.x,hero.mesh.position.z), hero.mesh.position.z, '#ffe07a', 4, 0.9, 1.2);
    FX.burst(hero.mesh.position.clone().setY(hero.mesh.position.y+1.6), '#ffd86a', 24, 3, 5);
    if (hero.owner===state.myOwner) FX.floatText(hero.mesh.position.clone().setY(hero.barH), '🧀 CHEESE', '#ffe07a'); }
  else if (key==='fortify'){ const R=a.radius||44; let any=false;   // Glyph of Fortification: shield + heal your buildings NEAR the hero (reactive defend-the-push, not a map-wide refresh)
    for (const b of buildings()){ if (b.owner!==hero.owner || !b.alive) continue;
      if (dxz(b.mesh.position, hero.mesh.position.x, hero.mesh.position.z) > R) continue;
      b.shield = Math.max(b.shield||0, a.shield||0); if (a.heal) b.hp = Math.min(b.maxHp, b.hp + a.heal); any=true;
      FX.burst(b.mesh.position.clone().setY(b.mesh.position.y+3), '#9fd0ff', 8, 3, 4); }
    if (!any) return false;   // nothing in range → don't burn the cooldown
    if (hero.owner===state.myOwner) FX.floatText(hero.mesh.position.clone().setY(hero.barH), 'FORTIFY', '#9fd0ff'); }
  else if (key==='smoke'){ const R=a.radius||16;   // Smoke of Deceit: stealth + haste for the hero and nearby allied heroes
    for (const o of units()){ if (o.owner!==hero.owner || !o.isHero || !o.alive) continue;
      if (dxz(o.mesh.position, hero.mesh.position.x, hero.mesh.position.z) > R) continue;
      o._invis = a.dur||8; o._smokeSpd = a.haste||0.3;
      FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.4), '#9a9aa8', 16, 3, 4); }
    if (hero.owner===state.myOwner) FX.floatText(hero.mesh.position.clone().setY(hero.barH), '💨 SMOKE', '#b6b6c4'); }
  else if (a.ward){ spawnWard(hero.owner, hero.mesh.position.x, hero.mesh.position.z, a.ward, a);   // plant a vision / sentry ward here
    if (hero.owner===state.myOwner) FX.floatText(hero.mesh.position.clone().setY(hero.barH), a.ward==='sentry'?'sentry placed':'ward placed', '#9fd0ff'); }
  if (a.charges){ slot.charges--; if (slot.charges<=0) hero.actives = hero.actives.filter(x => x!==slot); }
  if (a.cd) slot.cd = a.cd;
  if (hero.owner===PLAYER) sfx('done');
  return true;
}

export function hireMerc(owner, type, shop){
  const m = SHOP_MERCS.find(x => x.type===type); if (!m || !shop) return false;
  if (state.res[owner].gold < m.gold) return false;
  if (state.food[owner].used + UNIT[type].food > state.food[owner].cap) return false;
  state.res[owner].gold -= m.gold;
  const ex = exitPoint(shop); const u = spawnUnit(type, owner, ex.x, ex.z); linkPick(u);
  recomputeFood(); if (owner===PLAYER) sfx('done'); return u;
}

// ---- capturable Arcane Obelisks ----
export function spawnObelisk(otype, x, z){
  const O = OBELISK[otype]; if (!O) return null;
  const mesh = MODELS.makeObelisk(O.color); mesh.position.set(x, worldHeight(x,z), z);
  const ob = { id:_id++, kind:'obelisk', otype, owner:NEUTRAL, mesh, alive:true, prog:0, capBy:-1, sight:O.sight||0 };
  mesh.userData.ent = ob; scene.add(mesh); obelisks.push(ob); return ob;
}
// Mercenary Camp = a capturable obelisk guarded by a one-time ring of neutral creeps you must clear first
export function spawnMercCamp(x, z){
  const ob = spawnObelisk('merc', x, z); if (!ob) return null;
  for (let i=0;i<3;i++){ const a=i/3*6.283, r=5; spawnCreep('creep', x+Math.cos(a)*r, z+Math.sin(a)*r, { x, z }); }
  return ob;
}
function setObeliskOwner(ob, owner){
  ob.owner = owner;
  if (OBELISK[ob.otype] && OBELISK[ob.otype].merc) ob.mercT = OBELISK[ob.otype].mercEvery;   // re-arm a full merc interval on capture
  const col = owner===PLAYER ? '#5ab0ff' : owner===ENEMY ? '#ff6a4a' : '#8a8a8a';
  const ring = ob.mesh.userData.ownerRing; if (ring) ring.material.color.set(col);
  FX.burst(ob.mesh.position.clone().setY(ob.mesh.position.y+9), col, 26, 5, 5);
  if (owner===PLAYER){ sfx('done'); FX.floatText(ob.mesh.position.clone().setY(ob.mesh.position.y+11), OBELISK[ob.otype].name+' captured!', '#9fd0ff'); }
  else if (owner===ENEMY) FX.floatText(ob.mesh.position.clone().setY(ob.mesh.position.y+11), OBELISK[ob.otype].name+' lost', '#ff9a6a');
}
function updateObelisks(dt){
  if (state.netPeer) return;   // online: obelisk capture + War buff are host-authoritative (host's damage is authoritative); peers don't run a divergent local capture
  state.warBuff[PLAYER] = false; state.warBuff[ENEMY] = false;
  for (const ob of obelisks){
    if (ob.mesh.userData.spin) ob.mesh.userData.spin.rotation.y += dt*1.0;
    const O = OBELISK[ob.otype];
    let n0 = false, n1 = false, guarded = false;
    for (const u of units()){ if (!u.alive) continue; const d = dxz(u.mesh.position, ob.mesh.position.x, ob.mesh.position.z);
      if (d <= OBELISK_RANGE){ if (u.owner===PLAYER) n0 = true; else if (u.owner===ENEMY) n1 = true; }
      if (O.merc && u.owner===NEUTRAL && d <= OBELISK_RANGE+5) guarded = true; }   // merc camp: defenders block the claim
    const cap = guarded ? -1 : (n0 && !n1) ? PLAYER : (n1 && !n0) ? ENEMY : -1;   // -1 = contested / empty / guarded
    if (cap !== -1 && ob.owner !== cap){
      if (ob.capBy !== cap){ ob.capBy = cap; ob.prog = 0; }
      ob.prog += dt / OBELISK_CAP_TIME;
      if (ob.prog >= 1){ setObeliskOwner(ob, cap); ob.prog = 0; ob.capBy = -1; }
    } else if (cap === -1){ ob.capBy = -1; }
    // passive bonus while held by a player/enemy
    if (ob.owner===PLAYER || ob.owner===ENEMY){
      if (O.gold) state.res[ob.owner].gold += O.gold * dt;
      if (O.dmgMul) state.warBuff[ob.owner] = true;
      if (O.merc){                                                                // periodic free mercenary squad (supply-gated, no snowball past food cap)
        if (ob.mercT===undefined) ob.mercT = O.mercEvery;
        ob.mercT -= dt;
        if (ob.mercT <= 0){ ob.mercT = O.mercEvery;
          const squadFood = O.merc.reduce((s,mt)=>s+(UNIT[mt].food||0),0);
          if (state.food[ob.owner].used + squadFood <= state.food[ob.owner].cap){
            O.merc.forEach((mt,i)=>{ const a=i/O.merc.length*6.283; spawnUnit(mt, ob.owner, ob.mesh.position.x+Math.cos(a)*4, ob.mesh.position.z+Math.sin(a)*4); });
            recomputeFood();
            if (ob.owner===PLAYER){ FX.floatText(ob.mesh.position.clone().setY(ob.mesh.position.y+11), 'Mercenaries hired!', '#ffd27a'); sfx('done'); }
          }
        }
      }
    }
  }
}

// ---------------- economy / food ----------------
export function recomputeFood(){
  for (const o of [PLAYER, ENEMY]){
    let cap = 0, used = 0;
    for (const b of entities) if (b.kind==='building' && b.alive && b.owner===o && b.state==='done') cap += b.food||0;
    for (const u of entities) if (u.kind==='unit' && u.alive && u.owner===o) used += u.food;
    for (const b of entities) if (b.kind==='building' && b.alive && b.owner===o) for (const q of b.queue) used += UNIT[q].food;
    state.food[o].cap = cap; state.food[o].used = used;
  }
}
export function canAfford(owner, type){
  const t = UNIT[type] || BUILDING[type];
  const r = state.res[owner];
  if (r.gold < t.gold || r.wood < t.wood) return false;
  if (UNIT[type] && state.food[owner].used + t.food > state.food[owner].cap) return false;
  return true;
}
function pay(owner, type){ const t = UNIT[type]||BUILDING[type]; state.res[owner].gold -= t.gold; state.res[owner].wood -= t.wood; }

export function nearestNode(e, kind){
  let best=null, bd=1e9;
  for (const n of nodes){ if (!n.alive) continue; if (kind && n.type!==kind) continue;
    const d = dxz(n.mesh.position, e.mesh.position.x, e.mesh.position.z); if (d<bd){ bd=d; best=n; } }
  return best;
}
function nearestDrop(e){
  let best=null, bd=1e9;
  for (const b of buildings()){ if (b.owner!==e.owner) continue; if (b.type!=='keep') continue; if (b.state!=='done') continue;
    const d = d2(e,b); if (d<bd){ bd=d; best=b; } }
  return best;
}
export function assignGather(u, node){
  if (!node) return; u.node = node; u.carryType = node.type; u.st='toNode'; u.target=null;
  if (u.slot===undefined) u.slot = (u.id*2.39996) % 6.2831;   // golden-angle spread so workers ring the node
}

// ---------------- combat ----------------
export function nearestEnemy(e, sight=40){
  let best=null, bd=sight;
  const air = canHitAir(e);
  for (const o of entities){ if (!o.alive || o.owner===e.owner) continue; if (o.kind==='node' || o.isShop || o.inTower) continue;
    if (o.flying && !air) continue;                      // can't reach flyers
    if (o._invis > 0) continue;                          // Smoke of Deceit — an invisible unit can't be acquired/targeted
    const d = d2(e,o); if (d<bd){ bd=d; best=o; } }
  return best;
}
// DENY: a hero can last-hit its OWN wounded lane creep (below half HP) to rob the enemy of the gold/XP
const DENY_FRAC = 0.5;
export function denyableCreep(hero, r){
  if (!hero || !hero.isHero) return null; let best=null, bd=r;
  for (const o of entities){ if (!o.alive || !o.isCreep || o.owner!==hero.owner || o._netGhost) continue;
    if (o.hp/o.maxHp >= DENY_FRAC) continue;
    const d = Math.hypot(o.mesh.position.x-hero.mesh.position.x, o.mesh.position.z-hero.mesh.position.z);
    if (d<bd){ bd=d; best=o; } }
  return best;
}
function nearestWounded(e, range){
  let best=null, bestMiss=0;
  for (const o of units()){ if (o.owner!==e.owner || o===e || o.type==='worker' || o.inTower || o.hp>=o.maxHp) continue;
    if (d2(e,o) > range) continue; const miss = o.maxHp-o.hp; if (miss>bestMiss){ bestMiss=miss; best=o; } }
  return best;
}
// ---- hit reaction: a short, purely-visual flinch on whoever just took damage (squash + shudder) ----
// combat is NOT interrupted — this only animates the body, like the hurt-flinch in action games.
const HIT_DUR = 0.18;
export function hitReact(t, attacker){
  if (!t || !t.mesh || (t.kind!=='unit' && t.kind!=='building')) return;
  t._hit = HIT_DUR;
  // direction the blow came from, so the body recoils AWAY from the attacker
  t._hitDir = (attacker && attacker.mesh)
    ? Math.atan2(t.mesh.position.x - attacker.mesh.position.x, t.mesh.position.z - attacker.mesh.position.z) : null;
}
export function dealDamage(t, dmg, attacker, opts){
  if (attacker && attacker._invis > 0 && attacker.owner!==t.owner) attacker._invis = 0;   // attacking an enemy breaks Smoke stealth (before any early-return, so it fires even vs shop/invuln/peer targets)
  if (!t.alive || t.isShop) return;     // the Merchant is invulnerable
  if (t._invuln > 0) return;            // Glyph of Sundering — fully immune for its duration
  if (t._netGhost) return;              // peer creep ghost — host owns its HP, local hits are cosmetic only
  if (state.netPeer && (t.kind==='building' || t.isHero)) return;   // peer: towers/keeps AND all hero HP/death are host-authoritative (streamed in)
  if (t.owner===PLAYER && state.alert.age > 6){ state.alert.x=t.mesh.position.x; state.alert.z=t.mesh.position.z; state.alert.age=0; }
  if (t.kind==='unit' && t.evasion > 0 && attacker && !(opts && opts.spell)){   // Glaivedancer EVASION: sidesteps physical BASIC hits; spells ({spell:true}), magic & siege always connect
    const eat = attacker.atkType || 'normal';
    if ((eat==='normal' || eat==='pierce') && Math.random() < t.evasion){
      if (attacker.owner !== t.owner) t._combatT = COMBAT_COOLDOWN;   // a dodged blow still means "under attack" — keeps the Shrine heal-aura gated mid-fight
      FX.floatText(t.mesh.position.clone().setY(t.mesh.position.y+2.6), 'MISS', '#9fb4c8');
      return;
    }
  }
  const at = (attacker && attacker.atkType) || 'normal';
  const mul = (ARMOR_MUL[at] && ARMOR_MUL[at][t.armor||'fortified']) || 1;
  let eff = dmg * mul;
  if (t.kind==='unit') eff -= ((state.upg[t.owner]&&state.upg[t.owner].armor)||0) * FORGE_UP.armorBonus;  // researched armour
  if (t.stance==='brace' && t.kind==='unit') eff *= 0.7;   // Phalanx Brace: a braced unit holds ground and takes 30% less damage
  if (t._vuln) eff *= (1 + t._vuln);                        // Dreadhorn vulnerability aura: the target takes more damage
  if (t.formation && t.kind==='unit'){                      // Legionnaire FORMATION: -dr per nearby legionnaire shoulder-to-shoulder (capped)
    const n = formationCount(t);
    if (n>0){ eff *= (1 - n*t.formation.dr);
      if (t.owner===state.myOwner && Math.random()<0.35) FX.burst(t.mesh.position.clone().setY(t.mesh.position.y+1.4), '#ffd24a', 4, 2, 2);   // brief shield-spark tell that the line held
    }
  }
  if (attacker){                                  // percentage damage buffs ADD together (so they don't compound multiplicatively on top of forge+veterancy)
    let pct = 0;
    if (state.warBuff[attacker.owner]) pct += (OBELISK.war.dmgMul - 1);   // held War Obelisk (+15%)
    pct += (attacker.buffDmg || 0);                                       // Double Damage power rune
    pct += (attacker._auraDmg || 0);                                      // Banneret command aura
    if (mul > 1.1) pct += ((state.upg[attacker.owner] && state.upg[attacker.owner].edge) || 0) * FORGE_UP.edgeBonus;   // Sharpened Edge doctrine: extra damage on counter hits
    if (attacker.rage && attacker.maxHp > 0 && attacker.hp / attacker.maxHp < attacker.rage.below) pct += attacker.rage.dmg;   // Berserker RAGE: a wounded berserker hits harder
    if (pct) eff *= (1 + pct);
  }
  if (attacker && attacker.owner!==t.owner) t._combatT = COMBAT_COOLDOWN;   // mark the victim "in combat" → Shrine heal-aura won't sustain it mid-fight
  let crit = false;
  if (attacker && attacker.crit && Math.random() < attacker.crit){ eff *= 2; crit = true; }   // talent: Deadly Strikes
  eff = Math.max(1, eff);
  if (t.shield>0){                                       // Bulwark shield absorbs first
    const ab = Math.min(t.shield, eff); t.shield -= ab; eff -= ab;
    FX.burst(t.mesh.position.clone().setY(t.mesh.position.y+1.4), '#9fd0ff', 4, 2, 2);
    if (eff<=0.001) return;
  }
  t.hp -= eff;
  hitReact(t, attacker);   // victim flinches (squash + shudder) — visual only, doesn't break its own attack
  if (t._recall) cancelRecall(t);   // taking damage interrupts a recall channel
  const ek = hitEffectiveness(mul);   // super (counter) / resist (countered) → coloured, flagged float text so the player SEES the counter land
  const fcol = crit ? '#ff5230' : ek==='super' ? '#ff7a3a' : ek==='resist' ? '#9fb4c8' : '#ffd36a';
  const flag = crit ? '✸' : ek==='super' ? '▲' : ek==='resist' ? '▽' : '';
  FX.floatText(t.mesh.position.clone().setY(t.mesh.position.y + (t.barH||3)), flag+Math.round(eff), fcol, crit || ek==='super');   // crits/super = big
  if (crit && (t._isMine || (attacker && attacker._isMine))) addShake(0.28);   // crits in your own fights shake the camera
  FX.burst(t.mesh.position.clone().setY(t.mesh.position.y+(t.kind==='building'?4:1.4)), crit?'#ffd24a':(mul>1.15?'#ff5a3a':'#ffd27a'), crit?12:(mul>1.15?8:5), crit?5:3, 3);
  // talents: lifesteal (attacker heals) + thorns (target reflects)
  { const ls = (attacker&&attacker.lifesteal||0) + (attacker&&attacker.buffLifesteal||0);   // talent + Bloodthirst buff
    if (attacker && ls && attacker.alive) attacker.hp = Math.min(attacker.maxHp, attacker.hp + eff*ls); }
  if (t.reflect && attacker && attacker.alive && attacker.kind==='unit' && attacker!==t){
    attacker.hp -= eff*t.reflect; FX.burst(attacker.mesh.position.clone().setY(attacker.mesh.position.y+1.2), '#ffc0b0', 4, 2, 2);
    if (attacker.hp<=0) die(attacker, t);
  }
  // level up from EVERY attack, by damage dealt — credited to the attacker (heroes: XP, units: veterancy)
  if (attacker && attacker.kind==='unit' && attacker.owner!==NEUTRAL && attacker.owner!==t.owner){
    if (attacker.isHero) gainXp(attacker, eff * HERO.xpPerDmg);
    else if (attacker.type!=='worker') gainVet(attacker, eff);
  }
  if (t.hp<=0) die(t, attacker);
}
// rolling kill-streak tiers (consecutive kills within the window) + First Blood
const STREAK_TIERS = { 3:'Killing Spree', 4:'Dominating', 5:'Rampage', 7:'Unstoppable', 9:'Legendary', 12:'GODLIKE' };
const STREAK_COLOR = { 3:'#ffd24a', 4:'#ffb03a', 5:'#ff8a3a', 7:'#ff5a3a', 9:'#ff3a6a', 12:'#c79bff' };
function announceBanner(owner, text, color, sound, v){ state.announce = { text, color, owner, age:0 }; if (owner===PLAYER) sfx(sound||'done', v); }
// personal kill-streak "RAMPAGE": consecutive kills since the hero last died grant an escalating, refreshing
// combat buff (bonus damage + attack speed) via the shared buff fields + a banner — the killing-spree power fantasy.
const RAMPAGE_TIERS = [
  { n:2, name:'KILLING SPREE', dmg:0.10, haste:0.16, color:'#ffd24a' },
  { n:4, name:'DOMINATING',    dmg:0.16, haste:0.24, color:'#ffb03a' },
  { n:6, name:'UNSTOPPABLE',   dmg:0.24, haste:0.34, color:'#ff7a3a' },
  { n:9, name:'GODLIKE',       dmg:0.34, haste:0.46, color:'#ff4a6a' },
];
const RAMPAGE_DUR = 12;   // buff window, refreshed on each kill — fades if you stop fighting (streak itself lasts until death)
function rampageTier(ks){ let t=null; for (const r of RAMPAGE_TIERS) if (ks>=r.n) t=r; return t; }
function applyRampage(h){
  const tier = rampageTier(h._ks||0); if (!tier) return;
  h.buffDmg = Math.max(h.buffDmg||0, tier.dmg);
  h.buffHaste = Math.max(h.buffHaste||0, tier.haste);
  h.buffT = Math.max(h.buffT||0, RAMPAGE_DUR);
  if ((h._ks) === tier.n){                                       // announce only on the kill that first reaches a tier
    announceBanner(h.owner, (h.owner===ENEMY?'ENEMY ':'')+tier.name+(h._ks>=4?` ×${h._ks}`:''), tier.color, 'multikill', Math.min(4, h._ks-1));
    if (h.mesh) FX.pillar(h.mesh.position.x, worldHeight(h.mesh.position.x, h.mesh.position.z), h.mesh.position.z, tier.color, 4, 0.9, 1);
  }
}
function creditKill(owner){
  if (!state.firstBlood){ state.firstBlood = true; announceBanner(owner, (owner===PLAYER?'':'ENEMY ')+'FIRST BLOOD!', owner===PLAYER?'#ff6a6a':'#ff9a6a', 'firstblood'); }
  const s = state.streak[owner];
  s.n = (state.time - s.t <= 9) ? s.n+1 : 1; s.t = state.time;
  const name = STREAK_TIERS[s.n] || (s.n>12 && s.n%4===0 ? 'GODLIKE' : null);
  if (name) announceBanner(owner, (owner===ENEMY?'ENEMY ':'')+name.toUpperCase()+(s.n>=5?` ×${s.n}`:''), STREAK_COLOR[s.n] || '#c79bff', 'streak', s.n);
}
function die(e, killer){
  if (!e.alive) return; e.alive = false;
  if (e._mcT>0 && e._origOwner!=null){ e.owner = e._origOwner; e._mcT = 0; }   // an enslaved unit dies as its TRUE faction → correct loss-count / neutral drops / bounty / kill credit
  if (e.type==='tower' && e.garrison && e.garrison.length) cmdUngarrison(e);   // sheltered units escape
  if (e._td && state.mode==='td'){                              // Tower Defense: a slain marcher pays gold + counts as a stat kill
    state.res[PLAYER].gold += e._tdBounty || 8; state.stats.kills++;
    if (PLAYER===state.myOwner){ FX.floatText(e.mesh.position.clone().setY(e.mesh.position.y+3), '+'+(e._tdBounty||8)+'g', '#f6c453'); }
    if (e._tdSplit){ (state.tdSplits = state.tdSplits || []).push({ x:e.mesh.position.x, z:e.mesh.position.z, wp:e._tdWp||1, arch:e._tdSplit.arch, count:e._tdSplit.count, hpMul:e._tdHpMul||1 }); }  // slain splitter → main.js spawns shards
  }

  if (e.isHero){ e.deaths = (e.deaths||0) + 1;                  // KDA death (also drives the escalating respawn timer)
    const snap = { level:e.level, xp:e.xp, maxHp:e.maxHp, dmg:e.dmg, heroClass:e.heroClass, items:e.items?e.items.slice():[],
      speed:e.speed, range:e.range, lifesteal:e.lifesteal, crit:e.crit, regen:e.regen, reflect:e.reflect, cdMul:e.cdMul, radMul:e.radMul, _tal:e._tal, aspd:e.aspd||0,
      ult:(e.ult&&e.ult.key)||null, race:e.race, actives:e.actives?e.actives.map(a=>({key:a.key,charges:a.charges,cd:0})):[],
      _isMine:!!e._isMine, _netId:e._netId, _netOwner:e._netOwner||null, _bot:!!e._bot,
      kills:e.kills||0, deaths:e.deaths, assists:e.assists||0, _heroKey:e._heroKey, maxMana:e.maxMana, manaRegen:e.manaRegen,
      skillLvl:Object.assign({}, e.skillLvl), skillPts:e.skillPts||0, upgrades:Object.assign({}, e.upgrades||{}) };   // full perk set + KDA + skill ranks + bought upgrades + network identity, so revive restores everything
    if (state.mode==='moba'){
      if (e._aegis > 0){                                        // AEGIS: free instant revive at the death spot (consumed)
        const dx=e.mesh.position.x, dz=e.mesh.position.z, ow=e.owner;
        announceBanner(ow, (ow===ENEMY?'ENEMY ':'')+'REBORN', '#ffd24a');
        FX.after(0.7, ()=>{ const keep=buildings().find(b=>b.owner===ow && b.type==='keep' && b.alive);
          spawnFromSnapshot(ow, keep, snap, 'AEGIS REBORN', { x:dx, z:dz }); });
      } else {                                                  // normal: revive on the escalating timer 10→20→40→80→160s
        const wait = state.arena ? 4 : Math.min(160, 10 * Math.pow(2, e.deaths-1));   // 1v1 Arena: quick fixed respawn keeps the duel flowing
        state.respawns.push({ owner:e.owner, snap, t:wait, total:wait });
      }
    }
    else state.deadHero[e.owner] = snap;                        // skirmish: single hero, manual gold revive at the keep
    const mine = e.owner===state.myOwner;
    FX.floatText(e.mesh.position.clone().setY(e.mesh.position.y+4.5), mine?'YOUR HERO FELL':'enemy hero slain', mine?'#ff6a6a':'#7fe0a0'); }
  FX.burst(e.mesh.position.clone().setY(e.mesh.position.y+1), e.kind==='building'?'#caa':'#caa', e.kind==='building'?28:14, e.kind==='building'?7:4, 4);
  FX.dropBar(e);
  // neutral monsters drop hero items (boss always drops the Riftcrown)
  if (e.owner===NEUTRAL && e.kind==='unit'){
    if (e.isBoss){ spawnPickup('riftcrown', e.mesh.position.x, e.mesh.position.z+2);
      if (killer && killer.owner!==undefined && killer.owner!==NEUTRAL){   // AEGIS: the team that slays the boss gets a free revive (DOTA Roshan)
        const hero = (killer.isHero && killer.alive) ? killer : units().find(u=>u.isHero && u.owner===killer.owner && u.alive && dxz(u.mesh.position,e.mesh.position.x,e.mesh.position.z)<34);
        if (hero){ hero._aegis = Math.round(90 * (0.6 + 0.4*(e._riftLord||1)));   // Aegis window scales with the Rift Lord's tier — a tougher late boss pays off more
          announceBanner(killer.owner, (killer.owner===ENEMY?'ENEMY ':'')+'AEGIS CLAIMED', '#ffd24a');
          FX.floatText(hero.mesh.position.clone().setY(hero.barH+1), '⛨ AEGIS', '#ffd24a'); }
        spawnPickup('cheese', e.mesh.position.x + 2, e.mesh.position.z + 2); }   // …and a wheel of CHEESE drops as a CONTESTABLE pickup (either team can grab/deny it; capped to one per hero)
      spawnRune(e.mesh.position.x - 3, e.mesh.position.z);   // the slain Behemoth also leaves a power rune to contest
      if ((e._riftLord||1) > 1.4) spawnRune(e.mesh.position.x + 3, e.mesh.position.z);   // a high-tier Rift Lord drops a SECOND rune
    }
    else if (Math.random() < ITEM_DROP_CHANCE) spawnPickup(ITEM_DROPS[(Math.random()*ITEM_DROPS.length)|0], e.mesh.position.x, e.mesh.position.z);
  }
  // a slain enemy hero drops an artifact for the victor (DOTA-style hero looting)
  if (e.isHero && killer && killer.owner!==undefined && killer.owner!==NEUTRAL && killer.owner!==e.owner){
    spawnPickup(ITEM_DROPS[(Math.random()*ITEM_DROPS.length)|0], e.mesh.position.x+1.5, e.mesh.position.z);
  }
  scene.remove(e.mesh);
  if (killer && killer.owner===PLAYER) state.stats.kills++;
  if (e.owner===PLAYER && e.kind==='unit') state.stats.lost++;
  // kill streaks / First Blood — only opposing-faction unit & hero kills count (not neutral creeps)
  if (killer && killer.kind==='unit' && killer.owner!==NEUTRAL && e.kind==='unit' && e.owner!==NEUTRAL && e.owner!==killer.owner) creditKill(killer.owner);
  // personal RAMPAGE streak: a hero slaying an enemy hero builds an escalating buff; dying ends it
  if (killer && killer.isHero && e.isHero && e.owner!==killer.owner && killer.owner!==undefined && killer.owner!==NEUTRAL){
    killer._ks = (killer._ks||0) + 1; applyRampage(killer); }
  if (e.isHero) e._ks = 0;
  // gold bounty for slaying neutral monsters (XP/veterancy come from damage dealt, in dealDamage)
  if (killer && killer.alive && killer.kind==='unit' && e.kind==='unit'){
    if (e.bounty && e.owner===NEUTRAL && state.res[killer.owner]){
      state.res[killer.owner].gold += e.bounty;
      if (killer.owner===PLAYER){ FX.floatText(e.mesh.position.clone().setY(e.mesh.position.y+3), '+'+e.bounty+'g', '#f6c453'); sfx('coin'); }
    }
  }
  // MOBA economy + KDA + kill feed: gold for farming creeps, hero bounties (+streak shutdown) & assists, structures
  if (state.mode==='moba' && killer && killer.owner!==undefined && killer.owner!==NEUTRAL && e.owner!==NEUTRAL && killer.owner!==e.owner){
    const ko = killer.owner, addGold = (o, g) => { if (state.res[o]) state.res[o].gold += g; };
    const popGold = g => { if (killer.owner===state.myOwner) sfx('coin'); FX.floatText(e.mesh.position.clone().setY(e.mesh.position.y+3), '+'+g+'g', '#f6c453'); };
    if (e.isHero){                                              // ── HERO KILL: bounty + shutdown + comeback + assists + KDA + feed + multi-kill
      const vStreak = state.streak[e.owner] ? state.streak[e.owner].n : 0;
      let bounty = ECON.heroBase + (e.level||1)*ECON.heroPerLevel + Math.max(0, vStreak-1)*ECON.heroStreakBonus;
      const behind = teamNetWorth(ko) < teamNetWorth(e.owner) * ECON.comebackBehind;   // killer team behind → catch-up gold
      if (behind) bounty = Math.round(bounty * ECON.comebackMul);
      addGold(ko, bounty); popGold(bounty);
      if (behind && ko===state.myOwner) FX.floatText(e.mesh.position.clone().setY(e.mesh.position.y+5), 'COMEBACK!', '#7fe0a0');
      if (killer.isHero){ killer.kills = (killer.kills||0) + 1;
        const mk = killer._mk && (state.time - killer._mk.t <= ECON.multiKillWindow) ? killer._mk.n+1 : 1;   // multi-kill chain
        killer._mk = { n:mk, t:state.time };
        if (MULTI_KILL[mk] || mk>5){ announceBanner(ko, (ko===ENEMY?'ENEMY ':'')+(MULTI_KILL[mk]||'RAMPAGE'), '#ff7a3a');
          if (ko===state.myOwner) sfx('multikill', Math.min(4, mk-1)); }   // escalating sting (double→rampage)
      }
      for (const h of units()){                                // assists: nearby allied heroes share gold + an assist
        if (!h.isHero || h.owner!==ko || h===killer) continue;
        if (dxz(h.mesh.position, e.mesh.position.x, e.mesh.position.z) <= ECON.assistRadius){ addGold(ko, ECON.assist); h.assists = (h.assists||0)+1; }
      }
      state.streak[e.owner] = { n:0, t:state.time };           // dying ends the victim's streak (shutdown collected)
      if (ko===state.myOwner) sfx('kill');
      state.killFeed.unshift({ killer: killer.isHero?heroName(killer):'', victim: heroName(e), ko, vo:e.owner, t:0 });
      if (state.killFeed.length > 6) state.killFeed.length = 6;
    } else if (e.kind==='building'){                            // ── STRUCTURE: whole team gold + (tower) mega-creep buff for the attacker
      const g = e.type==='keep' ? ECON.keep : ECON.tower; addGold(ko, g); if (killer.owner===state.myOwner){ popGold(g); }
      if (e.type==='tower'){ state.megaCreep[ko] = Math.min(ECON.megaMax, (state.megaCreep[ko]||0) + 1); announceBanner(ko, (ko===ENEMY?'ENEMY ':'')+'CREEPS EMPOWERED', '#ffb03a'); }
    } else if (e.kind==='unit' && killer.kind==='unit'){        // ── LANE CREEP / unit: last-hit gold to the killer + a little to nearby allied heroes
      addGold(ko, ECON.creep); if (killer.owner===state.myOwner) popGold(ECON.creep);
      for (const h of units()){ if (!h.isHero || h.owner!==ko || h===killer) continue;
        if (dxz(h.mesh.position, e.mesh.position.x, e.mesh.position.z) <= 18) addGold(ko, ECON.creepAssist); }
    }
  }
  const isDeny = state.mode==='moba' && e.isCreep && killer && killer.owner===e.owner;   // killed your OWN creep = a deny
  if (isDeny && killer.isHero){ FX.floatText(e.mesh.position.clone().setY(e.mesh.position.y+3), 'DENIED', '#9fb0c8'); if (killer.owner===state.myOwner) sfx('click'); }
  // LEADERSHIP XP: heroes near a slain enemy gain XP even if an allied unit or tower got the kill (denies give the denier only half, and rob the enemy of theirs)
  if (killer && killer.owner!==undefined && killer.owner!==NEUTRAL){
    const xpShare = (e.kind==='building' ? 30 : (e.isBoss ? 80 : (e.isHero ? 35 : 11))) * (isDeny ? 0.5 : 1);
    for (const h of units()){
      if (!h.isHero || h.owner!==killer.owner || h===killer) continue;   // killer already earned damage-XP
      if (dxz(h.mesh.position, e.mesh.position.x, e.mesh.position.z) <= 32) gainXp(h, xpShare);
    }
  }
  sfx(e.kind==='building'?'boom':'die');
  recomputeFood();
  if (e.kind==='building' && e.type==='keep') checkKeeps(e.owner);
}
function gainXp(h, amt){
  if (h.level>=HERO.maxLevel) return;
  h.xp += amt;
  while (h.level<HERO.maxLevel && h.xp>=h.xpNext){
    h.xp-=h.xpNext; h.level++; h.xpNext=HERO.xpNext(h.level); h.skillPts=(h.skillPts||0)+1;   // a skill point per level
    h.maxHp+=HERO.hpPerLvl; h.hp=Math.min(h.maxHp, h.hp+HERO.hpPerLvl); h.dmg+=HERO.dmgPerLvl;
    if (h.maxMana){ h.maxMana += 18; h.mana = h.maxMana; }                            // grow + refill mana on level
    FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+2), '#ffe07a', 26, 4, 5);
    FX.shockwave(h.mesh.position.x, worldHeight(h.mesh.position.x,h.mesh.position.z)+0.2, h.mesh.position.z, '#ffe07a', 4.5, 0.6, 0.5);   // golden ring sweep
    FX.pillar(h.mesh.position.x, worldHeight(h.mesh.position.x,h.mesh.position.z)+0.2, h.mesh.position.z, '#ffe07a', 6, 0.6, 0.8);
    FX.floatText(h.mesh.position.clone().setY(h.mesh.position.y+h.barH), 'LEVEL '+h.level, '#ffe07a', true);
    if (h.owner===state.myOwner) sfx('level');
    // Dota-style talent at certain levels: player picks via popup, enemy auto-picks
    const tier = TALENTS.find(t => t.level===h.level);
    if (tier && !(h._tal && h._tal[h.level])){
      h._tal = h._tal || {};
      // the talent popup is ONLY for the hero YOU control — allied BOTS (_bot), enemies, and remote peers (_netOwner) auto-pick
      const isLocal = h._isMine || (!h._bot && !h._netOwner && h.owner===(state.myOwner!=null?state.myOwner:PLAYER));
      if (isLocal) state.talentPending.push({ hero:h, level:h.level });
      else applyTalent(h, h.level, tier.choices[Math.floor(Math.random()*tier.choices.length)].key);
    }
  }
}
function gainVet(u, dmg){
  if (u.type==='worker' || u.vet>=3) return;
  u.vetDmg = (u.vetDmg||0) + dmg;
  const lvl = VET.thresholds.filter(t => u.vetDmg>=t).length;
  if (lvl>u.vet){ u.vet=lvl; u.maxHp=Math.round(u.maxHp*VET.hpMul); u.hp=Math.round(u.hp*VET.hpMul); u.dmg=Math.round(u.dmg*VET.dmgMul);
    MODELS.markVeterancy(u.mesh, u.vet);
    FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.6), '#f6c453', 12, 3, 4);
    if (u.owner===PLAYER) FX.floatText(u.mesh.position.clone().setY(u.mesh.position.y+u.barH), VET.names[u.vet], '#f6c453');
  }
}
// apply a chosen talent perk permanently to the hero
export function applyTalent(h, level, key){
  if (!h || !h.isHero) return false;
  h._tal = h._tal || {}; if (h._tal[level]) return false; h._tal[level] = key;
  switch (key){
    case 'dmg':       h.dmg += 8; break;
    case 'hp':        h.maxHp += 150; h.hp += 150; break;
    case 'lifesteal': h.lifesteal = 0.18; break;
    case 'speed':     h.speed += 2.5; break;
    case 'cdr':       h.cdMul = (h.cdMul||1) * 0.75; break;
    case 'radius':    h.radMul = (h.radMul||1) * 1.3; break;
    case 'crit':      h.crit = 0.25; break;
    case 'thorns':    h.reflect = 0.30; break;
  }
  if (h.owner===PLAYER){ sfx('done'); FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+2.5), '#ffe07a', 18, 3, 4); }
  return true;
}

// hero ability cast (ground/area targeted). Loadout & unlock levels are per hero class.
// per-ability signature visuals (the gameplay stays in castAbility; this is the beauty layer)
function spellSignature(id, ab, x, z, gy, R){
  const c = ab.color;
  switch (id){
    case 'warstrike':  FX.burst(new THREE.Vector3(x,gy+1.2,z), '#ffce6a', 24, R*0.5, 9); FX.shockwave(x,gy,z,'#ffd690', R*0.6, 0.4); break;   // fiery double-ring slam
    case 'rally':      FX.pillar(x,gy,z, c, 7, 0.7); break;                                                                                  // green column of renewal
    case 'bulwark':    FX.dome(x,gy,z, c, R, 0.85); FX.pillar(x,gy,z, c, 8, 0.7, 0.9); break;                                               // protective dome + column
    case 'chainbolt':  FX.shockwave(x,gy,z, c, R*0.7, 0.4); break;                                                                          // arc beams drawn in the chain loop
    case 'frostnova':  FX.spikes(x,z,gy,'#cfeefe', 14, R); FX.shockwave(x,gy,z,'#dff4ff', R, 0.5); break;                                    // erupting ice shards
    case 'tempest':    FX.swirl(x,gy,z, c, 30, R, 0.9); FX.rain(x,z,gy, c, 10, R, 'bolt');                                                   // vortex + sky-lightning storm
      for (let i=0;i<5;i++){ const a=Math.random()*6.283, r=Math.random()*R;
        FX.after(i*0.08, ()=> FX.beam(new THREE.Vector3(x+Math.cos(a)*r,gy+20,z+Math.sin(a)*r), new THREE.Vector3(x+Math.cos(a)*r,gy+0.2,z+Math.sin(a)*r), '#e6f4ff', 0.22, 0.2)); } break;
    case 'volley':     FX.rain(x,z,gy, c, 18, R, 'arrow'); break;                                                                            // rain of arrows
    case 'ensnare':    FX.spikes(x,z,gy,'#6abf6a', 13, R); break;                                                                           // rooting vines
    case 'shadowstorm':FX.swirl(x,gy,z, c, 24, R, 0.9); FX.rain(x,z,gy, c, 16, R, 'bolt'); FX.shockwave(x,gy,z, c, R, 0.5); break;          // falling shadow blades
    // ---- ORC WARDEN (axe) ----
    case 'harpoon':    FX.shockwave(x,gy,z, c, R*0.8, 0.4); break;                                                                          // tether drawn in cast
    case 'bloodthirst':FX.pillar(x,gy,z, c, 7, 0.7); FX.swirl(x,gy,z,'#ff3a2a', 16, R, 0.7); break;                                         // blood-red battle frenzy
    case 'quakeslam':  FX.spikes(x,z,gy,'#a06a30', 16, R); FX.shockwave(x,gy,z,'#caa070', R, 0.55); FX.shockwave(x,gy,z,'#8a5a20', R*0.6, 0.4); break;
    // ---- ELF WARDEN (twin daggers) ----
    case 'bladedash':  FX.swirl(x,gy,z, c, 18, R, 0.6); break;                                                                              // slicing dash arc
    case 'moonward':   FX.dome(x,gy,z, c, R, 0.85); FX.pillar(x,gy,z,'#bfffe0', 8, 0.7, 0.9); break;                                        // moonlit ward
    case 'bladestorm': FX.swirl(x,gy,z, c, 30, R, 1.0); FX.shockwave(x,gy,z, c, R, 0.5); break;                                             // whirling blades
    // ---- ARCHON: water / fire / air ----
    case 'waterbolt':  FX.pillar(x,gy,z,'#3fa0ff', 5, 0.5); FX.burst(new THREE.Vector3(x,gy+1,z),'#bfe6ff',16,R*0.5,4); break;
    case 'tidalsurge': FX.swirl(x,gy,z,'#2f7fd0', 18, R, 0.7); FX.shockwave(x,gy,z,'#bfe6ff', R, 0.5); break;
    case 'tsunami':    FX.swirl(x,gy,z,'#2f7fd0', 26, R, 0.9); FX.rain(x,z,gy,'#bfe6ff', 12, R, 'bolt'); FX.shockwave(x,gy,z,'#9fd0ff', R, 0.55); break;
    case 'fireball':   FX.pillar(x,gy,z,'#ff5a1a', 6, 0.6); FX.burst(new THREE.Vector3(x,gy+1.2,z),'#ff8a2a',22,R*0.6,7); break;
    case 'cinderchain':FX.shockwave(x,gy,z,'#ff7a2a', R*0.7, 0.4); break;
    case 'inferno':    FX.swirl(x,gy,z,'#ff5a1a', 28, R, 1.0); FX.rain(x,z,gy,'#ff8a2a', 12, R, 'bolt'); FX.spikes(x,z,gy,'#ffae5a', 12, R); break;
    case 'gustlance':  FX.pillar(x,gy,z,'#dff4ff', 5, 0.4); FX.swirl(x,gy,z,'#e6f6ff', 12, R, 0.6); break;
    case 'airburst':   FX.shockwave(x,gy,z,'#e6f6ff', R, 0.5); FX.swirl(x,gy,z,'#dff4ff', 16, R, 0.7); break;
    case 'cyclone':    FX.swirl(x,gy,z,'#e6f6ff', 32, R, 1.1); FX.pillar(x,gy,z,'#ffffff', 10, 0.5, 0.8); break;
    // ---- NIGHTSHADE: crossbow / slingshot / bow ----
    case 'boltspray':  FX.rain(x,z,gy,'#aeb6d0', 10, R, 'arrow'); break;
    case 'shadowstep': FX.burst(new THREE.Vector3(x,gy+1.2,z),'#b07ad0',18,R*0.6,6); break;
    case 'hailofbolts':FX.rain(x,z,gy,'#aeb6d0', 22, R, 'arrow'); FX.shockwave(x,gy,z,'#cfd6f0', R, 0.5); break;
    case 'bola':       FX.spikes(x,z,gy,'#a06a30', 10, R); break;
    case 'callwolves': FX.pillar(x,gy,z,'#a06a30', 6, 0.6); break;
    case 'stampede':   FX.swirl(x,gy,z,'#a06a30', 20, R, 0.8); FX.shockwave(x,gy,z,'#caa070', R, 0.5); break;
    case 'piercingshot':FX.beam(new THREE.Vector3(x,gy+1.4,z), new THREE.Vector3(x,gy+1.4,z), c, 0.2, 0.15); FX.burst(new THREE.Vector3(x,gy+1.2,z), c, 14, R*0.5, 5); break;
    case 'entangle':   FX.spikes(x,z,gy,'#6abf6a', 13, R); FX.pillar(x,gy,z,'#3fae5a', 5, 0.5); break;
    case 'arrowstorm': FX.rain(x,z,gy,'#ffe0a0', 24, R, 'arrow'); FX.shockwave(x,gy,z,'#ffd690', R, 0.5); break;
  }
}
// equip a chosen super-ability (active ultimate) on a hero
export function setHeroUltimate(hero, key){
  if (!hero || !ULTIMATES[key]) return false;
  hero.ult = { key }; hero.cds = hero.cds || {}; hero.cds[key] = hero.cds[key] || 0; return true;
}
// mana cost per ability — explicit `mana` if set, else scaled from its cooldown (so it's always defined)
export const abilityManaCost = ab => ab.mana != null ? ab.mana : Math.round((ab.cd || 8) * 6);
// online: a PEER relays its casts / skill-ups / buyback / shop buys to the host, which applies them authoritatively (netsync sets these)
let _castRelay = null, _skillRelay = null, _buybackRelay = null, _buyRelay = null, _activeRelay = null;
export const setActiveRelay = f => { _activeRelay = f; };
export const setCastRelay = f => { _castRelay = f; };
export const setSkillRelay = f => { _skillRelay = f; };
export const setBuybackRelay = f => { _buybackRelay = f; };
export const setBuyRelay = f => { _buyRelay = f; };
// ---- SKILL POINTS: rank each ability independently (which spell to max is the core mid-game decision) ----
export const abilityRank = (h, id) => (h && h.skillLvl && h.skillLvl[id]) || 0;
const abilityMaxRank = isUlt => isUlt ? 3 : 4;
// effective values for a given hero (mirrors the formulas used in castAbility) — for HUD tooltips
export function abilityStats(hero, id){
  const ab = ABILITIES[id] || ULTIMATES[id]; if (!ab) return null;
  const isUlt = !!ULTIMATES[id] || ab.unlock >= 4;
  const rank = abilityRank(hero, id);
  const eff = Math.max(1, rank);                                  // preview the rank-1 effect even before it is learned
  const lvl = (hero && hero.level) || 1;
  const lvlBonus = lvl*3 + (eff-1)*Math.round((ab.dmg||0)*0.22);  // flat power added to damaging abilities
  const cdMul = (hero && hero.cdMul) || 1;
  return {
    isUlt, rank, maxRank: abilityMaxRank(isUlt), learned: rank > 0,
    baseDmg: ab.dmg || 0,
    dmg: ab.dmg ? ab.dmg + lvlBonus : 0,
    cd: +(ab.cd * cdMul * (1 - 0.07*(eff-1))).toFixed(1),
    mana: abilityManaCost(ab),
  };
}
const abilityRankGate = (isUlt, cur) => isUlt ? (6 + cur*4) : (cur+1);   // hero level needed for the NEXT rank
export function canLevelSkill(hero, id){
  if (!hero || !hero.isHero || (hero.skillPts||0) <= 0) return false;
  const isUlt = !!(hero.ult && hero.ult.key===id);
  if (!isUlt && hero.abilities && !hero.abilities.includes(id)) return false;
  const ab = ABILITIES[id] || ULTIMATES[id]; if (!ab) return false;
  const cur = abilityRank(hero, id);
  return cur < abilityMaxRank(isUlt) && hero.level >= abilityRankGate(isUlt, cur);
}
export function levelSkill(hero, id){
  if (!canLevelSkill(hero, id)) return false;
  const ab = ABILITIES[id] || ULTIMATES[id];
  hero.skillLvl = hero.skillLvl || {}; hero.skillLvl[id] = abilityRank(hero, id) + 1; hero.skillPts--;
  if (state.netPeer && hero._isMine && _skillRelay) _skillRelay(id, hero.skillLvl[id]);   // peer: sync this skill rank to the host-copy
  if (hero.owner===state.myOwner){ sfx('click'); FX.floatText(hero.mesh.position.clone().setY(hero.barH), (ab.name||id)+' ▸'+hero.skillLvl[id], ab.color||'#ffe07a'); }
  return true;
}
// bots / non-local heroes auto-spend points: ult first when available, else even out the basics
function autoAllocSkill(h){
  if (!h.isHero) return; let guard=0;
  while ((h.skillPts||0) > 0 && guard++ < 24){
    const ult = h.ult && h.ult.key, cand = ult ? (h.abilities||[]).concat(ult) : (h.abilities||[]);
    let best=null, bestScore=99;
    for (const id of cand){ if (!canLevelSkill(h, id)) continue;
      const score = (id===ult) ? -1 : abilityRank(h, id);   // ult is top priority, then lowest-ranked basic
      if (score < bestScore){ bestScore=score; best=id; } }
    if (!best || !levelSkill(h, best)) break;
  }
}
// ---- RECALL: channel a few seconds, then teleport home to the fountain (cancelled by damage or a move order) ----
export function startRecall(h){
  if (!h || !h.alive || !h.isHero || h._recall) return false;
  const keep = buildings().find(b => b.owner===h.owner && b.type==='keep' && b.alive); if (!keep) return false;
  h._recall = { t: ECON.recallTime, total: ECON.recallTime }; if (h.owner===state.myOwner) sfx('click');
  return true;
}
export function cancelRecall(h){ if (h && h._recall){ h._recall = null; if (h.owner===state.myOwner) FX.floatText(h.mesh.position.clone().setY(h.barH), 'recall cancelled', '#ff9a6a'); } }
export const isRecalling = h => !!(h && h._recall);
// ---- runes: a hero who touches one gets a map-objective reward (DOTA/ML). Bounty = gold; power runes = a timed combat buff ----
export const RUNE_TYPES = {
  bounty:    { color:'#ffe07a', emissive:'#ffae2a', label:'BOUNTY +160g',     gold:160, haste:0.4, dur:6 },
  haste:     { color:'#6ad0ff', emissive:'#2a9ade', label:'HASTE RUNE',       haste:0.85, dur:9 },
  doubledmg: { color:'#ff6a6a', emissive:'#d02a2a', label:'DOUBLE DAMAGE',    dmg:1.0,  haste:0.1, dur:8 },
  regen:     { color:'#7fe0a0', emissive:'#2ad06a', label:'REGENERATION',     heal:55,  dur:8 },
  shield:    { color:'#cfe0ff', emissive:'#6a9ade', label:'WARDING RUNE',     shield:220, dur:10 },
};
const RUNE_POOL = ['bounty','haste','doubledmg','regen','shield'];
export function spawnRune(x, z, type){
  if (state.runes.length > 4) return;
  const rt = type || RUNE_POOL[(Math.random()*RUNE_POOL.length)|0];
  const def = RUNE_TYPES[rt] || RUNE_TYPES.bounty;
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshStandardMaterial({ color:def.color, emissive:def.emissive, emissiveIntensity:1.6, roughness:0.3 }));
  g.add(core); g.add(new THREE.PointLight(def.color, 2.2, 14));
  g.position.set(x, worldHeight(x,z)+2.2, z); scene.add(g);
  state.runes.push({ x, z, mesh:g, core, type:rt });
}
function tickRunes(dt){
  for (let i=state.runes.length-1;i>=0;i--){ const r=state.runes[i];
    if (r.core){ r.core.rotation.y += dt*1.6; r.mesh.position.y = worldHeight(r.x,r.z)+2.2 + Math.sin(state.time*2)*0.25; }
    const h = entities.find(e => e.isHero && e.alive && Math.hypot(e.mesh.position.x-r.x, e.mesh.position.z-r.z) < 3.6);
    if (!h) continue;
    const def = RUNE_TYPES[r.type] || RUNE_TYPES.bounty;
    if (def.gold && state.res[h.owner]) state.res[h.owner].gold += def.gold;
    if (def.haste) h.buffHaste = Math.max(h.buffHaste||0, def.haste);
    if (def.dmg)   h.buffDmg   = Math.max(h.buffDmg||0,   def.dmg);
    if (def.heal)  h.buffHeal  = Math.max(h.buffHeal||0,  def.heal);
    if (def.shield) h.shield   = Math.max(h.shield||0,    def.shield);
    if (def.dur)   h.buffT     = Math.max(h.buffT||0,     def.dur);
    FX.pillar(r.x, worldHeight(r.x,r.z), r.z, def.color, 7, 0.7, 1); FX.burst(r.mesh.position.clone(), def.color, 18, 3, 4);
    if (h.owner===state.myOwner){ sfx(def.gold?'coin':'done'); FX.floatText(h.mesh.position.clone().setY(h.barH), def.label, def.color); }
    scene.remove(r.mesh); state.runes.splice(i,1);
  }
}
// ---- VISION / SENTRY WARDS (DOTA/ML map control): observers grant vision, sentries deward enemies ----
function wardMesh(owner, kind){
  const g = new THREE.Group();
  const col = kind==='sentry' ? '#9a6aff' : (owner===0 ? '#6ab0ff' : '#ff7a4a');
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.12,2.0,6), new THREE.MeshStandardMaterial({ color:'#6b5535', roughness:0.8 })));   // stake
  const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshStandardMaterial({ color:col, emissive:col, emissiveIntensity:1.6, roughness:0.3 }));
  eye.position.y = 1.3; g.add(eye); const lt = new THREE.PointLight(col, 1.4, 10); lt.position.y=1.3; g.add(lt);
  return { g, eye };
}
export function spawnWard(owner, x, z, kind, a){
  const m = wardMesh(owner, kind); m.g.position.set(x, worldHeight(x,z), z); scene.add(m.g);
  const w = { owner, x, z, kind, t:(a&&a.life)||120, sight:(a&&a.sight)||34, mesh:m.g, eye:m.eye };
  state.wards.push(w);
  if (kind==='sentry') dewardNear(w);   // sentries instantly reveal & pop nearby enemy observer wards
  if (owner===state.myOwner) sfx('done');
  return w;
}
function dewardNear(sentry){
  for (let i=state.wards.length-1;i>=0;i--){ const w=state.wards[i];
    if (w.owner===sentry.owner || w.kind!=='observer') continue;
    if (Math.hypot(w.x-sentry.x, w.z-sentry.z) <= sentry.sight){ FX.burst(w.mesh.position.clone().setY(1.4), '#9a6aff', 14, 2, 4); scene.remove(w.mesh); state.wards.splice(i,1); }
  }
}
function tickWards(dt){
  for (let i=state.wards.length-1;i>=0;i--){ const w=state.wards[i];
    w.t -= dt; if (w.eye){ w.eye.rotation.y += dt*1.4; }
    if (w.t <= 0){ scene.remove(w.mesh); state.wards.splice(i,1); continue; }
    if (w.kind==='sentry') dewardNear(w);                              // ongoing deward
    // hide enemy wards unless one of MY sentries is watching the spot
    const enemy = w.owner !== state.myOwner;
    let revealed = !enemy;
    if (enemy) for (const s of state.wards){ if (s.kind==='sentry' && s.owner===state.myOwner && Math.hypot(s.x-w.x, s.z-w.z) <= s.sight){ revealed=true; break; } }
    if (w.mesh) w.mesh.visible = revealed;
  }
}
// the first ward active a hero owns with charges (for the mobile place-ward button)
export function heroWardKey(hero){
  for (const k of ['observerward','sentryward']){ const s=(hero&&hero.actives||[]).find(x=>x.key===k && (x.charges||0)>0); if (s) return k; }
  return null;
}
// ---- map pings (rally/alert markers, shared with teammates online) ----
export function addPing(x, z, owner){
  const o = owner != null ? owner : state.myOwner;
  state.pings.push({ x, z, t:0, pulse:0, owner:o });
  FX.ping(x, worldHeight(x,z)+0.2, z, o===ENEMY?'#ff7a5a':'#ffd24a');
  if (o===state.myOwner) sfx('click');
}
function tickRecall(h, dt){
  const R = h._recall; R.t -= dt;
  if (Math.random() < dt*26) FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+0.4), '#7fd0ff', 3, 1.4, 2);   // channel shimmer
  if (R.t > 0) return;
  const keep = buildings().find(b => b.owner===h.owner && b.type==='keep' && b.alive);
  h._recall = null; if (!keep) return;
  const ex = exitPoint(keep);
  FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+1), '#7fd0ff', 18, 4, 4);
  h.mesh.position.set(ex.x, worldHeight(ex.x, ex.z), ex.z); h.st='idle'; h.target=null;
  FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+1), '#7fd0ff', 18, 4, 4);
  if (h.owner===state.myOwner) sfx('done');
}
export function castAbility(h, id, x, z){
  if (!h || !h.alive || !h.isHero) return false;
  const isUlt = !!(h.ult && h.ult.key===id);
  if (!isUlt && h.abilities && !h.abilities.includes(id)) return false;   // can cast a kit ability OR the equipped ultimate
  const ab = ABILITIES[id] || ULTIMATES[id]; if (!ab) return false;
  if (ab.self){ x = h.mesh.position.x; z = h.mesh.position.z; }   // self-cast ultimates ignore the aim point
  const rank = abilityRank(h, id); if (rank < 1) return false;    // must spend a skill point on it first
  if ((h.cds[id]||0) > 0) return false;
  if (isUlt && h.owner===state.myOwner) addShake(0.7);            // your ultimate jolts the camera
  const manaCost = abilityManaCost(ab);
  if ((h.maxMana||0) > 0 && (h.mana||0) < manaCost){ if (h.owner===state.myOwner) FX.floatText(h.mesh.position.clone().setY(h.barH), 'no mana', '#6aa6ff'); return false; }
  h.mana = Math.max(0, (h.mana||0) - manaCost);
  if (h._invis > 0) h._invis = 0;   // a COMMITTED cast breaks Smoke stealth (not a failed/gated cast attempt)
  h.cds[id] = ab.cd * (h.cdMul||1) * (1 - 0.07*(rank-1));     // talent: Arcane Focus + higher rank → shorter cooldown
  if (state.netPeer && h._isMine && _castRelay) _castRelay(id, x, z);   // peer: tell the host to apply this cast for real (local one is cosmetic)
  h._swing = 0.5; h._castClip = (ab.kind==='heal'||ab.kind==='shield') ? 'Spellcast_Raise' : 'Spellcast_Shoot';   // play a cast animation
  const R = ab.radius * (h.radMul||1);                       // talent: Wide Magic widens the area
  const center = new THREE.Vector3(x, worldHeight(x,z), z);
  const gy = center.y;
  const enemiesInRadius = () => entities.filter(o => o.alive && o.owner!==h.owner && o.kind!=='node' && dxz(o.mesh.position, x, z) <= R);
  const lvlBonus = h.level*3 + (rank-1)*Math.round((ab.dmg||0)*0.22);   // each skill rank adds flat power
  // the whole strike (ring + signature FX + gameplay) — fired now, or on landing after a leap
  const apply = () => {
    FX.shockwave(x, gy, z, ab.color, R, 0.6);
    FX.burst(new THREE.Vector3(x, gy+1.0, z), ab.color, 20, R*0.45, 5);
    spellSignature(id, ab, x, z, gy, R);
    if (ab.kind==='damage' || ab.kind==='storm' || ab.kind==='dash' || ab.kind==='knockback' || ab.kind==='blink'){
      for (const o of enemiesInRadius()){ dealDamage(o, ab.dmg + lvlBonus, h, {spell:true}); if (ab.stun && o.kind==='unit') o.stun = ab.stun;
        if (ab.slow && o.kind==='unit') o.slow = { mul: ab.slow, t: ab.slowT || 3 };       // storms can chill
        if (ab.burn && o.kind==='unit') o.burn = { dps: ab.burn, t: ab.burnT || 4, by: h };  // fire DoT
        if (ab.push && o.kind==='unit'){                                                     // shove enemies off the point
          const a = Math.atan2(o.mesh.position.x-x, o.mesh.position.z-z);
          o._knock = { vx: Math.sin(a)*ab.push, vz: Math.cos(a)*ab.push, t: 0, dur: 0.28 }; }
        FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.2), ab.color, 6, 2, 4); }
      sfx(ab.kind==='knockback'?'boom':(ab.kind==='blink'?'zap':'boom'));
    } else if (ab.kind==='buff'){                            // rally allies: haste + lifesteal + instant heal
      for (const o of units()){ if (o.owner!==h.owner) continue;
        if (dxz(o.mesh.position, x, z) <= R){
          o.buffHaste = Math.max(o.buffHaste||0, ab.haste||0); o.buffLifesteal = Math.max(o.buffLifesteal||0, ab.lifesteal||0);
          o.buffT = Math.max(o.buffT||0, ab.dur||6); if (ab.heal) o.hp = Math.min(o.maxHp, o.hp + ab.heal);
          FX.pillar(o.mesh.position.x, gy, o.mesh.position.z, ab.color, 2.4); FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.4), ab.color, 8, 2, 4); } }
      sfx('done');
    } else if (ab.kind==='summon'){                          // call temporary beasts that fight for you
      const n = ab.count||2;
      for (let i=0;i<n;i++){ const a=i/n*6.283; const sx=x+Math.cos(a)*3, sz=z+Math.sin(a)*3;
        const beast = spawnUnit(ab.summon||'creep', h.owner, sx, sz); beast.expire = ab.dur||16; beast._summoned=true;
        if (ab.dmg) beast.dmg = ab.dmg; beast.st='amove'; beast.attackMove=true; beast.tx=x; beast.tz=z;
        FX.pillar(sx, gy, sz, ab.color, 2.6); FX.burst(new THREE.Vector3(sx, gy+0.6, sz), ab.color, 12, 2.2, 4); }
      sfx('done');
    } else if (ab.kind==='chain'){                          // lightning arcs between nearby enemies (beam + impact spark)
      let cur = null, bd=R+6; for (const o of enemiesInRadius()){ const d=dxz(o.mesh.position,x,z); if (d<bd){ bd=d; cur=o; } }
      const hit=[]; let dmg=ab.dmg+lvlBonus;
      for (let i=0;i<(ab.chain||1) && cur; i++){
        dealDamage(cur, dmg, h, {spell:true}); hit.push(cur);
        const a=cur.mesh.position.clone().setY(cur.mesh.position.y+1.4); FX.burst(a, ab.color, 8, 1.4, 3);
        const nx = nearestEnemyExcept(cur, 10, hit, h);
        if (nx) FX.beam(a, nx.mesh.position.clone().setY(nx.mesh.position.y+1.4), ab.color, 0.18, 0.13);
        cur = nx; dmg *= 0.82;
      }
      sfx('zap');
    } else if (ab.kind==='slow'){                           // damage + slow/root enemies
      for (const o of enemiesInRadius()){ if (ab.dmg) dealDamage(o, ab.dmg + lvlBonus*0.4, h, {spell:true});
        if (o.kind==='unit') o.slow = { mul: ab.slow, t: ab.slowT };
        FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.2), ab.color, 6, 2, 3); }
      sfx('zap');
    } else if (ab.kind==='bleed'){                           // REND: damage + a DoT scaled to the target's MAX HP (anti-tank; reuses the burn tick)
      for (const o of enemiesInRadius()){ if (o.kind!=='unit') continue;
        dealDamage(o, ab.dmg + lvlBonus*0.3, h, {spell:true});
        if (o.alive) applyBurn(o, Math.max(4, Math.round((o.maxHp||100) * (ab.bleedPct||0.04))), h);   // bleed dps = % of max HP
        FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.2), ab.color, 6, 2, 3); }
      sfx('hit');
    } else if (ab.kind==='drain'){                           // SOUL SIPHON: damage enemies in radius, heal the caster for a fraction of damage dealt
      let dealt = 0;
      for (const o of enemiesInRadius()){ const before=o.hp; dealDamage(o, ab.dmg + lvlBonus*0.5, h, {spell:true}); dealt += Math.max(0, before - o.hp);
        FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.2), ab.color, 6, 2, 3); }
      if (h.alive && dealt>0){ h.hp = Math.min(h.maxHp, h.hp + dealt*(ab.drain||0.5));
        FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+1.4), '#7fe0a0', 12, 2.5, 4); }
      sfx('zap');
    } else if (ab.kind==='vortex'){                          // GLACIAL RIFT: drag enemies INWARD to the point + chill (inverse of knockback)
      for (const o of enemiesInRadius()){ if (ab.dmg) dealDamage(o, ab.dmg + lvlBonus*0.4, h, {spell:true});
        if (o.kind==='unit'){ o.slow = { mul: ab.slow||0.5, t: ab.slowT||3 };
          const a = Math.atan2(o.mesh.position.x-x, o.mesh.position.z-z);
          o._knock = { vx: -Math.sin(a)*(ab.pull||10), vz: -Math.cos(a)*(ab.pull||10), t:0, dur:0.3 }; }   // negative dir = pull toward centre
        FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.2), ab.color, 6, 2, 3); }
      FX.shockwave(x, gy, z, ab.color, R*0.6, 0.5);
      sfx('zap');
    } else if (ab.kind==='heal'){
      for (const o of units()){ if (o.owner!==h.owner) continue;
        if (dxz(o.mesh.position, x, z) <= R){ o.hp=Math.min(o.maxHp, o.hp + ab.heal); FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.4), ab.color, 7, 2, 4); } }
      sfx('done');
    } else if (ab.kind==='shield'){                         // ultimate: shield + heal all nearby allies
      for (const o of units()){ if (o.owner!==h.owner) continue;
        if (dxz(o.mesh.position, x, z) <= R){ o.shield = Math.max(o.shield||0, ab.shield); if (ab.heal) o.hp=Math.min(o.maxHp, o.hp+ab.heal);
          FX.burst(o.mesh.position.clone().setY(o.mesh.position.y+1.4), ab.color, 7, 2.5, 3); } }
      sfx('done');
    } else if (ab.kind==='enslave'){                        // ENSLAVE: mind-control the nearest ENEMY non-hero unit (not neutrals, not elites >220hp) — it fights for the caster, then reverts
      let best=null, bd=R; for (const o of entities){ if (!o.alive || o.kind!=='unit' || o.owner===h.owner || o.owner===NEUTRAL || o.isHero || o.type==='worker' || o.isBoss || (o.maxHp||0)>220 || o._mcT>0 || o._netGhost || o.inTower) continue;
        const d=dxz(o.mesh.position, x, z); if (d<bd){ bd=d; best=o; } }
      if (best){ best._origOwner = best.owner; best.owner = h.owner; best._mcT = ab.dur||8; best.target=null; best.st='idle'; best.stance='aggressive';
        for (const o of entities){ if (o.target===best && o.owner===h.owner) o.target=null; }   // stop allies already mid-attack on it
        recomputeFood(); reskinUnit(best, best.race);   // re-bucket supply + recolour to the caster's faction so the player can tell
        FX.pillar(best.mesh.position.x, worldHeight(best.mesh.position.x,best.mesh.position.z), best.mesh.position.z, ab.color, 4, 0.9, 1.3);
        FX.burst(best.mesh.position.clone().setY(best.mesh.position.y+1.5), ab.color, 18, 3, 4); sfx('zap'); }
      else { h.mana = Math.min(h.maxMana||9e9, (h.mana||0)+manaCost); h.cds[id]=0; }   // no valid target → refund the mana & cooldown (wasted cast)
    }
  };
  if (ab.kind==='hook'){                                    // HARPOON: yank the nearest enemy to the hero (Scorpion "get over here")
    let best=null, bd=(ab.range||20); const hx=h.mesh.position.x, hz=h.mesh.position.z;
    for (const o of entities){ if(!o.alive||o.owner===h.owner||o.kind==='node'||o.isShop||o.inTower) continue;
      const d=dxz(o.mesh.position, x, z); if (d<6 || dxz(o.mesh.position,hx,hz)<bd){ const dd=dxz(o.mesh.position,hx,hz); if (dd<bd){ bd=dd; best=o; } } }
    if (best){
      const from = h.mesh.position.clone().setY(h.mesh.position.y+1.5);
      FX.beam(from, best.mesh.position.clone().setY(best.mesh.position.y+1.2), ab.color, 0.26, 0.16);
      best._pull = { hero:h, t:0, dur:0.3, dmg:ab.dmg+lvlBonus, stun:ab.stun||0.8, color:ab.color };   // reel-in handled per-frame
      h._swing = 0.4; h._castClip='Spellcast_Shoot'; sfx('zap');
    } else { FX.beam(h.mesh.position.clone().setY(h.mesh.position.y+1.5), new THREE.Vector3(x, gy+1.2, z), ab.color, 0.22, 0.14); sfx('zap'); }
  } else if (ab.kind==='blink'){                             // BLINK: teleport to the point, brief speed, small burst
    FX.burst(h.mesh.position.clone().setY(h.mesh.position.y+1.2), ab.color, 14, 2.4, 5);   // departure poof
    let bx=x, bz=z; if (state.obstacles.length) for (const o of state.obstacles){ const ox=bx-o.x, oz=bz-o.z, od=Math.hypot(ox,oz); if (od<o.r){ const nd=od>0.001?od:0.001; bx=o.x+ox/nd*o.r; bz=o.z+oz/nd*o.r; } }
    h.mesh.position.set(bx, worldHeight(bx,bz)+(h.flyH||0), bz); h.target=null; h.st='idle';
    h.buffHaste = Math.max(h.buffHaste||0, ab.haste||0.5); h.buffT = Math.max(h.buffT||0, ab.dur||3);
    x=bx; z=bz; center.set(bx, worldHeight(bx,bz), bz); apply();
  } else if ((ab.leap || ab.kind==='dash') && dxz(h.mesh.position, x, z) > 2){  // LEAP/DASH: the hero jumps to the target, then slams on landing
    h._leap = { sx:h.mesh.position.x, sz:h.mesh.position.z, tx:x, tz:z, t:0, dur:ab.leapDur||0.32, onLand:apply, trail:ab.kind==='dash'?ab.color:null };
    h._swing = 0; h._castClip = null; h.target=null;        // the leap arc IS the animation; the slam fires on landing (sim-driven, not FX-timed)
  } else apply();
  return true;
}
// heroes auto-cast their unlocked abilities while fighting (offensive on the target, buffs when hurt)
function heroAutoCast(u){
  if (u.st!=='attack' || !u.target || !u.target.alive || u.stun>0) return;
  for (const id of (u.abilities || [])){
    const ab = ABILITIES[id]; if (!ab) continue;
    if (u.level < ab.unlock || (u.cds[id]||0) > 0) continue;
    if (ab.kind==='heal' || ab.kind==='shield'){
      if (u.hp < u.maxHp*0.65 || nearestWounded(u, ab.radius||9)) { castAbility(u, id, u.mesh.position.x, u.mesh.position.z); break; }
    } else if (d2(u, u.target) <= (ab.radius||7) + u.range + 8){
      castAbility(u, id, u.target.mesh.position.x, u.target.mesh.position.z); break;   // one cast per frame
    }
  }
}
function checkKeeps(owner){
  if (state.mode==='campaign') return;   // campaign win/lose is objective-driven (tickCampaign owns S.state.status)
  if (state.arena) return;               // 1v1 Arena: fountains are indestructible — the match is won on kills, not bases
  const has = buildings().some(b => b.owner===owner && b.type==='keep');
  if (!has){ state.status = owner===PLAYER ? 'lost' : 'won'; }
}

function attackTargetOf(e, dt){
  // melee/ranged hit
  let t = e.target; if (!t || !t.alive || t._invis>0 || t.owner===e.owner){ e.target=null; return; }   // lost target: dead, invisible, or now an ally (e.g. just enslaved)
  // KITE (shoot-and-scoot): a ranged unit backs away from a melee threat that closes inside its stand-off, firing between steps.
  // This makes ranged units kite slow melee (soldier/pikeman can't catch them) while a fast Raider still runs them down.
  if (e.atk==='ranged' && e.stance!=='hold' && e.stance!=='brace'){
    const threat = nearestEnemy(e, e.range*0.7);
    if (threat && threat.range <= 5 && !threat.flying && threat.atk!=='siege'){   // a real melee chaser is dangerously close
      faceTo(e, threat.mesh.position.x, threat.mesh.position.z);
      if (e.cool > 0){                                                            // on cooldown → reposition to regain distance
        const dx=e.mesh.position.x-threat.mesh.position.x, dz=e.mesh.position.z-threat.mesh.position.z, d=Math.hypot(dx,dz)||1;
        stepTo(e, e.mesh.position.x + dx/d*5, e.mesh.position.z + dz/d*5, 0, dt);
        e._kiting = true; return;
      }
      e._kiting = false; e.target = t = threat;                                   // off cooldown → loose a shot at the chaser (it's well within range)
    } else e._kiting = false;
  }
  const reach = e.range + (t.kind==='building'?5:0.8);
  if (d2(e,t) > reach){ const tx=t.mesh.position.x, tz=t.mesh.position.z; faceTo(e,tx,tz); stepTo(e, tx, tz, reach*0.7, dt); return; }
  faceTo(e, t.mesh.position.x, t.mesh.position.z);
  if (e.cool>0) return;
  e.cool = e.atkCd / (1 + (e.buffHaste||0) + (e.aspd||0) + (e.rage && e.maxHp>0 && e.hp/e.maxHp < e.rage.below ? e.rage.aspd : 0));   // attack speed: buff (temp) + aspd (items) + Berserker rage
  const from = e.mesh.position.clone().setY(e.mesh.position.y+1.6);
  const to = t.mesh.position.clone().setY(t.mesh.position.y+1.2);
  if (e.atk==='melee'){ swing(e); dealDamage(t, e.dmg, e); sfx('hit'); }
  else if (e.atk==='ranged'){
    swing(e); if (e.type==='mage') e._castClip='Spellcast_Shoot';   // play the draw/shoot pose
    const bolt = e.type==='mage';
    FX.projectile(from, to, { kind: bolt?'bolt':'arrow', color: bolt?'#9fe8ff':'#eaf1fb', speed: bolt?38:60, onHit:()=>{ if (t.alive) dealDamage(t, e.dmg, e); if (bolt) FX.burst(to,'#9fe8ff',8,3,2); } });
    sfx(bolt?'zap':'bow');
  } else { // siege
    swing(e);
    FX.projectile(from, to, { kind:'rock', color:'#7e8694', speed:26, arc:6, onHit:()=>{ if (t.alive) dealDamage(t, e.dmg, e); FX.burst(to,'#caa',12,5,3); sfx('boom'); } });
    sfx('thock');
  }
}
function swing(e){ e._swing = 0.18; }
// a basic attack with NO target — the hero swings the blade / looses an arrow / fires a bolt into the air (facing direction)
export function heroSwing(h){
  if (!h || !h.alive || h.cool>0) return false;
  h.cool = h.atkCd / (1 + (h.buffHaste||0) + (h.aspd||0));
  const dir = new THREE.Vector3(Math.sin(h.mesh.rotation.y), 0, Math.cos(h.mesh.rotation.y));
  const from = h.mesh.position.clone().setY(h.mesh.position.y+1.6);
  const to = h.mesh.position.clone().addScaledVector(dir, Math.max(10, h.range)).setY(h.mesh.position.y+1.2);
  swing(h);
  if (h.atk==='ranged'){ const bolt = h.atkType==='magic';
    if (h.heroClass==='archon') h._castClip='Spellcast_Shoot';
    FX.projectile(from, to, { kind: bolt?'bolt':'arrow', color: bolt?'#9fe8ff':'#eaf1fb', speed: bolt?38:60, light:false });   // flies into the air, hits nothing
    sfx(bolt?'zap':'bow');
  } else sfx('hit');   // melee whiff — just the blade swing
  return true;
}

// ---------------- movement ----------------
function faceTo(e, x, z){ const dx=x-e.mesh.position.x, dz=z-e.mesh.position.z; if (Math.abs(dx)+Math.abs(dz)>0.01) e.mesh.rotation.y = Math.atan2(dx,dz); }
function stepTo(e, x, z, stopAt, dt){
  const dx=x-e.mesh.position.x, dz=z-e.mesh.position.z, d=Math.hypot(dx,dz);
  if (d <= stopAt) return true;
  const spd = e.speed * (e.slow ? e.slow.mul : 1) * (1 + (e.buffHaste||0) + (e._invis>0 ? (e._smokeSpd||0) : 0));   // Bloodthirst/Blink/sprint haste + Smoke move speed (only while stealthed)
  const step = Math.min(d-stopAt, spd*dt);
  e.mesh.position.x += dx/d*step; e.mesh.position.z += dz/d*step;
  if (!e.flying && state.obstacles.length) for (const o of state.obstacles){   // slide around impassable MOBA terrain
    const ox=e.mesh.position.x-o.x, oz=e.mesh.position.z-o.z, od=Math.hypot(ox,oz);
    if (od < o.r){ const nd=od>0.001?od:0.001; e.mesh.position.x=o.x+ox/nd*o.r; e.mesh.position.z=o.z+oz/nd*o.r; } }
  e.mesh.position.y = worldHeight(e.mesh.position.x, e.mesh.position.z) + (e.flyH||0);
  faceTo(e, x, z);
  e.bob += dt*12;
  e.mesh.position.y += e.flying ? Math.sin(e.bob*0.4)*0.3 : Math.abs(Math.sin(e.bob))*0.1;   // hover vs foot-bob
  if (!e.flying && onWater(e.mesh.position.x, e.mesh.position.z) && Math.random() < dt*4){    // splash ripples when wading
    const wy = worldHeight(e.mesh.position.x, e.mesh.position.z) + 0.18;
    FX.ping(e.mesh.position.x, wy, e.mesh.position.z, '#cfeeff');
    FX.burst(new THREE.Vector3(e.mesh.position.x, wy, e.mesh.position.z), '#bfe6ff', 3, 1.1, 1.6);
  }
  e._moved = true;
  return false;
}

// ---------------- commands (issued by controls/ai) ----------------
// apply one order to a unit immediately (used for direct orders + dequeuing the waypoint list)
function applyOrder(u, o){
  u.target=null; u.node=null;
  if (o.type==='attack'){ u.st='attack'; u.target=o.target; u.attackMove=false; }
  else if (o.type==='amove'){ u.st='amove'; u.tx=o.x; u.tz=o.z; u.attackMove=true; }
  else if (o.type==='patrol'){ u.patrol={ ax:u.mesh.position.x, az:u.mesh.position.z, bx:o.x, bz:o.z, to:'b' }; u.st='patrol'; u.attackMove=false; }
  else { u.st='move'; u.tx=o.x; u.tz=o.z; u.attackMove=false; }
  if (o.x!==undefined) u.guard={ x:o.x, z:o.z };   // a commanded destination becomes the unit's defensive post
}
// a movement/attack finished → take the next queued waypoint, else resume patrol, else fall back (idle/amove)
function advanceOrders(u, fallback='idle'){
  if (u.orders && u.orders.length) applyOrder(u, u.orders.shift());
  else if (u.patrol) u.st='patrol';
  else u.st = fallback;
}
// issue an order directly, or PUSH it onto the unit's waypoint queue when `queue` is set (Shift+right-click)
function issue(u, o, queue){ if (queue){ (u.orders = u.orders || []).push(o); } else { u.orders=[]; u.patrol=null; applyOrder(u, o); } }

let formation = 'box';   // 'box' = compact grid · 'line' = single rank, both oriented to the heading
export const getFormation = () => formation;
export const setFormation = f => { formation = (f==='line'?'line':'box'); };
export function cmdMove(list, x, z, attackMove=false, queue=false){
  const us = list.filter(u => u.kind==='unit'); const n = us.length; if (!n) return;
  for (const u of us) if (u._recall) cancelRecall(u);   // moving interrupts a recall channel
  let cx=0, cz=0; for (const u of us){ cx+=u.mesh.position.x; cz+=u.mesh.position.z; } cx/=n; cz/=n;
  const h = Math.atan2(x-cx, z-cz), ch=Math.cos(h), sh=Math.sin(h);   // group heading → orient the slots toward it
  const line = formation==='line', cols = line ? n : Math.max(1, Math.ceil(Math.sqrt(n))), sp = 2.4;
  us.forEach((u,i)=>{
    const lx = ((i%cols)-(cols-1)/2)*sp, lz = line ? 0 : (Math.floor(i/cols)-(cols-1)/2)*sp;
    const ox = lx*ch + lz*sh, oz = lz*ch - lx*sh;   // width along the perpendicular, depth along the heading
    issue(u, { type: attackMove?'amove':'move', x:x+ox, z:z+oz }, queue);
  });
}
export function cmdAttack(list, target, queue=false){ for (const u of list){ if (u.kind!=='unit') continue; issue(u, { type:'attack', target }, queue); } }
// patrol between the unit's current position and (x,z), auto-engaging enemies and returning to the route
export function cmdPatrol(list, x, z, queue=false){ let any=false;
  for (const u of list){ if (u.kind!=='unit' || u.type==='worker') continue; any=true; issue(u, { type:'patrol', x, z }, queue); }
  return any; }
export function cmdStop(list){ for (const u of list){ if (u.kind!=='unit') continue; u.st='idle'; u.target=null; u.node=null; u.orders=[]; u.patrol=null; } }
export function cmdHold(list){ for (const u of list){ if (u.kind!=='unit') continue; u.st='hold'; u.target=null; u.node=null; u.orders=[]; u.patrol=null; u.tx=u.mesh.position.x; u.tz=u.mesh.position.z; } }
// behaviour stance: aggressive (wide chase) / defensive (tight bubble, leash to post) / hold (stand fast, no pursuit)
export function cmdStance(list, stance){ let any=false;
  for (const u of list){ if (u.kind!=='unit' || u.type==='worker') continue; any=true; u.stance=stance; u.guard={ x:u.mesh.position.x, z:u.mesh.position.z }; }
  return any; }
export function cmdGather(list, node){ for (const u of list){ if (u.type==='worker') assignGather(u, node); } }
export function cmdRepair(list, b){ for (const u of list){ if (u.type==='worker'){ u.st='repair'; u.target=b; u.node=null; } } }
// "Repair" button on a building: pull the nearest free worker off its job to fix it
export function sendWorkerToRepair(b){
  if (!b || b.owner!==PLAYER || b.hp>=b.maxHp) return false;
  let best=null, bd=1e9;
  for (const u of units()){ if (u.owner!==PLAYER || u.type!=='worker' || u.st==='repair' || u.inTower) continue;
    const d=d2(u,b); if (d<bd){ bd=d; best=u; } }
  if (!best) return false;
  best.st='repair'; best.target=b; best.node=null; sfx('click');
  return true;
}
// Legionnaire FORMATION strength: nearby same-type legionnaires (NOT garrisoned — a sheltered unit can't hold a line), capped.
// Shared by dealDamage (the DR) and the HUD (the live readout) so they never drift.
export function formationCount(t){
  if (!t || !t.formation) return 0;
  let n = 0;
  for (const o of units()){ if (o!==t && o.alive && !o.inTower && o.owner===t.owner && o.type===t.type && d2(o,t)<=t.formation.range && ++n>=t.formation.cap) break; }
  return Math.min(n, t.formation.cap);
}
// ---- tower garrison: shelter combat units inside; each adds damage to the tower ----
export function cmdGarrison(list, tower){
  if (!tower || tower.type!=='tower' || tower.state!=='done') return false;
  tower.garrison = tower.garrison || []; let any=false;
  for (const u of list){
    if (tower.garrison.length>=TOWER_GARRISON) break;
    if (u.kind!=='unit' || u.owner!==tower.owner || u.type==='worker' || u.type==='catapult' || u.isHero || u.inTower) continue;
    u.inTower = tower; u.selected=false; if (u.ring) u.ring.visible=false; u.mesh.visible=false;
    tower.garrison.push(u); any=true;
  }
  if (any && tower.owner===PLAYER) sfx('click');
  return any;
}
export function cmdUngarrison(tower){
  if (!tower || !tower.garrison || !tower.garrison.length) return false;
  const c = tower.mesh.position; let i=0;
  for (const u of tower.garrison){ if (!u.alive) continue;
    const a = (i++/Math.max(1,tower.garrison.length))*6.283;
    u.inTower = null; u.mesh.visible = true; u.st='idle'; u.target=null;
    u.mesh.position.set(c.x+Math.cos(a)*6, worldHeight(c.x+Math.cos(a)*6, c.z+Math.sin(a)*6), c.z+Math.sin(a)*6);
  }
  tower.garrison = [];
  if (tower.owner===PLAYER) sfx('click');
  return true;
}

// ---------------- production ----------------
export const tierOk = (owner, type) => (TIER_REQ[type]||1) <= ownerTier(owner);
export function queueTrain(b, type, heroClass){
  if (type!=='hero' && TRAINS[b.type] && !TRAINS[b.type].includes(type)) return false;   // building must be able to train it
  if (!tierOk(b.owner, type)) return false;
  if (RACE_LOCK[type] && state.race[b.owner] !== RACE_LOCK[type]) return false;   // race-exclusive unit (Berserker=orc, Glaivedancer=elf)
  if (!canAfford(b.owner, type)) return false;
  if (type==='hero'){ if (heroAlive(b.owner) || state.deadHero[b.owner] || b.queue.includes('hero')) return false; b.heroClass = heroClass || 'warden'; }
  pay(b.owner, type); b.queue.push(type); recomputeFood(); if (b.owner===PLAYER) sfx('click'); return true;
}
// ---- hero revival (keeps level/xp) ----
export const heroSnapshot = owner => state.deadHero[owner];
export const reviveCost = snap => Math.round(120 + (snap?snap.level:1)*45);
// apply a snapshot's PROGRESSION to an already-spawned hero: level/xp/stats, items + every derived
// perk (talents/artifacts), ultimate, actives, mana pool, ranked skills. Shared by revival
// (spawnFromSnapshot) and the campaign hero-carry. Does NOT touch network identity or KDA.
export function applyHeroSnapshot(h, snap){
  h.level=snap.level; h.xp=snap.xp||0; h.xpNext=HERO.xpNext(snap.level); h.maxHp=snap.maxHp; h.hp=snap.maxHp; h.dmg=snap.dmg;
  h.items = snap.items ? snap.items.slice() : [];   // items + every derived perk (talents+artifacts) restored straight from the snapshot
  if (snap.speed!=null) h.speed = snap.speed; if (snap.range!=null) h.range = snap.range;
  h.lifesteal = snap.lifesteal||0; h.crit = snap.crit||0; h.regen = snap.regen||0; h.reflect = snap.reflect||0;
  if (snap.cdMul!=null) h.cdMul = snap.cdMul; if (snap.radMul!=null) h.radMul = snap.radMul; if (snap._tal) h._tal = snap._tal;
  if (snap.aspd!=null) h.aspd = snap.aspd;           // permanent attack-speed from items (was silently dropped before)
  if (snap.ult) setHeroUltimate(h, snap.ult);        // restore the chosen super-ability (e.g. Valor Leap)
  if (snap.actives && snap.actives.length) h.actives = snap.actives.map(a=>({key:a.key,charges:a.charges,cd:0}));  // keep bought consumables
  if (snap._heroKey) h._heroKey = snap._heroKey;
  if (snap.maxMana){ h.maxMana = snap.maxMana; h.mana = snap.maxMana; h.manaRegen = snap.manaRegen||h.manaRegen; }
  if (snap.skillLvl){ h.skillLvl = Object.assign({}, snap.skillLvl); h.skillPts = snap.skillPts||0; }   // keep ranked skills + unspent points
  h.upgrades = snap.upgrades ? Object.assign({}, snap.upgrades) : {};   // keep bought stat upgrades (the stat values themselves ride along in maxHp/dmg/…)
  return h;
}
// campaign hero-carry: a JSON-safe snapshot of a hero's progression (NO network identity, KDA reset) —
// banked per-chapter when a mission is won, re-applied to the fresh hero at the next mission's start.
// Accepts a live hero entity OR a deadHero-style snapshot (where `ult` is already a key string).
export function heroCarrySnapshot(e){
  if (!e || (!e.isHero && !e.heroClass)) return null;
  return { level:e.level||1, xp:e.xp||0, maxHp:e.maxHp, dmg:e.dmg, heroClass:e.heroClass,
    items:e.items?e.items.slice():[], speed:e.speed, range:e.range,
    lifesteal:e.lifesteal||0, crit:e.crit||0, regen:e.regen||0, reflect:e.reflect||0,
    cdMul:e.cdMul, radMul:e.radMul, _tal:e._tal||null, aspd:e.aspd||0, ult:e.ult ? (e.ult.key || e.ult) : null,
    // actives carry, but charges are CAPPED at the item's base — an end-of-mission gold dump must not stockpile potions for the whole chapter
    actives:e.actives?e.actives.map(a=>({key:a.key, charges:Math.min(a.charges||0, (ACTIVES[a.key]&&ACTIVES[a.key].charges)||a.charges||0), cd:0})):[],
    // NO _heroKey: it's a session-local scoreboard id (++_heroKeySeq) — persisting it across page loads would collide with the fresh sequence
    maxMana:e.maxMana, manaRegen:e.manaRegen,
    skillLvl:Object.assign({}, e.skillLvl||{}), skillPts:e.skillPts||0 };
}
// spawn a hero from a death snapshot at the keep, restoring level/items/perks/ultimate/actives
function spawnFromSnapshot(owner, keep, snap, label, at){
  const ex = at || exitPoint(keep); const h=spawnUnit('hero', owner, ex.x, ex.z, snap.heroClass); linkPick(h);
  applyHeroSnapshot(h, snap);
  h._isMine = !!snap._isMine; if (snap._netId!=null) h._netId = snap._netId; h._netOwner = snap._netOwner||null;   // restore network identity so sync + control follow the revived hero
  if (h._netId!=null) for (let i=entities.length-1;i>=0;i--){ const o=entities[i]; if (o!==h && o.isHero && !o.alive && o._netId===h._netId){ if (o.mesh) scene.remove(o.mesh); entities.splice(i,1); } }   // purge the old corpse sharing this _netId (no stale duplicate)
  h._bot = !!snap._bot; h._deaths = snap.deaths||0;
  h.kills = snap.kills||0; h.deaths = snap.deaths||0; h.assists = snap.assists||0;   // KDA persists across respawns
  state.deadHero[owner]=null; state.heroRespawn[owner]=null;
  if (owner===PLAYER){ sfx('done'); FX.floatText(h.mesh.position.clone().setY(h.barH), label+' Lv'+h.level, '#ffe07a'); }
  return h;
}
export function reviveHero(keep){
  const owner=keep.owner, snap=state.deadHero[owner]; if (!snap) return false;
  const cost=reviveCost(snap); if (state.res[owner].gold < cost) return false;
  state.res[owner].gold -= cost;
  spawnFromSnapshot(owner, keep, snap, 'HERO REVIVED');
  return true;
}
// MOBA auto-revive: each dead hero counts down on its own timer, then respawns for free at its team's Ancient
function tickAutoRevive(dt){
  if (!state.respawns.length) return;
  const still = [];
  for (const r of state.respawns){
    r.t -= dt;
    if (r.t > 0){ still.push(r); continue; }
    const keep = buildings().find(b => b.owner===r.owner && b.type==='keep' && b.alive);   // respawn at the team's keep/Ancient
    if (keep) spawnFromSnapshot(r.owner, keep, r.snap, r.snap._isMine ? 'YOU RESPAWNED' : 'HERO RESPAWNED');
    // no keep left (base razed → match already decided) → drop the entry, no respawn
  }
  state.respawns = still;
}
// ---- tech tier: upgrade a keep (Fortress/Castle) ----
export function keepUpgradeInfo(b){ if (b.type!=='keep' || b.state!=='done' || b.upgrading || (b.tier||1)>=3) return null; const to=(b.tier||1)+1; return { to, ...KEEP_UP[to] }; }
export function upgradeKeep(b){
  const info = keepUpgradeInfo(b); if (!info) return false;
  if (state.res[b.owner].gold<info.gold || state.res[b.owner].wood<info.wood) return false;
  state.res[b.owner].gold-=info.gold; state.res[b.owner].wood-=info.wood;
  b.upgrading = { to:info.to, timer:info.time, total:info.time };
  if (b.owner===PLAYER) sfx('build');
  return true;
}
// ---- forge research (weapon/armour) ----
export function forgeInfo(b, kind){ if (b.type!=='forge' || b.state!=='done') return null; const cur=state.upg[b.owner][kind]||0; if (cur>=3) return null;
  if (b.research) return null; const c=FORGE_UP[kind][cur]; return { kind, lvl:cur+1, ...c }; }
export function forgeResearch(b, kind){
  const info = forgeInfo(b, kind); if (!info) return false;
  if (state.res[b.owner].gold<info.gold || state.res[b.owner].wood<info.wood) return false;
  state.res[b.owner].gold-=info.gold; state.res[b.owner].wood-=info.wood;
  b.research = { kind, lvl:info.lvl, timer:info.time, total:info.time };
  if (b.owner===PLAYER) sfx('build');
  return true;
}
function applyWeaponUpgrade(owner){
  for (const u of units()) if (u.owner===owner) u.dmg += FORGE_UP.weaponBonus;  // armour applied in dealDamage
}
// ---- Arcane Spire research (caster upgrades) ----
export function spireInfo(b, kind){
  if (b.type!=='spire' || b.state!=='done') return null;
  const cur = state.upg[b.owner][kind]||0; if (cur>=SPIRE_UP.max || b.research) return null;
  const c = SPIRE_UP[kind][cur]; return { kind, lvl:cur+1, ...c };
}
export function spireResearch(b, kind){
  const info = spireInfo(b, kind); if (!info) return false;
  if (state.res[b.owner].gold<info.gold || state.res[b.owner].wood<info.wood) return false;
  state.res[b.owner].gold-=info.gold; state.res[b.owner].wood-=info.wood;
  b.research = { kind, lvl:info.lvl, timer:info.time, total:info.time };
  if (b.owner===PLAYER) sfx('build');
  return true;
}
function applyArcaneUpgrade(owner){ for (const u of units()) if (u.owner===owner && (u.type==='mage'||u.type==='galewing')) u.dmg += SPIRE_UP.arcaneBonus; }
function applyDivineUpgrade(owner){ for (const u of units()) if (u.owner===owner && u.type==='cleric') u.heal += SPIRE_UP.divineBonus; }

// ---- generic per-building upgrades (Barracks/Farm/Wall/Gate) ----
export function buildingUpgrades(b){
  const list = BUILDING_UP[b.type]; if (!list || b.state!=='done' || b.up2) return [];
  return list.filter(u => {
    const done = u.army ? state.bup[b.owner][u.key] : (b._up && b._up[u.key]);
    if (done) return false;
    if (u.req && !(b._up && b._up[u.req])) return false;   // prerequisite tier not built yet
    return true;
  });
}
export function startBuildingUpgrade(b, key){
  const u = (BUILDING_UP[b.type]||[]).find(x => x.key===key); if (!u || b.up2) return false;
  if (u.army ? state.bup[b.owner][u.key] : (b._up && b._up[u.key])) return false;
  if (state.res[b.owner].gold < u.gold || state.res[b.owner].wood < u.wood) return false;
  state.res[b.owner].gold -= u.gold; state.res[b.owner].wood -= u.wood;
  b.up2 = { key, timer:u.time, total:u.time };
  if (b.owner===PLAYER) sfx('build');
  return true;
}
function applyBuildingUpgrade(b, u){
  if (!u) return;
  if (u.army){
    state.bup[b.owner][u.key] = true;
    if (u.army.hp){ state.upg[b.owner].armyHp += u.army.hp;
      for (const x of units()) if (x.owner===b.owner && !x.isHero && x.type!=='worker'){ x.maxHp+=u.army.hp; x.hp+=u.army.hp; } }
    if (u.army.speed){ state.upg[b.owner].armySpeed += u.army.speed;
      for (const x of units()) if (x.owner===b.owner && !x.isHero && x.type!=='worker') x.speed+=u.army.speed; }
  } else {
    b._up = b._up || {}; b._up[u.key] = true;
    if (u.self.food){ b.food = (b.food||0) + u.self.food; recomputeFood(); }
    if (u.self.hpMul){ b.maxHp = Math.round(b.maxHp*u.self.hpMul); b.hp = Math.round(b.hp*u.self.hpMul); }
    if (u.self.sight){ b.sight = (b.sight||0) + u.self.sight; }
    if (u.self.healAura){ b.healAura = u.self.healAura; }   // Sanctuary: per-building boosted heal aura (read in applyHealAuras)
  }
  if (b.owner===PLAYER){ sfx('done'); FX.floatText(b.mesh.position.clone().setY(b.barH), u.name, '#9fd0ff'); }
}
// ---- sell building ----
export function sellBuilding(b){
  if (b.kind!=='building' || b.owner!==PLAYER) return false;
  if (b.type==='keep' && buildings().filter(x=>x.owner===PLAYER && x.type==='keep').length<=1) return false;  // not the last keep
  if (b.type==='tower' && b.garrison && b.garrison.length) cmdUngarrison(b);
  // refund the full investment (base + every upgrade level paid) at SELL_REFUND — lets you reposition upgraded TD towers
  let gold = BUILDING[b.type].gold||0, wood = BUILDING[b.type].wood||0;
  if (b.type==='tower' && b.branch && b.branch!=='dart' && TOWER[b.branch]){
    for (let L=2; L<=(b.tlvl||1); L++){ const st = TOWER[b.branch][L]; if (st && st.cost){ gold += st.cost.gold||0; wood += st.cost.wood||0; } }
  }
  const rg = Math.round(gold*SELL_REFUND), rw = Math.round(wood*SELL_REFUND);
  state.res[PLAYER].gold += rg; state.res[PLAYER].wood += rw;
  FX.floatText(b.mesh.position.clone().setY(b.barH), '+'+rg+'g', '#f6c453');
  b.alive=false; FX.dropBar(b); scene.remove(b.mesh); FX.burst(b.mesh.position.clone().setY(b.mesh.position.y+3), '#caa', 20, 5, 4);
  recomputeFood(); sfx('coin'); return true;
}
export function placeBuilding(type, owner, x, z){
  if (!canAfford(owner, type)) return null;
  pay(owner, type);
  const b = spawnBuilding(type, owner, x, z, state.mode==='td');   // Tower Defense: towers go up instantly (no worker/build wait)
  linkPick(b);
  recomputeFood(); if (owner===PLAYER) sfx(state.mode==='td'?'build':'build'); return b;
}

function exitPoint(b){
  const cx=0, cz=0; const dx=cx-b.mesh.position.x, dz=cz-b.mesh.position.z, d=Math.hypot(dx,dz)||1;
  return { x:b.mesh.position.x+dx/d*9, z:b.mesh.position.z+dz/d*9 };
}

// ---------------- per-frame ----------------
// per-frame hurt-flinch: a quick squash + a decaying nod (away from the blow). Purely cosmetic — never touches
// position, HP, targeting or state, so the unit keeps attacking right through it.
function tickHitReact(e, dt){
  e._hit -= dt;
  if (e.kind==='building'){                                        // structures: small rotation-only shudder (scale is reserved for build/upgrade)
    if (e._hit <= 0){ e._hit = 0; e.mesh.rotation.x = 0; e.mesh.rotation.z = 0; return; }
    const a = Math.sin(e._hit * 60) * 0.024 * (e._hit / HIT_DUR);   // subtle — big structures only need a slight jolt
    e.mesh.rotation.x = a; e.mesh.rotation.z = a * 0.5;
    return;
  }
  const bs = e._baseScale || 1;
  if (e._hit <= 0){ e._hit = 0; e.mesh.scale.setScalar(bs); e.mesh.rotation.x = 0; return; }
  const p = e._hit / HIT_DUR;                                     // 1 → 0
  e.mesh.scale.setScalar(bs * (1 - 0.13 * Math.sin(p * Math.PI)));  // squash hardest at mid-flinch, recover to full
  e.mesh.rotation.x = Math.sin(e._hit * 52) * 0.13 * p;            // fast decaying shudder/nod
}
// per-frame battle-damage staging on a finished structure: cracks → smoke → fire as its HP falls
function damageStage(b, dt){
  const frac = b.maxHp ? b.hp / b.maxHp : 1;
  if (b._dmgMarks){                                                // reveal more crack lines the lower the HP
    const tier = frac<0.20 ? 3 : frac<0.45 ? 2 : frac<0.75 ? 1 : 0;
    if (tier !== b._dmgTier){ b._dmgTier = tier;
      const m = b._dmgMarks.children, show = tier===0?0 : tier===1?2 : tier===2?4 : m.length;
      m.forEach((c,i)=> c.visible = i < show); }
  }
  if (frac >= 0.45 || frac <= 0) return;
  const bx = b.mesh.position.x, bz = b.mesh.position.z, hgt = (b.barH || 12);
  b._smokeT = (b._smokeT || 0) - dt;                               // wounded (<45%) → smoke
  if (b._smokeT <= 0){ b._smokeT = 0.16 + Math.random()*0.12; FX.smoke(bx, b.mesh.position.y + hgt*0.55, bz); }
  if (frac < 0.20){                                                // near death (<20%) → fire + a flickering glow
    b._fireT = (b._fireT || 0) - dt;
    if (b._fireT <= 0){ b._fireT = 0.07 + Math.random()*0.05; FX.fire(bx, b.mesh.position.y + hgt*0.4, bz); }
    if (!b._fireLight){ b._fireLight = new THREE.PointLight('#ff7a2a', 0, 18); b._fireLight.position.set(0, hgt*0.4, 0); b.mesh.add(b._fireLight); }
    b._fireLight.intensity = 2.4 + Math.sin(state.time*23)*1.3 + Math.random()*0.5;
  } else if (b._fireLight){ b._fireLight.intensity = 0; }
}
export function updateSim(dt){
  if (state.status!=='play') return;
  state.time += dt;
  state.alert.age += dt;
  state.announce.age += dt;
  for (const k of state.killFeed) k.t += dt; while (state.killFeed.length && state.killFeed[state.killFeed.length-1].t > 7) state.killFeed.pop();   // kill feed fades after 7s
  for (const p of state.pings){ p.t += dt; p.pulse = (p.pulse||0) - dt;                                   // pings live 4s, pulsing a ring each second
    if (p.pulse <= 0){ p.pulse = 1.0; FX.ping(p.x, worldHeight(p.x,p.z)+0.2, p.z, p.owner===ENEMY?'#ff7a5a':'#ffd24a'); } }
  for (let i=state.pings.length-1;i>=0;i--) if (state.pings[i].t > 4) state.pings.splice(i,1);
  tickAutoRevive(dt);   // MOBA: auto-respawn heroes on their escalating timer
  if (state.runes.length) tickRunes(dt);   // bounty runes
  if (state.wards.length) tickWards(dt);   // vision / sentry wards
  if (state.mode==='skirmish'){ applyAuras(); applyHealAuras(dt); }   // command + heal auras only exist in skirmish (no barracks/builds in moba/td) — skip the per-tick scan elsewhere

  for (const e of entities){
    if (!e.alive || e.inTower) continue;          // garrisoned units are sheltered (skip all field logic)
    if (e._hit > 0) tickHitReact(e, dt);          // hurt-flinch (scale + rotation.x) — runs for ghosts too; touches no position/state
    if (e._netGhost) continue;                     // network creep ghost — positioned by netsync, no local sim/combat
    if (e._swing>0){ e._swing-=dt; const a=Math.sin(e._swing/0.18*Math.PI)*0.9; e.mesh.rotation.z = a*0.0; }
    if (e.cool>0) e.cool-=dt;
    if (e._burn){ e._burn.t-=dt; if (Math.random()<dt*6) FX.burst(e.mesh.position.clone().setY(e.mesh.position.y+1), '#ff7a2a', 2, 1.5, 2);
      dotHp(e, e._burn.dps*dt); if (e.hp<=0){ die(e, e._burn.src); continue; } if (e._burn.t<=0) e._burn=null; }
    if (e.kind==='unit') updateUnit(e, dt);
    else updateBuilding(e, dt);
  }
  separateUnits();
  updatePickups(dt);
  updateObelisks(dt);
  updateCamps(dt);
  // ring visibility follows selection
  for (const e of entities){ if (e.ring) e.ring.visible = !!e.selected; }
  for (const n of nodes){ if (n.ring) n.ring.visible = !!n.selected; }
}
// command auras: a source unit (e.g. Banneret) grants nearby friendly fighters a damage bonus.
// recomputed every tick BEFORE combat; strongest aura wins (no stacking); workers/heroes don't benefit.
export function applyAuras(){
  const us = units();
  for (const u of us){ u._auraDmg = 0; u._vuln = 0; }   // _auraDmg = ally damage buff (Banneret) · _vuln = enemy vulnerability (Dreadhorn)
  for (const src of us){
    const cfg = UNIT[src.type] && UNIT[src.type].aura;
    if (!cfg || !src.alive || src.inTower) continue;   // a garrisoned (sheltered) aura unit doesn't project onto the field
    const r2 = cfg.range * cfg.range;
    for (const u of us){
      if (u===src || u.inTower) continue;
      const dx = u.mesh.position.x - src.mesh.position.x, dz = u.mesh.position.z - src.mesh.position.z;
      if (dx*dx + dz*dz > r2) continue;
      if (cfg.dmg && u.owner===src.owner && u.type!=='worker' && !u.isHero) u._auraDmg = Math.max(u._auraDmg, cfg.dmg);   // buff allied fighters
      if (cfg.debuff && u.owner!==src.owner && u.owner!==NEUTRAL && u.type!=='worker' && !u.isHero) u._vuln = Math.max(u._vuln, cfg.debuff);   // weaken enemy FIGHTERS only (PvP; mirrors the buff scope — not workers/heroes/neutral creeps/boss)
    }
  }
}
// building heal-auras (Shrine of Vigor) — ONE pass: strongest healAura per unit (no additive multi-shrine stacking),
// and only on OUT-OF-COMBAT units (_combatT<=0) so it can't sustain an army through a fight.
export function applyHealAuras(dt){
  const bs = [];
  for (const b of entities){ if (b.kind==='building' && b.alive && b.state==='done' && BUILDING[b.type] && BUILDING[b.type].healAura) bs.push(b); }
  if (!bs.length) return;
  for (const u of units()){
    if (u._netGhost || u.inTower || u.hp>=u.maxHp || (u._combatT||0)>0) continue;
    let best = 0;
    for (const b of bs){
      if (b.owner!==u.owner) continue;
      const ha = b.healAura || BUILDING[b.type].healAura;   // a Sanctuary-upgraded shrine carries a boosted per-building override
      const dx = u.mesh.position.x-b.mesh.position.x, dz = u.mesh.position.z-b.mesh.position.z;
      if (dx*dx+dz*dz <= ha.range*ha.range && ha.hps>best) best = ha.hps;
    }
    if (best>0){ u.hp = Math.min(u.maxHp, u.hp + best*dt);
      if (Math.random() < dt*1.4) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.4), '#8fffae', 1, 0.8, 1.4); }
  }
}
// ---- counter-system LEGIBILITY (pure helpers; UI reads these so players can SEE the counter matrix) ----
export const ATK_ICON = { normal:'⚔', pierce:'🏹', magic:'✨', siege:'💥', heal:'✚' };
export function counterHint(atkType){        // which armour classes this attack-type beats / folds to (from ARMOR_MUL)
  const row = ARMOR_MUL[atkType] || {};
  const strong = [], weak = [];
  for (const ar in row){ if (ar==='fortified') continue; if (row[ar] > 1.1) strong.push(ar); else if (row[ar] < 0.9) weak.push(ar); }
  return { strong, weak };
}
export function combatProfile(e){            // attack-type + armour + strong/weak summary for a unit's HUD card (null for non-combat)
  if (!e || e.kind!=='unit' || !e.atkType || e.atk==='heal') return null;
  const h = counterHint(e.atkType);
  return { atkType: e.atkType, armor: e.armor||'medium', icon: ATK_ICON[e.atkType]||'⚔', strong: h.strong, weak: h.weak };
}
export function hitEffectiveness(mul){ return mul > 1.15 ? 'super' : mul < 0.85 ? 'resist' : 'normal'; }   // classify a damage multiplier for combat feedback
// gentle local separation so units don't stack into one blob
function separateUnits(){
  const us = units();
  for (let i=0;i<us.length;i++){ const a=us[i]; if (a.type==='catapult'||a.flying||a.inTower||a._leap||a._pull||a._knock||a._netGhost) continue;
    for (let j=i+1;j<us.length;j++){ const b=us[j]; if (b.type==='catapult'||b.flying||b.inTower||b._leap||b._pull||b._knock||b._netGhost) continue;
      const dx=b.mesh.position.x-a.mesh.position.x, dz=b.mesh.position.z-a.mesh.position.z, d=Math.hypot(dx,dz);
      const minD = (a.isHero||b.isHero)?2.4:1.7;
      if (d>0.0001 && d<minD){ const push=(minD-d)*0.25, nx=dx/d, nz=dz/d;
        a.mesh.position.x-=nx*push; a.mesh.position.z-=nz*push;
        b.mesh.position.x+=nx*push; b.mesh.position.z+=nz*push;
      } else if (d<=0.0001){ a.mesh.position.x+=0.12; b.mesh.position.x-=0.12; }
    }
  }
  for (const a of us){ if (a.inTower || a._leap) continue; a.mesh.position.y = worldHeight(a.mesh.position.x, a.mesh.position.z) + (a.flyH||0); }   // leaping units keep their jump arc
}

function updateUnit(u, dt){
  u._moved = false;   // set true by stepTo only when the unit actually advances → drives the walk cycle (not separation jitter)
  if (u._combatT>0) u._combatT -= dt;   // tick down the in-combat timer (gates the Shrine heal-aura)
  if (u.rage){ const low = u.maxHp>0 && u.hp/u.maxHp < u.rage.below;   // Berserker RAGE: announce the threshold crossing (the buff itself is computed live in dealDamage/cool)
    if (low && !u._raged){ u._raged = true; FX.floatText(u.mesh.position.clone().setY(u.mesh.position.y+2.8), 'RAGE!', '#ff5a3a'); FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.4), '#ff5a3a', 10, 2, 3); }
    else if (!low) u._raged = false; }
  if (u._mcT>0){ u._mcT -= dt;          // ENSLAVE mind-control: fights for the caster, then reverts to its original owner
    if (u._mcT<=0){ u._mcT=0; u.owner=u._origOwner; u.target=null; u.st='idle'; recomputeFood(); reskinUnit(u, u.race); FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.4), '#a06ad0', 10, 2, 3); }
    else if (Math.random()<dt*2) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.2), '#b98be0', 1, 1.4, 2); }
  if (u._invis > 0){ u._invis -= dt;    // Smoke of Deceit stealth (ticked BEFORE the _leap/_pull early-returns so it still decays/reveals while hooked or mid-leap)
    if (u._invis > 0){
      let revealed = false;             // DOTA-style dispel: an enemy hero, an enemy tower, or an enemy Sentry reveals it
      for (const o of entities){ if (!o.alive || o.owner===u.owner || o.owner===NEUTRAL) continue;
        if (o.isHero && dxz(o.mesh.position, u.mesh.position.x, u.mesh.position.z) < 12){ revealed=true; break; }
        if (o.kind==='building' && o.type==='tower' && o.dmg>0 && dxz(o.mesh.position, u.mesh.position.x, u.mesh.position.z) < 16){ revealed=true; break; } }
      if (!revealed) for (const w of state.wards){ if (w.owner!==u.owner && w.kind==='sentry' && Math.hypot(w.x-u.mesh.position.x, w.z-u.mesh.position.z) <= w.sight){ revealed=true; break; } }
      if (revealed) u._invis = 0;
      else if (Math.random()<dt*3) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1), '#8a8a98', 1, 1.6, 2); }
    else u._invis = 0; }
  if (u.isHero){
    if (u.maxMana) u.mana = Math.min(u.maxMana, (u.mana||0) + (u.manaRegen||0)*dt);   // mana regenerates over time
    if (u._recall) tickRecall(u, dt);                                                  // recall channel → teleport home
    if ((u.skillPts||0) > 0 && u !== playerHero() && !u._netOwner) autoAllocSkill(u);   // bots/enemies auto-spend; human-peer heroes (_netOwner) wait for the peer's skill relay
    if (u._aegis > 0){ u._aegis -= dt; if (Math.random() < dt*5) FX.burst(u.mesh.position.clone().setY(u.barH-0.5), '#ffd24a', 1, 0.6, 1.5); }   // Aegis glow while held
  }
  if (u._leap){ const L=u._leap; L.t+=dt; const k=Math.min(1, L.t/L.dur);   // LEAP STRIKE arc: dash to the target with a jump
    u.mesh.position.x = L.sx + (L.tx-L.sx)*k; u.mesh.position.z = L.sz + (L.tz-L.sz)*k;
    u.mesh.position.y = worldHeight(u.mesh.position.x, u.mesh.position.z) + Math.sin(k*Math.PI)*3.2 + (u.flyH||0);
    faceTo(u, L.tx, L.tz); u._moved = true;
    if (L.trail && Math.random()<dt*30) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+0.6), L.trail, 4, 1.4, 2);
    if (k>=1){ u.mesh.position.y = worldHeight(L.tx, L.tz) + (u.flyH||0); u._leap = null; if (L.onLand) L.onLand(); }   // slam on landing
    return;   // airborne: skip normal movement/combat this frame
  }
  if (u._pull){ const P=u._pull; P.t+=dt; const k=Math.min(1, P.t/P.dur);   // HARPOON reel-in: dragged toward the caster
    if (!P.hero.alive){ u._pull=null; }
    else { const hx=P.hero.mesh.position.x, hz=P.hero.mesh.position.z;
      const ang = Math.atan2(u.mesh.position.x-hx, u.mesh.position.z-hz);          // destination = a spot 2.4u from the hero, on the unit's side
      const ax=hx + Math.sin(ang)*2.4, az=hz + Math.cos(ang)*2.4;
      u.mesh.position.x += (ax-u.mesh.position.x)*Math.min(1,k); u.mesh.position.z += (az-u.mesh.position.z)*Math.min(1,k);
      u.mesh.position.y = worldHeight(u.mesh.position.x,u.mesh.position.z)+(u.flyH||0); u._moved=true;
      if (k>=1){ if (u.kind==='unit') u.stun=Math.max(u.stun||0, P.stun); if (P.dmg) dealDamage(u, P.dmg, P.hero, {spell:true});
        FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.2), P.color, 10, 2, 4); u._pull=null; } }
    return;   // being reeled in: skip normal logic
  }
  if (u._knock){ const K=u._knock; K.t+=dt; const f=Math.max(0,1-K.t/K.dur);   // knockback slide (decaying)
    u.mesh.position.x += K.vx*f*dt*6; u.mesh.position.z += K.vz*f*dt*6;
    if (!u.flying && state.obstacles.length) for (const o of state.obstacles){ const ox=u.mesh.position.x-o.x, oz=u.mesh.position.z-o.z, od=Math.hypot(ox,oz); if (od<o.r){ const nd=od>0.001?od:0.001; u.mesh.position.x=o.x+ox/nd*o.r; u.mesh.position.z=o.z+oz/nd*o.r; } }
    u.mesh.position.y = worldHeight(u.mesh.position.x,u.mesh.position.z)+(u.flyH||0); u._moved=true;
    if (K.t>=K.dur) u._knock=null;
  }
  if (u.isHero){ for (const k in u.cds) if (u.cds[k]>0) u.cds[k]=Math.max(0, u.cds[k]-dt);
    if (u.actives) for (const a of u.actives) if (a.cd>0) a.cd=Math.max(0, a.cd-dt);
    heroAutoCast(u); }
  if (u._invuln > 0){ u._invuln -= dt; if (Math.random()<dt*6) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.5), '#ffe07a', 2, 1.6, 2); }   // Glyph invuln shimmer
  if (u.slow){ u.slow.t-=dt; if (u.slow.t<=0) u.slow=null; }
  if (u.buffT){ u.buffT-=dt;
    if (u.buffHeal) u.hp = Math.min(u.maxHp, u.hp + u.buffHeal*dt);                              // Regeneration power rune (HoT)
    if (u.buffT<=0){ u.buffT=0; u.buffHaste=0; u.buffLifesteal=0; u.buffDmg=0; u.buffHeal=0; }   // Bloodthirst/Blink/rune buff expiry
    else if (Math.random()<dt*4) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.3), u.buffDmg?'#ff8a6a':(u.buffHeal?'#7fe0a0':'#ffd06a'), 2, 1.4, 1.6); }
  if (u.burn){ u.burn.t-=dt; dotHp(u, u.burn.dps*dt);        // fire DoT (Inferno / Fireball) — respects an absorb shield
    if (Math.random()<dt*8) FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1.1), '#ff6a1a', 2, 1.2, 2);
    if (u.hp<=0){ die(u, u.burn.by); return; } if (u.burn.t<=0) u.burn=null; }
  if (u.expire!==undefined){ u.expire-=dt; if (u.expire<=0){ FX.burst(u.mesh.position.clone().setY(u.mesh.position.y+1), '#9a86c8', 12, 2, 3); die(u, null); return; } }  // summoned beasts fade
  const RC = RACES[u.race];                                  // racial passive: Orc HP regeneration
  if (RC && RC.perk==='regen' && u.type!=='worker' && u.hp>0 && u.hp<u.maxHp) u.hp = Math.min(u.maxHp, u.hp + 2*dt);
  if (u.regen && u.hp>0 && u.hp<u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.regen*dt);   // artifact HP regen
  if (u.stun>0){ u.stun-=dt; return; }   // stunned: skip this frame
  // CLERIC: heal a wounded ally in range every cooldown; auto-follow when idle
  if (u.atk==='heal'){
    if (u.cool<=0){ const t=nearestWounded(u, u.range);
      if (t){ u.cool=u.atkCd; t.hp=Math.min(t.maxHp, t.hp+u.heal); faceTo(u, t.mesh.position.x, t.mesh.position.z);
        u._castClip='Spellcast_Raise'; swing(u);   // play the heal-cast pose (raised staff)
        FX.burst(t.mesh.position.clone().setY(t.mesh.position.y+1.2), '#5fe0a0', 6, 2, 3);
        if (u.owner===PLAYER) FX.floatText(t.mesh.position.clone().setY(t.mesh.position.y+2.2), '+'+u.heal, '#7fe0a0'); } }
    if (u.st==='idle'){ const w=nearestWounded(u, 34); if (w && d2(u,w) > u.range*0.85){ u.st='move'; u.tx=w.mesh.position.x; u.tz=w.mesh.position.z; } }
  }
  // NEUTRAL creep camp: aggro intruders near home, leash back when dragged too far
  if (u.owner===NEUTRAL && u.home){
    const dh = dxz(u.mesh.position, u.home.x, u.home.z);
    if (dh > (u.leash||20)){ u.target=null; u.st='move'; u.tx=u.home.x; u.tz=u.home.z; }
    else if (u.st==='guard' || u.st==='idle'){
      const t = nearestEnemy(u, u.aggro||15);
      if (t && dxz(t.mesh.position, u.home.x, u.home.z) < (u.leash||20)){ u.st='attack'; u.target=t; }
    }
  }
  // auto-acquire for owned combat units when idle / patrolling / attack-moving (clerics & neutral creeps excluded)
  // stance sets the acquisition reach: Hold only what's in weapon range, Defensive a tight bubble, Aggressive a wide sweep
  if (u.owner!==NEUTRAL && u.atk && u.atk!=='heal' && u.type!=='worker' && (u.st==='idle' || u.st==='patrol' || (u.st==='move' && u.attackMove))){
    const aggro = (u.stance==='hold'||u.stance==='brace') ? u.range+2 : u.stance==='defensive' ? 15 : 26;
    const t = nearestEnemy(u, aggro); if (t){ u.st='attack'; u.target=t; }
  }
  switch (u.st){
    case 'guard': break;   // neutral creep standing post (acquire handled above)
    case 'idle': if (u._swing>0) break; break;
    case 'move': if (stepTo(u, u.tx, u.tz, 0.4, dt)) advanceOrders(u); break;
    case 'amove': {
      const t = nearestEnemy(u, 22); if (t){ u.st='attack'; u.target=t; break; }
      if (stepTo(u, u.tx, u.tz, 0.4, dt)) advanceOrders(u); break;
    }
    case 'patrol': {
      const pt = u.patrol; if (!pt){ advanceOrders(u); break; }
      if (u.orders && u.orders.length){ u.patrol=null; advanceOrders(u); break; }   // a queued waypoint cancels the patrol
      const tx = pt.to==='b'?pt.bx:pt.ax, tz = pt.to==='b'?pt.bz:pt.az;
      if (stepTo(u, tx, tz, 0.6, dt)) pt.to = pt.to==='b'?'a':'b';   // reached an end → head back
      break;
    }
    case 'hold': { const t = nearestEnemy(u, u.range+6); if (t && d2(u,t)<=u.range+1){ u.target=t; if (u.cool<=0) attackTargetOf(u, dt); } break; }
    case 'repair': {
      const b=u.target;
      if (!b || !b.alive || b.owner!==u.owner || b.hp>=b.maxHp){ u.st='idle'; u.target=null; break; }
      const reach = Math.max(8, (b.barH||10)*0.5);
      if (d2(u,b) > reach){ stepTo(u, b.mesh.position.x, b.mesh.position.z, reach*0.85, dt); break; }
      faceTo(u, b.mesh.position.x, b.mesh.position.z); u.moving=false;
      const heal=46*dt, gc=heal*0.18, wc=heal*0.14;
      if (state.res[u.owner].gold>=gc && state.res[u.owner].wood>=wc){
        b.hp=Math.min(b.maxHp, b.hp+heal); state.res[u.owner].gold-=gc; state.res[u.owner].wood-=wc;
        if (Math.random()<dt*5) FX.burst(b.mesh.position.clone().setY(b.mesh.position.y+3), '#cdb27a', 2, 2.5, 3);
      } else { u.st='idle'; u.target=null; }
      break;
    }
    case 'attack': {
      if (!u.target || !u.target.alive){ const t=nearestEnemy(u, u.attackMove?22:30); if (t){ u.target=t; } else { advanceOrders(u, u.attackMove?'amove':'idle'); break; } }
      else if ((u.stance==='hold'||u.stance==='brace') && d2(u,u.target) > u.range+1){ u.target=null; u.attackMove=false; u.st='idle'; }   // Hold/Brace: stand fast, never pursue
      else if (u.stance==='defensive' && !u.patrol && u.guard && dxz(u.mesh.position,u.guard.x,u.guard.z) > 18){ u.target=null; u.attackMove=false; u.st='move'; u.tx=u.guard.x; u.tz=u.guard.z; }  // Defensive: leash back to post (patrolling units keep their route)
      else attackTargetOf(u, dt);
      break;
    }
    case 'toNode': {
      let n=u.node; if (!n||!n.alive){ n=nearestNode(u, u.carryType||'gold'); u.node=n; if (!n){ u.st='idle'; break; } }
      if (u.slot===undefined) u.slot=(u.id*2.39996)%6.2831;
      const gx=n.mesh.position.x+Math.cos(u.slot)*3.2, gz=n.mesh.position.z+Math.sin(u.slot)*3.2;
      if (Math.hypot(u.mesh.position.x-gx, u.mesh.position.z-gz) <= 1.3){ u.st='gather'; u.gtimer=GATHER.time; }
      else stepTo(u, gx, gz, 0, dt);
      break;
    }
    case 'gather': {
      const n=u.node; if (!n||!n.alive){ u.st='toNode'; break; }
      u.gtimer-=dt; if (Math.random()<dt*3) FX.burst(n.mesh.position.clone().setY(2), n.type==='gold'?'#f6c453':'#86c98e', 2, 2, 2);
      if (u.gtimer<=0){ const take=Math.min(GATHER.amount, n.amount); u.carry=take; u.carryType=n.type; n.amount-=take;
        if (n.amount<=0){ n.alive=false; scene.remove(n.mesh); if (u.owner===PLAYER) FX.floatText(n.mesh.position.clone().setY(3),'depleted','#9aa0a6'); }
        u.st='return'; }
      break;
    }
    case 'return': {
      const drop=nearestDrop(u); if (!drop){ u.st='idle'; break; }
      if (d2(u, drop) <= 9){
        const gain = Math.round(u.carry * ((RACES[u.race]&&RACES[u.race].perk==='economy' && u.carryType==='gold') ? 1.15 : 1));  // Human +15% gold
        state.res[u.owner][u.carryType==='gold'?'gold':'wood'] += gain;
        if (u.owner===PLAYER){ FX.floatText(drop.mesh.position.clone().setY(8), '+'+gain, u.carryType==='gold'?'#f6c453':'#86c98e'); sfx('coin'); }
        u.carry=0;
        let n=u.node; if (!n||!n.alive) n=nearestNode(u, u.carryType);
        if (n){ u.node=n; u.st='toNode'; } else u.st='idle';
      } else stepTo(u, drop.mesh.position.x, drop.mesh.position.z, 0, dt);
      break;
    }
  }
}

function updateBuilding(b, dt){
  // construct
  if (b.state==='building'){
    b.prog += dt/b.buildT; b.hp = Math.min(b.maxHp, b.maxHp*(0.1+0.9*b.prog));
    const s = Math.min(1, 0.4+0.6*b.prog); b.mesh.scale.setScalar(s);
    if (b.prog>=1){ b.state='done'; b.prog=1; b.mesh.scale.setScalar(1); recomputeFood(); if (b.owner===PLAYER){ sfx('done'); FX.floatText(b.mesh.position.clone().setY(b.barH), 'complete','#8fffae'); } }
    return;
  }
  damageStage(b, dt);   // cracks → smoke → fire as the structure is beaten down  (Shrine heal-aura now runs in applyHealAuras, one pass, out-of-combat only)
  // spin spire crystal, flicker tower
  if (b.mesh.userData.spin) b.mesh.userData.spin.rotation.y += dt*1.2;
  // keep tier upgrade
  if (b.upgrading){ b.upgrading.timer-=dt;
    if (b.upgrading.timer<=0){ b.tier=b.upgrading.to; b.upgrading=null; b.mesh.scale.setScalar(1+0.06*(b.tier-1));
      if (b.owner===PLAYER){ sfx('done'); FX.floatText(b.mesh.position.clone().setY(b.barH), b.tier===2?'FORTRESS':'CASTLE','#9fd0ff'); }
      FX.burst(b.mesh.position.clone().setY(b.mesh.position.y+9), '#9fd0ff', 24, 5, 5); } }
  // forge / spire research
  if (b.research){ b.research.timer-=dt;
    if (b.research.timer<=0){ const r=b.research; b.research=null; state.upg[b.owner][r.kind]=r.lvl;
      if (r.kind==='weapon') applyWeaponUpgrade(b.owner);
      if (r.kind==='arcane') applyArcaneUpgrade(b.owner);
      if (r.kind==='divine') applyDivineUpgrade(b.owner);
      const LBL = { weapon:'Weapon', armor:'Armor', edge:'Edge', arcane:'Arcane', divine:'Divine' };
      if (b.owner===PLAYER){ sfx('done'); FX.floatText(b.mesh.position.clone().setY(b.barH), LBL[r.kind]+' +'+r.lvl, '#9fd0ff'); } } }
  // generic building upgrade timer (Barracks/Farm/Wall/Gate)
  if (b.up2){ b.up2.timer-=dt;
    if (b.up2.timer<=0){ const u=(BUILDING_UP[b.type]||[]).find(x=>x.key===b.up2.key); b.up2=null; applyBuildingUpgrade(b, u); } }
  // production
  if (b.queue.length){
    b.ptimer += dt; const cur=b.queue[0]; const need=UNIT[cur].build;
    if (b.ptimer>=need){ b.ptimer=0; b.queue.shift();
      const ex=exitPoint(b); const u=spawnUnit(cur, b.owner, ex.x, ex.z, cur==='hero'?b.heroClass:undefined); linkPick(u);
      if (b.rally){ if (cur==='worker'){ const nd=nearestNode(u,'gold'); if (nd) assignGather(u,nd); else cmdMove([u], b.rally.x, b.rally.z); } else cmdMove([u], b.rally.x, b.rally.z); }
      else if (cur==='worker'){ const nd=nearestNode(u,'gold'); if (nd) assignGather(u,nd); }
      recomputeFood();
    }
  }
  // tower auto-attack (branch behaviours)
  if (b.dmg>0 && b.state==='done' && b.cool<=0){
    const t = towerTarget(b);
    if (t){
      b.cool = b.atkCd * ((state.tdOvercharge>0 && b.owner===PLAYER) ? (state.tdOverMul||0.4) : 1);   // Overcharge power: faster reload

      const fdmg = (b.dmg + (b.garrison ? b.garrison.length : 0) * GARRISON_DMG) * (1 + towerAmp(b));   // garrison + nearby Beacon amplifier
      const from=b.mesh.position.clone().setY(b.mesh.position.y+11);
      const to=t.mesh.position.clone().setY(t.mesh.position.y+1.2);
      const col=b.tcolor||'#ffe6a0';
      if (b.proj==='siege'){
        FX.projectile(from, to, { kind:'rock', color:col, speed:32, arc:7, onHit:()=>{ FX.burst(to,col,14,b.splash,3);
          for (const o of entities){ if (o.alive && o.owner!==b.owner && o.kind!=='node' && dxz(o.mesh.position,t.mesh.position.x,t.mesh.position.z)<=b.splash) dealDamage(o, fdmg, b); } sfx('boom'); } });
      } else if (b.proj==='chain'){
        const hit=[t]; let cur=t, dmg=fdmg;
        for (let i=0;i<(b.chain||1);i++){ const nx=hit.length<b.chain ? nearestEnemyExcept(cur, 9, hit, b) : null;
          const a=cur.mesh.position.clone().setY(cur.mesh.position.y+1.4); const c=(nx||cur).mesh.position.clone().setY((nx||cur).mesh.position.y+1.4);
          FX.projectile(i===0?from:a, i===0?to:c, { kind:'bolt', color:col, speed:120, onHit:()=>{} });
          if (cur.alive) dealDamage(cur, dmg, b); if (!nx) break; hit.push(nx); cur=nx; dmg*=0.8; }
        sfx('zap');
      } else if (b.proj==='flame'){
        FX.projectile(from, to, { kind:'bolt', color:col, speed:30, onHit:()=>{ if (t.alive){ dealDamage(t, fdmg, b); applyBurn(t, b.burn, b); } FX.burst(to,col,8,2.5,2); } });
      } else if (b.proj==='frost'){      // chilling shard: light damage + a slow that gets stronger with tower level
        FX.projectile(from, to, { kind:'bolt', color:col, speed:55, onHit:()=>{ if (t.alive){ dealDamage(t, fdmg, b);
          if (t.kind==='unit'){ const m=b.slow||0.6; if (!t.slow || t.slow.mul>m) t.slow = { mul:m, t:b.slowT||2 }; else t.slow.t = Math.max(t.slow.t, b.slowT||2); } }
          FX.burst(to,col,9,2,3); } });
      } else {
        FX.projectile(from, to, { kind:'arrow', color:col, speed:65, onHit:()=>{ if (t.alive) dealDamage(t, fdmg, b); } });
      }
    }
  }
}
function nearestEnemyExcept(e, r, exclude, origAttacker){ let best=null,bd=r; const air=canHitAir(origAttacker||e); for (const o of entities){ if(!o.alive||o.owner===e.owner||o.kind==='node'||o.isShop||o.inTower||o._invis>0||exclude.includes(o))continue; if(o.flying&&!air)continue; const d=d2(e,o); if(d<bd){bd=d;best=o;} } return best; }
// tower target priority: which enemy in range a tower fires at. 'near' = closest (default),
// 'first' = furthest along the road (TD: highest waypoint → closest to Core), 'last' = least progress,
// 'strong' = highest current HP (focus the tank). Non-TD enemies have no _tdWp, so first/last degrade to nearest.
export const TARGET_MODES = ['near','first','last','strong'];
export const TARGET_LABEL = { near:'Closest', first:'First', last:'Last', strong:'Strongest' };
export function towerTarget(b){
  const mode = b.targetMode || 'near'; const air = canHitAir(b); const r = b.range;
  let best=null, bestKey=Infinity;
  for (const o of entities){
    if (!o.alive || o.owner===b.owner || o.kind==='node' || o.isShop || o.inTower || o._invis>0) continue;
    if (o.flying && !air) continue;
    const d = d2(b,o); if (d > r) continue;
    let key;
    if (mode==='strong')     key = -(o.hp||0);                      // highest HP first
    else if (mode==='first') key = -((o._tdWp||0)*1e6) + d;         // furthest along, tiebreak nearest
    else if (mode==='last')  key =  ((o._tdWp||0)*1e6) + d;         // least progress, tiebreak nearest
    else                     key = d;                               // nearest
    if (key < bestKey){ bestKey=key; best=o; }
  }
  return best;
}
export function cycleTowerTarget(b){
  if (!b || b.type!=='tower') return null;
  const i = TARGET_MODES.indexOf(b.targetMode||'near');
  b.targetMode = TARGET_MODES[(i+1) % TARGET_MODES.length];
  return b.targetMode;
}
function applyBurn(t, dps, src){ t._burn={ dps, t:3, src }; }

export const helpers = { d2, dxz };
