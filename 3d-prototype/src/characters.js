// characters.js — fully ORIGINAL procedural 3D units (no third-party model packs).
// A low-poly stylized humanoid assembled from primitives with hand-rigged limb pivots,
// parameterized by race (proportions + skin + features) and role (armor + headgear + weapon),
// plus a per-frame animation driver (walk cycle, idle breathe, attack lunge, spell cast).
import { THREE } from './engine.js';
import { HERO_CLASSES, RACES } from './data.js';

const facTint = o => o===0 ? new THREE.Color('#5a8fd8') : o===2 ? new THREE.Color('#6a4a7a') : new THREE.Color('#cf5a3a');
const MM = (color, r=0.9, m=0, e=null, ei=0) => new THREE.MeshStandardMaterial({ color, roughness:r, metalness:m, emissive:e||'#000000', emissiveIntensity:ei });

const SKIN = { human:'#e7be93', orc:'#7c9a4c', elf:'#ecdcc0' };
const HAIR = { human:'#5a3f25', orc:'#2f2a1e', elf:'#d8c98a' };
// role base cloth colour (gets blended toward the faction tint so sides still read)
const CLOTH = { worker:'#9a7340', soldier:'#5f6770', pikeman:'#6b5f48', raider:'#6e4434', banneret:'#6a6f7e', dreadhorn:'#3a2f3e', berserker:'#5a3a26', glaivedancer:'#2a5a44', legionnaire:'#8a3a2e', knight:'#7c8290', champion:'#6f7a8c', archer:'#3f5a36',
  mage:'#3b3f86', cleric:'#e6ddc4', hero:'#7b6f9a', creep:'#6a5238', behemoth:'#574634' };
const STEEL = '#b3bcca', IRON = '#5b626e', WOOD = '#6b4a2a', GOLD = '#d8b44a';
// per-type canonical map height (× race scale); matches the old tuning so bars/rings line up
const TARGET = { behemoth:5.6, hero:3.7, champion:3.35, knight:3.1, worker:2.5, creep:2.9 };
const RANGED = { archer:1, mage:1, cleric:1 };
// melee weapon-bearers rest with the weapon SHOULDERED (raised right arm) so blades never drag on the floor
const RESTARM = { soldier:-1.15, pikeman:-1.15, raider:-1.1, banneret:-1.2, dreadhorn:-1.15, berserker:-1.1, glaivedancer:-1.15, legionnaire:-1.15, knight:-1.2, champion:-1.2, hero:-1.25, creep:-1.0, behemoth:-1.05 };
const NH = 2.55;   // nominal built height (feet at 0) before scaling to TARGET

// metal/wood materials are colour-constant → share one instance across every unit
const SHARED = { steel:MM(STEEL,0.42,0.6), iron:MM(IRON,0.5,0.5), gold:MM(GOLD,0.34,0.7), wood:MM(WOOD,1) };
// palette cache: dozens of same (type,owner,race,hero) units reuse one set of materials
const PAL = new Map();
function paletteFor(type, owner, rk, heroClass){
  const key = `${type}:${owner}:${rk}:${heroClass||''}`;
  let p = PAL.get(key); if (p) return p;
  const HC = type==='hero' ? (HERO_CLASSES[heroClass] || HERO_CLASSES.warden) : null;
  const accent = HC ? HC.accent : (owner===0?'#6ab0ff':'#ff7a4a');
  const base = new THREE.Color(CLOTH[type]||'#6a6f78').lerp(facTint(owner), owner===0?0.26:0.42);
  p = { accent, HC, ...SHARED,
    skin: MM(SKIN[rk]||SKIN.human, 0.85), hair: MM(HAIR[rk]||HAIR.human, 0.95),
    cloth: MM(base.clone(), 0.92), cloth2: MM(base.clone().multiplyScalar(0.7), 0.95),
    facM: MM(facTint(owner), 0.7), eyeGlow: MM(accent, 0.4, 0, accent, 1.4) };
  PAL.set(key, p); return p;
}

// add an accessory mesh (NO shadow — keeps the per-unit shadow-caster count low)
function add(parent, geo, mat, x,y,z, rx,ry,rz){ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); if(rx)m.rotation.x=rx; if(ry)m.rotation.y=ry; if(rz)m.rotation.z=rz; m.castShadow=false; m.receiveShadow=false; parent.add(m); return m; }
// add a large SILHOUETTE mesh (casts shadow): torso, head, armor, weapons
function addS(parent, geo, mat, x,y,z, rx,ry,rz){ const m=add(parent,geo,mat,x,y,z,rx,ry,rz); m.castShadow=true; return m; }
// a limb that hangs from a pivot (casts shadow): rotate .rotation.x to swing. Hand at local y=-len.
function hang(parent, x,y,z, w,len,d, mat){ const grp=new THREE.Group(); grp.position.set(x,y,z); const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,len,d), mat); mesh.position.y=-len/2; mesh.castShadow=true; mesh.receiveShadow=false; grp.add(mesh); grp.userData.len=len; parent.add(grp); return grp; }

export function makeProcChar(type, owner, heroClass, race){
  const g = new THREE.Group();
  const rk = (race && RACES[race]) ? race : 'human';
  const isHero = type==='hero';
  const p = paletteFor(type, owner, rk, heroClass);
  const { skin, hair, cloth, cloth2, steel, iron, gold, wood, facM, eyeGlow, accent, HC } = p;

  // racial build: orc bulky+hunched, elf slim+upright, human baseline
  const bulk = rk==='orc' ? 1.26 : rk==='elf' ? 0.82 : 1.0;
  const lean = rk==='orc' ? 0.14 : rk==='elf' ? -0.03 : 0.02;   // forward torso tilt
  const hipY = 1.0, shoY = 1.86, neckY = 1.98;
  const legLen = 1.0, armLen = 0.86;
  const sx = 0.2*bulk, shx = 0.42*bulk;   // hip / shoulder half-width

  // ---- legs (children of root so the body can bob without lifting feet) ----
  const legW = 0.22*bulk;
  const lLeg = hang(g, -sx, hipY, 0, legW, legLen, legW*1.1, cloth2);
  const rLeg = hang(g,  sx, hipY, 0, legW, legLen, legW*1.1, cloth2);
  for (const lg of [lLeg,rLeg]) add(lg, new THREE.BoxGeometry(legW*1.3,0.16,legW*1.9), (type==='worker'||type==='archer')?wood:iron, 0,-legLen+0.08,0.06);  // boots (sole at rig-y 0)

  // ---- upper body (one group so it can bob/lean/breathe) ----
  const body = new THREE.Group(); body.rotation.x = lean; g.add(body);
  add(body, new THREE.BoxGeometry(0.5*bulk,0.34,0.34*bulk), cloth2, 0,hipY+0.12,0);                          // pelvis
  const torso = addS(body, new THREE.CylinderGeometry(0.3*bulk,0.34*bulk,shoY-hipY-0.1,8), cloth, 0,(hipY+shoY)/2,0);  // torso
  add(body, new THREE.BoxGeometry(shx*2.1,0.2,0.4*bulk), cloth, 0,shoY-0.02,0);                              // shoulders yoke
  add(body, new THREE.CylinderGeometry(0.1,0.12,0.16,6), skin, 0,neckY,0);                                   // neck
  const head = new THREE.Group(); head.position.set(0,neckY+0.06,0); body.add(head);
  addS(head, new THREE.SphereGeometry(0.26,12,10), skin, 0,0.2,0);                                           // head
  add(head, new THREE.SphereGeometry(0.27,10,8,0,Math.PI*2,0,Math.PI*0.62), hair, 0,0.24,0);                 // hair cap
  add(head, new THREE.SphereGeometry(0.05,6,6), MM('#22252b'), 0.1,0.2,0.20);                                // eyes (flush with sphere)
  add(head, new THREE.SphereGeometry(0.05,6,6), MM('#22252b'), -0.1,0.2,0.20);
  if (rk==='elf') for (const e of [-1,1]) add(head, new THREE.ConeGeometry(0.07,0.34,5), skin, e*0.27,0.22,0, 0,0,e*-0.5);  // pointed ears
  if (rk==='orc'){ for (const e of [-1,1]) add(head, new THREE.ConeGeometry(0.05,0.22,5), MM('#efe6cf'), e*0.1,0.06,0.2, Math.PI);  // tusks
    add(head, new THREE.BoxGeometry(0.4,0.07,0.18), skin, 0,0.32,0.16, -0.3); }                              // heavy brow

  // ---- arms (pivots at the shoulders; hand at local y=-armLen) ----
  const armW = 0.17*bulk;
  const lArm = hang(body, -shx, shoY, 0, armW, armLen, armW, cloth);
  const rArm = hang(body,  shx, shoY, 0, armW, armLen, armW, cloth);
  for (const ar of [lArm,rArm]) add(ar, new THREE.SphereGeometry(armW*0.7,7,6), skin, 0,-armLen+0.02,0);     // hands

  // ---- role kit: armor, headgear, weapon (hero branch fills kit.castOrb = the glowing element to flare on cast) ----
  const kit = { body, head, lArm, rArm, g, owner, rk, accent, bulk, shoY, armLen,
    steel, iron, gold, wood, cloth, cloth2, skin, facM, eyeGlow, isHero, HC, castOrb:null };
  roleKit(type, kit);

  // ---- hero flourish: circlet marker + cape + aura light (class-specific armor/weapon live in roleKit) ----
  let heroLight = null;
  if (isHero){
    // racial aura colour: humans glow blue, orcs red, elves green (the cape carries the same tone)
    const auraCol = rk==='orc' ? '#ff4530' : (rk==='elf' ? '#46e06a' : '#4a8fff');
    add(head, new THREE.TorusGeometry(0.27,0.035,6,16), gold, 0,0.12,0, Math.PI/2);          // gold circlet (hero marker)
    addS(body, new THREE.BoxGeometry(0.62*bulk,0.98,0.07), MM(new THREE.Color(auraCol).multiplyScalar(0.7),0.85,0,auraCol,0.35), 0,shoY-0.56,-0.23, 0.12);  // cape (racial tone)
    add(g, new THREE.RingGeometry(0.5*bulk,0.66*bulk,24), MM(auraCol,0.4,0,auraCol,0.9), 0,0.06,0, -Math.PI/2);   // glowing ground sigil
    heroLight = new THREE.PointLight(auraCol, 2.2, 13); heroLight.position.y = 1.7; g.add(heroLight);
  }

  // scale to map size (feet stay at y=0 because the whole rig is built up from 0)
  const heroEmph = isHero ? 1.5 * (rk==='orc' ? 1.07 : (rk==='elf' ? 0.92 : 1)) : 1;   // heroes are ~50% bigger than line units so they read instantly, keeping the racial gap (orc taller, elf smaller) — visual only, no stat impact
  const target = (TARGET[type] || 2.8) * ((race && RACES[race]) ? RACES[race].scale : 1) * heroEmph;
  g.scale.setScalar(target / NH);

  g.userData = Object.assign(g.userData, {
    proc:true, parts:{ lLeg, rLeg, lArm, rArm, body, head, torso }, lean,
    baseArm: 0.04, restArm: (RESTARM[type] ?? 0.04), ranged: !!RANGED[type],
    phase: (owner*1.7), atkT:0, castT:0, t:0, _wasSwing:false,
    heroLight, castOrb: kit.castOrb, heroClass: HC ? HC.key : null,
    lastPos: new THREE.Vector3(g.position.x, g.position.y, g.position.z),
  });
  return g;
}

// attach armor / headgear / weapon for each role onto the prebuilt rig
function roleKit(type, k){
  const { body, head, lArm, rArm, g, rk, accent, bulk, shoY, armLen, steel, iron, gold, wood, cloth, cloth2, skin, facM, eyeGlow } = k;
  const handL = -armLen;   // local y of a hand inside its arm pivot
  switch (type){
    case 'worker': {
      add(head, new THREE.ConeGeometry(0.3,0.3,10), MM('#caa24e',1), 0,0.34,0);                       // straw hat
      addS(body, new THREE.BoxGeometry(0.56*bulk,0.5,0.36*bulk), MM('#7a5a30',1), 0,1.35,0);          // apron
      add(rArm, new THREE.CylinderGeometry(0.05,0.05,1.5,6), wood, 0,handL+0.2,0.05, 0.3);            // pick handle
      add(rArm, new THREE.BoxGeometry(0.7,0.12,0.12), steel, 0.0,handL+0.95,0.28, 0.3);               // pick head
      break; }
    case 'soldier': case 'knight': {
      const big = type==='knight';
      addS(body, new THREE.CylinderGeometry(0.34*bulk,0.36*bulk,0.7,8), steel, 0,1.5,0);              // cuirass
      add(body, new THREE.BoxGeometry(0.2,0.7,0.42), facM, 0,1.5,0.0);                                // surcoat stripe
      for (const s of [-1,1]) add(body, new THREE.SphereGeometry(big?0.2:0.15,8,6), steel, s*k.bulk*0.46,shoY,0);  // pauldrons
      addS(head, new THREE.SphereGeometry(0.29,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);     // helm
      add(head, new THREE.BoxGeometry(0.12,0.26,0.12), steel, 0,0.1,0.26);                            // nasal
      if (big) add(head, new THREE.ConeGeometry(0.1,0.5,6), facM, 0,0.55,-0.05);                      // plume
      add(rArm, new THREE.BoxGeometry(0.12,0.18,0.12), gold, 0,handL-0.02,0.06);                      // grip
      add(rArm, new THREE.BoxGeometry(0.42,0.1,0.1), gold, 0,handL-0.12,0.06);                        // crossguard
      addS(rArm, new THREE.BoxGeometry(big?0.16:0.12, big?1.7:1.3, 0.05), steel, 0,handL-(big?1.0:0.78),0.06);  // blade
      addS(lArm, new THREE.CylinderGeometry(big?0.42:0.34,big?0.42:0.34,0.08,16), facM, 0,handL+0.1,0.16, Math.PI/2,0,0);  // shield
      add(lArm, new THREE.TorusGeometry(big?0.4:0.32,0.05,6,18), gold, 0,handL+0.1,0.16);
      add(lArm, new THREE.SphereGeometry(0.08,8,6), gold, 0,handL+0.1,0.22);
      break; }
    case 'pikeman': {
      addS(body, new THREE.CylinderGeometry(0.32*bulk,0.34*bulk,0.66,8), MM('#5a4a32',1), 0,1.48,0);   // light leather jerkin
      add(body, new THREE.BoxGeometry(0.18,0.66,0.4), facM, 0,1.48,0.0);                                // faction stripe
      for (const s of [-1,1]) add(body, new THREE.SphereGeometry(0.12,8,6), iron, s*bulk*0.44,shoY,0);  // light pauldrons
      addS(head, new THREE.ConeGeometry(0.3,0.34,12), iron, 0,0.22,0);                                  // open kettle helm
      add(head, new THREE.TorusGeometry(0.28,0.045,6,16), steel, 0,0.07,0, Math.PI/2);                  // helm brim
      // long pike — haft reaches well above the shouldered hand, leaf blade + counterweight
      addS(rArm, new THREE.CylinderGeometry(0.045,0.05,2.7,6), wood, 0,handL+0.55,0.06);                // pike haft
      add(rArm, new THREE.ConeGeometry(0.1,0.5,4), steel, 0,handL+2.05,0.06);                           // leaf spearhead
      add(rArm, new THREE.TorusGeometry(0.07,0.025,6,12), gold, 0,handL+1.78,0.06, Math.PI/2);          // collar ferrule
      add(rArm, new THREE.SphereGeometry(0.06,8,6), iron, 0,handL-0.78,0.06);                           // butt counterweight
      addS(lArm, new THREE.CylinderGeometry(0.26,0.26,0.06,16), facM, 0,handL+0.1,0.16, Math.PI/2,0,0); // small buckler
      add(lArm, new THREE.SphereGeometry(0.07,8,6), gold, 0,handL+0.1,0.2);                             // buckler boss
      break; }
    case 'raider': {
      addS(body, new THREE.CylinderGeometry(0.3*bulk,0.32*bulk,0.62,8), MM('#4a3326',1), 0,1.5,0);     // light leather harness
      add(body, new THREE.BoxGeometry(0.5,0.16,0.4), MM('#2c2018',1), 0,1.28,0.0);                      // belt
      add(body, new THREE.BoxGeometry(0.16,0.62,0.38), facM, 0,1.5,0.0);                                // faction sash
      // flowing cape behind the shoulders (faction colour) — reads as a fast flanker
      addS(body, new THREE.BoxGeometry(0.52,0.95,0.05), facM, 0,1.28,-0.22, 0.12,0,0);
      add(head, new THREE.BoxGeometry(0.5,0.13,0.44), MM('#7a2f22',0.9), 0,0.16,0.02);                  // raider bandana
      add(head, new THREE.ConeGeometry(0.05,0.34,5), MM('#7a2f22',0.9), -0.2,0.12,-0.18, -0.6);         // bandana tail
      // curved sabre — slim blade swept forward
      add(rArm, new THREE.BoxGeometry(0.1,0.16,0.1), gold, 0,handL-0.02,0.06);                          // grip
      add(rArm, new THREE.TorusGeometry(0.12,0.025,6,12,Math.PI), gold, 0,handL-0.12,0.06, 0,0,Math.PI*0.5);  // knuckle guard
      addS(rArm, new THREE.BoxGeometry(0.08,1.15,0.04), steel, 0.12,handL-0.66,0.06, 0,0,0.28);         // swept sabre blade
      addS(lArm, new THREE.CylinderGeometry(0.2,0.2,0.05,16), MM('#3a2a1e',1), 0,handL+0.1,0.14, Math.PI/2,0,0);  // tiny target shield
      break; }
    case 'legionnaire': {                                                                               // HUMAN-ONLY — disciplined line infantry: tower shield, gladius, crested helm
      addS(body, new THREE.CylinderGeometry(0.32*bulk,0.34*bulk,0.68,8), steel, 0,1.5,0);               // segmented cuirass
      add(body, new THREE.BoxGeometry(0.54,0.1,0.4), MM('#8a3a2e',0.9), 0,1.78,0.0);                    // red officer band
      add(body, new THREE.BoxGeometry(0.5,0.16,0.4), MM('#2c2018',1), 0,1.26,0.0);                      // belt
      for (const sd of [-1,1]) add(body, new THREE.BoxGeometry(0.1,0.34,0.42), MM('#8a3a2e',0.95), sd*0.2,1.06,0.0);  // pteruges skirt strips
      addS(head, new THREE.SphereGeometry(0.29,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);       // helm
      addS(head, new THREE.BoxGeometry(0.08,0.16,0.5), MM('#b8231f',0.85), 0,0.42,0, -0.12);            // front-to-back crest
      add(head, new THREE.BoxGeometry(0.52,0.08,0.1), steel, 0,0.06,0.22);                              // brow guard
      // gladius — short stabbing sword
      add(rArm, new THREE.BoxGeometry(0.09,0.14,0.09), gold, 0,handL-0.02,0.06);                        // grip
      add(rArm, new THREE.BoxGeometry(0.22,0.05,0.1), gold, 0,handL-0.1,0.06);                          // crossguard
      addS(rArm, new THREE.BoxGeometry(0.09,0.6,0.04), steel, 0,handL-0.42,0.06);                       // short blade
      // TOWER SHIELD — the formation fantasy: a tall rectangle with a gold boss
      addS(lArm, new THREE.BoxGeometry(0.5,0.95,0.06), MM('#8a3a2e',0.85), 0,handL+0.16,0.2);           // shield body
      add(lArm, new THREE.BoxGeometry(0.54,0.06,0.08), gold, 0,handL+0.6,0.2);                          // top rim
      add(lArm, new THREE.BoxGeometry(0.54,0.06,0.08), gold, 0,handL-0.28,0.2);                         // bottom rim
      add(lArm, new THREE.SphereGeometry(0.08,8,6), gold, 0,handL+0.16,0.24);                           // boss
      break; }
    case 'berserker': {                                                                                 // ORC-ONLY — bare-chested fury: crossed straps, twin axes, war paint
      add(body, new THREE.BoxGeometry(0.14,0.7,0.5), MM('#3a2418',1), -0.16,1.5,0.0, 0,0,0.5);          // crossed leather strap
      add(body, new THREE.BoxGeometry(0.14,0.7,0.5), MM('#3a2418',1), 0.16,1.5,0.0, 0,0,-0.5);          // crossed leather strap
      add(body, new THREE.BoxGeometry(0.52,0.18,0.42), MM('#2c2018',1), 0,1.24,0.0);                    // heavy belt
      addS(body, new THREE.ConeGeometry(0.1,0.26,5), steel, 0.3*bulk,1.95,0, 0,0,-0.7);                 // shoulder spike
      addS(body, new THREE.ConeGeometry(0.08,0.2,5), steel, 0.36*bulk,1.85,0.1, 0,0,-1.0);              // second spike
      add(head, new THREE.BoxGeometry(0.52,0.1,0.46), MM('#b8231f',0.9), 0,0.02,0.02);                  // red war-paint band across the eyes
      for (const arm of [rArm, lArm]){                                                                  // TWIN war axes — rage fantasy reads at a glance
        add(arm, new THREE.CylinderGeometry(0.045,0.055,0.95,6), MM('#4a3326',1), 0,handL-0.3,0.08);    // haft
        addS(arm, new THREE.BoxGeometry(0.3,0.26,0.05), steel, arm===rArm?0.16:-0.16,handL-0.66,0.08, 0,0,arm===rArm?0.5:-0.5);   // axe head
        add(arm, new THREE.ConeGeometry(0.04,0.12,5), steel, 0,handL-0.82,0.08, Math.PI);               // butt spike
      }
      break; }
    case 'glaivedancer': {                                                                              // ELF-ONLY — flowing duelist with a long moon-bladed glaive
      addS(body, new THREE.CylinderGeometry(0.27*bulk,0.3*bulk,0.66,8), MM('#1f4a3a',1), 0,1.52,0);     // deep-green wrap
      add(body, new THREE.BoxGeometry(0.16,0.66,0.4), MM('#d8c878',1,0,'#d8c878',0.25), 0,1.5,0.0);     // gold sash, faint glow
      addS(body, new THREE.BoxGeometry(0.46,1.0,0.04), MM('#2a6a4e',0.8), 0.1,1.2,-0.24, 0.18,0,0.1);   // flowing scarf trailing behind
      add(head, new THREE.TorusGeometry(0.26,0.025,6,16), MM('#d8c878',0.6,0,'#d8c878',0.5), 0,0.18,0, Math.PI/2);  // elven circlet
      add(rArm, new THREE.CylinderGeometry(0.04,0.045,1.9,6), MM('#3a4a40',1), 0,handL+0.25,0.08);      // tall glaive haft
      addS(rArm, new THREE.BoxGeometry(0.07,0.62,0.04), MM('#cfeefe',0.3,0,'#cfeefe',0.4), 0.14,handL+1.1,0.08, 0,0,0.45);  // curved gleaming blade
      addS(rArm, new THREE.BoxGeometry(0.05,0.3,0.04), MM('#cfeefe',0.3), 0.24,handL+1.34,0.08, 0,0,0.9);  // blade tip sweep
      add(rArm, new THREE.SphereGeometry(0.06,6,6), MM('#d8c878',0.6), 0,handL-0.68,0.08);              // counterweight orb
      break; }
    case 'banneret': {
      addS(body, new THREE.CylinderGeometry(0.35*bulk,0.37*bulk,0.72,8), steel, 0,1.5,0);              // officer's cuirass
      add(body, new THREE.BoxGeometry(0.2,0.72,0.42), facM, 0,1.5,0.0);                                // surcoat
      for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.18,10,8), steel, s*bulk*0.48,shoY,0);  // pauldrons
        add(body, new THREE.TorusGeometry(0.16,0.03,6,14), gold, s*bulk*0.48,shoY+0.02,0, Math.PI/2); }    // gilt rims
      addS(head, new THREE.SphereGeometry(0.29,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);      // helm
      add(head, new THREE.BoxGeometry(0.46,0.1,0.34), gold, 0,0.2,0.04);                               // officer brow-band
      add(head, new THREE.ConeGeometry(0.09,0.46,6), facM, 0,0.52,-0.04);                              // command plume
      add(rArm, new THREE.BoxGeometry(0.1,0.16,0.1), gold, 0,handL-0.02,0.06);                         // sword grip
      addS(rArm, new THREE.BoxGeometry(0.1,1.0,0.05), steel, 0,handL-0.6,0.06);                        // arming sword
      // tall banner carried in the off hand — long pole + heraldic flag (faction colour) + gold finial
      addS(lArm, new THREE.CylinderGeometry(0.045,0.05,3.0,6), wood, 0,handL+0.7,0.05);                // banner pole
      add(lArm, new THREE.ConeGeometry(0.09,0.34,6), gold, 0,handL+2.3,0.05);                          // pole finial
      addS(lArm, new THREE.BoxGeometry(0.7,0.95,0.04), facM, 0.37,handL+1.55,0.05);                    // heraldic flag
      add(lArm, new THREE.BoxGeometry(0.7,0.12,0.05), gold, 0.37,handL+1.08,0.05);                     // flag base trim
      add(lArm, new THREE.SphereGeometry(0.08,8,6), gold, 0.62,handL+1.55,0.05);                       // flag emblem boss
      break; }
    case 'dreadhorn': {
      addS(body, new THREE.ConeGeometry(0.46*bulk,1.25,12), MM('#2e2636',1), 0,0.7,0);                // dark herald robe (parented to body → sways)
      add(body, new THREE.TorusGeometry(0.42*bulk,0.05,6,16), MM('#6a2a3a',0.9), 0,0.58,0, Math.PI/2);// crimson hem
      add(body, new THREE.BoxGeometry(0.16,0.6,0.36), facM, 0,1.5,0.0);                               // faction stole
      for (const s of [-1,1]) add(body, new THREE.SphereGeometry(0.14,8,6), MM('#1c1822',1), s*bulk*0.46,shoY,0);  // dark pauldrons
      addS(head, new THREE.ConeGeometry(0.3,0.5,10), MM('#241d2c',1), 0,0.34,0);                      // deep cowl
      add(head, new THREE.SphereGeometry(0.055,8,6), eyeGlow, 0.08,0.12,0.2);                          // glowing eyes
      add(head, new THREE.SphereGeometry(0.055,8,6), eyeGlow, -0.08,0.12,0.2);
      // a great twisted WAR HORN raised in the right hand
      add(rArm, new THREE.CylinderGeometry(0.05,0.16,1.0,8), MM('#d8cdb0',0.85), 0,handL-0.4,0.1, 0.5);
      add(rArm, new THREE.TorusGeometry(0.1,0.03,6,14), gold, 0,handL-0.05,0.06, Math.PI/2);           // gold band
      add(rArm, new THREE.SphereGeometry(0.1,8,6), MM('#1c1822',1), 0,handL+0.05,0.0);                 // mouthpiece
      // a bone totem in the left hand
      addS(lArm, new THREE.CylinderGeometry(0.04,0.04,1.0,6), wood, 0,handL-0.3,0.05);                 // staff
      add(lArm, new THREE.IcosahedronGeometry(0.16,0), MM('#ded7c1',0.8), 0,handL-0.85,0.05);          // bone skull
      for (const s of [-1,1]) add(lArm, new THREE.ConeGeometry(0.05,0.18,5), MM('#ded7c1',0.8), s*0.12,handL-0.78,0.05, 0,0,s*0.7);  // skull horns
      break; }
    case 'archer': {
      addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.62), MM('#36502f',0.95), 0,0.18,0);  // hood
      add(head, new THREE.ConeGeometry(0.2,0.4,8), MM('#2f4628',0.95), 0,0.16,-0.16, -0.5);           // hood point
      addS(body, new THREE.BoxGeometry(0.5*bulk,0.6,0.34*bulk), MM('#4a3a26',1), 0,1.45,0);           // leather jerkin
      add(body, new THREE.CylinderGeometry(0.1,0.12,0.7,8), wood, -0.2,1.5,-0.24, 0.3,0,0.2);         // quiver
      for (let i=0;i<4;i++) add(body, new THREE.ConeGeometry(0.04,0.18,4), facM, -0.18+i*0.04,1.92,-0.24, 0.2,0,0.2);  // arrows
      addS(lArm, new THREE.TorusGeometry(0.5,0.04,6,16,Math.PI*1.3), wood, 0,handL,0.1, 0, Math.PI/2, 0);  // bow
      add(lArm, new THREE.CylinderGeometry(0.012,0.012,0.95,4), MM('#ddd'), 0,handL,0.1);             // string
      break; }
    case 'mage': case 'cleric': {
      const holy = type==='cleric';
      addS(body, new THREE.ConeGeometry(0.5*bulk,1.35,12), cloth, 0,0.66,0);                          // long robe (parented to body → leans/bobs)
      add(body, new THREE.TorusGeometry(0.46*bulk,0.05,6,16), holy?gold:facM, 0,0.55,0, Math.PI/2);   // hem trim
      add(body, new THREE.BoxGeometry(0.18,0.7,0.36), holy?gold:facM, 0,1.5,0.0);                     // stole
      if (holy){ add(head, new THREE.TorusGeometry(0.27,0.04,6,16), gold, 0,0.12,0, Math.PI/2);       // halo circlet
        addS(head, new THREE.SphereGeometry(0.28,12,8,0,Math.PI*2,0,Math.PI*0.6), MM('#efe7d2',0.9), 0,0.18,0); }  // cowl
      else { addS(head, new THREE.ConeGeometry(0.26,0.62,10), cloth, 0,0.5,0);                        // wizard hat
        add(head, new THREE.SphereGeometry(0.06,8,6), eyeGlow, 0,0.78,0);
        add(head, new THREE.TorusGeometry(0.27,0.05,6,16), facM, 0,0.18,0, Math.PI/2); }              // brim
      addS(rArm, new THREE.CylinderGeometry(0.045,0.05,1.7,6), wood, 0,handL+0.25,0.05);              // staff
      add(rArm, new THREE.SphereGeometry(0.16,12,10), MM(holy?'#ffe9a0':accent, 0.3,0, holy?'#ffcf5a':accent, 1.8), 0,handL+1.12,0.05);  // orb
      add(rArm, new THREE.TorusGeometry(0.18,0.03,6,14), gold, 0,handL+1.12,0.05);
      break; }
    case 'creep': case 'behemoth': {
      const huge = type==='behemoth';
      addS(body, new THREE.CylinderGeometry(0.4*bulk,0.44*bulk,0.7,8), MM('#4a3a2a',1), 0,1.5,0);     // hide chest
      addS(body, new THREE.BoxGeometry(0.5,0.3,0.5), MM('#3a2e20',1), 0,shoY+0.04,0);                 // hunched hump
      for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.08,0.4,5), MM('#d8cdb0',0.85), s*0.18,0.34,0, 0,0,s*0.6);  // horns
      add(head, new THREE.SphereGeometry(0.07,7,6), eyeGlow, 0.1,0.2,0.20);                           // glowing eyes
      add(head, new THREE.SphereGeometry(0.07,7,6), eyeGlow, -0.1,0.2,0.20);
      addS(rArm, new THREE.CylinderGeometry(0.07,0.09,huge?1.6:1.1,6), wood, 0,handL-(huge?0.6:0.35),0.05);  // club haft
      addS(rArm, new THREE.DodecahedronGeometry(huge?0.4:0.28,0), MM('#5a4a36',1), 0,handL-(huge?1.4:0.95),0.05);  // club head
      for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; add(rArm, new THREE.ConeGeometry(0.07,0.22,4), MM('#cfc3a4',0.85), Math.cos(a)*0.32,handL-(huge?1.4:0.95),0.05+Math.sin(a)*0.32, Math.PI/2,a,0); }  // spikes
      break; }
    case 'champion': {
      addS(body, new THREE.CylinderGeometry(0.37*bulk,0.39*bulk,0.74,8), steel, 0,1.5,0);             // heavy plate
      add(body, new THREE.BoxGeometry(0.22,0.78,0.42), facM, 0,1.46,0.0);                             // tabard
      for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.22,10,8), steel, s*bulk*0.5,shoY,0);  // pauldrons
        add(body, new THREE.ConeGeometry(0.1,0.3,5), gold, s*bulk*0.5,shoY+0.2,0, 0,0,s*0.5); }         // pauldron spikes
      if (rk==='orc'){                                                                                 // ORC "Berserker" — twin axes, tusked open helm, warpaint, topknot
        add(head, new THREE.SphereGeometry(0.31,12,8,0,Math.PI*2,0,Math.PI*0.45), iron, 0,0.2,0);     // skullcap
        add(head, new THREE.BoxGeometry(0.5,0.12,0.34), MM('#9a3322',0.9), 0,0.22,0.04);              // warpaint band
        add(head, new THREE.CylinderGeometry(0.06,0.02,0.5,5), MM('#2f2a1e',1), 0,0.5,-0.05);         // topknot
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.05,0.2,5), MM('#efe6cf'), s*0.1,0.06,0.2, Math.PI);  // tusks
        for (const s of [-1,1]){ const ar = s<0?lArm:rArm;
          add(ar, new THREE.CylinderGeometry(0.05,0.05,0.9,6), wood, 0,handL-0.3,0.05);               // axe haft
          addS(ar, new THREE.BoxGeometry(0.4,0.42,0.06), iron, s*0.12,handL-0.75,0.05);               // axe blade
          add(ar, new THREE.ConeGeometry(0.14,0.3,3), iron, s*0.28,handL-0.62,0.05, 0,0,s*0.6); }      // blade beard
      } else if (rk==='elf'){                                                                          // ELF "Warden" — glaive, circlet, flowing
        add(head, new THREE.TorusGeometry(0.28,0.04,6,16), gold, 0,0.16,0, Math.PI/2);                // circlet
        add(head, new THREE.OctahedronGeometry(0.09,0), MM('#c2f5d6',0.3,0,'#5fe0a0',1.6), 0,0.3,0.2);// gem
        add(rArm, new THREE.CylinderGeometry(0.045,0.045,3.0,6), MM('#3c6a2c',0.9), 0,handL+0.7,0.05);// glaive haft
        addS(rArm, new THREE.BoxGeometry(0.12,1.1,0.05), steel, 0.04,handL+2.2,0.05, 0,0,0.18);        // long glaive blade
        add(rArm, new THREE.ConeGeometry(0.1,0.4,4), gold, 0,handL-0.8,0.05, Math.PI);                 // counterweight
      } else {                                                                                         // HUMAN "Champion" — halberd, winged great-helm
        addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);    // great helm
        add(head, new THREE.BoxGeometry(0.1,0.3,0.12), steel, 0,0.08,0.27);                           // visor slit
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.06,0.34,4), gold, s*0.22,0.4,-0.02, 0,0,s*1.1);  // helm wings
        add(head, new THREE.BoxGeometry(0.06,0.22,0.34), facM, 0,0.55,0);                             // crest
        add(rArm, new THREE.CylinderGeometry(0.05,0.05,2.6,6), wood, 0,handL+0.6,0.05);               // halberd haft
        addS(rArm, new THREE.BoxGeometry(0.5,0.46,0.06), steel, 0.18,handL+1.7,0.05);                 // axe blade
        add(rArm, new THREE.ConeGeometry(0.16,0.36,3), steel, 0.34,handL+1.5,0.05, 0,0,-0.5);         // blade beard
        add(rArm, new THREE.ConeGeometry(0.07,0.5,5), steel, 0,handL+2.15,0.05);                      // top spike
        add(rArm, new THREE.ConeGeometry(0.08,0.3,5), steel, -0.2,handL+1.7,0.05, 0,0,Math.PI/2);     // rear hook
      }
      break; }
    case 'hero': {
      const cls = (k.HC && (k.HC.visualAs || k.HC.key)) || 'warden';   // new role heroes reuse an existing rig (own accent colour)
      if (cls==='archon'){                                                                             // ARCHON — storm caster: arcane robe, tall hood, staff + element orb (water/fire/air by race)
        const elem = rk==='orc' ? '#ff5a1a' : (rk==='elf' ? '#cfeefe' : '#3fa0ff');                    // human=water, orc=fire, elf=air
        add(g, new THREE.ConeGeometry(0.52*bulk,1.42,12), cloth, 0,0.68,0);                            // robe skirt
        add(g, new THREE.TorusGeometry(0.47*bulk,0.05,6,16), MM(accent,0.5,0,accent,0.5), 0,0.55,0, Math.PI/2);  // hem glow
        addS(body, new THREE.CylinderGeometry(0.3*bulk,0.35*bulk,0.72,8), cloth, 0,1.5,0);             // robed torso
        add(body, new THREE.BoxGeometry(0.16,0.72,0.36), MM(accent,0.55), 0,1.5,0);                    // stole
        for (const s of [-1,1]) add(body, new THREE.OctahedronGeometry(0.1,0), MM(elem,0.3,0,elem,1.5), s*bulk*0.5,shoY+0.12,0);  // floating element runes
        addS(head, new THREE.ConeGeometry(0.3,0.66,10), cloth, 0,0.42,0);                              // tall hood
        add(head, new THREE.SphereGeometry(0.05,8,6), MM(elem,0.3,0,elem,1.8), 0,0.76,0);              // hood-tip gem
        add(head, new THREE.TorusGeometry(0.28,0.05,6,16), MM(accent,0.6), 0,0.13,0, Math.PI/2);       // brim
        add(rArm, new THREE.CylinderGeometry(0.05,0.055,2.0,6), wood, 0,handL+0.4,0.05);               // staff
        const orb = add(rArm, new THREE.OctahedronGeometry(0.2,0), MM(elem,0.2,0,elem,2.2), 0,handL+1.45,0.05);   // element orb
        add(rArm, new THREE.TorusGeometry(0.24,0.04,6,14), gold, 0,handL+1.45,0.05);
        for (let i=0;i<3;i++){ const a=i/3*6.28; add(rArm, new THREE.ConeGeometry(0.05,0.18,4), gold, Math.cos(a)*0.22,handL+1.45,0.05+Math.sin(a)*0.22, 0,0,a); }  // orb prongs
        if (rk==='elf') for (let i=0;i<3;i++){ const a=i/3*6.28; add(rArm, new THREE.BoxGeometry(0.02,0.3,0.02), MM(elem,0.4,0,elem,1.6), Math.cos(a)*0.3,handL+1.45,0.05+Math.sin(a)*0.3, a,0,0); }  // air wisps
        k.castOrb = orb;
      } else if (cls==='nightshade'){                                                                  // NIGHTSHADE — shadow ranger: hood, dark leather; ranged weapon by race (bow/crossbow/slingshot)
        add(body, new THREE.BoxGeometry(0.5*bulk,0.62,0.34*bulk), MM('#2a2535',1), 0,1.46,0);          // dark leather
        add(body, new THREE.BoxGeometry(0.16,0.66,0.36), MM(accent,0.5), 0,1.48,0);                    // sash
        addS(head, new THREE.SphereGeometry(0.31,12,8,0,Math.PI*2,0,Math.PI*0.62), MM('#2a2438',0.95), 0,0.18,0);    // hood
        add(head, new THREE.ConeGeometry(0.2,0.42,8), MM('#221d30',0.95), 0,0.16,-0.16, -0.5);          // hood point
        for (const s of [-1,1]) add(head, new THREE.SphereGeometry(0.045,7,6), MM(accent,0.3,0,accent,1.7), s*0.1,0.2,0.2);  // glowing eyes
        let nock;
        if (rk==='human'){                                                                              // HUMAN — crossbow
          add(lArm, new THREE.BoxGeometry(0.1,0.12,0.95), MM('#4a3a28',1), 0,handL,0.18);              // stock
          for (const s of [-1,1]) add(lArm, new THREE.BoxGeometry(0.5,0.05,0.05), MM('#6a5238',1), s*0.0,handL+0.02,0.5, 0,0,0);  // bow limbs
          add(lArm, new THREE.BoxGeometry(1.0,0.05,0.05), steel, 0,handL+0.02,0.52);                    // limb bar
          add(lArm, new THREE.CylinderGeometry(0.01,0.01,1.0,4), MM('#ddd'), 0,handL+0.02,0.5, 0,0,Math.PI/2);  // string
          nock = add(lArm, new THREE.ConeGeometry(0.05,0.3,6), MM(accent,0.2,0,accent,1.9), 0,handL+0.02,0.62, Math.PI/2);  // loaded bolt
        } else if (rk==='orc'){                                                                         // ORC — slingshot (рогатка)
          add(lArm, new THREE.CylinderGeometry(0.04,0.05,0.5,6), wood, 0,handL,0.1);                    // fork handle
          for (const s of [-1,1]) add(lArm, new THREE.CylinderGeometry(0.03,0.03,0.42,6), wood, s*0.16,handL+0.34,0.1, 0,0,s*0.5);  // Y prongs
          for (const s of [-1,1]) add(lArm, new THREE.BoxGeometry(0.02,0.3,0.02), MM('#7a4030',1), s*0.13,handL+0.5,0.1, -0.5,0,s*0.4);  // rubber bands
          nock = add(lArm, new THREE.SphereGeometry(0.09,10,8), MM(accent,0.2,0,accent,1.9), 0,handL+0.46,0.18);  // loaded stone pouch
          add(rArm, new THREE.SphereGeometry(0.07,8,6), MM('#6a6258'), 0,handL-0.1,0.05);               // spare stone
        } else {                                                                                        // ELF — recurve bow
          add(body, new THREE.CylinderGeometry(0.1,0.12,0.7,8), wood, -0.2,1.5,-0.24, 0.3,0,0.2);       // quiver
          for (let i=0;i<4;i++) add(body, new THREE.ConeGeometry(0.04,0.18,4), MM(accent,0.5), -0.18+i*0.04,1.92,-0.24, 0.2,0,0.2);
          addS(lArm, new THREE.TorusGeometry(0.55,0.04,6,16,Math.PI*1.25), wood, 0,handL,0.1, 0, Math.PI/2, 0);  // recurve bow
          add(lArm, new THREE.CylinderGeometry(0.012,0.012,1.0,4), MM('#ddd'), 0,handL,0.1);            // string
          nock = add(lArm, new THREE.SphereGeometry(0.08,8,6), MM(accent,0.2,0,accent,1.9), 0,handL,0.1);  // glowing nock
        }
        for (const s of [-1,1]) add(body, new THREE.BoxGeometry(0.05,0.5,0.05), steel, s*0.18,1.5,-0.28, 0,0,s*0.5);  // crossed daggers on back
        add(rArm, new THREE.BoxGeometry(0.05,0.45,0.04), steel, 0,handL-0.2,0.05);                      // hand dagger
        add(rArm, new THREE.BoxGeometry(0.16,0.05,0.05), gold, 0,handL+0.02,0.05);
        k.castOrb = nock;
      } else {                                                                                          // WARDEN — frontline guardian; weapon by race (greatsword / axe / twin daggers)
        addS(body, new THREE.CylinderGeometry(0.36*bulk,0.39*bulk,0.74,8), steel, 0,1.5,0);            // plate
        add(body, new THREE.BoxGeometry(0.22,0.74,0.42), MM(accent,0.7), 0,1.5,0);                     // surcoat
        for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.22,10,8), steel, s*bulk*0.5,shoY,0);  // pauldrons
          add(body, new THREE.ConeGeometry(0.1,0.26,5), gold, s*bulk*0.5,shoY+0.18,0); }
        addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);     // great helm
        add(head, new THREE.BoxGeometry(0.1,0.3,0.12), steel, 0,0.08,0.27);                            // nasal
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.06,0.32,4), gold, s*0.22,0.4,-0.02, 0,0,s*1.0);  // wings
        if (rk==='orc'){                                                                                // ORC — great axe (топор)
          add(rArm, new THREE.CylinderGeometry(0.06,0.06,1.9,8), MM('#3a2a1c',1), 0,handL-0.7,0.06);   // haft
          add(rArm, new THREE.BoxGeometry(0.55,0.55,0.07), steel, 0.22,handL-1.5,0.06);                 // axe head
          add(rArm, new THREE.CylinderGeometry(0.0,0.34,0.56,3), steel, 0.5,handL-1.5,0.06, 0,0,-Math.PI/2);  // blade edge
          const edge = add(rArm, new THREE.BoxGeometry(0.05,0.5,0.08), MM(accent,0.4,0,accent,1.3), 0.46,handL-1.5,0.07);  // glowing edge
          add(rArm, new THREE.ConeGeometry(0.06,0.22,6), gold, 0,handL+0.28,0.06);                      // pommel spike
          add(lArm, new THREE.BoxGeometry(0.4,0.5,0.08), steel, 0,handL+0.1,0.12);                      // bracer guard
          k.castOrb = edge;
        } else if (rk==='elf'){                                                                         // ELF — twin daggers (два дагера)
          for (const arm of [rArm, lArm]){
            add(arm, new THREE.BoxGeometry(0.1,0.16,0.1), gold, 0,handL-0.04,0.06);                     // hilt
            add(arm, new THREE.BoxGeometry(0.28,0.05,0.05), gold, 0,handL-0.12,0.06);                   // guard
            addS(arm, new THREE.BoxGeometry(0.09,0.66,0.04), steel, 0,handL-0.5,0.06);                  // blade
            add(arm, new THREE.BoxGeometry(0.035,0.66,0.06), MM(accent,0.4,0,accent,1.4), 0,handL-0.5,0.065);  // glowing fuller
          }
          k.castOrb = null;
        } else {                                                                                        // HUMAN — greatsword + round shield (unchanged)
          add(rArm, new THREE.BoxGeometry(0.14,0.2,0.14), gold, 0,handL-0.02,0.06);                     // grip
          add(rArm, new THREE.BoxGeometry(0.5,0.12,0.12), gold, 0,handL-0.14,0.06);                     // crossguard
          addS(rArm, new THREE.BoxGeometry(0.18,1.9,0.06), steel, 0,handL-1.08,0.06);                   // greatblade
          const fuller = add(rArm, new THREE.BoxGeometry(0.07,1.9,0.08), MM(accent,0.4,0,accent,1.2), 0,handL-1.08,0.07);  // glowing fuller
          addS(lArm, new THREE.CylinderGeometry(0.42,0.42,0.08,16), MM(accent,0.6), 0,handL+0.12,0.16, Math.PI/2);  // round shield
          add(lArm, new THREE.TorusGeometry(0.4,0.05,6,18), gold, 0,handL+0.12,0.16);
          add(lArm, new THREE.SphereGeometry(0.09,8,6), gold, 0,handL+0.12,0.22);
          k.castOrb = fuller;
        }
      }
      break; }
    default: {
      addS(body, new THREE.CylinderGeometry(0.34*bulk,0.37*bulk,0.72,8), steel, 0,1.5,0);
      addS(rArm, new THREE.BoxGeometry(0.12,1.3,0.05), steel, 0,handL-0.78,0.06);
      break; }
  }
}

// per-frame rig animation: walk cycle, idle breathe, attack lunge, spell cast.
export function tickProcChar(u, dt){
  const ud = u.mesh.userData, P = ud.parts; if (!P) return;
  const pos = u.mesh.position;
  const moved = Math.hypot(pos.x-ud.lastPos.x, pos.z-ud.lastPos.z);
  ud.lastPos.set(pos.x, pos.y, pos.z);
  ud.t += dt; if (ud.t > Math.PI) ud.t -= Math.PI;   // wrap (idle terms use sin(t*2), period π)

  // EDGE-trigger the attack/cast pose so a long cast doesn't keep re-firing a lunge
  const swinging = u._swing>0;
  if (swinging && !ud._wasSwing){ ud.atkT = ud.ranged?0.42:0.38; if (u._castClip){ ud.castT=0.6; u._castClip=null; } }
  ud._wasSwing = swinging;
  ud.atkT = Math.max(0, ud.atkT - dt);
  ud.castT = Math.max(0, ud.castT - dt);

  // real locomotion only: sim.stepTo sets u._moved on the frames it actually advances the unit,
  // so separation jitter on a parked/clumped army no longer reads as "walking".
  const walking = (u._moved !== false) && moved > 0.02;
  if (walking){ ud.phase += dt * (ud.ranged?8.5:10.5); if (ud.phase > 6.2832) ud.phase -= 6.2832; }
  const sw = walking ? Math.sin(ud.phase) : 0;
  const idle = Math.sin(ud.t*2.0) * 0.05;

  if (P.lLeg) P.lLeg.rotation.x = sw*0.7;
  if (P.rLeg) P.rLeg.rotation.x = -sw*0.7;

  // arms: left swings off baseArm, right swings off restArm (shouldered for melee weapon-bearers)
  let la = ud.baseArm - sw*0.55, ra = ud.restArm + sw*0.45;
  if (!walking){ la = ud.baseArm + idle; ra = ud.restArm - idle*0.5; }
  const castK = ud.castT>0 ? Math.sin((1 - ud.castT/0.6)*Math.PI) : 0;   // 0→1→0 cast envelope
  if (ud.castT>0){ ra = -2.5 - castK*0.4; la = -1.5 - castK*0.8; }       // weapon arm thrust overhead, off-hand channels forward
  else if (ud.atkT>0){
    const prog = 1 - ud.atkT/(ud.ranged?0.42:0.38);
    if (ud.ranged){ ra = -1.45; la = -1.45 - Math.sin(prog*Math.PI)*0.25; }                                     // hold weapon forward, draw
    else { ra = ud.restArm - Math.sin(prog*Math.PI)*1.1; }                                                      // strike forward, return to shoulder
  }
  if (P.lArm) P.lArm.rotation.x = la;
  if (P.rArm) P.rArm.rotation.x = ra;

  // hero spell-cast flair: the aura light flares, the cast orb/weapon swells, the body rises + leans into the channel
  if (ud.heroLight) ud.heroLight.intensity = 2.0 + castK*6.5;
  if (ud.castOrb){ const s = 1 + castK*0.9; if (ud.castOrb.scale.x !== s) ud.castOrb.scale.setScalar(s); }

  if (P.body){ P.body.position.y = (walking ? Math.abs(sw)*0.06 : Math.sin(ud.t*2.0)*0.02) + castK*0.13;
    P.body.rotation.x = ud.lean + (ud.atkT>0 && !ud.ranged ? (1 - ud.atkT/0.38)*0.18 : 0) - castK*0.24; }
  if (P.head) P.head.rotation.y = idle*0.7;
}
