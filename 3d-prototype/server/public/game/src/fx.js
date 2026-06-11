// fx.js — particles, projectiles, ground pings, floating combat text, billboarded health bars.
import { THREE, scene, camera } from './engine.js';

// ---------------- particles (short-lived points) ----------------
const sparks = [];
const sparkGeo = new THREE.SphereGeometry(0.16, 6, 5);
export function burst(pos, color, n=10, spread=4, up=3){
  for (let i=0;i<n;i++){
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent:true }));
    m.position.copy(pos);
    const a = Math.random()*Math.PI*2, r = Math.random()*spread;
    sparks.push({ m, vx:Math.cos(a)*r, vy:up+Math.random()*up, vz:Math.sin(a)*r, t:0.5+Math.random()*0.3, life:0.8 });
    scene.add(m);
  }
}
// ---------------- soft puffs: rising smoke + flickering fire (building damage) ----------------
const puffs = [];
const puffGeo = new THREE.SphereGeometry(0.5, 7, 6);
export function smoke(x, y, z){
  const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: Math.random()<0.5?'#56514c':'#736d66', transparent:true, opacity:0.55 }));
  m.position.set(x+(Math.random()-0.5)*1.3, y, z+(Math.random()-0.5)*1.3);
  const base = 0.6+Math.random()*0.5; m.scale.setScalar(base);
  puffs.push({ m, vy:1.5+Math.random()*1.1, dx:(Math.random()-0.5)*0.6, dz:(Math.random()-0.5)*0.6, t:1.1+Math.random()*0.6, life:1.7, base, fire:false });
  scene.add(m);
}
export function fire(x, y, z){
  const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: Math.random()<0.4?'#ffd24a':'#ff6a26', transparent:true, opacity:0.92 }));
  m.position.set(x+(Math.random()-0.5)*1.5, y, z+(Math.random()-0.5)*1.5);
  const base = 0.5+Math.random()*0.5; m.scale.setScalar(base);
  puffs.push({ m, vy:2.6+Math.random()*1.8, dx:(Math.random()-0.5)*0.5, dz:(Math.random()-0.5)*0.5, t:0.5+Math.random()*0.3, life:0.8, base, fire:true });
  scene.add(m);
}
// ---------------- ground ping ----------------
const pings = [];
export function ping(x, y, z, color='#7fd0ff'){
  const m = new THREE.Mesh(new THREE.RingGeometry(0.4,0.95,26),
    new THREE.MeshBasicMaterial({ color, transparent:true, side:THREE.DoubleSide, depthWrite:false }));
  m.rotation.x = -Math.PI/2; m.position.set(x, y+0.12, z); scene.add(m);
  pings.push({ m, t:0.7 });
}
// ---------------- projectiles ----------------
const projectiles = [];
const arrowGeo = new THREE.CylinderGeometry(0.05,0.05,1.1,5);
export function projectile(from, to, opts){
  const o = Object.assign({ speed:55, color:'#eaf1fb', arc:0, onHit:null, kind:'arrow' }, opts);
  let geo, mat;
  if (o.kind==='bolt'){ geo = new THREE.SphereGeometry(0.32,10,8); mat = new THREE.MeshBasicMaterial({ color:o.color }); }
  else if (o.kind==='rock'){ geo = new THREE.DodecahedronGeometry(0.5,0); mat = new THREE.MeshStandardMaterial({ color:'#7e8694', roughness:1 }); }
  else { geo = arrowGeo; mat = new THREE.MeshBasicMaterial({ color:o.color }); }
  const m = new THREE.Mesh(geo, mat); m.position.copy(from);
  if (o.kind==='bolt' && o.light!==false){ const g = new THREE.PointLight(o.color, 3, 6); m.add(g); }   // mass-spawned bolts (rain) skip the light to avoid renderer light-limit stalls
  scene.add(m);
  const dist = from.distanceTo(to);
  projectiles.push({ m, from:from.clone(), to:to.clone(), p:0, dur:Math.max(0.08, dist/o.speed), arc:o.arc, kind:o.kind, onHit:o.onHit });
}
// ================= spell FX toolkit (beautiful ability visuals) =================
// big expanding ground ring sized to an ability's true radius
const waves = [];
export function shockwave(x, y, z, color, maxR=8, dur=0.6, thick=0.7){
  const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1,maxR-thick), maxR, 44),
    new THREE.MeshBasicMaterial({ color, transparent:true, side:THREE.DoubleSide, depthWrite:false }));
  m.rotation.x = -Math.PI/2; m.position.set(x, y+0.14, z); m.scale.setScalar(0.05); scene.add(m);
  waves.push({ m, t:dur, dur });
}
// expanding translucent dome (shields / ultimates)
const domes = [];
export function dome(x, y, z, color, maxR=10, dur=0.75){
  const m = new THREE.Mesh(new THREE.SphereGeometry(1,18,12,0,Math.PI*2,0,Math.PI*0.5),
    new THREE.MeshBasicMaterial({ color, transparent:true, opacity:0.42, side:THREE.DoubleSide, depthWrite:false }));
  m.position.set(x, y+0.1, z); scene.add(m); domes.push({ m, t:dur, dur, maxR });
}
// lightning / energy beam between two points (chain bolt, storm strikes)
const beams = [];
export function beam(from, to, color, dur=0.2, w=0.14){
  const dir = to.clone().sub(from), len = Math.max(0.1, dir.length());
  const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len, 6), new THREE.MeshBasicMaterial({ color, transparent:true }));
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir.normalize());
  const gl = new THREE.PointLight(color, 2.5, 9); m.add(gl); scene.add(m); beams.push({ m, t:dur, dur });
}
// rising light column (heal / shield / holy)
const pillars = [];
export function pillar(x, y, z, color, h=6, dur=0.6, r=0.7){
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r*0.45, r, h, 14, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent:true, opacity:0.7, side:THREE.DoubleSide, depthWrite:false }));
  m.position.set(x, y+h/2, z); m.scale.y = 0.08; scene.add(m); pillars.push({ m, t:dur, dur });
}
// vertical spikes erupting from the ground (roots / ice shards)
const erupts = [];
export function spikes(x, z, groundY, color, count, radius){
  for (let i=0;i<count;i++){ const a=Math.random()*6.283, r=Math.random()*radius;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.16+Math.random()*0.12, 1.1+Math.random()*0.9, 5), new THREE.MeshBasicMaterial({ color, transparent:true }));
    m.position.set(x+Math.cos(a)*r, groundY, z+Math.sin(a)*r); m.rotation.z=(Math.random()-0.5)*0.5; m.scale.y=0.05; scene.add(m);
    erupts.push({ m, t:0.6, dur:0.6 }); }
}
// orbiting particle vortex (storms)
const swirls = [];
export function swirl(x, y, z, color, count, radius, dur=0.85){
  for (let i=0;i<count;i++){ const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent:true }));
    scene.add(m); swirls.push({ m, a:Math.random()*6.283, r:radius*(0.3+Math.random()*0.7), x, y:y+Math.random()*4.5, z, t:dur, dur, spin:5+Math.random()*5 }); }
}
// rain projectiles down into an area (arrow volley / shadow blades), staggered for a falling sweep
export function rain(x, z, groundY, color, count, radius, kind='arrow', fromH=22){
  for (let i=0;i<count;i++){ const a=Math.random()*6.283, r=Math.random()*radius;
    const tx=x+Math.cos(a)*r, tz=z+Math.sin(a)*r;
    after(i*0.035, ()=>{ const from=new THREE.Vector3(tx+(Math.random()-0.5)*1.5, groundY+fromH, tz+(Math.random()-0.5)*1.5);
      const to=new THREE.Vector3(tx, groundY+0.2, tz);
      projectile(from, to, { kind, color, light:false, speed:38+Math.random()*16, onHit:()=>burst(to.clone().setY(groundY+0.3), color, 4, 1.4, 2) }); }); }
}
// run fn after t seconds (used to stagger volleys / multi-strikes)
const delays = [];
export function after(t, fn){ delays.push({ t, fn }); }

// ---------------- floating combat / resource text ----------------
const floaters = [];
const fxLayer = document.getElementById('fxlayer');
export function floatText(pos, text, color='#fff', big=false){
  const el = document.createElement('div'); el.className = 'floater' + (big?' big':''); el.textContent = text; el.style.color = color;
  fxLayer.appendChild(el);
  floaters.push({ el, pos: pos.clone(), t:1.0 });
}

const _v = new THREE.Vector3();
function toScreen(pos){
  _v.copy(pos).project(camera);
  return { x:(_v.x*0.5+0.5)*innerWidth, y:(-_v.y*0.5+0.5)*innerHeight, behind:_v.z>1 };
}

// ---------------- health bars (DOM, billboarded) ----------------
const bars = new Map(); // ent -> {el, fill}
export function ensureBar(ent){
  if (bars.has(ent)) return bars.get(ent);
  const el = document.createElement('div'); el.className = 'hpbar';
  const fill = document.createElement('i'); el.appendChild(fill);
  const mana = document.createElement('span'); mana.className = 'mana'; el.appendChild(mana);   // thin blue strip = mana (width %)
  const shield = document.createElement('span'); shield.style.cssText = 'position:absolute;left:0;bottom:-3px;height:2px;background:#6ad0ff;border-radius:1px;display:none'; el.appendChild(shield);   // cyan strip = absorb shield
  fxLayer.appendChild(el);
  const rec = { el, fill, mana, shield }; bars.set(ent, rec); return rec;
}
export function dropBar(ent){ const r = bars.get(ent); if (r){ r.el.remove(); bars.delete(ent); } }

export function updateHealthBars(entities){
  for (const ent of entities){
    if (!ent.alive || ent.mesh.visible===false){ dropBar(ent); continue; }
    const frac = ent.hp / ent.maxHp;
    if (frac >= 0.999 && !ent.isHero && !(ent.shield>0)){ if (bars.has(ent)) dropBar(ent); continue; }   // hide at full HP — UNLESS carrying an absorb shield (so its depletion is visible)
    const rec = ensureBar(ent);
    const top = ent.mesh.position.clone(); top.y += ent.barH || 3.4;
    const s = toScreen(top);
    if (s.behind || s.x<-40 || s.x>innerWidth+40){ rec.el.style.display='none'; continue; }
    rec.el.style.display='block';
    rec.el.style.left = (s.x-16) + 'px'; rec.el.style.top = s.y + 'px';
    rec.fill.style.width = (Math.max(0,frac)*100) + '%';
    rec.fill.style.background = ent.owner===0 ? (frac>0.4?'#4fd07a':'#e5b34d') : (frac>0.4?'#e0623a':'#e5484d');
    rec.el.style.borderColor = ent.selected ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.6)';
    if (ent.isHero && ent.maxMana){ rec.mana.style.display='block'; rec.mana.style.width = (Math.max(0, ent.mana/ent.maxMana)*32) + 'px'; }
    else if (rec.mana) rec.mana.style.display='none';
    if (ent.shield>0){ rec.shield.style.display='block'; rec.shield.style.width = Math.min(32, (ent.shield/ent.maxHp)*32) + 'px'; }   // cyan over-shield, drains before HP
    else if (rec.shield) rec.shield.style.display='none';
  }
}

// ---------------- per-frame update ----------------
export function updateFx(dt){
  // sparks
  for (const s of sparks){
    s.t -= dt; s.vy -= 14*dt;
    s.m.position.x += s.vx*dt; s.m.position.y += s.vy*dt; s.m.position.z += s.vz*dt;
    s.m.material.opacity = Math.max(0, s.t/s.life);
  }
  for (let i=sparks.length-1;i>=0;i--) if (sparks[i].t<=0){ scene.remove(sparks[i].m); sparks.splice(i,1); }
  // smoke / fire puffs
  for (const p of puffs){ p.t -= dt;
    p.m.position.x += p.dx*dt; p.m.position.y += p.vy*dt; p.m.position.z += p.dz*dt;
    const k = Math.max(0, p.t/p.life);                                   // 1 → 0
    p.m.scale.setScalar(p.fire ? p.base*(0.5+k*0.9) : p.base*(1+(1-k)*1.8));   // fire shrinks as it dies, smoke billows out
    p.m.material.opacity = (p.fire?0.92:0.5) * k;
  }
  for (let i=puffs.length-1;i>=0;i--) if (puffs[i].t<=0){ scene.remove(puffs[i].m); puffs.splice(i,1); }
  // pings
  for (const p of pings){ p.t -= dt; const sc = 1+(0.7-p.t)*2.2; p.m.scale.set(sc,sc,sc); p.m.material.opacity = Math.max(0, p.t/0.7); }
  for (let i=pings.length-1;i>=0;i--) if (pings[i].t<=0){ scene.remove(pings[i].m); pings.splice(i,1); }
  // spell FX
  for (const w of waves){ w.t-=dt; const k=1-w.t/w.dur; w.m.scale.setScalar(0.05+k*1); w.m.material.opacity=Math.max(0, w.t/w.dur); }
  for (let i=waves.length-1;i>=0;i--) if (waves[i].t<=0){ scene.remove(waves[i].m); waves.splice(i,1); }
  for (const d of domes){ d.t-=dt; const k=1-d.t/d.dur; d.m.scale.setScalar(d.maxR*(0.2+0.8*k)); d.m.material.opacity=0.42*Math.max(0, d.t/d.dur); }
  for (let i=domes.length-1;i>=0;i--) if (domes[i].t<=0){ scene.remove(domes[i].m); domes.splice(i,1); }
  for (const b of beams){ b.t-=dt; b.m.material.opacity=Math.max(0, b.t/b.dur); }
  for (let i=beams.length-1;i>=0;i--) if (beams[i].t<=0){ scene.remove(beams[i].m); beams.splice(i,1); }
  for (const p of pillars){ p.t-=dt; const k=1-p.t/p.dur; p.m.scale.y=0.08+k*1; p.m.material.opacity=0.7*Math.max(0, p.t/p.dur); p.m.rotation.y+=dt*3; }
  for (let i=pillars.length-1;i>=0;i--) if (pillars[i].t<=0){ scene.remove(pillars[i].m); pillars.splice(i,1); }
  for (const e of erupts){ e.t-=dt; const k=1-e.t/e.dur; e.m.scale.y=Math.min(1.2, 0.05+k*2.4); e.m.material.opacity=Math.max(0, e.t/e.dur); }
  for (let i=erupts.length-1;i>=0;i--) if (erupts[i].t<=0){ scene.remove(erupts[i].m); erupts.splice(i,1); }
  for (const s of swirls){ s.t-=dt; s.a+=s.spin*dt; s.r*=(1-dt*0.35); s.m.position.set(s.x+Math.cos(s.a)*s.r, s.y, s.z+Math.sin(s.a)*s.r); s.m.material.opacity=Math.max(0, s.t/s.dur); }
  for (let i=swirls.length-1;i>=0;i--) if (swirls[i].t<=0){ scene.remove(swirls[i].m); swirls.splice(i,1); }
  for (const d of delays){ d.t-=dt; if (d.t<=0) d.fn(); }
  for (let i=delays.length-1;i>=0;i--) if (delays[i].t<=0) delays.splice(i,1);
  // projectiles
  for (const pr of projectiles){
    pr.p += dt/pr.dur;
    const t = Math.min(1, pr.p);
    pr.m.position.lerpVectors(pr.from, pr.to, t);
    if (pr.arc) pr.m.position.y += Math.sin(t*Math.PI)*pr.arc;
    if (pr.kind==='arrow'){ pr.m.lookAt(pr.to); pr.m.rotateX(Math.PI/2); }
    if (pr.kind==='rock') pr.m.rotation.x += dt*6;
    pr._tr = (pr._tr||0) - dt;                                  // glowing trail behind the projectile
    if (pr._tr <= 0 && t < 1){ pr._tr = 0.016;
      const col = pr.kind==='bolt' ? '#bfe6ff' : pr.kind==='rock' ? '#d8b070' : '#ffe6a0';
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color:col, transparent:true }));
      m.position.copy(pr.m.position); m.scale.setScalar(0.6);
      sparks.push({ m, vx:0, vy:0.15, vz:0, t:0.2, life:0.28 }); scene.add(m);
    }
    if (t>=1){ pr.done = true; if (pr.onHit) pr.onHit(); }
  }
  for (let i=projectiles.length-1;i>=0;i--) if (projectiles[i].done){ scene.remove(projectiles[i].m); projectiles.splice(i,1); }
  // floaters (DOM)
  for (const f of floaters){
    f.t -= dt; f.pos.y += dt*2.2;
    const s = toScreen(f.pos);
    f.el.style.left = s.x+'px'; f.el.style.top = s.y+'px';
    f.el.style.opacity = Math.max(0, f.t);
  }
  for (let i=floaters.length-1;i>=0;i--) if (floaters[i].t<=0){ floaters[i].el.remove(); floaters.splice(i,1); }
}
