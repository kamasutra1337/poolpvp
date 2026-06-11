// models.js — 3D mesh factories for the kingdom: buildings, units, resource nodes, ghosts.
// Each returns a THREE.Group built from primitives in the "stone + blue-roof" art direction.
import { THREE } from './engine.js';
import { assetsReady, makeCharacter, makeKayBuilding, makeKayNode } from './assets.js';

const HUMANOID = ['worker','soldier','pikeman','raider','banneret','dreadhorn','berserker','glaivedancer','legionnaire','knight','champion','archer','mage','cleric','hero','creep','behemoth'];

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

function shadowAll(o){ o.traverse(c => { if (c.isMesh){ c.castShadow = true; c.receiveShadow = true; } }); return o; }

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
      put(g, new THREE.BoxGeometry(13,0.7,9), ORC.stoneDk, 0,0.35,0);                          // foundation
      put(g, new THREE.BoxGeometry(12.4,0.5,8.4), ORC.stone, 0,0.85,0);
      put(g, new THREE.BoxGeometry(12,5,8), ORC.wood, 0,3.2,0);                                 // hall
      for (const y of [1.7,3.2,4.7]) put(g, new THREE.BoxGeometry(12.25,0.32,8.25), ORC.woodMd, 0,y,0);   // log banding
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.CylinderGeometry(0.5,0.62,6,6), ORC.woodLt, sx*5.8,3.2,sz*3.9);  // corner posts
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.28,5,8.2), ORC.iron, sx*6.05,3.2,0);        // iron straps
      // gabled roof: two big timber planes + rafters
      for (const sx of [-1,1]){ put(g, new THREE.BoxGeometry(7.8,0.5,9), ORC.hide, sx*2.8,6.4,0, 0,0, sx*-0.5);
        for (const z of [-3.4,0,3.4]) put(g, new THREE.BoxGeometry(7.6,0.16,0.16), ORC.woodLt, sx*2.8,6.6,z, 0,0, sx*-0.5); }
      put(g, new THREE.BoxGeometry(0.7,0.7,9.4), ORC.woodLt, 0,8.55,0);                          // ridge beam
      for (const z of [-3.2,-1.1,1.1,3.2]) put(g, new THREE.SphereGeometry(0.42,8,6), ORC.bone, 0,8.95,z); // skull ridge
      // door + timber frame + iron studs
      put(g, new THREE.BoxGeometry(2.6,3.4,0.5), ORC.hideDk, 0,2.2,4.05);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.36,3.8,0.42), ORC.woodLt, sx*1.5,2.2,4.1);
      put(g, new THREE.BoxGeometry(3.4,0.42,0.42), ORC.woodLt, 0,4.1,4.1);
      for (let i=0;i<3;i++) put(g, new THREE.SphereGeometry(0.1,6,6), ORC.iron, 0,1.4+i*0.9,4.32);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.6,1.5,0.2), ORC.win, sx*3.6,3.3,4.05);          // glowing slits
      // wall shields with bone bracing
      for (const sx of [-1,1]){ put(g, new THREE.CylinderGeometry(0.7,0.7,0.18,12), ORC.iron, sx*4.7,3.0,4.05, Math.PI/2);
        put(g, new THREE.TorusGeometry(0.52,0.06,4,14), ORC.bone, sx*4.7,3.0,4.16, Math.PI/2);
        put(g, new THREE.BoxGeometry(0.12,1.0,0.06), ORC.bone, sx*4.7,3.0,4.2); put(g, new THREE.BoxGeometry(0.8,0.12,0.06), ORC.bone, sx*4.7,3.0,4.2); }
      put(g, new THREE.BoxGeometry(1.5,4.2,1.5), ORC.stoneDk, -6.7,4,-2.6);                          // side chimney
      put(g, new THREE.SphereGeometry(0.32,8,6), MATS.ember, -6.7,6.3,-2.6);
      for (let i=0;i<5;i++) put(g, new THREE.SphereGeometry(0.25,8,6), ORC.bone, -3.2+i*1.6,5.45,4.25);   // skull garland on the eaves
      put(g, new THREE.CylinderGeometry(0.9,0.9,1.2,12), ORC.hideDk, 5.6,0.9,4.6);                   // war drum
      put(g, new THREE.TorusGeometry(0.9,0.1,5,14), ORC.iron, 5.6,1.5,4.6, Math.PI/2);
      orcTotemD(g,-7.6,1, 8); orcTotemD(g,7.6,-1, 7);
      orcPalisade(g, 8.2, 12); brazier(g,-4.7,5.4); brazier(g,4.7,5.4); orcBanner(g,owner,0,6.6);
      return shadowAll(g); }
    case 'barracks': {
      put(g, new THREE.BoxGeometry(9.6,0.6,7.8), ORC.stoneDk, 0,0.3,0);
      put(g, new THREE.BoxGeometry(8.6,3.6,7), ORC.wood, 0,2.2,0);
      for (const y of [1.4,2.9]) put(g, new THREE.BoxGeometry(8.85,0.3,7.25), ORC.woodMd, 0,y,0);
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.CylinderGeometry(0.4,0.5,4,6), ORC.woodLt, sx*4.1,2.0,sz*3.3);   // corner posts
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(6,0.5,7.4), ORC.hide, sx*2.0,4.7,0, 0,0, sx*-0.55);
      put(g, new THREE.BoxGeometry(0.6,0.6,7.6), ORC.woodLt, 0,6.2,0);
      for (const z of [-2.6,2.6]) put(g, new THREE.SphereGeometry(0.3,8,6), ORC.bone, 0,6.6,z);          // ridge skulls
      put(g, new THREE.BoxGeometry(2.2,2.6,0.4), ORC.hideDk, 0,1.8,3.55);                                // door + frame
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.34,3.0,0.42), ORC.woodLt, sx*1.2,1.9,3.6);
      put(g, new THREE.BoxGeometry(2.9,0.4,0.42), ORC.woodLt, 0,3.4,3.6);
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.5,1.3,0.2), ORC.win, sx*3.0,2.6,3.55);
      put(g, new THREE.BoxGeometry(3,0.18,0.18), ORC.woodLt, -3.6,3.0,3.95);                             // weapon rack
      for (let i=0;i<4;i++){ put(g, new THREE.BoxGeometry(0.1,2.4,0.1), ORC.iron, -4.7+i*0.7,1.9,4.05, 0,0,(i-1.5)*0.12);
        put(g, new THREE.BoxGeometry(0.6,0.5,0.08), ORC.iron, -4.7+i*0.7,3.0,4.05); }
      put(g, new THREE.CylinderGeometry(0.45,0.55,2.4,8), ORC.hideDk, 3.9,1.2,3.6);                      // training dummy
      put(g, new THREE.SphereGeometry(0.45,8,6), ORC.hide, 3.9,2.7,3.6);
      for (let i=0;i<3;i++) put(g, new THREE.CylinderGeometry(0.05,0.05,1.4,5), ORC.iron, 3.9,2.1,3.6, Math.PI/2, i*1.1, 0);  // stuck spears
      orcTotemD(g,4.7,-2.6, 5.5); orcBanner(g,owner,3.6,3.4); brazier(g,-4.4,3.4);
      return shadowAll(g); }
    case 'farm': {
      put(g, new THREE.CylinderGeometry(3.5,3.7,0.4,16), ORC.stoneDk, 0,0.2,0);                          // pad
      for (let i=0;i<8;i++){ const a=i/8*6.28; put(g, new THREE.CylinderGeometry(0.14,0.18,1.4,5), ORC.woodLt, Math.cos(a)*3.2,0.7,Math.sin(a)*3.2);  // skull fence
        if (i%2) put(g, new THREE.SphereGeometry(0.22,8,6), ORC.bone, Math.cos(a)*3.2,1.5,Math.sin(a)*3.2); }
      for (let i=0;i<3;i++){ const fx=-2.6+i*2.6;                                                        // racks of hanging meat
        put(g, new THREE.CylinderGeometry(0.15,0.2,3.0,6), ORC.woodLt, fx-1.0,1.5,-1.3); put(g, new THREE.CylinderGeometry(0.15,0.2,3.0,6), ORC.woodLt, fx+1.0,1.5,-1.3);
        put(g, new THREE.BoxGeometry(2.4,0.18,0.18), ORC.woodLt, fx,2.9,-1.3);
        for (let k=0;k<3;k++) put(g, new THREE.BoxGeometry(0.5,1.0,0.1), ORC.paint, fx-0.7+k*0.7,2.1,-1.3); }
      put(g, new THREE.CylinderGeometry(1.3,1.0,1.3,12), ORC.iron, 0.5,0.75,1.9);                        // cauldron
      put(g, new THREE.CylinderGeometry(1.2,1.2,0.2,12), MATS.ember, 0.5,1.45,1.9);
      for (let i=0;i<3;i++){ const a=i/3*6.28; put(g, new THREE.CylinderGeometry(0.08,0.08,2.4,5), ORC.iron, 0.5+Math.cos(a)*0.9,1.6,1.9+Math.sin(a)*0.9, Math.sin(a)*0.5,0,-Math.cos(a)*0.5); }  // tripod
      g.userData.glow=new THREE.PointLight('#ff7a2a',2,11); g.userData.glow.position.set(0.5,1.5,1.9); g.add(g.userData.glow);
      put(g, new THREE.BoxGeometry(1.3,0.9,0.9), ORC.wood, -2.7,0.65,2.3);                               // butcher block
      put(g, new THREE.BoxGeometry(0.55,0.08,0.6), ORC.iron, -2.7,1.2,2.3, 0,0,0.3);                     // cleaver
      return shadowAll(g); }
    case 'forge': {
      put(g, new THREE.BoxGeometry(6.6,0.6,6), ORC.stoneDk, 0,0.3,0);
      put(g, new THREE.BoxGeometry(6,3.6,5.4), ORC.stone, 0,2.0,0);
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(6.2,0.3,5.6), ORC.stoneDk, 0,0.9+i*1.1,0);            // courses
      put(g, new THREE.BoxGeometry(1.8,5.2,1.8), ORC.stone, 1.9,3.0,-1.4);                          // chimney
      put(g, new THREE.TorusGeometry(1.0,0.18,6,12), ORC.iron, 1.9,5.7,-1.4, Math.PI/2);             // smoke ring
      put(g, new THREE.BoxGeometry(2.4,1.8,0.4), ORC.iron, 0,1.5,2.75);                              // furnace mouth frame
      const fire=put(g, new THREE.SphereGeometry(1.05,12,10), MATS.ember, 0,1.5,3.0);
      g.userData.glow=new THREE.PointLight('#ff6a1a',6,18); g.userData.glow.position.set(0,1.6,3.2); g.add(g.userData.glow);
      put(g, new THREE.BoxGeometry(1.0,0.5,0.7), ORC.iron, -2.6,0.85,3.0); put(g, new THREE.BoxGeometry(0.5,0.9,0.5), ORC.iron, -2.6,0.45,3.0);  // anvil
      for (const dx of [2.4]) { put(g, new THREE.BoxGeometry(0.16,2.2,0.16), ORC.woodLt, dx,1.6,3.0); put(g, new THREE.BoxGeometry(0.8,0.5,0.1), ORC.iron, dx,2.9,3.0); }
      return shadowAll(g); }
    case 'tower': {
      const lvl=tlvl||1, segs=3+lvl;                                                                // grows taller each level
      put(g, new THREE.CylinderGeometry(2.3,2.7,1.1,8), ORC.stoneDk, 0,0.55,0);                      // stone base
      put(g, new THREE.TorusGeometry(2.4,0.16,6,12), ORC.iron, 0,1.0,0, Math.PI/2);
      for (let i=0;i<segs;i++){ const ox=(i%2?1:-1)*0.26;                                            // crooked log stack
        put(g, new THREE.BoxGeometry(2.5,1.95,2.5), ORC.wood, ox,1.5+i*1.9,0);
        put(g, new THREE.BoxGeometry(2.74,0.32,2.74), ORC.woodMd, ox,2.3+i*1.9,0);
        if (i%2) for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.5,1.2,0.18), ORC.win, ox+sx*1.28,1.5+i*1.9,1.28); }   // glowing slits
      const topY = 1.5 + (segs-1)*1.9 + 1.4;
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.22,topY-0.6,0.22), ORC.iron, sx*1.32,(topY)/2,1.27);            // straps
      put(g, new THREE.BoxGeometry(3.5,0.5,3.5), ORC.woodLt, 0,topY,0);                              // fighting platform
      for (let i=0;i<6;i++){ const a=i/6*6.28+0.5; put(g, new THREE.ConeGeometry(0.32,1.7,5), ORC.woodLt, Math.cos(a)*1.7,topY+0.8,Math.sin(a)*1.7); }   // palisade ring
      put(g, new THREE.SphereGeometry(0.78,10,8), ORC.bone, 0,topY+1.0,0);                           // skull crown
      for (const sx of [-1,1]) put(g, new THREE.ConeGeometry(0.2,1.0,5), ORC.bone, sx*0.55,topY+1.5,0, 0,0, sx*0.7);
      emitter(g, branch, 0, topY+0.7, 0.9);
      levelGems(g, branch, lvl, topY+2.4, 1.7);
      return shadowAll(g); }
    case 'spire': {                                                                                 // shaman totem
      put(g, new THREE.CylinderGeometry(1.4,1.7,0.8,8), ORC.stoneDk, 0,0.4,0);
      for (let i=0;i<4;i++){ put(g, new THREE.CylinderGeometry(0.78-i*0.1,0.95-i*0.1,2.1,6), ORC.wood, 0,1.4+i*2.0,0);
        put(g, new THREE.TorusGeometry((0.85-i*0.1),0.1,5,10), ORC.woodLt, 0,1.4+i*2.0,0, Math.PI/2);
        put(g, new THREE.CylinderGeometry(0.8-i*0.1,0.8-i*0.1,0.45,6), i%2?ORC.paint:ORC.bone, 0,2.0+i*2.0,0); }
      // bone arches
      for (const sx of [-1,1]) put(g, new THREE.TorusGeometry(1.3,0.12,6,12,Math.PI), ORC.bone, sx*1.4,5,0, 0, sx>0?0:Math.PI, Math.PI/2);
      put(g, new THREE.SphereGeometry(0.95,10,8), ORC.bone, 0,9.6,0);
      for (const sx of [-1,1]) put(g, new THREE.ConeGeometry(0.22,1.2,5), ORC.bone, sx*0.6,10.2,0, 0,0, sx*0.7);
      const cry=put(g, new THREE.OctahedronGeometry(0.95,0), new THREE.MeshStandardMaterial({color:'#a8ff8a',emissive:'#4ad04a',emissiveIntensity:2,roughness:.2}), 0,11.0,0); cry.castShadow=false;
      g.userData.spin=cry; g.userData.glow=new THREE.PointLight('#7aff6a',5,20); g.userData.glow.position.y=11.0; g.add(g.userData.glow);
      return shadowAll(g); }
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
      // stepped circular base
      put(g, new THREE.CylinderGeometry(4.4,4.8,0.7,20), ELF.ivoryDk, 0,0.35,0);
      put(g, new THREE.CylinderGeometry(3.6,4.0,0.7,20), ELF.ivory, 0,1.0,0);
      put(g, new THREE.TorusGeometry(3.7,0.12,8,28), ELF.gold, 0,1.35,0, Math.PI/2);
      flutedTower(g, 0,0, 2.0,2.9, 12.5);
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; archWin(g, Math.cos(a)*2.7,7.5,Math.sin(a)*2.7, a); }
      leafRoof(g, 0,0, 3.0, 13.0);
      const cry=put(g, new THREE.OctahedronGeometry(1.0,0), ELF.crystal, 0,17.6,0); cry.castShadow=false; g.userData.spin=cry;
      g.userData.glow=new THREE.PointLight('#7fffc0',4,26); g.userData.glow.position.y=15; g.add(g.userData.glow);
      for (const a of [Math.PI*0.25,Math.PI*0.75,Math.PI*1.25,Math.PI*1.75]) elfMinaret(g, Math.cos(a)*4.3, Math.sin(a)*4.3, 6.5);
      // arched doorway
      put(g, new THREE.BoxGeometry(1.8,2.6,0.4), ELF.win, 0,2.4,2.9);
      put(g, new THREE.CylinderGeometry(0.9,0.9,0.4,10,1,false,0,Math.PI), ELF.gold, 0,3.7,2.9, Math.PI/2, Math.PI/2,0);
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+Math.PI/4; put(g, new THREE.PlaneGeometry(0.55,1.5), ELF.gold, Math.cos(a)*4.3,4.6,Math.sin(a)*4.3, 0,a+Math.PI/2,0); }  // gold pennants
      put(g, new THREE.TorusGeometry(3.95,0.06,6,44), ELF.crystal, 0,1.42,0, Math.PI/2);             // glowing rune ring
      for (let i=0;i<3;i++){ const a=i/3*6.28+0.5; const o=put(g, new THREE.SphereGeometry(0.22,8,6), ELF.crystal, Math.cos(a)*3.2,9.5+i*0.5,Math.sin(a)*3.2); o.castShadow=false; }  // floating light orbs
      put(g, new THREE.PlaneGeometry(0.9,2.2), facCloth(owner), 1.9,4.0,2.6);
      return shadowAll(g); }
    case 'barracks': {                                                                   // elegant pavilion
      put(g, new THREE.CylinderGeometry(5.2,5.6,0.7,16), ELF.ivoryDk, 0,0.35,0);          // platform
      put(g, new THREE.CylinderGeometry(4.6,4.8,0.35,16), ELF.ivory, 0,0.85,0);
      for (let i=0;i<6;i++){ const a=i/6*Math.PI*2;                                       // fluted pillars
        put(g, new THREE.CylinderGeometry(0.24,0.3,5,10), ELF.ivory, Math.cos(a)*3.4,3.0,Math.sin(a)*3.4);
        put(g, new THREE.TorusGeometry(0.32,0.07,6,12), ELF.gold, Math.cos(a)*3.4,5.3,Math.sin(a)*3.4, Math.PI/2);
        put(g, new THREE.TorusGeometry(0.32,0.07,6,12), ELF.gold, Math.cos(a)*3.4,1.0,Math.sin(a)*3.4, Math.PI/2); }
      leafRoof(g, 0,0, 4.2, 5.6);
      put(g, new THREE.TorusGeometry(1.1,0.13,8,20), ELF.gold, 0,2.8,-3.0);               // target ring
      put(g, new THREE.TorusGeometry(0.6,0.1,8,18), ELF.crystal, 0,2.8,-3.0);
      put(g, new THREE.CylinderGeometry(1.6,1.9,0.4,16), ELF.ivory, 0,1.05,0);            // raised dais
      put(g, new THREE.TorusGeometry(1.7,0.08,8,22), ELF.gold, 0,1.25,0, Math.PI/2);
      for (let i=0;i<6;i++){ const a=i/6*Math.PI*2; const l=put(g, new THREE.SphereGeometry(0.17,8,6), ELF.crystal, Math.cos(a)*3.4,4.7,Math.sin(a)*3.4); l.castShadow=false; }  // hanging lanterns
      put(g, new THREE.CylinderGeometry(0.07,0.07,2.4,6), ELF.wood, 2.6,1.2,1.9);         // bow stand
      put(g, new THREE.TorusGeometry(0.8,0.06,6,14,Math.PI), ELF.wood, 2.6,2.3,1.9, 0,0,Math.PI/2);
      g.userData.glow=new THREE.PointLight('#9fffd0',1.8,13); g.userData.glow.position.y=4; g.add(g.userData.glow);
      put(g, new THREE.PlaneGeometry(0.9,1.9), facCloth(owner), 3.4,3.6,0);
      return shadowAll(g); }
    case 'farm': {                                                                       // sunlit grove
      put(g, new THREE.CylinderGeometry(3.4,3.6,0.5,16), ELF.ivoryDk, 0,0.25,0);
      put(g, new THREE.CylinderGeometry(0.7,1.1,4.5,10), ELF.wood, 0,2.2,0);
      put(g, new THREE.ConeGeometry(3.2,2.4,12), ELF.leafDk, 0,5.0,0);
      put(g, new THREE.ConeGeometry(2.4,2.4,12), ELF.leaf, 0,6.2,0);
      put(g, new THREE.ConeGeometry(1.4,2.0,10), ELF.leaf, 0,7.4,0);
      for (let i=0;i<5;i++){ const a=i/5*6.28; const c=put(g, new THREE.OctahedronGeometry(0.4,0), ELF.crystal, Math.cos(a)*1.8,5.3,Math.sin(a)*1.8); }  // glowing fruit
      for (let i=0;i<3;i++){ const a=i/3*6.28; put(g, new THREE.BoxGeometry(2.2,0.4,1.0), ELF.ivory, Math.cos(a)*2.7,0.6,Math.sin(a)*2.7, 0,a+Math.PI/2,0);
        put(g, new THREE.BoxGeometry(2.0,0.3,0.5), ELF.leaf, Math.cos(a)*2.7,0.9,Math.sin(a)*2.7, 0,a+Math.PI/2,0); }   // planters
      put(g, new THREE.CylinderGeometry(1.5,1.5,0.22,18), new THREE.MeshStandardMaterial({color:'#a8ecd6',emissive:'#3fc0a0',emissiveIntensity:.5,transparent:true,opacity:.55,roughness:.1,metalness:.3}), 0,0.45,2.6);  // reflecting pool
      for (let i=0;i<7;i++){ const a=i/7*6.28; const fl=put(g, new THREE.ConeGeometry(0.16,0.5,6), ELF.crystal, Math.cos(a)*3.0,0.75,Math.sin(a)*3.0); fl.castShadow=false; }  // glowing flowers
      g.userData.glow=new THREE.PointLight('#9fffd0',2.4,14); g.userData.glow.position.y=5.5; g.add(g.userData.glow);
      return shadowAll(g); }
    case 'forge': {                                                                      // crystal forge
      put(g, new THREE.CylinderGeometry(3.0,3.3,0.7,12), ELF.ivoryDk, 0,0.35,0);
      put(g, new THREE.CylinderGeometry(2.3,2.8,3.2,12), ELF.ivory, 0,2.3,0);
      for (const yy of [1.0,3.6]) put(g, new THREE.TorusGeometry(2.5,0.12,8,20), ELF.gold, 0,yy,0, Math.PI/2);
      for (let i=0;i<6;i++){ const a=i/6*6.28; put(g, new THREE.BoxGeometry(0.2,3.2,0.3), ELF.ivoryMd, Math.cos(a)*2.45,2.3,Math.sin(a)*2.45, 0,a,0); }
      const core=put(g, new THREE.OctahedronGeometry(1.3,0), ELF.crystal, 0,4.4,0); core.castShadow=false;
      for (let i=0;i<5;i++){ const a=i/5*6.28; put(g, new THREE.ConeGeometry(0.28,2.4,6), ELF.crystal, Math.cos(a)*1.6,4.8,Math.sin(a)*1.6, Math.cos(a)*0.4,0,Math.sin(a)*0.4); }
      g.userData.glow=new THREE.PointLight('#7fffc0',5,18); g.userData.glow.position.y=4.4; g.add(g.userData.glow);
      return shadowAll(g); }
    case 'tower': {
      const lvl=tlvl||1, h=8+lvl*1.5;                                                   // taller each level
      put(g, new THREE.CylinderGeometry(1.7,2.1,0.8,12), ELF.ivoryDk, 0,0.4,0);
      put(g, new THREE.TorusGeometry(1.8,0.12,8,18), ELF.gold, 0,0.85,0, Math.PI/2);
      flutedTower(g, 0,0, 0.85,1.5, h);
      const wn=Math.min(lvl+2,5); for (let i=0;i<wn;i++){ const a=i/wn*6.28; archWin(g, Math.cos(a)*1.05, h*0.58, Math.sin(a)*1.05, a); }
      leafRoof(g, 0,0, 1.6, h+0.2);
      const cry=put(g, new THREE.OctahedronGeometry(0.7,0), ELF.crystal, 0,h+3.9,0); cry.castShadow=false;
      emitter(g, branch, 0, h-1.4, 1.0);
      levelGems(g, branch, lvl, h+2.1, 1.4);
      return shadowAll(g); }
    case 'spire': {                                                                      // star tree
      put(g, new THREE.CylinderGeometry(2.2,2.6,0.6,14), ELF.ivoryDk, 0,0.3,0);
      put(g, new THREE.CylinderGeometry(0.5,1.1,9,10), ELF.wood, 0,4.6,0);
      for (let i=0;i<3;i++) put(g, new THREE.TorusGeometry(0.7-i*0.15,0.1,6,14), ELF.gold, 0,2+i*2.6,0, Math.PI/2);
      for (let i=0;i<6;i++){ const a=i/6*6.28; const len=2.8;                            // branches
        put(g, new THREE.CylinderGeometry(0.08,0.2,len,6), ELF.wood, Math.cos(a)*1.2,7.2,Math.sin(a)*1.2, Math.sin(a)*0.6,0,-Math.cos(a)*0.6);
        put(g, new THREE.SphereGeometry(0.7,8,7), ELF.leaf, Math.cos(a)*2.3,8.2,Math.sin(a)*2.3); }
      const cry=put(g, new THREE.OctahedronGeometry(1.2,0), ELF.crystal, 0,11.2,0); cry.castShadow=false; g.userData.spin=cry;
      g.userData.glow=new THREE.PointLight('#8fffd0',6,22); g.userData.glow.position.y=11.2; g.add(g.userData.glow);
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
      put(g, new THREE.BoxGeometry(12.6,0.8,10.2), HUM.quoin, 0,0.4,0);                                     // plinth
      put(g, new THREE.BoxGeometry(11.8,1.0,9.4), HUM.sandDk, 0,1.3,0);
      put(g, new THREE.BoxGeometry(10.6,5.2,8.4), HUM.sand, 0,4.0,0);                                       // great hall
      for (const y of [3.0,5.5]) put(g, new THREE.BoxGeometry(10.72,0.22,8.52), HUM.timber, 0,y,0);          // string courses
      for (let i=0;i<7;i++) put(g, new THREE.BoxGeometry(0.2,2.3,0.2), HUM.timber, -4.5+i*1.5,4.3,4.22);     // half-timbered front
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.18,2.6,0.18), HUM.timber, sx*2.2,4.3,4.22, 0,0,sx*0.6);  // diagonal braces
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.7,5.4,0.7), HUM.quoin, sx*5.0,4.0,sz*3.9);  // corner quoins
      put(g, new THREE.BoxGeometry(11.3,0.5,9.1), HUM.quoin, 0,6.8,0);                                       // cornice
      for (const sz of [-1,1]) battRow(g, 0,7.3,sz*4.35, 10.6, 9, HUM.quoin);                                // battlements front/back
      for (const sx of [-1,1]) for (const sz of [-1,1]){ humDrum(g, sx*5.0, sz*3.9, 1.55,1.7,9.2, HUM.sandLt);  // four octagonal corner turrets
        battRing(g, sx*5.0,9.5,sz*3.9,1.45,7,HUM.quoin); humCone(g, sx*5.0,9.9,sz*3.9, 1.95,3.2, owner);
        gothWin(g, sx*5.0,5.6,sz*3.9+sz*1.55, sz>0?0:Math.PI, HUM.glass); }
      put(g, new THREE.BoxGeometry(5.4,12.5,5.4), HUM.sand, 0,7.0,-0.7);                                     // tall central donjon
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.62,12.5,0.62), HUM.quoin, sx*2.7,7.0,-0.7+sz*2.7);
      battRing(g, 0,13.6,-0.7, 3.5, 12, HUM.quoin);
      put(g, new THREE.ConeGeometry(4.1,5.6,4), hRoof(owner), 0,16.8,-0.7, 0,Math.PI/4,0);                   // steep pyramid spire
      put(g, new THREE.ConeGeometry(2.5,3.0,4), hRoofL(owner), 0,18.1,-0.7, 0,Math.PI/4,0);
      put(g, new THREE.SphereGeometry(0.5,10,8), HUM.brass, 0,19.9,-0.7); humPennant(g, 0,20.6,-0.7, owner);
      gothWin(g, 0,11.0,1.95, 0, HUM.glassC);
      put(g, new THREE.TorusGeometry(1.05,0.16,8,22), HUM.brass, 0,5.9,4.26);                                // rose window
      for (let i=0;i<6;i++){ const a=i/6*Math.PI; put(g, new THREE.BoxGeometry(2.0,0.08,0.08), HUM.brass, 0,5.9,4.27, 0,0,a); }
      put(g, new THREE.CircleGeometry(0.95,18), HUM.glassC, 0,5.9,4.25);
      put(g, new THREE.BoxGeometry(3.0,3.8,0.5), HUM.timberLt, 0,2.5,4.25);                                  // grand arched doorway
      put(g, new THREE.CylinderGeometry(1.5,1.5,0.5,12,1,false,0,Math.PI), HUM.timberLt, 0,4.4,4.25, Math.PI/2, Math.PI/2,0);
      put(g, new THREE.TorusGeometry(1.5,0.13,8,18,Math.PI), HUM.brass, 0,4.4,4.42);
      for (let i=0;i<5;i++) put(g, new THREE.SphereGeometry(0.09,6,6), HUM.brass, -0.8+i*0.4,2.4,4.52);       // door studs
      put(g, new THREE.BoxGeometry(3.6,0.3,1.4), HUM.quoin, 0,0.15,5.3); put(g, new THREE.BoxGeometry(4.2,0.3,1.2), HUM.sandDk, 0,0.05,6.1);  // steps
      for (const sx of [-1,1]) gothWin(g, sx*3.4,4.3,4.22, 0, HUM.glass);
      humPennant(g, -5.4,7.4,4.0, owner); humPennant(g, 5.4,7.4,4.0, owner);
      return shadowAll(g); }
    case 'barracks': {
      put(g, new THREE.BoxGeometry(10.2,0.7,7.6), HUM.quoin, 0,0.35,0);
      put(g, new THREE.BoxGeometry(9.2,4.4,6.6), HUM.sand, 0,2.5,0);
      put(g, new THREE.BoxGeometry(9.3,0.2,6.7), HUM.timber, 0,3.4,0);                                       // string course
      for (let i=0;i<6;i++) put(g, new THREE.BoxGeometry(0.18,2.0,0.18), HUM.timber, -3.8+i*1.5,3.6,3.32);    // half-timber upper
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.6,4.4,0.6), HUM.quoin, sx*4.3,2.5,sz*3.0);
      gableRoof(g, 0,4.7,0, 9.4,6.8, 3.0, owner);
      put(g, new THREE.BoxGeometry(2.0,1.6,2.0), HUM.sandLt, 0,5.6,2.2); put(g, new THREE.ConeGeometry(1.5,1.4,4), hRoof(owner), 0,7.1,2.2, 0,Math.PI/4,0);  // roof dormer
      gothWin(g, 0,5.6,3.05, 0, HUM.glass);
      put(g, new THREE.BoxGeometry(2.2,3.0,0.4), HUM.timberLt, 0,1.7,3.32);                                  // door
      put(g, new THREE.CylinderGeometry(1.1,1.1,0.4,12,1,false,0,Math.PI), HUM.timberLt, 0,3.0,3.32, Math.PI/2, Math.PI/2,0);
      for (let i=0;i<3;i++){ const px=[-3.2,3.2,0][i]; put(g, new THREE.CylinderGeometry(0.55,0.55,0.16,6), HUM.lead, px,3.6,3.36, Math.PI/2);  // shield-wall trophies
        put(g, new THREE.TorusGeometry(0.5,0.06,5,14), HUM.brass, px,3.6,3.42, Math.PI/2); put(g, new THREE.OctahedronGeometry(0.16,0), facCloth(owner), px,3.6,3.5); }
      put(g, new THREE.BoxGeometry(3.0,0.16,0.16), HUM.timberLt, -3.4,2.9,3.5);                              // spear rack
      for (let i=0;i<5;i++){ put(g, new THREE.CylinderGeometry(0.04,0.04,2.8,5), HUM.timber, -4.6+i*0.6,2.0,3.55, 0,0,(i-2)*0.06); put(g, new THREE.ConeGeometry(0.1,0.4,5), HUM.steel, -4.6+i*0.6,3.45,3.55, 0,0,(i-2)*0.06); }
      put(g, new THREE.CylinderGeometry(0.42,0.5,2.2,8), HUM.timber, 3.9,1.1,2.9); put(g, new THREE.SphereGeometry(0.42,8,6), HUM.sandDk, 3.9,2.5,2.9);  // training dummy
      humPennant(g, -4.3,5.0,3.0, owner); humPennant(g, 4.3,5.0,3.0, owner);
      return shadowAll(g); }
    case 'farm': {
      put(g, new THREE.BoxGeometry(11,0.16,8), HUM.sandDk, 0,0.05,0);
      for (let i=0;i<5;i++) put(g, new THREE.BoxGeometry(8.4,0.34,0.85), MATS.crop, 1.0,0.2,-2.6+i*1.05);  // furrowed field
      for (let i=0;i<6;i++) put(g, new THREE.SphereGeometry(0.18,6,5), HUM.thatch, -2.0+i*1.2, 0.5, -2.6+(i%5)*1.05);  // produce
      put(g, new THREE.BoxGeometry(4.2,3.0,3.6), HUM.sandLt, -3.0,1.5,1.6);                                  // timbered cottage
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(0.16,3.0,0.16), HUM.timber, -4.4+i*1.4,1.5,3.42);
      put(g, new THREE.BoxGeometry(4.3,0.18,3.7), HUM.timber, -3.0,3.0,1.6);
      for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(4.6,0.5,2.6), HUM.thatch, -3.0,3.9,1.6+sz*0.9, sz*0.85,0,0);  // thatch slopes
      put(g, new THREE.BoxGeometry(4.7,0.3,0.3), HUM.thatchDk, -3.0,4.55,1.6);
      put(g, new THREE.BoxGeometry(0.7,1.2,0.7), HUM.sandDk, -1.6,4.4,0.8); put(g, new THREE.SphereGeometry(0.2,6,6), MATS.ember, -1.6,5.1,0.8);  // chimney
      put(g, new THREE.BoxGeometry(1.2,1.8,0.3), HUM.timberLt, -3.0,1.2,3.42); gothWin(g, -1.8,1.8,3.42, 0, HUM.glass);
      put(g, new THREE.CylinderGeometry(1.7,1.9,3.6,14), HUM.sand, 3.2,1.8,1.2); put(g, new THREE.TorusGeometry(1.75,0.12,6,16), HUM.timber, 3.2,1.8,1.2, Math.PI/2);  // granary silo
      humCone(g, 3.2,3.6,1.2, 2.1,2.0, owner);
      for (const hz of [[1.6,3.2],[5.2,3.0]]) { put(g, new THREE.CylinderGeometry(0.9,1.1,1.4,12), HUM.thatch, hz[0],0.7,hz[1]); put(g, new THREE.ConeGeometry(1.0,1.0,12), HUM.thatchDk, hz[0],1.7,hz[1]); }  // haystacks
      put(g, new THREE.CylinderGeometry(0.9,0.9,1.0,12), HUM.sandDk, 4.6,0.5,-2.2); put(g, new THREE.TorusGeometry(0.85,0.1,6,14), HUM.lead, 4.6,1.0,-2.2, Math.PI/2);  // well
      for (const sx of [-1,1]) put(g, new THREE.BoxGeometry(0.1,1.6,0.1), HUM.timber, 4.6+sx*0.95,1.3,-2.2); put(g, new THREE.BoxGeometry(2.2,0.5,0.6), hRoof(owner), 4.6,2.2,-2.2);
      humPennant(g, -5.0,3.6,1.6, owner);
      return shadowAll(g); }
    case 'forge': {
      put(g, new THREE.BoxGeometry(8,0.6,7), HUM.quoin, 0,0.3,0);
      put(g, new THREE.BoxGeometry(7,4.0,6), HUM.sand, 0,2.3,0);
      for (let i=0;i<3;i++) put(g, new THREE.BoxGeometry(7.1,0.18,6.1), HUM.sandDk, 0,1.0+i*1.2,0);          // stone courses
      for (const sx of [-1,1]) for (const sz of [-1,1]) put(g, new THREE.BoxGeometry(0.55,4.0,0.55), HUM.quoin, sx*3.2,2.3,sz*2.7);
      gableRoof(g, 0,4.3,0, 7.2,6.2, 2.4, owner);
      put(g, new THREE.BoxGeometry(1.8,5.6,1.8), HUM.sandDk, 2.4,3.3,-1.6);                                  // great chimney
      put(g, new THREE.BoxGeometry(2.1,0.4,2.1), HUM.quoin, 2.4,6.1,-1.6); put(g, new THREE.SphereGeometry(0.5,10,8), MATS.ember, 2.4,6.4,-1.6);
      put(g, new THREE.BoxGeometry(2.6,2.2,0.5), HUM.lead, 0,1.6,3.05);                                      // forge mouth
      put(g, new THREE.SphereGeometry(1.0,12,10), MATS.ember, 0,1.5,3.2);
      g.userData.glow=new THREE.PointLight('#ff7a2a',6,18); g.userData.glow.position.set(0,1.6,3.4); g.add(g.userData.glow);
      put(g, new THREE.BoxGeometry(1.1,0.55,0.8), HUM.lead, -2.6,0.9,3.0); put(g, new THREE.BoxGeometry(0.5,0.9,0.5), HUM.lead, -2.6,0.45,3.0);  // anvil
      put(g, new THREE.CylinderGeometry(0.9,0.9,0.35,16), HUM.sandDk, 2.7,0.9,3.0, Math.PI/2); put(g, new THREE.TorusGeometry(0.85,0.08,6,16), HUM.timber, 2.7,0.9,3.0);  // grindstone
      put(g, new THREE.CylinderGeometry(1.0,1.1,0.9,12), HUM.lead, -3.3,0.7,1.0); put(g, new THREE.CylinderGeometry(0.95,0.95,0.2,12), HUM.glassC, -3.3,1.15,1.0);  // water trough
      put(g, new THREE.BoxGeometry(2.8,0.16,0.16), HUM.timberLt, 0,3.5,3.4); for (let i=0;i<4;i++) put(g, new THREE.ConeGeometry(0.12,0.6,5), HUM.steel, -1.0+i*0.7,3.2,3.45);  // tool rack
      humPennant(g, -3.6,4.2,2.8, owner);
      return shadowAll(g); }
    case 'tower': {
      const lvl=tlvl||1, h=7+lvl*1.3;                                                                        // grows taller each level
      put(g, new THREE.CylinderGeometry(2.4,2.9,1.0,8), HUM.quoin, 0,0.5,0, 0,Math.PI/8,0);                  // splayed footing
      humDrum(g, 0,0, 2.4,2.0, h, HUM.sand);
      for (let i=1;i<lvl+2;i++) put(g, new THREE.TorusGeometry(2.06,0.1,6,18), HUM.sandDk, 0,h*i/(lvl+2),0, Math.PI/2);  // courses (more each level)
      for (let k=0;k<lvl+1;k++) put(g, new THREE.BoxGeometry(0.3,1.2,0.2), HUM.glass, 0, 2.4+k*1.4, 2.06);   // arrow-slits up the shaft
      put(g, new THREE.CylinderGeometry(2.6,2.25,0.7,8), HUM.quoin, 0,h+0.35,0, 0,Math.PI/8,0);              // machicolation corbel
      battRing(g, 0,h+1.0,0, 2.35, 8, HUM.quoin);                                                            // battlement crown
      if (lvl>=3) for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+Math.PI/4; put(g, new THREE.CylinderGeometry(0.5,0.55,1.8,8), HUM.sandLt, Math.cos(a)*2.2,h+0.5,Math.sin(a)*2.2, 0,Math.PI/8,0); humCone(g, Math.cos(a)*2.2,h+1.4,Math.sin(a)*2.2, 0.62,1.0, owner); }  // corner bartizans
      if (lvl>=4) humCone(g, 0,h+1.3,0, 2.0,2.8, owner);                                                     // capped roof at high tiers
      for (let i=0;i<lvl;i++){ const a=i/lvl*Math.PI*2; humPennant(g, Math.cos(a)*2.0, h+1.4, Math.sin(a)*2.0, owner); }  // a pennant per level
      emitter(g, branch, 0, h+1.7, 0.6);
      levelGems(g, branch, lvl, h+(lvl>=4?4.4:2.7), 1.8);
      g.userData.branch=branch;
      return shadowAll(g); }
    case 'spire': {                                                                                          // arcane scholar's spire
      put(g, new THREE.CylinderGeometry(2.0,2.5,1.0,10), HUM.quoin, 0,0.5,0);
      humDrum(g, 0,0, 1.5,1.2, 9, HUM.sandLt);
      for (let i=0;i<3;i++) put(g, new THREE.TorusGeometry(1.3-i*0.05,0.1,6,16), HUM.brass, 0,2.2+i*2.4,0, Math.PI/2);
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; gothWin(g, Math.cos(a)*1.3,5.4,Math.sin(a)*1.3, a, HUM.glassC); }
      put(g, new THREE.CylinderGeometry(1.7,1.45,0.6,8), HUM.quoin, 0,9.3,0, 0,Math.PI/8,0);
      battRing(g, 0,9.9,0, 1.5, 8, HUM.quoin);
      humCone(g, 0,9.7,0, 1.7,2.6, owner);
      const cry=put(g, new THREE.OctahedronGeometry(1.1,0), MATS.crystal, 0,13.4,0); cry.castShadow=false; g.userData.spin=cry;
      for (let i=0;i<3;i++){ const a=i/3*6.28+0.4; const o=put(g, new THREE.SphereGeometry(0.2,8,6), MATS.crystal, Math.cos(a)*1.6,11.6,Math.sin(a)*1.6); o.castShadow=false; }  // orbiting motes
      g.userData.glow=new THREE.PointLight('#8fe0ff',6,22); g.userData.glow.position.y=12.6; g.add(g.userData.glow);
      humPennant(g, 0,8.2,1.4, owner);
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
  let g = makeKayNode('gold');
  if (!g){
    g = new THREE.Group();
    g.add(meshAt(new THREE.DodecahedronGeometry(2.2,0), new THREE.MeshStandardMaterial({color:'#5a4a2a',roughness:1}), 0,1.6,0));
    for (let i=0;i<6;i++){ const a=i/6*Math.PI*2; g.add(meshAt(new THREE.IcosahedronGeometry(0.5,0), M.gold_ore, Math.cos(a)*1.6,1.6+Math.sin(i)*0.4,Math.sin(a)*1.6)); }
    shadowAll(g);
  }
  if (rich){   // super-mine: bigger + a glowing gold crystal so it reads at a glance
    g.scale.setScalar(1.7);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.0,0),
      new THREE.MeshStandardMaterial({ color:'#ffe07a', emissive:'#ffc23a', emissiveIntensity:2.0, metalness:0.6, roughness:0.2 }));
    crystal.position.y = 4.2; g.add(crystal);
  }
  return g;
}
export function makeTreeNode(){
  const kk = makeKayNode('wood'); if (kk) return kk;
  const g = new THREE.Group();
  g.add(meshAt(new THREE.CylinderGeometry(0.45,0.6,3,7), MATS.wood, 0,1.5,0));
  g.add(meshAt(new THREE.ConeGeometry(2.6,5,8), new THREE.MeshStandardMaterial({color:'#2f6a32',roughness:1}), 0,4.5,0));
  g.add(meshAt(new THREE.ConeGeometry(1.9,3.6,8), new THREE.MeshStandardMaterial({color:'#357239',roughness:1}), 0,6.4,0));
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
