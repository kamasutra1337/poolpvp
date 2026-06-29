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
const CLOTH = { worker:'#9a7340', soldier:'#5f6770', pikeman:'#6b5f48', raider:'#6e4434', banneret:'#6a6f7e', dreadhorn:'#3a2f3e', berserker:'#5a3a26', glaivedancer:'#2a5a44', legionnaire:'#8a3a2e', knight:'#7c8290', halberdier:'#566054', champion:'#6f7a8c', archer:'#3f5a36',
  mage:'#3b3f86', cleric:'#e6ddc4', hero:'#7b6f9a', creep:'#6a5238', behemoth:'#574634', golem:'#6b6660' };
const STEEL = '#b3bcca', IRON = '#5b626e', WOOD = '#6b4a2a', GOLD = '#d8b44a';
// per-type canonical map height (× race scale); matches the old tuning so bars/rings line up
const TARGET = { behemoth:5.6, hero:3.7, golem:4.4, champion:3.35, knight:3.1, halberdier:3.05, worker:2.5, creep:2.9 };
const RANGED = { archer:1, mage:1, cleric:1 };
// melee weapon-bearers rest with the weapon SHOULDERED (raised right arm) so blades never drag on the floor
const RESTARM = { soldier:-1.15, pikeman:-1.15, raider:-1.1, banneret:-1.2, dreadhorn:-1.15, berserker:-1.1, glaivedancer:-1.15, legionnaire:-1.15, knight:-1.2, halberdier:-1.18, champion:-1.2, hero:-1.25, creep:-1.0, behemoth:-1.05, golem:-0.9 };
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
  add(head, new THREE.SphereGeometry(0.026,5,5), MM('#f2f6ff'), 0.115,0.215,0.235);                          // tiny eye catch-lights → faces read as alive
  add(head, new THREE.SphereGeometry(0.026,5,5), MM('#f2f6ff'), -0.085,0.215,0.235);
  add(head, new THREE.ConeGeometry(0.045,0.12,5), skin, 0,0.16,0.235, Math.PI/2);                            // nose
  add(head, new THREE.BoxGeometry(0.16,0.022,0.03), MM(rk==='orc'?'#3a5a32':'#5a4636'), 0,0.30,0.205, -0.1); // brow line
  if (rk==='elf') for (const e of [-1,1]) add(head, new THREE.ConeGeometry(0.07,0.34,5), skin, e*0.27,0.22,0, 0,0,e*-0.5);  // pointed ears
  if (rk==='orc'){ for (const e of [-1,1]) add(head, new THREE.ConeGeometry(0.05,0.22,5), MM('#efe6cf'), e*0.1,0.06,0.2, Math.PI);  // tusks
    add(head, new THREE.BoxGeometry(0.4,0.07,0.18), skin, 0,0.32,0.16, -0.3); }                              // heavy brow

  // ---- arms (pivots at the shoulders; hand at local y=-armLen) ----
  const armW = 0.17*bulk;
  const lArm = hang(body, -shx, shoY, 0, armW, armLen, armW, cloth);
  const rArm = hang(body,  shx, shoY, 0, armW, armLen, armW, cloth);
  for (const ar of [lArm,rArm]){ add(ar, new THREE.SphereGeometry(armW*0.7,7,6), skin, 0,-armLen+0.02,0);    // hands
    for (let fI=0; fI<3; fI++) add(ar, new THREE.BoxGeometry(armW*0.22,armW*0.5,armW*0.22), skin, (fI-1)*armW*0.34,-armLen-armW*0.18,armW*0.18);  // fingers
    add(ar, new THREE.BoxGeometry(armW*0.22,armW*0.4,armW*0.22), skin, armW*0.42,-armLen+0.02,armW*0.12, 0,0,0.5); }   // thumb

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
    case 'worker': {                                                                                    // a rugged labourer: leather apron, bandolier, belt-pouch, wide straw hat, chunky pickaxe + back sack
      // --- layered leather apron (silhouette) with stitched seams + rivets ---
      addS(body, new THREE.BoxGeometry(0.56*bulk,0.62,0.34*bulk), MM('#6e4d2a',1), 0,1.32,0.04);         // apron bib
      add(body, new THREE.BoxGeometry(0.5*bulk,0.34,0.34), MM('#5a3e22',1), 0,1.0,0.05);                 // lower apron skirt (darker layer)
      add(body, new THREE.BoxGeometry(0.5*bulk,0.02,0.02), MM('#caa86a',0.8), 0,1.16,0.22);              // stitched seam upper
      add(body, new THREE.BoxGeometry(0.46*bulk,0.02,0.02), MM('#caa86a',0.8), 0,0.92,0.22);             // stitched seam lower
      for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.025,6,5), iron, s*0.18,1.5,0.21);    // apron rivets
        add(body, new THREE.SphereGeometry(0.025,6,5), iron, s*0.18,1.14,0.22); }
      // --- shoulder strap / bandolier crossing the chest ---
      add(body, new THREE.BoxGeometry(0.1,0.78,0.42), MM('#3a2818',1), 0.14,1.5,0.0, 0,0,-0.42);          // bandolier strap
      for (let i=0;i<3;i++) add(body, new THREE.BoxGeometry(0.06,0.04,0.43), MM('#caa86a',0.8), 0.14-i*0.16+0.12,1.68-i*0.28,0.0, 0,0,-0.42);  // strap stitches
      // --- belt with a hanging pouch ---
      add(body, new THREE.BoxGeometry(0.54*bulk,0.13,0.4), MM('#2c2018',1), 0,1.0,0.0);                  // belt
      add(body, new THREE.BoxGeometry(0.12,0.1,0.05), gold, 0,1.0,0.21);                                 // belt buckle
      add(body, new THREE.BoxGeometry(0.18,0.2,0.12), MM('#4a3220',1), 0.26,0.9,0.16);                   // belt pouch
      add(body, new THREE.BoxGeometry(0.18,0.06,0.13), MM('#3a2818',1), 0.26,0.99,0.16);                 // pouch flap
      // --- rolled sleeves: thick cuffs at the shoulders ---
      for (const s of [-1,1]) add(body, new THREE.CylinderGeometry(0.13,0.15,0.16,8), cloth2, s*bulk*0.44,shoY-0.02,0);  // rolled sleeve cuffs
      // --- small sack slung on the back (sphere) ---
      addS(body, new THREE.SphereGeometry(0.22,8,7), MM('#9a824e',1), 0,1.42,-0.26);                     // back sack
      add(body, new THREE.CylinderGeometry(0.05,0.08,0.12,6), MM('#7a6638',1), 0,1.62,-0.26);            // sack neck
      add(body, new THREE.TorusGeometry(0.06,0.02,5,10), MM('#3a2818',0.9), 0,1.66,-0.26, Math.PI/2);    // sack tie
      // --- wide-brim straw hat (cone) with a band ---
      addS(head, new THREE.ConeGeometry(0.42,0.26,12), MM('#cfa850',1), 0,0.32,0);                       // wide straw hat
      add(head, new THREE.TorusGeometry(0.4,0.05,6,16), MM('#b89238',1), 0,0.2,0, Math.PI/2);            // brim edge thickening
      add(head, new THREE.CylinderGeometry(0.17,0.2,0.16,10), MM('#c79a44',1), 0,0.4,0);                 // hat crown
      add(head, new THREE.TorusGeometry(0.18,0.035,6,14), MM('#6e3a22',0.9), 0,0.36,0, Math.PI/2);       // hat band
      // --- chunky PICKAXE on rArm: wood haft, iron head, two steel points, binding ---
      add(rArm, new THREE.CylinderGeometry(0.05,0.06,1.55,8), wood, 0,handL+0.18,0.06, 0.32);            // wood haft
      add(rArm, new THREE.SphereGeometry(0.05,6,5), wood, 0,handL-0.5,0.06);                             // haft butt knob
      addS(rArm, new THREE.BoxGeometry(0.16,0.16,0.18), iron, 0.0,handL+0.92,0.31, 0.32);                // iron pick head block
      add(rArm, new THREE.ConeGeometry(0.05,0.42,4), steel, 0.34,handL+0.92,0.31, 0,0,Math.PI/2-0.32);   // steel point (front)
      add(rArm, new THREE.ConeGeometry(0.05,0.42,4), steel, -0.34,handL+0.94,0.31, 0,0,-(Math.PI/2-0.32)); // steel point (back)
      add(rArm, new THREE.TorusGeometry(0.075,0.022,5,12), gold, 0,handL+0.92,0.31, 0,Math.PI/2,0.32);   // head-to-haft binding
      if (rk==='orc'){                                                                                    // ORC nuance — bone tusk-charm dangling from the belt
        add(body, new THREE.CylinderGeometry(0.008,0.008,0.12,4), MM('#3a2818',0.9), -0.22,0.92,0.16);   // charm cord
        add(body, new THREE.ConeGeometry(0.035,0.16,5), MM('#efe6cf',0.85), -0.22,0.82,0.16, Math.PI);   // bone tusk charm
      } else if (rk==='human'){                                                                           // HUMAN nuance — knotted neck kerchief
        add(body, new THREE.BoxGeometry(0.4,0.1,0.36), MM('#9a3a2e',0.9), 0,1.74,0.06);                  // kerchief
        add(body, new THREE.ConeGeometry(0.05,0.16,4), MM('#9a3a2e',0.9), 0.0,1.66,0.2, -0.4);           // kerchief knot tail
      }
      break; }
    case 'soldier': case 'knight': {
      const big = type==='knight';
      // banded cuirass — segmented plate over the torso centre
      addS(body, new THREE.CylinderGeometry(0.34*bulk,0.37*bulk,0.7,8), steel, 0,1.5,0);                  // cuirass
      for (const yb of [1.62,1.44]) add(body, new THREE.TorusGeometry(0.355*bulk,0.028,6,16), iron, 0,yb,0, Math.PI/2);  // plate bands
      add(body, new THREE.BoxGeometry(0.2,0.72,0.4), facM, 0,1.5,0.0);                                    // faction surcoat stripe
      for (const sd of [-1,1]) add(body, new THREE.BoxGeometry(0.04,0.72,0.4), gold, sd*0.12,1.5,0.0);    // gold trim either side of surcoat
      add(body, new THREE.BoxGeometry(0.52,0.14,0.4), MM('#2c2018',1), 0,1.2,0.0);                        // belt
      add(body, new THREE.BoxGeometry(0.12,0.1,0.42), gold, 0,1.2,0.0);                                   // belt buckle
      // layered pauldrons — dome + rim torus (knight bigger)
      for (const s of [-1,1]){
        add(body, new THREE.SphereGeometry(big?0.2:0.15,8,6), steel, s*bulk*0.47,shoY,0);                 // pauldron dome
        add(body, new THREE.TorusGeometry(big?0.18:0.13,0.03,6,14), gold, s*bulk*0.47,shoY-0.04,0, Math.PI/2);  // gilt rim
      }
      // headgear — open nasal helm (soldier) vs closed visored helm + plume (knight)
      addS(head, new THREE.SphereGeometry(big?0.31:0.29,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0); // helm bowl
      add(head, new THREE.TorusGeometry(big?0.3:0.28,0.035,6,16), iron, 0,0.06,0, Math.PI/2);             // helm rim band
      if (big){
        add(head, new THREE.BoxGeometry(0.42,0.2,0.1), iron, 0,0.1,0.24);                                 // closed visor
        for (let i=-1;i<=1;i++) add(head, new THREE.BoxGeometry(0.02,0.16,0.04), MM('#0a0a0a',1), i*0.1,0.1,0.3);  // visor breath slits
        add(head, new THREE.ConeGeometry(0.1,0.5,6), facM, 0,0.55,-0.05);                                 // plume base
        add(head, new THREE.ConeGeometry(0.05,0.3,6), gold, 0,0.78,-0.05);                                // plume tip
      } else {
        add(head, new THREE.BoxGeometry(0.1,0.26,0.12), steel, 0,0.1,0.26);                               // nasal bar
        for (const s of [-1,1]) add(head, new THREE.BoxGeometry(0.12,0.16,0.1), steel, s*0.22,0.14,0.12, 0,s*0.4,0);  // open cheek guards
      }
      // SWORD on rArm — grip + crossguard + fuller blade (longer for knight)
      add(rArm, new THREE.CylinderGeometry(0.055,0.06,0.18,6), MM('#3a2a1a',1), 0,handL-0.02,0.06);       // grip
      add(rArm, new THREE.SphereGeometry(0.06,8,6), gold, 0,handL+0.08,0.06);                             // pommel
      add(rArm, new THREE.BoxGeometry(big?0.46:0.42,0.1,0.1), gold, 0,handL-0.13,0.06);                   // crossguard
      addS(rArm, new THREE.BoxGeometry(big?0.16:0.12, big?1.7:1.3, 0.05), steel, 0,handL-(big?1.05:0.83),0.06);  // blade
      add(rArm, new THREE.BoxGeometry(0.02, big?1.5:1.12, 0.06), iron, 0,handL-(big?1.0:0.78),0.065);     // central fuller groove
      // SHIELD on lArm — faction disc/kite + gold rim + central boss (knight = taller kite)
      if (big){
        addS(lArm, new THREE.BoxGeometry(0.48,0.78,0.06), facM, 0,handL+0.06,0.18);                       // kite shield body
        add(lArm, new THREE.ConeGeometry(0.27,0.4,4), facM, 0,handL-0.4,0.18, Math.PI, Math.PI/4,0);      // kite tapered base
        for (const sd of [-1,1]) add(lArm, new THREE.BoxGeometry(0.04,0.78,0.07), gold, sd*0.24,handL+0.06,0.18);  // gold edge trim
        add(lArm, new THREE.BoxGeometry(0.48,0.05,0.07), gold, 0,handL+0.45,0.18);                        // top gold rim
      } else {
        addS(lArm, new THREE.CylinderGeometry(0.36,0.36,0.07,16), facM, 0,handL+0.1,0.16, Math.PI/2,0,0); // round shield disc
        add(lArm, new THREE.TorusGeometry(0.34,0.05,6,18), gold, 0,handL+0.1,0.16);                       // gold rim
      }
      add(lArm, new THREE.SphereGeometry(0.08,8,6), gold, 0,handL+(big?0.06:0.1),big?0.24:0.22);          // central boss
      break; }
    case 'pikeman': {
      // tidy, drilled line infantry: leather-and-cloth jerkin with a faction stripe + studded shoulder caps
      addS(body, new THREE.CylinderGeometry(0.32*bulk,0.34*bulk,0.66,8), MM('#5a4a32',1), 0,1.48,0);       // light leather jerkin
      add(body, new THREE.BoxGeometry(0.18,0.66,0.4), facM, 0,1.48,0.0);                                    // faction stripe down the chest
      add(body, new THREE.BoxGeometry(0.5,0.13,0.42), MM('#33271a',1), 0,1.2,0.0);                          // cinched belt
      add(body, new THREE.BoxGeometry(0.12,0.12,0.12), gold, 0,1.2,0.22);                                   // belt buckle
      for (const s of [-1,1]){
        add(body, new THREE.SphereGeometry(0.13,8,6,0,Math.PI*2,0,Math.PI*0.6), iron, s*bulk*0.44,shoY,0, s*0.3,0,0);  // studded leather shoulder cap
        add(body, new THREE.SphereGeometry(0.022,6,5), steel, s*bulk*0.44,shoY+0.04,0.12);                  // shoulder-cap stud
      }
      // open kettle helm with a wide brim torus
      addS(head, new THREE.CylinderGeometry(0.255,0.285,0.2,12), iron, 0,0.2,0);                            // kettle helm dome
      add(head, new THREE.SphereGeometry(0.255,12,6,0,Math.PI*2,0,Math.PI*0.5), iron, 0,0.3,0);             // helm crown cap
      add(head, new THREE.TorusGeometry(0.3,0.05,6,16), steel, 0,0.13,0, Math.PI/2);                        // wide kettle brim
      add(head, new THREE.SphereGeometry(0.03,6,5), steel, 0,0.4,0);                                        // crown rivet
      // LONG pike — tall haft reaching well above the shouldered hand, leaf head + gold collar + counterweight
      addS(rArm, new THREE.CylinderGeometry(0.045,0.05,2.9,6), wood, 0,handL+0.6,0.06);                     // pike haft
      add(rArm, new THREE.CylinderGeometry(0.05,0.07,0.18,6), gold, 0,handL+2.0,0.06);                      // socket below the head
      addS(rArm, new THREE.ConeGeometry(0.1,0.55,4), steel, 0,handL+2.32,0.06);                             // leaf spearhead
      add(rArm, new THREE.TorusGeometry(0.07,0.025,6,12), gold, 0,handL+1.86,0.06, Math.PI/2);              // gold collar ferrule
      add(rArm, new THREE.ConeGeometry(0.055,0.16,6), iron, 0,handL-0.84,0.06, Math.PI);                    // butt counterweight cap
      add(rArm, new THREE.SphereGeometry(0.055,8,6), iron, 0,handL-0.76,0.06);                              // butt ball
      // small round buckler with a central boss on the off hand
      addS(lArm, new THREE.CylinderGeometry(0.24,0.24,0.05,16), MM('#4a3a26',1), 0,handL+0.1,0.16, Math.PI/2,0,0);  // buckler face
      add(lArm, new THREE.TorusGeometry(0.235,0.025,6,18), iron, 0,handL+0.1,0.16);                         // riveted iron rim
      add(lArm, new THREE.SphereGeometry(0.07,8,6), steel, 0,handL+0.1,0.21);                               // central boss
      break; }
    case 'halberdier': {                                                                              // tier-2 elite polearm — half-plate over mail + sallet helm + a tall HALBERD (axe-blade + thrust spike + rear hook)
      // half-plate cuirass with a mail skirt + faction tabard
      addS(body, new THREE.CylinderGeometry(0.34*bulk,0.37*bulk,0.7,8), steel, 0,1.5,0);              // breastplate
      add(body, new THREE.CylinderGeometry(0.37*bulk,0.4*bulk,0.18,8), iron, 0,1.18,0);               // mail skirt hem
      for (const yb of [1.6,1.4]) add(body, new THREE.TorusGeometry(0.355*bulk,0.025,6,16), iron, 0,yb,0, Math.PI/2);  // plate bands
      add(body, new THREE.BoxGeometry(0.2,0.66,0.4), facM, 0,1.5,0.0);                                 // faction tabard stripe
      for (const sd of [-1,1]) add(body, new THREE.BoxGeometry(0.03,0.66,0.4), gold, sd*0.12,1.5,0.0); // gold tabard trim
      add(body, new THREE.BoxGeometry(0.5,0.13,0.42), MM('#2c2018',1), 0,1.2,0.0);                     // belt
      add(body, new THREE.BoxGeometry(0.12,0.1,0.12), gold, 0,1.2,0.22);                               // buckle
      for (const s of [-1,1]){                                                                         // ridged pauldrons
        add(body, new THREE.SphereGeometry(0.17,8,6), steel, s*bulk*0.47,shoY,0);
        add(body, new THREE.ConeGeometry(0.07,0.2,5), gold, s*bulk*0.47,shoY+0.13,0); }
      // sallet helm — sleek visored bowl with a tail + breath slit
      addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.58), steel, 0,0.18,0);      // helm bowl
      add(head, new THREE.SphereGeometry(0.3,12,6,0,Math.PI*2,0,Math.PI*0.32), iron, 0,0.04,-0.06);    // swept neck tail
      add(head, new THREE.BoxGeometry(0.4,0.07,0.1), MM('#0a0a0a',1), 0,0.16,0.24);                    // visor slit
      add(head, new THREE.TorusGeometry(0.29,0.03,6,16), gold, 0,0.07,0, Math.PI/2);                   // gilt brow band
      // HALBERD on rArm — long haft, broad axe-blade one side, rear hook, tall top thrust-spike
      addS(rArm, new THREE.CylinderGeometry(0.05,0.055,2.7,6), wood, 0,handL+0.55,0.06);               // haft
      for (const yb of [-0.2,0.7,1.6]) add(rArm, new THREE.TorusGeometry(0.058,0.014,6,10), iron, 0,handL+yb,0.06, Math.PI/2);  // haft bindings
      addS(rArm, new THREE.BoxGeometry(0.5,0.5,0.05), steel, 0.26,handL+1.7,0.06);                     // broad axe-blade
      add(rArm, new THREE.CylinderGeometry(0.0,0.3,0.5,3), steel, 0.5,handL+1.7,0.06, 0,0,-Math.PI/2); // axe edge bevel
      add(rArm, new THREE.ConeGeometry(0.08,0.34,4), iron, -0.18,handL+1.78,0.06, 0,0,2.3);            // rear hook spike
      addS(rArm, new THREE.ConeGeometry(0.07,0.6,6), steel, 0,handL+2.36,0.06);                        // top thrust spike
      add(rArm, new THREE.TorusGeometry(0.07,0.022,6,12), gold, 0,handL+1.98,0.06, Math.PI/2);         // gold collar under the head
      add(rArm, new THREE.ConeGeometry(0.05,0.16,6), iron, 0,handL-0.86,0.06, Math.PI);                // butt counterweight
      break; }
    case 'raider': {                                                                                  // fast flanker — light leather, crossed straps, faction cape, curved sabre + target shield
      // light leather harness with a belt
      addS(body, new THREE.CylinderGeometry(0.3*bulk,0.32*bulk,0.62,8), MM('#4a3326',1), 0,1.5,0);     // light leather harness
      add(body, new THREE.BoxGeometry(0.52,0.16,0.4), MM('#2c2018',1), 0,1.24,0.0);                    // waist belt
      add(body, new THREE.BoxGeometry(0.12,0.12,0.42), gold, 0,1.24,0.0);                              // belt buckle
      // crossed leather straps over the chest — roguish harness
      add(body, new THREE.BoxGeometry(0.1,0.66,0.46), MM('#3a2418',1), -0.14,1.5,0.0, 0,0,0.52);       // strap (left→right)
      add(body, new THREE.BoxGeometry(0.1,0.66,0.46), MM('#3a2418',1), 0.14,1.5,0.0, 0,0,-0.52);       // strap (right→left)
      add(body, new THREE.SphereGeometry(0.05,6,5), iron, 0,1.5,0.24);                                 // strap junction stud
      add(body, new THREE.BoxGeometry(0.14,0.5,0.36), facM, 0.18,1.46,0.04, 0,0,-0.2);                 // faction sash slung across
      // flowing faction CAPE behind the shoulders, slight tilt — fast-flanker silhouette
      addS(body, new THREE.BoxGeometry(0.5,0.98,0.05), facM, 0,1.3,-0.23, 0.13,0,0.05);
      add(body, new THREE.BoxGeometry(0.5,0.08,0.06), MM('#2c2018',1), 0,1.8,-0.2, 0.13);              // cape collar clasp
      // bandana / headwrap with a trailing tail
      add(head, new THREE.BoxGeometry(0.5,0.13,0.44), MM('#7a2f22',0.9), 0,0.16,0.02);                 // raider bandana band
      add(head, new THREE.BoxGeometry(0.12,0.12,0.12), MM('#7a2f22',0.9), -0.22,0.13,-0.16);           // side knot
      add(head, new THREE.ConeGeometry(0.05,0.42,5), MM('#7a2f22',0.9), -0.26,0.06,-0.26, -0.7);       // trailing bandana tail
      if (rk==='orc'){ for (const s of [-1,1]) add(head, new THREE.BoxGeometry(0.05,0.04,0.18), MM('#b8231f',0.9), s*0.18,0.06,0.14, 0,0,s*0.3); }  // war-paint cheek stripes
      // curved SABRE swept forward on rArm — grip + knuckle-guard torus + swept blade
      add(rArm, new THREE.BoxGeometry(0.1,0.16,0.1), MM('#3a2418',1), 0,handL-0.02,0.06);              // wrapped grip
      add(rArm, new THREE.SphereGeometry(0.06,8,6), gold, 0,handL+0.08,0.06);                          // pommel
      add(rArm, new THREE.TorusGeometry(0.12,0.025,6,14,Math.PI*1.1), gold, 0,handL-0.12,0.06, 0,0,Math.PI*0.5);  // knuckle guard
      add(rArm, new THREE.BoxGeometry(0.2,0.05,0.1), gold, 0,handL-0.1,0.06);                          // crossguard
      addS(rArm, new THREE.BoxGeometry(0.07,1.18,0.04), steel, 0.13,handL-0.66,0.06, 0,0,0.3);         // swept sabre blade
      add(rArm, new THREE.BoxGeometry(0.05,0.32,0.05), steel, 0.28,handL-1.22,0.06, 0,0,0.62);         // forward-swept tip
      // tiny target shield on lArm
      addS(lArm, new THREE.CylinderGeometry(0.2,0.2,0.05,16), MM('#3a2a1e',1), 0,handL+0.1,0.14, Math.PI/2,0,0);  // tiny target shield
      add(lArm, new THREE.TorusGeometry(0.18,0.03,6,16), iron, 0,handL+0.1,0.16, Math.PI/2,0,0);       // shield rim
      add(lArm, new THREE.SphereGeometry(0.06,8,6), gold, 0,handL+0.1,0.2);                            // shield boss
      break; }
    case 'banneret': {
      // ---- ornate officer's cuirass + surcoat (commanding, regal) ----
      addS(body, new THREE.CylinderGeometry(0.35*bulk,0.37*bulk,0.72,8), steel, 0,1.5,0);              // officer's cuirass
      add(body, new THREE.TorusGeometry(0.37*bulk,0.035,6,16), gold, 0,1.84,0, Math.PI/2);             // gilt gorget collar
      add(body, new THREE.BoxGeometry(0.74*bulk,0.07,0.74*bulk), gold, 0,1.16,0);                      // gilt waist fauld rim
      add(body, new THREE.BoxGeometry(0.22,0.74,0.42), facM, 0,1.5,0.0);                               // surcoat (faction colour)
      add(body, new THREE.BoxGeometry(0.04,0.74,0.42), gold, -0.13,1.5,0.0);                           // surcoat gold piping
      add(body, new THREE.BoxGeometry(0.04,0.74,0.42), gold, 0.13,1.5,0.0);                            // surcoat gold piping
      add(body, new THREE.BoxGeometry(0.3,0.34,0.4), facM, 0,1.06,0.0);                                // surcoat skirt tail (below cuirass)
      add(body, new THREE.SphereGeometry(0.06,8,6), gold, 0,1.52,0.21);                                // central rondel boss
      // gilt-rimmed pauldrons
      for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.18,10,8), steel, s*bulk*0.48,shoY,0);   // pauldron
        add(body, new THREE.TorusGeometry(0.16,0.03,6,14), gold, s*bulk*0.48,shoY+0.02,0, Math.PI/2);       // gilt rim
        add(body, new THREE.ConeGeometry(0.05,0.16,5), gold, s*bulk*0.5,shoY+0.16,0, 0,0,s*0.5); }          // small crest spike
      // ---- helm: gold brow-band + tall command plume ----
      addS(head, new THREE.SphereGeometry(0.29,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);      // helm dome
      add(head, new THREE.BoxGeometry(0.46,0.1,0.34), gold, 0,0.2,0.04);                               // officer brow-band
      add(head, new THREE.BoxGeometry(0.1,0.24,0.1), steel, 0,0.1,0.27);                               // nasal bar
      add(head, new THREE.CylinderGeometry(0.05,0.07,0.1,8), gold, 0,0.42,-0.04);                      // plume socket
      add(head, new THREE.ConeGeometry(0.1,0.5,6), facM, 0,0.58,-0.04);                                // tall command plume
      add(head, new THREE.ConeGeometry(0.05,0.22,6), gold, 0,0.78,-0.04);                              // plume tip flash
      // ---- arming sword on rArm ----
      add(rArm, new THREE.BoxGeometry(0.1,0.16,0.1), gold, 0,handL-0.02,0.06);                         // grip
      add(rArm, new THREE.BoxGeometry(0.4,0.08,0.1), gold, 0,handL-0.13,0.06);                         // crossguard
      add(rArm, new THREE.SphereGeometry(0.07,8,6), gold, 0,handL+0.08,0.06);                          // pommel
      addS(rArm, new THREE.BoxGeometry(0.1,1.0,0.05), steel, 0,handL-0.62,0.06);                       // arming sword blade
      add(rArm, new THREE.ConeGeometry(0.05,0.16,4), steel, 0,handL-1.18,0.06);                        // blade point
      // ---- TALL BANNER on lArm: pole + gold finial + heraldic flag + base trim + emblem boss ----
      addS(lArm, new THREE.CylinderGeometry(0.045,0.05,3.0,6), wood, 0,handL+0.7,0.05);                // banner pole
      add(lArm, new THREE.CylinderGeometry(0.06,0.06,0.18,6), gold, 0,handL-0.02,0.05);                // gilt hand-grip wrap
      add(lArm, new THREE.SphereGeometry(0.07,8,6), gold, 0,handL+2.18,0.05);                          // finial knop
      add(lArm, new THREE.ConeGeometry(0.09,0.34,6), gold, 0,handL+2.4,0.05);                          // pole finial spike
      addS(lArm, new THREE.BoxGeometry(0.7,0.95,0.04), facM, 0.37,handL+1.55,0.05);                    // heraldic flag (faction colour)
      add(lArm, new THREE.BoxGeometry(0.72,0.1,0.05), gold, 0.37,handL+2.0,0.05);                      // flag top trim
      add(lArm, new THREE.BoxGeometry(0.72,0.1,0.05), gold, 0.37,handL+1.1,0.05);                      // flag base trim
      add(lArm, new THREE.TorusGeometry(0.13,0.025,6,16), gold, 0.5,handL+1.55,0.06, Math.PI/2);       // emblem ring
      add(lArm, new THREE.SphereGeometry(0.08,8,6), gold, 0.5,handL+1.55,0.06);                        // emblem boss
      // swallow-tail flag cuts (small faction triangles fluttering off the fly edge)
      for (const s of [-1,1]) add(lArm, new THREE.ConeGeometry(0.12,0.26,3), facM, 0.62,handL+1.55+s*0.28,0.05, 0,0,Math.PI/2);
      if (rk==='orc') add(lArm, new THREE.BoxGeometry(0.5,0.06,0.05), MM('#7a2f22',0.9), 0.37,handL+1.55,0.06);  // orc war-paint slash on the flag
      break; }
    case 'dreadhorn': {                                                                                 // dark orcish herald — hooded robe, war-horn + bone totem, ritual menace
      const bone = MM('#ded7c1',0.8), darkBone = MM('#b8b09a',0.85), crimson = MM('#6a1f2c',0.85);
      // ---- hooded herald robe (cone parented to body → it sways with the walk) ----
      addS(body, new THREE.ConeGeometry(0.48*bulk,1.3,12), MM('#241b2a',1), 0,0.68,0);                 // dark herald robe
      add(body, new THREE.TorusGeometry(0.44*bulk,0.055,6,16), crimson, 0,0.55,0, Math.PI/2);          // crimson hem
      add(body, new THREE.TorusGeometry(0.34*bulk,0.025,6,16), MM('#8a2434',0.7,0,'#8a2434',0.4), 0,0.92,0, Math.PI/2);  // crimson cord girdle, faint glow
      add(body, new THREE.BoxGeometry(0.18,0.74,0.36), facM, 0,1.46,0.0);                              // faction stole down the chest
      add(body, new THREE.BoxGeometry(0.18,0.08,0.38), crimson, 0,1.12,0.0);                           // stole tassel band
      for (const s of [-1,1]) add(body, new THREE.OctahedronGeometry(0.05,0), bone, s*0.06,1.06,0.02); // bone trophies on the stole
      // dark layered pauldrons with a crimson ridge
      for (const s of [-1,1]){ addS(body, new THREE.SphereGeometry(0.17,8,6,0,Math.PI*2,0,Math.PI*0.6), MM('#16121c',1), s*bulk*0.47,shoY+0.02,0);
        add(body, new THREE.ConeGeometry(0.05,0.16,5), crimson, s*bulk*0.47,shoY+0.14,0, 0,0,s*0.4); } // pauldron spike
      if (rk==='orc') add(body, new THREE.BoxGeometry(0.46,0.09,0.36), MM('#8a1f1f',0.9), 0,1.78,0.0); // orc war-paint band
      // ---- deep cowl with glowing eyes (head local space) ----
      addS(head, new THREE.ConeGeometry(0.31,0.56,10), MM('#1d1626',1), 0,0.36,0);                     // deep cowl
      add(head, new THREE.ConeGeometry(0.26,0.42,10,0,Math.PI*2,0,Math.PI*0.9), MM('#0e0a14',1), 0,0.18,0.04);  // shadowed cowl interior
      add(head, new THREE.SphereGeometry(0.05,8,6), eyeGlow, 0.085,0.16,0.18);                         // glowing eyes
      add(head, new THREE.SphereGeometry(0.05,8,6), eyeGlow, -0.085,0.16,0.18);
      add(head, new THREE.OctahedronGeometry(0.04,0), MM('#8a2434',0.4,0,'#8a2434',0.9), 0,0.5,0.04);  // crimson cowl-tip gem
      // ---- a great twisted WAR-HORN raised in the right hand ----
      add(rArm, new THREE.SphereGeometry(0.06,8,6), MM('#15121a',1), 0,handL+0.06,0.07);                  // dark mouthpiece (at the hand)
      add(rArm, new THREE.TorusGeometry(0.07,0.02,6,12), gold, 0,handL+0.06,0.07, Math.PI/2,0,0.12);     // gold mouthpiece ring
      add(rArm, new THREE.CylinderGeometry(0.07,0.14,0.86,10), MM('#cdbf9c',0.85), 0,handL-0.40,0.1, 0.12);  // tapered horn body (narrow at hand, wide at bell)
      add(rArm, new THREE.TorusGeometry(0.1,0.028,6,14), gold, 0,handL-0.16,0.09, Math.PI/2,0,0.12);     // gold band
      add(rArm, new THREE.CylinderGeometry(0.21,0.14,0.22,12), darkBone, 0,handL-0.92,0.15, 0.12);       // flared bell at the far end
      add(rArm, new THREE.SphereGeometry(0.1,8,6), MM('#ff6a2a',0.3,0,'#ff6a2a',1.6), 0,handL-0.98,0.18);  // ember glow inside the bell
      // ---- bone-skull totem staff in the left hand ----
      addS(lArm, new THREE.CylinderGeometry(0.04,0.045,1.4,6), wood, 0,handL-0.4,0.05);                // totem staff
      for (const wy of [-0.2,0.1]) add(lArm, new THREE.TorusGeometry(0.06,0.018,6,10), crimson, 0,handL+wy,0.05, Math.PI/2);  // crimson binding wraps
      add(lArm, new THREE.IcosahedronGeometry(0.17,0), bone, 0,handL-1.12,0.05);                       // bone skull icon
      add(lArm, new THREE.BoxGeometry(0.16,0.05,0.05), MM('#0e0a14',1), 0,handL-1.16,0.16);            // skull eye-shadow
      for (const s of [-1,1]) add(lArm, new THREE.SphereGeometry(0.035,6,6), eyeGlow, s*0.06,handL-1.1,0.18);  // skull glowing eyes
      for (const s of [-1,1]) add(lArm, new THREE.ConeGeometry(0.05,0.22,5), bone, s*0.13,handL-1.02,0.05, 0,0,s*0.8);  // two curled horns
      add(lArm, new THREE.ConeGeometry(0.05,0.14,5), bone, 0,handL-1.28,0.05, Math.PI);               // skull jaw
      break; }
    case 'berserker': {                                                                                 // ORC-ONLY — bare-chested fury: crossed straps, heavy belt, war paint, scars, bone necklace, topknot, twin crude axes
      // bare muscular chest — crossed leather bandoliers + a heavy studded belt
      add(body, new THREE.BoxGeometry(0.13,0.78,0.5), MM('#3a2418',1), -0.15,1.5,0.04, 0,0,0.55);       // crossed strap (left→right)
      add(body, new THREE.BoxGeometry(0.13,0.78,0.5), MM('#3a2418',1), 0.15,1.5,0.04, 0,0,-0.55);       // crossed strap (right→left)
      add(body, new THREE.BoxGeometry(0.1,0.1,0.12), iron, 0,1.5,0.26);                                  // strap cross-buckle
      add(body, new THREE.BoxGeometry(0.54*bulk,0.2,0.44), MM('#2c2018',1), 0,1.22,0.0);                 // heavy belt
      add(body, new THREE.BoxGeometry(0.14,0.16,0.12), iron, 0,1.22,0.24);                               // belt iron clasp
      for (const sd of [-1,1]) add(body, new THREE.SphereGeometry(0.03,5,4), gold, sd*0.18,1.22,0.23);   // belt studs
      // war-paint stripes raked down the bare chest + a couple of pale scars
      for (const sd of [-1,1]) add(body, new THREE.BoxGeometry(0.05,0.46,0.02), MM('#b8231f',0.9), sd*0.13,1.52,0.27, sd*0.1);  // red chest stripes
      add(body, new THREE.BoxGeometry(0.22,0.025,0.02), MM('#caa', 0.8), 0.1,1.62,0.28, 0,0,-0.7);       // pale scar (slash)
      add(body, new THREE.BoxGeometry(0.16,0.025,0.02), MM('#caa', 0.8), -0.12,1.4,0.28, 0,0,0.5);       // second scar
      // bone necklace — ring of little tusk-bones across the collar
      for (let i=0;i<7;i++){ const a=(i/6-0.5)*1.9; add(body, new THREE.ConeGeometry(0.022,0.11,4), MM('#ded7c1',0.8), Math.sin(a)*0.26,1.78-Math.abs(a)*0.05,0.2+Math.cos(a)*0.04, Math.PI*0.5+a*0.3,0,a*0.2); }
      // jagged asymmetric shoulder spikes (heavier on the right)
      addS(body, new THREE.ConeGeometry(0.11,0.3,5), steel, 0.33*bulk,1.96,0, 0,0,-0.7);                 // big right shoulder spike
      addS(body, new THREE.ConeGeometry(0.08,0.22,5), steel, 0.4*bulk,1.84,0.1, 0,0,-1.05);              // second right spike
      add(body, new THREE.ConeGeometry(0.07,0.18,5), iron, -0.34*bulk,1.92,0, 0,0,0.8);                  // smaller left shoulder spike
      add(body, new THREE.SphereGeometry(0.05,6,5), iron, 0.36*bulk,1.84,0.04);                          // spike base lump
      // head — red war-paint band across the eyes + a savage topknot
      add(head, new THREE.BoxGeometry(0.52,0.1,0.46), MM('#b8231f',0.9), 0,0.02,0.02);                   // war-paint band over the eyes
      add(head, new THREE.BoxGeometry(0.1,0.05,0.3), MM('#b8231f',0.9), 0.16,-0.06,0.18, 0,0,-0.5);      // paint streak down one cheek
      add(head, new THREE.SphereGeometry(0.17,8,7), MM('#2f2a1e',1), 0,0.24,-0.04, 0.2);                 // shaved scalp / hair pad
      add(head, new THREE.CylinderGeometry(0.07,0.025,0.52,5), MM('#2f2a1e',1), 0,0.52,-0.07, 0.18);     // topknot
      add(head, new THREE.TorusGeometry(0.045,0.02,5,10), MM('#3a2418',1), 0,0.34,-0.05, Math.PI/2);     // topknot binding
      // TWIN crude war-axes — one per hand, notched heads, butt spikes, asymmetric splay
      for (const arm of [rArm, lArm]){
        const r = arm===rArm, sgn = r?1:-1;
        add(arm, new THREE.CylinderGeometry(0.045,0.058,0.98,6), wood, 0,handL-0.3,0.08, 0,0,sgn*0.05);  // rough wood haft
        add(arm, new THREE.TorusGeometry(0.05,0.018,5,10), MM('#3a2418',1), 0,handL-0.02,0.08, Math.PI/2);   // grip wrap near hand
        addS(arm, new THREE.BoxGeometry(0.32,0.27,0.05), r?steel:iron, sgn*0.16,handL-0.66,0.08, 0,0,sgn*0.42);  // crude axe head
        add(arm, new THREE.BoxGeometry(0.14,0.1,0.06), r?steel:iron, sgn*0.31,handL-0.74,0.08, 0,0,sgn*0.42);    // jagged beard of the blade
        add(arm, new THREE.ConeGeometry(0.045,0.16,4), iron, sgn*0.18,handL-0.5,0.08, 0,0,-sgn*0.55);    // notch / back-spur
        add(arm, new THREE.BoxGeometry(0.02,0.13,0.055), MM('#caa',0.7), sgn*0.06,handL-0.66,0.085, 0,0,sgn*0.42);  // crude notch line on blade
        add(arm, new THREE.ConeGeometry(0.04,0.13,5), iron, 0,handL-0.82,0.08, Math.PI);                 // butt spike
      }
      break; }
    case 'glaivedancer': {                                                                              // ELF-ONLY — flowing duelist with a long moon-bladed glaive
      const leaf = MM('#5fe0a0',0.6,0,'#3fb878',0.5);                                                  // glowing leaf trim
      const moon = MM('#cfeefe',0.3,0,'#a8ddf2',0.55);                                                 // pale-blue gleaming blade
      addS(body, new THREE.CylinderGeometry(0.27*bulk,0.3*bulk,0.66,8), MM('#1f4a3a',1), 0,1.52,0);    // deep-green wrap
      add(body, new THREE.BoxGeometry(0.16,0.66,0.4), MM('#d8c878',1,0.2,'#d8c878',0.3), 0,1.5,0.0);   // glowing gold sash
      for (const s of [-1,1]) add(body, new THREE.OctahedronGeometry(0.05,0), leaf, s*0.1,1.66,0.21, 0,0,s*0.5);  // leaf-trim clasps on the sash
      add(body, new THREE.BoxGeometry(0.2,0.05,0.34), leaf, 0,1.2,0.0);                                 // lower sash leaf band
      add(body, new THREE.BoxGeometry(0.46,0.16,0.42), MM('#163c2e',1), 0,1.22,0.0);                    // wrap waist fold
      addS(body, new THREE.BoxGeometry(0.46,1.05,0.04), MM('#2a6a4e',0.8), 0.1,1.18,-0.24, 0.2,0,0.1);  // flowing scarf trailing behind
      add(body, new THREE.BoxGeometry(0.3,0.34,0.04), MM('#2a6a4e',0.8), 0.18,0.6,-0.34, 0.34,0,0.1);   // scarf tail flutter
      add(body, new THREE.OctahedronGeometry(0.045,0), leaf, 0.2,0.46,-0.4, 0,0,0.4);                   // leaf at scarf tip
      add(head, new THREE.TorusGeometry(0.26,0.025,6,16), MM('#d8c878',0.6,0.3,'#d8c878',0.5), 0,0.18,0, Math.PI/2);  // elven circlet
      add(head, new THREE.OctahedronGeometry(0.05,0), MM('#9fe6c4',0.3,0,'#5fe0a0',1.4), 0,0.3,0.24);   // faint circlet gem (brow)
      for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.035,0.16,4), leaf, s*0.2,0.22,0.12, 0,0,s*0.7);  // circlet leaf points
      // light gold-trimmed greaves on the shins (attach to root g, feet at 0)
      for (const s of [-1,1]){ add(g, new THREE.CylinderGeometry(0.12,0.1,0.34,6), MM('#234c3c',1), s*0.16,0.3,0.02);  // greave
        add(g, new THREE.TorusGeometry(0.115,0.018,6,12), gold, s*0.16,0.46,0.02, Math.PI/2);           // gold top trim
        add(g, new THREE.TorusGeometry(0.105,0.016,6,12), gold, s*0.16,0.16,0.02, Math.PI/2); }         // gold ankle trim
      // long MOON-GLAIVE — tall slender haft, curved pale-blue blade with tip-sweep, counterweight orb
      add(rArm, new THREE.CylinderGeometry(0.038,0.045,2.0,6), MM('#3a4a40',1), 0,handL+0.3,0.08);      // tall slender haft
      add(rArm, new THREE.TorusGeometry(0.06,0.02,6,12), gold, 0,handL+0.04,0.08, Math.PI/2);           // grip-wrap collar
      add(rArm, new THREE.CylinderGeometry(0.05,0.05,0.18,6), gold, 0,handL+1.26,0.08);                 // blade socket
      addS(rArm, new THREE.BoxGeometry(0.07,0.66,0.035), moon, 0.16,handL+1.6,0.08, 0,0,0.42);          // curved gleaming pale-blue blade
      addS(rArm, new THREE.BoxGeometry(0.05,0.34,0.03), MM('#eaf8ff',0.25,0,'#cfeefe',0.7), 0.32,handL+1.88,0.08, 0,0,0.95);  // moon tip-sweep
      add(rArm, new THREE.OctahedronGeometry(0.05,0), moon, 0.16,handL+1.34,0.08, 0,0,0.42);            // glowing edge gem at blade base
      add(rArm, new THREE.SphereGeometry(0.07,8,6), MM('#d8c878',0.5,0.3,'#d8c878',0.2), 0,handL-0.72,0.08);  // counterweight orb
      add(rArm, new THREE.TorusGeometry(0.06,0.02,6,12), gold, 0,handL-0.6,0.08, Math.PI/2);            // orb collar
      break; }
    case 'legionnaire': {                                                                               // HUMAN-ONLY — disciplined Roman line infantry: lorica cuirass, gladius, tower shield, crested helm
      addS(body, new THREE.CylinderGeometry(0.32*bulk,0.34*bulk,0.68,8), steel, 0,1.5,0);               // segmented lorica cuirass
      for (let i=0;i<3;i++) add(body, new THREE.CylinderGeometry(0.345*bulk,0.345*bulk,0.05,8), iron, 0,1.32+i*0.17,0);  // banded plate ridges
      for (const s of [-1,1]) add(body, new THREE.CylinderGeometry(0.13,0.13,0.18,8), steel, s*bulk*0.42,shoY-0.02,0, 0,0,s*0.3);  // banded shoulder guards
      add(body, new THREE.BoxGeometry(0.54,0.1,0.41), MM('#8a3a2e',0.9), 0,1.78,0.0);                    // red officer band
      add(body, new THREE.BoxGeometry(0.5,0.16,0.4), MM('#2c2018',1), 0,1.26,0.0);                       // belt
      add(body, new THREE.BoxGeometry(0.12,0.1,0.42), gold, 0,1.26,0.01);                                // belt buckle
      for (const sd of [-1.5,-0.5,0.5,1.5]) add(body, new THREE.BoxGeometry(0.11,0.34,0.42), MM('#6a4a2e',0.95), sd*0.13,1.06,0.0);  // pteruges skirt strips
      addS(head, new THREE.SphereGeometry(0.29,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);        // crested helm dome
      addS(head, new THREE.BoxGeometry(0.08,0.16,0.5), MM('#b8231f',0.85), 0,0.42,0, -0.12);             // front-to-back red crest
      add(head, new THREE.BoxGeometry(0.06,0.05,0.46), gold, 0,0.33,0, -0.12);                           // crest base box
      add(head, new THREE.BoxGeometry(0.52,0.08,0.1), steel, 0,0.06,0.22);                               // brow guard
      for (const s of [-1,1]) add(head, new THREE.BoxGeometry(0.07,0.22,0.2), iron, s*0.24,0.04,0.1);    // cheek guards
      // gladius — short stabbing sword on the right hand
      add(rArm, new THREE.BoxGeometry(0.09,0.14,0.09), wood, 0,handL-0.02,0.06);                         // grip
      add(rArm, new THREE.SphereGeometry(0.06,8,6), gold, 0,handL-0.1,0.06);                             // pommel
      add(rArm, new THREE.BoxGeometry(0.22,0.05,0.1), gold, 0,handL+0.06,0.06);                          // crossguard
      addS(rArm, new THREE.BoxGeometry(0.09,0.6,0.04), steel, 0,handL+0.4,0.06);                         // short blade
      add(rArm, new THREE.ConeGeometry(0.045,0.12,4), steel, 0,handL+0.76,0.06);                         // blade tip
      // TOWER SHIELD — the formation fantasy: tall rectangle, faction field, gold rims, boss + vertical spine
      addS(lArm, new THREE.BoxGeometry(0.5,0.95,0.06), facM, 0,handL+0.16,0.2);                          // shield field (faction colour)
      add(lArm, new THREE.BoxGeometry(0.54,0.07,0.08), gold, 0,handL+0.62,0.2);                          // top rim
      add(lArm, new THREE.BoxGeometry(0.54,0.07,0.08), gold, 0,handL-0.3,0.2);                           // bottom rim
      add(lArm, new THREE.BoxGeometry(0.1,0.95,0.07), gold, 0,handL+0.16,0.21);                          // vertical spine
      add(lArm, new THREE.CylinderGeometry(0.1,0.1,0.06,12), iron, 0,handL+0.16,0.24, Math.PI/2,0,0);    // central boss disc
      add(lArm, new THREE.SphereGeometry(0.08,10,8), gold, 0,handL+0.16,0.26);                           // boss dome
      break; }
    case 'archer': {                                                                                    // ranged hunter — hooded ranger, leather jerkin, back quiver, recurve bow on the off hand
      const hoodCol = rk==='elf' ? '#2f4a40' : rk==='orc' ? '#3a3326' : '#2f4628';                       // human=green, orc=earth, elf=deep teal
      // ---- HOOD (sphere cap with a forward point + brow shadow) ----
      addS(head, new THREE.SphereGeometry(0.31,12,9,0,Math.PI*2,0,Math.PI*0.66), MM(hoodCol,0.95), 0,0.18,0);  // hood shell
      add(head, new THREE.ConeGeometry(0.12,0.46,7), MM(hoodCol,0.95).clone? MM(hoodCol,0.95):MM(hoodCol,0.95), 0,0.3,-0.18, -0.55);  // hood crown point
      add(head, new THREE.BoxGeometry(0.46,0.1,0.2), MM('#1d2a18',1), 0,0.3,0.16, -0.18);                 // hood brow shadow
      add(head, new THREE.BoxGeometry(0.1,0.34,0.1), MM(hoodCol,0.95), 0.22,0.06,-0.16, 0,0,0.3);         // hood cheek drape
      add(head, new THREE.BoxGeometry(0.1,0.34,0.1), MM(hoodCol,0.95), -0.22,0.06,-0.16, 0,0,-0.3);
      // ---- LEATHER JERKIN with stitching, collar, belt, bracers ----
      addS(body, new THREE.CylinderGeometry(0.31*bulk,0.34*bulk,0.62,8), MM('#4a3a26',1), 0,1.46,0);      // jerkin
      add(body, new THREE.BoxGeometry(0.04,0.6,0.36), MM('#2e2316',1), 0,1.46,0.0);                       // centre seam
      for (const s of [-1,1]) add(body, new THREE.BoxGeometry(0.32,0.04,0.02), MM('#caa869',0.9), s*0.0,1.62+s*0.16,0.31, 0,0,0);  // chest stitch rows
      add(body, new THREE.TorusGeometry(0.18,0.03,5,12,Math.PI), MM('#caa869',0.9), 0,1.74,0.18, -0.4,0,Math.PI);  // collar lacing
      add(body, new THREE.BoxGeometry(0.5,0.14,0.4), MM('#2c2018',1), 0,1.2,0.0);                         // belt
      add(body, new THREE.BoxGeometry(0.12,0.16,0.06), gold, 0,1.2,0.21);                                 // belt buckle
      add(body, new THREE.BoxGeometry(0.16,0.5,0.36), facM, 0,1.46,0.0);                                  // faction baldric stripe
      for (const ar of [lArm,rArm]) add(ar, new THREE.CylinderGeometry(0.19*bulk,0.19*bulk,0.24,8), MM('#3a2c1a',1), 0,handL+0.28,0);  // leather bracers
      // ---- BACK QUIVER (tilted cylinder) bristling with fletched arrows ----
      add(body, new THREE.CylinderGeometry(0.1,0.12,0.74,8), MM('#5a3f24',1), -0.22,1.5,-0.24, 0.32,0,0.22);  // quiver body
      add(body, new THREE.TorusGeometry(0.1,0.025,5,12), MM('#caa869',0.9), -0.27,1.83,-0.18, 0.32+Math.PI/2,0,0.22);  // quiver rim band
      add(body, new THREE.BoxGeometry(0.04,0.74,0.04), MM('#3a2818',1), 0.18,1.5,-0.26, -0.5,0,-0.4);     // shoulder strap
      const fletchCol = rk==='orc' ? MM('#8a2820',0.95) : rk==='elf' ? MM('#cfe9d8',0.85) : facM;         // orc=red feathers, elf=pale, human=faction
      for (let i=0;i<5;i++){
        const ox=-0.3+i*0.045, oz=-0.24;
        add(body, new THREE.CylinderGeometry(0.012,0.012,0.46,4), wood, ox,2.02,oz, 0.32,0,0.22);          // arrow shaft
        add(body, new THREE.ConeGeometry(0.045,0.16,4), fletchCol, ox-0.06,2.16,oz-0.04, 0.32,0,0.22);     // fletching
      }
      // ---- RECURVE BOW on the off hand (lArm) — arc + curled limb tips + string + grip wrap ----
      const bowMat = rk==='orc' ? MM('#d8cdb0',0.85) : rk==='elf' ? gold : wood;                          // orc=bone, elf=gold, human=wood
      addS(lArm, new THREE.TorusGeometry(0.5,0.04,6,18,Math.PI*1.25), bowMat, 0,handL,0.1, 0, Math.PI/2, -0.39);  // recurve arc
      for (const s of [-1,1]) add(lArm, new THREE.ConeGeometry(0.045,0.2,5), bowMat, 0,handL+s*0.5,0.1, s>0?0.4:Math.PI-0.4, Math.PI/2, 0);  // curled limb tips
      add(lArm, new THREE.CylinderGeometry(0.05,0.05,0.2,6), MM('#3a2818',1), 0,handL,0.1, 0,0,0);          // grip wrap (leather)
      add(lArm, new THREE.CylinderGeometry(0.011,0.011,0.96,4), MM('#e8e4d8',0.6), 0,handL,0.11);          // bowstring
      // racial flourish: orc crude sinew lashings + feather; elf gold-tipped nock ornament
      if (rk==='orc'){
        for (const s of [-1,1]) add(lArm, new THREE.TorusGeometry(0.05,0.012,4,8), MM('#6a5236',1), 0,handL+s*0.32,0.1, Math.PI/2,0,0);  // sinew lashings
        add(lArm, new THREE.ConeGeometry(0.05,0.18,4), MM('#8a2820',0.95), -0.07,handL+0.46,0.1, 0.5,0,0); // bone-bow feather
      } else if (rk==='elf'){
        for (const s of [-1,1]) add(lArm, new THREE.OctahedronGeometry(0.05,0), MM('#fff2c0',0.3,0.4,'#ffe9a0',0.6), 0,handL+s*0.52,0.1);  // glowing gold nock gems
        add(head, new THREE.TorusGeometry(0.24,0.015,5,14), gold, 0,0.16,0.04, Math.PI/2);                 // slim circlet under hood
      } else {
        add(rArm, new THREE.ConeGeometry(0.04,0.34,4), wood, 0,handL-0.16,0.06, 0.2);                      // nocked arrow ready in draw hand
        add(rArm, new THREE.ConeGeometry(0.04,0.12,4), facM, 0,handL-0.34,0.06, Math.PI+0.2);              // its fletching
      }
      break; }
    case 'mage': case 'cleric': {
      const holy = type==='cleric';
      const robeM = holy ? MM('#efe7d2',0.95) : cloth;                                                 // ivory robe for cleric, kit cloth for mage
      const trimM = holy ? gold : facM;
      // ---- flowing robe: cone skirt + hem trim torus + layered pleats (parented to body → leans/bobs) ----
      addS(body, new THREE.ConeGeometry(0.5*bulk,1.4,12), robeM, 0,0.66,0);                             // long robe
      add(body, new THREE.ConeGeometry(0.44*bulk,1.0,12), cloth2, 0,0.5,0.02);                          // inner under-robe layer
      add(body, new THREE.TorusGeometry(0.46*bulk,0.05,6,16), trimM, 0,0.55,0, Math.PI/2);              // hem trim
      for (const s of [-1,1]) add(body, new THREE.BoxGeometry(0.07,0.95,0.05), trimM, s*0.16*bulk,0.95,0.24, 0.04,0,0);  // front pleat folds
      // ---- gem-runner stole down the chest with 3 gems ----
      add(body, new THREE.BoxGeometry(0.2,0.78,0.36), trimM, 0,1.5,0.0);                                // stole band
      for (let i=0;i<3;i++) add(body, new THREE.OctahedronGeometry(0.05,0), MM(holy?'#7fe3a8':accent,0.3,0,holy?'#5fd98e':accent,1.6), 0,1.78-i*0.26,0.2);  // stole gems
      // ---- draped sleeves over the shoulders ----
      for (const s of [-1,1]) add(body, new THREE.ConeGeometry(0.16,0.5,8), robeM, s*bulk*0.46,shoY-0.06,0, Math.PI,0,s*0.18);  // hanging sleeve cuffs
      if (holy){
        addS(head, new THREE.SphereGeometry(0.28,12,8,0,Math.PI*2,0,Math.PI*0.62), MM('#efe7d2',0.92), 0,0.18,0);  // ivory cowl
        add(head, new THREE.ConeGeometry(0.2,0.36,8), MM('#e4dcc4',0.92), 0,0.16,-0.16, -0.5);          // cowl drape point
        add(head, new THREE.TorusGeometry(0.27,0.045,6,18), gold, 0,0.34,0, Math.PI/2);                 // GOLD HALO circlet (floats above)
        for (let i=0;i<8;i++){ const a=i/8*6.28; add(head, new THREE.SphereGeometry(0.018,5,4), MM('#ffe9a0',0.3,0,'#ffcf5a',1.6), Math.cos(a)*0.27,0.34,Math.sin(a)*0.27); }  // halo sparkle beads
      } else {
        addS(head, new THREE.ConeGeometry(0.26,0.66,10), cloth, 0,0.52,0.0, 0.06);                      // tall wizard hat (slight lean)
        add(head, new THREE.TorusGeometry(0.28,0.05,6,16), facM, 0,0.18,0, Math.PI/2);                  // hat brim
        add(head, new THREE.ConeGeometry(0.27,0.1,10), MM('#2a2438',0.95), 0,0.22,0);                   // brim underside band
        add(head, new THREE.SphereGeometry(0.07,10,8), MM(accent,0.25,0,accent,2.0), 0.04,0.84,-0.02);  // glowing hat-tip gem
        for (let i=0;i<3;i++){ const a=i/3*6.28; add(head, new THREE.OctahedronGeometry(0.025,0), MM(accent,0.3,0,accent,1.4), Math.cos(a)*0.16,0.46,Math.sin(a)*0.16); }  // star-runes on the hat
      }
      // ---- staff on rArm ----
      addS(rArm, new THREE.CylinderGeometry(0.045,0.05,1.75,6), wood, 0,handL+0.28,0.05);               // staff haft
      add(rArm, new THREE.TorusGeometry(0.025,0.012,5,10), gold, 0,handL-0.42,0.05, Math.PI/2);         // grip wrap ring
      if (holy){
        // cleric — golden cross finial + soft green heal-glow orb
        add(rArm, new THREE.BoxGeometry(0.07,0.4,0.06), gold, 0,handL+1.34,0.05);                       // cross stem
        add(rArm, new THREE.BoxGeometry(0.28,0.07,0.06), gold, 0,handL+1.4,0.05);                       // cross arm
        add(rArm, new THREE.SphereGeometry(0.13,12,10), MM('#bff0cf',0.25,0,'#5fd98e',1.6), 0,handL+1.12,0.05);  // heal-glow orb
        add(rArm, new THREE.TorusGeometry(0.15,0.025,6,14), gold, 0,handL+1.12,0.05, Math.PI/2);        // orb cradle ring
        for (const s of [-1,1]) add(rArm, new THREE.ConeGeometry(0.03,0.16,4), gold, s*0.13,handL+1.16,0.05, 0,0,s*-0.4);  // cradle prongs
      } else {
        // mage — accent orb in a gold ring with prongs
        add(rArm, new THREE.SphereGeometry(0.16,12,10), MM(accent,0.25,0,accent,2.0), 0,handL+1.16,0.05);  // accent ORB
        add(rArm, new THREE.TorusGeometry(0.2,0.035,6,16), gold, 0,handL+1.16,0.05);                    // gold ring
        for (let i=0;i<3;i++){ const a=i/3*6.28+0.5; add(rArm, new THREE.ConeGeometry(0.04,0.16,4), gold, Math.cos(a)*0.18,handL+1.16,0.05+Math.sin(a)*0.18, 0,0,a); }  // orb prongs
        add(rArm, new THREE.SphereGeometry(0.04,8,6), MM(accent,0.3,0,accent,1.4), 0,handL+1.4,0.05);   // crowning spark
      }
      break; }
    case 'champion': {                                                                                  // ELITE — heavy plate + gold-spiked pauldrons + tabard for ALL, then a racial branch
      const warpaint = MM('#9a3322',0.9);                                                                // shared orc war-paint red
      addS(body, new THREE.CylinderGeometry(0.37*bulk,0.39*bulk,0.74,8), steel, 0,1.5,0);                // heavy plate cuirass
      add(body, new THREE.BoxGeometry(0.5,0.18,0.42), MM('#2c2018',1), 0,1.24,0.0);                      // heavy waist belt
      add(body, new THREE.BoxGeometry(0.14,0.1,0.44), gold, 0,1.24,0.02);                                // gilt belt buckle
      add(body, new THREE.BoxGeometry(0.24,0.82,0.42), facM, 0,1.46,0.0);                                // tabard (faction colour)
      add(body, new THREE.BoxGeometry(0.26,0.08,0.43), gold, 0,1.72,0.0);                                // tabard collar trim
      add(body, new THREE.BoxGeometry(0.26,0.08,0.43), gold, 0,1.08,0.0);                                // tabard hem trim
      for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.22,10,8), steel, s*bulk*0.5,shoY,0); // big pauldrons
        add(body, new THREE.TorusGeometry(0.2,0.035,6,14), gold, s*bulk*0.5,shoY+0.01,0, Math.PI/2);     // gold pauldron rim
        add(body, new THREE.ConeGeometry(0.1,0.3,5), gold, s*bulk*0.5,shoY+0.2,0, 0,0,s*0.5); }          // gold pauldron spike
      if (rk==='orc'){                                                                                   // ORC — tusked OPEN skull-helm, war-paint, topknot, TWIN heavy axes
        add(head, new THREE.SphereGeometry(0.31,12,8,0,Math.PI*2,0,Math.PI*0.45), iron, 0,0.2,0);        // open skull-cap helm
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.07,0.26,5), iron, s*0.24,0.16,0, 0,0,s*0.7);  // helm cheek horns (open face)
        add(head, new THREE.BoxGeometry(0.5,0.12,0.34), warpaint, 0,0.04,0.04);                          // war-paint band across the eyes
        for (const s of [-1,1]) add(head, new THREE.BoxGeometry(0.06,0.16,0.3), warpaint, s*0.18,0.14,0.06, 0,0,s*0.3);  // war-paint cheek slashes
        add(head, new THREE.CylinderGeometry(0.055,0.018,0.5,5), MM('#2f2a1e',1), 0,0.5,-0.05);          // topknot
        add(head, new THREE.TorusGeometry(0.05,0.02,5,10), gold, 0,0.36,-0.05, Math.PI/2);               // topknot ring
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.05,0.2,5), MM('#efe6cf'), s*0.1,0.06,0.2, Math.PI);  // jutting tusks
        for (const s of [-1,1]){ const ar = s<0?lArm:rArm;                                               // TWIN heavy axes
          add(ar, new THREE.CylinderGeometry(0.05,0.055,0.95,6), wood, 0,handL-0.3,0.05);                // axe haft
          add(ar, new THREE.BoxGeometry(0.5,0.13,0.04), MM('#3a2418',1), 0,handL-0.04,0.05, 0,0,s*0.4);  // leather haft binding
          addS(ar, new THREE.BoxGeometry(0.4,0.42,0.06), iron, s*0.12,handL-0.75,0.05);                  // heavy axe head
          add(ar, new THREE.ConeGeometry(0.14,0.3,3), iron, s*0.28,handL-0.62,0.05, 0,0,s*0.6);          // axe beard
          add(ar, new THREE.ConeGeometry(0.04,0.14,5), steel, 0,handL-0.8,0.05, Math.PI); }              // butt spike
      } else if (rk==='elf'){                                                                            // ELF — gold circlet + gem, long elegant GLAIVE, flowing
        add(head, new THREE.TorusGeometry(0.28,0.04,6,16), gold, 0,0.16,0, Math.PI/2);                   // gold circlet
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.03,0.2,4), gold, s*0.16,0.3,0.04, 0,0,s*0.5);  // circlet prongs
        add(head, new THREE.OctahedronGeometry(0.09,0), MM('#c2f5d6',0.3,0,'#5fe0a0',1.6), 0,0.32,0.2);  // glowing brow gem
        addS(body, new THREE.BoxGeometry(0.5,1.05,0.04), MM('#2a6a4e',0.8), 0.1,1.18,-0.24, 0.16,0,0.08);// flowing scarf trailing behind
        add(body, new THREE.BoxGeometry(0.5,0.1,0.05), MM('#d8c878',1,0,'#d8c878',0.2), 0.1,0.7,-0.28, 0.16,0,0.08);  // scarf gold tip
        add(rArm, new THREE.CylinderGeometry(0.045,0.045,3.0,6), MM('#3c6a2c',0.9), 0,handL+0.7,0.05);   // long glaive haft
        add(rArm, new THREE.TorusGeometry(0.06,0.02,6,12), gold, 0,handL+1.55,0.05, Math.PI/2);          // mid-haft collar
        addS(rArm, new THREE.BoxGeometry(0.12,1.1,0.05), MM('#cfeefe',0.3,0,'#cfeefe',0.35), 0.06,handL+2.2,0.05, 0,0,0.18);  // long gleaming moon blade
        add(rArm, new THREE.BoxGeometry(0.08,0.4,0.05), MM('#cfeefe',0.3), 0.2,handL+2.55,0.05, 0,0,0.5);// blade tip sweep
        add(rArm, new THREE.ConeGeometry(0.1,0.4,4), gold, 0,handL-0.8,0.05, Math.PI);                   // counterweight spike
      } else {                                                                                           // HUMAN — winged great-helm + visor, big HALBERD (haft + axe blade + top spike + rear hook)
        addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);       // closed great-helm
        add(head, new THREE.BoxGeometry(0.34,0.06,0.1), steel, 0,0.16,0.27);                             // visor slit (upper)
        add(head, new THREE.BoxGeometry(0.34,0.06,0.1), steel, 0,0.04,0.27);                             // visor slit (lower)
        add(head, new THREE.BoxGeometry(0.06,0.22,0.14), steel, 0,0.1,0.28);                             // visor breath-ridge
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.06,0.34,4), gold, s*0.22,0.4,-0.02, 0,0,s*1.1);  // gold helm wings
        add(head, new THREE.BoxGeometry(0.06,0.24,0.36), facM, 0,0.55,0);                                // faction crest
        add(rArm, new THREE.CylinderGeometry(0.05,0.05,2.6,6), wood, 0,handL+0.6,0.05);                  // halberd haft
        add(rArm, new THREE.TorusGeometry(0.07,0.02,6,12), gold, 0,handL+0.7,0.05, Math.PI/2);           // haft langet band
        addS(rArm, new THREE.BoxGeometry(0.5,0.46,0.06), steel, 0.18,handL+1.7,0.05);                    // big axe blade
        add(rArm, new THREE.ConeGeometry(0.16,0.36,3), steel, 0.34,handL+1.5,0.05, 0,0,-0.5);            // blade beard
        add(rArm, new THREE.ConeGeometry(0.07,0.5,5), steel, 0,handL+2.15,0.05);                         // top spike
        add(rArm, new THREE.ConeGeometry(0.08,0.3,5), steel, -0.2,handL+1.7,0.05, 0,0,Math.PI/2);        // rear hook
      }
      break; }
    case 'golem': {                                                                                   // ancient STONE GUARDIAN — craggy rock slabs, mossy back, a glowing molten core, boulder fists (no weapon — it pounds)
      const rock = MM('#6f6a63',1), rockDk = MM('#4e4a44',1), rockLt = MM('#867f75',1), moss = MM('#566b34',1);
      const core = MM('#ffb060',0.3,0,'#ff5a1a',2.4);                                                  // molten core glow (faction-independent)
      // bulky stone torso slabs layered over the base body
      addS(body, new THREE.BoxGeometry(0.92*bulk,0.82,0.62*bulk), rock, 0,1.56,0);                     // chest block
      addS(body, new THREE.BoxGeometry(0.74*bulk,0.42,0.52*bulk), rockDk, 0,1.16,0);                   // gut block
      add(body, new THREE.IcosahedronGeometry(0.2,0), rockLt, 0.3,1.72,0.18);                          // craggy chunks
      add(body, new THREE.IcosahedronGeometry(0.16,0), rockLt, -0.28,1.42,0.22);
      add(body, new THREE.BoxGeometry(0.56,0.5,0.06), moss, 0,1.5,-0.33);                              // mossy back slab
      for (const s of [-1,1]) add(body, new THREE.IcosahedronGeometry(0.1,0), moss, s*0.26,1.74,0.06); // moss tufts on the shoulders
      // glowing molten core set into the chest + radiating cracks
      add(body, new THREE.SphereGeometry(0.17,12,10), core, 0,1.55,0.31);
      for (let i=0;i<5;i++){ const a=i/5*6.283; add(body, new THREE.BoxGeometry(0.04,0.22,0.03), core, Math.cos(a)*0.16,1.55+Math.sin(a)*0.16,0.3, 0,0,a); }
      // boulder shoulders
      for (const s of [-1,1]) addS(body, new THREE.IcosahedronGeometry(0.26,0), rock, s*bulk*0.5,shoY+0.04,0);
      // craggy boulder head — heavy brow, glowing eyes, jutting jaw crystals
      addS(head, new THREE.IcosahedronGeometry(0.35,0), rock, 0,0.16,0);
      add(head, new THREE.BoxGeometry(0.42,0.09,0.1), rockDk, 0,0.27,0.2);                             // heavy brow ridge
      add(head, new THREE.SphereGeometry(0.065,8,6), core, 0.11,0.18,0.25);                            // glowing eyes
      add(head, new THREE.SphereGeometry(0.065,8,6), core, -0.11,0.18,0.25);
      for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.05,0.2,5), rockLt, s*0.12,0.0,0.2, 0.5,0,0);  // jaw crystals
      add(head, new THREE.ConeGeometry(0.07,0.26,5), rockLt, 0,0.42,-0.04);                            // crown crag
      // massive boulder FISTS on both arms + stone forearm plates
      for (const arm of [lArm, rArm]){
        addS(arm, new THREE.IcosahedronGeometry(0.34,0), rock, 0,handL-0.12,0.04);                     // boulder fist
        add(arm, new THREE.IcosahedronGeometry(0.13,0), rockLt, 0.2,handL-0.12,0.08);                  // knuckle chunks
        add(arm, new THREE.IcosahedronGeometry(0.1,0), rockLt, -0.16,handL-0.04,0.06);
        add(arm, new THREE.BoxGeometry(0.28,0.5,0.28), rockDk, 0,handL+0.18,0);                        // stone forearm plate
        add(arm, new THREE.SphereGeometry(0.05,8,6), core, 0,handL+0.18,0.15);                         // core seam in the forearm
      }
      break; }
    case 'creep': case 'behemoth': {
      const huge = type==='behemoth';
      const hide = MM('#4a3a2a',1), darkHide = MM('#3a2e20',1), fur = MM('#5a4632',1), bone = MM('#d8cdb0',0.85), boneLt = MM('#cfc3a4',0.85);
      // ---- shaggy hide chest + hunched shoulder hump (silhouette) ----
      addS(body, new THREE.CylinderGeometry((huge?0.46:0.4)*bulk,(huge?0.5:0.44)*bulk,0.74,8), hide, 0,1.48,0);   // hide chest
      addS(body, new THREE.SphereGeometry((huge?0.42:0.34)*bulk,9,7,0,Math.PI*2,0,Math.PI*0.65), darkHide, 0,shoY+0.06,-0.04);  // hunched hump
      if (huge) addS(body, new THREE.BoxGeometry(0.46*bulk,0.5,0.14), MM('#e2dcc6',0.8), 0,1.5,0.24);             // bone chestplate (behemoth)
      // ---- layered fur tufts around chest + hump ----
      for (const s of [-1,1]) add(body, new THREE.ConeGeometry(0.13,0.34,5), fur, s*0.34*bulk,1.66,0.06, Math.PI*1.0,0,s*0.3);   // collar fur tufts
      for (const s of [-1,1]) add(body, new THREE.ConeGeometry(0.1,0.26,5), fur, s*0.22*bulk,shoY+0.18,-0.1, Math.PI*1.0,0,s*0.2);  // hump scruff
      add(body, new THREE.ConeGeometry(0.12,0.3,5), fur, 0,1.18,0.06, Math.PI);                                   // chest mane tuft
      // ---- belt of bone + faction lash, clawed/spiked shoulders ----
      add(body, new THREE.BoxGeometry(0.6,0.16,0.46), MM('#2c2018',1), 0,1.18,0.0);                               // gut belt
      add(body, new THREE.BoxGeometry(0.14,0.5,0.34), facM, 0,1.5,0.0);                                           // faction war-rag
      for (const s of [-1,1]) add(body, new THREE.ConeGeometry(0.1,huge?0.4:0.28,5), boneLt, s*(huge?0.5:0.44)*bulk,shoY+0.06,0, 0,0,s*0.8);  // shoulder bone spikes
      if (huge) for (const s of [-1,1]) add(body, new THREE.ConeGeometry(0.07,0.24,4), boneLt, s*0.5*bulk,shoY-0.12,0.04, 0,0,s*1.0);   // extra lower spikes
      // back bone spines down the hump → spine
      for (let i=0;i<(huge?4:3);i++) add(body, new THREE.ConeGeometry(0.06,0.2+i*0.02, 4), boneLt, 0,shoY+0.1-i*0.22,-0.18-i*0.02, -0.3);
      // ---- monstrous head: big curved horns, glowing eyes, fanged maw, brow ridge ----
      for (const s of [-1,1]){
        add(head, new THREE.ConeGeometry(huge?0.11:0.085,huge?0.56:0.42,6), bone, s*(huge?0.2:0.17),0.32,-0.02, -0.2,0,s*0.62);  // big curved horns
        add(head, new THREE.ConeGeometry(huge?0.07:0.05,0.26,5), boneLt, s*(huge?0.3:0.25),0.5,-0.06, -0.4,0,s*0.95);            // horn upper sweep
      }
      if (huge) for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.06,0.3,5), bone, s*0.24,0.16,0.04, 0.3,0,s*1.3);      // extra lower horns (behemoth)
      add(head, new THREE.BoxGeometry(0.5,0.07,0.1), darkHide, 0,0.3,0.18);                                       // heavy brow ridge
      add(head, new THREE.SphereGeometry(huge?0.08:0.07,8,6), eyeGlow, 0.1,0.2,0.21);                             // glowing eyes
      add(head, new THREE.SphereGeometry(huge?0.08:0.07,8,6), eyeGlow, -0.1,0.2,0.21);
      add(head, new THREE.BoxGeometry(0.3,0.12,0.12), MM('#1c140e',1), 0,0.06,0.22);                              // dark snarling maw
      for (let i=0;i<4;i++) add(head, new THREE.ConeGeometry(0.025,0.1,4), MM('#efe6cf',0.7), -0.1+i*0.066,0.1,0.26, Math.PI);   // upper fangs
      for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.035,0.16,4), MM('#efe6cf',0.7), s*0.1,0.0,0.24, 0.2);          // lower tusks
      // ---- clawed off-hand (lArm) ----
      for (let i=0;i<3;i++) add(lArm, new THREE.ConeGeometry(0.03,0.18,4), boneLt, -0.06+i*0.06,handL-0.12,0.08, 0.4);          // hand claws
      // ---- massive spiked CLUB on rArm (silhouette): thick haft + dodecahedron head + radiating bone spikes ----
      addS(rArm, new THREE.CylinderGeometry(huge?0.09:0.07,huge?0.11:0.09,huge?1.7:1.15,6), wood, 0,handL-(huge?0.65:0.38),0.05);   // thick haft
      add(rArm, new THREE.TorusGeometry(0.08,0.025,5,10), MM('#2c2018',1), 0,handL-0.06,0.05, Math.PI/2);          // grip wrap
      addS(rArm, new THREE.DodecahedronGeometry(huge?0.42:0.3,0), MM('#5a4a36',1), 0,handL-(huge?1.5:1.0),0.05);   // club head
      { const n = huge?6:5, hy = handL-(huge?1.5:1.0), r = huge?0.36:0.3;
        for (let i=0;i<n;i++){ const a=i/n*Math.PI*2; add(rArm, new THREE.ConeGeometry(huge?0.08:0.07,huge?0.28:0.22,4), boneLt, Math.cos(a)*r,hy,0.05+Math.sin(a)*r, Math.PI/2,a,0); } }  // radiating bone spikes
      add(rArm, new THREE.ConeGeometry(huge?0.1:0.08,huge?0.3:0.24,4), boneLt, 0,handL-(huge?2.0:1.38),0.05);      // top crowning spike
      break; }
    case 'hero': {
      const cls = (k.HC && (k.HC.visualAs || k.HC.key)) || 'warden';   // new role heroes reuse an existing rig (own accent colour)
      const gem  = MM(accent, 0.2, 0, accent, 2.0);                    // shared glowing gem material (accent-tinted)
      const edgeM= MM(accent, 0.4, 0.1, accent, 1.4);                  // glowing weapon edge / channel
      if (cls==='archon'){                                                                             // ARCHON — storm caster: arcane robe, tall hood, staff + element orb (water/fire/air by race)
        const elem = rk==='orc' ? '#ff5a1a' : (rk==='elf' ? '#cfeefe' : '#3fa0ff');                    // human=water, orc=fire, elf=air
        const elemM = MM(elem, 0.2, 0, elem, 1.9);                                                     // shared element glow material
        add(body, new THREE.ConeGeometry(0.52*bulk,1.42,12), cloth, 0,0.68,0);                            // robe skirt
        add(body, new THREE.ConeGeometry(0.5*bulk,0.7,12,0,Math.PI*2,0.55,0.45), cloth2, 0,0.4,0);        // layered under-skirt
        add(body, new THREE.TorusGeometry(0.47*bulk,0.05,6,16), MM(accent,0.5,0,accent,0.6), 0,0.55,0, Math.PI/2);  // hem glow
        for (let i=0;i<5;i++){ const a=i/5*6.28; add(body, new THREE.OctahedronGeometry(0.04,0), elemM, Math.cos(a)*0.46*bulk,0.56,Math.sin(a)*0.46*bulk); }  // element motes orbiting the hem
        addS(body, new THREE.CylinderGeometry(0.3*bulk,0.35*bulk,0.72,8), cloth, 0,1.5,0);             // robed torso
        add(body, new THREE.BoxGeometry(0.16,0.72,0.36), MM(accent,0.55), 0,1.5,0);                    // stole
        add(body, new THREE.TorusGeometry(0.31*bulk,0.04,6,16), gold, 0,1.78,0, Math.PI/2);            // gilt collar
        add(body, new THREE.BoxGeometry(0.07,0.66,0.02), gold, 0.05,1.5,0.18, 0,0,0.05);               // filigree stole-trim
        for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.14,8,6), MM(accent,0.5), s*bulk*0.48,shoY,0);  // shoulder mantle
          add(body, new THREE.OctahedronGeometry(0.1,0), elemM, s*bulk*0.5,shoY+0.13,0); }             // floating element runes
        addS(head, new THREE.SphereGeometry(0.31,12,9,0,Math.PI*2,0,Math.PI*0.62), cloth, 0,0.17,0); add(head, new THREE.ConeGeometry(0.2,0.52,10), cloth, 0,0.46,-0.05, -0.14);  // hood cowl + tall peak
        add(head, new THREE.ConeGeometry(0.31,0.2,10,0,Math.PI*2,0.6,0.4), MM(accent,0.55), 0,0.18,0); // hood gold trim
        add(head, new THREE.SphereGeometry(0.05,8,6), elemM, 0,0.76,0);                                // hood-tip gem
        add(head, new THREE.TorusGeometry(0.28,0.05,6,16), gold, 0,0.13,0, Math.PI/2);                 // brim
        add(head, new THREE.OctahedronGeometry(0.05,0), gem, 0,0.13,0.27);                             // brow gem
        add(rArm, new THREE.CylinderGeometry(0.05,0.055,2.0,6), wood, 0,handL+0.4,0.05);               // staff
        add(rArm, new THREE.TorusGeometry(0.06,0.02,6,12), gold, 0,handL-0.5,0.05, Math.PI/2);         // staff binding
        const orb = addS(rArm, new THREE.OctahedronGeometry(0.2,0), MM(elem,0.2,0,elem,2.2), 0,handL+1.45,0.05);   // element orb
        add(rArm, new THREE.TorusGeometry(0.24,0.04,6,14), gold, 0,handL+1.45,0.05);
        for (let i=0;i<3;i++){ const a=i/3*6.28; add(rArm, new THREE.ConeGeometry(0.05,0.18,4), gold, Math.cos(a)*0.22,handL+1.45,0.05+Math.sin(a)*0.22, 0,0,a); }  // orb prongs
        if (rk==='elf') for (let i=0;i<3;i++){ const a=i/3*6.28; add(rArm, new THREE.BoxGeometry(0.02,0.3,0.02), elemM, Math.cos(a)*0.3,handL+1.45,0.05+Math.sin(a)*0.3, a,0,0); }  // air wisps
        if (rk==='orc') for (let i=0;i<4;i++){ const a=i/4*6.28; add(rArm, new THREE.ConeGeometry(0.04,0.16,4), MM('#ffb030',0.3,0,'#ff7a1a',1.6), Math.cos(a)*0.2,handL+1.66,0.05+Math.sin(a)*0.2, a,0,0); }  // fire tongues
        if (rk==='human') add(rArm, new THREE.TorusGeometry(0.3,0.015,6,18), MM('#7fd0ff',0.2,0,'#7fd0ff',1.4), 0,handL+1.45,0.05);  // water ring
        k.castOrb = orb;
      } else if (cls==='nightshade'){                                                                  // NIGHTSHADE — shadow ranger: hood, dark leather; ranged weapon by race (bow/crossbow/slingshot)
        addS(body, new THREE.BoxGeometry(0.5*bulk,0.62,0.34*bulk), MM('#2a2535',1), 0,1.46,0);         // dark leather cuirass
        add(body, new THREE.BoxGeometry(0.52*bulk,0.2,0.36*bulk), MM('#1c1826',1), 0,1.66,0);          // upper leather band
        add(body, new THREE.BoxGeometry(0.16,0.66,0.36), MM(accent,0.5), 0,1.48,0);                    // sash
        add(body, new THREE.BoxGeometry(0.5,0.1,0.4), MM('#3a3450',1), 0,1.22,0);                       // belt
        add(body, new THREE.OctahedronGeometry(0.05,0), gem, 0,1.22,0.2);                               // belt clasp gem
        for (const s of [-1,1]) add(body, new THREE.BoxGeometry(0.08,0.5,0.38), MM(accent,0.55), s*0.2,1.4,0, 0,0,s*0.08);  // glowing accent stripes
        for (const s of [-1,1]) add(body, new THREE.SphereGeometry(0.12,8,6), MM('#1c1826',1), s*bulk*0.46,shoY,0);  // dark pauldrons
        addS(head, new THREE.SphereGeometry(0.31,12,8,0,Math.PI*2,0,Math.PI*0.62), MM('#2a2438',0.95), 0,0.18,0);    // hood
        add(head, new THREE.ConeGeometry(0.2,0.42,8), MM('#221d30',0.95), 0,0.16,-0.16, -0.5);         // hood point
        add(head, new THREE.BoxGeometry(0.34,0.1,0.16), MM('#15121d',1), 0,0.12,0.18);                  // face mask
        for (const s of [-1,1]) add(head, new THREE.SphereGeometry(0.045,7,6), MM(accent,0.3,0,accent,1.9), s*0.1,0.2,0.2);  // glowing eyes
        let nock;
        if (rk==='human'){                                                                              // HUMAN — crossbow
          add(lArm, new THREE.BoxGeometry(0.1,0.12,0.95), MM('#4a3a28',1), 0,handL,0.18);              // stock
          add(lArm, new THREE.BoxGeometry(0.12,0.06,0.3), gold, 0,handL,0.0);                           // gilt lock-plate
          for (const s of [-1,1]) add(lArm, new THREE.BoxGeometry(0.5,0.05,0.05), MM('#6a5238',1), s*0.0,handL+0.02,0.5);  // bow limbs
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
          add(lArm, new THREE.TorusGeometry(0.57,0.02,6,12,Math.PI*0.5), MM(accent,0.5,0,accent,0.8), 0,handL,0.1, 0, Math.PI/2, 0);  // glowing bow inlay
          add(lArm, new THREE.CylinderGeometry(0.012,0.012,1.0,4), MM('#ddd'), 0,handL,0.1);            // string
          nock = add(lArm, new THREE.SphereGeometry(0.08,8,6), MM(accent,0.2,0,accent,1.9), 0,handL,0.1);  // glowing nock
        }
        for (const s of [-1,1]) add(body, new THREE.BoxGeometry(0.05,0.5,0.05), steel, s*0.18,1.5,-0.28, 0,0,s*0.5);  // crossed daggers on back
        for (const s of [-1,1]) add(body, new THREE.BoxGeometry(0.02,0.5,0.06), edgeM, s*0.18,1.5,-0.29, 0,0,s*0.5);  // glowing dagger edges
        add(rArm, new THREE.BoxGeometry(0.05,0.45,0.04), steel, 0,handL-0.2,0.05);                      // hand dagger
        add(rArm, new THREE.BoxGeometry(0.16,0.05,0.05), gold, 0,handL+0.02,0.05);
        k.castOrb = nock;
      } else if (cls==='templar'){                                                                     // TEMPLAR — holy paladin: gilded plate, white cross-tabard, winged halo-helm, glowing holy maul + cross kite shield
        addS(body, new THREE.CylinderGeometry(0.37*bulk,0.4*bulk,0.76,8), steel, 0,1.5,0);            // gilded plate
        add(body, new THREE.CylinderGeometry(0.39*bulk,0.39*bulk,0.2,8), gold, 0,1.76,0);              // gilt gorget
        add(body, new THREE.BoxGeometry(0.26,0.8,0.42), MM('#f4f0e6',0.9), 0,1.5,0);                   // white tabard
        add(body, new THREE.BoxGeometry(0.1,0.5,0.04), MM(accent,0.5,0.2,accent,0.7), 0,1.52,0.22);    // tabard cross — vertical
        add(body, new THREE.BoxGeometry(0.3,0.1,0.04), MM(accent,0.5,0.2,accent,0.7), 0,1.62,0.22);    // tabard cross — horizontal
        add(body, new THREE.OctahedronGeometry(0.07,0), gem, 0,1.34,0.23);                              // chest gem
        add(body, new THREE.TorusGeometry(0.38*bulk,0.035,6,16), gold, 0,1.26,0, Math.PI/2);           // gilt fauld rim
        for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.22,10,8), steel, s*bulk*0.5,shoY,0);   // pauldrons
          add(body, new THREE.TorusGeometry(0.2,0.03,6,14), gold, s*bulk*0.5,shoY+0.02,0, Math.PI/2);  // gilt rim
          add(body, new THREE.ConeGeometry(0.07,0.22,5), gold, s*bulk*0.5,shoY+0.16,0); }              // gilt spikes
        addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);     // great helm
        add(head, new THREE.BoxGeometry(0.1,0.3,0.12), steel, 0,0.08,0.27);                            // nasal
        add(head, new THREE.BoxGeometry(0.46,0.07,0.06), gold, 0,0.24,0.24);                           // gilt brow band
        add(head, new THREE.SphereGeometry(0.04,7,6), gem, 0,0.24,0.27);                               // helm gem
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.06,0.4,4), MM('#f4f0e6',0.7), s*0.22,0.4,-0.02, 0,0,s*0.9);  // feathered helm wings
        add(head, new THREE.TorusGeometry(0.26,0.025,6,18), MM(accent,0.3,0,accent,1.7), 0,0.62,0, -0.2);  // floating golden halo
        add(rArm, new THREE.CylinderGeometry(0.055,0.06,1.5,8), MM('#3a2a1a',1), 0,handL-0.4,0.06);    // maul haft
        add(rArm, new THREE.CylinderGeometry(0.18,0.18,0.36,8), gold, 0,handL-1.18,0.06);              // maul head core
        addS(rArm, new THREE.BoxGeometry(0.34,0.34,0.34), steel, 0,handL-1.18,0.06);                   // squared maul faces
        const maulCore = add(rArm, new THREE.OctahedronGeometry(0.1,0), MM(accent,0.2,0,accent,2.3), 0,handL-1.18,0.06);  // glowing holy core
        add(rArm, new THREE.ConeGeometry(0.06,0.2,6), gold, 0,handL-1.46,0.06);                        // top spike
        add(rArm, new THREE.SphereGeometry(0.06,8,6), gold, 0,handL+0.08,0.06);                        // pommel
        addS(lArm, new THREE.BoxGeometry(0.5,0.8,0.06), MM('#f4f0e6',0.7), 0,handL+0.06,0.18);         // white kite shield
        add(lArm, new THREE.ConeGeometry(0.28,0.4,4), MM('#f4f0e6',0.7), 0,handL-0.42,0.18, Math.PI, Math.PI/4,0);  // tapered base
        for (const sd of [-1,1]) add(lArm, new THREE.BoxGeometry(0.04,0.8,0.07), gold, sd*0.25,handL+0.06,0.18);   // gold edge trim
        add(lArm, new THREE.BoxGeometry(0.5,0.05,0.07), gold, 0,handL+0.46,0.18);                      // top rim
        add(lArm, new THREE.BoxGeometry(0.1,0.52,0.03), MM(accent,0.5,0.2,accent,0.7), 0,handL+0.1,0.22);  // shield cross — vertical
        add(lArm, new THREE.BoxGeometry(0.34,0.1,0.03), MM(accent,0.5,0.2,accent,0.7), 0,handL+0.2,0.22);  // shield cross — horizontal
        k.castOrb = maulCore;
      } else {                                                                                          // WARDEN — frontline guardian; weapon by race (greatsword / axe / twin daggers)
        addS(body, new THREE.CylinderGeometry(0.36*bulk,0.39*bulk,0.74,8), steel, 0,1.5,0);            // plate
        add(body, new THREE.CylinderGeometry(0.38*bulk,0.38*bulk,0.22,8), iron, 0,1.74,0);              // gorget / upper plate band
        add(body, new THREE.BoxGeometry(0.22,0.74,0.42), MM(accent,0.7), 0,1.5,0);                     // surcoat
        add(body, new THREE.OctahedronGeometry(0.07,0), gem, 0,1.62,0.21);                              // chest gem
        add(body, new THREE.TorusGeometry(0.37*bulk,0.035,6,16), gold, 0,1.28,0, Math.PI/2);            // gilt fauld rim
        for (const s of [-1,1]){ add(body, new THREE.SphereGeometry(0.22,10,8), steel, s*bulk*0.5,shoY,0);  // pauldrons
          add(body, new THREE.TorusGeometry(0.2,0.03,6,14), gold, s*bulk*0.5,shoY+0.02,0, Math.PI/2);   // gilt pauldron rim
          add(body, new THREE.ConeGeometry(0.1,0.26,5), gold, s*bulk*0.5,shoY+0.18,0); }                // pauldron spikes
        addS(head, new THREE.SphereGeometry(0.3,12,8,0,Math.PI*2,0,Math.PI*0.6), steel, 0,0.18,0);     // great helm
        add(head, new THREE.BoxGeometry(0.1,0.3,0.12), steel, 0,0.08,0.27);                            // nasal
        add(head, new THREE.BoxGeometry(0.46,0.07,0.06), gold, 0,0.24,0.24);                            // gilt brow band
        add(head, new THREE.SphereGeometry(0.04,7,6), gem, 0,0.24,0.27);                                // helm gem
        for (const s of [-1,1]) add(head, new THREE.ConeGeometry(0.07,0.42,4), gold, s*0.24,0.42,-0.02, 0,0,s*1.0);  // great-helm wings
        for (const s of [-1,1]) add(head, new THREE.BoxGeometry(0.03,0.28,0.16), MM(accent,0.4,0,accent,0.7), s*0.27,0.46,-0.02, 0,0,s*1.0);  // glowing wing membrane
        if (rk==='orc'){                                                                                // ORC — great axe (топор)
          add(rArm, new THREE.CylinderGeometry(0.06,0.06,1.9,8), MM('#3a2a1c',1), 0,handL-0.7,0.06);   // haft
          for (let i=0;i<3;i++) add(rArm, new THREE.TorusGeometry(0.065,0.015,6,10), gold, 0,handL-0.2-i*0.5,0.06, Math.PI/2);  // haft bindings
          addS(rArm, new THREE.BoxGeometry(0.55,0.55,0.07), steel, 0.22,handL-1.5,0.06);                // axe head
          add(rArm, new THREE.CylinderGeometry(0.0,0.34,0.56,3), steel, 0.5,handL-1.5,0.06, 0,0,-Math.PI/2);  // blade edge
          const edge = add(rArm, new THREE.BoxGeometry(0.05,0.5,0.08), edgeM, 0.46,handL-1.5,0.07);     // glowing edge
          add(rArm, new THREE.ConeGeometry(0.06,0.22,6), gold, 0,handL+0.28,0.06);                      // pommel spike
          add(lArm, new THREE.BoxGeometry(0.4,0.5,0.08), steel, 0,handL+0.1,0.12);                      // bracer guard
          add(lArm, new THREE.OctahedronGeometry(0.06,0), gem, 0,handL+0.1,0.17);                        // bracer gem
          k.castOrb = edge;
        } else if (rk==='elf'){                                                                         // ELF — twin daggers (два дагера)
          for (const arm of [rArm, lArm]){
            add(arm, new THREE.BoxGeometry(0.1,0.16,0.1), gold, 0,handL-0.04,0.06);                     // hilt
            add(arm, new THREE.BoxGeometry(0.28,0.05,0.05), gold, 0,handL-0.12,0.06);                   // guard
            add(arm, new THREE.OctahedronGeometry(0.05,0), gem, 0,handL+0.04,0.06);                      // pommel gem
            addS(arm, new THREE.BoxGeometry(0.09,0.66,0.04), steel, 0,handL-0.5,0.06);                  // blade
            const fl = add(arm, new THREE.BoxGeometry(0.035,0.66,0.06), edgeM, 0,handL-0.5,0.065);  // glowing fuller
            if (arm===rArm) k.castOrb = fl;
          }
        } else {                                                                                        // HUMAN — greatsword + round shield
          add(rArm, new THREE.BoxGeometry(0.14,0.2,0.14), gold, 0,handL-0.02,0.06);                     // grip
          add(rArm, new THREE.BoxGeometry(0.5,0.12,0.12), gold, 0,handL-0.14,0.06);                     // crossguard
          add(rArm, new THREE.OctahedronGeometry(0.07,0), gem, 0,handL+0.06,0.06);                       // pommel gem
          addS(rArm, new THREE.BoxGeometry(0.18,1.9,0.06), steel, 0,handL-1.08,0.06);                   // greatblade
          addS(lArm, new THREE.CylinderGeometry(0.42,0.42,0.08,16), MM(accent,0.6), 0,handL+0.12,0.16, Math.PI/2);  // round shield
          add(lArm, new THREE.TorusGeometry(0.4,0.05,6,18), gold, 0,handL+0.12,0.16);
          add(lArm, new THREE.TorusGeometry(0.26,0.035,6,16), gold, 0,handL+0.12,0.17);                  // inner gilt ring
          add(lArm, new THREE.SphereGeometry(0.09,8,6), gold, 0,handL+0.12,0.22);                        // boss
          add(lArm, new THREE.OctahedronGeometry(0.05,0), gem, 0,handL+0.12,0.27);                       // boss gem
          const fuller = add(rArm, new THREE.BoxGeometry(0.07,1.9,0.08), edgeM, 0,handL-1.08,0.075);     // cast-flare fuller (scales on cast)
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
