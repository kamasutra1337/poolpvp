// mobile.js — touch control layer for the Android client: a movement joystick (left)
// + a hero skill bar (bottom). Active only on touch devices; desktop is untouched.
import * as S from './sim.js';
import { cam } from './engine.js';
import { ABILITIES, ULTIMATES, ITEMS, SHOP_ITEMS, ITEM_MAX, RECIPE_ITEMS, ACTIVES, SHOP_ACTIVES, HERO_UPGRADES, HERO_UPGRADE_KEYS } from './data.js';
import { skillIconURL } from './icons.js';
import { armAbility, armedAbilityId, setCamFollow, setShopHandler, showAbilityAim, hideAbilityAim } from './controls.js';
import * as hudx from './hudx.js';

let pingFn = null;
export const setPingHandler = f => { pingFn = f; };   // main wires this to a net-aware ping

const $ = id => document.getElementById(id);
let enabled = false;
const joy = { active:false, x:0, y:0, id:null };   // x,y normalized [-1..1], y<0 = push up (forward)
const LOOKAHEAD = 26;                               // how far ahead of the hero the move target sits
const REPATH = 0.1; let steerT = 0;

export const playerHero = () => S.playerHero();   // the local player's hero (_isMine online, owner-0 offline)

// ---- virtual joystick ----
function setupJoystick(){
  const el = $('joystick'); if (!el) return;
  const knob = el.querySelector('.knob');
  const R = 40;                                     // knob travel radius (px)
  const place = (nx, ny) => { knob.style.transform = `translate(${nx*R}px,${ny*R}px)`; };
  const from = touch => {
    const r = el.getBoundingClientRect();
    let dx = touch.clientX - (r.left + r.width/2), dy = touch.clientY - (r.top + r.height/2);
    const d = Math.hypot(dx, dy) || 1, m = Math.min(1, d/R);
    joy.x = (dx/d)*m; joy.y = (dy/d)*m; place(joy.x, joy.y);
  };
  el.addEventListener('touchstart', e => { e.preventDefault(); const t=e.changedTouches[0]; joy.active=true; joy.id=t.identifier; setCamFollow(true); from(t); }, {passive:false});   // moving re-centres the camera on the hero
  el.addEventListener('touchmove', e => { e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier===joy.id){ from(t); break; } }, {passive:false});
  const end = e => { e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier===joy.id){ joy.active=false; joy.id=null; joy.x=joy.y=0; place(0,0); break; } };
  el.addEventListener('touchend', end, {passive:false});
  el.addEventListener('touchcancel', end, {passive:false});
}

// drive the hero each frame: push joystick → move that way; release → auto-attack a nearby enemy
export function updateMobileDrive(dt){
  if (!enabled || S.state.status!=='play') return;
  if (S.state.mode !== 'moba'){ document.body.classList.remove('has-hero'); return; }   // hero joystick/skillbar is MOBA-only; RTS/TD use the command card
  const h = playerHero();
  document.body.classList.toggle('has-hero', !!h);
  refreshSkillbar();                 // keep the skill bar in sync every frame (reliable; the hud tick missed it)
  // auto-respawn countdown overlay while the hero is dead (per-hero timer for MY hero)
  const rs = $('respawn'), rt = S.myRespawnTime();
  if (rs){ if (!h && rt!=null && rt>0){ rs.className='show';
      const bb = S.myBuybackInfo();
      const bbBtn = bb ? `<div class="bbk${bb.afford?'':' off'}" data-bb="1">⟲ BUY BACK · ${bb.cost}g</div>` : '';
      rs.innerHTML=`<div class="lbl">RESPAWN IN</div><div class="big">${Math.ceil(rt)}</div>${bbBtn}`; }
    else if (rs.className){ rs.className=''; } }
  const rcb = $('act-recall'); if (rcb) rcb.classList.toggle('channel', S.isRecalling(h));   // pulse the recall button while channeling
  const wb = $('act-ward'); if (wb && h){ const wk = S.heroWardKey(h); const ct = wk ? (h.actives.find(x=>x.key===wk).charges||0) : 0;
    wb.classList.toggle('dim', !wk); wb.querySelector('small').textContent = wk ? ('WARD ×'+ct) : 'WARD'; }
  if (!h) return;
  if (joy.active && (Math.abs(joy.x)+Math.abs(joy.y) > 0.12)){
    h._joyMoving = true;                       // moving with the joystick interrupts auto-attack
    steerT += dt;
    if (steerT >= REPATH){ steerT = 0;
      // screen joystick → world direction relative to the camera yaw (push UP = move away from camera)
      const fx=Math.sin(cam.yaw), fz=Math.cos(cam.yaw), rx=Math.cos(cam.yaw), rz=-Math.sin(cam.yaw);
      const wx = fx*(joy.y) + rx*(joy.x), wz = fz*(joy.y) + rz*(joy.x);   // joy.y<0 (up) → -fwd (forward/away)
      const dlen = Math.hypot(wx, wz) || 1;
      const tx = h.mesh.position.x + (wx/dlen)*LOOKAHEAD, tz = h.mesh.position.z + (wz/dlen)*LOOKAHEAD;
      S.cmdMove([h], tx, tz, false);
    }
  } else if (h._joyMoving){
    h._joyMoving = false; S.cmdStop([h]);   // joystick released → stop. The hero attacks only when you tap ATK (one target until it dies)
  }
}
// nearest hostile (enemy unit/tower/keep or neutral creep) within radius — NOT shops/nodes/garrisoned/allies
function nearestEnemy(h, r){ let best=null, bd=r;
  for (const o of S.entities){ if (!o.alive || o.owner===h.owner || o.isShop || o.inTower || o.kind==='node') continue;
    const d = Math.hypot(o.mesh.position.x-h.mesh.position.x, o.mesh.position.z-h.mesh.position.z);
    if (d<bd){ bd=d; best=o; } }
  return best; }

// ---- skill bar ----
let _sig = '';
function setupSkillbar(){ /* container exists in DOM; populated lazily in refreshSkillbar */ }

export function refreshSkillbar(){
  if (!enabled) return;
  const bar = $('skillbar'); if (!bar) return;
  const h = playerHero();
  if (!h){ if (bar.childElementCount){ bar.innerHTML=''; _sig=''; } return; }
  const ids = (h.abilities || []).slice();
  const ultKey = h.ult && h.ult.key;
  const arc = ultKey ? ids.concat(ultKey) : ids;     // abilities + the super-ability fan on the arc
  const armed = armedAbilityId();
  const sig = arc.join(',') + '|' + h.level;
  if (sig !== _sig){                                  // (re)build buttons only when the set changes
    _sig = sig; bar.innerHTML = '';
    bar.appendChild(makeAttackBtn());                 // big primary button (AUTO-ATTACK) in the bottom-right corner
    // evenly fan the abilities + ult on a wide arc up-and-left of ATK; chord between buttons > diameter ⇒ no overlap
    const ux = 201, uy = 187, R = 140, n = arc.length;           // arc centre = ATK centre (86px @ right:6,bottom:6 in the 250×236 box)
    const span = 80, base = 8;                                    // sweep base→base+span° (≤90° = up-left quadrant)
    arc.forEach((id, i) => {
      const def = ABILITIES[id] || ULTIMATES[id];
      const b = makeBtn(h, id, def, id===ultKey ? 'R' : String(i+1));
      if (id===ultKey) b.classList.add('ultring');
      const deg = base + (n>1 ? span*i/(n-1) : span/2);
      const a = deg*Math.PI/180;
      const cx = ux - Math.cos(a)*R, cy = uy - Math.sin(a)*R;
      b.style.left = (cx-28)+'px'; b.style.top = (cy-28)+'px';   // 28 = half of the 56px button
      bar.appendChild(b);
    });
  }
  // live state: cooldown + lock + armed highlight
  for (const b of bar.children){
    const id = b.dataset.id;
    if (id==='autoattack'){ b.classList.toggle('armed', h.st==='attack' && !!(h.target&&h.target.alive)); continue; }   // ATK glows while striking a target
    const ab = ABILITIES[id] || ULTIMATES[id]; if (!ab) continue;
    const cd = Math.ceil(h.cds[id]||0), rank = S.abilityRank(h, id);
    const canLvl = S.canLevelSkill(h, id);                          // a skill point is available + the level gate is met
    const cdEl = b.querySelector('.cd');
    b.classList.toggle('rank0', rank<1); b.classList.toggle('canlevel', canLvl);   // glow when a point can be spent
    if (rank<1){ b.classList.add('locked'); cdEl.textContent = canLvl?'+': ('Lv'+(b.dataset.id===((h.ult&&h.ult.key))?6:1)); cdEl.style.display='flex'; }
    else if (cd>0){ b.classList.remove('locked'); cdEl.textContent = cd; cdEl.style.display='flex'; }
    else { b.classList.remove('locked'); cdEl.style.display='none'; }
    const pipEl = b.querySelector('.pips'); if (pipEl) pipEl.textContent = '•'.repeat(rank);
    b.classList.toggle('armed', armed===id);
  }
}
// the primary AUTO-ATTACK button — tap to strike the nearest enemy in reach (no auto-chase across the map)
function makeAttackBtn(){
  const b = document.createElement('div');
  b.className = 'skbtn primary'; b.dataset.id = 'autoattack';
  b.style.right = '6px'; b.style.bottom = '6px';
  b.style.backgroundImage = `url("${skillIconURL('autoattack', '#ff5a3a', 'attack')}")`;
  b.style.setProperty('--ring', '#ff7a5a');
  b.innerHTML = `<span class="key">ATK</span>`;
  const fire = ev => { ev.preventDefault(); ev.stopPropagation();
    const h = playerHero(); if (!h) return;
    const e = nearestEnemy(h, 34);                     // each tap: lock the nearest enemy and attack it until it dies; tap again to pick the next
    if (e){ h._joyMoving=false; S.cmdAttack([h], e); }
    else { const d = S.denyableCreep(h, 34);           // no enemy in reach → DENY a wounded friendly creep (robs the enemy of its gold)
      if (d){ h._joyMoving=false; S.cmdAttack([h], d); } else S.heroSwing(h); }
  };
  b.addEventListener('touchstart', fire, {passive:false});
  b.addEventListener('click', fire);
  return b;
}

const AIM_REACH = 30;   // max world distance a skill can be aimed by dragging
function makeBtn(h, id, ab, key){
  const b = document.createElement('div');
  b.className = 'skbtn'; b.dataset.id = id;
  b.style.backgroundImage = `url("${skillIconURL(id, ab.color, ab.art)}")`;
  if (ab.color) b.style.setProperty('--ring', ab.color);   // ring tinted to the skill's element colour
  b.innerHTML = `<span class="key">${key}</span><span class="cd" style="display:none"></span><span class="pips"></span>`;
  const isSelf = !!(ab && (ab.kind==='heal' || ab.kind==='shield' || ab.kind==='buff' || ab.self));
  let aiming=false, sx=0, sy=0, tx=0, tz=0, dragged=false;
  const aimTo = (hero, dx, dy) => {                          // screen drag → camera-relative world aim (like the joystick)
    const mag = Math.min(1, Math.hypot(dx,dy)/90); dragged = mag > 0.14;
    const dl = Math.hypot(dx,dy) || 1;
    const fx=Math.sin(cam.yaw), fz=Math.cos(cam.yaw), rx=Math.cos(cam.yaw), rz=-Math.sin(cam.yaw);
    const wx = fx*(-dy/dl) + rx*(dx/dl), wz = fz*(-dy/dl) + rz*(dx/dl);   // up = forward (away from camera)
    const dist = mag * AIM_REACH;
    tx = hero.mesh.position.x + wx*dist; tz = hero.mesh.position.z + wz*dist;
    showAbilityAim(hero.mesh.position.x, hero.mesh.position.z, tx, tz, (ab.radius||4)*(h.radMul||1), ab.color||'#ffd24a');
  };
  const begin = ev => { ev.preventDefault(); ev.stopPropagation();
    const hero = playerHero(); if (!hero) return;
    if (isSelf){ armAbility(hero, id); return; }             // self/ally buffs: tap = cast, no aiming
    const t = ev.touches ? ev.touches[0] : ev; aiming=true; dragged=false; sx=t.clientX; sy=t.clientY;
    tx=hero.mesh.position.x; tz=hero.mesh.position.z; aimTo(hero, 0, 0);
  };
  const move = ev => { if (!aiming) return; ev.preventDefault();
    const hero = playerHero(); if (!hero){ aiming=false; hideAbilityAim(); return; }
    const t = ev.touches ? ev.touches[0] : ev; aimTo(hero, t.clientX-sx, t.clientY-sy);
  };
  const end = ev => { if (!aiming) return; ev.preventDefault(); aiming=false; hideAbilityAim();
    const hero = playerHero(); if (!hero) return;
    if (S.abilityRank(hero, id) < 1 && (hero.skillPts||0) > 0) S.levelSkill(hero, id);   // first use spends a skill point
    if (!dragged){ const e = nearestEnemy(hero, AIM_REACH); if (e){ tx=e.mesh.position.x; tz=e.mesh.position.z; } }   // tap (no drag) → auto-aim nearest enemy
    S.castAbility(hero, id, tx, tz);
  };
  b.addEventListener('touchstart', begin, {passive:false});
  b.addEventListener('touchmove', move, {passive:false});
  b.addEventListener('touchend', end, {passive:false});
  b.addEventListener('touchcancel', () => { aiming=false; hideAbilityAim(); }, {passive:false});
  b.addEventListener('click', ev => { ev.preventDefault(); const hero=playerHero(); if (hero) armAbility(hero, id); });   // desktop fallback: arm → tap to cast
  return b;
}

// ---- shop dialog (tap the Merchant to open; tap an artifact to buy) ----
function itemStats(it){ const b=[];
  if (it.dmg) b.push('+'+it.dmg+' dmg'); if (it.hp) b.push('+'+it.hp+' hp');
  if (it.speed) b.push((it.speed>0?'+':'')+it.speed+' spd'); if (it.range) b.push('+'+it.range+' rng');
  if (it.lifesteal) b.push('+'+Math.round(it.lifesteal*100)+'% lifesteal'); if (it.crit) b.push('+'+Math.round(it.crit*100)+'% crit');
  if (it.regen) b.push('+'+it.regen+'/s regen'); return b.join(' · ') || '—'; }
export function openShopDialog(){
  const dlg=$('shop'), list=$('sh-list'); if (!dlg || !list) return;
  const h=playerHero(); if (!h) return;
  list.innerHTML='';
  const gold=S.state.res[h.owner].gold;   // a team-B hero spends its own side's gold
  const hdr = t => { const d=document.createElement('div'); d.className='sh-hdr'; d.textContent=t; list.appendChild(d); };
  // ── BUILD PATHS (recipes): combine two owned components for a discount ──
  hdr('BUILD PATHS');
  for (const k of RECIPE_ITEMS){ const it=ITEMS[k]; if (!it) continue;
    const rs=S.recipeStatus(h, k), ok=rs && rs.owned && rs.afford;
    const comps=it.recipe.from.map(c=>`<span class="${(h.items||[]).includes(c)?'cy':'cn'}">${ITEMS[c]?ITEMS[c].icon:'?'}</span>`).join('+');
    const row=document.createElement('div'); row.className='sh-item'+(ok?'':' off');
    row.innerHTML=`<span class="ic">${it.icon}</span><div><div class="nm">${it.name} <span class="cmp">${comps}</span></div><div class="st">${itemStats(it)}</div></div><span class="pr">${rs&&rs.owned?('⚒'+it.recipe.combine):it.cost}g</span>`;
    row.addEventListener('click', ()=>{ if (S.buyItem(h, k)) openShopDialog(); });
    list.appendChild(row);
  }
  hdr('COMPONENTS');
  for (const k of SHOP_ITEMS){ const it=ITEMS[k]; if (!it) continue;
    const full=(h.items?h.items.length:0)>=ITEM_MAX, afford=gold>=it.cost;
    const row=document.createElement('div'); row.className='sh-item'+((afford&&!full)?'':' off');
    row.innerHTML=`<span class="ic">${it.icon}</span><div><div class="nm">${it.name}</div><div class="st">${itemStats(it)}</div></div><span class="pr">${it.cost}g</span>`;
    row.addEventListener('click', ()=>{ if (S.buyItem(h, k)) openShopDialog(); });
    list.appendChild(row);
  }
  hdr('CONSUMABLES & WARDS');
  for (const k of SHOP_ACTIVES){ const a=ACTIVES[k]; if (!a) continue;
    const owned=(h.actives||[]).find(x=>x.key===k), afford=gold>=a.cost;
    const row=document.createElement('div'); row.className='sh-item'+(afford?'':' off');
    row.innerHTML=`<span class="ic">${a.icon}</span><div><div class="nm">${a.name}${owned&&owned.charges?` <span class="cmp">×${owned.charges}</span>`:''}</div><div class="st">${a.desc}</div></div><span class="pr">${a.cost}g</span>`;
    row.addEventListener('click', ()=>{ if (S.buyActive(h, k)) openShopDialog(); });
    list.appendChild(row);
  }
  hdr('CHARACTER UPGRADES');
  for (const k of HERO_UPGRADE_KEYS){ const up=HERO_UPGRADES[k];   // permanent stat levels for gold (don't use item slots; persist through death)
    const lvl=S.heroUpgradeLevel(h,k), maxed=lvl>=up.max, cost=S.upgradeCost(k,lvl), afford=gold>=cost;
    const row=document.createElement('div'); row.className='sh-item'+((!maxed&&afford)?'':' off');
    row.innerHTML=`<span class="ic">${up.icon}</span><div><div class="nm">${up.name} <span class="cmp">Lv ${lvl}/${up.max}</span></div><div class="st">${up.desc}</div></div><span class="pr">${maxed?'MAX':cost+'g'}</span>`;
    row.addEventListener('click', ()=>{ if (!maxed && S.buyUpgrade(h, k)) openShopDialog(); });
    list.appendChild(row);
  }
  $('sh-gold').textContent=Math.floor(S.state.res[h.owner].gold)+'g';
  dlg.className='show';
}
function closeShop(){ const d=$('shop'); if (d) d.className=''; }

export function initMobile(){
  if (!document.body.classList.contains('touch')) return;
  enabled = true;
  setupJoystick(); setupSkillbar();
  const fb = $('m-follow'); if (fb) fb.addEventListener('click', () => setCamFollow(true));   // re-arm hero-follow
  const sc = $('sh-close'); if (sc) sc.addEventListener('click', closeShop);
  setShopHandler(m => { const h=playerHero(); if (h && S.nearMerchant(h)) openShopDialog(); });   // tapping a Merchant near your hero opens the shop
  const tap = (id, fn) => { const el=$(id); if (el){ el.addEventListener('click', e => { e.preventDefault(); fn(); }); } };
  tap('act-recall', () => { const h=playerHero(); if (h){ if (S.isRecalling(h)) S.cancelRecall(h); else S.startRecall(h); } });   // toggle recall channel
  tap('act-ping',   () => { const h=playerHero(); if (h && pingFn) pingFn(h.mesh.position.x, h.mesh.position.z); });            // ping at your hero (rally/alert)
  tap('act-ward',   () => { const h=playerHero(); if (!h) return; const k=S.heroWardKey(h); if (k) S.useActive(h, k); });   // plant a ward (buy one in the shop first)
  tap('act-score',  () => hudx.toggleScoreboard());
  const rsp = $('respawn'); if (rsp) rsp.addEventListener('click', e => { if (e.target.closest('[data-bb]')) S.buyback(); });   // buy-back to respawn instantly
}
// toggle the in-game control layer (hidden on menus/pick screen)
export function setMobilePlaying(on){
  if (!enabled) return;
  document.body.classList.toggle('playing', !!on);
  // only MOBA is hero-piloted (camera follows the hero); RTS & Tower Defense keep a free, player-panned camera
  setCamFollow(!!on && S.state.mode === 'moba');
}
