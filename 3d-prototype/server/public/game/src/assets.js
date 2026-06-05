// assets.js — loads KayKit medieval buildings + nature/resource decoration.
// Units are now original procedural characters (characters.js); the character GLBs are no longer loaded.
import { THREE } from './engine.js';
import { GLTFLoader } from '../lib/jsm/loaders/GLTFLoader.js';
import { makeProcChar, tickProcChar } from './characters.js';

const loader = new GLTFLoader();
const REG = {};
function loadGLB(url){ return new Promise((res, rej) => loader.load(url, res, undefined, rej)); }

const KK_NAMES = ['castle','barracks','blacksmith','tower_A','tower_B','tower_catapult','church','windmill','market','well'];

export async function loadAssets(){
  const tasks = [];
  // units are now original procedural characters (characters.js) — KayKit char GLBs no longer loaded.
  // REG.chars stays a truthy {} so assetsReady() gates makeUnit onto the procedural character path.
  REG.chars = {};
  // KayKit medieval buildings (blue = player, green = enemy)
  REG.buildings = {};
  for (const color of ['blue','green']) for (const name of KK_NAMES){
    tasks.push(loadGLB(`./lib/models/kaykit/${color}/building_${name}_${color}.gltf`)
      .then(g => { (REG.buildings[name] = REG.buildings[name]||{})[color] = g.scene; })
      .catch(()=>{}));
  }
  // KayKit decoration / nature / nodes
  REG.decor = {};
  for (const n of KK_DECOR) tasks.push(loadGLB(`./lib/models/kaykit/decor/${n}.gltf`).then(g=>{REG.decor[n]=g.scene;}).catch(()=>{}));
  await Promise.all(tasks);
}
const KK_DECOR = ['tree_single_A','tree_single_B','trees_A_medium','trees_B_medium',
  'rock_single_A','rock_single_B','rock_single_C','rock_single_D',
  'flag_blue','flag_green','barrel','crate_A_big','tent','resource_stone','resource_lumber','weaponrack',
  'building_mine_blue','building_mine_green'];

function fitGround(model, target){
  let box = new THREE.Box3().setFromObject(model);
  const d = Math.max(box.max.x-box.min.x, box.max.z-box.min.z, box.max.y-box.min.y) || 1;
  if (target) model.scale.setScalar(target/d);
  box = new THREE.Box3().setFromObject(model); model.position.y -= box.min.y;
  const g = new THREE.Group(); g.add(model); return g;
}
export function makeDecor(name, target){
  const src = REG.decor && REG.decor[name]; if (!src) return null;
  const m = src.clone(true); m.traverse(c=>{ if (c.isMesh){ c.castShadow=true; c.receiveShadow=true; } });
  return fitGround(m, target);
}
export const decorReady = () => !!REG.decor;
export const randTree = seed => makeDecor((seed%3===0)?'trees_A_medium':(seed%2?'tree_single_A':'tree_single_B'), 7+(seed%4));
export const randRock = seed => makeDecor('rock_single_'+['A','B','C','D'][seed%4], 2.6+(seed%3));
export function makeKayNode(kind){
  if (kind==='gold') return makeDecor('building_mine_blue', 8) || makeDecor('resource_stone', 5);
  return makeDecor((Math.round(Date.now())%2)?'trees_A_medium':'tree_single_A', 9);   // wood = tree
}
export function makeProp(name, target){ return makeDecor(name, target); }
export const assetsReady = () => !!REG.chars;
export const buildingsReady = () => !!REG.buildings;

// game building type -> KayKit model + target footprint (world units)
const BKEY = { keep:'castle', barracks:'barracks', forge:'blacksmith', spire:'church', farm:'windmill', shop:'market', merchant:'market', tower:'tower_A' };
const BSIZE = { keep:15, barracks:11, forge:9, spire:13, farm:10, shop:9, merchant:11, tower:8 };
export function makeKayBuilding(type, owner, branch, tlvl, race){
  if (!REG.buildings) return null;
  let name = BKEY[type]; if (!name) return null;          // wall/gate -> procedural fallback
  if (type==='tower') name = branch==='cannon' ? 'tower_catapult' : (tlvl>=2 ? 'tower_B' : 'tower_A');
  const color = owner===0 ? 'blue' : 'green';
  const src = REG.buildings[name] && REG.buildings[name][color]; if (!src) return null;
  const model = src.clone(true);
  model.traverse(c => { if (c.isMesh){ c.castShadow = true; c.receiveShadow = true; } });
  // scale to a target footprint, then sit the base on the ground
  let box = new THREE.Box3().setFromObject(model);
  const w = Math.max(box.max.x-box.min.x, box.max.z-box.min.z) || 1;
  model.scale.setScalar((BSIZE[type]||9) / w);
  box = new THREE.Box3().setFromObject(model);
  model.position.y -= box.min.y;
  const g = new THREE.Group(); g.add(model);
  if (type==='tower') decorateTowerLevel(g, branch, tlvl||1, (box.max.y-box.min.y) || 12);
  if (race && race!=='human') decorateBuildingRace(g, race);
  return g;
}
// give Orc / Elf buildings a clearly distinct silhouette (no bespoke models available)
function decorateBuildingRace(g, race){
  let box = new THREE.Box3().setFromObject(g);
  const w = Math.max(box.max.x-box.min.x, box.max.z-box.min.z) || 8, h = (box.max.y-box.min.y) || 10, r = w*0.5;
  if (race==='orc'){
    g.scale.set(1.1, 1.0, 1.1);                                 // bulkier
    g.traverse(c=>{ if (c.isMesh && c.material && c.material.color){ c.material=c.material.clone();
      c.material.color.multiplyScalar(0.62); c.material.color.lerp(new THREE.Color('#5a4626'), 0.32); c.material.roughness=1; } });
    const spike = new THREE.MeshStandardMaterial({ color:'#2e2414', roughness:1 });
    for (let i=0;i<7;i++){ const a=i/7*Math.PI*2; const s=new THREE.Mesh(new THREE.ConeGeometry(0.42,2.6,5), spike);
      s.position.set(Math.cos(a)*r, 1.3, Math.sin(a)*r); s.castShadow=true; g.add(s); }
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.75,10,8), new THREE.MeshStandardMaterial({ color:'#d6cfb8', roughness:.9 }));
    skull.position.y = h+0.9; g.add(skull);
    for (const sx of [-1,1]){ const horn=new THREE.Mesh(new THREE.ConeGeometry(0.2,1.0,5), spike); horn.position.set(sx*0.55,h+1.4,0); horn.rotation.z=sx*0.7; g.add(horn); }
    const pl=new THREE.PointLight('#ff6a2a',1.4,12); pl.position.y=h+0.9; g.add(pl);   // ember glow (one per building only)
  } else if (race==='elf'){
    g.scale.set(0.94, 1.14, 0.94);                              // taller, slimmer
    g.traverse(c=>{ if (c.isMesh && c.material && c.material.color){ c.material=c.material.clone();
      c.material.color.lerp(new THREE.Color('#eaf2d6'), 0.28); } });
    const cry=new THREE.Mesh(new THREE.OctahedronGeometry(0.85,0), new THREE.MeshStandardMaterial({ color:'#c8ffd8', emissive:'#5fe0a0', emissiveIntensity:1.9, roughness:.2, metalness:.3 }));
    cry.position.y=h+1.5; cry.castShadow=false; g.add(cry);
    const gold=new THREE.MeshStandardMaterial({ color:'#e6c45a', emissive:'#7a5e10', emissiveIntensity:.5, metalness:.7, roughness:.3 });
    for (let i=0;i<4;i++){ const a=i/4*Math.PI*2+0.4; const f=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.13,2.2,5), gold);
      f.position.set(Math.cos(a)*r*0.85, h*0.55, Math.sin(a)*r*0.85); g.add(f); }
    const pl=new THREE.PointLight('#7fffc0',1.2,12); pl.position.y=h+1.5; g.add(pl);
  }
}
// visual level cue: the tower grows with level + gains floating branch-colored gems (one per level)
function decorateTowerLevel(g, branch, lvl, height){
  g.scale.setScalar(1 + (Math.max(1,lvl)-1) * 0.12);          // taller/bigger each level
  const col = branch==='tesla' ? '#9fe8ff' : branch==='flame' ? '#ff6a2a' : branch==='cannon' ? '#ffb070' : '#ffe6a0';
  const gmat = new THREE.MeshStandardMaterial({ color:col, emissive:col, emissiveIntensity:1.7, metalness:0.5, roughness:0.22 });
  const y = height + 1.6, n = Math.max(1, lvl);
  for (let i=0;i<n;i++){ const a = i/n*Math.PI*2 + 0.4;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), gmat);
    gem.position.set(Math.cos(a)*1.6, y, Math.sin(a)*1.6); gem.castShadow = false; g.add(gem);
  }
}

// Units are now fully ORIGINAL procedural characters (see characters.js) — no KayKit model packs.
// KayKit is retained only for resource-node decoration; the character GLBs are no longer used.
export function makeCharacter(type, owner, heroClass, race){
  return makeProcChar(type, owner, heroClass, race);
}

// per-frame: flap flyers, otherwise drive the procedural humanoid rigs (walk/idle/attack/cast)
export function animateCharacters(units, dt){
  for (const u of units){
    const ud = u.mesh.userData;
    if (ud.wings){ ud.t += dt; const f = Math.sin(ud.t*10)*0.5;     // flap flying creatures
      for (let i=0;i<ud.wings.length;i++) ud.wings[i].rotation.z = ud.wbase[i] + (i===0?f:-f); continue; }
    if (ud.proc){ tickProcChar(u, dt); continue; }
  }
}
