// models.js — 3D mesh factories for the kingdom: buildings, units, resource nodes, ghosts.
// Each returns a THREE.Group built from primitives in the "stone + blue-roof" art direction.
import { THREE } from './engine.js';
import { assetsReady, makeCharacter, makeKayBuilding, makeKayNode } from './assets.js';

const HUMANOID = ['worker','soldier','pikeman','raider','banneret','dreadhorn','berserker','glaivedancer','legionnaire','knight','halberdier','champion','archer','mage','cleric','hero','creep','behemoth','golem'];

const M = {
  stone:   new THREE.MeshStandardMaterial({ color:'#9098a6', roughness:0.92 }),
  stoneLt: new THREE.MeshStandardMaterial({ color:'#a8b0bd', roughness:0.9 }),
  stoneDk: new THREE.MeshStandardMaterial({ color:'#6c7382', roughness:0.95 }),
  roofP:   new THREE.MeshStandardMaterial({ color:'#2f63c0', roughness:0.5 }),
  roofE:   new THREE.MeshStandardMaterial({ color:'#c0472a', roughness:0.5 }),
  gold:    new THREE.MeshStandardMaterial({ color:'#d8b44a', roughness:0.34, metalness:0.65 }),
  wood:    new THREE.MeshStandardMaterial({ color:'#5a3f22', roughness:1 }),
  woodLt:  new THREE.MeshStandardMaterial({ color:'#7a5836', roughness:1 }),
  win:     new THREE.MeshStandardMaterial({ color:'#ffd98a', emissive:'#ffb347', emissiveIntensity:2.0, roughness:0.4 }),
  skin:    new THREE.MeshStandardMaterial({ color:'#e8c39c', roughness:0.85 }),
  steel:   new THREE.MeshStandardMaterial({ color:'#aab4c4', roughness:0.4, metalness:0.6 }),
  crystal: new THREE.MeshStandardMaterial({ color:'#bff0ff', emissive:'#46c0ee', emissiveIntensity:1.8, roughness:0.15, metalness:0.2 }),
  ember:   new THREE.MeshStandardMaterial({ color:'#ff8a3a', emissive:'#ff5a14', emissiveIntensity:2.6, roughness:0.5 }),
  crop:    new THREE.MeshStandardMaterial({ color:'#6f8a3a', roughness:1 }),
  gold_ore:new THREE.MeshStandardMaterial({ color:'#f6c453', emissive:'#7a5e10', emissiveIntensity:0.35, roughness:0.5, metalness:0.5 }),
};
export const MATS = M;
const roof = o => o===0 ? M.roofP : M.roofE;
const fac  = o => new THREE.MeshStandardMaterial({ color: o===0?'#4a90e2':'#e0623a', roughness:0.6 });

// All meshes RECEIVE shadow, but only large masses (walls/roofs/posts) CAST — detail-heavy enriched
// buildings can be 100-290 meshes; casting from every stud/bolt/skull would blow the shadow-map budget
// with many buildings on screen. Size-gating the casters keeps the silhouette shadow at a fraction of the cost.
function shadowAll(o){ o.traverse(c => { if (c.isMesh){
  c.receiveShadow = true;
  let big = true;
  const geo = c.geometry;
  if (geo){ if (!geo.boundingBox) geo.computeBoundingBox(); const bb = geo.boundingBox;
    if (bb){ const sx=(bb.max.x-bb.min.x)*c.scale.x, sy=(bb.max.y-bb.min.y)*c.scale.y, sz=(bb.max.z-bb.min.z)*c.scale.z;
      const dims=[sx,sy,sz].sort((a,b)=>b-a); big = dims[0] > 1.6 && dims[1] > 0.5; } }   // big = long AND not a thin sliver
  c.castShadow = big;
} }); return o; }

// ---- soft contact-shadow / ambient-occlusion disc that grounds a unit or building on the terrain ----
// real sun shadows can peter-pan (detach from the base) at this scale; a dark radial blob at the feet
// keeps everything visually planted in the world regardless of sun angle or shadow-frustum coverage.
const _contactTex = (()=>{ const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32,32,0, 32,32,32);
  grd.addColorStop(0,'rgba(0,0,0,0.82)'); grd.addColorStop(0.5,'rgba(0,0,0,0.46)'); grd.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();
// shared material (NOT disposed by reskin — only geometries are) so every disc costs one tiny geometry
const _contactMat = new THREE.MeshBasicMaterial({ map:_contactTex, color:0x000000, transparent:true, opacity:0.32,
  depthWrite:false, blending:THREE.NormalBlending });
function addContactShadow(g, r){
  if (!g) return g;
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 26), _contactMat);   // per-instance geometry — safe with reskin's geometry.dispose() sweep
  m.rotation.x = -Math.PI/2; m.position.y = 0.05;                           // flat on the ground, just above the terrain to avoid z-fight
  m.castShadow = false; m.receiveShadow = false; m.renderOrder = -1; m.userData.contact = true;   // draw BEFORE the additive selection ring so its glow composites on top (not darkened by this black disc)
  g.add(m); return g;
}

const WINGEO = new THREE.BoxGeometry(0.7, 1.1, 0.22);
function windows(g, w, y, z, n){
  for (let i=0;i<n;i++){ const m = new THREE.Mesh(WINGEO, M.win); m.position.set(-w/2+(i+0.5)*(w/n), y, z); g.add(m); }
}
function banner(g, x, y, owner){
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0),
    new THREE.MeshStandardMaterial({ color: owner===0?'#2f63c0':'#c0472a', roughness:0.8, side:THREE.DoubleSide }));
  cloth.position.set(x, y, 0); g.add(cloth);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,2.5,5), M.gold); pole.position.set(x-0.6, y, 0); g.add(pole);
}
function coneRoof(g, x, y, z, r, h, owner){
  const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16), roof(owner)); c.position.set(x, y, z); g.add(c);
  const f = new THREE.Mesh(new THREE.SphereGeometry(r*0.13, 8, 6), M.gold); f.position.set(x, y+h/2+0.2, z); g.add(f);
}

// ---------------- BUILDINGS ----------------
export function makeKeep(owner){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.BoxGeometry(11,7,9), M.stone, 0,3.5,0));
  g.add(meshAt(new THREE.BoxGeometry(11.4,0.5,9.4), M.gold, 0,7.1,0));            // cornice
  for (const sx of [-1,1]){
    g.add(meshAt(new THREE.CylinderGeometry(1.7,1.9,9,12), M.stone, sx*5.5,4.5,2.5));
    coneRoof(g, sx*5.5, 10.6, 2.5, 2.3, 3.6, owner);
  }
  const r = new THREE.Mesh(new THREE.ConeGeometry(8.2,5.6,4), roof(owner)); r.rotation.y=Math.PI/4; r.position.y=9.9; g.add(r);
  g.add(meshAt(new THREE.SphereGeometry(0.45,10,8), M.gold, 0,13.1,0));
  g.add(meshAt(new THREE.BoxGeometry(2.2,3.2,0.4), M.wood, 0,1.9,4.55));
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,0.42,12,1,false,0,Math.PI), M.gold);
  arch.rotation.z=Math.PI; arch.position.set(0,3.5,4.56); g.add(arch);
  windows(g, 7, 4.2, 4.62, 3); banner(g, 0, 9.6, owner);
  return shadowAll(g);
}
export function makeBarracks(owner){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.BoxGeometry(9,5,7), M.stone, 0,2.5,0));
  g.add(meshAt(new THREE.BoxGeometry(9.6,0.6,7.6), M.gold, 0,5.1,0));
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01,4.0,9.4,3), roof(owner)); p.rotation.z=Math.PI/2; p.position.y=7.0; g.add(p);
  g.add(meshAt(new THREE.BoxGeometry(2,3,0.4), M.wood, 0,1.5,3.55));
  windows(g, 6, 3, 3.6, 2);
  for (const a of [0.7,-0.7]){ const s = meshAt(new THREE.BoxGeometry(0.18,2.4,0.1), M.gold, 0,3.4,3.62); s.rotation.z=a; g.add(s); }
  banner(g, -3.6, 4.6, owner);
  return shadowAll(g);
}
export function makeFarm(owner){
  const g = new THREE.Group();
  // tilled field
  for (let i=0;i<4;i++){ const r = meshAt(new THREE.BoxGeometry(7,0.3,1.0), M.crop, 0,0.15,-2.4+i*1.1); g.add(r); }
  g.add(meshAt(new THREE.BoxGeometry(7.4,0.2,4.6), M.wood, 0,0.05,-0.4));
  g.add(meshAt(new THREE.BoxGeometry(4,3.4,3.4), M.stone, -1.8,1.7,1.9));
  const r = new THREE.Mesh(new THREE.ConeGeometry(3.0,2.4,4), roof(owner)); r.rotation.y=Math.PI/4; r.position.set(-1.8,4.4,1.9); g.add(r);
  windows(g, 2.4, 2.0, 3.62-3.6+1.92, 1);
  banner(g, -3.8, 3.4, owner);
  return shadowAll(g);
}
export function makeForge(owner){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.BoxGeometry(7,4.5,6), M.stone, 0,2.25,0));
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01,3.2,7.4,3), roof(owner)); p.rotation.z=Math.PI/2; p.position.y=6.0; g.add(p);
  g.add(meshAt(new THREE.BoxGeometry(1.5,4.5,1.5), M.stoneDk, 2.2,4,-1.5)); // chimney
  const fire = meshAt(new THREE.SphereGeometry(0.9,12,10), M.ember, 0,1.6,3.1); g.add(fire);
  g.userData.glow = new THREE.PointLight('#ff7a2a', 5, 16); g.userData.glow.position.set(0,1.6,3.4); g.add(g.userData.glow);
  return shadowAll(g);
}
export function makeTower(owner, branch='dart'){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.CylinderGeometry(2.0,2.4,8,14), M.stone, 0,4,0));
  // stone courses
  for (let i=1;i<4;i++) g.add(ringLine(2.05, 8*i/4));
  g.add(meshAt(new THREE.CylinderGeometry(2.3,2.3,1.0,14,1,true), M.stoneDk, 0,8.2,0));
  const band = meshAt(new THREE.TorusGeometry(2.15,0.13,6,18), M.gold, 0,8.0,0); band.rotation.x=Math.PI/2; g.add(band);
  coneRoof(g, 0, 10.9, 0, 2.9, 4.0, owner);
  g.add(meshAt(new THREE.BoxGeometry(0.5,1.6,0.25), M.win, 0,5.2,2.3)); // glowing slit
  // branch emitter
  if (branch==='cannon'){ const bl = meshAt(new THREE.CylinderGeometry(0.45,0.5,3,10), M.stoneDk, 0,13.4,1.3); bl.rotation.x=1.0; g.add(bl); g.add(meshAt(new THREE.SphereGeometry(0.4,10,8), M.gold, 0,13.9,2.2)); }
  else if (branch==='tesla'){ const o = meshAt(new THREE.SphereGeometry(0.7,12,10), M.crystal, 0,13.6,0); g.add(o); g.userData.glow=new THREE.PointLight('#9fe8ff',4,12); g.userData.glow.position.y=13.6; g.add(g.userData.glow); }
  else if (branch==='flame'){ const e = meshAt(new THREE.ConeGeometry(0.6,1.6,10), M.ember, 0,13.7,0); g.add(e); }
  else if (branch==='frost'){ const ic = meshAt(new THREE.OctahedronGeometry(0.8,0), M.crystal, 0,13.7,0); ic.scale.y=1.5; g.add(ic);
    g.userData.glow=new THREE.PointLight('#bfeeff',3,11); g.userData.glow.position.y=13.7; g.add(g.userData.glow); }
  else if (branch==='sniper'){ const bar = meshAt(new THREE.CylinderGeometry(0.18,0.22,4.2,8), M.stoneDk, 0,13.6,1.8); bar.rotation.x=1.15; g.add(bar);
    g.add(meshAt(new THREE.BoxGeometry(0.5,0.5,0.5), M.steel, 0,13.6,0)); }   // long barrel + scope housing
  g.userData.branch = branch;
  return shadowAll(g);
  function ringLine(r,y){ const m = new THREE.Mesh(new THREE.TorusGeometry(r,0.05,4,16), M.stoneDk); m.rotation.x=Math.PI/2; m.position.y=y; return m; }
}
export function makeSpire(owner){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.CylinderGeometry(1.6,2.2,9,12), M.stone, 0,4.5,0));
  coneRoof(g, 0,10.3,0, 2.4,3.0, owner);
  const cry = meshAt(new THREE.OctahedronGeometry(1.5,0), M.crystal, 0,13.4,0); cry.castShadow=false; g.add(cry);
  g.userData.spin = cry;
  g.userData.glow = new THREE.PointLight('#8fe0ff',6,22); g.userData.glow.position.y=13.4; g.add(g.userData.glow);
  return shadowAll(g);
}
export function makeShrine(owner, race){
  const g = new THREE.Group();
  // per-race stonework so the shrine matches each faction's architecture (heal crystal stays green for all)
  const P = race==='orc' ? { base:ORC.stoneDk, step:ORC.stone, pillar:ORC.woodMd, cap:ORC.stone,   trim:ORC.bone }
          : race==='elf' ? { base:ELF.ivoryDk, step:ELF.ivory, pillar:ELF.ivoryMd, cap:ELF.ivory,  trim:M.gold }
          :                { base:M.stoneDk,   step:M.stoneLt, pillar:M.stone,    cap:M.stoneLt,   trim:M.gold };
  g.add(meshAt(new THREE.CylinderGeometry(3.0,3.4,1.0,12), P.base, 0,0.5,0));        // base platform
  g.add(meshAt(new THREE.CylinderGeometry(2.4,2.6,0.5,12), P.step, 0,1.2,0));        // step
  const ring = meshAt(new THREE.TorusGeometry(2.6,0.16,8,22), fac(owner), 0,1.5,0); ring.rotation.x=Math.PI/2; g.add(ring);  // owner-colour rune ring
  for (const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]])
    g.add(meshAt(new THREE.CylinderGeometry(0.3,0.34,3.6,8), P.pillar, sx*1.9,2.9,sz*1.9));   // four pillars
  g.add(meshAt(new THREE.CylinderGeometry(2.2,2.5,0.4,12), P.cap, 0,4.9,0));         // canopy capstone
  const trim = meshAt(new THREE.TorusGeometry(2.0,0.12,8,20), P.trim, 0,4.7,0); trim.rotation.x=Math.PI/2; g.add(trim);  // trim ring
  const heal = new THREE.MeshStandardMaterial({ color:'#c8ffd8', emissive:'#3ce07a', emissiveIntensity:2.2, roughness:0.2, metalness:0.2 });
  const orb = meshAt(new THREE.OctahedronGeometry(1.1,0), heal, 0,3.5,0); orb.castShadow=false; g.add(orb);   // floating heal crystal
  g.userData.spin = orb;
  g.userData.glow = new THREE.PointLight('#5cffae',5,20); g.userData.glow.position.y=3.5; g.add(g.userData.glow);
  return shadowAll(g);
}
export function makeWall(owner){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.BoxGeometry(7.4,6,7.4), M.stone, 0,3,0));        // squarish so it tiles on the grid
  g.add(meshAt(new THREE.BoxGeometry(7.6,0.6,7.6), fac(owner), 0,6.3,0)); // faction cap
  for (let i=-1;i<=1;i++) g.add(meshAt(new THREE.BoxGeometry(2.0,1,7.4), M.stoneDk, i*2.6,6.9,0));   // crenellations
  return shadowAll(g);
}
// ================= RACE-SPECIFIC ARCHITECTURE (fully different procedural buildings) =================
const ORC = {
  wood:  new THREE.MeshStandardMaterial({ color:'#3a2c18', roughness:1 }),
  woodLt:new THREE.MeshStandardMaterial({ color:'#5a4226', roughness:1 }),
  woodMd:new THREE.MeshStandardMaterial({ color:'#48351d', roughness:1 }),
  stone: new THREE.MeshStandardMaterial({ color:'#47443d', roughness:1 }),
  stoneDk:new THREE.MeshStandardMaterial({ color:'#322f29', roughness:1 }),
  hide:  new THREE.MeshStandardMaterial({ color:'#6a5036', roughness:.95 }),
  hideDk:new THREE.MeshStandardMaterial({ color:'#4c3925', roughness:.95 }),
  bone:  new THREE.MeshStandardMaterial({ color:'#ded7c1', roughness:.8 }),
  iron:  new THREE.MeshStandardMaterial({ color:'#33333a', roughness:.5, metalness:.6 }),
  paint: new THREE.MeshStandardMaterial({ color:'#9a3322', roughness:.9 }),
  win:   new THREE.MeshStandardMaterial({ color:'#ffb24a', emissive:'#ff6a1a', emissiveIntensity:2.2, roughness:.4 }),
};
const ELF = {
  ivory:  new THREE.MeshStandardMaterial({ color:'#e9edda', roughness:.5 }),
  ivoryDk:new THREE.MeshStandardMaterial({ color:'#cdd4b6', roughness:.65 }),
  ivoryMd:new THREE.MeshStandardMaterial({ color:'#dde2c8', roughness:.55 }),
  wood:   new THREE.MeshStandardMaterial({ color:'#7c8a58', roughness:.8 }),
  leaf:   new THREE.MeshStandardMaterial({ color:'#56883f', roughness:.9 }),
  leafDk: new THREE.MeshStandardMaterial({ color:'#3c6a2c', roughness:.9 }),
  gold:   new THREE.MeshStandardMaterial({ color:'#e6c45a', emissive:'#6a4e10', emissiveIntensity:.35, metalness:.75, roughness:.3 }),
  crystal:new THREE.MeshStandardMaterial({ color:'#c2f5d6', emissive:'#5fe0a0', emissiveIntensity:1.8, roughness:.2, metalness:.2 }),
  win:    new THREE.MeshStandardMaterial({ color:'#d6ffee', emissive:'#5fe0b0', emissiveIntensity:1.8, roughness:.3 }),
};
const facCloth = o => new THREE.MeshStandardMaterial({ color:o===0?'#2f63c0':'#c0472a', side:THREE.DoubleSide, roughness:.85 });
// add a mesh with optional rotation (returns it). Avoids the g.add() chaining trap.
function put(g, geo, mat, x, y, z, rx, ry, rz){ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); if(rx)m.rotation.x=rx; if(ry)m.rotation.y=ry; if(rz)m.rotation.z=rz; g.add(m); return m; }
const BR = new THREE.BoxGeometry(1,1,1);   // reused unit box (scaled per use)

// ---- ORC detail helpers ----
function orcTotemD(g, x, z, h){
  put(g, new THREE.CylinderGeometry(0.55,0.7,h,6), ORC.wood, x,h/2,z);
  for (let i=1;i<4;i++) put(g, new THREE.TorusGeometry(0.62,0.1,5,12), ORC.woodLt, x,h*i/4,z, Math.PI/2);   // carved rings
  put(g, new THREE.CylinderGeometry(0.7,0.7,0.7,6), ORC.paint, x,h*0.55,z);                                  // warpaint band
  put(g, new THREE.SphereGeometry(0.62,10,8), ORC.bone, x,h+0.35,z);                                          // skull
  put(g, new THREE.BoxGeometry(0.5,0.26,0.4), ORC.bone, x,h+0.05,z+0.34);                                     // jaw
  for (const sx of [-1,1]) put(g, new THREE.ConeGeometry(0.17,0.9,5), ORC.bone, x+sx*0.46,h+0.7,z, 0,0, sx*0.7);
  for (const sx of [-1,1]) put(g, new THREE.SphereGeometry(0.1,6,6), ORC.win, x+sx*0.22,h+0.42,z+0.5);        // glowing eyes
}
function orcPalisade(g, r, n){
  for (let i=0;i<n;i++){ const a=i/n*Math.PI*2, hh=2.0+((i*7)%3)*0.6;
    put(g, new THREE.CylinderGeometry(0.22,0.3,hh,6), ORC.woodLt, Math.cos(a)*r,hh/2,Math.sin(a)*r);
    put(g, new THREE.ConeGeometry(0.32,0.8,6), ORC.wood, Math.cos(a)*r,hh+0.3,Math.sin(a)*r); }
}
function brazier(g, x, z){
  put(g, new THREE.CylinderGeometry(0.13,0.13,1.6,6), ORC.iron, x,0.8,z);
  put(g, new THREE.CylinderGeometry(0.5,0.28,0.55,8), ORC.iron, x,1.75,z);
  put(g, new THREE.SphereGeometry(0.4,8,6), MATS.ember, x,2.05,z);
}
function orcBanner(g, o, x, y){
  put(g, new THREE.CylinderGeometry(0.08,0.08,3.6,5), ORC.woodLt, x-0.64,y-0.3,0.25);
  put(g, new THREE.PlaneGeometry(1.15,2.0), facCloth(o), x,y,0.25);
  for (const dx of [-0.3,0.32]) put(g, new THREE.PlaneGeometry(0.32,0.6), ORC.hide, x+dx,y-1.25,0.25);   // tatters
}
function emitter(g, branch, x, y, z){
  if (branch==='cannon'){ put(g, new THREE.CylinderGeometry(0.42,0.48,2.4,8), ORC.iron, x,y,z+0.8, 1.0); }
  else if (branch==='tesla'){ put(g, new THREE.SphereGeometry(0.6,12,10), MATS.crystal, x,y,z); }
  else if (branch==='flame'){ put(g, new THREE.ConeGeometry(0.5,1.3,10), MATS.ember, x,y,z); }
  else if (branch==='beacon'){ const cr = put(g, new THREE.OctahedronGeometry(0.75,0), new THREE.MeshStandardMaterial({ color:'#bfffd8', emissive:'#3ce07a', emissiveIntensity:2.4, metalness:0.3, roughness:0.18 }), x,y+0.4,z); cr.castShadow=false;
    for (let i=0;i<3;i++){ const a=i/3*Math.PI*2; put(g, new THREE.TorusGeometry(0.5+i*0.16,0.04,6,18), MATS.gold, x,y+0.4,z, Math.PI/2,a*0.3,0); } }   // support pylon: glowing crystal + gold rings
}
const branchCol = b => b==='tesla'?'#9fe8ff' : b==='flame'?'#ff6a2a' : b==='cannon'?'#ffb070' : b==='beacon'?'#7affb0' : '#ffe6a0';
// floating branch-colored gems above a tower, one per level — reads the tower level at a glance
function levelGems(g, branch, lvl, y, r=1.5){
  const col=branchCol(branch), mat=new THREE.MeshStandardMaterial({ color:col, emissive:col, emissiveIntensity:1.9, metalness:.5, roughness:.2 });
  for (let i=0;i<Math.max(1,lvl);i++){ const a=i/Math.max(1,lvl)*Math.PI*2+0.4; const gem=put(g, new THREE.OctahedronGeometry(0.5,0), mat, Math.cos(a)*r,y,Math.sin(a)*r); gem.castShadow=false; }
}

export function makeOrcBuilding(type, owner, branch, tlvl){
  const g = new THREE.Group();
  switch (type){
    case 'keep': {
  // MASSIVE FOUNDATION: layered stone/rubble base
  put(g, new THREE.BoxGeometry(13.2,0.9,9.2), ORC.stoneDk, 0,0.45,0);
  put(g, new THREE.BoxGeometry(12.8,0.4,8.8), ORC.stone, 0,1.1,0);
  put(g, new THREE.BoxGeometry(12.4,0.5,8.4), ORC.stone, 0,1.55,0);
  // Massive rubble blocks at corners
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    put(g, new THREE.BoxGeometry(1.2,0.8,1.2), ORC.stoneDk, sx*5.8,0.9,sz*3.8, sx*0.3,0,sz*0.3);
  }
  // MAIN HALL: thick timber structure with visible construction
  put(g, new THREE.BoxGeometry(12,5,8), ORC.wood, 0,3.2,0);
  // Heavy log banding (3 tiers)
  for (const y of [1.7,3.2,4.7]) {
    put(g, new THREE.BoxGeometry(12.25,0.32,8.25), ORC.woodMd, 0,y,0);
    // Inner trim detail
    for (const sx of [-1,1]) {
      put(g, new THREE.BoxGeometry(0.2,0.32,8.25), ORC.woodLt, sx*6.1,y,0);
    }
  }
  // MASSIVE CORNER POSTS: thick timber supports
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    put(g, new THREE.CylinderGeometry(0.5,0.62,6,6), ORC.woodLt, sx*5.8,3.2,sz*3.9);
    // Iron binding rings around posts
    put(g, new THREE.TorusGeometry(0.7,0.08,5,12), ORC.iron, sx*5.8,2.0,sz*3.9, Math.PI/2);
    put(g, new THREE.TorusGeometry(0.7,0.08,5,12), ORC.iron, sx*5.8,4.2,sz*3.9, Math.PI/2);
  }
  // IRON REINFORCEMENT: vertical straps + spikes
  for (const sx of [-1,1]) {
    put(g, new THREE.BoxGeometry(0.28,5,8.2), ORC.iron, sx*6.05,3.2,0);
    // Bone-tipped spikes along strap
    for (let i=0; i<5; i++) {
      put(g, new THREE.ConeGeometry(0.14,0.6,5), ORC.bone, sx*6.05,0.5+i*1.0,0);
    }
  }
  // GABLED ROOF: heavy hide-covered timber frames
  for (const sx of [-1,1]){
    put(g, new THREE.BoxGeometry(7.8,0.5,9), ORC.hide, sx*2.8,6.4,0, 0,0, sx*-0.5);
    // Heavy roof rafters + trim
    for (const z of [-3.4,-1.7,0,1.7,3.4]) {
      put(g, new THREE.BoxGeometry(7.6,0.16,0.16), ORC.woodLt, sx*2.8,6.6,z, 0,0, sx*-0.5);
    }
    // Bone trim along roof edge
    for (const z of [-4.0,-2.0,0,2.0,4.0]) {
      put(g, new THREE.BoxGeometry(0.12,0.4,0.12), ORC.bone, sx*3.3,6.2,z);
    }
  }
  // RIDGE BEAM: heavy central timber
  put(g, new THREE.BoxGeometry(0.7,0.7,9.4), ORC.woodLt, 0,8.55,0);
  put(g, new THREE.BoxGeometry(9.4,0.16,0.16), ORC.iron, 0,8.55,0);
  // Skull ridge poles (prominent)
  for (const z of [-3.2,-1.1,1.1,3.2]) {
    put(g, new THREE.SphereGeometry(0.42,8,6), ORC.bone, 0,8.95,z);
    // Decorative bone spikes below skulls
    put(g, new THREE.ConeGeometry(0.18,0.5,5), ORC.bone, 0,8.5,z);
  }
  // DOOR: massive timber-framed entrance
  put(g, new THREE.BoxGeometry(2.6,3.4,0.5), ORC.hideDk, 0,2.2,4.05);
  // Door studs: heavy framework
  for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.36,3.8,0.42), ORC.woodLt, sx*1.5,2.2,4.1);
  put(g, new THREE.BoxGeometry(3.4,0.42,0.42), ORC.woodLt, 0,4.1,4.1);
  // Bone bracing trim on door frame
  for (const y of [1.5,2.5,3.5]) {
    put(g, new THREE.BoxGeometry(3.0,0.08,0.3), ORC.bone, 0,y,4.2);
  }
  // Large iron studs on door
  for (let i=0;i<4;i++) {
    put(g, new THREE.SphereGeometry(0.14,6,6), ORC.iron, 0,0.9+i*1.0,4.35);
  }
  // Glowing window slits flanking door
  for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.6,1.5,0.2), ORC.win, sx*3.6,3.3,4.05);
  // FLANKING WALL SHIELDS: mounted defense
  for (const sx of [-1,1]){
    put(g, new THREE.CylinderGeometry(0.7,0.7,0.18,12), ORC.iron, sx*4.7,3.0,4.05, Math.PI/2);
    put(g, new THREE.TorusGeometry(0.52,0.06,4,14), ORC.bone, sx*4.7,3.0,4.16, Math.PI/2);
    // Bone spikes radiating from shield
    for (let b=0; b<4; b++) {
      const a=b/4*Math.PI*2;
      put(g, new THREE.ConeGeometry(0.1,0.35,5), ORC.bone, sx*4.7+Math.cos(a)*0.4,3.0+Math.sin(a)*0.4,4.2);
    }
    // Shield brace cross
    put(g, new THREE.BoxGeometry(0.12,1.0,0.06), ORC.bone, sx*4.7,3.0,4.2);
    put(g, new THREE.BoxGeometry(0.8,0.12,0.06), ORC.bone, sx*4.7,3.0,4.2);
  }
  // SIDE CHIMNEY: stone + fire glow
  put(g, new THREE.BoxGeometry(1.5,4.2,1.5), ORC.stoneDk, -6.7,4,-2.6);
  put(g, new THREE.BoxGeometry(1.65,0.3,1.65), ORC.stone, -6.7,7.0,-2.6);
  put(g, new THREE.SphereGeometry(0.32,8,6), MATS.ember, -6.7,6.3,-2.6);
  // Ember wisps above chimney
  for (let i=0; i<2; i++) {
    put(g, new THREE.SphereGeometry(0.18,6,6), MATS.ember, -6.7+i*0.4,6.8,-2.6);
  }
  // SKULL GARLAND on the front eaves
  for (let i=0;i<5;i++) {
    put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, -3.2+i*1.6,5.45,4.25);
    // Jaw detail
    put(g, new THREE.BoxGeometry(0.15,0.1,0.12), ORC.bone, -3.2+i*1.6,5.35,4.35);
  }
  // WAR DRUM: ceremonial
  put(g, new THREE.CylinderGeometry(0.9,0.9,1.2,12), ORC.hideDk, 5.6,0.9,4.6);
  put(g, new THREE.TorusGeometry(0.9,0.1,5,14), ORC.iron, 5.6,1.5,4.6, Math.PI/2);
  put(g, new THREE.CylinderGeometry(0.92,0.92,0.08,12), ORC.hide, 5.6,2.05,4.6);
  // Drum stand
  for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.14,0.8,0.14), ORC.woodLt, 5.6+sz*0.45,0.4,4.6);
  // SIDE WEAPON RACKS: spears/axes
  for (const sx of [-1,1]) {
    for (let i=0; i<2; i++) {
      put(g, new THREE.BoxGeometry(2.0,0.14,0.14), ORC.woodLt, sx*5.0,0.8+i*1.2,2.0, 0,0,i*0.15);
      // Weapon props on racks
      for (let j=0; j<3; j++) {
        put(g, new THREE.ConeGeometry(0.08,1.6,5), ORC.iron, sx*(5.2+j*0.5),1.8+i*1.2,2.0, 0,j*0.4,0);
      }
    }
  }
  // INTERIOR ROOF DETAIL: visible rafters inside (partial)
  for (const y of [5.5, 6.5]) {
    for (const z of [-2.0, 0, 2.0]) {
      put(g, new THREE.BoxGeometry(11.5,0.1,0.2), ORC.woodMd, 0,y,z);
    }
  }
  // SIDE WALLS: darker wood planking
  for (const sz of [-1,1]) {
    put(g, new THREE.BoxGeometry(11.8,4.5,0.3), ORC.woodMd, 0,2.8,sz*3.95);
    // Vertical wall studs
    for (let i=0; i<8; i++) {
      const xx = -5.5 + i*1.6;
      put(g, new THREE.BoxGeometry(0.16,4.5,0.2), ORC.woodLt, xx,2.8,sz*4.0);
    }
  }
  // FRONT/BACK WALLS: above door
  for (const sz of [-1,1]) {
    put(g, new THREE.BoxGeometry(11.8,1.0,0.3), ORC.wood, 0,5.3,sz*3.95);
  }
  // APEX VENTS: gable ends
  for (const sx of [-1,1]) {
    for (let i=0; i<3; i++) {
      put(g, new THREE.BoxGeometry(0.2,0.35,0.3), ORC.hide, sx*5.2+i*0.8,7.0,0);
    }
  }
  // DECORATIVE BONE ARRAYS: stakes on roofline
  for (const sx of [-1,1]) {
    for (let i=0; i<4; i++) {
      const z = -3.0 + i*2.0;
      put(g, new THREE.ConeGeometry(0.12,0.8,5), ORC.bone, sx*6.3,6.8,z);
    }
  }
  // DETAIL HELPERS: atmospheric elements
  orcTotemD(g,-7.6,1, 8);
  orcTotemD(g,7.6,-1, 7);
  orcPalisade(g, 8.2, 12);
  brazier(g,-4.7,5.4);
  brazier(g,4.7,5.4);
  orcBanner(g,owner,0,6.6);
  return shadowAll(g);
}
    case 'barracks': {
      // Foundation & base layering
      put(g, new THREE.BoxGeometry(9.6,0.6,7.8), ORC.stoneDk, 0,0.3,0);
      put(g, new THREE.BoxGeometry(9.2,0.25,7.4), ORC.stone, 0,0.95,0);   // stone trim band
      
      // Main timber wall structure (3 + hide roof layers)
      put(g, new THREE.BoxGeometry(8.6,3.6,7), ORC.wood, 0,2.2,0);
      for (const y of [1.4,2.9]) put(g, new THREE.BoxGeometry(8.85,0.3,7.25), ORC.woodMd, 0,y,0);
      
      // Horizontal banding + weathered trim
      put(g, new THREE.BoxGeometry(8.95,0.15,7.35), ORC.stone, 0,1.95,0);
      put(g, new THREE.BoxGeometry(8.95,0.15,7.35), ORC.stone, 0,3.55,0);
      
      // Corner reinforcing posts (thick)
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.CylinderGeometry(0.4,0.5,4,6), ORC.woodLt, sx*4.1,2.0,sz*3.3);
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.32,4.1,0.32), ORC.stone, sx*4.2,2.0,sz*3.45);   // stone corner straps
      
      // Asymmetric hide awnings (angled roof)
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(6,0.5,7.4), ORC.hide, sx*2.0,4.7,0, 0,0, sx*-0.55);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(6.2,0.25,7.5), ORC.hideDk, sx*1.95,4.95,0, 0,0, sx*-0.55);  // hide trim edge
      
      // Ridge beam & end details
      put(g, new THREE.BoxGeometry(0.6,0.6,7.6), ORC.woodLt, 0,6.2,0);
      put(g, new THREE.BoxGeometry(0.7,0.25,7.8), ORC.woodMd, 0,6.55,0);
      for (const z of [-2.6,2.6]) put(g, new THREE.SphereGeometry(0.3,8,6), ORC.bone, 0,6.6,z);          // ridge skulls
      for (const z of [-2.9,2.9]) put(g, new THREE.ConeGeometry(0.24,0.65,5), ORC.bone, 0,6.95,z);      // skull teeth above ridge
      
      // Door frame & entrance (facing +z)
      put(g, new THREE.BoxGeometry(2.2,2.6,0.4), ORC.hideDk, 0,1.8,3.55);                                // door + frame
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.34,3.0,0.42), ORC.woodLt, sx*1.2,1.9,3.6);  // door posts
      put(g, new THREE.BoxGeometry(2.9,0.4,0.42), ORC.woodLt, 0,3.4,3.6);                                // door lintel
      put(g, new THREE.BoxGeometry(0.35,0.35,0.5), ORC.iron, -1.1,1.5,3.6);                              // door latch ring
      put(g, new THREE.BoxGeometry(0.35,0.35,0.5), ORC.iron, 1.1,1.5,3.6);
      
      // Entrance frame decoration (bone skulls flanking door)
      put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, -1.5,3.2,3.5);
      put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, 1.5,3.2,3.5);
      
      // Side wall skull stakes (brutal aesthetic)
      for (let i=0;i<4;i++){ const xp = -2.5 + i*1.7;
        put(g, new THREE.CylinderGeometry(0.15,0.22,2.8,5), ORC.woodLt, xp,1.5,3.75);
        put(g, new THREE.SphereGeometry(0.28,8,6), ORC.bone, xp,3.35,3.75); }
      
      // High windows (arrow slits w/ ember glow)
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.5,1.3,0.2), ORC.win, sx*3.0,2.6,3.55);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.5,1.3,0.2), ORC.win, sx*3.0,4.1,3.55);     // upper row
      
      // Side wall window (let in some brutish light)
      put(g, new THREE.BoxGeometry(0.4,0.8,0.2), ORC.win, -4.35,2.2,-1.5);
      
      // Weapon rack on front-left (crude spear & axe display)
      put(g, new THREE.BoxGeometry(3,0.18,0.18), ORC.woodLt, -3.6,3.0,3.95);                             // rack bar
      for (let i=0;i<4;i++){ put(g, new THREE.BoxGeometry(0.1,2.4,0.1), ORC.iron, -4.7+i*0.7,1.9,4.05, 0,0,(i-1.5)*0.12);
        put(g, new THREE.BoxGeometry(0.6,0.5,0.08), ORC.iron, -4.7+i*0.7,3.0,4.05); }
      // Spears on rack
      for (let i=0;i<3;i++){ put(g, new THREE.CylinderGeometry(0.05,0.05,1.8,5), ORC.iron, -4.7+i*0.8,3.5,4.0, 0.35,0,0); }
      
      // Training post (hacked wooden dummy for warriors)
      put(g, new THREE.CylinderGeometry(0.45,0.55,2.4,8), ORC.hideDk, 3.9,1.2,3.6);                      // dummy body
      put(g, new THREE.SphereGeometry(0.45,8,6), ORC.hide, 3.9,2.7,3.6);                                 // head
      put(g, new THREE.BoxGeometry(1.2,0.15,0.4), ORC.woodLt, 3.9,1.5,3.6);                              // target stripe
      for (let i=0;i<3;i++) put(g, new THREE.CylinderGeometry(0.05,0.05,1.4,5), ORC.iron, 3.9,2.1,3.6, Math.PI/2, i*1.1, 0);  // stuck spears
      // Arms on dummy (branch cross)
      put(g, new THREE.CylinderGeometry(0.08,0.08,1.1,6), ORC.woodLt, 3.3,2.3,3.6, 0,0,Math.PI/2);
      put(g, new THREE.CylinderGeometry(0.08,0.08,1.1,6), ORC.woodLt, 4.5,2.3,3.6, 0,0,Math.PI/2);
      
      // Skull wall (brutal interior display — visible at base)
      for (let i=0;i<3;i++) put(g, new THREE.SphereGeometry(0.22,7,5), ORC.bone, -3.5,0.3,-2.0+i*1.4);
      for (let i=0;i<3;i++) put(g, new THREE.SphereGeometry(0.22,7,5), ORC.bone, 3.5,0.3,-2.0+i*1.4);
      
      // Interior weapon racks (right-side back wall)
      put(g, new THREE.BoxGeometry(4.0,0.12,0.12), ORC.woodLt, 3.5,1.3,-3.2);
      for (let i=0;i<5;i++){ put(g, new THREE.CylinderGeometry(0.04,0.04,1.1,4), ORC.iron, 1.8+i*0.65,0.9,-3.2, 0,0,Math.PI/2.2);
        put(g, new THREE.CylinderGeometry(0.03,0.03,0.9,3), ORC.iron, 1.8+i*0.65,1.8,-3.2, 0,0,Math.PI/2.2); }   // double-tiered
      
      // Armor hanging (bone-studded hide strips)
      for (let i=0;i<4;i++){ put(g, new THREE.BoxGeometry(0.4,1.2,0.08), ORC.hide, 2.0+i*0.8,1.8,-3.4);
        put(g, new THREE.SphereGeometry(0.08,6,5), ORC.bone, 2.0+i*0.8,1.3,-3.4);
        put(g, new THREE.SphereGeometry(0.08,6,5), ORC.bone, 2.0+i*0.8,2.3,-3.4); }
      
      // Totem pole (left rear)
      orcTotemD(g,4.7,-2.6, 5.5);
      // Totem base stone (ritually placed)
      put(g, new THREE.BoxGeometry(1.6,0.4,1.6), ORC.stone, 4.7,0.2,-2.6);
      put(g, new THREE.BoxGeometry(1.4,0.15,1.4), ORC.stoneDk, 4.7,0.55,-2.6);
      
      // Brazier fires (left & right rear corners — ambient glow)
      brazier(g,-4.4,3.4);
      brazier(g,4.4,3.4);
      
      // War banner (player color — main morale flag)
      orcBanner(g,owner,3.6,3.4);
      // Secondary war banner (on left)
      orcBanner(g,owner,-3.4,3.1);
      
      // Blood rune painted on front (crude malice decoration)
      put(g, new THREE.BoxGeometry(0.08,0.5,0.06), ORC.paint, 0,2.0,3.58);
      put(g, new THREE.BoxGeometry(0.3,0.08,0.06), ORC.paint, 0,1.8,3.58);
      
      // Bone charms hanging from eaves (trophy line)
      for (let i=0;i<6;i++){ const xa = -2.5 + i*1.0;
        put(g, new THREE.SphereGeometry(0.15,6,5), ORC.bone, xa,4.8,0); }
      
      return shadowAll(g); }
    case 'farm': {
      // Ground pad
      put(g, new THREE.CylinderGeometry(4.2,4.4,0.5,16), ORC.stoneDk, 0,0.25,0);
      put(g, new THREE.CylinderGeometry(3.8,4.0,0.15,16), ORC.stone, 0,0.38,0);
      
      // Crude stacked timber walls (main pen) — layered log construction
      const wh = 2.2;
      for (let ly=0; ly<3; ly++){ // 3 layers of logs
        const yy = 0.5 + ly*0.68;
        put(g, new THREE.CylinderGeometry(0.28,0.32,6.0,8), ORC.wood, -1.2,yy,0, 0,0,Math.PI/3);   // NW-SE log
        put(g, new THREE.CylinderGeometry(0.28,0.32,6.0,8), ORC.woodMd, 1.2,yy,0, 0,0,-Math.PI/3);  // NE-SW log
        put(g, new THREE.CylinderGeometry(0.26,0.30,4.5,8), ORC.woodLt, 0,yy,1.8, 0,0,Math.PI/4);   // E-W back log
        put(g, new THREE.CylinderGeometry(0.26,0.30,4.5,8), ORC.wood, 0,yy,-1.8, 0,0,-Math.PI/4);   // E-W front log
      }
      // Wall chinking (mud/bone fill between logs)
      for (let i=0; i<10; i++){
        const a = i/10*Math.PI*2;
        const r = 2.0;
        put(g, new THREE.SphereGeometry(0.3,6,5), ORC.stoneDk, Math.cos(a)*r,1.1,Math.sin(a)*r);
      }
      
      // Corner iron reinforcements
      for (const sx of [-1,1]) for (const sz of [-1,1]){
        put(g, new THREE.BoxGeometry(0.12,1.8,0.12), ORC.iron, sx*2.0,1.0,sz*2.0);
        put(g, new THREE.BoxGeometry(0.35,0.08,0.35), ORC.iron, sx*2.0,0.4,sz*2.0);
        put(g, new THREE.BoxGeometry(0.35,0.08,0.35), ORC.iron, sx*2.0,1.9,sz*2.0);
      }
      
      // Entrance gate (bone frame + hide panel)
      put(g, new THREE.CylinderGeometry(0.2,0.25,3.2,6), ORC.bone, -0.8,1.6,-2.6);
      put(g, new THREE.CylinderGeometry(0.2,0.25,3.2,6), ORC.bone, 0.8,1.6,-2.6);
      put(g, new THREE.BoxGeometry(1.8,3.0,0.15), ORC.hide, 0,1.5,-2.64);
      put(g, new THREE.BoxGeometry(0.3,0.5,0.2), ORC.iron, 0,1.2,-2.5);  // lock plate
      
      // Skull fence (8 posts with alternating skulls and spikes)
      for (let i=0; i<8; i++){
        const a = i/8*Math.PI*2;
        const r = 3.3;
        put(g, new THREE.CylinderGeometry(0.14,0.18,1.4,5), ORC.woodLt, Math.cos(a)*r,0.7,Math.sin(a)*r);
        if (i%2){
          put(g, new THREE.SphereGeometry(0.22,8,6), ORC.bone, Math.cos(a)*r,1.5,Math.sin(a)*r);
          put(g, new THREE.ConeGeometry(0.1,0.5,4), ORC.bone, Math.cos(a)*r,1.9,Math.sin(a)*r);
        } else {
          put(g, new THREE.ConeGeometry(0.18,0.8,5), ORC.iron, Math.cos(a)*r,1.8,Math.sin(a)*r);
        }
      }
      
      // Meat drying racks (3 racks with hide strips)
      for (let i=0; i<3; i++){
        const fx = -2.6+i*2.6;
        // Rack frame
        put(g, new THREE.CylinderGeometry(0.15,0.2,3.0,6), ORC.woodLt, fx-1.0,1.5,-1.3);
        put(g, new THREE.CylinderGeometry(0.15,0.2,3.0,6), ORC.woodLt, fx+1.0,1.5,-1.3);
        put(g, new THREE.BoxGeometry(2.4,0.18,0.18), ORC.woodLt, fx,2.9,-1.3);
        put(g, new THREE.BoxGeometry(2.4,0.18,0.18), ORC.woodLt, fx,2.0,-1.3);
        put(g, new THREE.BoxGeometry(2.4,0.18,0.18), ORC.woodLt, fx,1.1,-1.3);
        // Hanging meat strips
        for (let k=0; k<5; k++){
          put(g, new THREE.BoxGeometry(0.35,0.8,0.08), ORC.paint, fx-0.9+k*0.45,2.4,-1.3);
          put(g, new THREE.BoxGeometry(0.3,0.6,0.07), ORC.hideDk, fx-0.9+k*0.45,1.9,-1.3);
        }
        // Drip tray
        put(g, new THREE.BoxGeometry(2.5,0.08,0.4), ORC.iron, fx,0.7,-1.3);
      }
      
      // Butcher block (large & scarred)
      put(g, new THREE.BoxGeometry(1.6,0.95,1.1), ORC.wood, -2.7,0.475,2.3);
      put(g, new THREE.BoxGeometry(1.5,0.08,1.0), ORC.woodLt, -2.7,1.02,2.3);  // top surface
      for (let i=0; i<6; i++){
        const hh = 0.35 + (i%3)*0.08;
        put(g, new THREE.BoxGeometry(0.08,hh,0.08), ORC.iron, -2.2+i*0.5,0.52+hh*0.5,2.3);  // stains/gouges
      }
      // Cleaver & bone saws
      put(g, new THREE.BoxGeometry(0.55,0.08,0.6), ORC.iron, -2.7,1.2,2.3, 0,0,0.3);
      put(g, new THREE.BoxGeometry(0.08,0.4,0.3), ORC.bone, -2.2,1.15,2.15);
      
      // Cauldron fire (triple-legged cast iron pot)
      put(g, new THREE.CylinderGeometry(1.3,1.0,1.3,12), ORC.iron, 0.5,0.75,1.9);
      put(g, new THREE.CylinderGeometry(1.2,1.2,0.2,12), MATS.ember, 0.5,1.45,1.9);
      // Tripod legs
      for (let i=0; i<3; i++){
        const a = i/3*Math.PI*2;
        const lx = 0.5+Math.cos(a)*0.9, lz = 1.9+Math.sin(a)*0.9;
        put(g, new THREE.CylinderGeometry(0.08,0.08,2.4,5), ORC.iron, lx,1.6,lz, Math.sin(a)*0.5,0,-Math.cos(a)*0.5);
        put(g, new THREE.SphereGeometry(0.14,6,5), ORC.iron, lx,0.35,lz);  // foot pad
      }
      // Fire glow
      g.userData.glow = new THREE.Object3D();
      g.userData.glow.position.set(0.5,1.8,1.9);
      g.add(g.userData.glow);
      
      // Bone totem (main ritual marker)
      orcTotemD(g, -2.2,2.0, 3.5);
      
      // Smoke braziers (at quarters)
      brazier(g, 2.2,0.8);
      brazier(g, 2.0,-2.2);
      brazier(g, -2.8,-1.5);
      // Smoke glow
      const bz1 = new THREE.Object3D();
      bz1.position.set(2.2,2.2,0.8);
      g.add(bz1);
      
      // Bone spike clusters (menace markers around perimeter)
      for (let i=0; i<5; i++){
        const a = i/5*Math.PI*2 + Math.PI*0.1;
        const r = 3.6;
        for (let j=0; j<3; j++){
          const dx = Math.cos(a)*(0.3+j*0.2), dz = Math.sin(a)*(0.3+j*0.2);
          put(g, new THREE.ConeGeometry(0.1,0.6+j*0.15,4), ORC.bone, Math.cos(a)*r+dx, 0.3+j*0.2, Math.sin(a)*r+dz, a+Math.PI/2);
        }
      }
      
      // War banner pole & cloth (faction color)
      put(g, new THREE.CylinderGeometry(0.1,0.12,2.8,6), ORC.woodLt, -3.1,1.4,1.1);
      put(g, new THREE.PlaneGeometry(1.2,1.8), facCloth(owner), -2.4,1.8,1.25);
      // Tattered hide strips below banner
      for (const dx of [-0.35,0.4]){
        put(g, new THREE.BoxGeometry(0.32,0.7,0.1), ORC.hideDk, -2.4+dx,0.95,1.25);
      }
      
      // Ritual bone idol (secondary totem on opposite side)
      orcTotemD(g, 2.5,-2.3, 2.8);
      
      // Hide & bone storage racks
      for (let i=0; i<2; i++){
        const zz = -0.8 + i*1.6;
        put(g, new THREE.CylinderGeometry(0.12,0.15,2.4,5), ORC.woodLt, 3.0,1.2,zz);
        put(g, new THREE.CylinderGeometry(0.12,0.15,2.4,5), ORC.woodLt, 3.5,1.2,zz);
        // Stored hides
        for (let k=0; k<4; k++){
          put(g, new THREE.BoxGeometry(0.4,0.5,0.2), ORC.hide, 3.25,0.9+k*0.42,zz);
        }
      }
      
      // Bone hooks & chains (equipment racks)
      for (let i=0; i<3; i++){
        const hx = -3.0 + i*2.0;
        put(g, new THREE.CylinderGeometry(0.08,0.08,0.5,4), ORC.bone, hx,2.1,2.5);  // hook post
        put(g, new THREE.ConeGeometry(0.12,0.3,5), ORC.bone, hx,2.4,2.5);  // hook head
        put(g, new THREE.CylinderGeometry(0.03,0.03,0.6,3), ORC.iron, hx+0.15,2.0,2.5); // chain
      }
      
      // Crude stools & work benches
      put(g, new THREE.BoxGeometry(0.8,0.35,0.8), ORC.wood, 1.2,0.175,0.8);
      put(g, new THREE.CylinderGeometry(0.08,0.1,1.4,5), ORC.woodLt, 0.9,0.7,0.6);
      put(g, new THREE.CylinderGeometry(0.08,0.1,1.4,5), ORC.woodLt, 1.5,0.7,1.0);
      
      // Scattered bone & skull piles (decoration)
      for (let i=0; i<4; i++){
        const px = -2.0 + Math.random()*3.0, pz = 0.5 + Math.random()*2.0;
        put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, px,0.35,pz);
        put(g, new THREE.SphereGeometry(0.18,6,5), ORC.bone, px+0.15,0.55,pz+0.1);
      }
      
      // Warpaint barrel (dye/pigment storage)
      put(g, new THREE.CylinderGeometry(0.55,0.6,0.95,8), ORC.wood, 2.8,0.475,-0.5);
      put(g, new THREE.CylinderGeometry(0.58,0.58,0.15,8), ORC.woodLt, 2.8,1.05,-0.5);
      put(g, new THREE.CylinderGeometry(0.5,0.5,0.1,8), ORC.paint, 2.8,1.0,-0.5);
      
      // Leather processing peg board
      put(g, new THREE.BoxGeometry(1.8,1.3,0.2), ORC.woodMd, 1.5,1.2,-2.4);
      for (let i=0; i<9; i++){
        const px = 0.8 + (i%3)*0.5, py = 0.6 + Math.floor(i/3)*0.4;
        put(g, new THREE.CylinderGeometry(0.08,0.08,0.3,5), ORC.bone, px+1.5,py+1.2,-2.3);
      }
      
      // Atmospheric detail: amber glint shards scattered on ground
      for (let i=0; i<6; i++){
        const ax = -1.5 + Math.random()*3.0, az = 0 + Math.random()*3.5;
        put(g, new THREE.SphereGeometry(0.12,5,4), ORC.win, ax,0.08,az);
      }
      
      return shadowAll(g);
    }
    case 'forge': {
      // ===== FOUNDATION & BASE PLATFORM =====
      put(g, new THREE.BoxGeometry(6.6,0.6,6), ORC.stoneDk, 0,0.3,0);                          // main plinth
      put(g, new THREE.BoxGeometry(6.5,0.18,5.9), ORC.iron, 0,0.72,0);                         // iron banding
      put(g, new THREE.BoxGeometry(6.8,0.25,6.2), ORC.stoneDk, 0,0.95,0);                      // stepped trim
      
      // ===== MAIN WALLS - STONE & TIMBER CONSTRUCTION =====
      put(g, new THREE.BoxGeometry(6,3.6,5.4), ORC.stone, 0,2.0,0);                            // main hall
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(6.2,0.3,5.6), ORC.stoneDk, 0,0.9+i*1.1,0);  // 3× stone courses
      // log banding & structural timber
      for (let i=0;i<4;i++) put(g, new THREE.BoxGeometry(6.3,0.22,5.7), ORC.woodMd, 0,1.3+i*0.95,0);
      // corner wood posts
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.CylinderGeometry(0.35,0.45,3.8,6), ORC.woodLt, sx*2.85,2.1,sz*2.5);
      // vertical iron strap reinforcement
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.18,3.8,0.2), ORC.iron, sx*2.95,2.1,0);
      
      // ===== CHIMNEY ASSEMBLY =====
      put(g, new THREE.BoxGeometry(1.8,5.2,1.8), ORC.stone, 1.9,3.0,-1.4);                    // main chimney
      put(g, new THREE.BoxGeometry(1.95,0.3,1.95), ORC.stoneDk, 1.9,1.0,-1.4);                 // stepped base
      for (let i=0;i<4;i++) put(g, new THREE.BoxGeometry(1.95,0.16,1.95), ORC.woodMd, 1.9,1.6+i*1.2,-1.4);  // internal timber rings
      put(g, new THREE.TorusGeometry(1.0,0.18,6,12), ORC.iron, 1.9,5.7,-1.4, Math.PI/2);      // iron ring near top
      put(g, new THREE.ConeGeometry(1.15,0.4,8), ORC.stoneDk, 1.9,5.9,-1.4);                   // chimney cap
      
      // ===== FORGE MOUTH & FURNACE ASSEMBLY =====
      put(g, new THREE.BoxGeometry(2.4,1.8,0.4), ORC.iron, 0,1.5,2.75);                       // furnace frame iron border
      put(g, new THREE.BoxGeometry(2.2,1.6,0.35), ORC.stone, 0,1.5,2.75);                      // inner forge opening stone
      const fire=put(g, new THREE.SphereGeometry(1.05,12,10), MATS.ember, 0,1.5,3.0);          // glowing forge heart
      g.userData.glow=new THREE.Object3D(); g.userData.glow.position.set(0,1.6,3.2); g.add(g.userData.glow);
      // extra ember glow spheres around furnace mouth
      put(g, new THREE.SphereGeometry(0.35,8,6), MATS.ember, -0.8,1.2,2.85);
      put(g, new THREE.SphereGeometry(0.32,8,6), MATS.ember, 0.9,0.95,2.8);
      
      // ===== ANVIL COMPLEX =====
      put(g, new THREE.BoxGeometry(1.0,0.5,0.7), ORC.iron, -2.6,0.85,3.0);                    // anvil top
      put(g, new THREE.BoxGeometry(0.5,0.9,0.5), ORC.iron, -2.6,0.45,3.0);                    // anvil base
      put(g, new THREE.BoxGeometry(0.3,0.35,0.6), ORC.stoneDk, -2.6,1.45,3.0);                // anvil horn
      put(g, new THREE.CylinderGeometry(0.15,0.2,0.8,6), ORC.iron, -3.35,0.85,3.0);           // support peg
      put(g, new THREE.BoxGeometry(0.08,1.2,0.08), ORC.iron, -2.55,1.1,3.5);                  // hammer handle
      put(g, new THREE.BoxGeometry(0.35,0.28,0.25), ORC.iron, -2.52,1.95,3.5);                // hammer head
      
      // ===== TOOL RACKS & STACKED WEAPONS =====
      for (const dx of [2.4]) {
        put(g, new THREE.BoxGeometry(0.16,2.2,0.16), ORC.woodLt, dx,1.6,3.0);                 // main post
        put(g, new THREE.BoxGeometry(0.8,0.5,0.1), ORC.iron, dx,2.9,3.0);                     // cross bar
      }
      // weapon stack on left side: spears/blades
      for (let i=0;i<3;i++){ const xx=-1.6-i*0.5;
        put(g, new THREE.BoxGeometry(0.08,2.8,0.08), ORC.iron, xx,1.6,-0.4, 0.3,0,0);         // spear shaft
        put(g, new THREE.ConeGeometry(0.18,0.35,5), ORC.iron, xx,3.2,-0.3); }                 // spear point
      // sword rack right side
      for (let i=0;i<4;i++){ const zz=0.5+i*0.4;
        put(g, new THREE.BoxGeometry(0.1,2.4,0.08), ORC.iron, 2.9,1.8,zz, 0,0,0.4); }        // sword blade slant
      
      // ===== GRINDSTONE =====
      put(g, new THREE.CylinderGeometry(0.8,0.8,0.22,16), ORC.stone, -2.1,-0.1,1.8);          // stone wheel
      put(g, new THREE.CylinderGeometry(0.12,0.12,1.4,5), ORC.woodLt, -2.1,0.9,1.8, Math.PI/2);  // axle
      put(g, new THREE.BoxGeometry(0.28,1.2,0.3), ORC.woodLt, -1.2,0.7,1.8);                  // leg
      put(g, new THREE.BoxGeometry(0.28,1.2,0.3), ORC.woodLt, -3.0,0.7,1.8);                  // other leg
      
      // ===== STACKED INGOTS & ORE PILES =====
      for (let i=0;i<4;i++){
        put(g, new THREE.BoxGeometry(0.4,0.3,0.35), M.gold_ore, -3.5+i*0.5,0.35+i*0.32,-2.0);  // ore stack
      }
      for (let i=0;i<3;i++){
        put(g, new THREE.BoxGeometry(0.5,0.28,0.4), ORC.iron, 2.2,0.35+i*0.3,-2.5);           // iron ingot pile
      }
      
      // ===== WATER QUENCH BARREL =====
      put(g, new THREE.CylinderGeometry(0.55,0.65,1.1,12), ORC.iron, 0.8,-0.15,-2.5);         // barrel hoop rings
      put(g, new THREE.CylinderGeometry(0.52,0.52,0.95,12), new THREE.MeshStandardMaterial({color:'#2a4a6a', roughness:0.8}), 0.8,0.35,-2.5);  // water inside
      for (let i=0;i<3;i++) put(g, new THREE.TorusGeometry(0.56,0.08,5,12), ORC.iron, 0.8,0.0+i*0.4,-2.5, Math.PI/2);
      
      // ===== BRAZIER FOR SECONDARY FIRE =====
      brazier(g, -0.5, -2.8);
      ; g.userData.brazier=new THREE.Object3D(); g.userData.brazier.position.set(-0.5,2.05,-2.8); g.add(g.userData.brazier);
      
      // ===== BONE & SKULL DECORATION =====
      put(g, new THREE.SphereGeometry(0.38,10,8), ORC.bone, 0,5.0,-0.9);                       // skull atop chimney
      put(g, new THREE.SphereGeometry(0.32,8,6), ORC.bone, 1.9,6.2,-1.4);                      // skull on chimney
      put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, -2.85,4.3,3.2);                     // skull accent wall
      put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, 2.8,4.0,-0.5);
      put(g, new THREE.BoxGeometry(0.32,0.18,0.28), ORC.bone, 0,5.1,-0.4);                    // skull jaw
      
      // ===== BANNER & WAR FLAG =====
      orcBanner(g, owner, -0.2, 4.5);
      
      // ===== WALL-MOUNTED HIDE & IRON TRIM =====
      for (let i=0;i<6;i++){
        put(g, new THREE.BoxGeometry(0.25,0.4,0.08), ORC.hide, -2.9+i*1.0,2.4,-2.6, 0,0,0.1);
        put(g, new THREE.BoxGeometry(0.15,0.35,0.15), ORC.iron, -2.9+i*1.0,2.6,-2.65);         // iron studs
      }
      
      // ===== FURNACE SURROUND DETAIL =====
      put(g, new THREE.BoxGeometry(0.4,1.9,0.3), ORC.stone, -1.6,1.5,2.8);                    // left chimney wall
      put(g, new THREE.BoxGeometry(0.4,1.9,0.3), ORC.stone, 1.6,1.5,2.8);                     // right chimney wall
      put(g, new THREE.BoxGeometry(0.28,0.28,0.25), ORC.iron, -1.3,0.9,3.1);                  // corner bracket left
      put(g, new THREE.BoxGeometry(0.28,0.28,0.25), ORC.iron, 1.3,0.9,3.1);                   // corner bracket right
      
      // ===== FLOOR GRATES & WORK SURFACE =====
      for (let i=0;i<4;i++){
        put(g, new THREE.BoxGeometry(5.8,0.1,0.2), ORC.iron, 0,0.5+i*0.35,1.2+i*0.4);         // floor grilles
      }
      
      // ===== ROOF STRUCTURE =====
      for (const sx of [-1,1]){
        put(g, new THREE.BoxGeometry(7.2,0.45,5.8), ORC.hide, sx*2.6,5.8,0, 0,0, sx*-0.52);  // hide roof panels
        for (const z of [-1.8,0,1.8]) put(g, new THREE.BoxGeometry(6.8,0.14,0.14), ORC.woodLt, sx*2.6,6.1,z, 0,0, sx*-0.52);  // rafters
      }
      put(g, new THREE.BoxGeometry(0.6,0.65,5.9), ORC.woodLt, 0,7.65,0);                      // ridge beam
      
      // ===== DECORATIVE BONE STUDS ON RIDGE =====
      for (let i=0;i<5;i++){
        put(g, new THREE.SphereGeometry(0.2,8,6), ORC.bone, -2.0+i*1.0,7.85,0);
      }
      
      return shadowAll(g); }
    case 'tower': {
      const lvl=tlvl||1, segs=3+lvl;
      // DARK STONE BASE PLATFORM with iron strapping
      put(g, new THREE.CylinderGeometry(2.3,2.7,1.1,8), ORC.stoneDk, 0,0.55,0);
      put(g, new THREE.TorusGeometry(2.4,0.16,6,12), ORC.iron, 0,1.0,0, Math.PI/2);
      // Ring of bone-stake palisade around the base (3 large spikes)
      for (let i=0;i<3;i++){ const a=i/3*Math.PI*2+0.2;
        const sx = Math.cos(a)*2.6, sz = Math.sin(a)*2.6;
        put(g, new THREE.CylinderGeometry(0.12,0.18,2.8,5), ORC.bone, sx,1.4,sz);
        put(g, new THREE.SphereGeometry(0.42,8,6), ORC.bone, sx,2.8,sz);   // skull crown
        put(g, new THREE.BoxGeometry(0.26,0.2,0.24), ORC.bone, sx,2.45,sz+0.28);  // jaw
      }
      // CROOKED TIMBER STACK with banding, iron straps, and varied window placement
      for (let i=0;i<segs;i++){
        const ox=(i%2?1:-1)*0.26, yy=1.5+i*1.9;
        // main log beam
        put(g, new THREE.BoxGeometry(2.5,1.95,2.5), ORC.wood, ox,yy,0);
        // darker timber trim on top of each log
        put(g, new THREE.BoxGeometry(2.74,0.32,2.74), ORC.woodMd, ox,yy+1.0,0);
        // crossbeam connectors (darker wood pegs)
        for (const sz of [-1.25,1.25]) put(g, new THREE.BoxGeometry(0.28,0.24,0.24), ORC.woodMd, ox,yy+0.4,sz);
        // iron bands wrapping the log structure
        for (const a of [0.3, 0.7]) put(g, new THREE.TorusGeometry(1.45,0.08,5,16), ORC.iron, ox,yy+a*1.8,0, Math.PI/2);
        // alternating window placement with varied slit sizes
        if (i%2){ 
          for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.5,1.2,0.18), ORC.win, ox+sx*1.28,yy,1.28);
        } else {
          put(g, new THREE.BoxGeometry(0.6,0.9,0.18), ORC.win, ox,yy+0.3,-1.28);
        }
      }
      const topY = 1.5 + (segs-1)*1.9 + 1.4;
      // FULL-HEIGHT VERTICAL IRON STRAPS (4 sides)
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.22,topY-0.6,0.22), ORC.iron, sx*1.32,(topY)/2,1.27);
      for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.22,topY-0.6,0.22), ORC.iron, 1.32,(topY)/2,sz*1.27);
      // HIDE-BOUND ROOF PLATFORM with raised edges
      put(g, new THREE.BoxGeometry(3.5,0.5,3.5), ORC.hide, 0,topY,0);
      // hide rope trim around platform edge
      for (let i=0;i<8;i++){ const a=i/8*Math.PI*2;
        put(g, new THREE.BoxGeometry(0.12,0.22,0.12), ORC.hideDk, Math.cos(a)*1.75,topY+0.28,Math.sin(a)*1.75);
      }
      // PALISADE RING (6 sharpened stakes with varied heights)
      for (let i=0;i<6;i++){
        const a=i/6*Math.PI*2+0.5;
        const hh=2.0+((i*7)%3)*0.6, xx=Math.cos(a)*1.7, zz=Math.sin(a)*1.7;
        put(g, new THREE.CylinderGeometry(0.22,0.3,hh,6), ORC.woodLt, xx,topY+hh/2+0.1,zz);
        put(g, new THREE.ConeGeometry(0.32,0.8,6), ORC.woodMd, xx,topY+hh+0.3,zz);
      }
      // BONE CROWN: large skull sphere + horn bone tusks
      put(g, new THREE.SphereGeometry(0.78,10,8), ORC.bone, 0,topY+1.0,0);
      for (const sx of [-1,1]) put(g, new THREE.ConeGeometry(0.2,1.0,5), ORC.bone, sx*0.55,topY+1.5,0, 0,0, sx*0.7);
      // GLOWING EYES on skull crown (ember glow)
      for (const sx of [-0.28,0.28]) put(g, new THREE.SphereGeometry(0.12,6,6), ORC.win, sx,topY+1.2,0.3);
      // RAGGED BANNER on platform edge
      put(g, new THREE.CylinderGeometry(0.08,0.08,3.6,5), ORC.woodLt, -1.8,topY-0.3,0.25);
      put(g, new THREE.PlaneGeometry(1.15,2.0), facCloth(owner), -1.45,topY+0.9,0.25);
      for (const dx of [-0.3,0.32]) put(g, new THREE.PlaneGeometry(0.32,0.6), ORC.hide, -1.45+dx,topY-0.35,0.25);  // tatters
      // SIGNAL BRAZIER on platform (ember glow + iron stand)
      put(g, new THREE.CylinderGeometry(0.13,0.13,1.6,6), ORC.iron, 1.1,topY+0.8,0);
      put(g, new THREE.CylinderGeometry(0.5,0.28,0.55,8), ORC.iron, 1.1,topY+1.75,0);
      put(g, new THREE.SphereGeometry(0.4,8,6), MATS.ember, 1.1,topY+2.05,0);
      // IRON SPIKE CLUSTER at base of skull crown (menacing spikes)
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+0.3;
        put(g, new THREE.ConeGeometry(0.13,0.7,4), ORC.iron, Math.cos(a)*0.5,topY+0.2,Math.sin(a)*0.5);
      }
      // HIDE ROPE DIAGONAL BRACING (adds rough, lashed appearance)
      for (let i=0;i<2;i++){ const z_off = (i===0 ? -0.8 : 0.8);
        put(g, new THREE.CylinderGeometry(0.05,0.05,topY*0.8,5), ORC.hideDk, -1.1,topY*0.5,z_off, 0.4,0,0);
        put(g, new THREE.CylinderGeometry(0.05,0.05,topY*0.8,5), ORC.hideDk, 1.1,topY*0.5,z_off, -0.4,0,0);
      }
      // BRANCH EMITTER (cannon/tesla/flame/beacon at top)
      emitter(g, branch, 0, topY+0.7, 0.9);
      // LEVEL GEMS (colored floating gems by branch type)
      levelGems(g, branch, lvl, topY+2.4, 1.7);
      return shadowAll(g); }
    case 'spire': {                                                                               // orc bone-totem caster spire: dark stacked timber + bone skulls + ritual fire
      // ===== FOUNDATION & BASE RING =====
      put(g, new THREE.CylinderGeometry(1.7,1.9,0.9,8), ORC.stoneDk, 0,0.45,0);
      put(g, new THREE.CylinderGeometry(1.65,1.65,0.15,8), ORC.bone, 0,0.88,0);                                // bone lip
      for (let i=0;i<8;i++){ const a=i/8*Math.PI*2; put(g, new THREE.BoxGeometry(0.18,0.28,0.1), ORC.iron, Math.cos(a)*1.8,0.6,Math.sin(a)*1.8, 0, a, 0); } // iron spikes

      // ===== LAYERED TIMBER TOWER (4 stacked sections, tapered + banded) =====
      for (let i=0;i<4;i++){
        const r0=0.9-i*0.12, r1=0.88-i*0.12, h=2.1, y0=1.4+i*2.0;
        // main hexagonal timber core
        put(g, new THREE.CylinderGeometry(r0,r1,h,6), ORC.wood, 0,y0,0);
        
        // horizontal timber banding (light wood accent)
        for (let j=0;j<3;j++) put(g, new THREE.TorusGeometry((r0+r1)/2,0.08,5,10), ORC.woodLt, 0,y0-h/3+j*h/3,0, Math.PI/2);
        
        // carved ritual marks (dark recessed)
        for (let j=0;j<6;j++){ const a=j/6*Math.PI*2; put(g, new THREE.BoxGeometry(0.08,0.25,0.04), ORC.stoneDk, Math.cos(a)*(r0+0.05),y0+0.4,Math.sin(a)*(r0+0.05), 0, a, 0); }
        
        // bone ring cap
        put(g, new THREE.CylinderGeometry(r0+0.08,r0+0.08,0.38,6), i%2?ORC.paint:ORC.bone, 0,y0+h/2+0.2,0);
        
        // hide wrapping (ritual bindings)
        for (let j=0;j<3;j++) put(g, new THREE.TorusGeometry((r0+r1)/2+0.04,0.045,5,8), ORC.hide, 0,y0-h/3+j*h/3+0.1,0, Math.PI/2);
      }

      // ===== BONE ARCH CORRIDORS (side ritualistic gateways) =====
      for (const sx of [-1,1]){
        put(g, new THREE.TorusGeometry(1.35,0.14,6,14,Math.PI), ORC.bone, sx*1.5,5.2,0, 0, sx>0?0:Math.PI, Math.PI/2);
        // side skull ornaments on arches
        put(g, new THREE.SphereGeometry(0.32,8,6), ORC.bone, sx*1.5,5.6,0.2);
        put(g, new THREE.BoxGeometry(0.2,0.12,0.15), ORC.bone, sx*1.5,5.35,0.35);
      }

      // ===== RITUAL SKULL IDOL (crown of spire) =====
      const mainSkull=put(g, new THREE.SphereGeometry(1.0,11,9), ORC.bone, 0,9.8,0);
      put(g, new THREE.BoxGeometry(0.48,0.3,0.45), ORC.bone, 0,9.45,0.4);                         // jaw
      for (const sx of [-1,1]) put(g, new THREE.ConeGeometry(0.2,1.0,5), ORC.bone, sx*0.5,10.3,0, 0,0, sx*0.75);  // tusks
      for (const sx of [-1,1]) put(g, new THREE.SphereGeometry(0.12,7,6), ORC.win, sx*0.24,9.62,0.55);  // glowing ritual eyes

      // ===== SKULL TOTEM SPIKES (side bone totems at mid-height) =====
      orcTotemD(g, 2.2, 0.8, 4.5);
      orcTotemD(g, -2.2, 0.8, 4.5);
      orcTotemD(g, 0, -2.3, 4.5);

      // ===== RITUAL FIRE BRAZIERS (3 around base for dark ceremony) =====
      brazier(g, 2.5, 0);
      brazier(g, -1.3, 2.1);
      brazier(g, -1.3, -2.1);

      // ===== FLOATING BONE ORBS (ritual focus satellites) =====
      for (let i=0;i<3;i++){ const a=i/3*Math.PI*2; const orb=put(g, new THREE.SphereGeometry(0.28,9,7), ORC.bone, Math.cos(a)*2.2,6.5+i*0.5,Math.sin(a)*2.2); orb.castShadow=false; }

      // ===== FACTION WAR BANNERS (cloth-colored, top poles) =====
      orcBanner(g, owner, 1.4, 8.5);
      orcBanner(g, owner, -1.4, 8.5);

      // ===== CENTRAL EMERALD TOTEM (arcane aura, spinning) =====
      const cry=put(g, new THREE.OctahedronGeometry(1.05,0), new THREE.MeshStandardMaterial({color:'#2d8a3d',emissive:'#1a5a2a',emissiveIntensity:2.8,roughness:.15,metalness:.3}), 0,11.4,0);
      cry.castShadow=false;
      g.userData.spin=cry;
      g.userData.glow=new THREE.Object3D();
      g.userData.glow.position.set(0,11.4,0);
      g.add(g.userData.glow);

      // ===== TOWER BRANCH EMITTER (cannon/tesla/flame/beacon) =====
      
      

      return shadowAll(g);
    }
    case 'wall': {
      put(g, new THREE.BoxGeometry(7.6,1.4,2.2), ORC.stoneDk, 0,0.7,0);                              // earth berm
      for (let i=-1;i<=1;i++){ put(g, new THREE.CylinderGeometry(0.55,0.68,7,6), ORC.wood, i*2.4,3.5,0);
        put(g, new THREE.ConeGeometry(0.66,1.5,6), ORC.woodLt, i*2.4,7.5,0); }
      put(g, new THREE.BoxGeometry(7.4,0.5,0.5), ORC.iron, 0,5.0,0.7);                               // iron-bound rail
      for (const x of [-1.2,1.2]) put(g, new THREE.SphereGeometry(0.32,8,6), ORC.bone, x,6.6,0.5);
      return shadowAll(g); }
    case 'gate': {
      for (const sx of [-1,1]){ orcTotemD(g, sx*3.3, 0, 6.5); }
      put(g, new THREE.BoxGeometry(5.4,5,1.1), ORC.wood, 0,2.6,0);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.4,5,1.2), ORC.iron, sx*1.6,2.6,0);     // iron bands
      put(g, new THREE.BoxGeometry(5.4,0.6,1.2), ORC.iron, 0,4.7,0);
      for (let i=0;i<6;i++) put(g, new THREE.SphereGeometry(0.12,6,6), ORC.iron, -2+i*0.8,2.6,0.6);
      return shadowAll(g); }
  }
  return null;
}

// ---- ELF detail helpers ----
function flutedTower(g, x, z, rTop, rBot, h){
  put(g, new THREE.CylinderGeometry(rTop,rBot,h,16), ELF.ivory, x,h/2,z);
  const ribs = 10; for (let i=0;i<ribs;i++){ const a=i/ribs*Math.PI*2; put(g, new THREE.BoxGeometry(0.13,h,0.26), ELF.ivoryMd, x+Math.cos(a)*(rBot*0.95),h/2,z+Math.sin(a)*(rBot*0.95), 0,a,0); }  // flutes
  for (const yy of [h*0.18,h*0.55,h*0.92]) put(g, new THREE.TorusGeometry(rBot*0.96,0.12,8,22), ELF.gold, x,yy,z, Math.PI/2);   // gold bands
}
function leafRoof(g, x, z, r, y){
  put(g, new THREE.ConeGeometry(r*1.18,r*0.85,16), ELF.leafDk, x,y,z);
  put(g, new THREE.ConeGeometry(r*0.85,r*0.85,16), ELF.leaf, x,y+r*0.55,z);
  put(g, new THREE.ConeGeometry(r*0.5,r*0.75,14), ELF.leaf, x,y+r*1.05,z);
  put(g, new THREE.CylinderGeometry(0.07,0.22,r*0.9,6), ELF.gold, x,y+r*1.55,z);   // gold finial
}
function archWin(g, x, y, z, ry){
  put(g, new THREE.BoxGeometry(0.65,1.4,0.25), ELF.win, x,y,z, 0,ry,0);
  put(g, new THREE.CylinderGeometry(0.33,0.33,0.25,8,1,false,0,Math.PI), ELF.win, x,y+0.7,z, Math.PI/2, ry+Math.PI/2, 0);   // arched top
}
function elfMinaret(g, x, z, h){
  put(g, new THREE.CylinderGeometry(0.5,0.8,h,12), ELF.ivory, x,h/2,z);
  put(g, new THREE.TorusGeometry(0.6,0.08,6,16), ELF.gold, x,h*0.6,z, Math.PI/2);
  leafRoof(g, x, z, 1.0, h);
  const c=put(g, new THREE.OctahedronGeometry(0.4,0), ELF.crystal, x,h+2.0,z); c.castShadow=false;
}

export function makeElfBuilding(type, owner, branch, tlvl){
  const g = new THREE.Group();
  switch (type){
    case 'keep': {
      // ===== BASE PLATFORM & FOUNDATION (water moat ring) =====
      // main stepped foundation base
      put(g, new THREE.CylinderGeometry(4.8,5.2,0.8,24), ELF.ivoryDk, 0,0.4,0);
      put(g, new THREE.CylinderGeometry(4.4,4.6,0.6,24), ELF.ivory, 0,1.0,0);
      // subtle gold moat border ring
      put(g, new THREE.TorusGeometry(4.95,0.15,10,32), ELF.gold, 0,1.5,0, Math.PI/2);
      // water lily pads (glowing circles) on the moat
      for (let i=0;i<6;i++){ const a=i/6*Math.PI*2; const lily=put(g, new THREE.CircleGeometry(0.35,8), new THREE.MeshStandardMaterial({ color:'#3c8a5c', emissive:'#2ade6f', emissiveIntensity:0.9, side:THREE.DoubleSide }), Math.cos(a)*4.0,0.05,Math.sin(a)*4.0); lily.rotation.x=-Math.PI/2; lily.castShadow=false; }
      
      // ===== MAIN TOWER BODY (three tiers) =====
      // tier 1: wide base (fluted ivory tower)
      flutedTower(g, 0,0, 2.2,3.0, 2.8);
      
      // tier 2: taller middle section (more refined, narrower)
      flutedTower(g, 0,0, 1.9,2.6, 3.8);
      put(g, new THREE.TorusGeometry(2.7,0.1,8,24), ELF.gold, 0,2.9,0, Math.PI/2);  // gold belt between tiers
      
      // tier 3: upper keep with vertical ribs and filigree trim
      put(g, new THREE.CylinderGeometry(1.8,2.1,4.2,16), ELF.ivoryMd, 0,7.0,0);
      for (let i=0;i<12;i++){ const a=i/12*Math.PI*2; put(g, new THREE.BoxGeometry(0.08,4.2,0.18), ELF.gold, Math.cos(a)*2.0,7.0,Math.sin(a)*2.0, 0,a,0); }  // vertical gold ribs
      put(g, new THREE.TorusGeometry(2.15,0.1,8,28), ELF.gold, 0,5.1,0, Math.PI/2);   // mid-tower gold band
      put(g, new THREE.TorusGeometry(2.15,0.1,8,28), ELF.gold, 0,9.1,0, Math.PI/2);   // upper gold band
      
      // ===== ARCHED LEAF WINDOWS (4 cardinal directions) =====
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; archWin(g, Math.cos(a)*2.5,6.5,Math.sin(a)*2.5, a); }  // mid-tower arches
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; put(g, new THREE.BoxGeometry(0.5,1.1,0.22), ELF.win, Math.cos(a)*1.7,9.2,Math.sin(a)*1.7, 0,a,0); }  // upper slit windows
      
      // ===== CENTRAL CRYSTAL SPIRE (the focal point) =====
      // spire shaft — tall, slender, with spiral ribs
      put(g, new THREE.CylinderGeometry(0.8,1.0,6.0,12), ELF.ivory, 0,10.2,0);
      for (let i=0;i<16;i++){ const a=i/16*Math.PI*2+i*0.08; put(g, new THREE.BoxGeometry(0.06,6.0,0.12), ELF.gold, Math.cos(a)*0.95,10.2,Math.sin(a)*0.95, 0,a,0); }  // spiral filigree
      const cry=put(g, new THREE.OctahedronGeometry(1.1,0), ELF.crystal, 0,17.8,0);
      cry.castShadow=false;
      g.userData.spin=cry;  // spinning crystal crown
      
      // ===== SPIRE GLOW + LIGHT =====
      g.userData.glow=new THREE.Object3D();
      g.userData.glow.position.y=16;
      g.add(g.userData.glow);
      
      // ===== SURROUNDING FOUR CORNER MINARETS =====
      for (const a of [Math.PI*0.25,Math.PI*0.75,Math.PI*1.25,Math.PI*1.75]) elfMinaret(g, Math.cos(a)*4.5, Math.sin(a)*4.5, 7.0);
      
      // ===== HANGING CRYSTAL ORBS (floating above corners) =====
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+0.15; const orb=put(g, new THREE.SphereGeometry(0.25,10,8), ELF.crystal, Math.cos(a)*3.8,8.5+i*0.3,Math.sin(a)*3.8); orb.castShadow=false; }
      
      // ===== ARCHED MAIN ENTRANCE =====
      // carved arch doorway with golden trim
      put(g, new THREE.BoxGeometry(1.8,2.8,0.4), ELF.win, 0,2.2,3.0);  // glowing doorway
      put(g, new THREE.CylinderGeometry(0.95,0.95,0.4,12,1,false,0,Math.PI), ELF.gold, 0,3.8,3.0, Math.PI/2, Math.PI/2,0);  // arch cap
      // door frame (two ivory pillars + gold lintel)
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.28,3.0,0.32), ELF.ivoryMd, sx*1.05,2.1,2.95);
      put(g, new THREE.BoxGeometry(2.2,0.2,0.32), ELF.gold, 0,4.0,2.95);  // lintel
      
      // ===== BANNERS & PENNANTS (faction colours) =====
      // four large gold-pole pennants at minaret corners
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+Math.PI/4; put(g, new THREE.PlaneGeometry(0.6,1.6), ELF.gold, Math.cos(a)*4.5,5.2,Math.sin(a)*4.5, 0,a+Math.PI/2,0); }
      // central banner on entrance pole
      put(g, new THREE.PlaneGeometry(0.95,2.3), facCloth(owner), 1.9,4.2,2.7);
      
      // ===== GLOWING RUNE RINGS (magic circles) =====
      put(g, new THREE.TorusGeometry(3.95,0.08,8,48), ELF.crystal, 0,1.5,0, Math.PI/2);  // base ring (glowing)
      put(g, new THREE.TorusGeometry(3.1,0.07,6,36), ELF.gold, 0,4.2,0, Math.PI/2);      // mid-level ring
      
      // ===== VINE & LEAF DETAILS (organic motifs) =====
      // draped ivy vines (torus segments twisted)
      for (const sx of [-1,1]){ put(g, new THREE.TorusGeometry(0.25,0.04,4,12), ELF.leaf, sx*3.8,3.0,1.5, Math.PI/2, Math.PI/2, 0); }
      // small golden leaf ornaments scattered on the tower
      for (let i=0;i<6;i++){ const a=i/6*Math.PI*2; const leaf=put(g, new THREE.ConeGeometry(0.15,0.25,6), ELF.gold, Math.cos(a)*2.5,5.5+Math.sin(a)*0.3,Math.sin(a)*2.5, a*0.4,a,0); leaf.scale.set(0.8,1.2,0.8); }
      
      // ===== DETAILED ROOF STRUCTURES =====
      // layered leaf-style roof cap over entrance
      put(g, new THREE.ConeGeometry(2.0,0.9,16), ELF.leafDk, 0,9.5,0);
      put(g, new THREE.ConeGeometry(1.4,0.85,14), ELF.leaf, 0,10.1,0);
      put(g, new THREE.CylinderGeometry(0.05,0.18,0.6,5), ELF.gold, 0,10.6,0);  // top finial
      
      // ===== WATER FEATURE (decorative pool reflection) =====
      // small glowing water surface elements around the base
      for (let i=0;i<3;i++){ const r=3.2+i*0.5; put(g, new THREE.CircleGeometry(0.22,8), new THREE.MeshStandardMaterial({ color:'#a8d8ff', emissive:'#4abfff', emissiveIntensity:1.5, side:THREE.DoubleSide }), 0,0.08,r).rotation.x=-Math.PI/2; }
      
      return shadowAll(g); }
    case 'barracks': {
      // stepped platform foundation
      put(g, new THREE.CylinderGeometry(5.6,6.0,0.7,20), ELF.ivoryDk, 0,0.35,0);
      put(g, new THREE.CylinderGeometry(5.2,5.8,0.35,20), ELF.ivory, 0,0.85,0);
      put(g, new THREE.TorusGeometry(5.4,0.14,8,32), ELF.gold, 0,1.2,0, Math.PI/2);
      
      // 8 tall slender colonnade pillars (fluted ivory with gold trim)
      for (let i=0;i<8;i++){ const a=i/8*Math.PI*2;
        const cx=Math.cos(a)*3.8, cz=Math.sin(a)*3.8;
        put(g, new THREE.CylinderGeometry(0.28,0.36,6.2,12), ELF.ivory, cx,3.1,cz);
        // flute details on pillars
        for (let k=0;k<5;k++) put(g, new THREE.BoxGeometry(0.08,6.2,0.18), ELF.ivoryMd, cx+Math.cos(a+k*1.256)*0.25,3.1,cz+Math.sin(a+k*1.256)*0.25, 0,a,0);
        // gold capital + base rings
        put(g, new THREE.TorusGeometry(0.38,0.08,6,14), ELF.gold, cx,5.9,cz, Math.PI/2);
        put(g, new THREE.TorusGeometry(0.38,0.08,6,14), ELF.gold, cx,0.95,cz, Math.PI/2);
        put(g, new THREE.ConeGeometry(0.42,0.35,8), ELF.gold, cx,6.15,cz);  // leaf-shaped capital
      }
      
      // leaf-arch canopy roof with layered cones
      leafRoof(g, 0,0, 4.8, 6.5);
      
      // central raised dais platform
      put(g, new THREE.CylinderGeometry(1.9,2.2,0.5,16), ELF.ivory, 0,1.15,0);
      put(g, new THREE.TorusGeometry(2.1,0.1,8,24), ELF.gold, 0,1.35,0, Math.PI/2);
      for (let i=0;i<8;i++){ const a=i/8*Math.PI*2; 
        const d=put(g, new THREE.SphereGeometry(0.2,8,6), ELF.crystal, Math.cos(a)*2.4,4.8,Math.sin(a)*2.4); 
        d.castShadow=false;  // floating crystal sconces
      }
      
      // reflecting pool with lily elements (water feature front-left)
      put(g, new THREE.CylinderGeometry(1.6,1.6,0.15,18), new THREE.MeshStandardMaterial({color:'#9ff5e8',emissive:'#4fc0a8',emissiveIntensity:.7,transparent:true,opacity:.6,roughness:.05,metalness:.15}), -2.2,0.5,2.5);
      for (let i=0;i<5;i++){ const a=i/5*6.28;
        const fl=put(g, new THREE.ConeGeometry(0.22,0.6,6), ELF.crystal, -2.2+Math.cos(a)*0.9,1.0,2.5+Math.sin(a)*0.9);
        fl.castShadow=false;
      }
      
      // glaive & spear racks (left side near entrance)
      for (let rx=0;rx<2;rx++){ const xx=-3.2+rx*1.4;
        put(g, new THREE.CylinderGeometry(0.1,0.1,2.8,6), ELF.wood, xx-0.4,1.4,2.6);  // vertical rack pole
        put(g, new THREE.CylinderGeometry(0.08,0.08,1.8,5), ELF.wood, xx+0.5,1.4,2.6);
        for (let k=0;k<3;k++){ 
          put(g, new THREE.BoxGeometry(0.12,2.2,0.08), ELF.gold, xx-0.4,0.8+k*0.8,2.6, 0,0.3, 0);  // glaive blade
          put(g, new THREE.BoxGeometry(0.08,2.4,0.06), ELF.gold, xx+0.5,0.6+k*0.85,2.6, 0,-0.25, 0);  // spear
        }
      }
      
      // bow & arrow practice stand (right side)
      put(g, new THREE.CylinderGeometry(0.12,0.15,3.0,6), ELF.wood, 3.0,1.5,2.4);
      put(g, new THREE.TorusGeometry(0.9,0.08,6,14), ELF.gold, 3.0,2.8,2.4, 0,0,Math.PI/2);  // bow ring
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2;
        const arr=put(g, new THREE.CylinderGeometry(0.03,0.03,1.6,4), ELF.wood, 3.0+Math.cos(a)*0.5,2.1,2.4+Math.sin(a)*0.5, Math.PI/2.5, a, 0);
      }
      
      // training target (center-back) with vine-wrapped post
      put(g, new THREE.CylinderGeometry(0.6,0.7,3.2,10), ELF.wood, 0.3,-0.8,-2.5);
      for (let b=0;b<6;b++){ const aa=b/6*Math.PI*2;
        put(g, new THREE.TorusGeometry(0.65,0.06,5,10), ELF.leaf, 0.3,0.2+b*0.4,-2.5, Math.PI/2, aa*0.3, 0);  // vines
      }
      put(g, new THREE.CylinderGeometry(0.65,0.65,0.4,16), ELF.ivory, 0.3,3.2,-2.5);  // target face
      for (let t=0;t<3;t++){ 
        const tr=put(g, new THREE.SphereGeometry(0.18,8,6), ELF.crystal, 0.3-0.4+t*0.4,3.2,-2.5);
        tr.castShadow=false;
      }
      
      // golden leaf banner frames (left archway entry)
      for (let i=0;i<4;i++){
        put(g, new THREE.PlaneGeometry(0.55,1.2), ELF.gold, -1.3+i*0.6,4.0,3.2, 0,0.15,0);  // hanging leaves
      }
      
      // eastern & western decorative pillars with vine elements
      for (const sx of [-1,1]){
        put(g, new THREE.CylinderGeometry(0.35,0.42,5.5,10), ELF.ivory, sx*4.8,2.8,0);
        for (let v=0;v<4;v++){
          put(g, new THREE.TorusGeometry(0.4,0.05,5,9), ELF.leaf, sx*4.8,1.2+v*1.1,0, Math.PI/2);  // vine wrap
        }
        put(g, new THREE.TorusGeometry(0.45,0.1,6,14), ELF.gold, sx*4.8,5.8,0, Math.PI/2);
      }
      
      // archway over entrance (front +z)
      put(g, new THREE.BoxGeometry(2.4,0.35,0.3), ELF.ivory, 0,3.5,3.8);  // arch springer
      put(g, new THREE.CylinderGeometry(0.55,0.55,0.3,8,1,false,0,Math.PI), ELF.gold, 0,4.1,3.8, Math.PI/2, Math.PI/2, 0);  // arch crown
      put(g, new THREE.BoxGeometry(2.8,0.28,0.32), ELF.ivoryMd, 0,2.9,3.75);  // lintel
      
      // entrance doors with leaf motif
      put(g, new THREE.BoxGeometry(1.2,2.2,0.2), ELF.wood, -0.65,1.8,3.9);
      put(g, new THREE.BoxGeometry(1.2,2.2,0.2), ELF.wood, 0.65,1.8,3.9);
      for (let d=0;d<2;d++){ for (let e=0;e<3;e++){
        const dl=put(g, new THREE.ConeGeometry(0.15,0.4,5), ELF.gold, -0.65+d*1.3,-0.4+e*0.9,4.0);  // leaf details
      }}
      
      // wall decoration: carved leaf motifs along perimeter
      for (let i=0;i<12;i++){ const a=i/12*Math.PI*2;
        const wx=Math.cos(a)*5.0, wz=Math.sin(a)*5.0;
        if (Math.abs(Math.sin(a))>0.3) {  // along front/back
          put(g, new THREE.PlaneGeometry(0.6,0.8), ELF.gold, wx,2.2,wz, 0,a,0);  // leaf plaques
        }
      }
      
      // golden ribbon trim (meridian lines on platforms)
      for (let i=0;i<16;i++){ const a=i/16*Math.PI*2;
        put(g, new THREE.BoxGeometry(5.8,0.04,0.08), ELF.gold, Math.cos(a)*0.2,1.05,Math.sin(a)*0.2, 0, a, 0);
      }
      
      // overhead crystalline luminaries (4 corner sconces floating high)
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2;
        const ox=Math.cos(a)*4.2, oz=Math.sin(a)*4.2;
        for (let k=0;k<2;k++){
          const lm=put(g, new THREE.OctahedronGeometry(0.25,0), ELF.crystal, ox,5.0+k*1.2,oz);
          lm.castShadow=false;
        }
      }
      
      // side planting boxes with golden trim (water/garden accents)
      for (const sz of [-1,1]){
        put(g, new THREE.BoxGeometry(2.2,0.5,1.0), ELF.ivory, 2.8,0.55,sz*3.2, 0,0.3,0);
        put(g, new THREE.BoxGeometry(2.2,0.08,1.0), ELF.gold, 2.8,1.0,sz*3.2, 0,0.3,0);  // gold rim
        for (let p=0;p<3;p++){
          const pl=put(g, new THREE.ConeGeometry(0.2,0.5,6), ELF.leaf, 2.2+p*0.6,1.2,sz*3.2);
        }
      }
      
      // glow lighting
      g.userData.glow=new THREE.Object3D();
      g.userData.glow.position.set(0,4.5,0);
      g.add(g.userData.glow);
      
      // faction banner on main arch
      put(g, new THREE.PlaneGeometry(1.1,2.0), facCloth(owner), 2.0,4.2,2.8);
      
      return shadowAll(g); }
    case 'farm': {
      // Central ivory base platform
      put(g, new THREE.CylinderGeometry(3.8,3.8,0.4,18), ELF.ivoryDk, 0,0.2,0);
      put(g, new THREE.CylinderGeometry(3.6,3.6,0.2,18), ELF.ivory, 0,0.4,0);
      // Foundation rim (carved stone detail)
      for (let i=0;i<12;i++){ const a=i/12*6.28; put(g, new THREE.BoxGeometry(0.5,0.3,0.24), ELF.ivoryMd, Math.cos(a)*3.7,0.15,Math.sin(a)*3.7, 0,a,0); }
      
      // Central well tower (carved ivory)
      put(g, new THREE.CylinderGeometry(0.75,0.85,4.2,10), ELF.ivory, 0,2.1,0);
      put(g, new THREE.CylinderGeometry(0.7,0.7,3.8,10), new THREE.MeshStandardMaterial({color:'#c0dace',roughness:.9}), 0,2.1,0);  // inner stone well
      for (let i=0;i<4;i++){ put(g, new THREE.TorusGeometry(0.68,0.05,5,12), ELF.gold, 0,1.2+i*1.0,0, Math.PI/2); }  // carved rings
      put(g, new THREE.SphereGeometry(0.55,10,8), ELF.gold, 0,4.5,0);  // well cap ornament
      put(g, new THREE.CylinderGeometry(0.08,0.08,2.5,4), ELF.gold, 0,3.3,0);  // rope pulley
      
      // Glowing water features inside well
      const well_water = put(g, new THREE.CylinderGeometry(0.62,0.62,0.15,12), new THREE.MeshStandardMaterial({color:'#8ee5d6',emissive:'#3fc0a0',emissiveIntensity:.8,transparent:true,opacity:.7,roughness:.1,metalness:.2}), 0,0.5,0);
      well_water.castShadow=false;
      
      // Water channel (lily-pond feature) running N-S through garden
      put(g, new THREE.BoxGeometry(0.8,0.15,6.0), new THREE.MeshStandardMaterial({color:'#9ae4d6',emissive:'#4fd0b0',emissiveIntensity:.6,transparent:true,opacity:.6,roughness:.08,metalness:.1}), 0,0.35,0);
      // lily pads along channel
      for (let i=-2;i<=2;i++){ const lp=put(g, new THREE.CylinderGeometry(0.35,0.38,0.08,10), ELF.leaf, 0,0.5,i*1.4); lp.castShadow=false; }
      // water lily flowers
      for (let i=-2;i<=2;i++){ const fl=put(g, new THREE.ConeGeometry(0.22,0.35,8), ELF.crystal, 0.25,0.65,i*1.4); fl.castShadow=false;
        const fl2=put(g, new THREE.ConeGeometry(0.22,0.35,8), ELF.crystal, -0.25,0.65,i*1.4); fl2.castShadow=false; }
      
      // Four golden-leaf trees at corners (stacked cones with spiraling leaves)
      for (const [tx,tz] of [[-2.5,-2.5],[2.5,-2.5],[-2.5,2.5],[2.5,2.5]]){
        // Tree trunk
        put(g, new THREE.CylinderGeometry(0.5,0.6,5.2,8), ELF.wood, tx,2.6,tz);
        // Foliage layers
        put(g, new THREE.ConeGeometry(2.8,2.4,12), ELF.leaf, tx,5.0,tz);
        put(g, new THREE.ConeGeometry(2.0,2.2,12), ELF.leafDk, tx,6.2,tz);
        put(g, new THREE.ConeGeometry(1.4,1.8,10), ELF.leaf, tx,7.1,tz);
        // Golden leaves spiraling around trunk
        for (let i=0;i<6;i++){ const a=i/6*6.28+tz*0.3; const lf=put(g, new THREE.BoxGeometry(0.35,0.08,0.18), ELF.gold, tx+Math.cos(a)*0.7,3.5+i*0.6,tz+Math.sin(a)*0.7, 0,a,Math.PI/2.5); }
        // Glowing fruit orbs
        for (let i=0;i<5;i++){ const a=i/5*6.28; const fruit=put(g, new THREE.OctahedronGeometry(0.3,0), ELF.crystal, tx+Math.cos(a)*1.6,5.2,tz+Math.sin(a)*1.6); fruit.castShadow=false; }
      }
      
      // Glowing crop beds (elevated planters with crystal-infused soil)
      for (const [cx,cz] of [[0,-1.5],[0,1.5],[-1.3,0],[1.3,0]]){
        put(g, new THREE.BoxGeometry(1.8,0.5,1.8), ELF.ivoryMd, cx,0.25,cz);
        // Soil glow
        const soil=put(g, new THREE.BoxGeometry(1.6,0.3,1.6), new THREE.MeshStandardMaterial({color:'#5a7a48',emissive:'#2fa050',emissiveIntensity:.3,roughness:.95}), cx,0.5,cz);
        soil.castShadow=false;
        // Growing sprouts (crystal spires)
        for (let i=0;i<4;i++){ const a=i/4*6.28; const h=0.6+Math.random()*0.4; const sp=put(g, new THREE.ConeGeometry(0.12,h,6), ELF.crystal, cx+Math.cos(a)*0.5,0.8+h/2,cz+Math.sin(a)*0.5); sp.castShadow=false; }
        // Ivory rim boards
        for (const bx of [-0.9,0.9]) put(g, new THREE.BoxGeometry(0.12,0.5,1.8), ELF.ivory, cx+bx,0.25,cz);
        for (const bz of [-0.9,0.9]) put(g, new THREE.BoxGeometry(1.8,0.5,0.12), ELF.ivory, cx,0.25,cz+bz);
      }
      
      // Leaf-arch pergola (organic structural arches)
      for (let i=0;i<6;i++){ const a=i/6*6.28;
        const x=Math.cos(a)*2.0, z=Math.sin(a)*2.0;
        // Arch support columns
        put(g, new THREE.CylinderGeometry(0.18,0.22,3.0,6), ELF.wood, x,1.5,z);
        // Curved foliage arch cap
        const arch=put(g, new THREE.SphereGeometry(0.9,8,5), ELF.leaf, x,3.5,z, 0,a+Math.PI/2,0);
        // Spiral vines wrapping column
        for (let v=0;v<3;v++){ const va=a+v*6.28/3; const vx=x+Math.cos(va)*0.25, vz=z+Math.sin(va)*0.25; put(g, new THREE.TorusGeometry(0.2,0.04,4,8), ELF.leafDk, vx,1.0+v*0.9,vz, Math.PI/2,va*0.5,0); }
      }
      
      // Decorative golden leaf pendants hanging from center
      for (let i=0;i<8;i++){ const a=i/8*6.28; const lf=put(g, new THREE.BoxGeometry(0.4,0.1,0.2), ELF.gold, Math.cos(a)*1.0,5.0,Math.sin(a)*1.0, 0,a,Math.PI/3); lf.castShadow=false; }
      
      // Floating crystal orbs (ambient magic)
      for (let i=0;i<5;i++){ const a=i/5*6.28; const orb=put(g, new THREE.OctahedronGeometry(0.4,0), ELF.crystal, Math.cos(a)*2.2,6.5,Math.sin(a)*2.2); orb.castShadow=false; }
      
      // Ivy-covered fence segments at cardinal points
      for (const [fx,fz] of [[0,-3.5],[0,3.5],[-3.5,0],[3.5,0]]){
        for (let s=0;s<3;s++){ const so=s-1; put(g, new THREE.BoxGeometry(0.12,1.8,0.8), ELF.wood, fx+so*0.9,0.9,fz); }
        // Ivy vines
        for (let v=0;v<4;v++){ const vx=fx+(v-1.5)*0.9; put(g, new THREE.TorusGeometry(0.3,0.06,4,10), ELF.leaf, vx,1.2,fz, Math.PI/2); }
      }
      
      // Entrance gateway arch (double-leaf frame at +z)
      put(g, new THREE.BoxGeometry(0.2,3.2,0.2), ELF.wood, -0.95,1.6,4.1);
      put(g, new THREE.BoxGeometry(0.2,3.2,0.2), ELF.wood, 0.95,1.6,4.1);
      const garch=put(g, new THREE.SphereGeometry(1.2,10,6), ELF.leaf, 0,3.8,4.1, 0,0,0);
      // Glowing entrance sigil
      const sigil=put(g, new THREE.OctahedronGeometry(0.5,0), ELF.crystal, 0,2.5,4.3);
      sigil.castShadow=false;
      
      // Faction banner/pennant at roof peak
      banner(g, 0,6.5,facCloth(owner));
      
      // Central glow light (soft green aura for living garden)
      g.userData.glow=new THREE.Object3D(); g.userData.glow.position.set(0,5.0,0); g.add(g.userData.glow);
      
      return shadowAll(g);
    }
    case 'forge': {
      // ALCHEMY PAVILION: ivory+gold pavilion w/ central FLOATING crystal on gold cradle + orbiting shards + glowing rune tables + vine canopy
      // Base platform
      put(g, new THREE.CylinderGeometry(4.2, 4.5, 0.6, 12), ELF.ivoryDk, 0, 0.3, 0);
      put(g, new THREE.TorusGeometry(4.3, 0.15, 8, 24), ELF.gold, 0, 0.6, 0);
      
      // Outer arcade of slender columns (12 pillars around)
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 6.28;
        const r = 3.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // Column shaft
        put(g, new THREE.CylinderGeometry(0.18, 0.22, 3.8, 8), ELF.ivory, x, 1.9, z);
        // Capital (leaf motif)
        put(g, new THREE.ConeGeometry(0.35, 0.4, 6), ELF.gold, x, 3.85, z);
        // Thin arch stone connecting
        put(g, new THREE.BoxGeometry(0.08, 0.12, 0.5), ELF.ivoryMd, x, 3.9, z + 0.26);
      }
      
      // Ringed archway detail (horizontal torus bands)
      for (const yy of [1.2, 2.1, 3.0]) {
        put(g, new THREE.TorusGeometry(3.65, 0.1, 8, 32), ELF.ivoryMd, 0, yy, 0, Math.PI/2);
      }
      
      // Inner wall - 8-sided ethereal chamber
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * 6.28;
        const r = 2.6;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // Wall panel
        put(g, new THREE.BoxGeometry(0.15, 2.4, 0.9), ELF.ivory, x, 1.5, z, 0, a, 0);
        // Gold trim frame
        put(g, new THREE.BoxGeometry(0.06, 2.5, 0.15), ELF.gold, x, 1.5, z, 0, a, 0);
      }
      
      // Leaf-arch glowing windows (4 cardinal + 4 intercardinal)
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * 6.28;
        const r = 2.65;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // Leaf-shaped arch frame (box + cone peak)
        put(g, new THREE.BoxGeometry(0.6, 1.2, 0.12), ELF.gold, x, 1.8, z, 0, a, 0);
        put(g, new THREE.ConeGeometry(0.32, 0.5, 6), ELF.gold, x + Math.cos(a+Math.PI/2)*0.35, 2.35, z + Math.sin(a+Math.PI/2)*0.35, 0, a, 0);
        // Glowing window pane (leaf green + aqua glow)
        put(g, new THREE.BoxGeometry(0.5, 0.95, 0.15), ELF.win, x, 1.8, z, 0, a, 0);
      }
      
      // Gold cradle for the central crystal (rotating support)
      put(g, new THREE.TorusGeometry(1.2, 0.12, 8, 24), ELF.gold, 0, 2.8, 0, Math.PI/2);
      put(g, new THREE.TorusGeometry(1.0, 0.1, 8, 20), ELF.gold, 0, 2.8, 0);
      put(g, new THREE.BoxGeometry(0.08, 1.8, 0.08), ELF.gold, 0, 2.0, 0);
      put(g, new THREE.BoxGeometry(0.08, 1.8, 0.08), ELF.gold, 0, 2.0, 0, 0, Math.PI/2, 0);
      put(g, new THREE.SphereGeometry(0.25, 10, 8), ELF.gold, 0, 2.8, 0);
      
      // CENTRAL FLOATING CRYSTAL (octahedron core, no shadow)
      const core = put(g, new THREE.OctahedronGeometry(1.5, 1), ELF.crystal, 0, 2.8, 0);
      core.castShadow = false;
      
      // Orbiting shards (5 small crystals circling the core)
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * 6.28 + Date.now() * 0.0001;
        const r = 2.2;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const shard = put(g, new THREE.OctahedronGeometry(0.4, 0), ELF.crystal, x, 2.8, z);
        shard.castShadow = false;
      }
      
      // Rune tables (2x low platforms with rune geometry detail)
      for (const xOff of [-1.6, 1.6]) {
        // Table base
        put(g, new THREE.BoxGeometry(1.4, 0.3, 1.4), ELF.ivoryDk, xOff, 0.8, 0);
        put(g, new THREE.BoxGeometry(1.3, 0.15, 1.3), ELF.gold, xOff, 1.0, 0);
        // Rune glyphs (small raised boxes arranged in pattern)
        for (const dx of [-0.3, 0, 0.3]) {
          for (const dz of [-0.3, 0, 0.3]) {
            put(g, new THREE.BoxGeometry(0.15, 0.1, 0.15), ELF.gold, xOff + dx, 1.15, dz);
          }
        }
        // Glowing crystal atop each table
        const tabCryst = put(g, new THREE.TetrahedronGeometry(0.35, 0), ELF.crystal, xOff, 1.4, 0);
        tabCryst.castShadow = false;
      }
      
      // Vine canopy overhead (curved lattice + living vines)
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * 6.28;
        const r = 2.9;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // Curved support vine
        put(g, new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6), ELF.wood, x, 3.2, z, a, Math.PI/3, 0);
        // Leafy accent
        put(g, new THREE.BoxGeometry(0.3, 0.25, 0.35), ELF.leaf, x, 3.8, z, a+0.3, a*0.7, a*0.5);
      }
      
      // Overhead ring of gold spirals (crown detail)
      put(g, new THREE.TorusGeometry(2.5, 0.08, 6, 32), ELF.gold, 0, 3.9, 0);
      put(g, new THREE.TorusGeometry(2.2, 0.08, 6, 28), ELF.gold, 0, 4.2, 0, Math.PI/2);
      
      // Roof: soft wavy canopy (6 peaked segments)
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * 6.28;
        const r = 2.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const xN = Math.cos((i+0.5) / 6 * 6.28) * r;
        const zN = Math.sin((i+0.5) / 6 * 6.28) * r;
        // Roof panel (cone-ish)
        put(g, new THREE.ConeGeometry(1.4, 0.6, 4), ELF.ivoryMd, (x+xN)/2, 4.1, (z+zN)/2, 0, a, 0);
      }
      
      // Edge trim (thin gold molding around roof base)
      put(g, new THREE.TorusGeometry(2.8, 0.06, 8, 40), ELF.gold, 0, 4.0, 0);
      
      // Perimeter glow vines (draped leafy strings)
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 6.28;
        const x = Math.cos(a) * 3.95;
        const z = Math.sin(a) * 3.95;
        // Drooping vine segment
        for (let j = 0; j < 3; j++) {
          put(g, new THREE.SphereGeometry(0.12, 6, 5), ELF.leaf, x, 3.6 - j*0.25, z);
        }
      }
      
      // Central glow point light
      g.userData.glow = new THREE.Object3D();
      g.userData.glow.position.y = 2.8;
      g.add(g.userData.glow);
      
      return shadowAll(g);
    }
    case 'tower': {
      const lvl=tlvl||1, h=8+lvl*1.5;
      // === Base + Foundation ===
      put(g, new THREE.CylinderGeometry(2.1,2.4,0.6,16), ELF.ivoryDk, 0,0.3,0);
      put(g, new THREE.CylinderGeometry(2.0,2.3,0.5,16), ELF.ivory, 0,0.75,0);
      // base ring detail: 4 gold filigree bands
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; put(g, new THREE.TorusGeometry(1.9,0.06,6,16), ELF.gold, 0,0.2,0, Math.PI/2); }
      put(g, new THREE.TorusGeometry(2.05,0.08,8,20), ELF.gold, 0,0.85,0, Math.PI/2);
      
      // === Main Fluted Tower Shaft ===
      // primary ivory column with gold flute trim
      put(g, new THREE.CylinderGeometry(1.6,1.85,h-1.5,16), ELF.ivory, 0,(h-1.5)/2+0.6,0);
      const ribs=12; for (let i=0;i<ribs;i++){ const a=i/ribs*Math.PI*2; 
        put(g, new THREE.BoxGeometry(0.11,h-1.5,0.22), ELF.ivoryMd, Math.cos(a)*1.75,h/2+0.6,Math.sin(a)*1.75, 0,a,0);
      }
      // gold banding along shaft: heavy ornamental bands
      for (const yy of [(h-1.5)*0.15,(h-1.5)*0.4,(h-1.5)*0.65,(h-1.5)*0.9]) 
        put(g, new THREE.TorusGeometry(1.8,0.11,8,24), ELF.gold, 0,yy+0.6,0, Math.PI/2);
      
      // === Leaf-Arch Windows (3-5 per level) ===
      const wn=Math.min(lvl+2,5);
      for (let i=0;i<wn;i++){ 
        const a=i/wn*Math.PI*2;
        const wx=Math.cos(a)*1.05, wy=h*0.55, wz=Math.sin(a)*1.05;
        // window frame + glowing leaf arch
        archWin(g, wx, wy, wz, a);
        // decorative leaf trim around window
        for (let j=0;j<3;j++){ const la=a+Math.PI/2+(j-1)*0.2; put(g, new THREE.SphereGeometry(0.08,5,4), ELF.leaf, wx+Math.cos(la)*0.15,wy+0.6+j*0.15,wz+Math.sin(la)*0.15); }
      }
      
      // === Crystalline Vines (twining detail) ===
      for (let v=0;v<3;v++){
        const va=v/3*Math.PI*2;
        for (let i=0;i<8;i++){
          const vi=i/8, cy=h*vi, cx=Math.cos(va+vi*3)*1.6, cz=Math.sin(va+vi*3)*1.6;
          put(g, new THREE.BoxGeometry(0.06,0.3,0.06), ELF.gold, cx,cy,cz, 0,va+vi*2,0);
          if (i%2) put(g, new THREE.SphereGeometry(0.1,6,4), ELF.crystal, cx,cy,cz);
        }
      }
      
      // === Mid-tower Water Lily Pools ===
      const poolY = h*0.35;
      for (let p=0;p<4;p++){
        const pa=p/4*Math.PI*2, px=Math.cos(pa)*1.3, pz=Math.sin(pa)*1.3;
        put(g, new THREE.CylinderGeometry(0.28,0.3,0.08,8), ELF.crystal, px,poolY,pz);
        for (let l=0;l<3;l++){
          const la=l/3*Math.PI*2, lx=Math.cos(la)*0.18;
          put(g, new THREE.SphereGeometry(0.06,5,4), ELF.leaf, px+lx,poolY+0.05,pz+Math.sin(la)*0.18);
        }
      }
      
      // === Crown Ring (2/3 up) ===
      const crownY = h*0.67;
      put(g, new THREE.TorusGeometry(1.75,0.14,8,28), ELF.gold, 0,crownY,0, Math.PI/2);
      for (let i=0;i<8;i++){
        const a=i/8*Math.PI*2;
        put(g, new THREE.BoxGeometry(0.15,0.4,0.15), ELF.ivory, Math.cos(a)*1.75,crownY+0.25,Math.sin(a)*1.75, 0,a,0);
      }
      
      // === Leaf Roof (base of spire platform) ===
      leafRoof(g, 0,0, 1.6, h+0.2);
      
      // === Spire Platform ===
      put(g, new THREE.CylinderGeometry(1.4,1.5,0.4,16), ELF.ivory, 0,h+0.6,0);
      put(g, new THREE.TorusGeometry(1.45,0.08,6,20), ELF.gold, 0,h+0.85,0, Math.PI/2);
      // platform perimeter leaf details
      for (let i=0;i<16;i++){
        const a=i/16*Math.PI*2;
        put(g, new THREE.SphereGeometry(0.09,5,4), ELF.leaf, Math.cos(a)*1.5,h+0.62,Math.sin(a)*1.5);
      }
      
      // === Crystal Spire Crown ===
      // large glowing octahedron at apex
      const cry=put(g, new THREE.OctahedronGeometry(0.75,0), ELF.crystal, 0,h+3.9,0);
      cry.castShadow=false;
      // secondary crystalline facets
      for (let i=0;i<3;i++){
        const a=i/3*Math.PI*2, cr=put(g, new THREE.OctahedronGeometry(0.25,0), ELF.crystal, Math.cos(a)*0.5,h+3.5,Math.sin(a)*0.5);
        cr.castShadow=false;
      }
      // golden spiral supports around spire
      for (let i=0;i<6;i++){
        const a=i/6*Math.PI*2, sx=Math.cos(a)*0.6, sz=Math.sin(a)*0.6;
        put(g, new THREE.BoxGeometry(0.08,2.5,0.08), ELF.gold, sx,h+2.3,sz, 0,a,0);
      }
      
      // === Atmospheric Glow Elements ===
      // floating crystal motes near top
      for (let m=0;m<4;m++){
        const ma=m/4*Math.PI*2, mr=0.8;
        const mote=put(g, new THREE.SphereGeometry(0.12,6,5), ELF.crystal, Math.cos(ma)*mr,h+2.2,Math.sin(ma)*mr);
        mote.castShadow=false;
      }
      
      // === Living Vines (final detail layer) ===
      for (let v=0;v<4;v++){
        const va=v/4*Math.PI*2+0.3;
        for (let i=0;i<6;i++){
          const vi=i/6, vy=h*0.2+vi*h*0.5, vx=Math.cos(va)*1.7*(1-vi*0.3), vz=Math.sin(va)*1.7*(1-vi*0.3);
          put(g, new THREE.BoxGeometry(0.05,0.25,0.05), ELF.wood, vx,vy,vz, 0,va,0);
          if (i%2) put(g, new THREE.SphereGeometry(0.07,5,4), ELF.leafDk, vx,vy+0.1,vz);
        }
      }
      
      // === Branch Emitter + Level Gems ===
      emitter(g, branch, 0, h-1.4, 1.0);
      levelGems(g, branch, lvl, h+2.1, 1.4);
      
      return shadowAll(g);
    }
    case 'spire': {                                                                      // elf mage spire — arcane caster tower
      // stepped base platform
      put(g, new THREE.CylinderGeometry(2.6,2.8,0.5,16), ELF.ivoryDk, 0,0.25,0);
      put(g, new THREE.CylinderGeometry(2.3,2.5,0.3,16), ELF.ivory, 0,0.65,0);
      put(g, new THREE.TorusGeometry(2.4,0.1,8,20), ELF.gold, 0,0.8,0, Math.PI/2);

      // main tower shaft — tall tapered ivory with gold banding and fluting
      put(g, new THREE.CylinderGeometry(0.5,1.1,9,12), ELF.ivory, 0,4.6,0);
      // fluted ribs along shaft
      for (let i=0;i<10;i++){ const a=i/10*Math.PI*2; put(g, new THREE.BoxGeometry(0.08,8.8,0.15), ELF.ivoryMd, Math.cos(a)*0.95,4.6,Math.sin(a)*0.95, 0,a,0); }
      
      // gold rings at base, mid, and top of shaft
      for (const yy of [1.5, 3.2, 5.8]) {
        put(g, new THREE.TorusGeometry(0.75,0.12,8,22), ELF.gold, 0,yy,0, Math.PI/2);
        put(g, new THREE.TorusGeometry(0.7,0.05,6,18), ELF.ivoryMd, 0,yy-0.2,0, Math.PI/2);
        put(g, new THREE.TorusGeometry(0.78,0.05,6,18), ELF.ivoryMd, 0,yy+0.2,0, Math.PI/2);
      }

      // leaf-arch glowing windows on shaft — 4 directions
      for (let i=0;i<4;i++){ 
        const a=i/4*Math.PI*2; 
        const xx=Math.cos(a)*0.95, zz=Math.sin(a)*0.95;
        // window light + arch
        put(g, new THREE.BoxGeometry(0.4,1.0,0.2), ELF.win, xx,4.0,zz, 0,a,0);
        put(g, new THREE.CylinderGeometry(0.22,0.22,0.2,8,1,false,0,Math.PI), ELF.win, xx,4.7,zz, Math.PI/2, a+Math.PI/2, 0);
        // gold frame detail around window
        put(g, new THREE.BoxGeometry(0.02,1.2,0.22), ELF.gold, xx-0.23,4.0,zz, 0,a,0);
        put(g, new THREE.BoxGeometry(0.02,1.2,0.22), ELF.gold, xx+0.23,4.0,zz, 0,a,0);
      }

      // lower ornamental rings with ivory banding
      for (let i=0;i<3;i++) put(g, new THREE.TorusGeometry(0.7-i*0.15,0.1,6,14), ELF.gold, 0,2+i*2.6,0, Math.PI/2);

      // upper refined structure — tiered rings before crystal crown
      put(g, new THREE.TorusGeometry(0.45,0.09,6,16), ELF.gold, 0,7.8,0, Math.PI/2);
      put(g, new THREE.TorusGeometry(0.4,0.08,6,16), ELF.ivoryMd, 0,8.4,0, Math.PI/2);
      put(g, new THREE.TorusGeometry(0.35,0.07,6,14), ELF.gold, 0,9.0,0, Math.PI/2);

      // six branches with refined leaf geometry — more sophisticated than simple spheres
      for (let i=0;i<6;i++){ 
        const a=i/6*6.28; 
        const len=2.8;
        // branch shaft
        put(g, new THREE.CylinderGeometry(0.08,0.2,len,6), ELF.wood, Math.cos(a)*1.2,7.2,Math.sin(a)*1.2, Math.sin(a)*0.6,0,-Math.cos(a)*0.6);
        
        // primary leaf cluster
        put(g, new THREE.SphereGeometry(0.7,8,7), ELF.leaf, Math.cos(a)*2.3,8.2,Math.sin(a)*2.3);
        
        // secondary accent leaves
        put(g, new THREE.ConeGeometry(0.25,0.5,6), ELF.leafDk, Math.cos(a)*2.6,8.8,Math.sin(a)*2.6, Math.sin(a)*0.4,0,-Math.cos(a)*0.4);
        put(g, new THREE.ConeGeometry(0.25,0.5,6), ELF.leafDk, Math.cos(a)*2.0,7.6,Math.sin(a)*2.0, -Math.sin(a)*0.4,0,Math.cos(a)*0.4);
        
        // golden leaf accents
        put(g, new THREE.ConeGeometry(0.12,0.3,4), ELF.gold, Math.cos(a)*2.5,8.5,Math.sin(a)*2.5, 0,a,0);
      }

      // crown structure — stepped rings leading to crystal
      put(g, new THREE.TorusGeometry(0.52,0.08,6,16), ELF.gold, 0,9.8,0, Math.PI/2);
      put(g, new THREE.TorusGeometry(0.45,0.07,6,14), ELF.ivory, 0,10.3,0, Math.PI/2);
      put(g, new THREE.TorusGeometry(0.38,0.06,6,12), ELF.gold, 0,10.8,0, Math.PI/2);

      // central crystal crown — glowing gem
      const cry=put(g, new THREE.OctahedronGeometry(1.2,0), ELF.crystal, 0,11.2,0); 
      cry.castShadow=false; 
      g.userData.spin=cry;
      
      // secondary crystals floating around crown
      for (let i=0;i<3;i++){ 
        const a=i/3*Math.PI*2+0.5; 
        const cc=put(g, new THREE.OctahedronGeometry(0.35,0), ELF.crystal, Math.cos(a)*0.8,11.0+i*0.3,Math.sin(a)*0.8); 
        cc.castShadow=false; 
      }

      // atmospheric glow emitters
      g.userData.glow=new THREE.Object3D(); 
      g.userData.glow.position.y=11.2; 
      g.add(g.userData.glow);
      
      // secondary soft glow for shaft
      const glow2=new THREE.Object3D(); 
      glow2.position.set(0,4.5,0); 
      g.add(glow2);

      // decorative vine/spiral details around shaft base
      for (let i=0;i<8;i++){ 
        const a=i/8*Math.PI*2; 
        put(g, new THREE.TorusGeometry(1.15-i*0.08,0.04,4,8), ELF.gold, Math.cos(a)*1.0,2.0+Math.sin(a)*0.3,Math.sin(a)*1.0, Math.PI/2, a, 0); 
      }

      return shadowAll(g); }
    case 'wall': {
      put(g, new THREE.BoxGeometry(7.4,3.4,2.0), ELF.ivory, 0,1.7,0);
      put(g, new THREE.BoxGeometry(7.6,0.4,2.2), ELF.ivoryDk, 0,0.2,0);
      put(g, new THREE.BoxGeometry(7.7,0.35,2.3), ELF.gold, 0,3.6,0);                      // gold cap
      for (let i=-1;i<=1;i++){ put(g, new THREE.BoxGeometry(0.5,1.2,2.2), ELF.ivoryMd, i*2.5,4.3,0); put(g, new THREE.ConeGeometry(0.34,1.0,6), ELF.leaf, i*2.5,5.2,0); }
      put(g, new THREE.CylinderGeometry(1.0,1.0,0.25,10,1,false,0,Math.PI), ELF.win, 0,1.6,1.05, Math.PI/2, Math.PI/2,0);  // arched relief
      return shadowAll(g); }
    case 'gate': {
      for (const sx of [-1,1]){ put(g, new THREE.CylinderGeometry(0.32,0.42,7,10), ELF.ivory, sx*3,3.5,0);
        put(g, new THREE.TorusGeometry(0.45,0.08,6,14), ELF.gold, sx*3,5.5,0, Math.PI/2);
        const c=put(g, new THREE.OctahedronGeometry(0.45,0), ELF.crystal, sx*3,7.3,0); c.castShadow=false; }
      put(g, new THREE.TorusGeometry(3,0.32,8,22,Math.PI), ELF.gold, 0,3.5,0);
      put(g, new THREE.OctahedronGeometry(0.5,0), ELF.crystal, 0,6.5,0);                   // keystone crystal
      put(g, new THREE.PlaneGeometry(5.4,5.4), new THREE.MeshStandardMaterial({color:'#bff5d8',emissive:'#5fe0a0',emissiveIntensity:.6,transparent:true,opacity:.22,side:THREE.DoubleSide}), 0,3.2,0);
      return shadowAll(g); }
  }
  return null;
}

// ================= HUMAN ARCHITECTURE — original "honey-sandstone & slate-blue Gothic" kingdom =================
const HUM = {
  sand:   new THREE.MeshStandardMaterial({ color:'#c7ad82', roughness:.92 }),
  sandLt: new THREE.MeshStandardMaterial({ color:'#dcc79c', roughness:.9 }),
  sandDk: new THREE.MeshStandardMaterial({ color:'#9c8460', roughness:.95 }),
  quoin:  new THREE.MeshStandardMaterial({ color:'#ece1c8', roughness:.85 }),     // pale dressed stone for trim/corners
  timber: new THREE.MeshStandardMaterial({ color:'#46301d', roughness:1 }),
  timberLt:new THREE.MeshStandardMaterial({ color:'#6b4a2a', roughness:1 }),
  roofP:  new THREE.MeshStandardMaterial({ color:'#33548f', roughness:.5, metalness:.12 }),
  roofPL: new THREE.MeshStandardMaterial({ color:'#4a6cad', roughness:.5 }),
  roofE:  new THREE.MeshStandardMaterial({ color:'#9c3a2e', roughness:.5 }),
  roofEL: new THREE.MeshStandardMaterial({ color:'#b8503c', roughness:.5 }),
  brass:  new THREE.MeshStandardMaterial({ color:'#d8b44a', roughness:.34, metalness:.7 }),
  lead:   new THREE.MeshStandardMaterial({ color:'#6a7078', roughness:.6, metalness:.4 }),
  glass:  new THREE.MeshStandardMaterial({ color:'#ffd98a', emissive:'#ffb347', emissiveIntensity:2.0, roughness:.4 }),
  glassC: new THREE.MeshStandardMaterial({ color:'#bfe0ff', emissive:'#5aa6ff', emissiveIntensity:1.6, roughness:.3 }),
  thatch: new THREE.MeshStandardMaterial({ color:'#caa64e', roughness:1 }),
  thatchDk:new THREE.MeshStandardMaterial({ color:'#a8842f', roughness:1 }),
  steel:  MATS.steel,
};
const hRoof  = o => o===0 ? HUM.roofP  : HUM.roofE;
const hRoofL = o => o===0 ? HUM.roofPL : HUM.roofEL;
// octagonal tapered stone drum (a flat face points +Z)
function humDrum(g, x, z, rB, rT, h, mat){ return put(g, new THREE.CylinderGeometry(rT,rB,h,8), mat, x,h/2,z, 0, Math.PI/8, 0); }
// merlon crown around a radius
function battRing(g, x, y, z, r, n, mat){ for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; put(g, new THREE.BoxGeometry(0.55,0.85,0.5), mat, x+Math.cos(a)*r, y, z+Math.sin(a)*r, 0, a, 0); } }
// merlon row along x at a wall face
function battRow(g, x, y, z, w, n, mat){ const seg=w/n; for(let i=0;i<n;i++) put(g, new THREE.BoxGeometry(seg*0.56,0.85,0.5), mat, x - w/2 + (i+0.5)*seg, y, z); }
// pointed Gothic window: tall light + pyramid cap + brass mullion
function gothWin(g, x, y, z, ry, mat){ put(g, new THREE.BoxGeometry(0.5,1.4,0.18), mat, x,y,z, 0,ry,0); put(g, new THREE.ConeGeometry(0.3,0.62,4), mat, x,y+1.0,z, 0, ry+Math.PI/4, 0); put(g, new THREE.BoxGeometry(0.06,1.7,0.2), HUM.brass, x,y+0.1,z, 0,ry,0); }
// conical slate roof + brass finial + spike
function humCone(g, x, y, z, r, h, owner){ put(g, new THREE.ConeGeometry(r,h,8), hRoof(owner), x,y+h/2,z, 0,Math.PI/8,0); put(g, new THREE.ConeGeometry(r*0.62,h*0.34,8), hRoofL(owner), x,y+h*0.78,z, 0,Math.PI/8,0); put(g, new THREE.SphereGeometry(r*0.13,8,6), HUM.brass, x,y+h+0.12,z); put(g, new THREE.CylinderGeometry(0.035,0.035,0.55,5), HUM.brass, x,y+h+0.42,z); }
// pennant on a brass pole
function humPennant(g, x, y, z, owner){ put(g, new THREE.CylinderGeometry(0.05,0.05,2.1,5), HUM.brass, x,y,z); put(g, new THREE.SphereGeometry(0.08,8,6), HUM.brass, x,y+1.05,z); put(g, new THREE.PlaneGeometry(0.95,0.6), facCloth(owner), x+0.52,y+0.62,z); }
// steep pitched gable roof over a w(×x) by d(×z) hall, eave at yEave, rising to a ridge
function gableRoof(g, x, yEave, z, w, d, rise, owner){
  const slope=Math.hypot(d/2,rise), ang=Math.atan2(rise,d/2);
  for(const sz of [-1,1]){ put(g, new THREE.BoxGeometry(w+0.5,0.28,slope+0.3), hRoof(owner), x, yEave+rise/2, z+sz*d/4, sz*ang, 0, 0);
    put(g, new THREE.BoxGeometry(w+0.5,0.06,0.4), hRoofL(owner), x, yEave+rise*0.55, z+sz*d/4, sz*ang, 0, 0); }   // ridge highlight tile
  put(g, new THREE.BoxGeometry(w+0.6,0.22,0.22), HUM.lead, x, yEave+rise, z);                                       // lead ridge
}

export function makeHumanBuilding(type, owner, branch, tlvl){
  const g = new THREE.Group();
  switch (type){
    case 'keep': {
      // HUMAN CASTLE KEEP — cut stone + timber + blue roofs + gold trim + crenellations
      // Main plinth and base platform (heavily detailed)
      put(g, new THREE.BoxGeometry(12.6,0.8,10.2), HUM.quoin, 0,0.4,0);                                     // ashlar plinth edge
      put(g, new THREE.BoxGeometry(11.8,1.0,9.4), HUM.sandDk, 0,1.3,0);                                     // plinth face (shadow molding)
      // Plinth detail band — alternating quoins
      for (let i=0; i<9; i++) put(g, new THREE.BoxGeometry(0.55,0.4,0.45), HUM.quoin, -5.3+i*1.2, 0.9, 5.0);
      for (let i=0; i<9; i++) put(g, new THREE.BoxGeometry(0.55,0.4,0.45), HUM.quoin, -5.3+i*1.2, 0.9, -5.0);
      
      // Great hall — massive central block (keep's heart)
      put(g, new THREE.BoxGeometry(10.6,5.2,8.4), HUM.sand, 0,4.0,0);
      // Stone course lines (rustication effect)
      for (const y of [3.0,5.5]) put(g, new THREE.BoxGeometry(10.72,0.22,8.52), HUM.timber, 0,y,0);
      // Front face: half-timbered frame (timber X-bracing visible)
      for (let i=0;i<7;i++) put(g, new THREE.BoxGeometry(0.2,2.3,0.2), HUM.timber, -4.5+i*1.5,4.3,4.22);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.18,2.6,0.18), HUM.timber, sx*2.2,4.3,4.22, 0,0,sx*0.6);
      // Back face half-timber
      for (let i=0;i<7;i++) put(g, new THREE.BoxGeometry(0.2,2.3,0.2), HUM.timber, -4.5+i*1.5,4.3,-4.22);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.18,2.6,0.18), HUM.timber, sx*2.2,4.3,-4.22, 0,0,sx*0.6);
      
      // Corner quoin pilasters (dressed stone edges for visual strength)
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.7,5.4,0.7), HUM.quoin, sx*5.0,4.0,sz*3.9);
      // Interior corner braces (visual depth)
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.35,4.8,0.35), HUM.sandLt, sx*5.3,4.2,sz*3.6);
      
      // Main cornice (roof transition molding)
      put(g, new THREE.BoxGeometry(11.3,0.5,9.1), HUM.quoin, 0,6.8,0);
      // Dentil molding under cornice (classical detail)
      for (let i=0; i<16; i++) put(g, new THREE.BoxGeometry(0.35,0.2,0.28), HUM.sandLt, -5.5+i*0.71, 7.05, 0);
      
      // FRONT and BACK crenellated battlements (merlons)
      for (const sz of [-1,1]) battRow(g, 0,7.3,sz*4.35, 10.6, 9, HUM.quoin);
      // Side battlements (shorter spans)
      for (const sx of [-1,1]) {
        for (let j=0; j<6; j++) put(g, new THREE.BoxGeometry(0.55,0.85,0.5), HUM.quoin, sx*5.2, 7.3, -3.5+j*1.3);
      }
      
      // FOUR CORNER TURRETS (octagonal drums with crenellations and blue cones)
      for (const sx of [-1,1]) for (const sz of [-1,1]){
        humDrum(g, sx*5.0, sz*3.9, 1.55,1.7,9.2, HUM.sandLt);
        // Turret interior stone (depth)
        humDrum(g, sx*5.0, sz*3.9, 1.42,1.6,9.0, HUM.sand);
        // Crenellated ring around turret top
        battRing(g, sx*5.0,9.5,sz*3.9,1.45,7,HUM.quoin);
        // Window in each turret (gothic light)
        gothWin(g, sx*5.0,5.6,sz*3.9+sz*1.55, sz>0?0:Math.PI, HUM.glass);
        // Arrow slit loop (embrasure detail)
        put(g, new THREE.BoxGeometry(0.24,0.8,0.12), HUM.glass, sx*5.0, 7.0, sz*3.9+sz*1.8);
        // Blue conical roof cap on turret
        humCone(g, sx*5.0,9.9,sz*3.9, 1.95,3.2, owner);
        // Turret finial detail
        put(g, new THREE.CylinderGeometry(0.08,0.08,0.6,4), HUM.brass, sx*5.0, 13.15, sz*3.9);
      }
      
      // CENTRAL DONJON (tall keep tower — castle's focal point)
      put(g, new THREE.BoxGeometry(5.4,12.5,5.4), HUM.sand, 0,7.0,-0.7);
      // Donjon corner quoins (strong edges)
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.62,12.5,0.62), HUM.quoin, sx*2.7,7.0,-0.7+sz*2.7);
      // Inner donjon walls (slight color variation for depth)
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(4.2,12.0,0.3), HUM.sandLt, sx*2.35, 7.0, -0.7);
      for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.3,12.0,4.2), HUM.sandLt, 0, 7.0, -0.7+sz*2.35);
      
      // Donjon crenellated battlements (top ring)
      battRing(g, 0,13.6,-0.7, 3.5, 12, HUM.quoin);
      // Donjon crenellations (taller than main hall)
      for (let i=0; i<12; i++){
        const a = i/12*Math.PI*2;
        put(g, new THREE.BoxGeometry(0.6,1.2,0.55), HUM.quoin, Math.cos(a)*3.5, 14.3, -0.7+Math.sin(a)*3.5, 0, a, 0);
      }
      
      // TALL CENTRAL SPIRE — blue pyramid with gold accents (shows it's the center seat)
      put(g, new THREE.ConeGeometry(4.1,5.6,4), hRoof(owner), 0,16.8,-0.7, 0,Math.PI/4,0);
      put(g, new THREE.ConeGeometry(2.5,3.0,4), hRoofL(owner), 0,18.1,-0.7, 0,Math.PI/4,0);
      // Gold finial sphere and spike
      put(g, new THREE.SphereGeometry(0.5,10,8), HUM.brass, 0,19.9,-0.7);
      put(g, new THREE.CylinderGeometry(0.04,0.04,1.0,5), HUM.brass, 0,20.45,-0.7);
      // Pennant on top (royal standard)
      humPennant(g, 0,20.6,-0.7, owner);
      
      // Donjon windows — tall gothic lights with cross-braces
      gothWin(g, 0,11.0,1.95, 0, HUM.glassC);
      put(g, new THREE.BoxGeometry(0.08,1.2,0.2), HUM.brass, 0, 11.0, 2.1);  // vertical mullion
      // Narrow window loops on sides of donjon
      for (const sx of [-1,1]) {
        put(g, new THREE.BoxGeometry(0.24,0.9,0.12), HUM.glass, sx*2.5, 9.0, -0.7);
        put(g, new THREE.BoxGeometry(0.24,0.9,0.12), HUM.glass, sx*2.5, 11.5, -0.7);
      }
      
      // Donjon main rose window — large gothic focal point
      put(g, new THREE.TorusGeometry(1.05,0.16,8,22), HUM.brass, 0,5.9,4.26);
      for (let i=0;i<6;i++){ const a=i/6*Math.PI; put(g, new THREE.BoxGeometry(2.0,0.08,0.08), HUM.brass, 0,5.9,4.27, 0,0,a); }
      put(g, new THREE.CircleGeometry(0.95,18), HUM.glassC, 0,5.9,4.25);
      // Tracery detail around rose window
      for (let i=0; i<8; i++){ const a = i/8*Math.PI*2; put(g, new THREE.SphereGeometry(0.06,6,6), HUM.brass, Math.cos(a)*1.2, 5.9+Math.sin(a)*0.4, 4.26); }
      
      // GRAND ARCHED GATEWAY (portcullis-style main entrance)
      // Outer arch frame
      put(g, new THREE.BoxGeometry(3.2,4.0,0.4), HUM.timberLt, 0,2.8,4.25);
      put(g, new THREE.BoxGeometry(3.2,0.6,0.4), HUM.quoin, 0,1.2,4.25);    // lintel
      // Stone archway
      put(g, new THREE.CylinderGeometry(1.5,1.5,0.5,12,1,false,0,Math.PI), HUM.timberLt, 0,4.4,4.25, Math.PI/2, Math.PI/2,0);
      put(g, new THREE.TorusGeometry(1.5,0.13,8,18,Math.PI), HUM.brass, 0,4.4,4.42);
      // Portcullis (grid pattern iron gate effect)
      for (let i=0; i<5; i++){
        put(g, new THREE.BoxGeometry(0.12,2.8,0.1), HUM.lead, -0.9+i*0.45, 3.0, 4.28);
      }
      // Iron studs on door frame (riveted timber look)
      for (let i=0;i<5;i++) put(g, new THREE.SphereGeometry(0.09,6,6), HUM.brass, -0.8+i*0.4,2.4,4.52);
      // Additional studs
      for (let i=0;i<5;i++) put(g, new THREE.SphereGeometry(0.08,6,6), HUM.lead, -0.8+i*0.4,1.5,4.52);
      
      // Doorway surround (molded ashlar trim)
      put(g, new THREE.BoxGeometry(3.8,0.5,0.3), HUM.quoin, 0, 1.0, 4.2);   // lower sill stone
      put(g, new THREE.BoxGeometry(0.3,3.5,0.3), HUM.quoin, -1.95, 2.8, 4.2); // left jamb
      put(g, new THREE.BoxGeometry(0.3,3.5,0.3), HUM.quoin, 1.95, 2.8, 4.2);  // right jamb
      
      // Step platforms (ascending to main gate)
      put(g, new THREE.BoxGeometry(3.6,0.3,1.4), HUM.quoin, 0,0.15,5.3);
      put(g, new THREE.BoxGeometry(4.2,0.3,1.2), HUM.sandDk, 0,0.05,6.1);
      // Step edge details
      put(g, new THREE.BoxGeometry(3.8,0.1,0.2), HUM.timberLt, 0, 0.42, 5.3);
      
      // Side entrance windows (tall glazed openings)
      for (const sx of [-1,1]) {
        gothWin(g, sx*3.4,4.3,4.22, 0, HUM.glass);
        // Window surround (frame)
        put(g, new THREE.BoxGeometry(0.8,2.0,0.2), HUM.quoin, sx*3.4, 4.3, 4.0);
        // Shutter detail (closed)
        put(g, new THREE.BoxGeometry(0.35,1.8,0.08), HUM.timber, sx*3.65, 4.3, 4.15, 0, 0, sx*0.3);
      }
      
      // SIDE TURRET WINDOWS — narrow defensive openings
      for (const sx of [-1,1]){
        // Narrow slit windows on east/west faces
        for (let j=0; j<3; j++){
          put(g, new THREE.BoxGeometry(0.2,0.6,0.1), HUM.glass, sx*5.2, 2.0+j*1.8, 0);
        }
      }
      
      // FRONT & BACK PENNANTS on corner turrets (faction color)
      humPennant(g, -5.4,7.4,4.0, owner);
      humPennant(g, 5.4,7.4,4.0, owner);
      // Additional pennants on turret sides
      humPennant(g, -5.4,7.4,-3.8, owner);
      humPennant(g, 5.4,7.4,-3.8, owner);
      
      // BATTLEMENTS detailing — stone coping on top edges
      put(g, new THREE.BoxGeometry(10.8,0.4,8.8), HUM.quoin, 0, 7.6, 0);  // coping stone
      
      // Atmospheric weathering and shadow details
      put(g, new THREE.BoxGeometry(10.4,0.1,8.2), HUM.sandDk, 0, 4.05, 0);  // subtle shadow under string course
      
      return shadowAll(g); }
    case 'barracks': {
      // ===== Foundation & Plinth =====
      put(g, new THREE.BoxGeometry(10.2,0.7,7.6), HUM.quoin, 0,0.35,0);                                           // dressed stone plinth
      put(g, new THREE.BoxGeometry(9.2,0.15,6.6), HUM.sandDk, 0,0.45,0);                                          // shadow line
      put(g, new THREE.BoxGeometry(9.4,0.12,6.8), HUM.timber, 0,1.02,0);                                          // timber sill band
      
      // ===== Main Walls =====
      put(g, new THREE.BoxGeometry(9.2,4.4,6.6), HUM.sand, 0,2.5,0);                                             // main body
      put(g, new THREE.BoxGeometry(9.3,0.2,6.7), HUM.timber, 0,3.4,0);                                           // string course (belt)
      
      // Half-timber upper frame (6 bays)
      for (let i=0;i<6;i++) put(g, new THREE.BoxGeometry(0.18,2.0,0.18), HUM.timber, -3.8+i*1.5,3.6,3.32);
      // Diagonal braces in bays
      for (let i=0;i<5;i++) put(g, new THREE.BoxGeometry(0.12,1.4,0.12), HUM.timber, -3.2+i*1.5,3.95,3.32, 0,0, 0.45);
      
      // Quoin stones at corners (thick ashlar)
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.6,4.4,0.6), HUM.quoin, sx*4.3,2.5,sz*3.0);
      
      // ===== Roof Structure =====
      gableRoof(g, 0,4.7,0, 9.4,6.8, 3.0, owner);                                                                // steep pitched gable
      put(g, new THREE.BoxGeometry(2.0,1.6,2.0), HUM.sandLt, 0,5.6,2.2);                                         // roof dormer base
      put(g, new THREE.ConeGeometry(1.5,1.4,4), hRoof(owner), 0,7.1,2.2, 0,Math.PI/4,0);                        // dormer roof
      
      // Roof eave detail (shadow, overhang trim)
      put(g, new THREE.BoxGeometry(10.0,0.12,6.9), HUM.timber, 0,4.68,0);                                        // eave board
      for (let i=0;i<8;i++) put(g, new THREE.BoxGeometry(0.35,0.18,0.3), HUM.timberLt, -4.0+i*1.0,4.62,-3.52);   // eave brackets (front)
      for (let i=0;i<8;i++) put(g, new THREE.BoxGeometry(0.35,0.18,0.3), HUM.timberLt, -4.0+i*1.0,4.62,3.52);   // eave brackets (back)
      
      // Brass finials on ridge
      put(g, new THREE.SphereGeometry(0.12,8,6), HUM.brass, -3.0,7.15,2.2);
      put(g, new THREE.SphereGeometry(0.12,8,6), HUM.brass, 3.0,7.15,2.2);
      put(g, new THREE.CylinderGeometry(0.04,0.04,0.8,4), HUM.brass, 0,7.25,2.2);                                 // ridge spike
      
      // ===== Doors & Entrance =====
      put(g, new THREE.BoxGeometry(2.2,3.0,0.4), HUM.timberLt, 0,1.7,3.32);                                      // door frame
      put(g, new THREE.CylinderGeometry(1.1,1.1,0.4,12,1,false,0,Math.PI), HUM.timberLt, 0,3.0,3.32, Math.PI/2, Math.PI/2,0);  // rounded arch
      // Iron banding on doors
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(2.4,0.1,0.35), HUM.steel, 0,0.8+i*0.8,3.32);
      for (const sx of [-1.05,1.05]) put(g, new THREE.BoxGeometry(0.1,3.0,0.35), HUM.steel, sx,1.7,3.32);
      // Door studs/rivets
      for (let i=0;i<6;i++) for (let j=0;j<4;j++) put(g, new THREE.SphereGeometry(0.06,5,5), HUM.steel, -0.9+i*0.35,0.6+j*0.75,3.35);
      
      // Side passage door frames
      put(g, new THREE.BoxGeometry(1.4,2.6,0.3), HUM.timberLt, -3.8,1.4,-3.2);
      for (let i=0;i<2;i++) put(g, new THREE.BoxGeometry(1.6,0.08,0.32), HUM.steel, -3.8,1.0+i*0.8,-3.2);
      
      // ===== Windows =====
      gothWin(g, 0,5.6,3.05, 0, HUM.glass);                                                                     // front Gothic window
      for (const sx of [-2.8,2.8]) gothWin(g, sx,3.0,-3.1, 0, HUM.glass);                                         // side ground windows
      for (const sx of [-2.2,2.2]) put(g, new THREE.BoxGeometry(0.6,0.8,0.2), HUM.glass, sx,4.2,3.2);            // upper story lights
      
      // Window shutters (decorative)
      for (const pos of [[-2.8,3.0,-3.1],[2.8,3.0,-3.1]]) {
        for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.4,1.2,0.1), HUM.timber, pos[0]+sx*0.5,pos[1],pos[2]-0.35);
      }
      
      // ===== Training Yard Props =====
      
      // Shield wall trophies (3 shields on front wall)
      for (let i=0;i<3;i++){ 
        const px=[-3.2,3.2,0][i]; 
        put(g, new THREE.CylinderGeometry(0.55,0.55,0.16,6), HUM.lead, px,3.6,3.36, Math.PI/2);
        put(g, new THREE.TorusGeometry(0.5,0.06,5,14), HUM.brass, px,3.6,3.42, Math.PI/2);
        put(g, new THREE.OctahedronGeometry(0.16,0), facCloth(owner), px,3.6,3.5);
      }
      
      // Spear rack (left side)
      put(g, new THREE.BoxGeometry(3.0,0.16,0.16), HUM.timberLt, -3.4,2.9,3.5);
      for (let i=0;i<5;i++){
        put(g, new THREE.CylinderGeometry(0.04,0.04,2.8,5), HUM.timber, -4.6+i*0.6,2.0,3.55, 0,0,(i-2)*0.06);
        put(g, new THREE.ConeGeometry(0.1,0.4,5), HUM.steel, -4.6+i*0.6,3.45,3.55, 0,0,(i-2)*0.06);
      }
      // Spear rack base bracket
      put(g, new THREE.BoxGeometry(3.2,0.12,0.22), HUM.lead, -3.4,2.74,3.5);
      
      // Training dummy (right side)
      put(g, new THREE.CylinderGeometry(0.42,0.5,2.2,8), HUM.timber, 3.9,1.1,2.9);                               // post
      put(g, new THREE.SphereGeometry(0.42,8,6), HUM.sandDk, 3.9,2.5,2.9);                                       // head
      // Dummy arms (crossbar)
      put(g, new THREE.BoxGeometry(1.2,0.12,0.12), HUM.timber, 3.9,2.2,2.9);
      for (const sx of [-1,1]) put(g, new THREE.SphereGeometry(0.16,6,6), HUM.sandDk, 3.9+sx*0.6,2.2,2.9);       // fists
      // Dummy wear marks
      for (let i=0;i<4;i++) put(g, new THREE.SphereGeometry(0.08,5,5), HUM.sandDk, 3.9,1.8+i*0.35,2.9);         // impact scuffs
      
      // Pell post (center-right training post)
      put(g, new THREE.CylinderGeometry(0.38,0.48,3.2,8), HUM.timber, 2.2,-0.15,1.5);
      put(g, new THREE.BoxGeometry(2.0,0.2,2.0), HUM.sandDk, 2.2,-0.95,1.5);                                    // base stone
      // Striking bands on pell
      for (let i=0;i<5;i++) put(g, new THREE.BoxGeometry(1.0,0.08,0.08), HUM.steel, 2.2,0.4+i*0.55,1.5);
      
      // Straw dummy (left-center)
      put(g, new THREE.CylinderGeometry(0.35,0.35,2.1,8), HUM.thatch, -2.0,1.05,1.2);                            // body
      put(g, new THREE.SphereGeometry(0.32,6,6), HUM.thatchDk, -2.0,2.3,1.2);                                    // head
      for (const sx of [-0.6,0.6]) put(g, new THREE.CylinderGeometry(0.08,0.08,1.2,4), HUM.thatch, -2.0+sx,1.8,1.2);  // straw legs
      
      // Weapon racks (back wall details)
      put(g, new THREE.BoxGeometry(2.4,0.12,0.18), HUM.timberLt, -2.5,3.2,-3.28);                                // horizontal bar
      for (let i=0;i<4;i++) put(g, new THREE.CylinderGeometry(0.08,0.08,1.1,5), HUM.timber, -3.2+i*0.6,2.8,-3.28, Math.PI/3,0,0);
      
      // ===== Battlements (upper front) =====
      battRow(g, 0,6.2,3.32, 9.0, 8, HUM.quoin);                                                                // front crenellations
      
      // ===== Wall Banding & Detail =====
      // Decorative vertical stone bands
      for (let i=0;i<7;i++){
        const xpos = -4.0 + i*1.25;
        put(g, new THREE.BoxGeometry(0.25,4.4,0.1), HUM.quoin, xpos,2.5,3.35);
        put(g, new THREE.BoxGeometry(0.25,4.4,0.1), HUM.quoin, xpos,2.5,-3.35);
      }
      
      // ===== Banners & Flags =====
      humPennant(g, -4.3,5.0,3.0, owner);
      humPennant(g, 4.3,5.0,3.0, owner);
      // Additional clan banners
      for (const sx of [-2.6,2.6]) put(g, new THREE.CylinderGeometry(0.04,0.04,1.8,4), HUM.brass, sx,5.2,3.35);
      for (const sx of [-2.6,2.6]) put(g, new THREE.PlaneGeometry(0.7,0.5), facCloth(owner), sx+0.38,4.95,3.38);
      
      // ===== Atmospheric Details =====
      // Torches/sconces flanking door
      for (const sx of [-1.5,1.5]) {
        put(g, new THREE.BoxGeometry(0.12,0.6,0.12), HUM.steel, sx,2.8,3.34);                                    // bracket
        put(g, new THREE.SphereGeometry(0.22,6,6), MATS.ember, sx,3.2,3.34);                                    // flame glow
      }
      
      // Shadows/stains on stone (worn paths)
      put(g, new THREE.BoxGeometry(2.5,2.0,0.05), new THREE.MeshStandardMaterial({color:'#6b5d52',roughness:1}), 0,1.5,3.32);
      
      return shadowAll(g); }
    case 'farm': {
      // ground plinth & field
      put(g, new THREE.BoxGeometry(11,0.16,8), HUM.sandDk, 0,0.05,0);
      for (let i=0;i<5;i++) put(g, new THREE.BoxGeometry(8.4,0.34,0.85), MATS.crop, 1.0,0.2,-2.6+i*1.05);
      for (let i=0;i<6;i++) put(g, new THREE.SphereGeometry(0.18,6,5), HUM.thatch, -2.0+i*1.2, 0.5, -2.6+(i%5)*1.05);
      
      // ===== WINDMILL (showcase feature) on east side (x=3.2) =====
      // windmill base: stone drum with band
      put(g, new THREE.CylinderGeometry(1.1,1.3,2.8,10), HUM.sand, 3.2,1.4,0.8);
      put(g, new THREE.CylinderGeometry(1.35,1.35,0.32,10), HUM.quoin, 3.2,2.85,0.8);     // cap band
      for (let i=0;i<10;i++){
        const a = i/10*Math.PI*2;
        put(g, new THREE.BoxGeometry(0.35,0.55,0.2), HUM.quoin, 3.2+Math.cos(a)*1.4, 1.8+Math.sin(a)*0.15, 0.8+Math.sin(a)*0.3);  // rustication
      }
      
      // sail frame: horizontal axle beam
      put(g, new THREE.CylinderGeometry(0.15,0.15,2.8,6), HUM.timber, 3.2,3.15,0.8, 0,0,Math.PI/2);
      put(g, new THREE.CylinderGeometry(0.12,0.12,1.4,6), HUM.brass, 3.2,3.15,0.8, 0,0,Math.PI/2);      // brass bearing rings
      
      // 4 rotating sail blades (tapered rectangles: cloth + frame)
      for (let b=0;b<4;b++){
        const rot = b/4*Math.PI*2;
        const bx = 3.2 + Math.cos(rot)*2.1;
        const bz = 0.8 + Math.sin(rot)*2.1;
        const by = 3.15 + (b===0||b===2 ? 0.05 : -0.05);  // slight vertical flap
        // main sail cloth (linen-like tan)
        put(g, new THREE.PlaneGeometry(1.85, 2.0), HUM.thatch, bx, by, bz, 0, rot+Math.PI/4, rot*0.8);
        // sail frame (two corner spars)
        put(g, new THREE.BoxGeometry(0.1,2.05,0.08), HUM.timber, bx-0.15, by, bz, 0, rot+Math.PI/4, 0);
        put(g, new THREE.BoxGeometry(0.08,2.05,0.1), HUM.timber, bx+0.15, by, bz, 0, rot+Math.PI/4, 0);
      }
      
      // gear housing (decorative box above drum)
      put(g, new THREE.BoxGeometry(1.8,0.8,1.2), HUM.sandLt, 3.2,3.25,0.8);
      put(g, new THREE.BoxGeometry(1.6,0.15,1.0), HUM.brass, 3.2,3.7,0.8);  // brass plate detail
      
      // mill chute (diagonal box delivering grain down)
      put(g, new THREE.BoxGeometry(0.6,2.2,0.4), HUM.timber, 2.4,2.2,0.8, 0.35,0,0);
      put(g, new THREE.BoxGeometry(0.6,0.6,0.4), HUM.sandLt, 2.4,0.9,0.8);   // grain pile
      
      // ===== MAIN FARMSTEAD BARN (west side) =====
      // barn base + plinth
      put(g, new THREE.BoxGeometry(4.2,3.0,3.6), HUM.sand, -3.0,1.5,1.6);
      put(g, new THREE.BoxGeometry(4.3,0.3,3.7), HUM.quoin, -3.0,0.15,1.6);
      
      // timber frame posts (corner & mid)
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(0.16,3.0,0.16), HUM.timber, -4.4+i*1.4,1.5,3.42);
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(0.16,3.0,0.16), HUM.timber, -4.4+i*1.4,1.5,0.0);
      
      // horizontal beam mid-wall (string course)
      put(g, new THREE.BoxGeometry(4.3,0.18,3.7), HUM.timber, -3.0,2.3,1.6);
      
      // gabled roof (pitched thatch)
      for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(4.6,0.5,2.6), HUM.thatch, -3.0,3.9,1.6+sz*0.9, sz*0.85,0,0);
      put(g, new THREE.BoxGeometry(4.7,0.3,0.3), HUM.thatchDk, -3.0,4.55,1.6);  // ridge cap
      
      // roof overhang trim boards
      put(g, new THREE.BoxGeometry(5.0,0.2,3.9), HUM.timberLt, -3.0,4.5,1.6);
      
      // chimney (terracotta brick stack)
      put(g, new THREE.BoxGeometry(0.7,1.2,0.7), HUM.sandDk, -1.6,4.4,0.8);
      put(g, new THREE.BoxGeometry(0.62,0.4,0.62), HUM.roofE, -1.6,5.0,0.8);   // chimney cap tile
      put(g, new THREE.SphereGeometry(0.18,6,6), MATS.ember, -1.6,5.2,0.8);   // smoke glow
      
      // barn doors & window
      put(g, new THREE.BoxGeometry(1.2,1.8,0.3), HUM.timberLt, -3.0,1.2,3.42);  // frame around door
      put(g, new THREE.BoxGeometry(0.9,1.5,0.15), HUM.timber, -3.0,1.5,3.43);   // door planks
      put(g, new THREE.BoxGeometry(0.08,1.5,0.08), HUM.brass, -2.65,1.5,3.44);  // hinge pin
      put(g, new THREE.BoxGeometry(0.08,1.5,0.08), HUM.brass, -3.35,1.5,3.44);  // hinge pin
      gothWin(g, -1.8,2.0,3.42, 0, HUM.glass);
      
      // small side window
      gothWin(g, -0.8,2.0,0.0, Math.PI, HUM.glass);
      
      // ===== GRANARY SILO =====
      put(g, new THREE.CylinderGeometry(1.7,1.9,3.6,14), HUM.sandLt, 3.2,1.8,1.2);
      put(g, new THREE.TorusGeometry(1.75,0.12,6,16), HUM.timber, 3.2,1.8,1.2, Math.PI/2);     // band
      put(g, new THREE.TorusGeometry(1.75,0.12,6,16), HUM.timber, 3.2,3.2,1.2, Math.PI/2);     // upper band
      for (let i=0;i<14;i++){
        const a = i/14*Math.PI*2;
        put(g, new THREE.BoxGeometry(0.12,3.6,0.08), HUM.timber, 3.2+Math.cos(a)*1.8, 1.8, 1.2+Math.sin(a)*1.8);  // vertical slats
      }
      humCone(g, 3.2,3.6,1.2, 2.1,2.0, owner);
      
      // grain spout at base of silo
      put(g, new THREE.ConeGeometry(0.4,0.5,8), HUM.timber, 3.2,0.8,1.2, Math.PI, 0,0);
      put(g, new THREE.SphereGeometry(0.12,6,6), HUM.sandLt, 3.2,0.3,1.2);  // grain heap
      
      // ===== HAY STORAGE =====
      // hay stack 1 (cylinder + cone)
      put(g, new THREE.CylinderGeometry(0.95,1.15,1.5,12), HUM.thatch, 1.6,0.75,3.2);
      put(g, new THREE.ConeGeometry(1.1,1.2,12), HUM.thatchDk, 1.6,1.9,3.2);
      put(g, new THREE.BoxGeometry(2.2,0.35,2.2), HUM.timberLt, 1.6,0.35,3.2);  // hay press rope tie
      
      // hay stack 2 (smaller, south)
      put(g, new THREE.CylinderGeometry(0.8,0.95,1.3,12), HUM.thatch, -0.6,0.65,3.5);
      put(g, new THREE.ConeGeometry(0.92,1.0,12), HUM.thatchDk, -0.6,1.8,3.5);
      
      // loose hay pile (scattered cylinders for texture)
      for (let i=0;i<5;i++){
        put(g, new THREE.CylinderGeometry(0.25,0.28,0.6,8), HUM.thatch, -2.2+i*0.9, 0.4, 2.2+Math.sin(i)*0.3);
      }
      
      // ===== WHEAT FIELD PLOT =====
      // tall grain bunch (north corner)
      for (let i=0;i<8;i++){
        for (let j=0;j<6;j++){
          const wx = -4.5 + i*0.6;
          const wz = 3.0 + j*0.5;
          put(g, new THREE.ConeGeometry(0.08,0.9,4), HUM.timberLt, wx+Math.sin(i+j)*0.15, 0.45, wz);
        }
      }
      // wheat sheaf bundle (tied)
      put(g, new THREE.ConeGeometry(0.55,1.3,8), HUM.thatch, -3.0,0.65,-2.2);
      put(g, new THREE.TorusGeometry(0.6,0.08,5,12), HUM.timber, -3.0,0.9,-2.2, Math.PI/2);  // binding twine
      
      // ===== RUSTIC FENCE (north perimeter) =====
      for (let i=0;i<8;i++){
        const fx = -4.5 + i*1.3;
        // rough timber rail (horizontal)
        put(g, new THREE.BoxGeometry(1.2,0.15,0.15), HUM.timber, fx, 0.8, 4.2);
        put(g, new THREE.BoxGeometry(1.2,0.12,0.12), HUM.timberLt, fx, 1.25, 4.2);  // upper rail
        // fence posts (vertical)
        put(g, new THREE.BoxGeometry(0.2,1.4,0.2), HUM.timber, fx-0.6, 0.7, 4.2);
        put(g, new THREE.BoxGeometry(0.2,1.4,0.2), HUM.timber, fx+0.6, 0.7, 4.2);
      }
      
      // ===== WATER TROUGH (east corner) =====
      put(g, new THREE.BoxGeometry(1.8,0.6,0.6), HUM.timber, 4.6,0.3,-2.2);    // wooden trough
      put(g, new THREE.BoxGeometry(1.65,0.25,0.45), HUM.glassC, 4.6,0.7,-2.2);  // water surface glow
      put(g, new THREE.CylinderGeometry(0.9,0.9,1.0,12), HUM.sandDk, 4.6,0.5,-2.2);  // well ring
      put(g, new THREE.TorusGeometry(0.85,0.1,6,14), HUM.brass, 4.6,1.0,-2.2, Math.PI/2);
      // well crank arm (manual water lift)
      put(g, new THREE.BoxGeometry(0.1,1.6,0.1), HUM.timber, 4.6-0.95,1.3,-2.2);
      put(g, new THREE.BoxGeometry(0.1,1.6,0.1), HUM.timber, 4.6+0.95,1.3,-2.2);
      put(g, new THREE.BoxGeometry(1.9,0.15,0.15), HUM.timber, 4.6,2.1,-2.2, 0.15,0,0);  // crank handle
      put(g, new THREE.SphereGeometry(0.12,6,6), HUM.brass, 4.6+0.9,2.2,-2.2);  // handle knob
      
      // roof over well (small shelter)
      put(g, new THREE.BoxGeometry(2.2,0.5,0.6), hRoof(owner), 4.6,2.2,-2.2);
      put(g, new THREE.BoxGeometry(2.2,0.08,0.6), hRoofL(owner), 4.6,2.4,-2.2);  // ridge highlight
      
      // ===== FARM WORKER POST / PENNANT =====
      humPennant(g, -5.0,3.6,1.6, owner);
      
      // ===== SCATTERED DETAILS =====
      // farm tools (rakes/shovels leaning on barn)
      for (let i=0;i<3;i++){
        put(g, new THREE.BoxGeometry(0.08,2.2,0.08), HUM.timber, -4.8+i*0.5, 1.1, 3.2, 0.5,0,0);  // tool handles
        put(g, new THREE.ConeGeometry(0.25,0.35,6), HUM.sandDk, -4.8+i*0.5, 3.3, 3.2, 0,0,0.5);   // tool heads
      }
      
      // large stone blocks (foundation/debris)
      for (let i=0;i<4;i++){
        put(g, new THREE.BoxGeometry(0.5,0.35,0.4), HUM.quoin, -4.0+i*2.0, 0.2, 2.5);
      }
      
      // atmospheric detail: warm light from barn windows + smoke
      put(g, new THREE.SphereGeometry(0.25,6,6), MATS.ember, -1.8,2.8,3.5, 0,0,0);  // warm light halo (barn interior glow)
      
      return shadowAll(g); }
    case 'forge': {
      // Foundation & plinth
      put(g, new THREE.BoxGeometry(8,0.6,7), HUM.quoin, 0,0.3,0);
      put(g, new THREE.BoxGeometry(7.9,0.4,6.9), HUM.lead, 0,0.7,0);
      
      // Main stone body with courses
      put(g, new THREE.BoxGeometry(7,4.0,6), HUM.sand, 0,2.3,0);
      for (let i=0;i<5;i++) put(g, new THREE.BoxGeometry(7.1,0.22,6.1), HUM.sandDk, 0,0.8+i*0.8,0);
      for (let i=0;i<4;i++) put(g, new THREE.BoxGeometry(7.15,0.08,6.15), HUM.quoin, 0,1.2+i*0.8,0);    // thin trim bands
      
      // Corner quoins (4 pairs)
      for (const sx of [-1,1]) for (const sz of [-1,1]) {
        put(g, new THREE.BoxGeometry(0.6,4.0,0.6), HUM.quoin, sx*3.2,2.3,sz*2.7);
        put(g, new THREE.BoxGeometry(0.22,4.1,0.22), HUM.timberLt, sx*3.35,2.3,sz*2.85);    // timber corner braces
      }
      
      // Gabled roof (blue player/red enemy faction)
      gableRoof(g, 0,4.3,0, 7.2,6.2, 2.4, owner);
      put(g, new THREE.BoxGeometry(7.4,0.5,6.3), HUM.quoin, 0,6.8,0);                       // cornice
      
      // Crenellations on eave
      for (let i=0;i<6;i++) {
        const x=-3.0+i*1.2;
        put(g, new THREE.BoxGeometry(0.5,0.8,0.5), HUM.quoin, x, 7.1, 3.0);
      }
      
      // Great chimney: tall brick stack with iron bands + smoke ring
      put(g, new THREE.BoxGeometry(1.8,5.6,1.8), HUM.sandDk, 2.4,3.3,-1.6);
      for (let i=0;i<4;i++) put(g, new THREE.BoxGeometry(1.85,0.28,1.85), HUM.quoin, 2.4,2.2+i*1.3,-1.6);
      put(g, new THREE.TorusGeometry(0.95,0.12,6,16), HUM.steel, 2.4,5.8,-1.6, Math.PI/2);  // iron band
      put(g, new THREE.CylinderGeometry(0.32,0.32,0.8,8), HUM.steel, 2.4,6.2,-1.6);        // chimney cap
      
      // Smoke glow above chimney
      put(g, new THREE.SphereGeometry(0.4,8,6), MATS.ember, 2.4,6.5,-1.6);
      g.userData.glow=new THREE.Object3D(); g.userData.glow.position.set(2.4,6.0,-1.6); g.add(g.userData.glow);
      
      // Forge mouth (iron frame + bright ember glow)
      put(g, new THREE.BoxGeometry(2.6,2.2,0.6), HUM.lead, 0,1.6,3.05);                    // mouth surround
      for (const dx of [-1.2,1.2]) put(g, new THREE.BoxGeometry(0.3,2.3,0.2), HUM.steel, dx,1.65,3.0);  // side posts
      put(g, new THREE.BoxGeometry(2.8,0.25,0.15), HUM.steel, 0,3.2,3.05);                  // lintel
      put(g, new THREE.BoxGeometry(2.8,0.15,0.25), HUM.lead, 0,0.9,3.05);                   // sill
      
      // Glowing forge interior
      const forge=put(g, new THREE.SphereGeometry(1.0,12,10), MATS.ember, 0,1.5,3.2);
      forge.scale.z=0.7;  // slightly compressed
      put(g, new THREE.SphereGeometry(0.65,10,8), MATS.gold_ore, 0,1.4,3.2);               // inner glow
      g.userData.glow2=new THREE.Object3D(); g.userData.glow2.position.set(0,1.5,3.4); g.add(g.userData.glow2);
      
      // Anvil (mounted on stone block)
      put(g, new THREE.BoxGeometry(1.2,0.5,0.8), HUM.sandDk, -2.6,0.7,3.0);                // anvil base
      put(g, new THREE.BoxGeometry(1.1,0.55,0.8), HUM.lead, -2.6,0.9,3.0);
      put(g, new THREE.BoxGeometry(0.5,0.9,0.5), HUM.steel, -2.6,0.45,3.0);                // horn (cone base)
      put(g, new THREE.ConeGeometry(0.25,0.6,6), HUM.steel, -2.6,1.5,3.0);                 // horn point
      
      // Grindstone (large wheel + axle)
      put(g, new THREE.CylinderGeometry(1.0,1.0,0.35,20), HUM.sandDk, 2.7,1.0,3.0, Math.PI/2);
      put(g, new THREE.TorusGeometry(0.95,0.1,8,24), HUM.steel, 2.7,1.0,3.0, Math.PI/2);
      put(g, new THREE.CylinderGeometry(0.08,0.08,0.6,6), HUM.steel, 2.9,1.0,3.0);        // axle-right
      put(g, new THREE.CylinderGeometry(0.08,0.08,0.6,6), HUM.steel, 2.5,1.0,3.0);        // axle-left
      for (let j=0;j<6;j++) {
        const a=j/6*Math.PI*2;
        put(g, new THREE.BoxGeometry(0.15,0.08,0.15), HUM.timberLt, 2.7+Math.sin(a)*0.85,1.0+Math.cos(a)*0.06,3.0+Math.cos(a)*0.85);  // wheel spokes
      }
      
      // Water trough (quench barrel) - blue-lit glass
      put(g, new THREE.CylinderGeometry(1.0,1.1,0.9,12), HUM.lead, -3.3,0.7,1.0);
      put(g, new THREE.CylinderGeometry(0.95,0.95,0.3,12), HUM.glassC, -3.3,1.35,1.0);
      put(g, new THREE.BoxGeometry(0.08,1.0,0.08), HUM.steel, -2.6,1.0,1.0);               // tap
      
      // Tool rack (left wall)
      put(g, new THREE.BoxGeometry(3.2,0.18,0.18), HUM.timberLt, -2.8,3.8,2.8);
      put(g, new THREE.BoxGeometry(3.2,0.12,0.12), HUM.steel, -2.8,3.76,2.78);             // iron reinforcement
      for (let i=0;i<7;i++) {
        const x=-4.5+i*0.8;
        put(g, new THREE.ConeGeometry(0.09,0.6,5), HUM.steel, x,3.2,2.9);                  // hammer heads
        put(g, new THREE.CylinderGeometry(0.04,0.04,0.8,4), HUM.timberLt, x,2.6,2.85);     // handles
      }
      
      // Weapon/sword rack (right wall)
      put(g, new THREE.BoxGeometry(0.2,3.0,0.18), HUM.timberLt, 3.0,1.8,3.1);              // vertical post
      for (let i=0;i<5;i++) {
        const y=0.8+i*0.5;
        put(g, new THREE.BoxGeometry(1.2,0.12,0.12), HUM.steel, 2.2,y,3.15);               // bar
        put(g, new THREE.BoxGeometry(0.35,0.08,0.08), HUM.steel, 1.6,y,3.2);               // sword blade
        put(g, new THREE.BoxGeometry(0.15,0.15,0.08), HUM.brass, 1.4,y,3.2);               // hilt
      }
      
      // Door (front facing +z) with iron bands
      put(g, new THREE.BoxGeometry(2.0,2.8,0.4), HUM.timber, 0,1.6,3.05);
      put(g, new THREE.BoxGeometry(0.12,3.0,0.12), HUM.steel, -1.1,1.6,3.1);               // left hinge post
      put(g, new THREE.BoxGeometry(0.12,3.0,0.12), HUM.steel, 1.1,1.6,3.1);                // right hinge post
      for (let i=0;i<4;i++) {
        const y=0.7+i*0.7;
        put(g, new THREE.BoxGeometry(2.2,0.15,0.08), HUM.steel, 0,y,3.1);                  // horizontal bands
      }
      for (let i=0;i<6;i++) {
        const y=0.5+i*0.5;
        put(g, new THREE.SphereGeometry(0.12,6,6), HUM.brass, -0.8,y,3.15);                // nail heads
        put(g, new THREE.SphereGeometry(0.12,6,6), HUM.brass, 0.8,y,3.15);
      }
      
      // Small slit windows (left/right walls, glowing)
      for (const sx of [-1,1]) {
        put(g, new THREE.BoxGeometry(0.6,1.2,0.2), HUM.glass, sx*3.2,2.4,-2.2);
        put(g, new THREE.BoxGeometry(0.08,1.4,0.15), HUM.brass, sx*3.2,2.4,-2.15);         // mullion
      }
      
      // Small Gothic window (back wall)
      gothWin(g, 0,3.5,-3.0, 0, HUM.glass);
      
      // Bench/workstation (left)
      put(g, new THREE.BoxGeometry(1.4,0.8,0.8), HUM.timberLt, -2.5,0.5,-2.0);
      put(g, new THREE.BoxGeometry(0.08,0.8,0.08), HUM.timber, -3.0,0.5,-2.3);             // leg
      put(g, new THREE.BoxGeometry(0.08,0.8,0.08), HUM.timber, -2.0,0.5,-2.3);             // leg
      
      // Stack of iron ingots (right)
      for (let i=0;i<4;i++) {
        put(g, new THREE.BoxGeometry(0.5,0.4,0.5), HUM.steel, 3.2,0.3+i*0.45,-1.5);
      }
      
      // Faction-colored pennant (brass pole + flag)
      humPennant(g, -3.6,4.2,2.8, owner);
      
      // Additional roof details: ridge ornament
      put(g, new THREE.SphereGeometry(0.16,8,6), HUM.brass, 0,6.95,0);                     // ridge cap
      put(g, new THREE.CylinderGeometry(0.05,0.05,0.7,5), HUM.brass, 0,7.4,0);             // finial spike
      
      // Decorative chain/rope hangers
      put(g, new THREE.BoxGeometry(0.08,1.6,0.08), HUM.steel, -1.5,2.5,-0.5);              // left chain
      put(g, new THREE.BoxGeometry(0.08,1.6,0.08), HUM.steel, 1.5,2.5,-0.5);               // right chain
      
      return shadowAll(g);
    }
    case 'tower': {
      const lvl=tlvl||1, h=7+lvl*1.3;
      // ===== FOUNDATION & PLINTH =====
      put(g, new THREE.CylinderGeometry(2.4,2.9,1.0,8), HUM.quoin, 0,0.5,0, 0,Math.PI/8,0);                  // splayed footing
      put(g, new THREE.TorusGeometry(2.6,0.15,6,22), HUM.brass, 0,1.05,0);                                    // brass foundation ring
      
      // ===== MAIN DRUM - LAYERED STONE CONSTRUCTION =====
      humDrum(g, 0,0, 2.4,2.0, h, HUM.sand);
      
      // Horizontal stone courses with torus rings (more each level)
      for (let i=0;i<lvl+2;i++) put(g, new THREE.TorusGeometry(2.06,0.1,6,18), HUM.sandDk, 0,h*i/(lvl+2),0, Math.PI/2);
      for (let i=0;i<lvl+2;i++) put(g, new THREE.TorusGeometry(2.03,0.04,5,16), HUM.quoin, 0,h*i/(lvl+2)+0.08,0, Math.PI/2);   // ashlar trim rings
      
      // Quoin corners (chamfered dressed stone)
      for (let i=0;i<lvl+2;i++){
        const yy=h*i/(lvl+2);
        for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.3,0.5,0.3), HUM.quoin, sx*2.15,yy,0, 0,0,0);
        for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.3,0.5,0.3), HUM.quoin, 0,yy,sz*2.15, 0,0,0);
      }
      
      // ===== ARROW SLITS - TALL DEFENSIVE WINDOWS =====
      for (let k=0;k<lvl+1;k++){
        const yy=2.4+k*1.4;
        put(g, new THREE.BoxGeometry(0.3,1.2,0.2), HUM.glass, 0,yy,2.06);                                     // front slit
        put(g, new THREE.BoxGeometry(0.3,1.2,0.2), HUM.glass, 0,yy,-2.06);                                    // back slit
        put(g, new THREE.BoxGeometry(0.2,1.2,0.3), HUM.glass, 2.06,yy,0);                                     // side slits
        put(g, new THREE.BoxGeometry(0.2,1.2,0.3), HUM.glass, -2.06,yy,0);
      }
      
      // Arrow slit stone surrounds (darker frame)
      for (let k=0;k<lvl+1;k++){
        const yy=2.4+k*1.4;
        for (const [xx,zz,rx,ry] of [[0,2.06,0,0], [0,-2.06,0,0], [2.06,0,0,Math.PI/2], [-2.06,0,0,Math.PI/2]]){
          put(g, new THREE.BoxGeometry(0.45,1.35,0.25), HUM.sandDk, xx,yy,zz, rx,ry,0);                       // surround
          put(g, new THREE.BoxGeometry(0.55,0.08,0.35), HUM.brass, xx,yy-0.65,zz, rx,ry,0);                   // lintel band
        }
      }
      
      // ===== MAIN ENTRANCE - WOODEN DOOR WITH IRON BANDS =====
      put(g, new THREE.BoxGeometry(1.2,2.2,0.1), HUM.timber, 0,1.5,2.1);                                      // door planks
      for (const yy of [0.8,1.5,2.15]) put(g, new THREE.BoxGeometry(1.35,0.15,0.06), HUM.steel, 0,yy,2.0);    // iron bands across door
      put(g, new THREE.BoxGeometry(0.08,1.0,0.08), HUM.brass, 0.35,1.5,2.0);                                  // brass handle
      put(g, new THREE.BoxGeometry(0.08,1.0,0.08), HUM.brass, -0.35,1.5,2.0);
      put(g, new THREE.BoxGeometry(1.4,0.1,0.15), HUM.sandDk, 0,0.3,2.1);                                     // door sill stone
      put(g, new THREE.BoxGeometry(1.5,0.12,0.25), HUM.quoin, 0,3.7,2.06);                                    // lintel
      
      // Stone doorway frame
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.2,2.5,0.15), HUM.sandDk, sx*0.7,1.5,2.0);      // jamb stones
      
      // ===== MACHICOLATION CORBELS (OVERHANGING PLATFORM FOR DEFENSE) =====
      put(g, new THREE.CylinderGeometry(2.6,2.25,0.7,8), HUM.quoin, 0,h+0.35,0, 0,Math.PI/8,0);
      
      // Corbel brackets under machicolation
      for (let i=0;i<8;i++){
        const a=i/8*Math.PI*2+Math.PI/8, xx=Math.cos(a)*2.3, zz=Math.sin(a)*2.3;
        put(g, new THREE.BoxGeometry(0.4,0.6,0.35), HUM.sandDk, xx,h+0.05,zz, 0,a,0);                         // corbel brackets
      }
      
      // ===== CRENELLATIONS (BATTLEMENT) =====
      battRing(g, 0,h+1.0,0, 2.35, 8, HUM.quoin);
      
      // Thick battlement backing (inner wall of crenel)
      for (let i=0;i<8;i++){
        const a=i/8*Math.PI*2+Math.PI/8, xx=Math.cos(a)*2.15, zz=Math.sin(a)*2.15;
        put(g, new THREE.BoxGeometry(0.35,0.6,0.35), HUM.sandDk, xx,h+0.85,zz, 0,a,0);
      }
      
      // ===== UPPER TIERS - BARTIZANS (CORNER TURRETS) =====
      if (lvl>=3){
        for (let i=0;i<4;i++){
          const a=i/4*Math.PI*2+Math.PI/4, xx=Math.cos(a)*2.2, zz=Math.sin(a)*2.2;
          // Bartizan drum
          put(g, new THREE.CylinderGeometry(0.5,0.55,1.8,8), HUM.sandLt, xx,h+0.5,zz, 0,Math.PI/8,0);
          // Mini arrow slits on bartizans
          for (let j=0;j<2;j++){
            const yy=h+0.3+j*0.8;
            put(g, new THREE.BoxGeometry(0.22,0.6,0.12), HUM.glass, xx+0.32*Math.cos(a),yy,zz+0.32*Math.sin(a));
            put(g, new THREE.BoxGeometry(0.12,0.6,0.22), HUM.glass, xx-0.32*Math.sin(a),yy,zz+0.32*Math.cos(a));
          }
          // Bartizan battlement
          put(g, new THREE.BoxGeometry(0.35,0.5,0.35), HUM.quoin, xx+0.28*Math.cos(a),h+1.45,zz+0.28*Math.sin(a), 0,a,0);
          put(g, new THREE.BoxGeometry(0.35,0.5,0.35), HUM.quoin, xx-0.28*Math.sin(a),h+1.45,zz+0.28*Math.cos(a), 0,a,0);
          // Conical roof on bartizan
          humCone(g, xx,h+1.4,zz, 0.62,1.0, owner);
        }
      }
      
      // ===== MAIN ROOF CONE & FINIAL =====
      if (lvl>=4){
        humCone(g, 0,h+1.3,0, 2.0,2.8, owner);                                                                 // large coned roof
      } else {
        // Smaller conical roof for lower levels
        humCone(g, 0,h+0.8,0, 1.8,1.6, owner);
      }
      
      // ===== ROOF DETAILS & FINIAL ENHANCEMENTS =====
      // Brass rim around roof base (widened)
      put(g, new THREE.TorusGeometry(2.05,0.08,6,20), HUM.brass, 0,h+1.0,0, Math.PI/2);
      
      // Decorative roof shingles (layered cone segments for visual interest)
      for (let ring=0;ring<5;ring++){
        const rr=1.9-ring*0.28, hh=h+1.3+ring*0.35;
        put(g, new THREE.TorusGeometry(rr,0.06,5,16), HUM.roofPL, 0,hh,0, Math.PI/2);
      }
      
      // ===== PENNANTS & FLAGS =====
      for (let i=0;i<lvl;i++){
        const a=i/lvl*Math.PI*2, xx=Math.cos(a)*2.0, zz=Math.sin(a)*2.0;
        humPennant(g, xx, h+1.4, zz, owner);
        // Pennant pole accent (brass band)
        put(g, new THREE.TorusGeometry(0.055,0.015,5,12), HUM.brass, xx,h+0.8,zz, Math.PI/2);
      }
      
      // ===== DECORATIVE ELEMENTS & ATMOSPHERE =====
      // Torch/brazier on platform edge
      put(g, new THREE.CylinderGeometry(0.12,0.15,0.8,6), HUM.steel, 0.9,h+0.5,1.4);                          // torch pole
      put(g, new THREE.ConeGeometry(0.22,0.5,6), MATS.ember, 0.9,h+1.35,1.4);                                 // flame glow
      put(g, new THREE.SphereGeometry(0.25,8,6), MATS.ember, 0.9,h+1.25,1.4);                                 // fire sphere
      
      // Ivy/climbing vines on lower tower (visual liveliness)
      for (let i=0;i<4;i++){
        const a=Math.PI/2+i/4*Math.PI*2, xx=Math.cos(a)*1.8, zz=Math.sin(a)*1.8, yy=2.5;
        for (let j=0;j<3;j++){
          const y=yy+j*1.2;
          put(g, new THREE.BoxGeometry(0.08,0.8,0.06), new THREE.MeshStandardMaterial({ color:'#3d5c2d', roughness:1 }), xx,y,zz);  // vine strand
        }
      }
      
      // ===== WATER GUTTER & WEATHERING =====
      // Brass gutter around battlement
      put(g, new THREE.TorusGeometry(2.38,0.05,6,18), HUM.brass, 0,h+1.15,0, Math.PI/2);
      
      // Stone weathering streaks (darker patches for age)
      for (let i=0;i<6;i++){
        const a=i/6*Math.PI*2, xx=Math.cos(a)*1.5;
        for (let j=0;j<4;j++){
          const yy=1.5+j*1.5;
          put(g, new THREE.BoxGeometry(0.15,1.0,0.08), new THREE.MeshStandardMaterial({ color:'#8a7458', roughness:1 }), xx,yy,0);
        }
      }
      
      // ===== BRANCH EMITTER & LEVEL GEMS =====
      emitter(g, branch, 0, h+1.7, 0.6);
      levelGems(g, branch, lvl, h+(lvl>=4?4.4:2.7), 1.8);
      g.userData.branch=branch;
      return shadowAll(g); }
    case 'spire': {                                                                                          // arcane scholar's tower — honey stone, blue conical roof, floating crystal
      // Base platform
      put(g, new THREE.CylinderGeometry(2.6,2.8,0.8,12), HUM.quoin, 0,0.4,0);                          // plinth
      put(g, new THREE.CylinderGeometry(2.5,2.65,0.3,12), HUM.sandDk, 0,0.95,0);                       // platform step
      // Main drum (octagonal tapered stonework)
      humDrum(g, 0,0, 2.2,2.0, 9.2, HUM.sand);                                                         // octagonal tapered base
      // String courses & bands (horizontal trim layers)
      for (let i=0;i<4;i++) put(g, new THREE.TorusGeometry(2.1-i*0.04,0.12,8,20), HUM.brass, 0,1.2+i*2.3,0, Math.PI/2);  // brass banding
      for (let i=0;i<3;i++) put(g, new THREE.CylinderGeometry(2.15,2.15,0.15,12), HUM.quoin, 0,2.8+i*3.0,0);         // stone string courses
      // Corner quoins (dressed pale stone at octagon edges)
      for (let i=0;i<8;i++){ const a=i/8*Math.PI*2+Math.PI/8; put(g, new THREE.BoxGeometry(0.28,8.8,0.28), HUM.quoin, Math.cos(a)*2.2,4.6,Math.sin(a)*2.2, 0,a,0); }
      // Windows (tall Gothic arches, 4 cardinal points)
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; gothWin(g, Math.cos(a)*1.7,4.2,Math.sin(a)*1.7, a, HUM.glassC); }
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+Math.PI/4; gothWin(g, Math.cos(a)*1.8,6.8,Math.sin(a)*1.8, a, HUM.glass); }
      // Upper drum chamber
      put(g, new THREE.CylinderGeometry(1.85,1.7,1.2,8), HUM.sandLt, 0,9.2,0, 0,Math.PI/8,0);         // cap drum
      put(g, new THREE.CylinderGeometry(1.95,1.8,0.2,12), HUM.quoin, 0,9.8,0);                         // cornice
      // Battlement crown
      battRing(g, 0,10.5,0, 1.7, 10, HUM.quoin);
      // Tall conical roof (blue/red faction-colored slate)
      humCone(g, 0,10.2,0, 1.9,3.2, owner);
      // Upper gable/turret detail
      put(g, new THREE.CylinderGeometry(1.3,1.2,0.6,8), HUM.sandLt, 0,9.1,0, 0,Math.PI/8,0);          // upper octagonal drum
      // Floating crystal crown (rotating, non-shadow-casting)
      const cry = put(g, new THREE.OctahedronGeometry(1.2,0), MATS.crystal, 0,14.0,0);
      cry.castShadow=false;
      g.userData.spin=cry;
      // Orbiting secondary crystals around the main gem
      for (let i=0;i<3;i++){ const a=i/3*6.28+0.5; const orb=put(g, new THREE.SphereGeometry(0.22,8,6), MATS.crystal, Math.cos(a)*1.8,12.8,Math.sin(a)*1.8); orb.castShadow=false; }
      // Brass detail rings around the spire shaft (decorative banding)
      for (let i=0;i<5;i++) put(g, new THREE.TorusGeometry(2.08-i*0.06,0.08,7,16), HUM.brass, 0,1.5+i*1.9,0, Math.PI/2);
      // Portal/door at base (facing +Z)
      put(g, new THREE.BoxGeometry(1.0,2.2,0.35), HUM.timberLt, 0,1.3,2.3);                            // door frame
      put(g, new THREE.CylinderGeometry(0.5,0.5,0.35,8,1,false,0,Math.PI), HUM.timberLt, 0,2.3,2.3, Math.PI/2,0,0);  // arched top
      for (let i=0;i<3;i++) put(g, new THREE.SphereGeometry(0.08,6,6), HUM.brass, -0.25+i*0.25,1.3,2.45);          // brass studs
      // Lead trim accent above door
      put(g, new THREE.BoxGeometry(1.5,0.15,0.4), HUM.lead, 0,3.6,2.3);
      // Side turrets (smaller octagonal towers)
      for (const sx of [-1,1]){
        humDrum(g, sx*1.8,1.1, 0.8,0.7, 6.5, HUM.sand);                                                // mini drum
        put(g, new THREE.CylinderGeometry(0.75,0.75,0.12,8), HUM.quoin, sx*1.8,6.8,1.1);              // crenellation base
        battRing(g, sx*1.8,7.3,1.1, 0.65, 5, HUM.quoin);                                               // mini battlements
        humCone(g, sx*1.8,7.8,1.1, 0.75,1.4, owner);                                                   // mini conical roof
      }
      // Pennant flags (faction colored)
      humPennant(g, 0,10.0,1.6, owner);
      humPennant(g, 1.5,7.8,-0.8, owner);
      humPennant(g, -1.5,7.8,-0.8, owner);
      // Tower emitter (for branch types: cannon/tesla/flame/beacon)
      
      // Level gems floating around the tower (shows upgrade level at a glance)
      
      // Atmospheric glow light (warm cyan-blue for arcane power)
      g.userData.glow=new THREE.Object3D();
      g.userData.glow.position.y=13.0;
      g.add(g.userData.glow);
      return shadowAll(g); }
    case 'wall': {
      put(g, new THREE.BoxGeometry(7.4,5.4,3.0), HUM.sand, 0,2.7,0);                                         // square so it tiles on the grid
      put(g, new THREE.BoxGeometry(7.6,0.5,3.2), HUM.quoin, 0,0.25,0);                                       // base course
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.55,5.4,3.0), HUM.quoin, sx*3.6,2.7,0);          // dressed ends
      put(g, new THREE.BoxGeometry(7.7,0.45,3.3), HUM.quoin, 0,5.6,0);                                       // wall-walk cap
      battRow(g, 0,6.2,1.45, 7.4, 5, HUM.quoin); battRow(g, 0,6.2,-1.45, 7.4, 5, HUM.quoin);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.3,1.0,0.2), HUM.glass, sx*1.8,3.4,1.52);        // arrow slits
      return shadowAll(g); }
    case 'gate': {
      for (const sx of [-1,1]){ humDrum(g, sx*3.3,0, 1.7,1.5,8, HUM.sand);
        for (let i=1;i<4;i++) put(g, new THREE.TorusGeometry(1.55,0.1,6,16), HUM.sandDk, sx*3.3,8*i/4,0, Math.PI/2);
        battRing(g, sx*3.3,8.4,0, 1.6, 8, HUM.quoin); humCone(g, sx*3.3,8.2,0, 1.9,2.8, owner);
        gothWin(g, sx*3.3,5.0,1.5, 0, HUM.glass); humPennant(g, sx*3.3,8.8,1.4, owner); }
      put(g, new THREE.BoxGeometry(4.6,6.4,1.4), HUM.sandLt, 0,3.2,0);                                       // gatehouse block
      put(g, new THREE.BoxGeometry(4.8,0.5,1.6), HUM.quoin, 0,6.6,0); battRow(g, 0,7.0,0, 4.6, 4, HUM.quoin);
      put(g, new THREE.BoxGeometry(3.4,4.6,0.5), HUM.timberLt, 0,2.7,0.6);                                   // portcullis door
      put(g, new THREE.CylinderGeometry(1.7,1.7,0.5,12,1,false,0,Math.PI), HUM.timberLt, 0,5.0,0.6, Math.PI/2, Math.PI/2,0);
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(3.4,0.12,0.12), HUM.brass, 0,1.6+i*1.3,0.86);        // iron bands
      for (let i=0;i<4;i++) put(g, new THREE.BoxGeometry(0.12,4.6,0.12), HUM.brass, -1.2+i*0.8,2.7,0.86);
      return shadowAll(g); }
  }
  return null;
}

// original procedural buildings per race (no third-party model packs)
function buildingDiscR(type){
  if (type==='keep') return 7.5;
  if (type==='wall' || type==='gate') return 2.8;
  if (type==='tower' || type==='spire' || type==='shrine') return 5.0;
  return 6.0;                                                // barracks / farm / forge footprints
}
export function makeBuilding(type, owner, branch, tlvl, race){
  const g = buildBuildingMesh(type, owner, branch, tlvl, race);
  return addContactShadow(g, buildingDiscR(type));
}
function buildBuildingMesh(type, owner, branch, tlvl, race){
  if (race==='orc'){ const m = makeOrcBuilding(type, owner, branch, tlvl); if (m) return m; }
  if (race==='elf'){ const m = makeElfBuilding(type, owner, branch, tlvl); if (m) return m; }
  const hm = makeHumanBuilding(type, owner, branch, tlvl); if (hm) return hm;
  switch (type){
    case 'keep': return makeKeep(owner);
    case 'barracks': return makeBarracks(owner);
    case 'farm': return makeFarm(owner);
    case 'forge': return makeForge(owner);
    case 'tower': return makeTower(owner, branch||'dart');
    case 'spire': return makeSpire(owner);
    case 'shrine': return makeShrine(owner, race);
    case 'wall': return makeWall(owner);
    case 'gate': return makeGate(owner);
    default: return makeForge(owner);
  }
}
export function makeGate(owner){
  const g = new THREE.Group();
  for (const sx of [-1,1]){ g.add(meshAt(new THREE.BoxGeometry(2.2,7,4), M.stone, sx*3.2,3.5,0)); coneRoof(g, sx*3.2,8.3,0, 1.5,2.4, owner); }
  g.add(meshAt(new THREE.BoxGeometry(4.5,5,1.2), M.wood, 0,2.5,0));
  return shadowAll(g);
}

// ---------------- UNITS ----------------
function unitDiscR(type){
  if (type==='catapult' || type==='ballista') return 2.0;
  if (type==='behemoth' || type==='creep') return 1.6;
  if (type==='hero') return 1.3;                              // hero rigs are ~1.5× scaled → disc reads proportionally bigger
  return 1.2;
}
export function makeUnit(type, owner, heroClass, race){
  const g = buildUnitMesh(type, owner, heroClass, race);
  if (g && type!=='galewing') addContactShadow(g, unitDiscR(type));   // fliers cast their shadow on the ground below, not at the mesh origin
  return g;
}
function buildUnitMesh(type, owner, heroClass, race){
  if (type==='galewing') return shadowAll(galewing(new THREE.Group(), owner, fac(owner)));
  // real animated 3D character for humanoids (falls back to primitives if assets aren't loaded yet)
  if (assetsReady() && HUMANOID.includes(type)) return makeCharacter(type, owner, heroClass, race);
  const g = new THREE.Group();
  const col = fac(owner);
  if (type==='catapult' || type==='ballista') return shadowAll(catapult(g, owner, col));   // ballista reuses the siege-engine mesh
  if (type==='hero') return shadowAll(hero(g, owner, col));
  // humanoid
  g.add(meshAt(new THREE.CapsuleGeometry(0.55,1.0,4,10), col, 0,1.15,0));
  const belt = meshAt(new THREE.TorusGeometry(0.56,0.09,6,14), M.gold, 0,1.0,0); belt.rotation.x=Math.PI/2; g.add(belt);
  g.add(meshAt(new THREE.SphereGeometry(0.42,12,10), M.skin, 0,2.25,0));

  if (type==='soldier' || type==='knight'){
    g.add(meshAt(new THREE.SphereGeometry(0.46,12,8,0,Math.PI*2,0,Math.PI*0.55), M.steel, 0,2.42,0));
    g.add(meshAt(new THREE.TorusGeometry(0.44,0.05,4,14), M.gold, 0,2.3,0));
    const plume = meshAt(new THREE.ConeGeometry(0.16,0.7,6), col, 0,2.95,0); g.add(plume);
    const sw = meshAt(new THREE.BoxGeometry(0.12,1.7,0.12), M.steel, 0.78,1.7,0.2); sw.rotation.z=-0.35; g.add(sw);
    g.add(meshAt(new THREE.BoxGeometry(0.5,0.12,0.12), M.gold, 0.75,1.0,0.2));
    if (type==='knight'){
      const sh = meshAt(new THREE.CylinderGeometry(0.6,0.6,0.12,16), col, -0.72,1.2,0.15); sh.rotation.z=Math.PI/2; g.add(sh);
      const shr = meshAt(new THREE.TorusGeometry(0.55,0.05,4,16), M.gold, -0.78,1.2,0.15); shr.rotation.z=Math.PI/2; g.add(shr);
      g.add(meshAt(new THREE.SphereGeometry(0.15,8,6), M.gold, -0.82,1.2,0.15));
    }
  } else if (type==='archer'){
    const hood = meshAt(new THREE.SphereGeometry(0.46,12,8,0,Math.PI*2,0,Math.PI*0.6),
      new THREE.MeshStandardMaterial({color:'#2f5a3a',roughness:0.9}), 0,2.4,0); g.add(hood);
    // bow
    const bow = meshAt(new THREE.TorusGeometry(0.8,0.06,6,14,Math.PI*1.1), M.woodLt, -0.7,1.5,0.2); bow.rotation.y=Math.PI/2; g.add(bow);
  } else if (type==='worker'){
    g.add(meshAt(new THREE.ConeGeometry(0.55,0.42,12), new THREE.MeshStandardMaterial({color:'#caa24e',roughness:1}), 0,2.5,0));
    const pick = meshAt(new THREE.BoxGeometry(0.1,1.4,0.1), M.wood, 0.6,1.7,0.1); pick.rotation.z=-0.4; g.add(pick);
    const wph = meshAt(new THREE.BoxGeometry(0.6,0.12,0.12), M.steel, 0.72,2.35,0.1); wph.rotation.z=0.5; g.add(wph);
  } else if (type==='mage'){
    g.add(meshAt(new THREE.ConeGeometry(0.5,1.1,12), new THREE.MeshStandardMaterial({color:'#2f4e9e',roughness:0.7}), 0,2.85,0));
    g.add(meshAt(new THREE.CylinderGeometry(0.06,0.06,2.2,6), M.wood, 0.7,1.5,0.1));
    const orb = meshAt(new THREE.SphereGeometry(0.24,12,10), M.crystal, 0.7,2.15,0.1); g.add(orb);
    g.userData.orb = orb;
  } else if (type==='cleric'){
    // white robe over the faction body + hood + healing staff
    g.add(meshAt(new THREE.CylinderGeometry(0.5,0.78,1.5,10), new THREE.MeshStandardMaterial({color:'#eef1f6',roughness:0.85}), 0,1.0,0));
    g.add(meshAt(new THREE.SphereGeometry(0.46,12,8,0,Math.PI*2,0,Math.PI*0.6), new THREE.MeshStandardMaterial({color:'#dfe4ec',roughness:0.9}), 0,2.4,0));
    g.add(meshAt(new THREE.BoxGeometry(0.16,0.6,0.05), M.gold, 0,1.35,0.4));   // gold cross on chest
    g.add(meshAt(new THREE.BoxGeometry(0.4,0.16,0.05), M.gold, 0,1.45,0.4));
    g.add(meshAt(new THREE.CylinderGeometry(0.06,0.06,2.3,6), M.wood, 0.7,1.5,0.1));
    const heal = new THREE.MeshStandardMaterial({ color:'#cfffe0', emissive:'#3fe08a', emissiveIntensity:2.2, roughness:0.3 });
    const orb = meshAt(new THREE.SphereGeometry(0.24,12,10), heal, 0.7,2.2,0.1); g.add(orb); g.userData.orb=orb;
    const gl = new THREE.PointLight('#5fe0a0', 1.6, 7); gl.position.set(0.7,2.2,0.1); g.add(gl);
  }
  return shadowAll(g);
}
function catapult(g, owner, col){
  g.add(meshAt(new THREE.BoxGeometry(2.6,0.6,1.6), M.wood, 0,0.9,0));
  for (const sx of [-1,1]){ const wl = meshAt(new THREE.CylinderGeometry(0.55,0.55,0.4,12), M.woodLt, sx*1.0,0.55,0); wl.rotation.x=Math.PI/2; g.add(wl); }
  g.add(meshAt(new THREE.BoxGeometry(2.4,0.25,0.25), col, 0,1.25,0));
  const arm = meshAt(new THREE.BoxGeometry(0.18,3.0,0.18), M.woodLt, 0,2.4,0); arm.rotation.x=-0.5; g.add(arm);
  g.add(meshAt(new THREE.SphereGeometry(0.45,10,8), M.stoneDk, 0,3.9,0.8));
  g.userData.arm = arm;
  return g;
}
// flying scout/striker — a winged drake. Body sits ~y1.5; sim lifts the whole group by flyH.
function galewing(g, owner, col){
  const body = meshAt(new THREE.CapsuleGeometry(0.5,1.3,4,10), col, 0,1.5,-0.1); body.rotation.x=Math.PI/2; g.add(body);
  g.add(meshAt(new THREE.SphereGeometry(0.42,12,10), col, 0,1.7,0.95));            // head
  const beak = meshAt(new THREE.ConeGeometry(0.16,0.5,8), M.gold, 0,1.66,1.45); beak.rotation.x=-Math.PI/2; g.add(beak);
  for (const sx of [-1,1]) g.add(meshAt(new THREE.SphereGeometry(0.07,8,6), M.crystal, sx*0.16,1.82,1.18));  // glowing eyes
  const tail = meshAt(new THREE.ConeGeometry(0.3,1.2,6), col, 0,1.45,-1.25); tail.rotation.x=Math.PI/2; g.add(tail);
  const wmat = new THREE.MeshStandardMaterial({ color: owner===0?'#bfe0ff':'#ffc2b0', roughness:0.7, side:THREE.DoubleSide });
  const wings = [];
  for (const sx of [-1,1]){
    const w = new THREE.Mesh(new THREE.PlaneGeometry(2.7,1.4), wmat);
    w.position.set(sx*1.55,1.7,-0.05); w.rotation.y = sx*0.22; w.rotation.z = sx*-0.35;
    g.add(w); wings.push(w);
  }
  g.userData.wings = wings; g.userData.wbase = wings.map(w => w.rotation.z); g.userData.t = 0;
  return g;
}
function hero(g, owner, col){
  const cape = meshAt(new THREE.PlaneGeometry(1.5,2.3), new THREE.MeshStandardMaterial({ color: owner===0?'#2f63c0':'#a8341c', side:THREE.DoubleSide, roughness:0.85 }), 0,1.6,-0.5); g.add(cape);
  g.add(meshAt(new THREE.CapsuleGeometry(0.62,1.25,4,12), col, 0,1.4,0));
  const belt = meshAt(new THREE.TorusGeometry(0.64,0.1,6,16), M.gold, 0,1.2,0); belt.rotation.x=Math.PI/2; g.add(belt);
  for (const sx of [-1,1]) g.add(meshAt(new THREE.SphereGeometry(0.34,12,8), M.gold, sx*0.72,2.05,0));
  g.add(meshAt(new THREE.SphereGeometry(0.45,14,12), M.skin, 0,2.65,0));
  g.add(meshAt(new THREE.CylinderGeometry(0.5,0.5,0.28,10,1,true), M.gold, 0,3.0,0));
  for (let i=0;i<5;i++){ const a=i/5*Math.PI*2; g.add(meshAt(new THREE.ConeGeometry(0.08,0.25,4), M.gold, Math.cos(a)*0.5,3.2,Math.sin(a)*0.5)); }
  const bladeMat = new THREE.MeshStandardMaterial({ color:'#eaf4ff', emissive: owner===0?'#5aa0ff':'#ff7a4a', emissiveIntensity:1.7, roughness:0.3, metalness:0.4 });
  const blade = meshAt(new THREE.BoxGeometry(0.16,2.4,0.16), bladeMat, 0.98,2.1,0.25); blade.rotation.z=-0.25; g.add(blade);
  g.add(meshAt(new THREE.BoxGeometry(0.6,0.14,0.22), M.gold, 0.92,1.0,0.25));
  const glow = new THREE.PointLight(owner===0?'#6ab0ff':'#ff7a4a', 2.6, 9); glow.position.set(0,2,0); g.add(glow);
  g.scale.setScalar(1.18 * 1.5);   // heroes ~50% bigger so they read at a glance
  return g;
}
// battle-damage crack marks — dark fracture lines that climb the structure as it loses HP (revealed in tiers).
const DMG_DIM = { keep:[13,7.5], tower:[16,3], spire:[14,3], barracks:[7.5,5.5], farm:[5,5.5], forge:[7.5,5.5], shrine:[5.3,3.4], wall:[6,3], gate:[8,4] };
export function damageMarks(type){
  const [h, r] = DMG_DIM[type] || [9, 4.5];
  const g = new THREE.Group(); g.name = 'damage';
  const mat = new THREE.MeshBasicMaterial({ color:'#0e0a07' });
  for (let i=0;i<6;i++){
    const len = (0.32 + (i%3)*0.16) * h;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, len, 0.16), mat);
    const ang = (i/6)*Math.PI*2 + 0.5;
    m.position.set(Math.sin(ang)*r*0.95, h*(0.18 + ((i*0.13)%0.55)), Math.cos(ang)*r*0.95);
    m.rotation.set((i%2?0.5:-0.45), ang, (i%2?-0.5:0.5));   // jagged, angled across the surface
    m.visible = false;
    g.add(m);
  }
  return g;
}
// floating gold chevrons above a unit showing veterancy rank
export function markVeterancy(mesh, vet){
  const old = mesh.getObjectByName('vetmark'); if (old) mesh.remove(old);
  if (!vet || vet<=0) return;
  const grp = new THREE.Group(); grp.name='vetmark';
  const mat = new THREE.MeshStandardMaterial({ color:'#f6c453', emissive:'#9a7418', emissiveIntensity:0.7, roughness:0.4, metalness:0.6 });
  for (let i=0;i<vet;i++){ const ch = new THREE.Mesh(new THREE.ConeGeometry(0.24,0.13,4), mat); ch.rotation.x=Math.PI; ch.position.set(0, 3.0 + i*0.24, 0); grp.add(ch); }
  mesh.add(grp);
}

// ---------------- RESOURCE NODES ----------------
export function makeGoldNode(rich){
  const g = new THREE.Group();
  const rock = new THREE.MeshStandardMaterial({ color:'#5b5246', roughness:1 });
  const rockDk = new THREE.MeshStandardMaterial({ color:'#41392f', roughness:1 });
  const dark = new THREE.MeshStandardMaterial({ color:'#16110a', roughness:1 });
  const coreM = new THREE.MeshStandardMaterial({ color:'#ffe07a', emissive:'#ffc23a', emissiveIntensity:1.6, metalness:0.6, roughness:0.25 });
  // clustered rocky mound
  put(g, new THREE.DodecahedronGeometry(2.4,0), rock, 0,1.6,0, 0.3,0.5,0.2);
  put(g, new THREE.DodecahedronGeometry(1.6,0), rockDk, 1.8,1.0,0.5, 0.6,1.0,0.4);
  put(g, new THREE.DodecahedronGeometry(1.5,0), rock, -1.7,1.1,-0.7, 0.2,2.0,0.5);
  put(g, new THREE.DodecahedronGeometry(1.2,0), rockDk, 0.4,2.7,-1.1, 0.8,0.3,0.6);
  put(g, new THREE.DodecahedronGeometry(0.9,0), rock, -0.6,2.4,1.0, 0.4,1.4,0.2);
  // gold ore chunks embedded in the rock
  for (let i=0;i<11;i++){ const a=i/11*Math.PI*2, r=1.5+((i*7)%3)*0.35, y=0.9+((i*5)%4)*0.7;
    put(g, new THREE.IcosahedronGeometry(0.32,0), M.gold_ore, Math.cos(a)*r, y, Math.sin(a)*r, a,i,a*0.5); }
  // glowing gold seam
  put(g, new THREE.OctahedronGeometry(0.5,0), coreM, 0.3,1.9,1.5, 0.4,0.6,0);
  put(g, new THREE.OctahedronGeometry(0.34,0), coreM, -1.2,1.7,1.0, 0,1,0.4);
  // timber mine-entrance frame at the front (+z) with a dark adit
  for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.36,2.4,0.42), M.wood, sx*1.0,1.2,2.35);
  put(g, new THREE.BoxGeometry(2.7,0.42,0.46), M.wood, 0,2.45,2.35);
  put(g, new THREE.BoxGeometry(2.9,0.3,0.5), M.woodLt, 0,2.7,2.3, 0,0,0);
  put(g, new THREE.BoxGeometry(1.8,2.05,0.3), dark, 0,1.1,2.5);
  // support beams + rail sleepers leading out
  for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(1.6,0.1,0.18), M.woodLt, 0,0.12,2.9+i*0.7);
  for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.08,0.1,2.0), M.steel, sx*0.55,0.2,3.3);
  // scattered gold nuggets + ore at base
  for (let i=0;i<8;i++){ const a=i/8*Math.PI*2+0.3; put(g, new THREE.IcosahedronGeometry(0.17,0), M.gold, Math.cos(a)*2.7, 0.18, Math.sin(a)*2.7, a,i,0); }
  // a pickaxe leaning on the frame
  put(g, new THREE.CylinderGeometry(0.06,0.06,1.8,6), M.woodLt, 1.45,0.9,2.6, 0.3,0,0.18);
  put(g, new THREE.BoxGeometry(0.72,0.14,0.14), M.steel, 1.62,1.74,2.6, 0,0,0.3);
  // a wooden ore minecart sitting on the rails, heaped with gold
  const cartM = new THREE.MeshStandardMaterial({ color:'#6b4a2b', roughness:0.95 });
  put(g, new THREE.BoxGeometry(1.1,0.6,0.8), cartM, -0.55,0.6,3.4);
  for (const [cx,cz] of [[-1.05,3.0],[-1.05,3.8],[-0.05,3.0],[-0.05,3.8]]){ const w=put(g, new THREE.CylinderGeometry(0.2,0.2,0.1,10), M.steel, cx,0.25,cz, 0,0,Math.PI/2); }
  for (let i=0;i<5;i++){ const a=i/5*Math.PI*2; put(g, new THREE.IcosahedronGeometry(0.16,0), M.gold_ore, -0.55+Math.cos(a)*0.28,0.95,3.4+Math.sin(a)*0.2, a,i,0); }
  // a hanging miner's lantern by the entrance, warm glow
  const lanternM = new THREE.MeshStandardMaterial({ color:'#ffd98a', emissive:'#ffb84d', emissiveIntensity:2.0, roughness:0.3 });
  put(g, new THREE.CylinderGeometry(0.04,0.04,0.55,5), M.steel, -1.35,2.0,2.55);
  put(g, new THREE.BoxGeometry(0.22,0.3,0.22), lanternM, -1.35,1.6,2.55);
  { const ll = new THREE.PointLight('#ffb84d', 1.1, 6); ll.position.set(-1.35,1.6,2.55); g.add(ll); }
  if (rich){   // super-mine: bigger + a glowing gold crystal cluster so it reads at a glance
    g.scale.setScalar(1.5);
    const cm = new THREE.MeshStandardMaterial({ color:'#ffe07a', emissive:'#ffc23a', emissiveIntensity:2.2, metalness:0.6, roughness:0.2 });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.0,0), cm); crystal.position.y=4.0; crystal.castShadow=false; g.add(crystal);
    for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; const sh=new THREE.Mesh(new THREE.OctahedronGeometry(0.42,0), cm); sh.position.set(Math.cos(a)*1.2,3.4,Math.sin(a)*1.2); sh.castShadow=false; g.add(sh); }
  }
  return shadowAll(g);
}
export function makeTreeNode(){
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color:'#5a3f28', roughness:1 });
  const barkDk = new THREE.MeshStandardMaterial({ color:'#42301f', roughness:1 });
  const ring = new THREE.MeshStandardMaterial({ color:'#caa86a', roughness:1 });
  const L1 = new THREE.MeshStandardMaterial({ color:'#2f6a32', roughness:1 });
  const L2 = new THREE.MeshStandardMaterial({ color:'#3c7a3e', roughness:1 });
  const L3 = new THREE.MeshStandardMaterial({ color:'#27572a', roughness:1 });
  const L4 = new THREE.MeshStandardMaterial({ color:'#4f8a45', roughness:1 });   // lit highlight foliage
  function tree(x,z,sc,lm){
    put(g, new THREE.CylinderGeometry(0.3*sc,0.5*sc,3.2*sc,7), bark, x,1.6*sc,z);
    for (let k=0;k<3;k++) put(g, new THREE.BoxGeometry(0.09,0.7*sc,0.09), barkDk, x+(k-1)*0.18*sc,1.4*sc,z+0.2*sc);   // bark grooves
    // flared roots gripping the soil
    for (let r=0;r<5;r++){ const a=r/5*Math.PI*2; put(g, new THREE.ConeGeometry(0.16*sc,0.7*sc,5), bark, x+Math.cos(a)*0.42*sc,0.3*sc,z+Math.sin(a)*0.42*sc, Math.PI/2.4, a, 0); }
    // a couple of side branches poking through the canopy
    for (const bx of [-1,1]) put(g, new THREE.CylinderGeometry(0.06*sc,0.1*sc,1.1*sc,5), barkDk, x+bx*0.5*sc,3.0*sc,z, 0,0,bx*0.7);
    put(g, new THREE.ConeGeometry(1.95*sc,2.6*sc,9), lm, x,3.7*sc,z);
    put(g, new THREE.ConeGeometry(1.5*sc,2.2*sc,9), lm, x,5.0*sc,z);
    put(g, new THREE.ConeGeometry(1.0*sc,1.7*sc,9), lm, x,6.3*sc,z);
    // dappled highlight clumps on the sunny side
    for (let c=0;c<4;c++){ const a=c/4*Math.PI*2; put(g, new THREE.IcosahedronGeometry(0.42*sc,0), L4, x+Math.cos(a)*1.1*sc,4.2*sc+ (c%2)*0.9*sc,z+Math.sin(a)*1.1*sc); }
    put(g, new THREE.ConeGeometry(0.4*sc,0.7*sc,7), lm, x,7.4*sc,z);   // pointed crown tip
  }
  tree(0,0,1.0,L1); tree(2.1,1.2,0.72,L2); tree(-1.7,1.5,0.82,L3); tree(0.6,-2.2,0.6,L4);
  // a felled stump with cut rings (lumber tell)
  put(g, new THREE.CylinderGeometry(0.62,0.72,0.62,9), bark, 1.5,0.31,-1.9);
  put(g, new THREE.CylinderGeometry(0.6,0.6,0.05,9), ring, 1.5,0.64,-1.9);
  // a stack of cut logs
  for (let i=0;i<3;i++) put(g, new THREE.CylinderGeometry(0.22,0.22,2.0,7), bark, -1.2+(i%2)*0.46,0.22+Math.floor(i/2)*0.42,-2.3, Math.PI/2,0,0.05);
  for (let i=0;i<3;i++) put(g, new THREE.CylinderGeometry(0.2,0.2,0.06,7), ring, (i%2?-0.74:-0.28),0.22+Math.floor(i/2)*0.42,-1.32, 0,0,0);
  // an axe buried in the stump
  put(g, new THREE.CylinderGeometry(0.055,0.055,1.3,6), M.woodLt, 1.5,1.05,-1.9, 0.34);
  put(g, new THREE.BoxGeometry(0.5,0.13,0.12), M.steel, 1.66,1.55,-1.9, 0,0,0.5);
  // low bushes / undergrowth
  for (let i=0;i<5;i++){ const a=i/5*Math.PI*2; put(g, new THREE.SphereGeometry(0.5,8,6), i%2?L3:L2, Math.cos(a)*2.7,0.42,Math.sin(a)*2.7); }
  // mossy rocks tucked between the roots
  const moss = new THREE.MeshStandardMaterial({ color:'#6b6256', roughness:1 });
  for (const [rx,rz,rs] of [[-2.4,-0.6,0.55],[2.6,-1.0,0.42],[-0.4,2.6,0.48]]) put(g, new THREE.DodecahedronGeometry(rs,0), moss, rx,rs*0.6,rz, 0.4,1.1,0.2);
  // little red toadstools (storybook detail)
  const capM = new THREE.MeshStandardMaterial({ color:'#c0392b', roughness:0.7 });
  const stemM = new THREE.MeshStandardMaterial({ color:'#efe6cf', roughness:0.9 });
  for (const [mx,mz,ms] of [[-1.0,-1.6,1],[-0.6,-1.9,0.7],[2.0,-0.4,0.8]]){
    put(g, new THREE.CylinderGeometry(0.07*ms,0.09*ms,0.34*ms,6), stemM, mx,0.17*ms,mz);
    put(g, new THREE.SphereGeometry(0.18*ms,8,6,0,Math.PI*2,0,Math.PI*0.55), capM, mx,0.36*ms,mz); }
  // fern fronds — thin angled blades
  const fernM = new THREE.MeshStandardMaterial({ color:'#356b34', roughness:1, side:THREE.DoubleSide });
  for (let i=0;i<6;i++){ const a=i/6*Math.PI*2; const fx=Math.cos(a)*1.6, fz=Math.sin(a)*1.6;
    const f=put(g, new THREE.ConeGeometry(0.12,1.1,4), fernM, fx,0.55,fz, 0.5,a,0); }
  return shadowAll(g);
}


// ---------------- GHOST (placement preview) ----------------
export function makeGhost(maker, owner){
  const g = maker(owner);
  g.traverse(c => { if (c.isMesh){ c.castShadow=false; c.receiveShadow=false;
    c.material = c.material.clone(); c.material.transparent=true; c.material.opacity=0.5; c.material.depthWrite=false; }});
  return g;
}
export function tintGhost(g, ok){
  g.traverse(c => { if (c.isMesh){ c.material.color.set(ok ? '#8fffae' : '#ff7a6a'); c.material.emissive && c.material.emissive.set('#000'); }});
}

// capturable Arcane Obelisk — type-colored crystal pillar + an owner-colored base ring
export function makeObelisk(color){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.CylinderGeometry(1.8,2.2,1.1,8), M.stoneDk, 0,0.55,0));
  g.add(meshAt(new THREE.CylinderGeometry(0.7,0.95,7,6), M.stone, 0,4.6,0));
  for (let i=1;i<4;i++){ const b=meshAt(new THREE.TorusGeometry(0.8,0.07,4,12), M.gold, 0,1.6+i*1.7,0); b.rotation.x=Math.PI/2; g.add(b); }
  const cmat = new THREE.MeshStandardMaterial({ color, emissive:color, emissiveIntensity:1.7, roughness:0.2, metalness:0.3 });
  const cry = new THREE.Mesh(new THREE.OctahedronGeometry(1.15,0), cmat); cry.position.y=9.1; cry.castShadow=false; g.add(cry);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.4,3.1,28),
    new THREE.MeshBasicMaterial({ color:'#8a8a8a', transparent:true, opacity:0.7, side:THREE.DoubleSide, depthWrite:false }));
  ring.rotation.x=-Math.PI/2; ring.position.y=0.12; g.add(ring);
  g.userData.spin = cry; g.userData.ownerRing = ring;
  return shadowAll(g);
}

// decorative ancient warrior statue on a stepped pedestal — weathered stone with moss (pure scenery, no gameplay)
export function makeStatue(seed=0){
  const g = new THREE.Group();
  const moss = new THREE.MeshStandardMaterial({ color:'#5a6e3a', roughness:1 });
  // stepped pedestal
  g.add(meshAt(new THREE.BoxGeometry(3.6,0.6,3.6), M.stoneDk, 0,0.3,0));
  g.add(meshAt(new THREE.BoxGeometry(2.8,0.5,2.8), M.stone,   0,0.85,0));
  g.add(meshAt(new THREE.BoxGeometry(2.1,0.4,2.1), M.stoneDk, 0,1.3,0));
  // legs + skirt
  for (const s of [-1,1]) g.add(meshAt(new THREE.CylinderGeometry(0.3,0.34,2.2,8), M.stone, s*0.42,2.6,0));
  g.add(meshAt(new THREE.BoxGeometry(1.2,0.5,0.8), M.stoneDk, 0,3.6,0));
  // torso + chest plate
  g.add(meshAt(new THREE.CylinderGeometry(0.6,0.72,1.7,8), M.stone, 0,4.55,0));
  g.add(meshAt(new THREE.BoxGeometry(0.7,0.7,0.16), M.stoneDk, 0,4.7,0.46));
  // shoulders + straight arms resting on the sword
  for (const s of [-1,1]) g.add(meshAt(new THREE.SphereGeometry(0.4,10,8), M.stone, s*0.72,5.3,0));
  for (const s of [-1,1]) g.add(meshAt(new THREE.CylinderGeometry(0.2,0.22,1.9,8), M.stone, s*0.5,4.2,0.4));
  // head + plumed helm
  g.add(meshAt(new THREE.SphereGeometry(0.34,12,10), M.stone, 0,5.85,0));
  g.add(meshAt(new THREE.SphereGeometry(0.36,12,8,0,Math.PI*2,0,Math.PI*0.6), M.stoneDk, 0,5.95,0));
  g.add(meshAt(new THREE.ConeGeometry(0.16,0.7,6), M.stone, 0,6.45,0));
  // a planted greatsword in front (blade point down) + gilt accents
  g.add(meshAt(new THREE.BoxGeometry(0.2,3.0,0.12), M.stoneDk, 0,3.5,0.7));
  g.add(meshAt(new THREE.BoxGeometry(0.95,0.18,0.22), M.stone, 0,5.0,0.7));
  g.add(meshAt(new THREE.SphereGeometry(0.15,8,6), M.gold, 0,5.25,0.7));
  // weathering: moss patches
  g.add(meshAt(new THREE.BoxGeometry(0.8,0.1,0.8), moss, 0.5,1.55,0.3));
  g.add(meshAt(new THREE.SphereGeometry(0.2,8,6), moss, -0.5,3.9,0.42));
  g.add(meshAt(new THREE.SphereGeometry(0.16,8,6), moss, 0.55,4.9,0.1));
  return shadowAll(g);
}

// dropped hero item — a floating glowing crystal on a glow ring
export function makePickup(item){
  const g = new THREE.Group();
  const col = item.boss ? '#c79bff' : '#ffe07a';
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(item.boss?0.9:0.62, 0),
    new THREE.MeshStandardMaterial({ color:col, emissive:col, emissiveIntensity:1.9, metalness:0.4, roughness:0.18 }));
  gem.position.y = 1.5; g.add(gem);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7,1.05,22),
    new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.5, side:THREE.DoubleSide, depthWrite:false }));
  ring.rotation.x=-Math.PI/2; ring.position.y=0.12; g.add(ring);
  g.userData.spin = gem;
  return g;
}

// rally point flag (shown at a selected production building's gather point)
export function makeRallyFlag(){
  const g = new THREE.Group();
  g.add(meshAt(new THREE.CylinderGeometry(0.09,0.09,4.2,6), M.gold, 0,2.1,0));
  const flag = meshAt(new THREE.PlaneGeometry(1.3,0.75),
    new THREE.MeshStandardMaterial({ color:'#5ab0ff', emissive:'#1c3e72', emissiveIntensity:0.5, side:THREE.DoubleSide, roughness:0.7 }), 0.62,3.5,0);
  g.add(flag);
  const base = new THREE.Mesh(new THREE.RingGeometry(0.5,0.8,18),
    new THREE.MeshBasicMaterial({ color:'#7fd0ff', transparent:true, opacity:0.6, side:THREE.DoubleSide, depthWrite:false }));
  base.rotation.x=-Math.PI/2; base.position.y=0.1; g.add(base);
  return g;
}

// selection ring under a unit/building
export function selectionRing(owner, r=1.1){
  const col = owner===0 ? '#9fe0ff' : owner===1 ? '#ffb088' : '#cda6e8';
  const grp = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(r*0.8, r, 40),     // bright crisp inner ring (additive → glows against terrain)
    new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:1.0, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending }));
  const glow = new THREE.Mesh(new THREE.RingGeometry(r, r*1.28, 40),    // soft outer halo
    new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.26, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending }));
  grp.add(ring, glow); grp.rotation.x = -Math.PI/2; grp.position.y = 0.08; grp.visible = false;
  return grp;
}

function meshAt(geo, mat, x, y, z){ const m = new THREE.Mesh(geo, mat); m.position.set(x,y,z); return m; }
