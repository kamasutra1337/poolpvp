// ai.js — adaptive enemy AI: economy + counter-composition army, obelisk contesting,
// split-army raids, and reactive tower defense. All built on existing sim hooks.
import { ENEMY, PLAYER, HERO_PICKS, COUNTER_PICK, TOWER_BUILD_CHANCE, MAX_TOWERS } from './data.js';
import * as S from './sim.js';

const ai = { trainT: 4, waveT: 22, raidT: 40, obeliskT: 10, defenseT: 14, farmT: 0, lastHp: undefined };

export function resetAI(){
  ai.trainT = 4; ai.waveT = 22; ai.raidT = 40; ai.obeliskT = 10; ai.defenseT = 14; ai.farmT = 0; ai.lastHp = undefined;
}

// pick a unit that counters the player's dominant armour type (falls back to a random mix)
function pickArmy(){
  const comp = S.armyComposition(PLAYER);
  const vals = Object.values(comp);
  let dom = null, best = 0; for (const k in comp){ if (comp[k] > best){ best = comp[k]; dom = k; } }
  const tie = vals.length > 1 && vals.every(v => v === vals[0]);
  const uniq = S.state.race[ENEMY]==='orc' ? 'berserker' : S.state.race[ENEMY]==='elf' ? 'glaivedancer' : 'legionnaire';   // the AI fields its race's exclusive unit too (player-mechanic parity)
  if (uniq && Math.random() < 0.08) return uniq;            // BEFORE the counter-pick branch — the unique stays in the mix all game, not only pre-dominance
  if (dom === 'light' && S.state.race[PLAYER]==='elf' && Math.random() < 0.35) return 'mage';   // elf light armies hide dodging Glaivedancers — field the undodgeable magic counter
  if (!dom || tie){ const r = Math.random();
    return r<0.3?'soldier' : r<0.44?'pikeman' : r<0.55?'raider' : r<0.63?'banneret' : r<0.7?'dreadhorn' : r<0.82?'archer' : r<0.91?'knight' : 'mage'; }
  if (dom === 'light'){ const r = Math.random(); if (r < 0.4) return 'pikeman'; if (r < 0.7) return 'raider'; }  // pierce spear OR fast flanker punishes a light/ranged army
  return COUNTER_PICK[dom] || 'soldier';
}

const CASTER = { mage:1, cleric:1, galewing:1 };

export function updateAI(dt){
  if (S.state.status !== 'play') return;
  if (S.state.mode === 'moba') return;     // MOBA heroes (allies + enemies) are driven by the bot brain in main.updateMoba; auto-revive is automatic
  if (S.state.mode === 'td') return;       // Tower Defense: the "enemy" is just scripted wave-marchers (main.updateTd); no economy/base AI
  if (S.state.diff.income) S.state.res[ENEMY].gold += S.state.diff.income * dt;   // difficulty passive income

  // keep idle workers gathering
  for (const u of S.units()){
    if (u.owner!==ENEMY) continue;
    if (u.type==='worker' && u.st==='idle'){ const n = S.nearestNode(u, Math.random()<0.6?'gold':'wood'); if (n) S.assignGather(u, n); }
  }

  const barracks = S.buildings().find(b => b.owner===ENEMY && b.type==='barracks' && b.state==='done');
  const spire    = S.buildings().find(b => b.owner===ENEMY && b.type==='spire'    && b.state==='done');
  const keep     = S.buildings().find(b => b.owner===ENEMY && b.type==='keep'     && b.state==='done');
  const forge    = S.buildings().find(b => b.owner===ENEMY && b.type==='forge'    && b.state==='done');

  // ---- training: counter-composition ----
  ai.trainT -= dt;
  if (ai.trainT <= 0){
    ai.trainT = (5 + Math.random()*4) * S.state.diff.trainMul;
    const food = S.state.food[ENEMY];
    const workerCount = S.units().filter(u=>u.owner===ENEMY && u.type==='worker').length;
    const workerTarget = (S.state.diff && S.state.diff.workers) || 6;   // economy saturation scales with difficulty
    if (keep && workerCount < workerTarget && S.canAfford(ENEMY,'worker')) S.queueTrain(keep, 'worker');
    else if (food.used < food.cap - 2){
      if (barracks && S.ownerTier(ENEMY)>=3 && Math.random()<0.3 && S.canAfford(ENEMY,'champion')){
        S.queueTrain(barracks, 'champion');                  // elite once the enemy reaches Castle
      } else {
        const pick = pickArmy();
        const bld = CASTER[pick] ? spire : barracks;          // casters/flyer come from the Spire
        if (!(bld && S.queueTrain(bld, pick)) && barracks) S.queueTrain(barracks, 'soldier');   // fall back
      }
    }
  }

  // ---- hero (recruit / revive) ----
  if (keep && !S.heroAlive(ENEMY) && !S.heroSnapshot(ENEMY) && !keep.queue.includes('hero') && S.canAfford(ENEMY,'hero')){
    S.queueTrain(keep, 'hero', HERO_PICKS[Math.floor(Math.random()*HERO_PICKS.length)]);
  }
  if (keep && S.heroSnapshot(ENEMY) && S.state.res[ENEMY].gold > S.reviveCost(S.heroSnapshot(ENEMY))+100) S.reviveHero(keep);

  // ---- tech: keep upgrade + forge/spire research ----
  if (keep && !keep.upgrading){ const up = S.keepUpgradeInfo(keep);
    if (up && S.state.res[ENEMY].gold > up.gold+150 && S.state.res[ENEMY].wood > up.wood+80) S.upgradeKeep(keep); }
  if (forge && !forge.research && S.state.res[ENEMY].gold > 400){
    const kind = ['weapon','armor','edge'][Math.floor(Math.random()*3)]; if (S.forgeInfo(forge, kind)) S.forgeResearch(forge, kind); }
  if (spire && !spire.research && S.state.res[ENEMY].gold > 360){
    const kind = Math.random()<0.5?'arcane':'divine'; if (S.spireInfo(spire, kind)) S.spireResearch(spire, kind); }
  // building upgrades (Drill/Banner on barracks, Granary on a farm)
  if (barracks && !barracks.up2 && S.state.res[ENEMY].gold > 320){ const ups=S.buildingUpgrades(barracks); if (ups.length) S.startBuildingUpgrade(barracks, ups[0].key); }

  // ---- farm when supply-blocked ----
  ai.farmT -= dt;
  const farms = S.buildings().filter(b => b.owner===ENEMY && b.type==='farm').length;
  if (keep && ai.farmT<=0 && farms < 5 && S.state.food[ENEMY].cap < 40 &&
      S.state.food[ENEMY].used >= S.state.food[ENEMY].cap-2 && S.canAfford(ENEMY,'farm')){
    ai.farmT = 12;
    const a = Math.random()*6.28, r = 18 + Math.random()*8;
    S.placeBuilding('farm', ENEMY, keep.mesh.position.x + Math.cos(a)*r, keep.mesh.position.z + Math.sin(a)*r);
  }

  const fighters = S.units().filter(u => u.owner===ENEMY && u.type!=='worker' && !u.inTower);

  // ---- contest obelisks (only with spare army so the wave isn't starved) ----
  ai.obeliskT -= dt;
  if (ai.obeliskT <= 0){
    ai.obeliskT = 8;
    if (fighters.length >= 6){
      const pri = { war:0, gold:1, sight:2 };
      const targets = S.obelisks.filter(o => o.owner!==ENEMY).sort((a,b)=>(pri[a.otype]||9)-(pri[b.otype]||9));
      if (targets.length){
        const ob = targets[0], squad = fighters.slice(0, 2);
        S.cmdMove(squad, ob.mesh.position.x, ob.mesh.position.z, true);   // attack-move so it fights through
      }
    }
  }

  // ---- reactive tower defense (built when buildings are damaged, or proactively when rich) ----
  ai.defenseT -= dt;
  if (ai.defenseT <= 0){
    ai.defenseT = 16;
    const eb = S.buildings().filter(b => b.owner===ENEMY);
    const totalHp = eb.reduce((s,b)=>s+b.hp, 0);
    const towers = eb.filter(b=>b.type==='tower').length;
    const damaged = ai.lastHp!==undefined && totalHp < ai.lastHp - 50;
    if (keep && towers < MAX_TOWERS && S.canAfford(ENEMY,'tower') && (damaged || S.state.res[ENEMY].gold > 500) && Math.random() < TOWER_BUILD_CHANCE){
      const a = Math.random()*6.28, r = 13 + Math.random()*6;
      S.placeBuilding('tower', ENEMY, keep.mesh.position.x + Math.cos(a)*r, keep.mesh.position.z + Math.sin(a)*r);
    }
    // sustain anchor: a single Shrine of Vigor when reasonably rich (reciprocates the player's regen advantage)
    const hasShrine = eb.some(b => b.type==='shrine');
    if (keep && !hasShrine && S.canAfford(ENEMY,'shrine') && S.state.res[ENEMY].gold > 340 && Math.random() < 0.35){
      const a = Math.random()*6.28, r = 9 + Math.random()*5;
      S.placeBuilding('shrine', ENEMY, keep.mesh.position.x + Math.cos(a)*r, keep.mesh.position.z + Math.sin(a)*r);
    }
    // upgrade the shrine to Sanctuary (boosted heal aura) — same defensive tech the player gets
    const eshrine = eb.find(b => b.type==='shrine' && b.state==='done' && !b.up2 && !(b._up && b._up.sanctuary));
    if (eshrine && S.state.res[ENEMY].gold > 360 && S.state.res[ENEMY].wood > 120){ const ups = S.buildingUpgrades(eshrine); if (ups.length) S.startBuildingUpgrade(eshrine, ups[0].key); }
    // under attack → brace the home defenders (30% less damage, hold the line); pushers re-aggro in the wave block
    if (keep && damaged){ const def = fighters.filter(f => Math.hypot(f.mesh.position.x-keep.mesh.position.x, f.mesh.position.z-keep.mesh.position.z) < 34); if (def.length) S.cmdStance(def, 'brace'); }
    ai.lastHp = totalHp;
  }

  // ---- main wave (at the keep) ----
  ai.waveT -= dt;
  if (ai.waveT <= 0 && fighters.length >= 4){
    ai.waveT = (34 + Math.random()*16) * S.state.diff.waveMul;
    const target = S.buildings().find(b => b.owner===PLAYER && b.type==='keep') || S.buildings().find(b=>b.owner===PLAYER);
    if (target){ S.cmdStance(fighters, 'aggressive'); S.cmdMove(fighters, target.mesh.position.x, target.mesh.position.z, true); }   // un-brace the pushers so the wave advances
  }

  // ---- harassment raid (fast units hit the player's economy buildings) ----
  ai.raidT -= dt;
  if (ai.raidT <= 0 && fighters.length >= 6){
    ai.raidT = 30 + Math.random()*14;
    const raiders = fighters.filter(u => u.type==='archer' || u.type==='galewing').slice(0, 3);
    if (raiders.length){
      const econ = S.buildings().filter(b => b.owner===PLAYER && b.type!=='keep' && b.state==='done');
      const tgt = econ.length ? econ[Math.floor(Math.random()*econ.length)]
                              : S.buildings().find(b => b.owner===PLAYER);
      if (tgt) S.cmdMove(raiders, tgt.mesh.position.x, tgt.mesh.position.z, true);
    }
  }
}
