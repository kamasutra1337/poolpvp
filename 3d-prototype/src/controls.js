// controls.js — input: selection (click & box), command issuing, building placement, RTS camera.
import { THREE, renderer, camera, cam, groundPoint, pickFrom, worldHeight, updateCamera, MAP, scene } from './engine.js';
import * as S from './sim.js';
import * as MODELS from './models.js';
import { ping } from './fx.js';
import { startAudio, sfx } from './audio.js';
import { ABILITIES, ULTIMATES } from './data.js';
import * as hudx from './hudx.js';

export const selection = [];
export const controls = { onSelect: ()=>{}, placement:null, mouse:{x:innerWidth/2,y:innerHeight/2} };
const keys = {};
const groups = {};
const pickList = () => S.entities.filter(e=>e.alive).map(e=>e.mesh).concat(S.nodes.filter(n=>n.alive).map(n=>n.mesh));

function setSel(list){
  if (S.state.mode==='moba') list = list.filter(e => !(e && e.kind==='unit' && e.owner===0 && !e.isHero));   // MOBA: you only control your hero — can't select/command your own creeps
  for (const e of selection) e.selected = false;
  selection.length = 0;
  for (const e of list){ if (e){ e.selected = true; selection.push(e); } }
  controls.onSelect();
}
export function clearSel(){ setSel([]); }
export function selectionList(){ return selection; }
// army-control QoL: grab the whole army, or just the idle workers
export function selectAllArmy(){ const a = S.units().filter(u=>u.owner===0 && u.type!=='worker' && !u.inTower && u.alive); if (a.length) setSel(a); return a.length; }
export function selectIdleWorkers(){ const w = S.units().filter(u=>u.owner===0 && u.type==='worker' && u.alive && u.st==='idle'); if (w.length) setSel(w); return w.length; }

// ---------------- placement ----------------
const GRID = 8;
const snap = v => Math.round(v/GRID)*GRID;
const isLineType = t => t==='wall' || t==='gate';

export function enterPlacement(type){
  cancelPlacement();
  const ghost = MODELS.makeGhost(S.buildMaker(type), 0);
  ghost.visible = false; scene.add(ghost);
  let rangeRing = null;
  if (type==='tower'){   // show the tower's reach so it gets placed within firing range of the road
    const R = 24;        // base (Lv1) range; upgrades extend it further
    rangeRing = new THREE.Mesh(new THREE.RingGeometry(R-1.1, R, 56),
      new THREE.MeshBasicMaterial({ color:0xffe06a, transparent:true, opacity:0.5, side:THREE.DoubleSide, depthWrite:false }));
    rangeRing.rotation.x = -Math.PI/2; rangeRing.visible = false; rangeRing.renderOrder = 4; scene.add(rangeRing);
  }
  controls.placement = { type, ghost, ghosts:[ghost], ok:false, line:null, rangeRing };
}
export function cancelPlacement(){
  if (controls.placement){ for (const g of controls.placement.ghosts) scene.remove(g);
    if (controls.placement.rangeRing) scene.remove(controls.placement.rangeRing);
    controls.placement = null; }
}
export function placementActive(){ return !!controls.placement; }

function validPlace(x, z, type){
  if (Math.abs(x)>MAP/2-4 || Math.abs(z)>MAP/2-4) return false;
  const wall = isLineType(type);
  for (const b of S.buildings()){
    if (!b.alive) continue;
    const d = S.helpers.dxz(b.mesh.position, x, z);
    const bw = (b.type==='wall'||b.type==='gate');
    if (wall && bw){ if (d < GRID*0.7) return false; }            // overlapping wall cell
    else if (d < (wall ? (bw?GRID*0.7:5.5) : 9)) return false;
  }
  for (const n of S.nodes) if (n.alive && S.helpers.dxz(n.mesh.position, x, z) < (wall?5.5:7)) return false;
  return true;
}
// straight grid line of cells between two ground points (snapped, dominant axis), capped length
function lineCells(a, b){
  const x0=snap(a.x), z0=snap(a.z), x1=snap(b.x), z1=snap(b.z);
  const dx=x1-x0, dz=z1-z0, cells=[];
  if (Math.abs(dx) >= Math.abs(dz)){ const n=Math.min(40,Math.abs(dx)/GRID), sx=Math.sign(dx)||1; for (let i=0;i<=n;i++) cells.push({x:x0+i*sx*GRID, z:z0}); }
  else { const n=Math.min(40,Math.abs(dz)/GRID), sz=Math.sign(dz)||1; for (let i=0;i<=n;i++) cells.push({x:x0, z:z0+i*sz*GRID}); }
  return cells;
}
function showGhostLine(cells, pl){
  while (pl.ghosts.length < cells.length){ const g = MODELS.makeGhost(S.buildMaker(pl.type), 0); scene.add(g); pl.ghosts.push(g); }
  let allOk = cells.length>0;
  for (let i=0;i<pl.ghosts.length;i++){ const g=pl.ghosts[i];
    if (i<cells.length){ const c=cells[i], ok=validPlace(c.x,c.z,pl.type); if(!ok) allOk=false;
      g.visible=true; g.position.set(c.x, worldHeight(c.x,c.z), c.z); MODELS.tintGhost(g, ok); }
    else g.visible=false;
  }
  pl.ok = allOk;
}

// ---------------- mouse ----------------
let down=null, dragging=false;
const selboxEl = document.getElementById('selbox');

renderer.domElement.addEventListener('mousedown', e => {
  startAudio();
  if (controls.placement){
    const pl = controls.placement;
    if (e.button===2){ cancelPlacement(); return; }
    if (e.button===0){
      const p = groundPoint(e.clientX, e.clientY); if (!p) return;
      if (isLineType(pl.type)) pl.line = { x:p.x, z:p.z };           // begin drag-line of walls
      else if (pl.ok && S.placeBuilding(pl.type, 0, p.x, p.z)){ if (!e.shiftKey) cancelPlacement(); }
    }
    return;
  }
  if (targeting()) return;   // a targeting mode is armed; the click handler resolves it
  if (e.button===0){ down={x:e.clientX,y:e.clientY}; dragging=false; }
});
addEventListener('mousemove', e => {
  controls.mouse.x = e.clientX; controls.mouse.y = e.clientY;
  if (down){
    if (Math.hypot(e.clientX-down.x, e.clientY-down.y) > 6) dragging=true;
    if (dragging){
      const x=Math.min(down.x,e.clientX), y=Math.min(down.y,e.clientY);
      selboxEl.style.display='block'; selboxEl.style.left=x+'px'; selboxEl.style.top=y+'px';
      selboxEl.style.width=Math.abs(e.clientX-down.x)+'px'; selboxEl.style.height=Math.abs(e.clientY-down.y)+'px';
    }
  }
});
addEventListener('mouseup', e => {
  if (controls.placement){
    const pl = controls.placement;
    if (e.button===0 && isLineType(pl.type) && pl.line){
      const p = groundPoint(e.clientX, e.clientY);
      for (const c of lineCells(pl.line, p || pl.line))
        if (validPlace(c.x,c.z,pl.type) && S.canAfford(0,pl.type)) S.placeBuilding(pl.type, 0, c.x, c.z);
      pl.line = null;
      if (!e.shiftKey) cancelPlacement();
    }
    return;
  }
  if (e.button!==0 || !down) return;
  selboxEl.style.display='none';
  if (dragging){
    const x0=Math.min(down.x,e.clientX), x1=Math.max(down.x,e.clientX), y0=Math.min(down.y,e.clientY), y1=Math.max(down.y,e.clientY);
    const v=new THREE.Vector3(), inBox=[];
    for (const u of S.units()){
      if (u.owner!==0) continue;
      v.copy(u.mesh.position).setY(u.mesh.position.y+1.2).project(camera);
      const sx=(v.x*0.5+0.5)*innerWidth, sy=(-v.y*0.5+0.5)*innerHeight;
      if (sx>=x0&&sx<=x1&&sy>=y0&&sy<=y1 && v.z<1) inBox.push(u);
    }
    setSel(inBox);
  } else {
    const ent = pickFrom(e.clientX, e.clientY, pickList());
    if (ent && (ent.kind==='unit'||ent.kind==='building'||ent.kind==='node')) setSel([ent]);
    else setSel([]);
  }
  down=null; dragging=false;
});
renderer.domElement.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (controls.placement){ cancelPlacement(); return; }
  if (targeting()){ cancelCast(); return; }
  const mine = selection.filter(s => s.owner===0);
  // single building selected -> set rally
  if (mine.length===1 && mine[0].kind==='building'){
    const p = groundPoint(e.clientX, e.clientY); if (p){ mine[0].rally={x:p.x,z:p.z}; ping(p.x, worldHeight(p.x,p.z), p.z, '#f6c453'); }
    return;
  }
  const ucmd = mine.filter(s => s.kind==='unit');
  if (!ucmd.length) return;
  const ent = pickFrom(e.clientX, e.clientY, pickList());
  if (ent && ent.kind!=='node' && ent.owner!==0 && !ent.isShop && ent.alive && !(ent._invis>0)){ S.cmdAttack(ucmd, ent, e.shiftKey); ping(ent.mesh.position.x, ent.mesh.position.y, ent.mesh.position.z, e.shiftKey?'#ffd27a':'#ff6a4a'); return; }
  // right-click own tower -> fighters garrison inside (+ workers still repair if damaged)
  if (ent && ent.kind==='building' && ent.owner===0 && ent.alive && ent.type==='tower'){
    const g = ucmd.filter(u => u.type!=='worker' && u.type!=='catapult' && !u.isHero);
    const w = ucmd.filter(u => u.type==='worker');
    if (w.length && ent.hp<ent.maxHp) S.cmdRepair(w, ent);
    if (g.length) S.cmdGarrison(g, ent);
    ping(ent.mesh.position.x, ent.mesh.position.y, ent.mesh.position.z, '#9fd0ff');
    return;
  }
  // right-click own damaged building with workers -> repair
  if (ent && ent.kind==='building' && ent.owner===0 && ent.alive && ent.hp<ent.maxHp){
    const w=ucmd.filter(u=>u.type==='worker'); if (w.length){ S.cmdRepair(w, ent); ping(ent.mesh.position.x, ent.mesh.position.y, ent.mesh.position.z, '#cdb27a'); }
    const rest=ucmd.filter(u=>u.type!=='worker'); if (rest.length) S.cmdMove(rest, ent.mesh.position.x, ent.mesh.position.z);
    return;
  }
  if (ent && ent.kind==='node'){ const w=ucmd.filter(u=>u.type==='worker'); if (w.length){ S.cmdGather(w, ent); ping(ent.mesh.position.x, ent.mesh.position.y, ent.mesh.position.z, ent.type==='gold'?'#f6c453':'#86c98e'); } const rest=ucmd.filter(u=>u.type!=='worker'); if (rest.length) S.cmdMove(rest, ent.mesh.position.x, ent.mesh.position.z); return; }
  const p = groundPoint(e.clientX, e.clientY);
  if (p){ S.cmdMove(ucmd, p.x, p.z, false, e.shiftKey); ping(p.x, worldHeight(p.x,p.z), p.z, e.shiftKey?'#ffd27a':'#7fd0ff'); }
});
renderer.domElement.addEventListener('wheel', e => { cam.dist = THREE.MathUtils.clamp(cam.dist + Math.sign(e.deltaY)*5, cam.minDist, cam.maxDist); }, { passive:true });

// ---------------- Dota-style hero ability hotkeys: Q/W/E = the 3 class abilities, R = the chosen ultimate ----
const HERO_KEY_SLOT = { q:0, w:1, e:2, r:'ult' };
// the hero whose abilities the letter keys should drive right now (null = let the keys run the RTS camera)
function heroForKeys(){
  const h = S.playerHero && S.playerHero();
  if (!h || !h.alive || !h.isHero) return null;
  if (S.state.mode === 'moba') return h;            // MOBA: you always drive your hero, so QWER are always abilities
  return selection.includes(h) ? h : null;          // RTS: only when the hero itself is the/one-of the selection
}
function heroAbilityIdFor(h, slot){
  if (slot === 'ult') return (h.ult && ULTIMATES[h.ult.key]) ? h.ult.key : null;
  return (h.abilities || [])[slot] || null;
}

// ---------------- keyboard ----------------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k]=true;
  if (k==='escape'){ cancelPlacement(); cancelCast(); }
  // Dota "controlling your hero" mode: while the hero is the one you drive, the letter keys become MOBA hotkeys
  // (QWER abilities, A attack-move, S stop) instead of WASD/QE camera. Arrows + screen-edge + drag still pan.
  if (!e.ctrlKey && !e.metaKey && !e.altKey){
    const hk = heroForKeys();
    if (hk){
      if (k in HERO_KEY_SLOT){ const id = heroAbilityIdFor(hk, HERO_KEY_SLOT[k]);
        if (id){ armAbility(hk, id); keys[k]=false; e.preventDefault(); return; } }   // keys[k]=false → camera stays put this frame
      if (k==='a'){ armAttackMove(); keys[k]=false; e.preventDefault(); return; }      // A = attack-move (Dota)
      if (k==='s'){ S.cmdStop(selection.filter(s=>s.kind==='unit'&&s.owner===0)); keys[k]=false; e.preventDefault(); return; }  // S = stop
    }
  }
  if (k===' '||k==='spacebar'){ const h=S.playerHero&&S.playerHero(); if (h&&h.alive){ camFollow=true; cam.focus.x=h.mesh.position.x; cam.focus.z=h.mesh.position.z; cam.focus.y=worldHeight(cam.focus.x,cam.focus.z); updateCamera(); e.preventDefault(); } }  // Space = centre camera on hero
  if (k==='f1'){ const h=S.playerHero&&S.playerHero(); if (h&&h.alive){ setSel([h]); camFollow=true; cam.focus.x=h.mesh.position.x; cam.focus.z=h.mesh.position.z; cam.focus.y=worldHeight(cam.focus.x,cam.focus.z); updateCamera(); } e.preventDefault(); }  // F1 = select your hero + centre (Dota)
  // unit commands on NON-camera keys so WASD/QE stay free for the camera
  if (k==='g' && selection.some(s=>s.kind==='unit'&&s.owner===0)){ armAttackMove(); }   // G = attack-move
  if (k==='p' && selection.some(s=>s.kind==='unit'&&s.owner===0&&s.type!=='worker')){ armPatrol(); }  // P = patrol
  if (k==='f'){ S.setFormation(S.getFormation()==='box'?'line':'box'); }                              // F = toggle formation
  if (k==='z'){ selectAllArmy(); }                                                                     // Z = select whole army
  if (k==='c'){ selectIdleWorkers(); }                                                                 // C = select idle workers
  if (k==='x') S.cmdStop(selection.filter(s=>s.kind==='unit'&&s.owner===0));             // X = stop
  if (k==='h') S.cmdHold(selection.filter(s=>s.kind==='unit'&&s.owner===0));             // H = hold
  if (k==='tab'){ e.preventDefault(); hudx.toggleScoreboard(); }                          // Tab = scoreboard
  if (k==='b'){ const h=S.playerHero(); if (h){ S.isRecalling(h) ? S.cancelRecall(h) : S.startRecall(h); } }   // B = recall
  if (k==='v'){ const h=S.playerHero(); if (h) S.addPing(h.mesh.position.x, h.mesh.position.z, S.state.myOwner); }  // V = ping at hero
  if (k>='1' && k<='9'){
    if (e.ctrlKey||e.metaKey){ groups[k] = selection.filter(s=>s.owner===0).slice(); }
    else if (groups[k]){ setSel(groups[k].filter(s=>s.alive)); }
  }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()]=false; });

// ---------------- touch (mobile): tap = select/command, 1-finger drag = pan, 2-finger pinch = zoom ----------------
let tStart=null, tPan=null, tMoved=false, pinchD=0;
const touchDist = ts => Math.hypot(ts[0].clientX-ts[1].clientX, ts[0].clientY-ts[1].clientY);
renderer.domElement.addEventListener('touchstart', e => {
  e.preventDefault();
  if (e.touches.length===1){ const t=e.touches[0]; tStart={x:t.clientX,y:t.clientY}; tPan={x:t.clientX,y:t.clientY}; tMoved=false;
    if (controls.placement){ controls.mouse.x=t.clientX; controls.mouse.y=t.clientY; } }   // aim the placement ghost at the touch point
  else if (e.touches.length===2){ pinchD=touchDist(e.touches); }
}, {passive:false});
renderer.domElement.addEventListener('touchmove', e => {
  e.preventDefault();
  if (controls.placement && e.touches.length===1){   // dragging during placement aims the ghost + range ring (not the camera)
    const t=e.touches[0]; controls.mouse.x=t.clientX; controls.mouse.y=t.clientY; tMoved=true; return; }
  if (e.touches.length===1 && tPan){ const t=e.touches[0], dx=t.clientX-tPan.x, dy=t.clientY-tPan.y;
    if (Math.abs(dx)+Math.abs(dy)>6){ tMoved=true; camFollow=false; }   // grabbing the map stops the camera following the hero
    const k=cam.dist*0.0017;
    const fwd=new THREE.Vector3(Math.sin(cam.yaw),0,Math.cos(cam.yaw)), right=new THREE.Vector3(Math.cos(cam.yaw),0,-Math.sin(cam.yaw));
    cam.focus.addScaledVector(fwd, dy*k); cam.focus.addScaledVector(right, -dx*k);
    cam.focus.x=THREE.MathUtils.clamp(cam.focus.x,-MAP/2,MAP/2); cam.focus.z=THREE.MathUtils.clamp(cam.focus.z,-MAP/2,MAP/2);
    cam.focus.y=worldHeight(cam.focus.x,cam.focus.z); updateCamera(); tPan={x:t.clientX,y:t.clientY};
  } else if (e.touches.length===2){ const d=touchDist(e.touches); if (pinchD>0){ cam.dist=THREE.MathUtils.clamp(cam.dist*(pinchD/d), cam.minDist, cam.maxDist); updateCamera(); } pinchD=d; }
}, {passive:false});
renderer.domElement.addEventListener('touchend', e => {
  e.preventDefault();
  if (controls.placement && tStart) tapCommand(controls.mouse.x, controls.mouse.y);   // placement: drop at the aimed spot (even after dragging the ghost)
  else if (tStart && !tMoved) tapCommand(tStart.x, tStart.y);
  tStart=null; tPan=null; if (e.touches.length<2) pinchD=0;
}, {passive:false});
function tapCommand(x, y){
  // building placement (RTS/Tower-Defense on touch): a tap drops the building at that spot
  if (controls.placement){
    const pl = controls.placement, p = groundPoint(x, y);
    if (p && validPlace(p.x, p.z, pl.type) && S.canAfford(0, pl.type)){ S.placeBuilding(pl.type, 0, p.x, p.z); cancelPlacement(); }
    else cancelPlacement();
    return;
  }
  // armed hero ability (ground-target): the next battlefield tap casts it — mobile skill bar relies on this
  if (castArmed){ const c=castArmed; castArmed=null; document.body.style.cursor='';
    const p = groundPoint(x, y); if (p) S.castAbility(c.hero, c.id, p.x, p.z); return; }
  if (amoveArmed){ amoveArmed=false; document.body.style.cursor='';
    const p = groundPoint(x, y); const u = selection.filter(s=>s.kind==='unit'&&s.owner===0);
    if (p && u.length){ S.cmdMove(u, p.x, p.z, true); ping(p.x, worldHeight(p.x,p.z), p.z, '#e0623a'); } return; }
  const ent = pickFrom(x, y, pickList());
  const mine = selection.filter(s => s.kind==='unit' && s.owner===0);
  if (ent){
    if (ent.isShop && shopHandler){ shopHandler(ent); return; }   // mobile: tap the Merchant → open the shop dialog
    if (ent.owner!==0 && ent.kind!=='node' && !ent.isShop && ent.alive && mine.length){ S.cmdAttack(mine, ent); ping(ent.mesh.position.x,ent.mesh.position.y,ent.mesh.position.z,'#ff6a4a'); }
    else if (ent.kind==='node' && mine.some(u=>u.type==='worker')){ S.cmdGather(mine.filter(u=>u.type==='worker'), ent); ping(ent.mesh.position.x,ent.mesh.position.y,ent.mesh.position.z,ent.type==='gold'?'#f6c453':'#86c98e'); }
    else setSel([ent]);
  } else if (mine.length){ const p=groundPoint(x,y); if (p){ S.cmdMove(mine, p.x, p.z, false); ping(p.x,worldHeight(p.x,p.z),p.z,'#7fd0ff'); } }
  else setSel([]);
}

let amoveArmed = false;
let castArmed = null;   // { hero, id } when a hero ability is armed for ground-targeting
let repairArmed = false;
let patrolArmed = false;
// camera-follow (mobile): keep the player hero centred until the player pans the map
let camFollow = false;
export function setCamFollow(v){ camFollow = !!v; }
export const isCamFollow = () => camFollow;
let shopHandler = null;                                  // mobile: tapping a Merchant opens the shop dialog
export function setShopHandler(fn){ shopHandler = fn; }
export function armPatrol(){ if (selection.some(s=>s.kind==='unit'&&s.owner===0&&s.type!=='worker')){ patrolArmed=true; amoveArmed=false; castArmed=null; repairArmed=false; document.body.style.cursor='crosshair'; } }
export function armAttackMove(){ if (selection.some(s=>s.kind==='unit'&&s.owner===0)){ amoveArmed = true; castArmed=null; repairArmed=false; patrolArmed=false; document.body.style.cursor='crosshair'; } }
export function armAbility(hero, id){
  if (!hero || !hero.alive) return;
  if (S.abilityRank(hero, id) < 1 && (hero.skillPts||0) > 0) S.levelSkill(hero, id);   // first tap on an unranked skill spends a point
  const ab = ABILITIES[id] || ULTIMATES[id];
  if (ab && (ab.kind==='heal' || ab.kind==='shield' || ab.kind==='buff' || ab.self)){ S.castAbility(hero, id, hero.mesh.position.x, hero.mesh.position.z); return; }  // self / ally buffs: instant, no aiming
  castArmed = { hero, id }; amoveArmed=false; repairArmed=false; document.body.style.cursor='crosshair';
}
export function selectEntity(e){ setSel(e ? [e] : []); }
export function armRepair(){ if (selection.some(s=>s.owner===0&&s.type==='worker')){ repairArmed = true; amoveArmed=false; castArmed=null; document.body.style.cursor='crosshair'; } }
export const targeting = () => amoveArmed || !!castArmed || repairArmed || patrolArmed;
export const armedAbilityId = () => castArmed ? castArmed.id : null;   // mobile skill bar highlights the armed skill
// ---- ability AIM indicator (Mobile-Legends-style drag-to-aim): an AoE ring at the target + a direction line ----
let aimRing = null, aimLine = null;
function ensureAim(){
  if (aimRing) return;
  aimRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 44), new THREE.MeshBasicMaterial({ color:'#ffd24a', transparent:true, opacity:0.85, side:THREE.DoubleSide }));
  aimRing.rotation.x = -Math.PI/2; aimRing.visible = false; aimRing.renderOrder = 5; scene.add(aimRing);
  aimLine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 1), new THREE.MeshBasicMaterial({ color:'#ffd24a', transparent:true, opacity:0.55 }));
  aimLine.visible = false; aimLine.renderOrder = 5; scene.add(aimLine);
}
export function showAbilityAim(hx, hz, tx, tz, radius, color){
  ensureAim();
  const c = color || '#ffd24a'; aimRing.material.color.set(c); aimLine.material.color.set(c);
  aimRing.scale.setScalar(Math.max(1.2, radius || 4));
  aimRing.position.set(tx, worldHeight(tx, tz) + 0.3, tz); aimRing.visible = true;
  const dx = tx-hx, dz = tz-hz, len = Math.hypot(dx, dz);
  aimLine.scale.z = Math.max(0.001, len); aimLine.rotation.y = Math.atan2(dx, dz);
  aimLine.position.set((hx+tx)/2, worldHeight((hx+tx)/2, (hz+tz)/2) + 0.3, (hz+tz)/2);
  aimLine.visible = len > 1.5;
}
export function hideAbilityAim(){ if (aimRing) aimRing.visible = false; if (aimLine) aimLine.visible = false; }
// ---- target-lock reticle: a spinning red ring on whatever the player's hero is attacking ----
let lockRing = null;
export function updateTargetLock(){
  const h = S.playerHero();
  const t = h && h.st==='attack' && h.target && h.target.alive ? h.target : null;
  if (!lockRing){
    lockRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.85, 6, 1), new THREE.MeshBasicMaterial({ color:'#ff5230', transparent:true, opacity:0.9, side:THREE.DoubleSide }));
    lockRing.rotation.x = -Math.PI/2; lockRing.visible = false; lockRing.renderOrder = 4; scene.add(lockRing);
  }
  if (t){ const r = (t.kind==='building'?3.2:1); lockRing.scale.setScalar(r);
    lockRing.position.set(t.mesh.position.x, worldHeight(t.mesh.position.x, t.mesh.position.z) + 0.4, t.mesh.position.z);
    lockRing.rotation.z += 0.05; lockRing.visible = true; }
  else lockRing.visible = false;
}
function cancelCast(){ if (castArmed||amoveArmed||repairArmed||patrolArmed){ castArmed=null; amoveArmed=false; repairArmed=false; patrolArmed=false; document.body.style.cursor=''; } }
renderer.domElement.addEventListener('click', e => {
  if (repairArmed){ repairArmed=false; document.body.style.cursor='';
    const ent = pickFrom(e.clientX, e.clientY, pickList());
    const w = selection.filter(s=>s.owner===0&&s.type==='worker');
    if (ent && ent.kind==='building' && ent.owner===0 && ent.alive && ent.hp<ent.maxHp && w.length){ S.cmdRepair(w, ent); ping(ent.mesh.position.x, ent.mesh.position.y, ent.mesh.position.z, '#cdb27a'); }
    return; }
  if (castArmed){ const c=castArmed; castArmed=null; document.body.style.cursor='';
    const p = groundPoint(e.clientX, e.clientY); if (p) S.castAbility(c.hero, c.id, p.x, p.z); return; }
  if (patrolArmed){ patrolArmed=false; document.body.style.cursor='';
    const p = groundPoint(e.clientX, e.clientY); const u = selection.filter(s=>s.kind==='unit'&&s.owner===0);
    if (p && u.length && S.cmdPatrol(u, p.x, p.z)) ping(p.x, worldHeight(p.x,p.z), p.z, '#7fffc0');
    return; }
  if (amoveArmed){ amoveArmed=false; document.body.style.cursor='';
    const p = groundPoint(e.clientX, e.clientY); const u = selection.filter(s=>s.kind==='unit'&&s.owner===0);
    if (p && u.length){ S.cmdMove(u, p.x, p.z, true); ping(p.x, worldHeight(p.x,p.z), p.z, '#e0623a'); }
  }
});

// ---------------- per-frame ----------------
export function updateCameraControls(dt){
  // camera-follow: glide the focus onto the player hero each frame (mobile) until the player grabs the map
  if (camFollow){
    const h = S.playerHero();
    if (h){ const k = Math.min(1, dt*7);
      cam.focus.x += (h.mesh.position.x - cam.focus.x)*k;
      cam.focus.z += (h.mesh.position.z - cam.focus.z)*k;
      cam.focus.y = worldHeight(cam.focus.x, cam.focus.z); }
  }
  const pan = cam.dist*0.9*dt;
  const fwd = new THREE.Vector3(Math.sin(cam.yaw),0,Math.cos(cam.yaw));
  const right = new THREE.Vector3(Math.cos(cam.yaw),0,-Math.sin(cam.yaw));
  let mx=0, mz=0;
  if (keys['w']||keys['arrowup']||controls.mouse.y<4) mz-=1;
  if (keys['s']||keys['arrowdown']||controls.mouse.y>innerHeight-4) mz+=1;
  if (keys['a']||keys['arrowleft']||controls.mouse.x<4) mx-=1;
  if (keys['d']||keys['arrowright']||controls.mouse.x>innerWidth-4) mx+=1;
  if (mx||mz){
    camFollow = false;   // manual pan releases the hero-follow
    cam.focus.addScaledVector(fwd, mz*pan); cam.focus.addScaledVector(right, mx*pan);   // up = into the distance (no inversion)
    cam.focus.x=THREE.MathUtils.clamp(cam.focus.x,-MAP/2,MAP/2); cam.focus.z=THREE.MathUtils.clamp(cam.focus.z,-MAP/2,MAP/2);
    cam.focus.y=worldHeight(cam.focus.x,cam.focus.z);
  }
  if (keys['q']) cam.yaw += dt*1.3;
  if (keys['e']) cam.yaw -= dt*1.3;
  updateCamera();

  // placement ghost follow (single building, or a snapped grid line for walls/gates)
  if (controls.placement){
    const pl = controls.placement;
    const p = groundPoint(controls.mouse.x, controls.mouse.y);
    if (isLineType(pl.type)){
      if (p) showGhostLine(lineCells(pl.line||p, p), pl);
      else for (const g of pl.ghosts) g.visible=false;
    } else {
      const g = pl.ghosts[0];
      if (p){ g.visible=true; g.position.set(p.x, worldHeight(p.x,p.z), p.z); pl.ok=validPlace(p.x,p.z,pl.type); MODELS.tintGhost(g, pl.ok);
        if (pl.rangeRing){ pl.rangeRing.visible=true; pl.rangeRing.position.set(p.x, worldHeight(p.x,p.z)+0.3, p.z); } }
      else { g.visible=false; if (pl.rangeRing) pl.rangeRing.visible=false; }
    }
  }

  // desktop ability-aim indicator: while a ground-target ability is armed (Q/W/E/R), show its AoE at the cursor
  // + a line from the hero, clamped to the ability's cast range. Touch is left alone — mobile drives its own drag-aim.
  if (!document.body.classList.contains('touch')){
    if (castArmed && castArmed.hero && castArmed.hero.alive){
      const h = castArmed.hero, p = groundPoint(controls.mouse.x, controls.mouse.y);
      if (p){
        const ab = ABILITIES[castArmed.id] || ULTIMATES[castArmed.id];
        let tx=p.x, tz=p.z; const rng = ab && ab.range;
        if (rng){ const dx=tx-h.mesh.position.x, dz=tz-h.mesh.position.z, d=Math.hypot(dx,dz)||1; if (d>rng){ tx=h.mesh.position.x+dx/d*rng; tz=h.mesh.position.z+dz/d*rng; } }
        showAbilityAim(h.mesh.position.x, h.mesh.position.z, tx, tz, (ab&&ab.radius)||4, ab&&ab.color);
      } else hideAbilityAim();
    } else hideAbilityAim();
  }

  // show a range ring around a SELECTED tower so you can see (and plan) its coverage
  const selTower = (selection.length===1 && selection[0] && selection[0].type==='tower' && selection[0].alive) ? selection[0] : null;
  if (selTower){
    if (!selRangeRing){ selRangeRing = new THREE.Mesh(new THREE.RingGeometry(0.965, 1.0, 56),
        new THREE.MeshBasicMaterial({ color:0x7fd0ff, transparent:true, opacity:0.45, side:THREE.DoubleSide, depthWrite:false }));
      selRangeRing.rotation.x = -Math.PI/2; selRangeRing.renderOrder = 4; scene.add(selRangeRing); }
    const R = selTower.range || 24, p = selTower.mesh.position;
    selRangeRing.scale.set(R, R, R); selRangeRing.position.set(p.x, worldHeight(p.x, p.z)+0.3, p.z); selRangeRing.visible = true;
  } else if (selRangeRing) selRangeRing.visible = false;
}
let selRangeRing = null;
