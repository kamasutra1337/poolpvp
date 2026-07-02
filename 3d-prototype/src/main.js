// main.js — wires the modules, builds the two bases + map, runs the game loop.
import { THREE, scene, camera, cam, updateCamera, renderer, renderFrame, buildDecoration, focusOn, MAP, worldHeight, sun,
  fogClearVisible, fogReveal, fogIsVisible, fogIsExplored, fogCommit, tickCamShake, setWeather, getWeather, getWaterMood, setTimeOfDay, getTimeOfDay } from './engine.js';
import * as S from './sim.js';
import { PLAYER, ENEMY, NEUTRAL, UNIT, BUILDING, HERO_CLASSES, HERO_PICKS, HERO_ABILITIES, ABILITIES, ULTIMATES, ULTIMATE_PICKS, DIFFICULTY, DIFF_PICKS, TALENTS, RACES, RACE_PICKS, ITEMS, RECIPE_ITEMS, GAME_MODES, ECON } from './data.js';
import { skillIconURL, heroIconURL } from './icons.js';
import { getProfile, recordMatch, getAchievements, ACHIEVEMENTS } from './profile.js';
import { initMobile, updateMobileDrive, setMobilePlaying, setPingHandler } from './mobile.js';
import * as net from './net.js';
import * as account from './account.js';
import * as netsync from './netsync.js';
import * as hudx from './hudx.js';
import { updateAI, resetAI } from './ai.js';
import { updateCameraControls, controls, clearSel, selection, selectEntity, selectAllArmy, updateTargetLock, setCamFollow } from './controls.js';
import { updateTop, updateCard, drawMini, checkOverlay, checkAlert, jumpToAlert, renderAnnounce, applyServerMMR } from './hud.js';
import { makeRallyFlag, makeStatue } from './models.js';
import { t, getLang, toggleLang, setLang } from './i18n.js';
import { updateFx, updateHealthBars, burst as fxBurst, shockwave as fxShock, floatText as fxFloat } from './fx.js';
import { startAudio, startAmbient, startMusic, setMusicIntensity, toggleMute, isMuted, sfx, getVolume, setVolume } from './audio.js';
import { loadAssets, animateCharacters, randTree, randRock } from './assets.js';
import { CAMPAIGN, CHAPTERS, chapterMissions, missionPosition, campaignProgress, markMissionComplete, isMissionUnlocked, objectivesHTML, campaignCarryGold, setCampaignCarry, campaignHeroSnap, setCampaignHeroSnap } from './campaign.js';

controls.onSelect = updateCard;

// load real 3D character models before building the world (units use them)
try { await loadAssets(); } catch (e) { console.error('asset load failed, using primitives', e); }

// ---------------- world ----------------
const PB = { x:-100, z:100 }, EB = { x:100, z:-100 };

buildDecoration([
  { x:PB.x, z:PB.z, r:42 }, { x:EB.x, z:EB.z, r:38 },
  { x:0, z:0, r:14 }, { x:-35, z:35, r:10 }, { x:35, z:-35, r:10 },
  { x:85, z:-70, r:20 }, { x:-95, z:75, r:18 }, { x:20, z:30, r:12 },
], (x, z, seed, isRock) => {
  const m = isRock ? randRock(seed) : randTree(seed);
  if (m){ m.position.set(x, worldHeight(x,z), z); m.rotation.y = (seed%628)/100; scene.add(m); }
});

// ---------------- Skirmish maps: pick a size + feature mix (RTS mode) ----------------
// Each map is a hand-authored def. 'valley' reproduces the original layout exactly so the
// headless ?test harness (which never changes the map) keeps seeing the same world.
const SKIRMISH_MAPS = {
  valley: { key:'valley', name:'Riftvalley', size:'Medium',
    desc:'Balanced 1v1 — full feature set: 5 camps + Behemoth + Stone Golem, 3 obelisks, 2 merc camps, 2 super mines',
    pb:{x:-100,z:100}, eb:{x:100,z:-100},
    nodes:[['gold',0,0],['wood',10,-8],['wood',-10,8],['gold',-35,35],['gold',35,-35]],
    camps:[['creep',-35,35,3],['creep',35,-35,3],['creep',0,-7,2],['boss',0,7,1],['golem',60,60,2]],
    merchants:[[52,52],[-52,-52]], obelisks:[['war',0,-42],['gold',42,18],['sight',-42,-18]],
    mercCamps:[[48,-48],[-48,48]], superMines:[[40,-60],[-40,60]] },
  duel: { key:'duel', name:'Clash Hollow', size:'Small',
    desc:'Tight rush map — close bases, one central Behemoth, a single super mine. Fast & bloody',
    pb:{x:-66,z:66}, eb:{x:66,z:-66},
    nodes:[['gold',0,0],['wood',12,-12],['wood',-12,12]],
    camps:[['creep',-24,24,2],['creep',24,-24,2],['boss',0,0,1],['golem',40,40,1]],
    merchants:[[34,34],[-34,-34]], obelisks:[['war',0,-30],['gold',30,12]],
    mercCamps:[], superMines:[[0,44]] },
  frontier: { key:'frontier', name:'Wild Frontier', size:'Large',
    desc:'Sprawling map — far bases, rich edge expansions, TWIN Behemoths, double merc camps & obelisks',
    pb:{x:-135,z:135}, eb:{x:135,z:-135},
    nodes:[['gold',0,0],['wood',14,-10],['wood',-14,10],['gold',-52,52],['gold',52,-52],['gold',-95,5],['gold',95,-5],['wood',5,-95],['wood',-5,95]],
    camps:[['creep',-52,52,3],['creep',52,-52,3],['creep',-95,5,3],['creep',95,-5,3],['creep',0,-22,2],['boss',-24,24,1],['boss',24,-24,1],['golem',80,80,2],['golem',-80,-80,2]],
    merchants:[[66,66],[-66,-66],[0,0]], obelisks:[['war',0,-58],['gold',58,26],['sight',-58,-26],['gold',-26,58],['war',26,-58]],
    mercCamps:[[72,-72],[-72,72],[104,40],[-104,-40]], superMines:[[58,-84],[-58,84]] },
  goldrush: { key:'goldrush', name:'Goldrush Basin', size:'Medium',
    desc:'Economy map — extra gold expansions reward map control & macro; lighter on combat objectives',
    pb:{x:-105,z:105}, eb:{x:105,z:-105},
    nodes:[['gold',0,0],['wood',11,-9],['wood',-11,9],['gold',-40,40],['gold',40,-40],['gold',-80,24],['gold',80,-24],['gold',24,80],['gold',-24,-80]],
    camps:[['creep',-40,40,3],['creep',40,-40,3],['creep',0,-20,2],['boss',0,16,1],['golem',64,64,2]],
    merchants:[[56,56],[-56,-56]], obelisks:[['war',0,-44],['gold',44,18],['sight',-44,-18]],
    mercCamps:[[50,-50],[-50,50]], superMines:[[64,-64],[-64,64]] },
  ironpass: { key:'ironpass', name:'Ironpass', size:'Medium',
    desc:'Combat-focused — close bases, a central Behemoth guarding TWIN War Obelisks; few mines, all about the fight',
    pb:{x:-84,z:84}, eb:{x:84,z:-84},
    nodes:[['gold',0,20],['gold',0,-20],['wood',16,-6],['wood',-16,6]],
    camps:[['creep',-30,30,3],['creep',30,-30,3],['boss',0,0,1],['golem',48,48,1]],
    merchants:[[44,44],[-44,-44]], obelisks:[['war',0,-28],['war',0,28],['sight',28,-28]],
    mercCamps:[[40,-40],[-40,40]], superMines:[] },
};
let chosenSkirmishMap = 'valley', _builtSkirmishMap = null;
let chosenWeather = 'clear';   // skirmish weather pick (campaign weather is per-mission; TD/MOBA stay clear)
const WEATHER_OPTS = [ { k:'clear', icon:'☀', label:'Clear' }, { k:'rain', icon:'🌧', label:'Rain' }, { k:'snow', icon:'❄', label:'Snow' }, { k:'overcast', icon:'🌫', label:'Overcast' } ];
let chosenTOD = 'day';   // skirmish time-of-day pick (campaign is per-mission; TD/MOBA stay day)
const TOD_OPTS = [ { k:'day', icon:'🌞', label:'Day' }, { k:'dawn', icon:'🌅', label:'Dawn' }, { k:'dusk', icon:'🌇', label:'Dusk' }, { k:'night', icon:'🌙', label:'Night' } ];
function buildSkirmishBase(o, B, mirror){
  const m = mirror ? -1 : 1;
  S.spawnBuilding('keep', o, B.x, B.z, true);
  S.spawnBuilding('barracks', o, B.x + 18*m, B.z + 4*m, true);
  S.spawnBuilding('tower', o, B.x + 22*m, B.z - 12*m, true);
  S.spawnBuilding('tower', o, B.x - 12*m, B.z + 12*m, true);
  S.spawnBuilding('spire', o, B.x - 8*m, B.z - 16*m, true);
  S.spawnBuilding('farm', o, B.x + 6*m, B.z + 16*m, true);
  S.spawnBuilding('forge', o, B.x + 16*m, B.z + 14*m, true);
  S.spawnNode('gold', B.x + 14*m, B.z + 10*m);
  S.spawnNode('wood', B.x - 6*m, B.z + 18*m);
  S.spawnNode('wood', B.x - 14*m, B.z + 12*m);
  for (let i=0;i<5;i++){ const u = S.spawnUnit('worker', o, B.x + (i*2.2)*m, B.z + 2*m);
    S.assignGather(u, S.nearestNode(u, i<3?'gold':'wood')); }
  S.spawnUnit('soldier', o, B.x + 6*m, B.z - 2*m);
  S.spawnUnit('soldier', o, B.x + 8*m, B.z - 4*m);
  S.spawnUnit(o===PLAYER?'knight':'archer', o, B.x + 4*m, B.z - 6*m);
  // the enemy auto-recruits a hero class on its first train tick (see ai.js)
}
function buildSkirmishMap(def){
  buildSkirmishBase(PLAYER, def.pb, false);
  buildSkirmishBase(ENEMY, def.eb, true);
  for (const [tp,x,z] of (def.nodes||[])) S.spawnNode(tp, x, z);               // neutral contested nodes
  for (const [k,x,z,n] of (def.camps||[])) S.registerCamp(k, x, z, n);          // monster camps + Behemoth boss(es)
  for (const [x,z] of (def.merchants||[])) S.spawnBuilding('merchant', NEUTRAL, x, z, true);
  for (const [k,x,z] of (def.obelisks||[])) S.spawnObelisk(k, x, z);            // capturable Arcane Obelisks
  for (const [x,z] of (def.mercCamps||[])) S.spawnMercCamp(x, z);               // mercenary camps
  for (const [x,z] of (def.superMines||[])) S.spawnNode('gold', x, z, true);    // 4× super gold mines
  for (const [sx,sz] of [[22,22],[-22,-22]]){ const st = makeStatue((sx*7+sz)|0);   // ancient warrior statues flanking the central field (pure scenery)
    st.position.set(sx, worldHeight(sx,sz), sz); st.rotation.y = Math.atan2(-sx,-sz); st.scale.setScalar(1.1); scene.add(st); }
  S.recomputeFood();
  focusOn(def.pb.x, def.pb.z);
  _builtSkirmishMap = def.key;
}
buildSkirmishMap(SKIRMISH_MAPS.valley);   // default world (also what the headless ?test harness uses)

// ---------------- MOBA mode (Rift Clash): hero-only lane push ----------------
const ANCIENT = { [PLAYER]:{ x:PB.x, z:PB.z }, [ENEMY]:{ x:EB.x, z:EB.z } };
let MOBA_LANES = null, mobaWaveT = 0, _creepSeq = 0, mobaRuneT = 40;   // _creepSeq = stable per-creep network id (host assigns; peers match ghosts by it)
// game modes: 5v5 (full map), 3v3 (compact, 12-min limit), and 1v1 Arena (tiny map, no towers/creeps, first to 8 kills)
let mobaTeam = 5, _mobaWaveEvery = 26, _mobaFirst = 6, _mobaTimeLimit = 0, mobaArena = false, _mobaWinKills = 0;
const MOBA_LAYOUT = { 5:{ scale:1.0, wave:26, first:6, limit:0 }, 3:{ scale:0.6, wave:18, first:5, limit:720 } };
const ARENA_WIN_KILLS = 8;
// 1v1 Arena: a tiny duel pit — two indestructible respawn fountains + a central shop. NO towers, lanes, creeps or jungle.
function buildArenaMap(){
  const s = 0.34;                                              // very compact map
  ANCIENT[PLAYER].x = PB.x*s; ANCIENT[PLAYER].z = PB.z*s;
  ANCIENT[ENEMY].x  = EB.x*s; ANCIENT[ENEMY].z  = EB.z*s;
  _mobaWaveEvery = 1e9; _mobaFirst = 1e9; _mobaTimeLimit = 0; _mobaWinKills = ARENA_WIN_KILLS;   // no creep waves / no clock; win on kills
  const A = ANCIENT[PLAYER], B = ANCIENT[ENEMY];
  const kp = S.spawnBuilding('keep', PLAYER, A.x, A.z, true), ke = S.spawnBuilding('keep', ENEMY, B.x, B.z, true);
  for (const k of [kp,ke]) if (k){ k.maxHp = k.hp = 1e9; }       // fountains are indestructible respawn points
  S.spawnBuilding('merchant', NEUTRAL, 0, 0, true);            // one central shop so both duelists can buy items
  MOBA_LANES = null; S.state.obstacles.length = 0;
  S.recomputeFood();
}
// arena scoreboard: each side's score = the OTHER hero's total deaths (carried across respawns)
function arenaScore(){
  const deaths = owner => { let d=0;
    for (const u of S.units()) if (u.isHero && u.owner===owner) d+=(u.deaths||0);
    for (const r of S.state.respawns) if (r.owner===owner && r.snap) d+=(r.snap.deaths||0);
    return d; };
  return { p: deaths(ENEMY), e: deaths(PLAYER) };               // your wins = enemy deaths, and vice-versa
}
// place the Ancients for the chosen team size (3v3 pulls them in for a compact map) and arm the pacing/timer; returns the map scale
function applyMobaLayout(team){
  const L = MOBA_LAYOUT[team] || MOBA_LAYOUT[5], s = L.scale;
  ANCIENT[PLAYER].x = PB.x*s; ANCIENT[PLAYER].z = PB.z*s;
  ANCIENT[ENEMY].x  = EB.x*s; ANCIENT[ENEMY].z  = EB.z*s;
  _mobaWaveEvery = L.wave; _mobaFirst = L.first; _mobaTimeLimit = L.limit;
  return s;
}
// match clock display (MM:SS); ↓ when 3v3's limit runs out, the match is decided on points (towers razed → kills → Ancient HP)
function fmtClock(s){ s=Math.max(0,Math.floor(s)); const m=(s/60)|0, ss=s%60; return m+':'+(ss<10?'0':'')+ss; }
function updateMatchClock(){
  const el = document.getElementById('match-clock'); if (!el) return;
  if (S.state.mode!=='moba' || S.state.status!=='play'){ if (el.style.display!=='none') el.style.display='none'; return; }
  el.style.display='block';
  if (mobaArena){ const sc=arenaScore(); el.textContent=`⚔ ${sc.p} : ${sc.e} · до ${_mobaWinKills}`;
    el.classList.toggle('urgent', sc.p>=_mobaWinKills-1 || sc.e>=_mobaWinKills-1); return; }
  if (_mobaTimeLimit>0){ const rem=Math.max(0,_mobaTimeLimit-S.state.time); el.textContent='⏱ '+fmtClock(rem); el.classList.toggle('urgent', rem<=60); }
  else { el.textContent='⏱ '+fmtClock(S.state.time); el.classList.remove('urgent'); }
}
function resolveMobaByPoints(){
  const tw = o => S.buildings().filter(b=>b.owner===o && b.type==='tower' && b.alive).length;
  const kills = o => S.units().filter(u=>u.isHero && u.owner===o).reduce((s,u)=>s+(u.kills||0),0);
  const ancientHp = o => { const k=S.buildings().find(b=>b.owner===o && b.type==='keep' && b.alive); return k?k.hp:0; };
  const pT=tw(PLAYER), eT=tw(ENEMY), pK=kills(PLAYER), eK=kills(ENEMY);
  let playerWins;
  if (eT!==pT) playerWins = eT < pT;                 // your team razed MORE of the enemy's towers
  else if (pK!==eK) playerWins = pK > eK;            // tiebreak: more hero kills
  else playerWins = ancientHp(ENEMY) <= ancientHp(PLAYER);   // final tiebreak: enemy Ancient closer to death
  S.state.status = playerWins ? 'won' : 'lost';
  S.state.announce = { text:(playerWins?'⏱ ВРЕМЯ ВЫШЛО — ПОБЕДА ПО ОЧКАМ':'⏱ ВРЕМЯ ВЫШЛО — ПОРАЖЕНИЕ ПО ОЧКАМ'),
    color:(playerWins?'#7fe0a0':'#ff6a6a'), owner:(S.state.myOwner!=null?S.state.myOwner:PLAYER), age:0 };
}
// sample a point at fraction f (0..1) along a polyline of {x,z} waypoints
function alongPath(pts, f){
  const segs=[]; let tot=0; for (let i=1;i<pts.length;i++){ const L=Math.hypot(pts[i].x-pts[i-1].x, pts[i].z-pts[i-1].z); segs.push(L); tot+=L; }
  let d=f*tot; for (let i=0;i<segs.length;i++){ if (d<=segs[i] || i===segs.length-1){ const t=segs[i]?d/segs[i]:0; return { x:pts[i].x+(pts[i+1].x-pts[i].x)*t, z:pts[i].z+(pts[i+1].z-pts[i].z)*t }; } d-=segs[i]; }
  return pts[pts.length-1];
}
function buildMobaMap(scale=1){
  const A = ANCIENT[PLAYER], B = ANCIENT[ENEMY];                // A = bottom-left (Radiant), B = top-right (Dire)
  S.spawnBuilding('keep', PLAYER, A.x, A.z, true);
  S.spawnBuilding('keep', ENEMY, B.x, B.z, true);
  S.spawnBuilding('spire', PLAYER, A.x-14, A.z+14, true);       // fountain spire behind each Ancient
  S.spawnBuilding('spire', ENEMY, B.x+14, B.z-14, true);
  S.spawnBuilding('merchant', NEUTRAL, A.x+22, A.z+22, true);   // shop by each fountain
  S.spawnBuilding('merchant', NEUTRAL, B.x-22, B.z-22, true);

  // DOTA-style lanes: MID diagonal + TOP/BOT edge lanes that wrap opposite corners
  const TL = { x:-124*scale, z:-124*scale }, BR = { x:124*scale, z:124*scale };
  const lanePaths = {
    top: [A, { x:A.x-6, z:0 }, TL, { x:0, z:B.z-6 }, B],        // up the left edge, then across the top
    mid: [A, { x:0, z:0 }, B],                                  // straight diagonal
    bot: [A, { x:0, z:A.z+6 }, BR, { x:B.x+6, z:0 }, B],        // across the bottom, then up the right edge
  };
  const BRANCH = { top:'tesla', mid:'cannon', bot:'flame' };
  MOBA_LANES = []; _creepSeq = 0; mobaRuneT = 40;   // fresh creep-id space + first rune timer per match
  for (const key of ['top','mid','bot']){ const path = lanePaths[key], br = BRANCH[key];
    for (const f of [0.2,0.33,0.45]){ const p=alongPath(path,f); S.setTowerTier(S.spawnBuilding('tower', PLAYER, p.x, p.z, true), br, 5); }   // 3 L5 towers / side
    for (const f of [0.8,0.67,0.55]){ const p=alongPath(path,f); S.setTowerTier(S.spawnBuilding('tower', ENEMY,  p.x, p.z, true), br, 5); }
    MOBA_LANES.push([0.08,0.24,0.4,0.56,0.72,0.9].map(f=>alongPath(path,f)));
  }
  // 4 LEVEL-5 guard towers ringing each Ancient so the keep isn't easy to crack
  const RING = [[16,0],[-16,0],[0,16],[0,-16]];
  for (const [dx,dz] of RING){ S.setTowerTier(S.spawnBuilding('tower', PLAYER, A.x+dx, A.z+dz, true), 'cannon', 5);
                               S.setTowerTier(S.spawnBuilding('tower', ENEMY,  B.x+dx, B.z+dz, true), 'cannon', 5); }

  // impassable jungle ridges between the lanes — chains of rock/mountain clusters you must walk around
  S.state.obstacles.length = 0;
  const ux=(B.x-A.x), uz=(B.z-A.z), ul=Math.hypot(ux,uz), nx=ux/ul, nz=uz/ul, px=-nz, pz=nx;   // mid dir + perpendicular
  for (const side of [1,-1]) for (const f of [0.28,0.4,0.52,0.64,0.76]) for (const off of [34*scale,54*scale]){
    const mx=A.x+nx*ul*f+px*off*side, mz=A.z+nz*ul*f+pz*off*side;
    S.state.obstacles.push({ x:mx, z:mz, r:15*Math.max(0.8,scale) });
    for (let k=0;k<3;k++){ const a=k/3*6.283; const m=randRock(((f*97+off+k+side*7)|0)); if (m){ m.position.set(mx+Math.cos(a)*5, worldHeight(mx,mz), mz+Math.sin(a)*5); m.scale.multiplyScalar(2.4+Math.random()*1.2); m.rotation.y=a; scene.add(m); } }
  }

  S.registerCamp('creep', px*72*scale, pz*72*scale, 3); S.registerCamp('creep', -px*72*scale, -pz*72*scale, 3);   // jungle camps in the outer pockets
  S.registerCamp('boss', px*22*scale, pz*22*scale, 1);                                       // off-lane boss (Roshan-like)
  // RIFT CONDUITS — capturable lane objectives (reuse the Obelisk capture system): hold them for team buffs.
  // Placed in verified-clear jungle (outside the impassable ridge ring + clear of towers) so a unit can stand on the centre.
  S.spawnObelisk('war',  -px*88*scale, -pz*88*scale);          // SW jungle pocket → +15% team damage while held
  S.spawnObelisk('gold',  px*88*scale,  pz*88*scale);          // NE jungle pocket → gold trickle
  S.spawnObelisk('sight', px*22*scale - nx*ul*0.16, pz*22*scale - nz*ul*0.16);   // central river clearing → vision
  S.recomputeFood();
}
function spawnLaneWave(team){
  if (!MOBA_LANES) return;
  const target = ANCIENT[team===PLAYER?ENEMY:PLAYER];
  const mega = (S.state.megaCreep && S.state.megaCreep[team]) || 0;   // buff stacks from razed enemy towers
  const empower = u => { if (!u) return u; u.isCreep=true; u._cid=++_creepSeq;
    if (mega){ const hpM=1+ECON.megaStep*mega, dM=1+ECON.megaStep*0.9*mega; u.maxHp=Math.round(u.maxHp*hpM); u.hp=u.maxHp; u.dmg=Math.round(u.dmg*dM); u.mesh.scale.multiplyScalar(1+0.06*mega); u._baseScale=u.mesh.scale.x; }
    return u; };
  for (const lane of MOBA_LANES){
    const path = team===PLAYER ? lane : lane.slice().reverse();
    const s = path[0], squad = [];
    for (let i=0;i<3;i++){ const u=empower(S.spawnUnit('soldier', team, s.x+(i-1)*2.2, s.z, undefined)); if (u) squad.push(u); }
    const a=empower(S.spawnUnit('archer', team, s.x, s.z-2.5, undefined)); if (a) squad.push(a);
    path.forEach((wp,i)=> S.cmdMove(squad, wp.x, wp.z, true, i>0));   // march the lane (queued waypoints), then assault the enemy Ancient
    S.cmdMove(squad, target.x, target.z, true, true);
  }
}
let autoPlay = false, _resultSent = false;
export function toggleAutoPlay(){ autoPlay = !autoPlay; return autoPlay; }
export function isAutoPlay(){ return autoPlay; }
const ITEM_POOL = ['warblade','aegis','swiftboots','riftglaive','platemail','powercrystal','warcrown'];
// cast the first ready, ranked kit ability whose kind matches (one per think-tick, never spammy)
function botCast(h, tx, tz, kinds){
  for (const id of (h.abilities||[])){ const ab = ABILITIES[id]; if (!ab) continue;
    if ((h.cds[id]||0) > 0 || S.abilityRank(h, id) < 1) continue;
    if (kinds.includes(ab.kind)){ S.castAbility(h, id, tx, tz); return true; }
  }
  return false;
}
// bots build role-appropriate FULL items: pick a goal recipe, buy its components in order, then combine
const BUILD_GOALS = { carry:['tempestblade','bloodreaver','phantomstep','juggernaut'], mage:['archmagestaff','soulharvest','stormcaller'], tank:['sentinelplate','juggerheart','warlordheart'] };
function heroBuildClass(h){ const r = HERO_CLASSES[h.heroClass]||{};
  if (r.atk==='melee' && (r.armor==='heavy' || r.role==='Tank')) return 'tank';
  if (r.atkType==='magic') return 'mage';
  return 'carry'; }
function botShop(h){
  for (const k of RECIPE_ITEMS){ const rs = S.recipeStatus(h, k); if (rs && rs.owned && rs.afford){ if (S.buyItem(h, k)) return; } }   // combine a recipe if we can
  if (!(h.actives||[]).some(x=>x.key==='observerward') && S.state.res[h.owner].gold > 220 && Math.random()<0.3){ S.buyActive(h, 'observerward'); return; }   // stock a ward
  if (!(h.actives||[]).some(x=>x.key==='fortify') && S.state.res[h.owner].gold > 720 && Math.random()<0.15){ S.buyActive(h, 'fortify'); return; }   // a Glyph to defend a push
  if (!(h.actives||[]).some(x=>x.key==='smoke') && S.state.res[h.owner].gold > 280 && Math.random()<0.12){ S.buyActive(h, 'smoke'); return; }   // Smoke to gank
  if ((h.items||[]).length >= 6) return;
  const goals = BUILD_GOALS[heroBuildClass(h)];                                        // pursue a build path
  if (!h._buildGoal || !goals.includes(h._buildGoal) || (h.items||[]).includes(h._buildGoal)) h._buildGoal = goals[(Math.random()*goals.length)|0];
  const goal = ITEMS[h._buildGoal];
  if (goal && goal.recipe){
    for (const c of goal.recipe.from){ if (!(h.items||[]).includes(c)){
      const ci = ITEMS[c]; if (ci && S.state.res[h.owner].gold >= (ci.cost||1e9)){ if (S.buyItem(h, c)) return; } else return; } }   // save up for the next component
  }
  if (S.state.res[h.owner].gold > 340) S.buyItem(h, ITEM_POOL[(Math.random()*ITEM_POOL.length)|0]);   // fallback filler
}
const OFFENSIVE = ['damage','dash','blink','slow','storm','knockback','chain','hook'];
// smarter bot brain (DOTA/ML-style): retreat when low, support heals, focus low-HP heroes, last-hit creeps, back off when outnumbered
function driveBotHero(h, dt){
  h._botT = (h._botT||0) - dt; if (h._botT > 0) return;
  h._botT = 0.32 * ((S.state.diff && S.state.diff.botReactMul) || 1);   // harder difficulty → faster reactions / sharper micro
  const own = ANCIENT[h.owner], foe = ANCIENT[h.owner===PLAYER?ENEMY:PLAYER];
  if (h.hp < h.maxHp*0.30 && !h._leap){
    const ch=(h.actives||[]).find(x=>x.key==='cheese'&&(x.charges||0)>0);
    if (ch) S.useActive(h, 'cheese');                                       // eat the Cheese (full heal) instead of dying — keep fighting
    else { S.cmdMove([h], own.x, own.z, false); return; }                   // no Cheese → retreat to the fountain to heal
  }
  { const sm=(h.actives||[]).find(x=>x.key==='smoke'&&(x.charges||0)>0); if (sm && !(h._invis>0) && h.hp>h.maxHp*0.55 && Math.random()<0.02) S.useActive(h,'smoke'); }   // occasionally smoke up to gank
  { const fy=(h.actives||[]).find(x=>x.key==='fortify'&&(x.cd||0)<=0);      // defend: Glyph the buildings if an enemy is on our Ancient
    if (fy){ for (const o of S.entities){ if (o.alive && o.kind==='unit' && o.owner!==h.owner && o.owner!==NEUTRAL && Math.hypot(o.mesh.position.x-own.x,o.mesh.position.z-own.z)<24){ S.useActive(h,'fortify'); break; } } } }
  if (S.nearMerchant(h)) botShop(h);
  if (S.heroWardKey(h) && Math.random() < 0.025) S.useActive(h, S.heroWardKey(h));           // occasionally plant a ward while out on the map
  if (S.state.runes.length){                                                                 // grab a rune if one is up and reasonably close (defensive runes even when low)
    let rr=null, rd=52; for (const r of S.state.runes){ const d=Math.hypot(r.x-h.mesh.position.x, r.z-h.mesh.position.z); if (d<rd){ rd=d; rr=r; } }
    if (rr && (h.hp > h.maxHp*0.45 || rr.type==='regen' || rr.type==='shield')){ S.cmdMove([h], rr.x, rr.z, true); return; }
  }
  const hx=h.mesh.position.x, hz=h.mesh.position.z;
  let foeHero=null, fhd=28, foeLow=null, fld=1e9, allies=0, enemies=0, lowAlly=null, lad=0, creepLH=null, cld=h.range+3;
  for (const o of S.entities){ if (!o.alive || o.isShop || o.inTower || o.kind==='node') continue;
    const d = Math.hypot(o.mesh.position.x-hx, o.mesh.position.z-hz);
    if (o.owner===h.owner && o.isHero && o!==h && d<26){ allies++; if (o.hp<o.maxHp*0.6 && (o.maxHp-o.hp)>lad){ lad=o.maxHp-o.hp; lowAlly=o; } }
    else if (o.owner!==h.owner && o.owner!==NEUTRAL){
      if (o.isHero && d<28){ enemies++; if (d<fhd){ fhd=d; foeHero=o; } if (o.hp<o.maxHp*0.5 && d<fld){ fld=d; foeLow=o; } }
      if (o.isCreep && o.hp < o.maxHp*0.4 && d<cld){ cld=d; creepLH=o; }                    // last-hittable enemy creep
    }
  }
  if (h.heroClass==='seraph' && lowAlly){ botCast(h, lowAlly.mesh.position.x, lowAlly.mesh.position.z, ['heal','shield','buff']); }   // support: keep allies alive
  if (h.heroClass==='dominator' && (h.cds.enslave||0)<=0 && (h.skillLvl.enslave||0)>=1){          // Dominator: enslave the nearest enemy minion (its signature — botCast can't reach it via OFFENSIVE)
    let v=null, vd=10; for (const o of S.entities){ if (!o.alive || o.kind!=='unit' || o.owner===h.owner || o.owner===NEUTRAL || o.isHero || o.type==='worker' || o.isBoss || (o.maxHp||0)>220 || o._mcT>0) continue;
      const d=Math.hypot(o.mesh.position.x-hx, o.mesh.position.z-hz); if (d<vd){ vd=d; v=o; } }
    if (v) S.castAbility(h, 'enslave', v.mesh.position.x, v.mesh.position.z); }
  // back off if outnumbered (tanks hold the line)
  if (foeHero && enemies > allies+1 && h.heroClass!=='guardian' && h.hp < h.maxHp*0.6){ S.cmdMove([h], own.x, own.z, false); return; }
  // strong, unthreatened bots dive the jungle boss for the Aegis (free team revive — DOTA Roshan)
  if (!foeHero && h.level>=8 && h.hp>h.maxHp*0.65){
    let teamAegis=false; for (const o of S.units()){ if (o.isHero && o.owner===h.owner && (o._aegis||0)>0){ teamAegis=true; break; } }
    if (!teamAegis){
      let boss=null, bd=72; for (const o of S.entities){ if (o.alive && o.isBoss){ const d=Math.hypot(o.mesh.position.x-hx,o.mesh.position.z-hz); if (d<bd){ bd=d; boss=o; } } }
      if (boss && (allies>=1 || h.level>=11)){ if (h.target!==boss) S.cmdAttack([h], boss); botCast(h, boss.mesh.position.x, boss.mesh.position.z, OFFENSIVE); return; }
    }
  }
  // contest a Rift Conduit (prioritise the War obelisk) when healthy and no enemy hero is pressuring — map control like the player has
  if (!foeHero && h.hp > h.maxHp*0.5 && S.obelisks.length){
    let oc=null, od=58; for (const o of S.obelisks){ if (!o.alive || o.owner===h.owner) continue;
      const d = Math.hypot(o.mesh.position.x-hx, o.mesh.position.z-hz) / (o.otype==='war'?1.4:1);   // weight the War conduit as closer (higher priority)
      if (d<od){ od=d; oc=o; } }
    if (oc){ S.cmdMove([h], oc.mesh.position.x, oc.mesh.position.z, false); return; }
  }
  const target = foeLow || foeHero;
  if (target){                                                                              // fight: secure a low hero, then the nearest
    if (h.target!==target) S.cmdAttack([h], target);
    botCast(h, target.mesh.position.x, target.mesh.position.z, OFFENSIVE);
    if (h.ult && (h.cds[h.ult.key]||0)<=0 && fhd < (h.range+12)) S.castAbility(h, h.ult.key, target.mesh.position.x, target.mesh.position.z);
    // ranged kiting (captain+): a melee enemy hero in our face → stutter-step to the edge of our range while still firing
    if ((S.state.diff && S.state.diff.botKite) && h.range>=6 && foeHero && fhd < h.range*0.6 && (foeHero.range||2) < h.range*0.7 && h.hp > h.maxHp*0.35){
      const tx=foeHero.mesh.position.x, tz=foeHero.mesh.position.z;
      let ax=hx-tx, az=hz-tz; const al=Math.hypot(ax,az)||1; ax/=al; az/=al;
      const kx=THREE.MathUtils.clamp(tx+ax*h.range*0.9, -MAP/2+4, MAP/2-4);
      const kz=THREE.MathUtils.clamp(tz+az*h.range*0.9, -MAP/2+4, MAP/2-4);
      S.cmdMove([h], kx, kz, true);                                                          // attack-move backward → keeps shooting while repositioning
    }
  } else if (creepLH){ if (h.target!==creepLH) S.cmdAttack([h], creepLH); }                 // last-hit a creep for gold
  else {                                                                                    // push: nearest structure/creep, else march on the enemy Ancient
    let best=null, bd=44;
    for (const o of S.entities){ if (!o.alive || o.owner===h.owner || o.owner===NEUTRAL || o.isShop || o.inTower || o.kind==='node') continue;
      const d=Math.hypot(o.mesh.position.x-hx, o.mesh.position.z-hz); if (d<bd){ bd=d; best=o; } }
    if (best){ if (h.target!==best) S.cmdAttack([h], best); }
    else if (h.st==='idle' || !h.target) S.cmdMove([h], foe.x, foe.z, true);
  }
}
function updateMoba(dt){
  if (S.state.mode!=='moba' || S.state.status!=='play') return;
  if (mobaArena && _mobaWinKills>0){ const sc=arenaScore();   // 1v1 Arena: first to N kills wins
    if (sc.p>=_mobaWinKills || sc.e>=_mobaWinKills){
      const win = sc.p>=_mobaWinKills; S.state.status = win ? 'won' : 'lost';
      S.state.announce = { text:(win?`🏆 АРЕНА — ПОБЕДА ${sc.p}:${sc.e}`:`☠ АРЕНА — ПОРАЖЕНИЕ ${sc.p}:${sc.e}`),
        color:(win?'#ffd24a':'#ff6a6a'), owner:(S.state.myOwner!=null?S.state.myOwner:PLAYER), age:0 }; return; } }
  if (_mobaTimeLimit>0 && S.state.time>=_mobaTimeLimit){ resolveMobaByPoints(); return; }   // 3v3 clock expired → decide on points
  S.state.res[PLAYER].gold += dt*ECON.passive; S.state.res[ENEMY].gold += dt*ECON.passive;   // small trickle — farming kills/towers now carries the economy
  const peer = netsync.isSyncing() && !netsync.amHost();
  const mine = S.playerHero();
  for (const u of S.units()){ if (!u.isHero) continue; const A=ANCIENT[u.owner];   // fountain regen — stand near your Ancient to heal
    if (A && Math.hypot(u.mesh.position.x-A.x, u.mesh.position.z-A.z) < 22) u.hp = Math.min(u.maxHp, u.hp + u.maxHp*0.09*dt);
    if (peer && u!==mine) continue;          // peer clients: remote heroes are streamed by the host, not driven locally
    if (u._bot || (u===mine && autoPlay)) driveBotHero(u, dt);   // bots always (host/offline); your own hero only in auto-play
  }
  // only the host advances creep waves online (peers receive units via the host); offline runs them normally
  if (!peer){ mobaWaveT -= dt; if (mobaWaveT<=0){ mobaWaveT = _mobaWaveEvery; spawnLaneWave(PLAYER); spawnLaneWave(ENEMY); }
    mobaRuneT -= dt; if (mobaRuneT<=0){ mobaRuneT = 68;   // a rune every ~68s at a contested centre spot — random bounty/haste/double-dmg/regen/shield
      const spot = Math.random()<0.5 ? {x:14,z:-14} : {x:-14,z:14}; S.spawnRune(spot.x, spot.z);
      S.state.announce = { text:'⚡ RUNE SPAWNED', color:'#9fe8ff', owner:(S.state.myOwner!=null?S.state.myOwner:PLAYER), age:0 }; } }   // contest the centre
}

// ---------------- Tower Defense mode: waves march a fixed road to your Core; build towers to stop them ----------------
// 5 hand-authored roads (last waypoint = the Core). Pick one in the hero-pick screen (TD mode).
const TD_MAPS = {
  serpent:    { key:'serpent',    name:'Serpent Pass',    size:'Medium',
    desc:'Classic S-bend road — balanced tower coverage', core:{x:0,z:122},
    road:[{x:0,z:-132},{x:-96,z:-92},{x:92,z:-44},{x:-92,z:6},{x:92,z:58},{x:0,z:104},{x:0,z:122}] },
  switchback: { key:'switchback', name:'Twin Switchback', size:'Medium',
    desc:'Tight centre zigzag — a dense kill-zone', core:{x:0,z:128},
    road:[{x:0,z:-132},{x:72,z:-110},{x:-72,z:-78},{x:72,z:-46},{x:-72,z:-14},{x:72,z:18},{x:-72,z:50},{x:72,z:82},{x:0,z:112},{x:0,z:128}] },
  longmarch:  { key:'longmarch',  name:'The Long March',  size:'Easy',
    desc:'A sprawling rim loop — lots of time to shoot; corner Core', core:{x:-120,z:120},
    road:[{x:120,z:-130},{x:132,z:-30},{x:118,z:90},{x:40,z:128},{x:-30,z:88},{x:48,z:36},{x:64,z:-44},{x:-36,z:-64},{x:-122,z:-44},{x:-132,z:54},{x:-120,z:120}] },
  spiral:     { key:'spiral',     name:'Spiral Keep',     size:'Hard',
    desc:'A long spiral winding inward to a central Core — pack towers tight', core:{x:0,z:0},
    road:[{x:0,z:-138},{x:122,z:-120},{x:132,z:120},{x:-120,z:132},{x:-132,z:-92},{x:-60,z:-60},{x:72,z:-50},{x:72,z:62},{x:-52,z:62},{x:-40,z:-28},{x:34,z:-18},{x:0,z:24},{x:0,z:0}] },
  crossroads: { key:'crossroads', name:'Crossroads',      size:'Hard',
    desc:'A short, fast straight-shot — high pressure, build wide', core:{x:0,z:120},
    road:[{x:0,z:-130},{x:-54,z:-60},{x:54,z:-10},{x:-32,z:52},{x:0,z:120}] },
  maw:        { key:'maw',        name:'The Maw',         size:'Hard',
    desc:'Wide zigzag funnels into a tight final corridor — stack the kill-zone before the Core', core:{x:0,z:132},
    road:[{x:-130,z:-130},{x:130,z:-118},{x:-110,z:-72},{x:118,z:-40},{x:-86,z:-4},{x:0,z:24},{x:0,z:64},{x:0,z:100},{x:0,z:132}] },
};
let chosenTdMap = 'serpent';
const TD_TOTAL = 100;                          // number of waves to survive
let tdCore = TD_MAPS.serpent.core, tdRoad = TD_MAPS.serpent.road;
let tdLives = 0, tdLivesMax = 20, tdWave = 0, tdQueue = [], tdSpawnT = 0, tdBetweenT = 0, tdActive = false;
let tdEndless = false;   // Endless mode: waves never stop (scaling forever) — player toggles it before a TD match
const tdBest = () => { try { return parseInt(localStorage.getItem('so_td_best'))||0; } catch(e){ return 0; } };
const tdRecordWave = w => { try { if (w > tdBest()) localStorage.setItem('so_td_best', String(w)); } catch(e){} };
// player active powers (free, on cooldown) — active agency beyond building towers
const TD_ABILITIES = {
  meteor:{ name:'Meteor', radius:20, cdMax:22 },
  freeze:{ name:'Freeze', slow:0.32, dur:4.5, cdMax:34 },
  goldrush:{ name:'Gold Rush', cdMax:30 },      // instant bounty so you can afford a clutch tower/upgrade
  repair:{ name:'Repair Core', heal:4, cdMax:50 },  // claw back lives — long cooldown so it's a save, not a crutch
  overcharge:{ name:'Overcharge', dur:6, mul:0.4, cdMax:46 },   // all your towers fire ~2.5× faster for 6s — panic button for a big wave/boss
};
const TD_CD0 = () => ({ meteor:0, freeze:0, goldrush:0, repair:0, overcharge:0 });
let tdCd = TD_CD0();
function tdCast(id){
  if (S.state.mode!=='td' || !tdActive || S.state.status!=='play' || tdCd[id]>0) return;
  const A = TD_ABILITIES[id]; const marchers = S.units().filter(u=>u._td && u.alive);
  if (id==='meteor'){
    if (!marchers.length) return;                              // nothing to nuke
    let best=marchers[0], bd=1e9; for (const u of marchers){ const d=Math.hypot(u.mesh.position.x-tdCore.x, u.mesh.position.z-tdCore.z); if (d<bd){ bd=d; best=u; } }
    const x=best.mesh.position.x, z=best.mesh.position.z, gy=worldHeight(x,z);
    const dmg = 220 + tdWave*45;                               // scales so it stays relevant
    fxShock(x, gy, z, '#ff7a2a', A.radius, 0.6); fxBurst(new THREE.Vector3(x, gy+2, z), '#ff7a2a', 30, A.radius*0.5, 6);
    for (const u of marchers){ if (Math.hypot(u.mesh.position.x-x, u.mesh.position.z-z) <= A.radius) S.dealDamage(u, dmg, { owner:PLAYER, atkType:'siege' }); }
    sfx('boom');
  } else if (id==='freeze'){
    for (const u of marchers){ u.slow = { mul:A.slow, t:A.dur }; const p=u.mesh.position; fxBurst(new THREE.Vector3(p.x, p.y+1.5, p.z), '#9fe8ff', 6, 1.5, 3); }
    S.state.announce = { text:'❄ FROZEN', color:'#9fe8ff', owner:PLAYER, age:0 }; sfx('zap');
  } else if (id==='goldrush'){
    const bonus = 120 + tdWave*15;                            // scales with wave so it stays meaningful late
    S.state.res[PLAYER].gold += bonus;
    const c = tdCore, gy = worldHeight(c.x, c.z);
    fxBurst(new THREE.Vector3(c.x, gy+2, c.z), '#ffd24a', 24, 9, 5);
    S.state.announce = { text:`💰 +${bonus} GOLD`, color:'#ffd24a', owner:PLAYER, age:0 }; sfx('coin');
  } else if (id==='repair'){
    if (tdLives >= tdLivesMax) return;                        // already full — don't waste the cooldown
    tdLives = Math.min(tdLivesMax, tdLives + A.heal);
    const c = tdCore, gy = worldHeight(c.x, c.z);
    fxShock(c.x, gy, c.z, '#7fe0a0', 12, 0.6); fxBurst(new THREE.Vector3(c.x, gy+2, c.z), '#7fe0a0', 20, 8, 5);
    S.state.announce = { text:`❤ CORE REPAIRED · ${tdLives} left`, color:'#7fe0a0', owner:PLAYER, age:0 }; sfx('level');
  } else if (id==='overcharge'){
    S.state.tdOvercharge = A.dur; S.state.tdOverMul = A.mul;     // every player tower reloads faster for A.dur (sim reads these)
    const c = tdCore, gy = worldHeight(c.x, c.z);
    fxShock(c.x, gy, c.z, '#ffe04a', 16, 0.5); fxBurst(new THREE.Vector3(c.x, gy+2, c.z), '#ffe04a', 26, 12, 6);
    S.state.announce = { text:'⚡ OVERCHARGE!', color:'#ffe04a', owner:PLAYER, age:0 }; sfx('zap');
  }
  tdCd[id] = A.cdMax;
}
window.tdCast = tdCast;
let tdRoadMeshes = [];
function clearTdRoad(){ for (const m of tdRoadMeshes){ scene.remove(m); if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); } tdRoadMeshes.length = 0; }
// paint the road so the player can SEE where monsters march & where to build — worn tiles + a red spawn portal + a blue Core ring
function buildTdRoadVisual(){
  clearTdRoad();
  const pts = tdRoad; let tot = 0;
  for (let i=1;i<pts.length;i++) tot += Math.hypot(pts[i].x-pts[i-1].x, pts[i].z-pts[i-1].z);
  const n = Math.max(2, Math.floor(tot/4.5));
  const tileGeo = new THREE.CircleGeometry(3.6, 10);
  for (let i=0;i<=n;i++){ const p = alongPath(pts, i/n);
    const m = new THREE.Mesh(tileGeo, new THREE.MeshBasicMaterial({ color: i%2 ? 0x6f5d46 : 0x806c52, transparent:true, opacity:0.94 }));
    m.rotation.x = -Math.PI/2; m.position.set(p.x, worldHeight(p.x,p.z)+0.12, p.z); m.renderOrder = 2;
    scene.add(m); tdRoadMeshes.push(m); }
  const s = pts[0];
  const portal = new THREE.Mesh(new THREE.RingGeometry(4, 6.5, 24), new THREE.MeshBasicMaterial({ color:0xff5a4a, transparent:true, opacity:0.92, side:THREE.DoubleSide }));
  portal.rotation.x = -Math.PI/2; portal.position.set(s.x, worldHeight(s.x,s.z)+0.22, s.z); portal.renderOrder = 3; scene.add(portal); tdRoadMeshes.push(portal);
  const ring = new THREE.Mesh(new THREE.RingGeometry(8, 11, 30), new THREE.MeshBasicMaterial({ color:0x7fd0ff, transparent:true, opacity:0.9, side:THREE.DoubleSide }));
  ring.rotation.x = -Math.PI/2; ring.position.set(tdCore.x, worldHeight(tdCore.x,tdCore.z)+0.22, tdCore.z); ring.renderOrder = 3; scene.add(ring); tdRoadMeshes.push(ring);
}
function buildTdMap(def){
  def = def || TD_MAPS[chosenTdMap] || TD_MAPS.serpent;
  tdCore = def.core; tdRoad = def.road;
  S.spawnBuilding('keep', PLAYER, tdCore.x, tdCore.z, true);   // the Core you defend (if 0 lives → defeat)
  buildTdRoadVisual();                                          // show the path + spawn portal + Core ring
  S.state.res[PLAYER].gold = 500; S.state.res[PLAYER].wood = 360;   // starting build fund
  S.recomputeFood();
  tdLivesMax = 20; tdLives = tdLivesMax; tdWave = 0; tdQueue = []; tdSpawnT = 0; tdBetweenT = 3; tdActive = true;   // first wave after 3s
  S.state.tdSplits = []; S.state.tdOvercharge = 0;   // clear pending splitter shards + any Overcharge from a prior match
  tdCd = TD_CD0();
  S.state.tdBetween = false;
  focusOn(tdCore.x*0.35, tdCore.z*0.2);
}
// enemy archetypes — each demands different towers (fast runners, armoured brutes, swarms, fliers cannon can't hit)
const TD_ENEMIES = {
  grunt:  { type:'soldier',  hp:1.0,  speed:1.0,  scale:1.0,  bounty:1.0,  glow:null,     icon:'⚔', label:null },
  runner: { type:'archer',   hp:0.6,  speed:1.85, scale:0.85, bounty:1.15, glow:0x6affb0, icon:'🏃', label:'RUNNERS — fast & fragile' },
  brute:  { type:'knight',   hp:2.9,  speed:0.78, scale:1.35, bounty:1.7,  glow:0xff7a3a, icon:'🛡', label:'BRUTES — heavy armour' },
  swarm:  { type:'soldier',  hp:0.38, speed:1.3,  scale:0.66, bounty:0.55, glow:0xffe06a, icon:'🐜', label:'SWARM — overwhelm!' },
  wraith: { type:'galewing', hp:0.95, speed:1.4,  scale:1.0,  bounty:1.5,  glow:0xc79bff, flying:true, icon:'👻', label:'WRAITHS — flying (cannons miss!)' },
  splitter:{ type:'knight',  hp:1.6,  speed:0.95, scale:1.1,  bounty:1.3,  glow:0x7fffd0, icon:'🔱', label:'SPLITTERS — split when slain!', split:{ arch:'shard', count:2 } },
  shard:   { type:'soldier', hp:0.3,  speed:1.7,  scale:0.6,  bounty:0.4,  glow:0x7fffd0, icon:'🔹', label:null },
  mender:  { type:'cleric',  hp:1.5,  speed:0.95, scale:1.0,  bounty:1.6,  glow:0x7fe0a0, icon:'✚', label:'MENDERS — heal the horde, kill them first!', heal:30, healR:16 },
  shieldbearer:{ type:'knight', hp:1.3, speed:0.82, scale:1.22, bounty:1.6, glow:0x6ad0ff, icon:'💠', label:'SHIELDBEARERS — an energy shield soaks damage; big hits chew it faster', shield:0.7, armor:'medium' },
};
function tintEnemy(u, color){ try { u.mesh.traverse(o=>{ if (o.isMesh && o.material && !o._tdTint){
  o.material = o.material.clone(); if (o.material.emissive){ o.material.emissive.setHex(color); o.material.emissiveIntensity = 0.7; } o._tdTint = true; } }); } catch(e){} }
// pure: the enemy mix for wave w (used both to spawn AND to preview the next wave) — runners w3+, brutes w6+, swarm /7, fliers w8+
function tdWaveComposition(w){
  const n = Math.min(42, 6 + Math.floor(w*0.7));
  const counts = [];
  if (w>=7 && w%7===0) counts.push({ arch:'swarm', count:Math.min(64, n*2) });
  else {
    let grunts = n;
    if (w>=3){ const r=Math.floor(n*0.30); counts.push({ arch:'runner', count:r }); grunts-=r; }
    if (w>=6){ const b=Math.floor(n*0.20); counts.push({ arch:'brute',  count:b }); grunts-=b; }
    if (w>=5){ const sp=Math.max(1, Math.floor(n*0.15)); counts.push({ arch:'splitter', count:sp }); grunts-=sp; }   // splitters from w5
    if (w>=8){ counts.push({ arch:'mender', count:Math.min(3, 1+Math.floor(w/22)) }); }                              // menders from w8 (extra support)
    if (w>=9){ const sb=Math.max(1, Math.floor(n*0.14)); counts.push({ arch:'shieldbearer', count:sb }); grunts-=sb; }  // shieldbearers from w9 — force burst towers
    counts.push({ arch:'grunt', count:Math.max(1, grunts) });
  }
  if (w>=8 && w%4===0) counts.push({ arch:'wraith', count:Math.min(10, 3+Math.floor(w/8)) });
  const boss = (w===TD_TOTAL) ? 'mega' : (w%10===0) ? 'big' : (w%5===0) ? 'mini' : null;
  return { counts, boss };
}
// every wave is bigger & tougher than the last; mini/big/Titan bosses
function startTdWave(){
  tdWave++;
  tdRecordWave(tdWave);   // persist how far the player has reached (personal best)
  const w = tdWave;
  const hpMul = (1 + (w-1)*0.14) * (1 + Math.max(0, w-40)*0.035);             // steady growth, accelerates late
  const bounty = 5 + Math.floor(w*0.8);
  const comp = tdWaveComposition(w);
  for (const {arch,count} of comp.counts) for (let i=0;i<count;i++) tdQueue.push({ arch, hpMul, bounty });
  // flavour label: prefer the most notable archetype present
  const has = a => comp.counts.some(c=>c.arch===a);
  const waveLabel = has('shieldbearer') ? TD_ENEMIES.shieldbearer.label : has('wraith') ? TD_ENEMIES.wraith.label : has('swarm') ? TD_ENEMIES.swarm.label : has('brute') ? TD_ENEMIES.brute.label : null;
  let boss = null;
  if (comp.boss==='mega')      boss = { arch:'brute', hpMul: hpMul*42, bounty: 2000, boss:'mega', name:'THE RIFT TITAN' };
  else if (comp.boss==='big')  boss = { arch:'brute', hpMul: hpMul*16, bounty: 200+w*3, boss:'big',  name:'WARLORD' };
  else if (comp.boss==='mini') boss = { arch:'brute', hpMul: hpMul*6,  bounty: 60+w*2,  boss:'mini' };
  if (boss) tdQueue.push(boss);
  const big = boss && boss.boss!=='mini';
  S.state.announce = { text: big ? `☠ ${boss.name} — WAVE ${w}/${TD_TOTAL}` : (waveLabel ? `WAVE ${w}/${TD_TOTAL} · ${waveLabel}` : `WAVE ${w} / ${TD_TOTAL}`),
                       color: boss ? '#ff5a5a' : (waveLabel ? '#9fe8ff' : '#ffd24a'), owner:PLAYER, age:0 };
  sfx(boss ? 'firstblood' : 'done');
}
// spec = { arch, hpMul, bounty, boss? }. `at` (optional) = { x, z, wp } to spawn mid-road (used by Splitter shards).
function spawnTdEnemy(spec, at){
  const A = TD_ENEMIES[spec.arch] || TD_ENEMIES.grunt;
  const s = at || tdRoad[0];
  const u = S.spawnUnit(A.type, ENEMY, s.x + (Math.random()*5-2.5), s.z + (Math.random()*5-2.5));
  if (!u) return;
  u._td = true; u._tdBounty = spec.bounty; u.isCreep = true; u._tdWp = (at && at.wp) || 1;   // own waypoint follower → never freezes
  u._tdHpMul = spec.hpMul||1; if (A.split) u._tdSplit = A.split;                              // splitter: spawns shards when slain
  if (A.heal){ u._tdHeal = A.heal; u._tdHealR = A.healR||14; }                                 // mender: heals nearby marchers each tick
  u.maxHp = Math.round(u.maxHp * (spec.hpMul||1) * A.hp); u.hp = u.maxHp;
  if (A.armor) u.armor = A.armor;                            // override the base type's armour (Shieldbearer = medium, not the knight's heavy, so no attack type is penalised vs its shield)
  if (A.shield) u.shield = Math.round(u.maxHp * A.shield);   // Shieldbearer: an absorb-shield drained before HP — big per-hit damage chews it fastest
  u.speed = (u.speed || 9) * A.speed;
  let sc = A.scale;
  if (spec.boss){ sc *= (spec.boss==='mega' ? 3.0 : spec.boss==='big' ? 2.2 : 1.6); u._tdBoss = spec.boss; }
  u.mesh.scale.multiplyScalar(sc); u._baseScale = u.mesh.scale.x;
  if (A.flying){ u.flying = true; u.flyH = u.flyH || 9; }     // fliers: only ranged/non-siege towers can hit them
  if (A.glow) tintEnemy(u, A.glow);
  const wp = tdRoad[u._tdWp] || tdCore;       // head to the current waypoint; updateTd re-targets every tick
  u.st = 'move'; u.attackMove = false; u.tx = wp.x; u.tz = wp.z;
  return u;
}
// drain pending Splitter deaths (recorded in sim.die) → spawn their shards mid-road, continuing toward the Core
function drainTdSplits(){
  const q = S.state.tdSplits; if (!q || !q.length) return;
  for (const sp of q) for (let i=0;i<sp.count;i++)
    spawnTdEnemy({ arch:sp.arch, hpMul:sp.hpMul, bounty:3 }, { x:sp.x+(Math.random()*4-2), z:sp.z+(Math.random()*4-2), wp:sp.wp });
  q.length = 0;
}
function renderTdHud(){
  const el = document.getElementById('tdhud'); if (!el) return;
  if (S.state.mode!=='td'){ if (el.style.display!=='none') el.style.display='none'; return; }
  el.style.display = 'flex';
  S.state.tdWave = tdWave; S.state.tdLives = tdLives; S.state.tdLivesMax = tdLivesMax;   // expose for the end-match overlay + HUD
  S.state.tdEndless = tdEndless; S.state.tdBest = tdBest();
  const alive = S.units().filter(u=>u._td && u.alive).length;
  const left = tdQueue.length + alive;   // monsters still to deal with this wave
  const lull = tdQueue.length===0 && alive===0 && (tdEndless || tdWave < TD_TOTAL);
  let tail;
  if (lull){
    const comp = tdWaveComposition(tdWave+1);   // preview what's coming so the player can prep towers
    const prev = comp.counts.map(c=>`${TD_ENEMIES[c.arch].icon}${c.count}`).join(' ') + (comp.boss?' ☠':'');
    tail = `<span class="nx">▶ next ${Math.max(0,Math.ceil(tdBetweenT))}s</span><span class="pv">${prev}</span>`;
  } else tail = `<span class="lf">${left} left</span>`;
  const waveStr = tdEndless ? `WAVE ${tdWave} ♾` : `WAVE ${tdWave}/${TD_TOTAL}`;
  const best = tdBest(); const bestStr = best>0 ? `<span class="pv">best ${best}</span>` : '';
  el.innerHTML = `<span class="li">❤ ${Math.max(0,tdLives)}</span><span class="wv">${waveStr}</span>${bestStr}${tail}`;
}
function updateTd(dt){
  if (S.state.mode!=='td' || !tdActive) return;
  renderTdHud();
  for (const k in tdCd) tdCd[k] = Math.max(0, tdCd[k] - dt);   // tick power cooldowns
  if (S.state.tdOvercharge>0) S.state.tdOvercharge = Math.max(0, S.state.tdOvercharge - dt);   // Overcharge window
  S.state.tdCd = tdCd;                                          // expose for the HUD buttons
  if (S.state.status!=='play') return;
  drainTdSplits();   // slain Splitters → spawn their shards before this frame's marcher pass
  // drive every marcher along the road with its OWN waypoint follower (robust — no RTS order queue, so they never freeze),
  // and retire any that reach the Core (−1 life)
  let aliveTd = 0;
  for (const u of S.units()){
    if (!u._td || !u.alive) continue;
    if (Math.hypot(u.mesh.position.x-tdCore.x, u.mesh.position.z-tdCore.z) < 8){
      u.alive = false; if (u.mesh) scene.remove(u.mesh);
      tdLives--; sfx('thock');
      S.state.announce = { text:`CORE HIT! ${Math.max(0,tdLives)} ❤ left`, color:'#ff6a6a', owner:PLAYER, age:0 };
      if (tdLives<=0 && S.state.status==='play') S.state.status='lost';
      continue;
    }
    aliveTd++;
    let wp = tdRoad[u._tdWp] || tdCore;
    if (Math.hypot(u.mesh.position.x-wp.x, u.mesh.position.z-wp.z) < 6 && u._tdWp < tdRoad.length-1){ u._tdWp++; wp = tdRoad[u._tdWp] || tdCore; }
    u.target = null; u.attackMove = false; u.st = 'move'; u.tx = wp.x; u.tz = wp.z;   // re-assert the heading every tick → guaranteed forward progress
  }
  // Mender enemies: heal nearby wounded marchers each tick (kill them first or the horde sustains)
  for (const m of S.units()){
    if (!m._td || !m.alive || !m._tdHeal) continue;
    const r = m._tdHealR||14;
    for (const o of S.units()){
      if (o===m || !o._td || !o.alive || o.hp>=o.maxHp) continue;
      if (Math.hypot(o.mesh.position.x-m.mesh.position.x, o.mesh.position.z-m.mesh.position.z) > r) continue;
      o.hp = Math.min(o.maxHp, o.hp + m._tdHeal*dt);
    }
    if (Math.random() < dt*3) fxBurst(new THREE.Vector3(m.mesh.position.x, m.mesh.position.y+1.6, m.mesh.position.z), '#7fe0a0', 4, 2, 3);
  }
  // emit the current wave's queue, staggered
  if (tdQueue.length){ tdSpawnT -= dt; if (tdSpawnT<=0){ tdSpawnT = 0.55; spawnTdEnemy(tdQueue.shift()); } }
  // you can summon the next wave any time the current one has fully spawned (stack them for bonus gold)
  S.state.tdCanCall = (tdQueue.length===0 && tdWave < TD_TOTAL && S.state.status==='play');
  if (tdQueue.length===0 && aliveTd===0){
    if (!tdEndless && tdWave >= TD_TOTAL){ if (S.state.status==='play') S.state.status='won'; }   // all 100 waves cleared (Endless never ends)
    else { tdBetweenT -= dt; if (tdBetweenT<=0){ tdBetweenT = 8; startTdWave(); } }   // auto-start next wave after the lull
  }
}
// summon the next wave early (even while monsters are still on the road) → instant start + escalating bonus gold for the aggression
function tdCallWave(){
  if (!S.state.tdCanCall) return;
  S.state.res[PLAYER].gold += 25 + tdWave*6;                   // early-call reward grows each wave
  tdBetweenT = 8; startTdWave();
}
window.tdCallWave = tdCallWave;

// ---------------- fog of war ----------------
function updateFog(){
  window.__fogN = (window.__fogN||0) + 1;
  const mo = S.state.myOwner != null ? S.state.myOwner : PLAYER;   // vision belongs to the side the local player commands (team B in PvP)
  fogClearVisible();
  if (window.__reveal || S.state.mode==='td') fogReveal(0, 0, 999);   // TD has no fog — you watch the whole road; (debug reveal too)
  for (const e of S.entities){
    if (!e.alive || e.owner!==mo || e.inTower) continue;
    const r = e.kind==='building' ? (e.sight||20)+8 : (e.isHero?30:24);
    fogReveal(e.mesh.position.x, e.mesh.position.z, r);
  }
  for (const ob of S.obelisks){ if (ob.owner===mo && ob.sight) fogReveal(ob.mesh.position.x, ob.mesh.position.z, ob.sight); }
  for (const w of S.state.wards){ if (w.owner===mo) fogReveal(w.x, w.z, w.sight); }   // wards grant vision
  fogCommit();
  // hide enemy units (need active sight) and remember enemy buildings (explored)
  for (const e of S.entities){
    if (!e.alive) continue;
    if (e.owner===mo){ e.mesh.visible = !e.inTower; continue; }
    if (e._invis > 0){ e.mesh.visible = false; continue; }   // Smoke of Deceit — an invisible enemy isn't drawn (also makes it unclickable: the raycaster skips invisible meshes)
    e.mesh.visible = e.kind==='building' ? fogIsExplored(e.mesh.position.x, e.mesh.position.z)
                                         : fogIsVisible(e.mesh.position.x, e.mesh.position.z);
  }
  for (const n of S.nodes){ if (n.alive) n.mesh.visible = fogIsExplored(n.mesh.position.x, n.mesh.position.z); }
}

// rally-point flag shown at a selected production building's gather point
const rallyFlag = makeRallyFlag(); rallyFlag.visible = false; scene.add(rallyFlag);
function updateRallyFlag(){
  const b = selection[0];
  if (selection.length===1 && b && b.owner===0 && b.kind==='building' && b.rally){
    rallyFlag.position.set(b.rally.x, worldHeight(b.rally.x, b.rally.z), b.rally.z); rallyFlag.visible = true;
  } else rallyFlag.visible = false;
}

// ---- mobile assist: auto-focus camera on the hero + auto-battle (auto move/attack idle army) ----
const assist = { follow:false, autoBattle:false, battleT:0 };
const playerHero = () => S.playerHero();   // the local player's hero (_isMine online, owner-0 offline)
function autoBattleTick(){
  const fighters = S.units().filter(u=>u.owner===0 && u.type!=='worker' && u.type!=='catapult' && !u.inTower &&
    (u.st==='idle' || u.st==='hold' || (u.st==='move' && !u.attackMove)));
  if (!fighters.length) return;
  const cx = fighters.reduce((s,u)=>s+u.mesh.position.x,0)/fighters.length;
  const cz = fighters.reduce((s,u)=>s+u.mesh.position.z,0)/fighters.length;
  let tgt=null, bd=1e18;
  for (const e of S.entities){ if (!e.alive || e.owner!==1 || e.kind==='node' || e.isShop) continue;
    const d=(e.mesh.position.x-cx)**2+(e.mesh.position.z-cz)**2; if (d<bd){ bd=d; tgt=e; } }
  if (tgt) S.cmdMove(fighters, tgt.mesh.position.x, tgt.mesh.position.z, true);   // attack-move at the enemy
}
function updateAssist(dt){
  if (assist.follow){ const h = playerHero(); if (h){
    cam.focus.lerp(h.mesh.position, Math.min(1, dt*4)); cam.focus.y = worldHeight(cam.focus.x, cam.focus.z); updateCamera(); } }
  if (assist.autoBattle){ assist.battleT -= dt; if (assist.battleT<=0){ assist.battleT = 2.2; autoBattleTick(); } }
}
const _mFollow=document.getElementById('m-follow'), _mAuto=document.getElementById('m-auto');
const _mZin=document.getElementById('m-zin'), _mZout=document.getElementById('m-zout'), _mHero=document.getElementById('m-hero');
if (_mFollow) _mFollow.onclick = ()=>{ assist.follow=!assist.follow; _mFollow.classList.toggle('on', assist.follow); };
if (_mAuto) _mAuto.onclick = ()=>{ assist.autoBattle=!assist.autoBattle; _mAuto.classList.toggle('on', assist.autoBattle); };
if (_mZin) _mZin.onclick = ()=>{ cam.dist=Math.max(cam.minDist, cam.dist-12); updateCamera(); };
if (_mZout) _mZout.onclick = ()=>{ cam.dist=Math.min(cam.maxDist, cam.dist+12); updateCamera(); };
if (_mHero) _mHero.onclick = ()=>{ const h=playerHero(); if (h){ selectEntity(h); focusOn(h.mesh.position.x, h.mesh.position.z); } };
window.__assist = assist;

// ---------------- loop ----------------
let last = performance.now(), hudT = 0, fogT = 0;
function frame(now){
  const dt = Math.min(0.05, (now - last)/1000); last = now;
  try {                                  // never let one bad frame kill the loop (a thrown error would freeze the game)
    updateCameraControls(dt);    // camera always responsive (even while paused)
    if (!S.state.paused){        // freeze all gameplay while the pause menu is open
      updateMobileDrive(dt);
      updateAssist(dt);
      S.updateSim(dt);
      updateAI(dt);
      updateMoba(dt);
      updateTd(dt);                // Tower Defense: spawn waves, track lives & win/lose
      tickCampaign(dt);            // Campaign: timed triggers + objective/fail evaluation (owns win/lose in campaign mode)
      netsync.updateNetSync(dt);   // online: overlay remote heroes' network positions (no-op offline)
      updateTargetLock();          // spinning lock ring on the hero's current attack target
      tickCamShake(dt);            // decay + apply camera shake from big hits/ultimates
      updateFx(dt);
      animateCharacters(S.units(), dt);
    }
    updateHealthBars(S.entities);
    fogT += dt;
    if (fogT > 0.12){ fogT = 0; updateFog(); }
    hudT += dt;
    if (hudT > 0.18){ hudT = 0; updateTop(); drawMini(); updateCard(); checkOverlay(); checkAlert(); renderAnnounce(); updateMatchClock(); updateRallyFlag(); updateHeroBtn(); updateTalentPopup();
      setMusicIntensity(Math.min(1, S.units().filter(u=>u.alive && u._combatT>0).length / 6));   // music swells with the size of the fight
      renderObjectives();   // self-hides when not in campaign → panel never lingers after leaving a mission
      hudx.renderKillFeed(); hudx.renderTeamHP(); hudx.renderScoreboard(); hudx.renderHeroHUD(); hudx.updateVignette();
      if (S.state.mode==='moba' && S.state.status!=='play' && net.isOnline() && S.state.netMatch && !_resultSent){   // any client reports the winner once (consistent via building-sync); server dedups + ignores if the host already did
        _resultSent = true; net.sendResult(S.state.status==='won' ? 'A' : 'B'); } }
    renderFrame();
  } catch (e){
    (window.__errs = window.__errs || []).push('frame: ' + ((e && e.message) || String(e)));
    if (!window.__frameErrLogged){ window.__frameErrLogged = true; console.error('[frame] uncaught — loop kept alive:', e); }
  }
  if (window.__diag) document.title = 'DIAG ' + ((window.__errs && window.__errs.length) ? window.__errs.slice(0,4).join(' || ') : 'clean');
  requestAnimationFrame(frame);
}

// restart
const ovBtn = document.getElementById('ov-btn');
if (ovBtn) ovBtn.onclick = () => location.reload();

// ---------------- in-game pause menu (Resume / Restart / Quit to menu) ----------------
const _gm = document.getElementById('gamemenu');
function openGameMenu(){ if (_gm){ S.state.paused = true; _gm.classList.add('show'); } }
function closeGameMenu(){ if (_gm){ S.state.paused = false; _gm.classList.remove('show'); } }
{
  const mb = document.getElementById('menubtn');
  if (mb) mb.onclick = () => (_gm && _gm.classList.contains('show')) ? closeGameMenu() : openGameMenu();
  const r = document.getElementById('gm-resume'); if (r) r.onclick = closeGameMenu;
  const re = document.getElementById('gm-restart'); if (re) re.onclick = () => { closeGameMenu(); chosenMode==='campaign' ? chooseMission(chosenMission) : chooseHero(chosenMode==='td' ? (selectedHero||'warden') : selectedHero); };   // rebuild the current mode/map
  const q = document.getElementById('gm-quit'); if (q) q.onclick = () => {   // back to the mode/hero select
    closeGameMenu(); setMobilePlaying(false); document.body.classList.remove('mode-skirmish','mode-moba','mode-td','mode-campaign');
    clearTdRoad(); tdActive = false; showHeroPick();
  };
  addEventListener('keydown', e => { if (e.key==='Escape' && document.getElementById('heropick').style.display==='none'
      && document.getElementById('briefing').style.display==='none')   // never toggle the pause menu while a mission briefing is open (it would unpause the sim behind the briefing card)
    (_gm && _gm.classList.contains('show')) ? closeGameMenu() : openGameMenu(); });   // Esc toggles (only during a match)
}
// ---------------- settings panel (volume / mute / language) — opened from the pause menu ----------------
const _set = document.getElementById('settings');
function syncSettingsUI(){
  const vol = document.getElementById('set-vol'); if (vol) vol.value = String(Math.round(getVolume()*100));
  const mute = document.getElementById('set-mute'); if (mute) mute.checked = isMuted();
  const ru = document.getElementById('set-lang-ru'), en = document.getElementById('set-lang-en'), isRu = getLang()==='ru';
  if (ru) ru.classList.toggle('on', isRu); if (en) en.classList.toggle('on', !isRu);
  const st = document.getElementById('set-stats');
  if (st){ const p = getProfile(); const best = tdBest();
    st.textContent = `${p.wins}/${p.games} ${isRu?'побед':'wins'} · ${p.kills} ${isRu?'фрагов':'kills'}${best>0?` · TD ${best}`:''}`; }
  const av = document.getElementById('set-achv');
  if (av){ const have = getAchievements();
    av.innerHTML = ACHIEVEMENTS.map(a => `<span title="${a.name}" style="opacity:${have.has(a.id)?1:0.22};filter:${have.has(a.id)?'none':'grayscale(1)'}">${a.icon}</span>`).join(''); }
}
function openSettings(){ if (_set){ syncSettingsUI(); _set.classList.add('show'); } }
function closeSettings(){ if (_set) _set.classList.remove('show'); }
{
  const gs = document.getElementById('gm-settings'); if (gs) gs.onclick = openSettings;
  const vol = document.getElementById('set-vol'); if (vol) vol.oninput = () => { startAudio(); setVolume((+vol.value)/100); sfx('click'); };
  const mute = document.getElementById('set-mute'); if (mute) mute.onchange = () => { toggleMute(); syncSettingsUI(); };
  const ru = document.getElementById('set-lang-ru'); if (ru) ru.onclick = () => { setLang('ru'); applyLang(); syncSettingsUI(); };
  const en = document.getElementById('set-lang-en'); if (en) en.onclick = () => { setLang('en'); applyLang(); syncSettingsUI(); };
  const cl = document.getElementById('set-close'); if (cl) cl.onclick = closeSettings;
}

// Space jumps the camera to the last "under attack" location
window.addEventListener('keydown', e => { if (e.code==='Space'){ e.preventDefault(); jumpToAlert(); } });

document.getElementById('loading').style.display = 'none';
initMobile();   // touch control layer (joystick + skill bar) — no-op on desktop
hudx.initHudx();   // scoreboard close button wiring
setPingHandler((x, z) => { S.addPing(x, z, S.state.myOwner); if (net.isOnline()) net.sendPing({ x, z, o:S.state.myOwner }); });   // ping locally + broadcast to teammates
net.on('ping', d => { if (d) S.addPing(d.x, d.z, d.o); });   // a teammate pinged
net.on('mmr', m => { applyServerMMR(m); refreshMenu(); });   // server pushed our updated rating after a match
const _muteBtn = document.getElementById('mutebtn');
if (_muteBtn){ const setMuteIcon = () => _muteBtn.textContent = isMuted() ? '🔇' : '🔊'; setMuteIcon();
  _muteBtn.onclick = () => { startAudio(); toggleMute(); setMuteIcon(); }; }
const _apBtn = document.getElementById('autoplay-btn');   // AUTO-PLAY: the hero plays itself like a bot (pushes towers → enemy keep)
if (_apBtn) _apBtn.onclick = () => { const on = toggleAutoPlay(); _apBtn.classList.toggle('on', on); _apBtn.textContent = on ? '● AUTO' : 'AUTO'; };
updateTop(); updateCard();

// ---- bilingual (RU/EN): translate static UI + re-render on toggle ----
const _hintEN = document.getElementById('hint') ? document.getElementById('hint').innerHTML : '';
function applyLang(){
  const l = getLang();
  const lb = document.getElementById('langbtn'); if (lb) lb.textContent = l==='ru' ? 'EN' : 'RU';
  document.documentElement.lang = l;
  const obj = document.getElementById('obj'); if (obj) obj.innerHTML = l==='ru' ? 'Цель: <b>разрушить вражескую Ратушу</b>' : 'Objective: <b>raze the Hollow Court keep</b>';
  const ld = document.querySelector('#loading div:last-child'); if (ld) ld.textContent = t('loading 3D engine…');
  const ob = document.getElementById('ov-btn'); if (ob) ob.textContent = t('Play again');
  const sub = document.querySelector('#heropick .sub'); if (sub) sub.textContent = t('Pick a race & difficulty, then a champion to lead your army');
  const hph2 = document.querySelector('#heropick h2'); if (hph2) hph2.innerHTML = t('CHOOSE YOUR')+' <b>'+t('HERO')+'</b>';
  const al = document.getElementById('alert'); if (al) al.textContent = '⚠ '+t('Under attack! — click to view');
  const mf=document.getElementById('m-follow'); if (mf) mf.title = t('Follow hero');
  const ma=document.getElementById('m-auto'); if (ma) ma.title = t('Auto-battle');
  const mh=document.getElementById('m-hero'); if (mh) mh.title = t('Select your hero (jump camera to it)');
  const hint = document.getElementById('hint'); if (hint) hint.innerHTML = l==='ru'
    ? '<b>3D RTS</b> · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>/края — камера · <kbd>Q</kbd><kbd>E</kbd> поворот · колесо — зум · <kbd>G</kbd> атака-движ · <kbd>X</kbd> стоп<br>тап/ЛКМ — выбор · <b>ПКМ</b> движение/атака/добыча · <b>воркер</b> строит/чинит · <b>Шпиль</b>: Маг/Жрец/Вихрекрыл · <b>Ратуша</b> — найм героя'
    : _hintEN;
  updateTop(); updateCard();
  translateAuth();
  if (document.getElementById('heropick') && document.getElementById('heropick').style.display==='flex') showHeroPick();
}
// translate the entry (auth) screen for the active language
function translateAuth(){
  const a = document.getElementById('auth'); if (!a) return;
  const tabs = a.querySelectorAll('.au-tab'); if (tabs[0]) tabs[0].textContent = t('Sign in'); if (tabs[1]) tabs[1].textContent = t('Register');
  const tag = a.querySelector('.au-tag'); if (tag) tag.textContent = t('Forge your legend');
  const labs = a.querySelectorAll('.au-field label'); const lk = ['Nickname','Email','Password'];
  labs.forEach((el,i) => { if (lk[i]) el.textContent = t(lk[i]); });
  const sb = document.getElementById('au-submit'); if (sb) sb.textContent = t(_authTab==='reg' ? 'Create account' : 'Sign in');
  const note = a.querySelector('.au-note'); if (note) note.textContent = t('No email confirmation needed while registration is open.');
  const nm = document.getElementById('au-name'); if (nm) nm.placeholder = t('Your hero name');
  a.querySelectorAll('.au-lang').forEach(b => b.classList.toggle('on', b.dataset.lang===getLang()));
}
const _langBtn = document.getElementById('langbtn'); if (_langBtn) _langBtn.onclick = ()=>{ toggleLang(); applyLang(); };
// entry-screen flag selector → switch language live
{ const al = document.getElementById('au-langs');
  if (al) al.querySelectorAll('.au-lang').forEach(b => b.onclick = () => { setLang(b.dataset.lang); applyLang(); }); }

// ---- intro: choose race + difficulty + your hero, then it spawns ----
let chosenDiff = 'captain', chosenRace = 'human', chosenMode = 'moba', chosenUlt = 'valorleap', _matchRoster = null, selectedHero = 'warden';
// hero/ult picks persist across page reloads — without this the hub silently reverts to warden/valorleap,
// and in campaign the stale default would overwrite the chapter's banked hero with a fresh L1 on the next win
try { const _ph = localStorage.getItem('so_pick_hero_v1'); if (_ph && HERO_CLASSES[_ph]) selectedHero = _ph;
      const _pu = localStorage.getItem('so_pick_ult_v1');  if (_pu && ULTIMATES[_pu])   chosenUlt   = _pu; } catch { /* storage unavailable */ }
const savePicks = () => { try { localStorage.setItem('so_pick_hero_v1', selectedHero); localStorage.setItem('so_pick_ult_v1', chosenUlt); } catch { /* ignore */ } };
function chooseHero(ck){
  S.state.mode = chosenMode;
  S.state.campaign = null;   // leaving any prior campaign mission → no stale objective/overlay state
  { const dl = document.getElementById('dialogue'); if (dl){ dl.classList.remove('show'); dl.innerHTML = ''; } }
  document.body.classList.remove('mode-skirmish','mode-moba','mode-td','mode-campaign');   // per-mode UI: RTS/TD keep the command card; only MOBA gets the hero joystick/skillbar
  document.body.classList.add('mode-' + chosenMode);
  if (chosenMode!=='td'){ clearTdRoad(); tdActive = false; }   // leaving TD → remove the painted road + stop wave logic
  if (chosenMode==='moba'){ S.resetWorld(); resetAI(); S.state.arena = !!mobaArena;
    if (mobaArena) buildArenaMap();                              // 1v1 Arena: tiny duel pit, no towers/creeps
    else buildMobaMap(applyMobaLayout(mobaTeam)); }              // 5v5 full map / 3v3 compact map
  else if (chosenMode==='td'){ S.resetWorld(); resetAI(); buildTdMap(TD_MAPS[chosenTdMap]); }   // Tower Defense road + Core
  else if (chosenMode==='skirmish' && _builtSkirmishMap !== chosenSkirmishMap){   // rebuild only when a different skirmish map is picked (the harness keeps 'valley' → no rebuild)
    S.resetWorld(); resetAI(); buildSkirmishMap(SKIRMISH_MAPS[chosenSkirmishMap] || SKIRMISH_MAPS.valley); }
  S.setRace(PLAYER, chosenRace);
  const others = RACE_PICKS.filter(r => r !== chosenRace);
  S.setRace(ENEMY, others[Math.floor(Math.random()*others.length)]);   // enemy fields a different race
  S.setDifficulty(chosenDiff);
  if (chosenMode==='moba'){
    const A=ANCIENT[PLAYER], B=ANCIENT[ENEMY];
    const rndUlt = () => ULTIMATE_PICKS[Math.floor(Math.random()*ULTIMATE_PICKS.length)];
    const rndHero = () => HERO_PICKS[Math.floor(Math.random()*HERO_PICKS.length)];
    const roster = _matchRoster;   // set by startFromRoom when launched from a multiplayer room
    if (roster && roster.length){
      // shared frame across all clients: team A → owner PLAYER @ Ancient A, team B → owner ENEMY @ Ancient B.
      // each hero is tagged with a stable net id + its controller (clientId / bot) + whether it's MINE.
      const tag = (u, s) => { u._netId = roster.indexOf(s); u._netOwner = s.clientId || null; u._isMine = !!s.isMe;
        u._bot = !s.isMe && !s.clientId; S.setHeroUltimate(u, s.ult); };   // a slot is bot-driven only if it's neither me nor a remote human (my own hero is NEVER a bot)
      let ai=0, ei=0;
      for (const s of roster){
        if (s.team==='A'){ const p = s.isMe ? {x:A.x+6,z:A.z-6} : {x:A.x+10+ai*4, z:A.z-10-ai*4}; if (!s.isMe) ai++;
          const u = S.spawnUnit('hero', PLAYER, p.x, p.z, s.hero); tag(u, s); if (s.isMe) S.linkPick(u); }
        else { const p = s.isMe ? {x:B.x-6,z:B.z+6} : {x:B.x-10-ei*4, z:B.z+10+ei*4}; if (!s.isMe) ei++;
          const u = S.spawnUnit('hero', ENEMY, p.x, p.z, s.hero); tag(u, s); if (s.isMe) S.linkPick(u); }
      }
      const meSlot = roster.find(s=>s.isMe); S.state.myOwner = (meSlot && meSlot.team==='B') ? ENEMY : PLAYER;   // team B → the local player commands the ENEMY side (PvP)
    } else {
      // single-player vs bots: your hero + (team-1) allied bots vs (team) enemy bots — 5v5 or 3v3
      const allies = (mobaTeam||5)-1, foes = (mobaTeam||5);
      const h = S.spawnUnit('hero', PLAYER, A.x+6, A.z-6, ck); S.linkPick(h); S.setHeroUltimate(h, chosenUlt);
      for (let i=0;i<allies;i++){ const ah = S.spawnUnit('hero', PLAYER, A.x+10+i*4, A.z-10-i*4, rndHero()); S.setHeroUltimate(ah, rndUlt()); ah._bot = true; }
      for (let i=0;i<foes;i++){ const eh = S.spawnUnit('hero', ENEMY, B.x-6-i*4, B.z+6+i*4, rndHero()); S.setHeroUltimate(eh, rndUlt()); eh._bot = true; }
    }
    mobaWaveT = _mobaFirst; _resultSent = false; const _mh = S.playerHero(); focusOn(_mh?_mh.mesh.position.x:A.x, _mh?_mh.mesh.position.z:A.z);   // centre the camera on the local player's hero (team B spawns at Ancient B)
    if (mobaArena){ setCamFollow(true); cam.dist = 60; updateCamera(); }   // duel: keep the camera on your hero, pulled in a bit
  } else if (chosenMode==='td'){
    // Tower Defense: no hero — you only build & upgrade towers. Oversee the whole road.
    focusOn(0, 0); cam.dist = 165; cam.pitch = 1.02; cam.yaw = 0; updateCamera();
  } else {
    const smb = SKIRMISH_MAPS[chosenSkirmishMap] || SKIRMISH_MAPS.valley;   // spawn the hero at the CHOSEN map's base, not the valley default
    const h = S.spawnUnit('hero', PLAYER, smb.pb.x + 2, smb.pb.z - 8, ck); S.linkPick(h); S.setHeroUltimate(h, chosenUlt);
    focusOn(smb.pb.x, smb.pb.z);
  }
  setTimeOfDay(chosenMode==='skirmish' ? chosenTOD : 'day');        // skirmish honours the pickers; other modes reset to clear day
  setWeather(chosenMode==='skirmish' ? chosenWeather : 'clear');
  const hp = document.getElementById('heropick'); if (hp) hp.style.display = 'none';
  startAmbient(); startMusic();    // soft atmospheric drone + adaptive battle music
  setMobilePlaying(true);   // show joystick + skill bar (touch only)
  clearSel(); updateCard();
  showModeHint(chosenMode); // brief 'how to play' tip for this mode
}
// a dismissible onboarding tip shown on entering a mode — explains the goal + core controls
let _hintTimer = null;
function showModeHint(mode){
  const el = document.getElementById('modehint'); if (!el) return;
  const ru = getLang()==='ru', touch = document.body.classList.contains('touch');
  const tap = touch ? (ru?'тап':'tap') : (ru?'ЛКМ':'left-click');
  const cmd = touch ? (ru?'тап по точке':'tap a spot') : (ru?'ПКМ':'right-click');
  const HINTS = {
    skirmish: ru
      ? `⚔️ <b>Стратегия</b> — выбери рабочего (${tap}), строй здания и нанимай армию у казарм/Ратуши, добывай золото и дерево. Цель: снести вражескую Ратушу. Команда юнитам — ${cmd}.`
      : `⚔️ <b>Skirmish</b> — select a worker (${tap}), build, train an army at the barracks/Town Hall, gather gold & wood. Goal: raze the enemy Town Hall. Command units with ${cmd}.`,
    moba: ru
      ? `🛡️ <b>Rift Clash</b> — управляй своим героем (${touch?'джойстик слева':'WASD / клик'}), качай скиллы, добивай крипов за золото, пушь линии. Цель: разрушить вражеский Алтарь.`
      : `🛡️ <b>Rift Clash</b> — pilot your hero (${touch?'left joystick':'WASD / click'}), level skills, last-hit creeps for gold, push lanes. Goal: raze the enemy Ancient.`,
    td: ru
      ? `🏰 <b>Tower Defense</b> — строй башни вдоль дороги (${tap} «Tower» → ${tap} по карте) и улучшай их. Спецспособности: ☄ Метеор, ❄ Заморозка. Не пропусти 100 волн к Ядру!`
      : `🏰 <b>Tower Defense</b> — build towers along the road (${tap} 'Tower' → ${tap} the map) and upgrade them. Powers: ☄ Meteor, ❄ Freeze. Survive 100 waves — don't let them reach the Core!`,
  };
  el.innerHTML = `<div class="mh-card">${HINTS[mode] || ''}<span class="mh-x">${ru?'понятно ✕':'got it ✕'}</span></div>`;
  el.classList.add('show');
  const hide = () => { el.classList.remove('show'); if (_hintTimer){ clearTimeout(_hintTimer); _hintTimer=null; } };
  el.querySelector('.mh-x').onclick = hide;
  if (_hintTimer) clearTimeout(_hintTimer);
  _hintTimer = setTimeout(hide, 11000);   // auto-dismiss after 11s
}
// ============ CAMPAIGN (single-player scripted missions) ============
let chosenMission = 0;
// live-entity counters used by objective/fail evaluation (read S.entities directly — robust to any creation path)
const enemyKeepCount   = () => S.entities.filter(e => e.kind==='building' && e.owner===ENEMY  && e.type==='keep' && e.alive).length;
const playerKeepCount  = () => S.entities.filter(e => e.kind==='building' && e.owner===PLAYER && e.type==='keep' && e.alive).length;
const playerBuildingN  = ty => S.entities.filter(e => e.kind==='building' && e.owner===PLAYER && e.type===ty && e.alive && e.state==='done').length;   // buildN counts FINISHED buildings — a just-placed 10%-hp foundation must not check the objective
const playerUnitN      = ty => S.entities.filter(e => e.kind==='unit' && e.owner===PLAYER && e.type===ty && e.alive).length;

// spawn a list of [{type,n}] for `owner` clustered near a base point, nudged by `dir` (-1 player side / +1 enemy side)
function spawnForce(list, owner, base, dir){
  if (!list) return; let i = 0;
  for (const grp of list){ for (let k=0;k<grp.n;k++){
    const x = base.x + dir*5 + (i%4-1.5)*3.2, z = base.z + (Math.floor(i/4)+1)*3.2*dir;
    S.spawnUnit(grp.type, owner, x, z); i++;
  } }
}
function initCampaignRuntime(def, idx){
  const fails = (def.fail||[]).map(f=>({ spec:f, failed:false }));
  if ((def.protect||[]).length){                                      // a defend-target implies a "if it dies you lose" fail
    const label = def.protect.map(p=>p.label).join(', ');
    fails.push({ spec:{ kind:'protectDead', text:`Защити: ${label}` }, failed:false });
  }
  const mp = missionPosition(idx);   // position WITHIN this mission's chapter (campaigns are independent)
  return { idx, id:def.id, def, t:0, startKills:S.state.stats.kills, total:mp.total,
    name:def.name, pos:mp.pos, last:mp.last, chapterName:mp.chapterName, nextIdx:mp.nextIdx,
    objs:(def.objectives||[]).map(o=>({ spec:o, done:false })),
    fails, protectees:[], bonusGold:0, fired:{}, result:null };
}
// START a campaign mission — mirrors chooseHero's skirmish path, then layers preset forces + objectives
function chooseMission(idx){
  const def = CAMPAIGN[idx]; if (!def) return;
  chosenMission = idx; chosenMode = 'campaign';
  document.body.classList.remove('mode-skirmish','mode-moba','mode-td','mode-campaign');
  document.body.classList.add('mode-campaign');                       // campaign uses the RTS command card (like skirmish)
  clearTdRoad(); tdActive = false;
  const mapDef = SKIRMISH_MAPS[def.map] || SKIRMISH_MAPS.valley;
  const cpb = mapDef.pb, ceb = mapDef.eb;                             // this mission's ACTUAL base coords (NOT the valley PB/EB globals — maps differ)
  S.state.mode = 'campaign'; S.resetWorld(); resetAI();
  buildSkirmishMap(mapDef);
  _builtSkirmishMap = null;                                           // we just built a campaign map → force a rebuild if skirmish is picked next
  S.setRace(PLAYER, def.race); S.setRace(ENEMY, def.enemyRace);
  S.setDifficulty(def.diff);
  if (def.player.gold != null) S.state.res[PLAYER].gold = def.player.gold;
  if (def.player.wood != null) S.state.res[PLAYER].wood = def.player.wood;
  const h = S.spawnUnit('hero', PLAYER, cpb.x + 2, cpb.z - 8, selectedHero); S.linkPick(h);
  let heroCarried = 0;                                               // chapter hero-carry: every CLASS keeps its own per-chapter journey (level/items/skills)
  const hsnap = campaignHeroSnap(def.chapter, h.heroClass);
  if (hsnap){ S.applyHeroSnapshot(h, hsnap); heroCarried = hsnap.level;
    if (hsnap.ult && chosenUlt !== hsnap.ult && h.skillLvl && h.skillLvl[hsnap.ult]){   // switching ult: REFUND ranks spent on the banked one (they'd be uncastable orphans otherwise)
      h.skillPts = (h.skillPts||0) + h.skillLvl[hsnap.ult]; delete h.skillLvl[hsnap.ult];
    }
  }
  S.setHeroUltimate(h, chosenUlt);                                   // AFTER the snapshot — the hub's ult pick wins over the banked one
  spawnForce(def.player.units, PLAYER, cpb, -1);
  spawnForce(def.enemy.units,  ENEMY,  ceb,  1);
  const carry = campaignCarryGold(def.chapter);                      // bonus gold from optional objectives in the previous mission OF THIS CHAPTER
  if (carry > 0) S.state.res[PLAYER].gold += carry;
  S.state.campaign = initCampaignRuntime(def, idx);
  S.state.campaign.carried = carry;
  S.state.campaign.heroCarried = heroCarried;                        // briefing shows the continued hero's level
  for (const p of (def.protect || [])){                              // defend-targets: spawn the ally and tag it so the protectDead fail can watch it
    const u = S.spawnUnit(p.type, PLAYER, cpb.x + (p.dx||4), cpb.z + (p.dz||4), undefined);
    if (u){ u._protect = true; u._protectLabel = p.label; u.stance = 'hold'; S.state.campaign.protectees.push(u); }
  }
  // post-mission overlay buttons (wired here so they capture this mission's index)
  window.__cpRetry = () => chooseMission(idx);
  window.__cpNext  = () => chooseMission(missionPosition(idx).nextIdx);   // next mission IN THE SAME CHAPTER
  focusOn(cpb.x, cpb.z);
  const dl = $id('dialogue'); if (dl){ dl.classList.remove('show'); dl.innerHTML = ''; } if (_dlgTimer){ clearTimeout(_dlgTimer); _dlgTimer = null; }   // no stale dialogue from a previous mission
  const ov = $id('overlay'); if (ov) ov.style.display = 'none';   // clear any leftover victory/defeat card from the previous mission
  const hp = $id('heropick'); if (hp) hp.style.display = 'none';
  setTimeOfDay(def.tod || 'day');        // per-mission time-of-day (dawn assaults, the night before the Rift)
  setWeather(def.weather || 'clear');   // per-mission atmosphere (ashen wastes, misty groves, the storm at the Rift)
  startAmbient(); startMusic(); setMobilePlaying(true); clearSel(); updateCard();
  renderObjectives();
  showBriefing(def);
}
// advance timed triggers + evaluate objectives/fails; the mission OWNS S.state.status in campaign mode
function tickCampaign(dt){
  const c = S.state.campaign; if (!c || S.state.status !== 'play') return;
  c.t += dt;
  const trigs = c.def.triggers || [];
  for (let i=0;i<trigs.length;i++){ if (!c.fired[i] && c.t >= trigs[i].at){ c.fired[i] = true; fireTrigger(trigs[i]); } }
  // fails first — losing your base / a protect-target ends the mission immediately
  for (const f of c.fails){ if (!f.failed && evalFail(f.spec, c)){ f.failed = true; c.result = 'lost'; S.state.status = 'lost'; return; } }
  let allDone = true;
  for (const o of c.objs){
    if (!o.done && evalObjective(o.spec, c)){
      o.done = true;
      if (o.spec.optional && o.spec.reward && o.spec.reward.gold){     // bonus objective complete → bank gold for the next mission
        c.bonusGold += o.spec.reward.gold;
        S.state.announce = { text:`★ Бонус: +${o.spec.reward.gold} золота к след. миссии`, color:'#ffd24a', owner:PLAYER, age:0 }; sfx('coin');
      }
    }
    if (!o.done && !o.spec.optional) allDone = false;                  // optional objectives never block victory
  }
  if (allDone && c.objs.length){
    c.result = 'won'; S.state.status = 'won'; markMissionComplete(c.id);
    setCampaignCarry(c.def.chapter, c.last ? 0 : (c.bonusGold || 0));   // overwrite this CHAPTER's carry: banks the bonus AND consumes what we spent on entry; the finale CLEARS it so replaying the last mission can't re-grant a stale bonus forever
    for (const tp of S.state.talentPending){                            // a talent still unpicked at the win would be forfeited for the whole chapter (the popup dies with the mission) — auto-pick the first option
      const tier = TALENTS.find(tt => tt.level === tp.level);
      if (tier) S.applyTalent(tp.hero, tp.level, tier.choices[0].key);
    }
    S.state.talentPending.length = 0;
    { const ph = S.playerHero();                                        // bank the hero so the chapter's next mission continues it (alive, or from the death snapshot; neither → keep the previous bank)
      const hs = S.heroCarrySnapshot((ph && ph.alive) ? ph : S.state.deadHero[PLAYER]);
      if (hs){ hs.pos = c.pos;                                          // chapter position rides with the bank: replaying an EARLIER mission (NG+ fun) must never feed the carry forward — only wins at or past the banked position overwrite
        const prev = campaignHeroSnap(c.def.chapter, hs.heroClass);
        if (!(prev && (prev.pos||0) > c.pos)) setCampaignHeroSnap(c.def.chapter, hs.heroClass, hs); } }
  }
}
function evalObjective(spec, c){
  switch (spec.kind){
    case 'razeEnemyKeep': return enemyKeepCount() === 0;
    case 'survive':       return c.t >= spec.sec;
    case 'killN':         return (S.state.stats.kills - c.startKills) >= spec.n;
    case 'buildN':        return playerBuildingN(spec.type) >= spec.n;
    case 'haveN':         return playerUnitN(spec.type) >= spec.n;
    case 'collectGold':   return S.state.res[PLAYER].gold >= spec.n;
    case 'reach': { const h = S.playerHero(); return !!h && Math.hypot(h.mesh.position.x-spec.x, h.mesh.position.z-spec.z) <= (spec.r||10); }
    case 'protect': return (c.protectees||[]).length > 0 && c.protectees.every(u => u.alive);   // maintained while every defend-target lives
    default: return false;
  }
}
function evalFail(spec, c){
  switch (spec.kind){
    case 'keepLost':    return playerKeepCount() === 0;
    case 'timeout':     return c.t >= spec.sec;
    case 'protectDead': return (c.protectees||[]).some(u => !u.alive);   // any defend-target dead → mission failed
    default: return false;
  }
}
function fireTrigger(tr){
  const c = S.state.campaign;
  const mapDef = (c && SKIRMISH_MAPS[c.def.map]) || SKIRMISH_MAPS.valley;
  const cpb = mapDef.pb, ceb = mapDef.eb;                            // resolve THIS mission's bases (maps differ — don't use the valley PB/EB globals)
  switch (tr.kind){
    case 'announce': S.state.announce = { text:tr.text, color:tr.color||'#ffd24a', owner:PLAYER, age:0 }; sfx('done'); break;
    case 'dialogue': showDialogue(tr.who, tr.text, tr.color, tr.dur); break;   // cinematic character line
    case 'reveal':   fogReveal(tr.x, tr.z, tr.r||30); break;
    case 'spawnEnemy': {
      const fr = tr.front != null ? tr.front : 0.5;                   // 0 = enemy base, 1 = player base
      const fx = ceb.x + (cpb.x - ceb.x)*fr, fz = ceb.z + (cpb.z - ceb.z)*fr;
      let i = 0;
      for (const g of (tr.units||[])) for (let k=0;k<g.n;k++){
        const u = S.spawnUnit(g.type, ENEMY, fx + (i%4-1.5)*3, fz + Math.floor(i/4)*3);
        if (u){ u.attackMove = true; u.tx = cpb.x; u.tz = cpb.z; u.st = 'move'; }   // initial push toward the player base (enemy AI may re-task later)
        i++;
      }
      if (tr.text) S.state.announce = { text:tr.text, color:'#ff9a6a', owner:PLAYER, age:0 };
      break;
    }
    case 'reinforce': {
      let i = 0;
      for (const g of (tr.units||[])) for (let k=0;k<g.n;k++){ S.spawnUnit(g.type, PLAYER, cpb.x + 6 + (i%4)*3, cpb.z - 6 - Math.floor(i/4)*3); i++; }
      if (tr.gold) S.state.res[PLAYER].gold += tr.gold;
      if (tr.wood) S.state.res[PLAYER].wood += tr.wood;
      S.state.announce = { text:tr.text||'Подкрепление прибыло', color:'#7fe0a0', owner:PLAYER, age:0 }; sfx('level');
      break;
    }
  }
}
function objectiveProgress(spec, c){
  switch (spec.kind){
    case 'survive':     return `${Math.min(spec.sec, Math.floor(c.t))}/${spec.sec}с`;
    case 'killN':       return `${Math.min(spec.n, S.state.stats.kills - c.startKills)}/${spec.n}`;
    case 'haveN':       return `${Math.min(spec.n, playerUnitN(spec.type))}/${spec.n}`;
    case 'buildN':      return `${Math.min(spec.n, playerBuildingN(spec.type))}/${spec.n}`;
    case 'collectGold': return `${Math.min(spec.n, Math.floor(S.state.res[PLAYER].gold))}/${spec.n}`;
    default: return '';
  }
}
function renderObjectives(){
  const el = $id('objectives'); if (!el) return;
  const c = S.state.campaign;
  if (!c || S.state.mode !== 'campaign'){ el.style.display = 'none'; return; }
  const rows = c.objs.map(o => ({
    text: (o.spec.optional ? '★ ' : '') + o.spec.text + (o.spec.optional ? ' (бонус)' : ''),
    state: o.done ? 'done' : 'active', progress: objectiveProgress(o.spec, c),
  }));
  // standing defend-targets: shown while alive (○), failed (✕) once any dies
  for (const u of (c.protectees || [])) rows.push({ text: `🛡 Защити: ${u._protectLabel || ''}`, state: u.alive ? 'active' : 'failed' });
  for (const f of c.fails) if (f.failed && f.spec.kind !== 'protectDead') rows.push({ text:f.spec.text, state:'failed' });
  el.innerHTML = objectivesHTML('ЗАДАЧИ', rows);
  el.style.display = 'block';
}
// transient cinematic dialogue line (speaker + text), auto-dismissing
let _dlgTimer = null;
function showDialogue(who, text, color, dur){
  const el = $id('dialogue'); if (!el) return;
  el.innerHTML = `<div class="dlg-card"><div class="dlg-who" style="color:${color||'#ffd24a'}">${who||''}</div><div class="dlg-tx">${text||''}</div></div>`;
  el.classList.add('show');
  if (_dlgTimer) clearTimeout(_dlgTimer);
  _dlgTimer = setTimeout(() => el.classList.remove('show'), dur || 6500);
}
function showBriefing(def){
  const el = $id('briefing'); if (!el || window.__noBrief) return;       // tests skip the briefing (keep the sim running)
  const idx = CAMPAIGN.indexOf(def);
  const objRows = (def.objectives||[]).map(o => ({ text:(o.optional?'★ ':'') + o.text + (o.optional?' (бонус)':''), state:'active' }));
  for (const p of (def.protect||[])) objRows.push({ text:`🛡 Защити: ${p.label}`, state:'active' });
  const carry = (S.state.campaign && S.state.campaign.carried) || 0;
  const carryLine = carry > 0 ? `<div class="brf-carry">💰 Бонус с прошлой миссии: +${carry} золота</div>` : '';
  const hc = (S.state.campaign && S.state.campaign.heroCarried) || 0;
  const heroLine = hc > 0 ? `<div class="brf-carry">🧙 Герой главы продолжает путь — уровень ${hc}</div>` : '';   // >0: a carried L1 hero still has items/skills worth announcing
  const mp = missionPosition(idx);
  el.innerHTML = `<div class="brf-card">
    <div class="brf-no">${mp.chapterName} · МИССИЯ ${mp.pos+1} / ${mp.total}</div>
    <h2 class="brf-name">${def.name}</h2>
    <div class="brf-sub">${def.subtitle}</div>
    <div class="brf-body">${def.briefing.map(p=>`<p>${p}</p>`).join('')}</div>
    <div class="brf-obj">${objectivesHTML('ЗАДАЧИ', objRows)}</div>${carryLine}${heroLine}
    <button class="brf-go">НАЧАТЬ ⚔</button></div>`;
  S.state.paused = true; el.style.display = 'flex';
  el.querySelector('.brf-go').onclick = () => { el.style.display = 'none'; S.state.paused = false; };
}

// ============ ACCOUNT → MENU → LOBBY → ROOM → MATCH ============
const $id = id => document.getElementById(id);
const hideScreens = () => { stopTips(); ['nick','auth','menu','lobby','room','heropick','friends'].forEach(s => { const e=$id(s); if (e){ e.style.display='none'; e.classList.remove('show'); } }); };
let online = false;

// ---- NICKNAME (retro-TV entry) ----
let _nickWired = false;
function paintNick(v){
  const wrap = $id('tv-text'), line = $id('tv-line'); if (!wrap || !line) return;
  if (v){ line.textContent = v; wrap.classList.remove('empty'); }
  else  { line.textContent = ''; wrap.classList.add('empty'); }   // empty TV — just the blinking caret, no ghost text
}
function translateNick(){
  const lb=$id('nick-label'); if (lb) lb.textContent = t('ENTER YOUR NICKNAME');
  const ip=$id('nick-input'); if (ip) ip.placeholder = t('type here…');
  const go=$id('nick-go'); if (go) go.textContent = t('ENTER') + ' ▸';
}
function confirmNick(){
  const ip = $id('nick-input'); if (!ip) return;
  const v = (ip.value||'').replace(/\s+/g,' ').trim().slice(0,16);
  if (v.length < 2){ const go=$id('nick-go'); if (go){ go.classList.remove('shake'); void go.offsetWidth; go.classList.add('shake'); } ip.focus(); return; }
  try { localStorage.setItem('so_nick', v); } catch(e){}
  net.setName(v); account.rename(v);                 // persist as the player's display name
  const rn = $id('au-name'); if (rn) rn.value = v;    // prefill the register form too
  if (account.isLoggedIn()) showMenu(); else showAuth();
}
function showNick(){
  hideScreens(); const n=$id('nick'); if (!n){ if (account.isLoggedIn()) showMenu(); else showAuth(); return; }
  const ip = $id('nick-input');
  if (!_nickWired){ _nickWired = true;
    ip.addEventListener('input', () => paintNick(ip.value.replace(/\s+/g,' ').trim()));
    ip.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); confirmNick(); } });
    $id('nick-go').onclick = confirmNick;
  }
  ip.value = '';            // always start blank so the player types their nick from scratch
  paintNick('');
  translateNick();
  n.classList.add('show'); n.style.display='flex';
  setTimeout(() => { try { ip.focus(); ip.select(); } catch(e){} }, 60);
}

// ---- AUTH ----
let _authWired = false, _authTab = 'login';
function showAuth(){
  hideScreens(); const a=$id('auth'); if (!a) return;
  if (!_authWired){ _authWired = true;
    a.querySelectorAll('.au-tab').forEach(tb => tb.onclick = () => { _authTab=tb.dataset.tab;
      a.querySelectorAll('.au-tab').forEach(x=>x.classList.toggle('on', x===tb));
      $id('au-name-wrap').style.display = _authTab==='reg' ? 'block' : 'none';
      $id('au-err').textContent=''; translateAuth(); });
    $id('au-submit').onclick = async () => {
      const email=$id('au-email').value, pass=$id('au-pass').value, name=$id('au-name').value;
      $id('au-err').textContent = 'Connecting…';
      let r = null, viaServer = false;
      if (window.SO_SERVER){ net.setServer(window.SO_SERVER);
        try { r = await (_authTab==='reg' ? net.registerOnline(email,pass,name) : net.loginOnline(email,pass)); viaServer = true; }
        catch(e){ r = null; }   // server unreachable → fall back to local accounts (offline play still works)
      }
      if (r && r.error){ $id('au-err').textContent = r.error; return; }
      if (!r){ viaServer = false; net.setServer(null);   // local fallback
        r = _authTab==='reg' ? account.register(email,pass,name) : account.login(email,pass);
        if (r.error){ $id('au-err').textContent = r.error; return; } }
      account.setSession(r.user); net.setName(r.user.name);
      online = viaServer;        // signed in on the server → default to ONLINE; offline fallback → OFFLINE
      $id('au-err').textContent = ''; showMenu();
    };
  }
  a.classList.add('show'); a.style.display='flex';
  translateAuth();   // render the entry screen in the saved language
}

// ---- MAIN MENU (online/offline toggle) ----
let _menuWired = false;
const RANK_TIERS = ['Bronze','Silver','Gold','Platinum','Diamond','Master','Grandmaster'];
function refreshMenu(){
  const u = account.currentUser(); if (u) $id('mn-name').textContent = u.name;
  $id('mn-toggle').classList.toggle('online', online);
  $id('mn-status').textContent = online ? 'Online — play with other people (bots fill empty slots)' : 'Offline — play vs bots';
  const pf = $id('mn-profile');
  if (pf){ let mmr=200, w=0, l=0; try { mmr=parseInt(localStorage.getItem('so_mmr')||'200')||200; w=parseInt(localStorage.getItem('so_wins')||'0')||0; l=parseInt(localStorage.getItem('so_losses')||'0')||0; } catch(e){}
    const tier = RANK_TIERS[Math.max(0, Math.min(RANK_TIERS.length-1, Math.floor(mmr/100)))];
    pf.innerHTML = `<span class="rk">🏅 ${tier}</span><span>${mmr} MMR</span><span class="wl">${w}W · ${l}L</span>`; }
}
function showMenu(){
  hideScreens(); const m=$id('menu'); if (!m) return;
  net.setName((account.currentUser()||{}).name || 'You');
  if (!_menuWired){ _menuWired = true;
    $id('mn-toggle').onclick = () => { online=!online; net.setServer(online ? (window.SO_SERVER||null) : null); refreshMenu(); };
    $id('mn-logout').onclick = () => { account.logout(); showAuth(); };
    $id('mn-play').onclick = () => { if (online) showLobby(); else { hideScreens(); showHeroPick(); } };
    const fb = $id('mn-friends'); if (fb) fb.onclick = () => showFriends();
  }
  wireFriends();   // attach social listeners early so requests/messages light up the badge even before the panel is opened
  if (net.socialAvailable() && net.hasSession()) net.refreshFriends();
  refreshMenu(); updateFriendBadge(); m.classList.add('show'); m.style.display='flex';
}

// ---- FRIENDS + CHAT (online social layer) ----
let _friendsWired = false, _social = { friends: [], requests: [] };
let _chatPeer = null, _chatPeerName = '', _chats = {}, _unread = {}, _friendsOpen = false;
const myEmail = () => ((account.currentUser()||{}).email || '').toLowerCase();
const friendName = email => { const f = _social.friends.find(x=>x.email===email); return f ? f.name : (email||'').split('@')[0]; };
function totalUnread(){ return Object.values(_unread).reduce((a,b)=>a+(b||0),0); }
function updateFriendBadge(){
  const badge = $id('mn-fbadge'); if (!badge) return;
  const n = totalUnread() + (_social.requests||[]).length;
  badge.style.display = n>0 ? 'inline-block' : 'none'; badge.textContent = String(n);
}
function setFMsg(text, isErr){ const el=$id('fr-msg'); if (el){ el.textContent = text||''; el.style.color = isErr ? '#ff9ca0' : '#9ec7ff'; } }
// one-time wiring of net listeners + DOM handlers (kept alive across panel open/close so pushes always land)
function wireFriends(){
  if (_friendsWired) return; _friendsWired = true;
  net.on('friends', d => { _social = { friends: d.friends||[], requests: d.requests||[] };
    if (_friendsOpen) renderFriends(); updateFriendBadge(); });
  net.on('chat', m => {
    const peer = m.with; (_chats[peer] ||= []).push({ from: m.from, fromName: m.fromName, text: m.text, ts: m.ts });
    const focused = _friendsOpen && _chatPeer === peer;
    if (m.from !== myEmail() && !focused){ _unread[peer] = (_unread[peer]||0) + 1; }
    if (focused) renderChatLog(); else if (_friendsOpen) renderFriends();
    updateFriendBadge();
  });
  net.on('chathistory', d => { _chats[d.with] = (d.msgs||[]).slice(); if (_friendsOpen && _chatPeer===d.with) renderChatLog(); });
  net.on('finfo', msg => setFMsg(msg, false));
  net.on('ferror', msg => setFMsg(msg, true));
  $id('fr-close').onclick = () => { _friendsOpen = false; showMenu(); };
  const addBtn = $id('fr-add-btn'), addInp = $id('fr-add-name');
  const doAdd = () => { const n=(addInp.value||'').trim(); if (!n) return; net.addFriend(n); addInp.value=''; };
  addBtn.onclick = doAdd; addInp.onkeydown = e => { if (e.key==='Enter') doAdd(); };
  const send = $id('fc-send'), txt = $id('fc-text');
  const doSend = () => { const t=(txt.value||'').trim(); if (!t || !_chatPeer) return;
    net.sendChat(_chatPeer, t);
    (_chats[_chatPeer] ||= []).push({ from: myEmail(), fromName: 'You', text: t, ts: Date.now() });
    txt.value=''; renderChatLog(); };
  send.onclick = doSend; txt.onkeydown = e => { if (e.key==='Enter') doSend(); };
}
async function showFriends(){
  hideScreens(); wireFriends(); _friendsOpen = true;
  const f = $id('friends'); if (f){ f.style.display='flex'; f.classList.add('show'); }
  const st = $id('fr-status'); setFMsg('', false);
  if (!net.socialAvailable()){
    if (st) st.textContent = 'Friends & chat need the online server — turn ON ONLINE in the menu first.';
    _social = { friends: [], requests: [] }; renderFriends(); return;
  }
  if (st) st.textContent = 'Connecting…';
  if (!net.hasSession()){ const c = account.credentials();
    if (c && c.pass){ const r = await net.ensureAuth(c.email, c.pass, c.name);
      if (r.error){ if (st) st.textContent = 'Offline — ' + r.error; renderFriends(); return; } } }
  await net.connect((account.currentUser()||{}).name || 'You').catch(()=>{});
  if (st) st.textContent = 'Add friends by nickname. Green dot = online. Click a friend to chat.';
  net.refreshFriends(); renderFriends();
}
function frRow(u, opts){
  const row = document.createElement('div');
  row.className = 'fr-row' + (u.online?' on':'') + (opts.sel?' sel':'');
  const tier = ['Bronze','Silver','Gold','Platinum','Diamond','Master','Grandmaster'][Math.max(0,Math.min(6,Math.floor((u.mmr||1000)/100)))];
  row.innerHTML = `<span class="dot"></span><div><div class="nm">${u.name}</div><div class="sub">${u.online?'online':'offline'} · ${tier}</div></div>`;
  const rt = document.createElement('div'); rt.className='rt'; row.appendChild(rt);
  opts.actions(rt, row);
  return row;
}
function renderFriends(){
  const reqWrap = $id('fr-requests'); const list = $id('fr-list');
  if (!reqWrap || !list) return;
  // incoming requests
  reqWrap.innerHTML = '';
  if ((_social.requests||[]).length){
    const h = document.createElement('div'); h.className='fr-reqhead'; h.textContent = `REQUESTS (${_social.requests.length})`; reqWrap.appendChild(h);
    for (const u of _social.requests){
      const row = frRow(u, { actions: rt => {
        const ok=document.createElement('div'); ok.className='fr-mini ok'; ok.textContent='Accept'; ok.onclick=e=>{ e.stopPropagation(); net.acceptFriend(u.email); };
        const no=document.createElement('div'); no.className='fr-mini no'; no.textContent='✕'; no.onclick=e=>{ e.stopPropagation(); net.declineFriend(u.email); };
        rt.append(ok, no); } });
      reqWrap.appendChild(row);
    }
  }
  // friends list
  list.innerHTML = '';
  if (!(_social.friends||[]).length){
    const e = document.createElement('div'); e.className='fr-empty';
    e.textContent = net.socialAvailable() ? 'No friends yet — add someone by their nickname above.' : 'Go online to use friends & chat.';
    list.appendChild(e); return;
  }
  for (const u of _social.friends){
    const row = frRow(u, { sel: u.email===_chatPeer, actions: rt => {
      if (_unread[u.email]){ const b=document.createElement('div'); b.className='fr-unread'; b.textContent=String(_unread[u.email]); rt.appendChild(b); }
      const rm=document.createElement('div'); rm.className='fr-mini no'; rm.textContent='Remove'; rm.title='Remove friend';
      rm.onclick=e=>{ e.stopPropagation(); if (confirm('Remove '+u.name+' from friends?')){ net.removeFriend(u.email); if (_chatPeer===u.email) closeChat(); } };
      rt.appendChild(rm); } });
    row.onclick = () => openChat(u.email, u.name);
    list.appendChild(row);
  }
}
function closeChat(){ _chatPeer=null; const head=$id('fc-head'); if (head){ head.className='fc-head'; head.innerHTML='<span>Select a friend to start chatting</span>'; }
  const log=$id('fc-log'); if (log) log.innerHTML='<div class="fc-empty">No conversation open</div>';
  const t=$id('fc-text'); if (t){ t.disabled=true; t.value=''; } }
function openChat(email, name){
  _chatPeer = email; _chatPeerName = name; _unread[email] = 0; updateFriendBadge();
  const u = _social.friends.find(x=>x.email===email) || { online:false };
  const head = $id('fc-head'); if (head){ head.className = 'fc-head' + (u.online?' on':''); head.innerHTML = `<span class="dot"></span><span>${name}</span>`; }
  const t = $id('fc-text'); if (t){ t.disabled=false; t.focus(); }
  net.loadChat(email);                 // pull recent history from the server
  renderChatLog(); renderFriends();    // re-render list so the selected row highlights + unread clears
}
function renderChatLog(){
  const log = $id('fc-log'); if (!log) return;
  const msgs = _chats[_chatPeer] || [];
  if (!msgs.length){ log.innerHTML = '<div class="fc-empty">No messages yet — say hi 👋</div>'; return; }
  log.innerHTML = '';
  const me = myEmail();
  for (const m of msgs){
    const b = document.createElement('div'); b.className = 'fc-bub ' + (m.from===me ? 'out' : 'in');
    const d = new Date(m.ts||Date.now()); const hh = String(d.getHours()).padStart(2,'0'), mm = String(d.getMinutes()).padStart(2,'0');
    b.innerHTML = `${escapeHtml(m.text)}<span class="tm">${hh}:${mm}</span>`;
    log.appendChild(b);
  }
  log.scrollTop = log.scrollHeight;
}
function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ---- LOBBY (list of open games) ----
let _lobbyWired = false;
async function showLobby(){
  hideScreens(); const lob=$id('lobby'); if (!lob) return;
  if (!_lobbyWired){ _lobbyWired = true;
    net.on('games', renderLobby);
    net.on('room', renderRoom);
    net.on('start', e => startFromRoom(e.roster, e.hostId, e.reconnect));
    $id('lb-create').onclick = () => net.createRoom('Rift Clash', 5);     // 5v5 room
    { const c3 = $id('lb-create3'); if (c3) c3.onclick = () => net.createRoom('Rift Clash', 3); }   // 3v3 room
    const qm = $id('lb-quick'); if (qm) qm.onclick = () => net.autoConnect();   // join the fullest open game, else create one
    $id('lb-refresh').onclick = () => net.connect((account.currentUser()||{}).name).then(()=>renderLobby(net.listGames())).catch(()=>{});
    $id('lb-back').onclick = () => showMenu();
  }
  lob.style.display='flex';
  const st = $id('lb-status'); if (st) st.textContent = 'Connecting…';
  // make sure we actually have an authenticated server session before listing (else create/join silently no-op)
  if (net.isOnline() && !net.hasSession()){
    const c = account.credentials();
    if (c && c.pass){ const r = await net.ensureAuth(c.email, c.pass, c.name);
      if (r.error && st) st.textContent = 'Offline — ' + r.error + ' (creating a game makes a vs-bots match)'; }
  }
  net.connect((account.currentUser()||{}).name || 'You').then(() => renderLobby(net.listGames()))
    .catch(() => { if (st) st.textContent = 'Could not reach the server — you can still create a vs-bots game'; });
}
function renderLobby(games){
  const list = $id('lb-list'); if (!list || $id('lobby').style.display==='none') return;
  list.innerHTML = '';
  for (const g of (games||[])){
    const row = document.createElement('div'); row.className = 'lb-row';
    row.innerHTML = `<div><div class="map">${g.map}</div><div class="meta">${g.mode.toUpperCase()} · host ${g.host}</div></div>`
      + `<div class="pc"><b>${g.players}</b>/${g.cap}</div><div class="join">Join</div>`;
    row.onclick = () => net.joinRoom(g.id);
    list.appendChild(row);
  }
  const st = $id('lb-status');
  if (st) st.textContent = net.isOnline() ? `Online · ${(games||[]).length} open games`
    : 'Local lobby — join or create; empty slots fill with bots';
}

// ---- ROOM (slots, pick race/hero/skill, ready, host start) ----
let _roomWired = false;
function showRoom(){ hideScreens(); const r=$id('room'); if (r){ r.style.display='flex'; r.classList.add('show'); } }
function renderRoom(room){
  if (!room) return;
  showRoom();
  const teamEl = { A:$id('rm-teamA'), B:$id('rm-teamB') };
  teamEl.A.innerHTML=''; teamEl.B.innerHTML='';
  for (const s of room.slots){
    const row = document.createElement('div');
    row.className = 'rm-slot' + (s.isMe?' me':'') + (s.bot?' bot':'') + (s.ready?' ready':'');
    const hn = (HERO_CLASSES[s.hero]||{}).name || s.hero;
    row.innerHTML = `<div class="av">${s.bot?'🤖':'👤'}</div><div><div class="who">${s.name}${s.isHost?' 👑':''}</div><div class="pick">${(RACES[s.race]||{}).name||s.race} · ${hn}</div></div>`
      + (s.ready?'<div class="rdy">READY</div>':'');
    teamEl[s.team].appendChild(row);
  }
  // pick options (only meaningful for ME)
  const me = room.slots.find(s=>s.isMe) || {};
  const opts = (host, items, cur, label, onPick) => { const el=$id(host); el.innerHTML='';
    for (const it of items){ const o=document.createElement('div'); o.className='rm-opt'+(it.key===cur?' on':'');
      o.innerHTML = (it.icon?`<span class="ri" style="background-image:url('${it.icon}')"></span>`:'') + it.name;
      o.onclick = () => onPick(it.key); el.appendChild(o); } };
  opts('rm-race', RACE_PICKS.map(k=>({key:k,name:(RACES[k]||{}).name||k})), me.race, 'race', k=>net.setMyPick({race:k}));
  opts('rm-hero', HERO_PICKS.map(k=>({key:k,name:(HERO_CLASSES[k]||{}).name||k,icon:heroIconURL(HERO_CLASSES[k])})), me.hero, 'hero', k=>net.setMyPick({hero:k}));
  opts('rm-ult', ULTIMATE_PICKS.map(k=>({key:k,name:ULTIMATES[k].name,icon:skillIconURL(k,ULTIMATES[k].color,ULTIMATES[k].art)})), me.ult, 'ult', k=>net.setMyPick({ult:k}));
  // ready / start
  $id('rm-ready').textContent = me.ready ? '✓ Ready (tap to unready)' : "✓ I'm ready";
  $id('rm-ready').onclick = () => net.setMyReady(!me.ready);
  // switch side (PvP): jump to the other team — only while not yet ready, and only if that side has a free slot
  const sw = $id('rm-switch');
  if (sw){ const other = me.team==='B' ? 'A' : 'B';
    const canSwitch = !me.ready && room.slots.some(s => s.bot && s.team===other);
    sw.style.display = canSwitch ? 'block' : 'none';
    sw.textContent = me.team==='B' ? '⇄ To team A' : '⇄ To team B';
    sw.onclick = () => net.setMyTeam(other); }
  const startBtn = $id('rm-start'); startBtn.style.display = (room.hostMe && net.canStart()) ? 'block' : 'none';
  startBtn.onclick = () => net.startMatch();
  if (!_roomWired){ _roomWired = true; $id('rm-leave').onclick = () => { net.leaveGame(); showLobby(); }; }
}
function startFromRoom(roster, hostId, reconnect){
  hideScreens();
  const me = roster.find(s=>s.isMe) || roster[0];
  // RECONNECT into a match still running locally (a 'start' arriving mid-match is always a rejoin): DON'T rebuild — keep our hero's items/gold/skills, just re-attach the sync
  if ((reconnect || (S.state.mode==='moba' && S.state.status==='play'))){
    if (net.isOnline() && hostId && me.clientId) netsync.startNetSync(hostId, me.clientId);
    setMobilePlaying(true); return;
  }
  _matchRoster = roster;
  mobaArena = false;                        // online rooms are team modes, never the 1v1 arena
  mobaTeam = roster.length >= 8 ? 5 : 3;   // 10-slot room → 5v5 (full map, no timer); 6-slot → 3v3 (compact map + 12-min timer)
  chosenMode='moba'; chosenRace = me.race; chosenUlt = me.ult;
  chooseHero(me.hero);   // chooseHero's moba branch reads _matchRoster to spawn the exact line-up + tag heroes
  _matchRoster = null;
  if (net.isOnline() && hostId && me.clientId){ netsync.startNetSync(hostId, me.clientId); }   // begin in-match hero sync
}
// short RU blurbs so each option button explains itself at a glance
const MODE_INFO = { skirmish:{name:'Стратегия · RTS', desc:'Полноценная RTS: строй базу, обучай армию, снеси вражескую Ратушу'},
                    campaign:{name:'Кампания · 📜', desc:'Сюжетные миссии: три кампании по пять битв — люди, орда и эльфы'},
                    moba:{name:'Rift Clash · MOBA', desc:'Как в Доте: один герой, три линии башен, разрушь вражеский Алтарь'},
                    td:{name:'Tower Defense', desc:'Строй башни вдоль дороги и останови 100 волн монстров до твоего Ядра'} };
const RACE_INFO = { human:'Сбалансированная раса · уникум: Легионер (Т2) — СТРОЙ, −8% урона за каждого легионера рядом',
                    orc:'Орки — живучие, больше HP у воинов · уникум: Берсерк (Т2) — ЯРОСТЬ ниже 50% HP',
                    elf:'Эльфы — быстрые и манёвренные · уникум: Танцор глефы (Т2) — 30% уклонение' };
// build one self-describing option button (title + one-line description)
function optBtn(group, on, title, desc, onClick){
  const b = document.createElement('div'); b.className = 'diff-btn' + (on?' on':'');
  b.innerHTML = `<div class="bt">${title}</div>` + (desc?`<div class="bd">${desc}</div>`:'');
  b.onclick = () => { for (const c of group.children) c.classList.remove('on'); b.classList.add('on'); onClick(); };
  group.appendChild(b); return b;
}
// rotating gameplay tips on the hero-pick screen — surface deep mechanics players might miss
const TIPS = [
  { en:'Each race fields an exclusive T2 unit: the Human Legionnaire takes −8% damage per legionnaire beside it (so they fight in tight lines — but AoE/splash hits the whole rank); the Orc Berserker rages below 50% HP; the Elf Glaivedancer dodges 30% of physical hits — magic always connects.', ru:'У каждой расы свой уникум Т2: человеческий Легионер получает −8% урона за каждого легионера рядом (держите плотный строй — но AoE и осада бьют всю шеренгу); орочий Берсерк впадает в ярость ниже 50% HP; эльфийский Танцор глефы уклоняется от 30% физических атак — магия попадает всегда.' },
  { en:'RAMPAGE: a kill streak without dying grants escalating damage & attack speed. Snowball it — but one death resets it.', ru:'RAMPAGE: серия убийств без смерти даёт растущий бонус к урону и скорости атаки. Катись комом — но одна смерть обнуляет.' },
  { en:'Click a tower, then 🎯 to set its target: Closest, First, Last or Strongest.', ru:'Нажми на башню и 🎯, чтобы выбрать цель: Ближайший, Первый, Последний или Сильнейший.' },
  { en:'Sniper towers + the "Strongest" target mode snipe bosses from across the map.', ru:'Снайперские башни + режим цели «Сильнейший» снимают боссов через всю карту.' },
  { en:'Frost towers chill the horde so your other towers finish it — pair them up.', ru:'Морозные башни замедляют толпу, чтобы другие башни её добили — комбинируй.' },
  { en:'Splitter enemies burst into fast shards when killed — freeze them at a chokepoint.', ru:'Расщепители при смерти распадаются на быстрые осколки — морозь их в узком месте.' },
  { en:'Menders heal the whole wave — focus them down first (Soul Bolt or "Strongest" mode).', ru:'Лекари лечат всю волну — выбивай их первыми (Soul Bolt или режим «Сильнейший»).' },
  { en:'Toggle ♾ Endless in Tower Defense to push past wave 100 for a personal best.', ru:'Включи ♾ Endless в Tower Defense, чтобы пройти за 100-ю волну на рекорд.' },
  { en:'Overcharge makes all your towers fire ~2.5× faster for 6s — save it for a boss wave.', ru:'Overcharge ускоряет все твои башни в ~2.5× на 6с — береги его на босс-волну.' },
  { en:'Buyback: spend gold to respawn your hero instantly and defend your base.', ru:'Выкуп: потрать золото, чтобы мгновенно возродить героя и отбить базу.' },
  { en:'Combine two components at the Merchant into a recipe item — cheaper and frees a slot.', ru:'Скомбинируй два компонента у торговца в рецептовый предмет — дешевле и освобождает слот.' },
  { en:'Harbinger drags foes into a frozen rift; Singularity ult gathers them — then nuke the clump.', ru:'Harbinger стягивает врагов в ледяной разлом; ульта Singularity собирает их — потом бей по куче.' },
  { en:'Revenant\'s Soul Siphon heals him from the damage he deals — sustain in the thick of it.', ru:'Soul Siphon у Revenant лечит его от нанесённого урона — живучесть в гуще боя.' },
  { en:'Build Ballistas for anti-air: they shoot down flyers and batter buildings.', ru:'Строй Баллисты против авиации: сбивают летающих и крушат постройки.' },
  { en:'Control groups: Ctrl+1..9 to assign a selection, press the number to reselect it.', ru:'Группы: Ctrl+1..9 — назначить выделение, нажми цифру — снова выбрать его.' },
  { en:'War Horn buffs nearby allies; Soul Bolt nukes a single target — buy them at the Merchant.', ru:'War Horn усиливает союзников рядом; Soul Bolt бьёт одну цель — покупай у торговца.' },
];
function tipText(i){ const tp = TIPS[((i % TIPS.length) + TIPS.length) % TIPS.length]; return getLang()==='ru' ? tp.ru : tp.en; }
let _tipI = 0, _tipTimer = null;
function showTip(){ const el = document.getElementById('hp-tip'); if (!el) return;
  el.style.opacity = '0'; setTimeout(() => { el.textContent = '💡 ' + tipText(_tipI++); el.style.opacity = '1'; }, 180); }
function startTips(){ _tipI = (Date.now()/1000|0) % TIPS.length; showTip(); if (_tipTimer) clearInterval(_tipTimer); _tipTimer = setInterval(showTip, 7000); }
function stopTips(){ if (_tipTimer){ clearInterval(_tipTimer); _tipTimer = null; } }
function showHeroPick(){
  const $sec = id => document.getElementById(id);
  const syncSections = () => {   // show only the sections that matter for the chosen mode
    const td = chosenMode==='td', moba = chosenMode==='moba', sk = chosenMode==='skirmish', camp = chosenMode==='campaign';
    const cs = $sec('hp-campaign-sec'); if (cs) cs.style.display = camp ? 'flex' : 'none';
    $sec('hp-skmap-sec').style.display = sk ? 'flex' : 'none';
    { const ws = $sec('hp-weather-sec'); if (ws) ws.style.display = sk ? 'flex' : 'none'; }   // weather picker — skirmish only (campaign weather is scripted per mission)
    { const ts = $sec('hp-tod-sec'); if (ts) ts.style.display = sk ? 'flex' : 'none'; }   // time-of-day picker — skirmish only
    $sec('hp-tdmap-sec').style.display = td ? 'flex' : 'none';
    $sec('hp-race-sec').style.display  = (td || camp) ? 'none' : 'flex';   // campaign fixes race + difficulty per mission
    $sec('hp-diff-sec').style.display  = (td || camp) ? 'none' : 'flex';
    $sec('hp-ult-sec').style.display   = td ? 'none' : 'flex';
    $sec('hp-hero-sec').style.display  = td ? 'none' : 'flex';             // campaign still lets you pick your commander hero
    const lb = $sec('hp-launch'); if (lb){ lb.textContent = td ? 'ЗАЩИЩАТЬ 🏰' : camp ? 'НА ЗАДАНИЕ 📜' : 'В БОЙ ⚔'; lb.disabled = false; }
  };
  const mr = $sec('hp-mode');
  if (mr){ mr.innerHTML = '';
    // modes: 5v5 (full lane map), 3v3 (compact, faster), 1v1 Arena (tiny duel pit, first to 8 kills)
    const TEAM_MODES = [
      { team:5, arena:false, name:'5 × 5 · Rift Clash', desc:'Командный бой 5 на 5 на полной карте — три линии, разрушь вражеский Алтарь' },
      { team:3, arena:false, name:'3 × 3 · Blitz',      desc:'Быстрый бой 3 на 3: компактная карта и ускоренный темп' },
      { team:1, arena:true,  name:'1 × 1 · Arena',      desc:'Дуэль на маленькой карте: без башен и крипов, возрождение после смерти — до 8 побед' },
    ];
    for (const tm of TEAM_MODES){
      const on = chosenMode==='moba' && !!mobaArena===tm.arena && mobaTeam===tm.team;
      optBtn(mr, on, tm.name, tm.desc, () => { chosenMode='moba'; mobaTeam=tm.team; mobaArena=tm.arena; syncSections(); renderHeroes(); });
    }
    optBtn(mr, false, '🌐 Мультиплеер', 'Онлайн-лобби — игра против друзей или ботов', () => showLobby());
  }
  const cpRow = $sec('hp-campaign');
  if (cpRow){ cpRow.innerHTML = '';
    const done = campaignProgress();
    for (const ch of CHAPTERS){                                       // independent campaigns (one per race), each grouped under a header
      const list = chapterMissions(ch.id);
      const doneCount = list.filter(x => done.includes(x.mission.id)).length;
      const head = document.createElement('div'); head.className = 'cp-chapter';
      head.innerHTML = `<span class="cp-ch-ic">${ch.icon}</span> ${ch.name} <span class="cp-ch-sub">${ch.sub} · ${doneCount}/${list.length}</span>`;
      cpRow.appendChild(head);
      list.forEach((x, j) => {
        const m = x.mission, i = x.idx;
        const unlocked = isMissionUnlocked(i, done), complete = done.includes(m.id);
        const label = `${complete ? '✓ ' : ''}${j+1}. ${m.name}`;
        const desc  = unlocked ? m.subtitle : '🔒 Сначала пройди предыдущую миссию';
        const b = optBtn(cpRow, i===chosenMission, label, desc, () => { if (unlocked){ chosenMission = i; renderHeroes(); } else { showHeroPick(); } });   // re-render: the carry badge follows the selected mission's chapter
        if (!unlocked && b){ b.classList.add('locked'); b.style.opacity = '0.5'; }
      });
    }
  }
  const skRow = $sec('hp-skmap');
  if (skRow){ skRow.innerHTML = '';
    for (const mk of ['duel','valley','frontier','goldrush','ironpass']){ const M = SKIRMISH_MAPS[mk];
      optBtn(skRow, mk===chosenSkirmishMap, `${M.name} · ${M.size}`, M.desc, () => { chosenSkirmishMap = mk; }); } }
  const wxRow = $sec('hp-weather');
  if (wxRow){ wxRow.innerHTML = '';
    for (const w of WEATHER_OPTS) optBtn(wxRow, w.k===chosenWeather, `${w.icon} ${t(w.label)}`, '', () => { chosenWeather = w.k; }); }
  const todRow = $sec('hp-tod');
  if (todRow){ todRow.innerHTML = '';
    for (const w of TOD_OPTS) optBtn(todRow, w.k===chosenTOD, `${w.icon} ${t(w.label)}`, '', () => { chosenTOD = w.k; }); }
  const tdRow = $sec('hp-tdmap');
  if (tdRow){ tdRow.innerHTML = '';
    for (const mk of ['serpent','switchback','longmarch','spiral','crossroads','maw']){ const M = TD_MAPS[mk];
      optBtn(tdRow, mk===chosenTdMap, `${M.name} · ${M.size}`, M.desc, () => { chosenTdMap = mk; }); }
    const bw = tdBest(); const endlessDesc = (bw>0 ? `Личный рекорд: волна ${bw}. ` : '') + 'Волны не заканчиваются — выживай как можно дольше';
    optBtn(tdRow, tdEndless, '♾ Endless', endlessDesc, () => { tdEndless = !tdEndless; showHeroPick(); }); }   // toggle re-renders the picker to show the active state
  const rr = $sec('hp-race');
  if (rr){ rr.innerHTML = '';
    for (const rk of RACE_PICKS){ const R = RACES[rk];
      optBtn(rr, rk===chosenRace, t(R.name), RACE_INFO[rk] || t(R.perkDesc||''), () => { chosenRace = rk; renderHeroes(); }); } }   // skills differ per race → redraw
  // SUPER ABILITY picker (active ultimate): illustrated options
  const ur = $sec('hp-ult');
  if (ur){ ur.innerHTML = '';
    const grid = document.createElement('div'); grid.className = 'ult-grid';
    const _uch = carryChapterForPick();                                   // banked-ult hint: switching ults refunds its ranks, but show WHICH one the carried hero invested in
    const _ubank = _uch ? campaignHeroSnap(_uch, selectedHero) : null;
    for (const uk of ULTIMATE_PICKS){ const U = ULTIMATES[uk];
      const o = document.createElement('div'); o.className = 'ult-opt' + (uk===chosenUlt?' on':'');
      const ultBadge = (_ubank && _ubank.ult===uk) ? ' 🧙' : '';
      o.innerHTML = `<div class="ui" style="background-image:url('${skillIconURL(uk, U.color, U.art)}')"></div><div class="un">${t(U.name)}${ultBadge}</div>`;
      o.title = t(U.desc) + ` · CD ${U.cd}s` + (ultBadge ? ' · ульта героя главы (смена вернёт вложенные очки)' : '');
      o.onclick = () => { chosenUlt = uk; savePicks(); for (const c of grid.children) c.classList.remove('on'); o.classList.add('on'); };
      grid.appendChild(o);
    }
    ur.appendChild(grid);
  }
  const dr = $sec('hp-diff');
  if (dr){ dr.innerHTML = '';
    for (const dk of DIFF_PICKS){ const D = DIFFICULTY[dk];
      optBtn(dr, dk===chosenDiff, t(D.label), t(D.desc||''), () => { chosenDiff = dk; }); } }
  renderHeroes();
  syncSections();
  const launch = $sec('hp-launch');
  if (launch) launch.onclick = () => chosenMode==='campaign' ? chooseMission(chosenMission) : chooseHero(chosenMode==='td' ? (selectedHero||'warden') : selectedHero);
  $sec('heropick').style.display = 'flex';
  startTips();
}
// hero picker: a compact grid of avatar tiles → clicking one opens a details "drawer" with its kit
// the chapter of the currently selected campaign mission — null outside campaign mode (gates the carry badges)
const carryChapterForPick = () => chosenMode==='campaign' ? ((CAMPAIGN[chosenMission]||{}).chapter || null) : null;
function renderHeroes(){
  const grid = document.getElementById('hp-heroes'); if (!grid) return;
  grid.innerHTML = '';
  const carryCh = carryChapterForPick();
  for (const ck of HERO_PICKS){
    const HC = HERO_CLASSES[ck];
    const tile = document.createElement('div'); tile.className = 'htile' + (ck===selectedHero?' on':'');
    const bank = carryCh ? campaignHeroSnap(carryCh, ck) : null;          // per-class journey: each class shows ITS banked level in this chapter
    const carryBadge = bank ? `<div class="hrl" style="color:#ffd24a">🧙 ур.${bank.level}</div>` : '';
    tile.innerHTML = `<div class="av" style="background-image:url('${heroIconURL(HC)}');border-color:${HC.accent}"></div>`
      + `<div class="hnm" style="color:${HC.accent}">${t(HC.name)}</div>` + (HC.role?`<div class="hrl" style="color:${HC.accent}">${t(HC.role)}</div>`:'') + carryBadge;
    tile.title = t(HC.desc);
    tile.onclick = () => { selectedHero = ck; savePicks(); for (const c of grid.children) c.classList.remove('on'); tile.classList.add('on'); renderHeroDrawer(); };
    grid.appendChild(tile);
  }
  renderHeroDrawer();
}
function renderHeroDrawer(){
  const d = document.getElementById('hp-herodetail'); if (!d) return;
  const HC = HERO_CLASSES[selectedHero]; if (!HC){ d.classList.remove('open'); return; }
  const set = (HERO_ABILITIES[selectedHero] && HERO_ABILITIES[selectedHero][chosenRace]) || HC.abilities;
  const uw = getLang()==='ru' ? 'откр. ур.' : 'unlock L';
  const skills = set.map(id => { const a = ABILITIES[id]; if (!a) return '';
    return `<div class="sk"><span class="si" style="background-image:url('${skillIconURL(id, a.color, a.art)}')"></span><div><b style="color:${a.color||'#fff'}">${t(a.name)}</b> <small>· ${uw}${a.unlock}</small><br><small>${t(a.desc)}</small></div></div>`; }).join('');
  const crest = `<div class="hdav" style="background-image:url('${heroIconURL(HC)}');border-color:${HC.accent}"></div>`;
  // campaign hero-carry note: each class keeps its OWN per-chapter journey — show where this one stands
  const carryCh = carryChapterForPick();
  const bank = carryCh ? campaignHeroSnap(carryCh, selectedHero) : null;
  const carryNote = !carryCh ? ''
    : bank
      ? `<div class="hddesc" style="color:#9fe8a8">🧙 Продолжит путь в этой главе — ур.${bank.level}, предметы и навыки сохранены</div>`
      : `<div class="hddesc" style="color:#8fa0b8">🧭 Начнёт путь в этой главе — уровень и предметы сохранятся между миссиями</div>`;
  d.innerHTML = `<div class="hdcard">${crest}<div><div class="hdnm" style="color:${HC.accent}">${t(HC.name)}</div>`
    + (HC.role?`<div class="hdrole" style="color:${HC.accent}">${t(HC.role)}</div>`:'') + `<div class="hddesc">${t(HC.desc)}</div>${carryNote}${skills}</div></div>`;
  d.classList.add('open');
}

// debug: ?foc=x,z jumps the camera there (used to eyeball map areas in headless screenshots)
const _params = new URLSearchParams(location.search);
const _foc = _params.get('foc');
if (_foc){ const [fx,fz] = _foc.split(',').map(Number); if (!isNaN(fx)&&!isNaN(fz)) focusOn(fx, fz); }
if (_params.get('reveal')) window.__reveal = true;
if (_params.get('diag')) window.__diag = true;   // ?diag=1 → dump caught frame errors to document.title
// debug: verify WASD/QE drive the camera (dispatch keydowns, measure focus/yaw deltas)
if (_params.get('camtest')){
  const r = {};
  for (const key of ['w','a','s','d','q','e']){
    const fx=cam.focus.x, fz=cam.focus.z, yaw=cam.yaw;
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    updateCameraControls(0.2);
    window.dispatchEvent(new KeyboardEvent('keyup', { key }));
    r[key] = `dx${(cam.focus.x-fx).toFixed(1)} dz${(cam.focus.z-fz).toFixed(1)} dyaw${(cam.yaw-yaw).toFixed(2)}`;
  }
  document.title = 'CAMTEST ' + JSON.stringify(r);
}

// hero quick-select button (top-left): click → select your hero + jump camera to it
const heroBtn = document.getElementById('herobtn');
if (heroBtn) heroBtn.onclick = () => { const h = S.playerHero(); if (h){ selectEntity(h); focusOn(h.mesh.position.x, h.mesh.position.z); } };
function updateHeroBtn(){
  if (!heroBtn) return;
  const h = S.playerHero();
  if (h){ heroBtn.style.display='flex';
    heroBtn.querySelector('.ht b').textContent = (HERO_CLASSES[h.heroClass]||{}).name || 'Hero';
    heroBtn.querySelector('.ht small').textContent = 'Lv '+h.level+' · '+Math.ceil(h.hp)+' hp';
  } else heroBtn.style.display='none';
}

// Dota-style talent popup: when the player's hero hits a talent level, pick one permanent perk
let _talentShown = false;
function updateTalentPopup(){
  const tp = document.getElementById('talentpick'); if (!tp) return;
  const q = S.state.talentPending;
  if (!q.length){ if (_talentShown){ tp.style.display='none'; _talentShown=false; } return; }
  if (_talentShown) return;
  const pend = q[0], tier = TALENTS.find(t=>t.level===pend.level);
  if (!tier || !pend.hero.alive){ q.shift(); return; }
  document.getElementById('tp-lvl').textContent = pend.level;
  const _tph2 = document.querySelector('#talentpick h2'); if (_tph2) _tph2.innerHTML = `${t('HERO TALENT')} · <b>${t('LEVEL')} <span id="tp-lvl">${pend.level}</span></b>`;
  const _tpsub = document.querySelector('#talentpick .sub'); if (_tpsub) _tpsub.textContent = t('Choose one permanent perk for your hero');
  const row = document.getElementById('tp-row'); row.innerHTML='';
  for (const c of tier.choices){
    const card = document.createElement('div'); card.className='talent-card';
    card.innerHTML = `<div class="ti">${c.icon}</div><div class="tn">${t(c.name)}</div><div class="td">${t(c.desc)}</div>`;
    card.onclick = () => { S.applyTalent(pend.hero, pend.level, c.key); q.shift(); _talentShown=false; tp.style.display='none'; };
    row.appendChild(card);
  }
  tp.style.display='flex'; _talentShown=true;
}

// deterministic headless test: ?test=N steps the sim N times then reports state in the title
const _test = _params.get('test');
const _rp = _params.get('race'); if (_rp && RACES[_rp]) chosenRace = _rp;   // ?race=orc debug
const _showcase = _params.get('showcase');        // ?showcase=elf → line up one of every unit role for screenshots
if (_params.get('leapdiag')){                     // ?leapdiag → force a Warden into combat so it leap-casts; window.__errs surfaces any frame crash in the title
  window.__diag = true; chooseHero('warden'); window.__reveal = true;
  const h = S.units().find(u=>u.owner===0 && u.isHero); if (h) selectEntity(h);
  for (let i=0;i<4;i++) S.spawnUnit('soldier', ENEMY, PB.x+6+i*1.5, PB.z-4, undefined);   // adjacent enemies → the hero auto-casts War Strike (leap) every cd
  focusOn(PB.x, PB.z);
} else if (_showcase){
  if (RACES[_showcase]) chosenRace = _showcase;
  chooseHero('archon');                            // start the match (dismiss the pick screen) with the chosen race
  window.__reveal = true;
  const ROW = ['worker','soldier','knight','champion','archer','mage','cleric','creep','behemoth'];
  const rz = PB.z + 44;                              // clear ground well past the base buildings
  ROW.forEach((r,i)=>{ const u = S.spawnUnit(r, PLAYER, PB.x-26+i*4.6, rz, undefined); if (u) u.st='idle'; });
  ['warden','archon','nightshade'].forEach((ck,i)=>{ const u = S.spawnUnit('hero', PLAYER, PB.x-26+(ROW.length+i)*4.6, rz, ck); if (u) u.st='idle'; });  // all 3 hero classes
  const cx = PB.x-26 + (ROW.length+3)/2*4.6;         // centre of the whole line
  focusOn(cx, rz);                                   // frame the unit row up close, front-on
  cam.yaw = 0; cam.dist = 28; cam.pitch = 0.30; updateCamera();
} else if (!_test){
  if (_params.get('moba')) chosenMode = 'moba';   // ?moba=1 → start the lane map
  if (_params.get('team')) mobaTeam = (+_params.get('team')===3 ? 3 : 5);   // ?team=3 → 3v3 compact, else 5v5
  if (_params.get('arena')){ chosenMode='moba'; mobaArena=true; mobaTeam=1; }   // ?arena=1 → 1v1 Arena
  if (_params.get('clock')){ const c=+_params.get('clock')||0; MOBA_LAYOUT[3].limit=c; MOBA_LAYOUT[5].limit=c; }   // ?clock=N → debug: force the match time limit to N seconds
  if (_params.get('td')) chosenMode = 'td';       // ?td=1 → start Tower Defense
  if (_params.get('skmap') && SKIRMISH_MAPS[_params.get('skmap')]) chosenSkirmishMap = _params.get('skmap');   // ?skmap=duel|valley|frontier|goldrush|ironpass
  if (_params.get('tdmap') && TD_MAPS[_params.get('tdmap')]) chosenTdMap = _params.get('tdmap');   // ?tdmap=serpent|switchback|longmarch|spiral|crossroads|maw
  const _h = _params.get('hero');                 // ?hero=warden auto-picks (for screenshots / debug — skips auth)
  const _mp = _params.get('mp');                   // ?mp=auth|menu|lobby|room → jump to a multiplayer screen (debug/screenshots)
  const _cp = _params.get('campaign');             // ?campaign=N → jump straight into campaign mission N (?nobrief skips the briefing)
  if (_cp != null && CAMPAIGN[(+_cp)||0]){
    if (_params.get('nobrief')) window.__noBrief = true;
    chooseMission((+_cp)||0);
  } else if (_h && HERO_CLASSES[_h]){ chooseHero(_h);
    if (chosenMode==='moba'){ window.__reveal = true; focusOn(0,0); cam.yaw = Math.PI*0.25; cam.dist = 170; cam.pitch = 1.05; updateCamera(); }   // full-map bird's-eye for a screenshot
  } else if (_mp){
    if (!account.isLoggedIn()) account.register('tester@strategy.online','1234','Tester');
    net.setName('Tester');
    if (_mp==='auth') showAuth(); else if (_mp==='lobby'){ online=true; showLobby(); }
    else if (_mp==='room'){ online=true; showLobby(); net.createRoom('Rift Clash'); }
    else showMenu();
  } else if (_params.get('pick')){ if (!account.isLoggedIn()) account.register('tester@strategy.online','1234','Tester'); showHeroPick(); }   // ?pick=1 → jump to the mode/hero screen (debug/screenshots)
  else if (_params.get('nick')==='0'){ if (account.isLoggedIn()) showMenu(); else showAuth(); }   // ?nick=0 → skip the retro-TV nickname screen (debug)
  else showNick();                                 // at launch: pick a nickname on the retro TV, then auth/menu
  checkForUpdate(!!_params.get('update'));         // on entry: compare baked version vs server → offer ОБНОВИТЬ (?update=1 forces it)
}

// ---------------- client auto-update: baked version vs server version.json ----------------
// pure compare (also unit-tested in ?test): a higher server build means an update is available
export function updateAvailable(localBuild, remote){ return !!(remote && typeof remote.build==='number' && remote.build > (localBuild||0)); }
async function applyUpdate(remote){
  try {
    if ('serviceWorker' in navigator){
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs){ try { if (r.waiting) r.waiting.postMessage({type:'SKIP_WAITING'}); await r.update(); } catch(e){} }
    }
    if (window.caches){ const ks = await caches.keys(); await Promise.all(ks.map(k=>caches.delete(k))); }   // purge cached old assets
  } catch(e){}
  if (window.Capacitor && window.SO_APK_URL){ location.href = window.SO_APK_URL; return; }   // native APK: fetch the new build
  const u = new URL(location.href); u.searchParams.set('v', String((remote&&remote.build)||Date.now())); location.replace(u.toString());   // cache-busted reload onto the latest
}
function showUpdateModal(remote){
  const m = document.getElementById('update-modal'); if (!m) return;
  const sub = document.getElementById('um-sub');
  if (sub && remote){ const notes = remote.notes ? `<br><span style="opacity:.8">${remote.notes}</span>` : '';
    sub.innerHTML = `Новая версия <b>${remote.version||''}</b> доступна. Текущая: ${window.APP_VERSION||'?'}.${notes}`; }
  m.classList.add('show');
  const btn = document.getElementById('um-btn'); if (btn) btn.onclick = () => { btn.textContent='ОБНОВЛЯЮ…'; btn.disabled=true; applyUpdate(remote); };
  const skip = document.getElementById('um-skip'); if (skip) skip.onclick = () => m.classList.remove('show');
}
async function checkForUpdate(force){
  let remote = null;
  // web client → relative version.json (same origin as the deploy); native APK → window.SO_VERSION_URL (absolute, points at the server)
  const base = window.SO_VERSION_URL || 'version.json';
  const url = base + (base.includes('?') ? '&' : '?') + 'ts=' + Date.now();
  try { const r = await fetch(url, { cache:'no-store' }); if (r.ok) remote = await r.json(); } catch(e){}
  if (force){ showUpdateModal(remote || { version:'(dev)', notes:'forced via ?update=1' }); return; }
  if (updateAvailable(window.APP_BUILD, remote)) showUpdateModal(remote);
}
applyLang();   // apply the persisted language to all static + dynamic UI
if (_test){
  const N = parseInt(_test) || 300;
  // deterministic feature checks: recruit each hero class + a flyer for the player
  const ph = ['warden','archon','nightshade'].map((ck,i)=> S.spawnUnit('hero', PLAYER, PB.x+4+i*3, PB.z-6, ck));
  const gw = S.spawnUnit('galewing', PLAYER, PB.x+2, PB.z-12);
  const abilOk = ph[0].abilities[0]==='warstrike' && ph[1].abilities[0]==='waterbolt' && ph[2].abilities[0]==='boltspray';   // human routing: Warden classic, Archon=water, Nightshade=crossbow
  ph[0].skillLvl[ph[0].abilities[0]]=1;   // rank the skill so it's castable (skill-point system)
  const castOk = S.castAbility(ph[0], ph[0].abilities[0], PB.x+10, PB.z-6);   // warden warstrike
  const dmg0 = ph[0].dmg; S.spawnPickup('warblade', PB.x+4, PB.z-6);          // drops on hero 0 → auto-equip
  S.spawnBuilding('merchant', NEUTRAL, PB.x+10, PB.z-6, true);                // shop next to hero 1
  const g0 = S.state.res[PLAYER].gold, shopOk = S.buyItem(ph[1], 'aegis') && S.state.res[PLAYER].gold < g0;
  const tob = S.spawnObelisk('war', PB.x+4, PB.z-8);                          // hero 0 stands by it → captures
  const spire = S.buildings().find(b=>b.owner===PLAYER&&b.type==='spire');     // spire research applies to new casters
  const m1 = S.spawnUnit('mage', PLAYER, PB.x-6, PB.z-14); S.state.upg[PLAYER].arcane = 1;
  const m2 = S.spawnUnit('mage', PLAYER, PB.x-8, PB.z-14);
  const spireOk = !!(spire && S.spireInfo(spire,'arcane')) && m2.dmg > m1.dmg;
  const ptower = S.buildings().find(b=>b.owner===PLAYER && b.type==='tower');   // garrison an archer in a tower
  const gsol = S.spawnUnit('archer', PLAYER, (ptower?ptower.mesh.position.x:PB.x)+3, (ptower?ptower.mesh.position.z:PB.z)+3);
  const garrisonOk = !!ptower && S.cmdGarrison([gsol], ptower) && gsol.inTower===ptower && ptower.garrison.length===1 && gsol.mesh.visible===false;
  // XP (hero) + veterancy (unit) now accrue from damage DEALT, not kills
  const aCreep = S.units().find(u=>u.owner===2);
  const xp0 = ph[0].xp; if (aCreep) S.dealDamage(aCreep, 40, ph[0]);
  const xpDmgOk = ph[0].xp > xp0;
  const vsol = S.spawnUnit('soldier', PLAYER, PB.x-12, PB.z-16); const vd0 = vsol.vetDmg||0;
  if (aCreep && aCreep.alive) S.dealDamage(aCreep, 30, vsol);
  const vetDmgOk = (vsol.vetDmg||0) > vd0;
  const sm = S.spawnNode('gold', PB.x+22, PB.z-22, true);                      // super-mine holds 4× gold
  const superOk = sm.rich && sm.amount === 24000;
  const eBld = S.buildings().find(b=>b.owner===ENEMY);                          // damaging buildings grants XP too
  const xpb0 = ph[2].xp; if (eBld) S.dealDamage(eBld, 60, ph[2]);
  const xpBldOk = ph[2].xp > xpb0;
  const campOk = S.camps.length === 5;                                          // respawnable monster camps registered (4 creep/boss + 1 Stone Golem)
  // hero auto-casts its skill while auto-attacking (dedicated hero so ph[0] stays for the item test)
  let autoCastOk = false;
  const acTarget = S.units().find(u=>u.owner===2);
  if (acTarget){ const acHero = S.spawnUnit('hero', PLAYER, acTarget.mesh.position.x, acTarget.mesh.position.z+3, 'warden');
    acHero.st='attack'; acHero.target=acTarget; acHero.cds.warstrike=0; acHero.skillLvl.warstrike=1;
    S.updateSim(1/30); autoCastOk = (acHero.cds.warstrike||0) > 0; }
  // leadership XP: an ally's kill near a hero levels the hero
  let leadXpOk = false;
  const lcreep = S.units().find(u=>u.owner===2 && u.alive);
  if (lcreep){ const lh = S.spawnUnit('hero', PLAYER, lcreep.mesh.position.x+2, lcreep.mesh.position.z+2, 'archon');
    const ally = S.spawnUnit('soldier', PLAYER, lcreep.mesh.position.x+3, lcreep.mesh.position.z);
    const lxp0 = lh.xp; lcreep.hp = 5; S.dealDamage(lcreep, 999, ally); leadXpOk = lh.xp > lxp0; }
  // building "Repair" button pulls a worker off its job
  let repairBtnOk = false;
  const dmgBld = S.buildings().find(b=>b.owner===PLAYER && b.type!=='keep');
  if (dmgBld){ dmgBld.hp = dmgBld.maxHp*0.5;
    repairBtnOk = S.sendWorkerToRepair(dmgBld) && S.units().some(u=>u.owner===0&&u.type==='worker'&&u.st==='repair'&&u.target===dmgBld); }
  // building upgrade: Barracks Drill Grounds boosts army HP
  let bUpOk = false;
  const pbar = S.buildings().find(b=>b.owner===PLAYER && b.type==='barracks');
  if (pbar && S.startBuildingUpgrade(pbar, 'drill')){ pbar.up2.timer = 0.0001; S.updateSim(0.001);
    const nsol = S.spawnUnit('soldier', PLAYER, PB.x-2, PB.z); bUpOk = S.state.upg[PLAYER].armyHp >= 35 && nsol.maxHp > 150; }
  const flyUp = (gw.mesh.position.y - worldHeight(gw.mesh.position.x, gw.mesh.position.z)).toFixed(1);
  // elite Champion: tier-3 unit, correctly gated behind Castle (tier 1 at start → tierOk false)
  const champ = S.spawnUnit('champion', PLAYER, PB.x-10, PB.z-18);
  const championOk = !!champ && champ.type==='champion' && champ.maxHp>=500 && !S.tierOk(PLAYER,'champion');
  // command system: patrol + Shift waypoint queue (capture state right after issuing, before the sim loop mutates it)
  const pSol = S.spawnUnit('soldier', PLAYER, PB.x-26, PB.z+4);
  const patrolOk = S.cmdPatrol([pSol], PB.x-26, PB.z+20) && pSol.st==='patrol' && !!pSol.patrol;
  const qSol = S.spawnUnit('soldier', PLAYER, PB.x-28, PB.z+4);
  S.cmdMove([qSol], PB.x-28, PB.z+8, false, false); S.cmdMove([qSol], PB.x-22, PB.z+8, false, true); S.cmdMove([qSol], PB.x-18, PB.z+8, false, true);
  const queueOk = (qSol.orders||[]).length===2 && qSol.st==='move';
  const sSol = S.spawnUnit('soldier', PLAYER, PB.x-30, PB.z+4);
  const stanceOk = S.cmdStance([sSol],'hold') && sSol.stance==='hold' && !!sSol.guard;
  // mercenary camp: spawns guards; while held it periodically gifts a free merc squad
  const mcObj = S.spawnMercCamp(PB.x+34, PB.z-34);
  const mcGuards = S.units().filter(u=>u.owner===2 && Math.hypot(u.mesh.position.x-(PB.x+34), u.mesh.position.z-(PB.z-34))<10).length;
  mcObj.owner = PLAYER; mcObj.mercT = 0.001;                       // force-own + due → next tick hires mercs
  S.state.food[PLAYER].cap = 9999;                                 // headroom so the supply-gated squad can spawn
  const _pre = S.units().filter(u=>u.owner===0).length; S.updateSim(0.01);
  const mercCampOk = mcObj.otype==='merc' && mcGuards>=2 && S.units().filter(u=>u.owner===0).length > _pre;
  // formations: a Line spreads the squad into distinct oriented slots
  S.setFormation('line'); const _fline = S.getFormation()==='line';
  const fU = [S.spawnUnit('soldier',PLAYER,PB.x-40,PB.z+4), S.spawnUnit('soldier',PLAYER,PB.x-41,PB.z+4), S.spawnUnit('soldier',PLAYER,PB.x-42,PB.z+4)];
  S.cmdMove(fU, PB.x-40, PB.z+30, false, false);
  const formationOk = _fline && new Set(fU.map(u=>u.tx.toFixed(2))).size===fU.length; S.setFormation('box');
  // army-control QoL: "select all army" grabs exactly the player's combat units
  const armyN = S.units().filter(u=>u.owner===0 && u.type!=='worker' && !u.inTower && u.alive).length;
  const _selN = selectAllArmy(); const qolOk = armyN>0 && _selN===armyN && selection.filter(s=>s.kind==='unit'&&s.type!=='worker').length===armyN; clearSel();
  // combat announcements: a player's kill of an enemy unit fires First Blood + a kill streak
  const _eU = S.spawnUnit('soldier', ENEMY, PB.x+24, PB.z-24); const _kU = S.spawnUnit('soldier', PLAYER, PB.x+24, PB.z-24);
  _eU.hp = 1; S.dealDamage(_eU, 999, _kU);
  const announceOk = S.state.firstBlood && S.state.announce.age < 1 && S.state.streak[0].n >= 1;
  // artifacts: 24-item roster, new stat fields (range/crit) equip into slots, slain enemy hero drops loot, MOBA mode hook present
  const aHero = S.spawnUnit('hero', PLAYER, PB.x-6, PB.z-2, 'warden'); const _d0=aHero.dmg, _r0=aHero.range;
  S.equipItem(aHero,'longbow'); S.equipItem(aHero,'powercrystal');
  const _eH = S.spawnUnit('hero', ENEMY, PB.x-4, PB.z-2, 'archon'); const _pk0 = S.pickups.length; _eH.hp=1; S.dealDamage(_eH, 9999, aHero);
  const itemsOk = Object.keys(ITEMS).length>=20 && aHero.dmg>_d0 && aHero.range>_r0 && (aHero.crit||0)>0 && aHero.items.length===2 && S.pickups.length>_pk0 && !!GAME_MODES.moba;
  // sell an artifact from inventory: removed, stats reversed, gold refunded
  const _g0=S.state.res[PLAYER].gold, _dmgB=aHero.dmg, _critB=aHero.crit||0;
  const sellOk = S.sellItem(aHero,1) && aHero.items.length===1 && aHero.dmg<_dmgB && (aHero.crit||0)<_critB && S.state.res[PLAYER].gold>_g0;
  // per-race hero skills: each (class×race) draws its own ability set; new kinds fire; a chosen SUPER ABILITY equips & casts
  S.state.race[PLAYER]='orc';
  const orcW = S.spawnUnit('hero', PLAYER, PB.x-20, PB.z-20, 'warden');
  const skillRouteOk = orcW.abilities[0]==='harpoon' && orcW.abilities[2]==='quakeslam';   // orc Warden = Harpoon/Bloodthirst/Quake Slam
  const eForHook = S.spawnUnit('soldier', ENEMY, PB.x-16, PB.z-20); orcW.skillLvl.harpoon=1;
  const hookCastOk = S.castAbility(orcW, 'harpoon', eForHook.mesh.position.x, eForHook.mesh.position.z) && !!eForHook._pull;
  S.state.race[PLAYER]='elf';
  const elfA = S.spawnUnit('hero', PLAYER, PB.x-22, PB.z-22, 'archon');
  const elfRouteOk = elfA.abilities[0]==='gustlance';                                       // elf Archon casts air perks
  const eForSlow = S.spawnUnit('soldier', ENEMY, PB.x-20, PB.z-22); elfA.skillLvl.gustlance=1;
  const slowCastOk = S.castAbility(elfA, 'gustlance', eForSlow.mesh.position.x, eForSlow.mesh.position.z) && !!eForSlow.slow && eForSlow.slow.t>=5;
  S.setHeroUltimate(orcW, 'berserk'); orcW.skillLvl.berserk=1;
  const ultEquipOk = !!(orcW.ult && orcW.ult.key==='berserk' && ULTIMATES);
  const ultCastOk = S.castAbility(orcW, 'berserk', orcW.mesh.position.x, orcW.mesh.position.z) && orcW.buffHaste>0;
  const iconOk = skillIconURL('fireball', '#ff7a2a').length>200 && skillIconURL('berserk', '#ff4530', 'berserk').length>200;
  S.state.race[PLAYER]='human';
  const heroSkillsOk = skillRouteOk && hookCastOk && elfRouteOk && slowCastOk && ultEquipOk && ultCastOk && iconOk;
  // the chosen SUPER ABILITY must SURVIVE death + revival (bug: leap perk vanished when the hero died)
  const rvHero = S.spawnUnit('hero', PLAYER, PB.x-24, PB.z-24, 'warden'); S.setHeroUltimate(rvHero, 'valorleap');
  S.state.res[PLAYER].gold = 9999; rvHero.hp=1; S.dealDamage(rvHero, 9999, { owner:ENEMY, atkType:'normal' });   // dies → snapshot
  const rvKeep = S.buildings().find(b=>b.owner===PLAYER && b.type==='keep');
  const revivedOk = !!rvKeep && S.reviveHero(rvKeep);
  const rvNew = S.units().find(u=>u.owner===PLAYER && u.isHero && u.alive && u.ult && u.ult.key==='valorleap');
  const ultRevivalOk = revivedOk && !!rvNew && rvNew.cds.valorleap!==undefined;
  // MOBA auto-revive: death pushes a PER-HERO respawn entry (10s first death), timer elapses → free respawn with the snapshot
  S.state.mode='moba'; S.state.respawns=[];
  const arKeep = S.buildings().find(b=>b.owner===PLAYER && b.type==='keep');
  const arHero = S.spawnUnit('hero', PLAYER, (arKeep?arKeep.mesh.position.x:PB.x)+4, (arKeep?arKeep.mesh.position.z:PB.z)+4, 'warden');
  S.setHeroUltimate(arHero, 'sprint'); arHero.hp=1; S.dealDamage(arHero, 9999, { owner:ENEMY, atkType:'normal' });
  const arScheduled = S.state.respawns.length===1 && S.state.respawns[0].t===10 && S.state.respawns[0].snap.deaths===1;
  if (S.state.respawns[0]) S.state.respawns[0].t=0.001; S.updateSim(0.01);
  const autoReviveOk = arScheduled && S.units().some(u=>u.owner===PLAYER && u.isHero && u.alive && u.ult && u.ult.key==='sprint');
  S.state.mode='skirmish'; S.state.respawns=[];
  // EXHAUSTIVE: cast every ability of every (class×race) + every super-ability, assert each fires with no error
  let castTries=0, castWins=0; const _errBefore=(window.__errs||[]).length;
  for (const cls of ['warden','archon','nightshade']){
    for (const rc of ['human','orc','elf']){
      S.state.race[PLAYER]=rc;
      const hh = S.spawnUnit('hero', PLAYER, PB.x-30, PB.z-30, cls); hh.level=4; hh.maxMana=9e6; hh.mana=9e6;   // mana never limits the cast test
      const dummy = S.spawnUnit('soldier', ENEMY, PB.x-27, PB.z-30); dummy.maxHp=dummy.hp=9e6;   // unkillable target so every cast lands
      for (const id of (HERO_ABILITIES[cls][rc]||[])){
        hh._leap=null; hh.cds[id]=0; hh.skillLvl[id]=4;   // rank the skill so it's castable
        castTries++; if (S.castAbility(hh, id, dummy.mesh.position.x, dummy.mesh.position.z)) castWins++;
      }
      for (const uk of ULTIMATE_PICKS){
        hh._leap=null; S.setHeroUltimate(hh, uk); hh.cds[uk]=0; hh.skillLvl[uk]=3;
        castTries++; if (S.castAbility(hh, uk, dummy.mesh.position.x, dummy.mesh.position.z)) castWins++;
      }
    }
  }
  S.state.race[PLAYER]='human';
  const skillsAllOk = castTries===(27 + 9*ULTIMATE_PICKS.length) && castWins===castTries && (window.__errs||[]).length===_errBefore;
  // NEW ROLE HEROES: each new class's 3 abilities must cast cleanly
  let newTries=0, newWins=0; const _eN=(window.__errs||[]).length;
  const _nhLeak=[];
  for (const cls of ['guardian','seraph','reaper','gunner','bruiser','sorceress','beastmaster','juggernaut','oracle','pyromancer','harbinger','revenant','ravager','dominator']){
    const nh = S.spawnUnit('hero', PLAYER, PB.x-34, PB.z-34, cls); nh.level=5; nh.maxMana=9e6; nh.mana=9e6;
    const tgt = S.spawnUnit('soldier', ENEMY, PB.x-31, PB.z-34); tgt.maxHp=tgt.hp=9e6; _nhLeak.push(nh, tgt);
    for (const id of (HERO_CLASSES[cls].abilities||[])){ nh._leap=null; nh.cds[id]=0; nh.skillLvl[id]=4;
      newTries++; if (S.castAbility(nh, id, tgt.mesh.position.x, tgt.mesh.position.z)) newWins++; }
  }
  const newHeroOk = newTries===42 && newWins===42 && (window.__errs||[]).length===_eN;
  for (const u of _nhLeak) u.alive=false;   // despawn the fixtures so they don't leak into the N-frame sim
  // DOMINATOR Enslave: mind-control flips an enemy unit's owner, then it reverts
  let dominatorOk=false; { const _eDm=(window.__errs||[]).length;
    const dm = S.spawnUnit('hero', PLAYER, PB.x-66, PB.z-120, 'dominator'); dm.maxMana=9e6; dm.mana=9e6; dm.skillLvl={enslave:1}; dm.cds={};
    const victim = S.spawnUnit('soldier', ENEMY, PB.x-63, PB.z-120);
    const cast = S.castAbility(dm, 'enslave', victim.mesh.position.x, victim.mesh.position.z);
    const enslaved = !!cast && victim.owner===PLAYER && (victim._mcT||0)>0;   // flipped to the caster's team
    if (victim) victim._mcT = 0.001; S.updateSim(1/30);                       // fast-expire → reverts
    const reverted = !!victim && victim.owner===ENEMY && (victim._mcT||0)===0;
    dominatorOk = enslaved && reverted && (window.__errs||[]).length===_eDm;
    if (dm) dm.alive=false; if (victim) victim.alive=false; }
  // GLACIAL RIFT (Harbinger signature): the vortex must DRAG enemies toward the cast point + chill them
  let vortexOk=false; { const _eV=(window.__errs||[]).length;
    const hh = S.spawnUnit('hero', PLAYER, PB.x-50, PB.z-50, 'harbinger'); hh.level=5; hh.maxMana=hh.mana=9e6; hh.skillLvl.glacialrift=2; hh.cds.glacialrift=0;
    const foe = S.spawnUnit('soldier', ENEMY, PB.x-44, PB.z-50); foe.maxHp=foe.hp=9e6;   // 6 east of the rift centre
    const cx=PB.x-50, cz=PB.z-50; const cast = S.castAbility(hh, 'glacialrift', cx, cz);
    const k = foe._knock; const pulledInward = !!k && k.vx < 0;   // foe east of centre → inward pull is −x
    vortexOk = cast && pulledInward && !!foe.slow && (window.__errs||[]).length===_eV;
    foe.alive=false; hh.alive=false; }   // despawn so this immortal pair doesn't pollute the later N-frame sim (kept ph[0] in combat → broke activeOk/wardOk)
  // SOUL SIPHON (Revenant signature): damages a nearby enemy AND heals the caster for a fraction
  let drainOk=false; { const _eD=(window.__errs||[]).length;
    const rv = S.spawnUnit('hero', PLAYER, PB.x-56, PB.z-50, 'revenant'); rv.level=5; rv.maxMana=rv.mana=9e6; rv.skillLvl.soulsiphon=2; rv.cds.soulsiphon=0;
    const dv = S.spawnUnit('soldier', ENEMY, PB.x-53, PB.z-50); dv.maxHp=dv.hp=9e6;   // a fat target in radius
    rv.hp = Math.max(1, rv.maxHp - 300); const hp0 = rv.hp, ehp0 = dv.hp;
    const cast = S.castAbility(rv, 'soulsiphon', PB.x-53, PB.z-50);
    drainOk = cast && dv.hp < ehp0 && rv.hp > hp0 && (window.__errs||[]).length===_eD;   // enemy hurt + caster healed
    rv.alive=false; dv.alive=false; }
  // REND (Ravager signature): bleed — applies a DoT (_burn) that ticks hp down over time
  let bleedOk=false; { const _eBl=(window.__errs||[]).length;
    const rg = S.spawnUnit('hero', PLAYER, PB.x-58, PB.z-52, 'ravager'); rg.level=5; rg.maxMana=rg.mana=9e6; rg.skillLvl.rend=2; rg.cds.rend=0;
    const bv = S.spawnUnit('knight', ENEMY, PB.x-56, PB.z-52); bv.maxHp=bv.hp=9e6;   // tanky target in radius
    const cast = S.castAbility(rg, 'rend', PB.x-56, PB.z-52);
    const bleeding = !!bv._burn && bv._burn.dps > 0;          // a damage-over-time was applied
    const hpA = bv.hp; S.updateSim(0.05); const ticked = bv.hp < hpA;   // and it ticks hp down over time
    bleedOk = cast && bleeding && ticked && (window.__errs||[]).length===_eBl;
    rg.alive=false; bv.alive=false; }
  // RAMPAGE: a hero's personal kill streak grants an escalating, refreshing dmg+haste buff; dying resets it.
  // NB: spawn into the EXISTING world (do NOT resetWorld — that would wipe the shared test fixtures used below).
  let rampageOk=false; { const _eR=(window.__errs||[]).length;
    const rh = S.spawnUnit('hero', PLAYER, PB.x-50, PB.z-46, 'warden'); rh.level=6;
    const slay = () => { const f = S.spawnUnit('hero', ENEMY, PB.x-48, PB.z-46, 'warden'); f.hp=1; S.dealDamage(f, 9e9, rh); f.alive=false; };
    slay(); const ks1 = rh._ks===1 && !(rh.buffDmg>0);                 // 1 kill → below the first tier (n=2), no buff yet
    slay(); const ks2 = rh._ks===2 && rh.buffDmg>0 && rh.buffHaste>0 && rh.buffT>0;   // 2 → KILLING SPREE
    const d2 = rh.buffDmg; slay(); slay();                              // 3,4 → DOMINATING (stronger)
    const escalates = rh._ks===4 && rh.buffDmg>d2;
    const ef = S.spawnUnit('hero', ENEMY, PB.x-48, PB.z-46, 'warden'); S.dealDamage(rh, 9e9, ef);  // rh dies → streak ends
    const reset = (rh._ks||0)===0;
    rampageOk = ks1 && ks2 && escalates && reset && (window.__errs||[]).length===_eR;
    rh.alive=false; ef.alive=false; }   // despawn the test trio so they don't pollute the later N-frame sim
  // SINGULARITY ult: a vortex super-ability that drags enemies to the cast point + chills them
  let singularityOk=false; { const _eS=(window.__errs||[]).length;
    const sh = S.spawnUnit('hero', PLAYER, PB.x-58, PB.z-58, 'warden'); sh.level=6; sh.maxMana=sh.mana=9e6;
    S.setHeroUltimate(sh, 'singularity'); sh.cds.singularity=0; sh.skillLvl.singularity=3;   // rank it so it's castable
    const sv = S.spawnUnit('soldier', ENEMY, PB.x-52, PB.z-58); sv.maxHp=sv.hp=9e6;   // 6 east of the cast centre
    const cast = S.castAbility(sh, 'singularity', PB.x-58, PB.z-58);
    const k = sv._knock; const pulled = !!k && k.vx < 0;
    singularityOk = cast && pulled && !!sv.slow && (window.__errs||[]).length===_eS;
    sh.alive=false; sv.alive=false; }
  // PHANTOM HOST ult: summons 4 temporary allied warriors that fight for you
  let ultSummonOk=false; { const _eU=(window.__errs||[]).length;
    const ph2 = S.spawnUnit('hero', PLAYER, PB.x-60, PB.z-56, 'warden'); ph2.level=6; ph2.maxMana=ph2.mana=9e6;
    S.setHeroUltimate(ph2, 'phantomhost'); ph2.cds.phantomhost=0; ph2.skillLvl.phantomhost=3;
    const before = S.units().filter(u=>u.owner===PLAYER && u._summoned).length;
    const cast = S.castAbility(ph2, 'phantomhost', PB.x-60, PB.z-56);
    const after = S.units().filter(u=>u.owner===PLAYER && u._summoned).length;
    ultSummonOk = cast && (after-before)>=4 && (window.__errs||[]).length===_eU;
    ph2.alive=false; S.units().filter(u=>u.owner===PLAYER && u._summoned).forEach(u=>{ u.alive=false; });   // despawn test summons
  }
  // ATTACK-SPEED item stat: equip an aspd item → hero.aspd rises, unequip → reverts (no drift)
  let aspdOk=false; { const ah = S.spawnUnit('hero', PLAYER, PB.x-36, PB.z-36, 'gunner');
    const a0 = ah.aspd||0; S.equipItem(ah,'fervorblade'); const a1 = ah.aspd||0;
    S.setHeroItems(ah, []); const a2 = ah.aspd||0;
    aspdOk = (Math.abs(a1-(a0+0.35))<1e-6) && (Math.abs(a2-a0)<1e-6); }
  // POWER RUNES: a double-damage rune dropped on a hero applies its buff on the next tick; 5 rune types exist
  let runeOk=false; { const rh = S.spawnUnit('hero', PLAYER, PB.x-40, PB.z-40, 'warden');
    S.spawnRune(rh.mesh.position.x, rh.mesh.position.z, 'doubledmg'); S.updateSim(1/30);
    runeOk = (rh.buffDmg>0.5) && (rh.buffT>0) && !!S.RUNE_TYPES && Object.keys(S.RUNE_TYPES).length===5; }
  // BOT BUILD PATHS: botShop at a merchant buys components toward a role recipe without erroring
  let botShopOk=false; { const sh = S.buildings().find(b=>b.isShop);
    if (sh){ const bh = S.spawnUnit('hero', PLAYER, sh.mesh.position.x+1, sh.mesh.position.z+1, 'gunner'); bh._bot=true;
      S.state.res[PLAYER].gold = 6000; const _eS=(window.__errs||[]).length;
      for (let k=0;k<10;k++) botShop(bh);
      botShopOk = (window.__errs||[]).length===_eS && (bh.items||[]).length>0; } }
  // ACTIVE ITEMS: Glyph grants invulnerability (blocks damage); Force Staff knocks back a nearby enemy
  let activeItemOk=false; { const gh = S.spawnUnit('hero', PLAYER, PB.x-44, PB.z-44, 'warden'); const _eA=(window.__errs||[]).length;
    gh.actives = [{key:'glyph',charges:0,cd:0}]; S.useActive(gh, 'glyph'); const invuln = (gh._invuln||0) > 0;
    const hp0 = gh.hp; S.dealDamage(gh, 500, { owner:ENEMY, atkType:'normal' }); const immune = (gh.hp === hp0);
    const en = S.spawnUnit('soldier', ENEMY, gh.mesh.position.x+3, gh.mesh.position.z, undefined);
    gh.actives = [{key:'forcestaff',charges:0,cd:0}]; S.useActive(gh, 'forcestaff'); const pushed = !!en._knock;
    const enHp0 = en.alive ? en.hp : 0;                                            // Soul Bolt: instant nuke on the nearest enemy
    gh.actives = [{key:'soulbolt',charges:0,cd:0}]; const boltCast = S.useActive(gh, 'soulbolt');
    const boltOk = boltCast && (!en.alive || en.hp < enHp0) && ((gh.actives.find(x=>x.key==='soulbolt')||{}).cd||0) > 0;
    const ally = S.spawnUnit('soldier', PLAYER, gh.mesh.position.x+2, gh.mesh.position.z);          // War Horn: timed dmg+haste aura on self & nearby allies
    gh.actives = [{key:'warhorn',charges:0,cd:0}]; const hornCast = S.useActive(gh, 'warhorn');
    const hornOk = hornCast && (ally.buffDmg||0) > 0 && (ally.buffT||0) > 0 && (gh.buffHaste||0) > 0;
    activeItemOk = invuln && immune && pushed && boltOk && hornOk && (window.__errs||[]).length===_eA; }
  // CHEESE: the active fully heals + shields; the Rift Lord drops it as a CONTESTABLE pickup (capped to one per hero)
  let cheeseOk=false; { const _eCh=(window.__errs||[]).length;
    const ch = S.spawnUnit('hero', PLAYER, PB.x-50, PB.z-58, 'warden'); ch.hp=50; ch.actives=[{key:'cheese',charges:1,cd:0}];
    const aEff = S.useActive(ch, 'cheese') && ch.hp===ch.maxHp && (ch.shield||0)>=200; ch.alive=false;
    const slayer = S.spawnUnit('hero', PLAYER, PB.x-54, PB.z-58, 'archon');
    const bossE = S.spawnCreep('behemoth', PB.x-52, PB.z-58); if (bossE){ bossE.hp=1; S.dealDamage(bossE, 9999, slayer); }
    const cheeseP = S.pickups.find(p=>p.item==='cheese' && p.active);   // dropped on the ground, not auto-granted
    const aegisOk = (slayer._aegis||0)>0;
    let grabbed=false;
    if (cheeseP){ const g=S.spawnUnit('hero', PLAYER, cheeseP.mesh.position.x, cheeseP.mesh.position.z, 'warden'); g.stance='hold'; g.st='idle';
      S.updateSim(1/30); grabbed=(g.actives||[]).some(x=>x.key==='cheese'); g.alive=false; }
    cheeseOk = aEff && !!cheeseP && aegisOk && grabbed && (window.__errs||[]).length===_eCh;
    slayer.alive=false; if (bossE) bossE.alive=false; }
  // GLYPH OF FORTIFICATION: shields + heals all your buildings
  let fortifyOk=false; { const _eFo=(window.__errs||[]).length;
    const fh = S.spawnUnit('hero', PLAYER, PB.x-58, PB.z-62, 'warden'); fh.actives=[{key:'fortify',charges:0,cd:0}];
    const bld = S.spawnBuilding('barracks', PLAYER, PB.x-60, PB.z-62, true); if (bld) bld.hp=Math.max(1, bld.maxHp-300); const h0=bld?bld.hp:0;
    const used = !!bld && S.useActive(fh, 'fortify');
    fortifyOk = used && (bld.shield||0)>0 && bld.hp>h0 && ((fh.actives.find(x=>x.key==='fortify')||{}).cd||0)>0 && (window.__errs||[]).length===_eFo;
    if (fh) fh.alive=false; if (bld) bld.alive=false; }
  // SMOKE OF DECEIT: hero turns invisible (untargetable), breaks on attack and when an enemy Sentry reveals it
  let smokeOk=false; { const _eSm=(window.__errs||[]).length;
    const sh = S.spawnUnit('hero', PLAYER, PB.x-66, PB.z-104, 'warden'); sh.actives=[{key:'smoke',charges:2,cd:0}];
    const foe = S.spawnUnit('hero', ENEMY, PB.x-60, PB.z-104, 'archon'); foe.stance='hold'; foe.st='idle';
    const visibleBefore = S.nearestEnemy(foe, 40) === sh;         // before smoke: the foe CAN acquire sh
    const used = S.useActive(sh, 'smoke');
    const invisOn = used && (sh._invis||0) > 0;
    const untargetable = visibleBefore && S.nearestEnemy(foe, 40) !== sh;   // after smoke: invisible → no longer acquired
    const sh0=sh._invis; S.dealDamage(foe, 5, sh); const brokeOnAttack = sh0>0 && (sh._invis||0)===0;   // attacking reveals
    foe.alive=false;                                              // remove the foe so only the sentry can break the next stealth
    sh._invis = 8; sh._smokeSpd = 0.3; sh.st='hold';              // re-grant stealth directly (the cd blocks an immediate 2nd cast)
    S.spawnWard(ENEMY, sh.mesh.position.x+2, sh.mesh.position.z, 'sentry', { sight:22, life:90 });
    S.updateSim(1/30); const sentryBreak = (sh._invis||0)===0;    // an enemy Sentry reveals it
    smokeOk = invisOn && untargetable && brokeOnAttack && sentryBreak && (window.__errs||[]).length===_eSm;
    if (sh) sh.alive=false; S.state.wards.pop(); }   // remove the planted sentry so it doesn't pollute later sim ticks
  // ONLINE active-item relay: a peer's useActive relays to the host; the host applies it on the peer's hero-copy
  let activeRelayOk=false; { const _eAr=(window.__errs||[]).length;
    let relayed=null; S.setActiveRelay(k => relayed=k); S.state.netPeer=true;
    const ph=S.spawnUnit('hero', PLAYER, PB.x-66, PB.z-110, 'warden'); ph._isMine=true; ph.actives=[{key:'potion',charges:2,cd:0}];
    S.useActive(ph, 'potion'); const peerRelayed = relayed==='potion';     // peer use → relays the key, doesn't apply authoritatively
    S.state.netPeer=false; S.setActiveRelay(null);
    const hh=S.spawnUnit('hero', PLAYER, PB.x-66, PB.z-114, 'warden'); hh._netOwner='peerX'; hh.actives=[{key:'potion',charges:2,cd:0}]; hh.hp=50;
    const applied = S.useActiveFor('peerX', 'potion') && hh.hp>50;          // host applies on the peer's hero-copy (heals it)
    activeRelayOk = peerRelayed && applied && (window.__errs||[]).length===_eAr;
    if (ph) ph.alive=false; if (hh) hh.alive=false; S.state.netPeer=false; S.setActiveRelay(null); }
  for (let i=0;i<N;i++){ S.updateSim(1/30); updateAI(1/30); updateFx(1/30); animateCharacters(S.units(), 1/30); if (i%4===0) updateFog(); }
  updateFog();
  const pkeep = S.buildings().find(b=>b.owner===PLAYER && b.type==='keep');   // raise the under-attack alert
  S.state.alert.age = 10;                                                     // ensure the >6s gate is open (combat in the sim may have reset it)
  if (pkeep) S.dealDamage(pkeep, 1, { owner:ENEMY, atkType:'siege' });
  const alertOk = S.state.alert.age < 1;
  const pU = S.units().filter(u=>u.owner===PLAYER).length, eU = S.units().filter(u=>u.owner===ENEMY).length;
  const pB = S.buildings().filter(b=>b.owner===PLAYER).length, eB = S.buildings().filter(b=>b.owner===ENEMY).length;
  const wk = S.units().filter(u=>u.owner===PLAYER&&u.type==='worker');
  const hist = {}; for (const u of wk){ hist[u.st]=(hist[u.st]||0)+1; }
  const keep=S.buildings().find(b=>b.owner===0&&b.type==='keep');
  const wkDump = wk.map(w=>{ const p=w.mesh.position; const dk=keep?Math.hypot(p.x-keep.mesh.position.x,p.z-keep.mesh.position.z).toFixed(0):'-';
    return `${w.st}@(${p.x.toFixed(0)},${p.z.toFixed(0)})c${w.carry}dk${dk}`; }).join(' ');
  const errs = (window.__errs&&window.__errs.length)?(' ERRS='+window.__errs.map(x=>x.slice(0,60)).join('||')):'';
  const vets = S.units().filter(u=>u.vet>0).length;
  const eHidden = S.units().filter(u=>u.owner===ENEMY && u.mesh.visible===false).length;
  const eShown = S.units().filter(u=>u.owner===ENEMY && u.mesh.visible!==false).length;
  const heroes = S.units().filter(u=>u.isHero).map(u=>u.heroClass).join(',')||'-';
  const fly = S.units().filter(u=>u.flying).length;
  const gwAlive = gw.alive, gwFlyH = (gw.alive ? (gw.mesh.position.y - worldHeight(gw.mesh.position.x, gw.mesh.position.z)).toFixed(1) : flyUp);
  const creeps = S.units().filter(u=>u.owner===2).length;
  const boss = S.units().some(u=>u.isBoss);
  const itemOk = !!(ph[0].items && ph[0].items.length>0 && ph[0].dmg>dmg0);   // picked up War Blade (+dmg)
  const obeliskOk = tob.owner===PLAYER && S.state.warBuff[PLAYER];            // captured + buff active
  S.setDifficulty('warlord'); const diffOk = S.state.res[ENEMY].gold===950 && S.state.diff.income===7;   // difficulty preset applies
  let tower5Ok = false;                                                       // towers upgrade up to level 5
  const ptw = S.buildings().find(b=>b.owner===PLAYER && b.type==='tower' && b.alive);
  if (ptw){ S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
    S.upgradeTower(ptw,'cannon',2); S.upgradeTower(ptw,'cannon',3); S.upgradeTower(ptw,'cannon',4); S.upgradeTower(ptw,'cannon',5);
    tower5Ok = ptw.tlvl===5 && ptw.dmg>=175; }
  // FROST TOWER (new control branch): upgrading to frost sets a chilling slow that strengthens per level
  let frostTowerOk=false; { const _eF=(window.__errs||[]).length;
    const ftw = S.spawnBuilding('tower', PLAYER, PB.x-60, PB.z-60, true); S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
    S.upgradeTower(ftw,'frost',2); const f2 = ftw.branch==='frost' && ftw.proj==='frost' && ftw.slow>0 && ftw.slowT>0 && ftw.atkType==='magic';
    const s2 = ftw.slow; S.upgradeTower(ftw,'frost',3); const stronger = ftw.slow < s2;   // higher level → lower mul → stronger slow
    frostTowerOk = f2 && stronger && (window.__errs||[]).length===_eF;
    ftw.alive=false; }   // despawn the test tower so it doesn't linger in the world
  // SNIPER TOWER (new branch): extreme range + heavy single-target damage that scales hard per level
  let sniperTowerOk=false; { const _eSn=(window.__errs||[]).length;
    const stw = S.spawnBuilding('tower', PLAYER, PB.x-62, PB.z-62, true); S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
    S.upgradeTower(stw,'sniper',2); const s2 = stw.branch==='sniper' && stw.proj==='arrow' && stw.range>=32 && stw.atkType==='pierce';
    const d2 = stw.dmg; S.upgradeTower(stw,'sniper',3); const harder = stw.dmg > d2;
    sniperTowerOk = s2 && harder && (window.__errs||[]).length===_eSn;
    stw.alive=false; }
  // BALLISTA (new RTS unit): long-range siege bolt that CAN target flyers (anti-air)
  let ballistaOk=false; { const _eBa=(window.__errs||[]).length;
    const bal = S.spawnUnit('ballista', PLAYER, PB.x-66, PB.z-42);
    const statOk = !!bal && bal.atk==='ranged' && bal.range>=20 && bal.atkType==='siege';
    const flyer = S.spawnUnit('galewing', ENEMY, PB.x-64, PB.z-42);   // a flyer 2 units away (the only enemy within sight 8)
    const canAir = !!bal && S.nearestEnemy(bal, 8) === flyer;          // ranged ballista can lock a flying target
    ballistaOk = statOk && canAir && (window.__errs||[]).length===_eBa;
    if (bal) bal.alive=false; if (flyer) flyer.alive=false; }
  // PIKEMAN: long-reach T1 pierce spear — out-reaches melee, 1.5x vs light armour, weak vs heavy
  let pikemanOk=false; { const _ePk=(window.__errs||[]).length;
    const pk = S.spawnUnit('pikeman', PLAYER, PB.x-66, PB.z-46);
    const statOk = !!pk && pk.atk==='melee' && pk.atkType==='pierce' && pk.range>=3.2 && S.tierOk(PLAYER,'pikeman');
    const lightFoe = S.spawnUnit('archer', ENEMY, PB.x-64, PB.z-46);   // light armour → pierce does 1.5x
    const heavyFoe = S.spawnUnit('knight', ENEMY, PB.x-62, PB.z-46);   // heavy armour → pierce does 0.65x
    let counterOk=false;
    if (pk && lightFoe && heavyFoe){
      const lH=lightFoe.hp, hH=heavyFoe.hp; S.dealDamage(lightFoe,20,pk); S.dealDamage(heavyFoe,20,pk);
      counterOk = (lH-lightFoe.hp) > (hH-heavyFoe.hp);   // same base hit lands harder on the light target
    }
    pikemanOk = statOk && counterOk && (window.__errs||[]).length===_ePk;
    if (pk) pk.alive=false; if (lightFoe) lightFoe.alive=false; if (heavyFoe) heavyFoe.alive=false; }
  // RAIDER: fastest ground flanker, light armour → a pikeman's pierce hits it harder than it hits a knight (pike↔cavalry counter)
  let raiderOk=false; { const _eRd=(window.__errs||[]).length;
    const rd = S.spawnUnit('raider', PLAYER, PB.x-66, PB.z-50);
    const fastest = !!rd && rd.speed >= UNIT.knight.speed && rd.speed >= UNIT.soldier.speed && !S.tierOk(PLAYER,'raider');  // T2-gated: not trainable at the test's T1 keep
    const spk = S.spawnUnit('pikeman', ENEMY, PB.x-64, PB.z-50);
    const kn = S.spawnUnit('knight', ENEMY, PB.x-62, PB.z-50);   // heavy armour reference
    let pikeCounter=false;
    if (rd && spk && kn){ const rH=rd.hp, kH=kn.hp; S.dealDamage(rd,20,spk); S.dealDamage(kn,20,spk);
      pikeCounter = (rH-rd.hp) > (kH-kn.hp); }   // pike pierce melts the light raider harder than the heavy knight
    raiderOk = fastest && pikeCounter && (window.__errs||[]).length===_eRd;
    if (rd) rd.alive=false; if (spk) spk.alive=false; if (kn) kn.alive=false; }
  // BANNERET: command aura → nearby friendly fighters get +dmg; out-of-range allies don't
  let bannerOk=false; { const _eBn=(window.__errs||[]).length;
    const bn   = S.spawnUnit('banneret', PLAYER, PB.x-66, PB.z-54);
    const near = S.spawnUnit('soldier',  PLAYER, PB.x-63, PB.z-54);   // inside aura range (≈3)
    const far  = S.spawnUnit('soldier',  PLAYER, PB.x-66, PB.z-80);   // outside aura range (≈26)
    S.applyAuras();
    const auraOn = !!bn && (near._auraDmg||0) >= 0.15 && (far._auraDmg||0) === 0;
    let dmgUp=false;
    const t1 = S.spawnUnit('knight', ENEMY, PB.x-60, PB.z-54), t2 = S.spawnUnit('knight', ENEMY, PB.x-58, PB.z-80);
    if (near && far && t1 && t2){ const a=t1.hp, b=t2.hp; S.dealDamage(t1,20,near); S.dealDamage(t2,20,far); dmgUp = (a-t1.hp) > (b-t2.hp); }
    bannerOk = auraOn && dmgUp && (window.__errs||[]).length===_eBn;
    [bn,near,far,t1,t2].forEach(e=>{ if (e) e.alive=false; }); }
  // DREADHORN: debuff aura → nearby ENEMIES take more damage; out-of-range enemies don't
  let dreadhornOk=false; { const _eDh=(window.__errs||[]).length;
    const dh   = S.spawnUnit('dreadhorn', PLAYER, PB.x-66, PB.z-94);
    const dnear= S.spawnUnit('soldier', ENEMY, PB.x-63, PB.z-94);   // enemy inside the debuff aura
    const dfar = S.spawnUnit('soldier', ENEMY, PB.x-66, PB.z-118);  // enemy out of range
    const dwork = S.spawnUnit('worker', ENEMY, PB.x-63, PB.z-92);   // enemy worker in range → must NOT be debuffed (anti-fighter only)
    S.applyAuras();
    const auraOn = !!dh && (dnear._vuln||0) >= 0.13 && (dfar._vuln||0) === 0 && (dwork._vuln||0) === 0;
    let dmgUp=false;
    const datk = S.spawnUnit('soldier', PLAYER, PB.x-60, PB.z-94);
    if (dnear && dfar && datk){ const a=dnear.hp, b=dfar.hp; S.dealDamage(dnear,20,datk); S.dealDamage(dfar,20,datk); dmgUp=(a-dnear.hp)>(b-dfar.hp); }
    dreadhornOk = auraOn && dmgUp && (window.__errs||[]).length===_eDh;
    [dh,dnear,dfar,datk,dwork].forEach(e=>{ if (e) e.alive=false; }); }
  // SHRINE OF VIGOR: a built structure passively regenerates nearby friendly units (heal aura)
  let shrineOk=false; { const _eSh=(window.__errs||[]).length;
    const sh = S.spawnBuilding('shrine', PLAYER, PB.x-66, PB.z-58, true);   // instant-built
    const wnear = S.spawnUnit('soldier', PLAYER, PB.x-63, PB.z-58); if (wnear) wnear.hp = 40;   // wounded, in range
    const wfar  = S.spawnUnit('soldier', PLAYER, PB.x-66, PB.z-86); if (wfar)  wfar.hp  = 40;   // wounded, out of range
    if (sh){ const hp0 = wnear.hp, far0 = wfar.hp;
      for (let i=0;i<4;i++) S.applyHealAuras(1/30);   // deterministic: heal pass only (no full-world sim) → no disturbance to later assertions
      shrineOk = wnear.hp > hp0 && wfar.hp <= far0 && (window.__errs||[]).length===_eSh; }
    if (sh) sh.alive=false; if (wnear) wnear.alive=false; if (wfar) wfar.alive=false; }
  // KITING: a ranged unit on cooldown backs away from an adjacent melee chaser (shoot-and-scoot)
  let kiteOk=false; { const _eKi=(window.__errs||[]).length;
    const arch = S.spawnUnit('archer', PLAYER, PB.x-66, PB.z-62);
    const chaser = S.spawnUnit('raider', ENEMY, PB.x-64.5, PB.z-62);   // melee threat ~1.5 away, inside archer.range*0.7
    if (arch && chaser){ chaser.stance='hold';                          // chaser stands still so we measure the archer's retreat
      arch.st='attack'; arch.target=chaser; arch.cool=1;                // on cooldown → should reposition, not shoot
      const d0 = Math.hypot(arch.mesh.position.x-chaser.mesh.position.x, arch.mesh.position.z-chaser.mesh.position.z);
      for (let i=0;i<3;i++) S.updateSim(1/30);
      const d1 = Math.hypot(arch.mesh.position.x-chaser.mesh.position.x, arch.mesh.position.z-chaser.mesh.position.z);
      kiteOk = arch._kiting===true && d1 > d0 && (window.__errs||[]).length===_eKi; }
    if (arch) arch.alive=false; if (chaser) chaser.alive=false; }
  // COUNTER LEGIBILITY: pure helpers that feed the HUD so players can SEE the counter matrix
  let legibilityOk=false; { const _eLg=(window.__errs||[]).length;
    const ch = S.counterHint('pierce');
    const chOk = !!ch && ch.strong.includes('light') && ch.weak.includes('heavy');
    const pk2 = S.spawnUnit('pikeman', PLAYER, PB.x-66, PB.z-70);
    const cp = S.combatProfile(pk2);
    const cpOk = !!cp && cp.atkType==='pierce' && cp.armor==='medium' && cp.strong.includes('light') && !!cp.icon;
    const bld = S.spawnBuilding('barracks', PLAYER, PB.x-72, PB.z-70, true);
    const cpNull = S.combatProfile(bld) === null;   // buildings have no combat profile
    const efOk = S.hitEffectiveness(1.5)==='super' && S.hitEffectiveness(0.65)==='resist' && S.hitEffectiveness(1.0)==='normal';
    legibilityOk = chOk && cpOk && cpNull && efOk && (window.__errs||[]).length===_eLg;
    if (pk2) pk2.alive=false; if (bld) bld.alive=false; }
  // FORGE EDGE DOCTRINE: Sharpened Edge adds damage ONLY on counter (super-effective) hits
  let edgeOk=false; { const _eEd=(window.__errs||[]).length;
    const frg = S.spawnBuilding('forge', PLAYER, PB.x-72, PB.z-74, true);
    S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
    const pkA = S.spawnUnit('pikeman', PLAYER, PB.x-66, PB.z-74);     // pierce attacker
    const foe1 = S.spawnUnit('archer', ENEMY, PB.x-64, PB.z-74);      // light armour → pierce 1.5x = counter hit
    const foe2 = S.spawnUnit('archer', ENEMY, PB.x-62, PB.z-74);
    let dmgBase=0; if (pkA && foe1){ const h=foe1.hp; S.dealDamage(foe1,20,pkA); dmgBase=h-foe1.hp; }   // edge still 0
    const started = !!frg && S.forgeResearch(frg,'edge');
    S.state.upg[PLAYER].edge = 3;                                     // force max for a clean delta
    let dmgEdge=0; if (pkA && foe2){ const h=foe2.hp; S.dealDamage(foe2,20,pkA); dmgEdge=h-foe2.hp; }
    edgeOk = started && dmgEdge > dmgBase && (window.__errs||[]).length===_eEd;
    [frg,pkA,foe1,foe2].forEach(e=>{ if (e) e.alive=false; }); S.state.upg[PLAYER].edge=0; }
  // PHALANX BRACE stance: a braced unit takes 30% less damage and holds ground
  let braceOk=false; { const _eBr=(window.__errs||[]).length;
    const pkN = S.spawnUnit('pikeman', PLAYER, PB.x-66, PB.z-78);
    const pkB = S.spawnUnit('pikeman', PLAYER, PB.x-64, PB.z-78);
    if (pkB) S.cmdStance([pkB], 'brace');
    const foe = S.spawnUnit('soldier', ENEMY, PB.x-62, PB.z-78);      // normal vs medium = 1.0 (isolates the brace 0.7x)
    let dN=0,dB=0;
    if (pkN && foe){ const h=pkN.hp; S.dealDamage(pkN,30,foe); dN=h-pkN.hp; }
    if (pkB && foe){ const h=pkB.hp; S.dealDamage(pkB,30,foe); dB=h-pkB.hp; }
    braceOk = !!pkB && pkB.stance==='brace' && dB < dN && (window.__errs||[]).length===_eBr;
    [pkN,pkB,foe].forEach(e=>{ if (e) e.alive=false; }); }
  // SHRINE → SANCTUARY upgrade: wider, stronger heal aura
  let sanctuaryOk=false; { const _eSa=(window.__errs||[]).length;
    const sh2 = S.spawnBuilding('shrine', PLAYER, PB.x-66, PB.z-86, true);
    S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
    const started = !!sh2 && S.startBuildingUpgrade(sh2, 'sanctuary');
    if (sh2 && sh2.up2) sh2.up2.timer = 0.0001;                       // fast-complete the build timer
    S.updateSim(1/30);                                                // updateBuilding completes it → applyBuildingUpgrade sets sh2.healAura
    const boosted = !!sh2 && !!sh2.healAura && sh2.healAura.hps > BUILDING.shrine.healAura.hps;
    const wfar = sh2 && S.spawnUnit('soldier', PLAYER, sh2.mesh.position.x, sh2.mesh.position.z-16);   // dist 16: outside base range 14, inside boosted 18
    if (wfar) wfar.hp=40;
    for (let i=0;i<3;i++) S.applyHealAuras(1/30);
    const healedFar = !!wfar && wfar.hp>40;
    sanctuaryOk = started && boosted && healedFar && (window.__errs||[]).length===_eSa;
    if (sh2) sh2.alive=false; if (wfar) wfar.alive=false; }
  // RECIPE: owning both components + paying combine → the recipe item replaces them
  let recipeOk=false; { const _eRc=(window.__errs||[]).length;
    const rh = S.spawnUnit('hero', PLAYER, PB.x-70, PB.z-48, 'warden');
    const mch = S.spawnBuilding('merchant', NEUTRAL, PB.x-68, PB.z-48, true);   // shop in range so buyItem works
    S.equipItem(rh, 'berserkaxe'); S.equipItem(rh, 'powercrystal'); S.state.res[PLAYER].gold = 9999;
    const dmg0 = rh.dmg, hadBoth = rh.items.includes('berserkaxe') && rh.items.includes('powercrystal');
    const bought = S.buyItem(rh, 'voidreaver');
    const combined = bought && rh.items.includes('voidreaver') && !rh.items.includes('berserkaxe') && !rh.items.includes('powercrystal') && rh.dmg>dmg0;
    recipeOk = hadBoth && combined && (window.__errs||[]).length===_eRc;
    rh.alive=false; if (mch) mch.alive=false; }
  // active items: hero buys a potion at the merchant and uses it to heal
  let activeOk = false;
  S.state.res[PLAYER].gold = 9999;
  // pin ph[0] onto the merchant + revive it: the preceding N-frame sim is RNG-driven, so the hero may have
  // wandered out of shop range or died — make the buy deterministic instead of flaky.
  const _merch = S.buildings().find(b=>b.isShop);
  if (_merch){ ph[0].alive=true; ph[0].hp=Math.max(ph[0].hp,200); ph[0].mesh.position.set(_merch.mesh.position.x, ph[0].mesh.position.y, _merch.mesh.position.z); }
  if (S.buyActive(ph[0], 'potion')){ ph[0].hp = 10; activeOk = S.useActive(ph[0], 'potion') && ph[0].hp > 10; }
  // wards: buy + place an observer ward → a vision source appears on the map
  const _wb=S.state.wards.length; let wardOk=false;
  if (S.buyActive(ph[0], 'observerward')) wardOk = S.useActive(ph[0], 'observerward') && S.state.wards.length===_wb+1 && S.state.wards[S.state.wards.length-1].sight>0;
  // races: Orc soldiers are tankier, Elf soldiers faster than Human (capture values before re-skin restats them)
  S.setRace(PLAYER,'human'); const _h=S.spawnUnit('soldier',PLAYER,PB.x-14,PB.z-16); const hHp=_h.maxHp, hSpd=_h.speed;
  S.setRace(PLAYER,'orc');   const oHp=S.spawnUnit('soldier',PLAYER,PB.x-16,PB.z-16).maxHp;
  S.setRace(PLAYER,'elf');   const eu=S.spawnUnit('soldier',PLAYER,PB.x-18,PB.z-16); const eSpd=eu.speed, eRace=eu.race;
  const raceOk = oHp>hHp && eSpd>hSpd && eRace==='elf';
  S.setRace(PLAYER,'human');
  // talents: leveling a hero to a talent level queues a pick; applyTalent grants the perk
  const fhT = S.spawnUnit('hero', PLAYER, PB.x-4, PB.z-4, 'warden'); fhT.xp = fhT.xpNext + 1;
  const pq0 = S.state.talentPending.length;
  const dummyT = S.units().find(u=>u.owner===2 && u.alive);
  if (dummyT) S.dealDamage(dummyT, 1, fhT);            // gainXp → level 2 → queues a talent
  S.applyTalent(ph[1], 6, 'crit');
  const talentOk = fhT.level>=2 && S.state.talentPending.length>pq0 && ph[1].crit===0.25;
  // adaptive-AI observations (judged from counts, not strict booleans)
  const eTowers = S.buildings().filter(b=>b.owner===ENEMY&&b.type==='tower').length;     // >2 = defenseAI built
  const eFighters = S.units().filter(u=>u.owner===ENEMY&&u.type!=='worker'&&!u.inTower).length;
  const eMoving = S.units().filter(u=>u.owner===ENEMY&&u.type!=='worker'&&u.st!=='idle').length;
  const eHeroes = S.units().filter(u=>u.owner===ENEMY&&u.isHero).length;                 // must be <=1 (no double-hero)
  // MOBA mode (Rift Clash): swap to the lane map, verify 3 lanes × 3 towers/side + 2 Ancients + creep waves (done LAST — it resets the world)
  S.state.mode='moba'; S.resetWorld(); buildMobaMap();
  const _mTowers = S.buildings().filter(b=>b.type==='tower').length, _mKeeps = S.buildings().filter(b=>b.type==='keep').length;
  const _mL5 = S.buildings().filter(b=>b.type==='tower' && b.tlvl===5).length;   // all lane towers ship at level 5
  S.spawnUnit('hero', PLAYER, ANCIENT[PLAYER].x+6, ANCIENT[PLAYER].z-6, 'warden');
  const _mu0 = S.units().length; spawnLaneWave(PLAYER); spawnLaneWave(ENEMY);
  const mobaOk = _mTowers===26 && _mL5===26 && _mKeeps===2 && !!MOBA_LANES && MOBA_LANES.length===3 && S.state.obstacles.length>0 && S.units().length > _mu0+10;   // 3 lanes×3 + 4 keep-guard towers, per side
  // RIFT CONDUITS: buildMobaMap places 3 capturable obelisks (war/gold/sight)
  const riftConduitOk = S.obelisks.length >= 3 && S.obelisks.some(o=>o.otype==='war') && S.obelisks.some(o=>o.otype==='gold') && S.obelisks.some(o=>o.otype==='sight');
  // RIFT LORD: the MOBA jungle boss scales with match time (early Roshan small, late one huge)
  let riftLordOk=false; { const _eRL=(window.__errs||[]).length; const t0=S.state.time;
    S.state.time=0;   const b0=S.spawnCreep('behemoth', ANCIENT[PLAYER].x+40, ANCIENT[PLAYER].z);
    S.state.time=300; const b1=S.spawnCreep('behemoth', ANCIENT[PLAYER].x+44, ANCIENT[PLAYER].z);
    riftLordOk = !!b0 && !!b1 && b1.maxHp>b0.maxHp && b1.bounty>b0.bounty && b0._riftLord===1 && b1._riftLord>1.5 && (window.__errs||[]).length===_eRL;
    if (b0) b0.alive=false; if (b1) b1.alive=false; S.state.time=t0; }
  // BOTS contest the Rift Conduits (AI parity): a healthy unthreatened bot moves to capture the nearest unowned conduit
  let botConduitOk=false; { const _eBc=(window.__errs||[]).length;
    const warOb = S.obelisks.find(o=>o.otype==='war');
    if (warOb){ const bh = S.spawnUnit('hero', PLAYER, warOb.mesh.position.x+24, warOb.mesh.position.z+24, 'warden');
      bh._bot=true; bh.hp=bh.maxHp; bh._botT=0; bh.level=1;
      driveBotHero(bh, 0.4);
      botConduitOk = bh.st==='move' && Math.hypot(bh.tx-warOb.mesh.position.x, bh.tz-warOb.mesh.position.z) < 6 && (window.__errs||[]).length===_eBc;
      bh.alive=false; } }
  // SKIRMISH MAPS: every map def builds cleanly with both keeps + its features, no errors
  let skmapOk=false; { const _eSk=(window.__errs||[]).length; let ok=true;
    for (const mk of ['duel','valley','frontier','goldrush','ironpass']){ const def=SKIRMISH_MAPS[mk]; S.state.mode='skirmish'; S.resetWorld(); resetAI();
      try { buildSkirmishMap(def); } catch(e){ ok=false; }
      const pk=S.buildings().some(b=>b.owner===PLAYER&&b.type==='keep'), ek=S.buildings().some(b=>b.owner===ENEMY&&b.type==='keep');
      const camps=(def.camps||[]).length, mines=S.nodes.filter(n=>n.rich).length;
      if (!pk || !ek || mines!==(def.superMines||[]).length) ok=false; }
    skmapOk = ok && (window.__errs||[]).length===_eSk; }
  // CAMPAIGN: mission framework — runtime init, objective/fail evaluation, timed triggers, win/lose transition
  let campaignOk=false; { const _eCp=(window.__errs||[]).length; let ok=true;
    window.__noBrief = true;
    S.state.mode='campaign'; S.resetWorld(); resetAI();
    buildSkirmishMap(SKIRMISH_MAPS[CAMPAIGN[0].map] || SKIRMISH_MAPS.valley);
    S.setRace(PLAYER, CAMPAIGN[0].race); S.setRace(ENEMY, CAMPAIGN[0].enemyRace);
    const c = S.state.campaign = initCampaignRuntime(CAMPAIGN[0], 0);
    if (c.objs.length !== CAMPAIGN[0].objectives.length || c.t!==0 || c.total!==missionPosition(0).total || c.last!==false) ok=false;   // total is per-CHAPTER now (human=5), not the full campaign
    // checkKeeps must NOT auto-decide a campaign (objective-driven): razing the enemy keep keeps status 'play'
    for (const b of S.buildings().filter(b=>b.owner===ENEMY&&b.type==='keep')) S.dealDamage(b, 1e7, { owner:PLAYER, atkType:'siege' });
    if (S.state.status!=='play') ok=false;                                   // campaign owns win/lose, not checkKeeps
    if (evalObjective({kind:'razeEnemyKeep'}, c) !== true) ok=false;          // ...but the objective DOES see it razed
    // objective kinds
    for (let i=0;i<4;i++) S.spawnUnit('soldier', PLAYER, PB.x-20+i, PB.z-20);
    if (evalObjective({kind:'haveN', type:'soldier', n:4}, c) !== true) ok=false;
    S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
    S.spawnBuilding('barracks', PLAYER, PB.x-34, PB.z-30, true);
    if (evalObjective({kind:'buildN', type:'barracks', n:1}, c) !== true) ok=false;
    S.state.res[PLAYER].gold=1600; if (evalObjective({kind:'collectGold', n:1500}, c)!==true) ok=false;
    c.t=200; if (evalObjective({kind:'survive', sec:180}, c)!==true) ok=false;
    c.startKills=S.state.stats.kills; S.state.stats.kills+=30; if (evalObjective({kind:'killN', n:25}, c)!==true) ok=false;
    // TIMED TRIGGER: crossing `at` fires once and spawns the enemy wave
    const eU0 = S.units().filter(u=>u.owner===ENEMY).length;
    c.def = { triggers:[{at:1, kind:'spawnEnemy', units:[{type:'raider',n:2}], front:0.5}], objectives:[], fail:[] };
    c.objs=[]; c.fails=[]; c.fired={}; c.t=0; tickCampaign(2);
    if (!(c.fired[0]===true && S.units().filter(u=>u.owner===ENEMY).length > eU0)) ok=false;
    // FAIL: keepLost → tick flips status to 'lost'
    S.state.status='play'; c.objs=[]; c.fails=[{spec:{kind:'keepLost'}, failed:false}];
    for (const b of S.buildings().filter(b=>b.owner===PLAYER&&b.type==='keep')) b.alive=false;
    tickCampaign(1/30); if (S.state.status!=='lost') ok=false;
    // WIN: all objectives done → status 'won'
    S.state.status='play'; c.fails=[]; c.objs=[{spec:{kind:'survive', sec:0}, done:false}];
    tickCampaign(1/30); if (S.state.status!=='won') ok=false;
    try { renderObjectives(); checkOverlay(); } catch(e){ ok=false; }
    // PROTECT: a defend-target alive keeps playing; its death → protectDead fail → lost
    S.state.status='play'; c.objs=[]; c.protectees=[];
    const pUnit = S.spawnUnit('cleric', PLAYER, PB.x-44, PB.z-44); pUnit._protect=true; pUnit._protectLabel='Test'; c.protectees.push(pUnit);
    c.fails=[{spec:{kind:'protectDead'}, failed:false}];
    tickCampaign(1/30); if (S.state.status!=='play') ok=false;                 // alive → still playing
    pUnit.alive=false; tickCampaign(1/30); if (S.state.status!=='lost') ok=false;   // dead → mission failed
    // DIALOGUE trigger fires once and populates the #dialogue box
    S.state.status='play'; c.objs=[]; c.fails=[]; c.protectees=[];
    c.def={ triggers:[{at:1, kind:'dialogue', who:'X', text:'DLGY'}], objectives:[], fail:[] }; c.fired={}; c.t=0;
    tickCampaign(2);
    if (!(c.fired[0]===true && document.getElementById('dialogue').innerHTML.includes('DLGY'))) ok=false;
    // OPTIONAL objective: completing it banks bonus gold and does NOT block (it's not required for victory)
    S.state.status='play'; c.bonusGold=0; c.def={ triggers:[], objectives:[], fail:[] }; c.fails=[];
    c.objs=[ {spec:{kind:'survive', sec:0, optional:true, reward:{gold:250}}, done:false}, {spec:{kind:'survive', sec:0}, done:false} ];
    tickCampaign(1/30);
    if (!(c.bonusGold===250 && S.state.status==='won')) ok=false;
    // progress gating: mission 0 unlocked by default, mission 1 locked until 0 is complete
    if (isMissionUnlocked(0, []) !== true || isMissionUnlocked(1, []) !== false) ok=false;
    if (isMissionUnlocked(1, [CAMPAIGN[0].id]) !== true) ok=false;
    // MAP-BASE RESOLUTION (regression guard): a non-valley mission must spawn waves at ITS map bases, not the valley globals
    { const fdef = CAMPAIGN.find(m=>m.map==='frontier') || CAMPAIGN[3]; const mb = SKIRMISH_MAPS[fdef.map];
      S.state.mode='campaign'; S.resetWorld(); resetAI(); buildSkirmishMap(mb);
      S.state.campaign = initCampaignRuntime(fdef, CAMPAIGN.indexOf(fdef));
      const fr=0.8, fx = mb.eb.x+(mb.pb.x-mb.eb.x)*fr, fz = mb.eb.z+(mb.pb.z-mb.eb.z)*fr;   // frontier(±135)→(-81,81); valley(±100)→(-60,60) — 21u apart
      fireTrigger({ kind:'spawnEnemy', units:[{type:'raider',n:1}], front:fr });
      const e = S.units().filter(u=>u.owner===ENEMY).sort((a,b)=>b.id-a.id)[0];
      if (!(e && Math.abs(e.mesh.position.x-fx)<8 && Math.abs(e.mesh.position.z-fz)<8)) ok=false; }
    // CHAPTERS: three independent campaigns; orc chapter unlocks on its own and an orc mission builds + reports its chapter position
    if (CHAPTERS.length !== 3) ok=false;
    { const orcList = chapterMissions('orc');
      if (orcList.length !== 5) ok=false;
      else {
        const orc0 = orcList[0].idx, orc1 = orcList[1].idx;
        if (isMissionUnlocked(orc0, []) !== true) ok=false;                          // orc ch.1 available regardless of the human chapter
        if (isMissionUnlocked(orc1, []) !== false) ok=false;                         // orc ch.2 locked until ch.1 done
        if (isMissionUnlocked(orc1, [CAMPAIGN[orc0].id]) !== true) ok=false;
        const op = missionPosition(orc0);
        if (!(op.pos===0 && op.total===5 && op.chapterName && op.nextIdx===orc1)) ok=false;
        const odef = CAMPAIGN[orc0], omb = SKIRMISH_MAPS[odef.map];                  // an orc mission builds cleanly + reports chapter-relative total/last
        S.state.mode='campaign'; S.resetWorld(); resetAI(); buildSkirmishMap(omb);
        S.setRace(PLAYER, odef.race); S.setRace(ENEMY, odef.enemyRace);
        const oc = S.state.campaign = initCampaignRuntime(odef, orc0);
        if (oc.total!==5 || oc.last!==false || oc.objs.length!==odef.objectives.length) ok=false;
      }
    }
    // ELF CHAPTER («Песнь Эльдары»): unlocks independently of BOTH other chapters; an elf mission builds cleanly
    { const elfList = chapterMissions('elf');
      if (elfList.length !== 5) ok=false;
      else {
        const elf0 = elfList[0].idx, elf1 = elfList[1].idx;
        if (isMissionUnlocked(elf0, []) !== true) ok=false;                          // elf ch.1 available from the start
        if (isMissionUnlocked(elf1, []) !== false) ok=false;                         // elf ch.2 locked until ch.1 done
        // completing OTHER chapters must NOT unlock elf ch.2 — only the elf chapter's own progress does
        const otherDone = CAMPAIGN.filter(m=>m.chapter!=='elf').map(m=>m.id);
        if (isMissionUnlocked(elf1, otherDone) !== false) ok=false;
        if (isMissionUnlocked(elf1, [CAMPAIGN[elf0].id]) !== true) ok=false;
        const ep = missionPosition(elf0);
        if (!(ep.pos===0 && ep.total===5 && ep.chapterName && ep.nextIdx===elf1)) ok=false;
        const edef = CAMPAIGN[elf0], emb = SKIRMISH_MAPS[edef.map];                  // an elf mission builds cleanly with the elf race applied
        S.state.mode='campaign'; S.resetWorld(); resetAI(); buildSkirmishMap(emb);
        S.setRace(PLAYER, edef.race); S.setRace(ENEMY, edef.enemyRace);
        const ec = S.state.campaign = initCampaignRuntime(edef, elf0);
        if (ec.total!==5 || ec.last!==false || ec.objs.length!==edef.objectives.length) ok=false;
        if (S.state.race[PLAYER]!=='elf') ok=false;
      }
    }
    // CARRY ISOLATION (regression guard): bonus gold is keyed per-chapter — it must NOT bleed between campaigns
    setCampaignCarry('human', 500);
    if (campaignCarryGold('human') !== 500 || campaignCarryGold('orc') !== 0 || campaignCarryGold('elf') !== 0) ok=false;
    setCampaignCarry('human', 0); setCampaignCarry('orc', 0); setCampaignCarry('elf', 0);   // cleanup so it doesn't affect a real session
    for (const ch of ['human','orc','elf']) for (const ck of HERO_PICKS) setCampaignHeroSnap(ch, ck, null);   // the win-test above may have banked a hero — don't pollute the profile (banks are per-chapter PER-CLASS)
    campaignOk = ok && (window.__errs||[]).length===_eCp;
    window.__noBrief=false; tdActive=false; S.state.status='play'; S.state.mode='skirmish'; S.state.campaign=null;
    S.setRace(PLAYER,'human'); S.setRace(ENEMY,'human'); }   // the chapter sub-blocks set orc/elf races — restore the baseline so later harness sections aren't race-dependent
  // HERO-CARRY: a chapter's hero persists across missions — snapshot→bank→fresh-hero apply round-trip, per-chapter isolation, clear
  let heroCarryOk=false; { const _eHk=(window.__errs||[]).length; let ok=true;
    const h1=S.spawnUnit('hero', PLAYER, PB.x+24, PB.z+24, 'warden'); S.linkPick(h1);
    h1.level=4; h1.xp=35; h1.maxHp+=120; h1.dmg+=9; h1.aspd=0.35;                    // hand-leveled fixture (gainXp is module-private; the COPY's fidelity is what's under test)
    const aid=(h1.abilities&&h1.abilities[0])||'strike'; h1.skillLvl={ [aid]:2 }; h1.skillPts=1;
    const itk=Object.keys(ITEMS)[0]; (h1.items = h1.items || []).push(itk);         // items[] is lazily created on first shop buy — init it for the fixture
    setCampaignHeroSnap('elf', 'warden', S.heroCarrySnapshot(h1));
    const bank=campaignHeroSnap('elf', 'warden');
    if (!bank || bank.level!==4 || bank.heroClass!=='warden') ok=false;              // banked + survives the JSON round-trip
    if (campaignHeroSnap('orc','warden') || campaignHeroSnap('elf','archon')) ok=false;   // per-chapter AND per-class isolation
    const h2=S.spawnUnit('hero', PLAYER, PB.x+28, PB.z+24, 'warden'); S.linkPick(h2);
    S.applyHeroSnapshot(h2, bank);
    if (!(h2.level===4 && h2.maxHp===h1.maxHp && h2.dmg===h1.dmg && h2.hp===h2.maxHp && h2.aspd===0.35
       && h2.items.includes(itk) && (h2.skillLvl[aid]||0)===2 && h2.skillPts===1)) ok=false;
    const ds={ heroClass:'archon', level:3, maxHp:500, dmg:30, ult:'tempest' };      // deadHero-shaped input (ult is already a key string) must carry too
    const s2=S.heroCarrySnapshot(ds); if (!s2 || s2.ult!=='tempest' || s2.level!==3) ok=false;
    setCampaignHeroSnap('elf', 'warden', null); if (campaignHeroSnap('elf','warden')) ok=false;   // clear works
    h1.alive=false; h2.alive=false;                                                  // despawn the fixtures
    heroCarryOk = ok && (window.__errs||[]).length===_eHk; }
  // RACE UNITS: Berserker (orc-only, RAGE below 40% hp) + Glaivedancer (elf-only, EVASION vs physical) + RACE_LOCK gate
  let raceUnitOk=false; { const _eRu=(window.__errs||[]).length; let ok=true;
    S.setRace(PLAYER,'orc');
    const bz=S.spawnUnit('berserker', PLAYER, PB.x+30, PB.z+18); S.linkPick(bz);
    const k1=S.spawnUnit('knight', ENEMY, PB.x+34, PB.z+18), k2=S.spawnUnit('knight', ENEMY, PB.x+38, PB.z+18);
    const hp1=k1.hp; S.dealDamage(k1, bz.dmg, bz); const dFull=hp1-k1.hp;            // healthy berserker hit
    bz.hp = bz.maxHp*0.3;                                                            // drop below the 40% rage threshold
    const hp2=k2.hp; S.dealDamage(k2, bz.dmg, bz); const dRage=hp2-k2.hp;            // enraged hit on an identical knight
    if (!(dRage > dFull)) ok=false;
    S.setRace(PLAYER,'elf');
    const gd=S.spawnUnit('glaivedancer', PLAYER, PB.x+30, PB.z+22); gd.evasion=1;    // force the dodge roll for determinism
    const sd=S.spawnUnit('soldier', ENEMY, PB.x+34, PB.z+22), mg=S.spawnUnit('mage', ENEMY, PB.x+38, PB.z+22);
    const ghp=gd.hp; S.dealDamage(gd, 30, sd); if (gd.hp!==ghp) ok=false;            // physical (normal) → MISS
    S.dealDamage(gd, 30, mg); if (!(gd.hp<ghp)) ok=false;                            // magic always connects
    const ghp2=gd.hp; S.dealDamage(gd, 30, sd, {spell:true}); if (!(gd.hp<ghp2)) ok=false;   // SPELL damage from a physical attacker is undodgeable (hero abilities pass {spell:true})
    { const bk=S.buildings().find(b=>b.owner===PLAYER&&b.type==='barracks'&&b.alive); // RACE_LOCK: the gate is the RACE, not the tier
      const kp=S.buildings().find(b=>b.owner===PLAYER&&b.type==='keep'&&b.alive);
      if (bk&&kp){ const t0=kp.tier, g0=S.state.res[PLAYER].gold, w0=S.state.res[PLAYER].wood;
        kp.tier=2; S.state.res[PLAYER].gold=9999; S.state.res[PLAYER].wood=9999;
        if (S.queueTrain(bk,'berserker')!==false) ok=false;                          // an elf player cannot queue the orc unique
        if (S.queueTrain(bk,'legionnaire')!==false) ok=false;                        // ...nor the human one
        if (S.queueTrain(bk,'glaivedancer')!==true) ok=false;                        // but CAN queue its own
        bk.queue.length=0; kp.tier=t0; S.state.res[PLAYER].gold=g0; S.state.res[PLAYER].wood=w0; S.recomputeFood(); }
      else ok=false; }
    S.setRace(PLAYER,'human');
    // FORMATION: a legionnaire in a tight line takes less damage than an isolated one (same attacker/dmg)
    { const l1=S.spawnUnit('legionnaire', PLAYER, PB.x+30, PB.z+26), l2=S.spawnUnit('legionnaire', PLAYER, PB.x+33, PB.z+26),
            l3=S.spawnUnit('legionnaire', PLAYER, PB.x+30, PB.z+29), iso=S.spawnUnit('legionnaire', PLAYER, PB.x+60, PB.z+60);
      const att=S.spawnUnit('soldier', ENEMY, PB.x+36, PB.z+26);
      if (!(S.formationCount(l1)===2 && S.formationCount(iso)===0)) ok=false;          // l1 has exactly 2 legionnaire neighbours (l2,l3); a lone legionnaire counts 0
      const a0=l1.hp; S.dealDamage(l1, 40, att, {spell:true}); const dLine=a0-l1.hp;   // spell:true so the roll can't MISS (legionnaire has no evasion, but keep it deterministic-shaped)
      const b0=iso.hp; S.dealDamage(iso, 40, att, {spell:true}); const dIso=b0-iso.hp;
      if (!(dLine < dIso)) ok=false;
      l2.inTower = {}; l3.inTower = {};                                               // FORM-1: garrisoned legionnaires must NOT anchor the line (sheltered, can't be hit)
      if (S.formationCount(l1)!==0) ok=false;
      l1.alive=false; l2.alive=false; l3.alive=false; iso.alive=false; att.alive=false; }
    bz.alive=false; k1.alive=false; k2.alive=false; gd.alive=false; sd.alive=false; mg.alive=false;
    raceUnitOk = ok && (window.__errs||[]).length===_eRu; }
  // WEATHER: setWeather round-trips every preset without throwing, unknown falls back to clear, then restore
  let weatherOk=false; { const _eWx=(window.__errs||[]).length; let ok=true;
    for (const w of ['rain','snow','overcast','clear']){ setWeather(w); if (getWeather()!==w) ok=false; }
    setWeather('rain'); if (getWaterMood().rain!==1) ok=false;                     // water dimples in the rain
    setWeather('clear'); if (getWaterMood().rain!==0) ok=false;                    // calm water otherwise
    setWeather('nonsense'); if (getWeather()!=='clear') ok=false;                  // unknown preset → clear
    setWeather('clear');
    weatherOk = ok && (window.__errs||[]).length===_eWx; }
  // TIME OF DAY: composes with weather (night dims the sun vs day under the SAME weather); unknown→day; restore
  let todOk=false; { const _eTd=(window.__errs||[]).length; let ok=true;
    setTimeOfDay('day'); setWeather('clear'); const dayI = sun.intensity;
    setTimeOfDay('night'); if (getTimeOfDay()!=='night') ok=false;
    const nightI = sun.intensity;
    if (!(nightI < dayI)) ok=false;                                                // night is dimmer than day at the same (clear) weather
    setTimeOfDay('nonsense'); if (getTimeOfDay()!=='day') ok=false;                // unknown → day
    setTimeOfDay('day'); setWeather('clear');
    todOk = ok && (window.__errs||[]).length===_eTd; }
  // TOWER DEFENSE: map builds with a Core, a wave spawns marchers, a marcher at the Core costs a life, a kill pays gold
  let tdOk=false; { const _eTd=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap();
    const coreOk = S.buildings().some(b=>b.owner===PLAYER && b.type==='keep');
    startTdWave(); const queued = tdQueue.length>0;
    while (tdQueue.length) spawnTdEnemy(tdQueue.shift());              // emit the whole wave at once
    const marchers = S.units().filter(u=>u._td && u.alive).length;
    const lives0 = tdLives; const m0 = S.units().find(u=>u._td && u.alive);
    if (m0) m0.mesh.position.set(tdCore.x, m0.mesh.position.y, tdCore.z);   // shove one onto the Core
    updateTd(1/30); const lifeLost = tdLives === lives0-1;
    const g0 = S.state.res[PLAYER].gold; const m1 = S.units().find(u=>u._td && u.alive);
    if (m1) S.dealDamage(m1, 1e7, { owner:PLAYER, atkType:'normal' });        // tower kills a marcher
    const goldUp = S.state.res[PLAYER].gold > g0;
    // towers upgrade all the way to level 10
    S.state.res[PLAYER].gold = 99999; S.state.res[PLAYER].wood = 99999;
    const tw = S.placeBuilding('tower', PLAYER, tdCore.x+22, tdCore.z);
    let lvl10Ok=false; if (tw){ let ok=true; for (let L=2;L<=10;L++) if (!S.upgradeTower(tw,'cannon',L)) ok=false; lvl10Ok = ok && tw.tlvl===10 && tw.dmg>=600; }
    tdOk = coreOk && queued && marchers>0 && lifeLost && goldUp && lvl10Ok && (window.__errs||[]).length===_eTd;
    tdActive=false; S.state.mode='skirmish'; }
  // TD enemy archetypes: runner is faster, brute is tankier, wraith flies — each spawns cleanly
  let enemiesOk=false; { const _eE=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap();
    const spawn=(arch)=>{ const pre=new Set(S.units()); spawnTdEnemy({arch, hpMul:1, bounty:1}); return S.units().find(u=>!pre.has(u)); };
    const g=spawn('grunt'), r=spawn('runner'), b=spawn('brute'), wr=spawn('wraith'), sb=spawn('shieldbearer');
    let shieldOk = !!sb && (sb.shield||0) > 0 && sb.armor==='medium';   // absorb-shield + medium armour (so no attack type is penalised vs it)
    if (sb){ sb._burn = { dps:90, t:1, src:{ owner:PLAYER } }; const sh0=sb.shield, hp0=sb.hp; S.updateSim(1/30);
      shieldOk = shieldOk && sb.shield < sh0 && sb.hp >= hp0; }   // a burn DoT drains the SHIELD, not the HP (doesn't bypass it)
    enemiesOk = !!(g&&r&&b&&wr) && r.speed>g.speed && b.maxHp>g.maxHp && wr.flying===true && shieldOk && (window.__errs||[]).length===_eE;
    tdActive=false; S.state.mode='skirmish'; }
  // BEACON tower: a support pylon that amplifies the damage of friendly towers within its aura (and doesn't shoot itself)
  let beaconOk=false; { const _eBc=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap(); S.state.res[PLAYER].gold=99999; S.state.res[PLAYER].wood=99999;
    const cannon = S.placeBuilding('tower', PLAYER, tdCore.x+30, tdCore.z); if (cannon) S.upgradeTower(cannon, 'cannon', 2);
    const far    = S.placeBuilding('tower', PLAYER, tdCore.x-30, tdCore.z); if (far) S.upgradeTower(far, 'cannon', 2);
    const beacon = S.placeBuilding('tower', PLAYER, tdCore.x+33, tdCore.z); if (beacon) S.upgradeTower(beacon, 'beacon', 2);
    const ampNear = cannon ? S.towerAmp(cannon) : 0;     // cannon is within the beacon aura → amplified
    const ampFar  = far ? S.towerAmp(far) : 0;           // far cannon is out of range → no amp
    const beaconSilent = !!beacon && beacon.dmg===0 && beacon.amp>0;   // the beacon itself doesn't shoot
    beaconOk = ampNear>0 && ampFar===0 && beaconSilent && (window.__errs||[]).length===_eBc;
    tdActive=false; S.state.mode='skirmish'; }
  // TD player powers: Meteor damages the cluster nearest the Core, Freeze slows everyone — both go on cooldown
  let tdPowersOk=false; { const _eP=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap();
    startTdWave(); while (tdQueue.length) spawnTdEnemy(tdQueue.shift());
    const m = S.units().filter(u=>u._td && u.alive); m.forEach(u=>{ u.maxHp = u.hp = 1e6; });   // unkillable so meteor doesn't one-shot them (leaves targets for the freeze check)
    const hp0 = m.reduce((s,u)=>s+u.hp,0);
    tdCast('meteor'); const meteorHit = m.reduce((s,u)=>s+u.hp,0) < hp0 && tdCd.meteor>0;
    tdCast('freeze'); const froze = m.some(u=>u.slow) && tdCd.freeze>0;
    const g0 = S.state.res[PLAYER].gold; tdCast('goldrush'); const goldRushOk = S.state.res[PLAYER].gold > g0 && tdCd.goldrush>0;
    tdLives = 5; tdCast('repair'); const repairOk = tdLives === 9 && tdCd.repair>0;        // +4 heal, capped at tdLivesMax(20)
    tdLives = tdLivesMax; const before = tdLives; tdCd.repair = 0; tdCast('repair'); const repairCapOk = tdLives === before && tdCd.repair===0;   // full → no-op, cooldown not wasted
    S.state.tdOvercharge = 0; tdCast('overcharge'); const overOk = S.state.tdOvercharge > 0 && (S.state.tdOverMul||1) < 1 && tdCd.overcharge>0;   // boosts tower fire rate for a window
    tdPowersOk = meteorHit && froze && goldRushOk && repairOk && repairCapOk && overOk && (window.__errs||[]).length===_eP;
    tdActive=false; S.state.mode='skirmish'; }
  // SPLITTER enemy: slaying one records a split (sim) that updateTd drains into 2 shards mid-road
  let tdSplitOk=false; { const _eSp=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap(); S.state.status='play';
    const sp = spawnTdEnemy({arch:'splitter', hpMul:1, bounty:5});
    const hadSplit = !!(sp && sp._tdSplit && sp._tdSplit.count===2);
    S.dealDamage(sp, 9e9, null);                                  // slay it → sim records a pending split
    const queuedOne = (S.state.tdSplits||[]).length===1;
    updateTd(1/30);                                              // drains the split → 2 shards march on
    const drained = (S.state.tdSplits||[]).length===0;
    const shards = S.units().filter(u=>u._td && u.alive && !u._tdSplit).length;
    tdSplitOk = hadSplit && sp && sp.alive===false && queuedOne && drained && shards>=2 && (window.__errs||[]).length===_eSp;
    tdActive=false; S.state.mode='skirmish'; }
  // MENDER enemy: heals a wounded marcher standing nearby each updateTd tick
  let tdMenderOk=false; { const _eMn=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap(); S.state.status='play';
    const men = spawnTdEnemy({arch:'mender', hpMul:1, bounty:5});
    const ally = spawnTdEnemy({arch:'grunt', hpMul:1, bounty:5});
    ally.mesh.position.set(men.mesh.position.x+3, men.mesh.position.y, men.mesh.position.z);   // within heal radius
    ally.hp = Math.max(1, Math.floor(ally.maxHp*0.4)); const hp0 = ally.hp;
    updateTd(0.5);                                              // mender heals the wounded ally
    tdMenderOk = !!(men && men._tdHeal) && ally.alive && ally.hp > hp0 && (window.__errs||[]).length===_eMn;
    tdActive=false; S.state.mode='skirmish'; }
  // TD MAPS: every map (incl. the new "Maw") builds a Core + a valid road with no errors
  let tdMapsOk=false; { const _eM=(window.__errs||[]).length; let ok=true;
    for (const mk of ['serpent','switchback','longmarch','spiral','crossroads','maw']){
      S.state.mode='td'; S.resetWorld(); resetAI();
      try { buildTdMap(TD_MAPS[mk]); } catch(e){ ok=false; }
      const core = S.buildings().some(b=>b.owner===PLAYER && b.type==='keep');
      if (!core || !TD_MAPS[mk].road || TD_MAPS[mk].road.length<2) ok=false; }
    tdMapsOk = ok && (window.__errs||[]).length===_eM;
    tdActive=false; S.state.mode='skirmish'; }
  // ENDLESS TD: at wave 100 with no marchers, Endless advances to wave 101 instead of winning + records a personal best
  let tdEndlessOk=false; { const _eE=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); tdEndless=true; buildTdMap(); S.state.status='play';
    tdWave=TD_TOTAL; tdQueue.length=0; tdBetweenT=0.001;
    updateTd(0.05);                                              // lull → Endless starts the next wave (no win)
    const advanced = tdWave===TD_TOTAL+1 && S.state.status==='play';
    const bestOk = tdBest() >= TD_TOTAL+1;                       // startTdWave persisted the new best
    tdEndlessOk = advanced && bestOk && (window.__errs||[]).length===_eE;
    tdEndless=false; tdActive=false; S.state.mode='skirmish'; }
  // TOWER TARGET PRIORITY: a tower picks its victim by mode (Closest/First/Last/Strongest)
  let towerTargetOk=false; { const _eT=(window.__errs||[]).length;
    S.state.mode='td'; S.resetWorld(); resetAI(); buildTdMap();
    const tw = S.spawnBuilding('tower', PLAYER, 0, 0, true); tw.range = 500;   // huge range so all test enemies qualify
    const eNear = S.spawnUnit('soldier', ENEMY, 3, 0);  eNear.hp=50;  eNear._tdWp=1;   // close · weak · early on the road
    const eFar  = S.spawnUnit('soldier', ENEMY, 40, 0); eFar.hp=900;  eFar._tdWp=7;     // far · tanky · furthest along
    tw.targetMode='near';   const tNear   = S.towerTarget(tw)===eNear;
    tw.targetMode='strong'; const tStrong = S.towerTarget(tw)===eFar;
    tw.targetMode='first';  const tFirst  = S.towerTarget(tw)===eFar;    // highest _tdWp = closest to Core
    tw.targetMode='last';   const tLast   = S.towerTarget(tw)===eNear;   // lowest _tdWp
    tw.targetMode='strong'; S.cycleTowerTarget(tw); const tCycle = tw.targetMode==='near';   // last mode wraps back to 'near'
    towerTargetOk = tNear && tStrong && tFirst && tLast && tCycle && (window.__errs||[]).length===_eT;
    tdActive=false; S.state.mode='skirmish'; }
  // AUTO-UPDATE: the version-compare drives the ОБНОВИТЬ prompt (newer server build → update available)
  const updateOk = updateAvailable(100,{build:101})===true && updateAvailable(100,{build:100})===false && updateAvailable(100,{build:99})===false && updateAvailable(100,null)===false;
  // SETTINGS: master volume clamps to [0,1] & persists; language round-trips
  let settingsOk=false; { const _v0=getVolume(), _l0=getLang();
    setVolume(0.5); const volSet = Math.abs(getVolume()-0.5)<1e-6;
    setVolume(2);   const volHi  = getVolume()===1; setVolume(-1); const volLo = getVolume()===0;
    setLang('ru'); const langRu = getLang()==='ru'; setLang('en'); const langEn = getLang()==='en';
    setVolume(_v0); setLang(_l0);                                         // restore so the live UI is unaffected
    settingsOk = volSet && volHi && volLo && langRu && langEn; }
  // PROFILE: recordMatch increments games/wins/kills and persists; win-only bumps wins
  let profileOk=false; { const a = getProfile();
    const b = recordMatch({ won:true, kills:5 });
    const c = recordMatch({ won:false, kills:3 });
    profileOk = b.games===a.games+1 && b.wins===a.wins+1 && b.kills===a.kills+5
             && c.games===a.games+2 && c.wins===a.wins+1 && c.kills===a.kills+8
             && getProfile().games===c.games; }   // persisted
  // ACHIEVEMENTS: a win unlocks 'First Victory'; the badge persists + the catalog is populated
  let achvOk=false; { recordMatch({ won:true, kills:1 });
    achvOk = ACHIEVEMENTS.length>=6 && getAchievements().has('firstwin'); }
  // TIPS: rotating hero-pick hints — catalog populated & localized lookup returns a real string
  let tipsOk=false; { tipsOk = TIPS.length>=10 && typeof tipText(0)==='string' && tipText(0).length>8 && tipText(TIPS.length)===tipText(0); }   // index wraps
  document.title = `TEST gold=${Math.floor(S.state.res[0].gold)} pUnits=${pU} status=${S.state.status} heroes=${heroes} fly=${fly} creeps=${creeps} boss=${boss} skmapOk=${skmapOk} campaignOk=${campaignOk} heroCarryOk=${heroCarryOk} raceUnitOk=${raceUnitOk} weatherOk=${weatherOk} todOk=${todOk} tdOk=${tdOk} enemiesOk=${enemiesOk} tdPowersOk=${tdPowersOk} tdSplitOk=${tdSplitOk} tdMenderOk=${tdMenderOk} tdMapsOk=${tdMapsOk} tdEndlessOk=${tdEndlessOk} towerTargetOk=${towerTargetOk} updateOk=${updateOk} settingsOk=${settingsOk} profileOk=${profileOk} achvOk=${achvOk} tipsOk=${tipsOk} abilOk=${abilOk} castOk=${castOk} flyH=${gwFlyH} itemOk=${itemOk} shopOk=${shopOk} obeliskOk=${obeliskOk} spireOk=${spireOk} alertOk=${alertOk} garrisonOk=${garrisonOk} xpDmgOk=${xpDmgOk} vetDmgOk=${vetDmgOk} xpBldOk=${xpBldOk} superOk=${superOk} campOk=${campOk} autoCastOk=${autoCastOk} leadXpOk=${leadXpOk} repairBtnOk=${repairBtnOk} bUpOk=${bUpOk} diffOk=${diffOk} tower5Ok=${tower5Ok} frostTowerOk=${frostTowerOk} sniperTowerOk=${sniperTowerOk} beaconOk=${beaconOk} ballistaOk=${ballistaOk} pikemanOk=${pikemanOk} raiderOk=${raiderOk} bannerOk=${bannerOk} dreadhornOk=${dreadhornOk} shrineOk=${shrineOk} kiteOk=${kiteOk} legibilityOk=${legibilityOk} edgeOk=${edgeOk} braceOk=${braceOk} sanctuaryOk=${sanctuaryOk} recipeOk=${recipeOk} talentOk=${talentOk} activeOk=${activeOk} wardOk=${wardOk} raceOk=${raceOk} championOk=${championOk} patrolOk=${patrolOk} queueOk=${queueOk} stanceOk=${stanceOk} mercCampOk=${mercCampOk} formationOk=${formationOk} qolOk=${qolOk} announceOk=${announceOk} itemsOk=${itemsOk} sellOk=${sellOk} heroSkillsOk=${heroSkillsOk} ultRevivalOk=${ultRevivalOk} autoReviveOk=${autoReviveOk} skillsAllOk=${skillsAllOk}(${castWins}/${castTries}) newHeroOk=${newHeroOk} dominatorOk=${dominatorOk} vortexOk=${vortexOk} drainOk=${drainOk} bleedOk=${bleedOk} rampageOk=${rampageOk} singularityOk=${singularityOk} ultSummonOk=${ultSummonOk} aspdOk=${aspdOk} runeOk=${runeOk} botShopOk=${botShopOk} activeItemOk=${activeItemOk} cheeseOk=${cheeseOk} fortifyOk=${fortifyOk} smokeOk=${smokeOk} activeRelayOk=${activeRelayOk} mobaOk=${mobaOk} riftConduitOk=${riftConduitOk} riftLordOk=${riftLordOk} botConduitOk=${botConduitOk} AI[towers=${eTowers},fighters=${eFighters},moving=${eMoving},heroes=${eHeroes}]${errs}`;
}
// re-apply camera focus last so ?foc wins over the hero-pick's auto-focus (debug screenshots)
if (_foc){ const [fx,fz] = _foc.split(',').map(Number); if (!isNaN(fx)&&!isNaN(fz)) focusOn(fx, fz); }
requestAnimationFrame(frame);

// expose for headless verification
window.__rb = { S, controls, camera, cam, focusOn, updateCamera, fogIsVisible, fogIsExplored };
