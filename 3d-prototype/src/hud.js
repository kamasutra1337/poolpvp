// hud.js — top resource bar, contextual command card, minimap, win/lose overlay.
import { MAP, cam, focusOn, fogIsExplored, fogIsVisible } from './engine.js';
import * as S from './sim.js';
import { UNIT, BUILDING, TRAINS, BUILDS, PLAYER, ENEMY, RACE_LOCK } from './data.js';
import { selection, enterPlacement, armAttackMove, armPatrol, armAbility, armRepair, selectAllArmy, selectIdleWorkers, setCamFollow } from './controls.js';
import { t, getLang } from './i18n.js';
import { sfx, stopAmbient } from './audio.js';
import { HERO, HERO_CLASSES, HERO_PICKS, ABILITIES, ULTIMATES, TIER_REQ, ITEMS, SHOP_ITEMS, SHOP_MERCS, ITEM_MAX, TOWER_GARRISON, ACTIVES, SHOP_ACTIVES, HERO_UPGRADES, HERO_UPGRADE_KEYS } from './data.js';
import { skillIconURL, itemIconURL } from './icons.js';
import { recordMatch, getProfile, lastUnlock, ACHIEVEMENTS } from './profile.js';
const profileLine = (ru) => { const p = getProfile(); return `${ru?'Игр':'Games'} ${p.games} · ${ru?'побед':'wins'} ${p.wins} · ${ru?'фрагов всего':'total kills'} ${p.kills}`; };
// names of achievements just unlocked by the most recent recordMatch (for the end-screen toast)
const unlockedBanner = (ru) => { if (!lastUnlock || !lastUnlock.length) return '';
  const names = lastUnlock.map(id => { const a = ACHIEVEMENTS.find(x=>x.id===id); return a ? `${a.icon} ${a.name}` : id; }).join(' · ');
  return `<br><span style="color:#ffd24a;font-size:13px">🏆 ${ru?'Получено':'Unlocked'}: ${names}</span>`; };

const ICON = { worker:'⛏', soldier:'⚔', pikeman:'🔱', raider:'🗡', banneret:'🚩', dreadhorn:'📯', berserker:'🪓', glaivedancer:'🌙', legionnaire:'🛡️', knight:'⛨', halberdier:'🪖', champion:'⚜', archer:'➶', mage:'✨', catapult:'◎', ballista:'🎯', cleric:'✚', galewing:'🦅', hero:'★',
  keep:'⌂', barracks:'⚔', farm:'≋', forge:'⚒', tower:'♜', spire:'✦', shrine:'⛩', wall:'▮', gate:'╫' };
const heroAlive = () => S.units().some(u => u.owner===PLAYER && u.isHero);
const $ = id => document.getElementById(id);

export function updateTop(){
  const mo = S.state.myOwner != null ? S.state.myOwner : PLAYER;   // team-B (PvP) players read their OWN side's resources
  const r = S.state.res[mo], f = S.state.food[mo];
  $('r-gold').textContent = Math.floor(r.gold);
  $('r-wood').textContent = Math.floor(r.wood);
  $('r-food').textContent = f.used + ' / ' + f.cap;
  $('r-food').style.color = f.used > f.cap ? '#ff8a6a' : '';
}

function costStr(type){ const t = UNIT[type]||BUILDING[type]; return (t.gold?`${t.gold}g `:'') + (t.wood?`${t.wood}w`:'') + (UNIT[type]&&t.food?` ${t.food}f`:''); }

// ---- command buttons: signature-based in-place update so DOM nodes persist between frames ----
// (rebuilding innerHTML every frame destroyed nodes mid-click → clicks were "lost"; this fixes it).
let _sig = '';
function makeBtnEl(){ const d=document.createElement('div'); d.innerHTML='<span class="ci"></span><span class="cl"></span><span class="cc"></span><span class="ck"></span>'; return d; }
function applyBtn(d, s){
  d.className = 'cmd' + (s.enabled?'':' off') + (s.img?' art':'');
  const ci=d.children[0], cl=d.children[1], cc=d.children[2];
  if (s.img){ const bg=`url("${s.img}")`; if (ci.style.backgroundImage!==bg) ci.style.backgroundImage=bg; if (ci.textContent) ci.textContent=''; }
  else { if (ci.style.backgroundImage) ci.style.backgroundImage=''; if (ci.textContent!==s.icon) ci.textContent=s.icon; }
  if (cl.textContent!==s.label) cl.textContent=s.label;
  if (cc.textContent!==(s.cost||'')) cc.textContent=s.cost||'';
  const ck=d.children[3]; if (ck){ const hk=s.hk||''; if (ck.textContent!==hk) ck.textContent=hk; }   // Dota hotkey badge (Q/W/E/R) on hero abilities
  d.onclick = s.enabled ? s.fn : null;        // always a fresh, valid handler when enabled
  d.dataset.tip = s.tip || '';                // rich hover tooltip (artifacts show full buff stats)
  d.title = (!s.enabled && !s.tip) ? 'Unavailable' : '';
}

// full buff breakdown for an artifact, built from its stat fields (complete regardless of desc text)
function statBits(it){
  const b=[];
  if (it.dmg) b.push(`+${it.dmg} attack damage`);
  if (it.hp) b.push(`+${it.hp} max HP`);
  if (it.speed) b.push(`${it.speed>0?'+':''}${it.speed} move speed`);
  if (it.range) b.push(`+${it.range} attack range`);
  if (it.lifesteal) b.push(`+${Math.round(it.lifesteal*100)}% lifesteal`);
  if (it.crit) b.push(`+${Math.round(it.crit*100)}% crit chance`);
  if (it.regen) b.push(`+${it.regen} HP/sec regeneration`);
  return b;
}
// full stat breakdown for a hero ability / super-ability (shown on hover)
function abilityTip(id, hero){
  const ab = ABILITIES[id] || ULTIMATES[id]; if (!ab) return '';
  const st = hero && S.abilityStats ? S.abilityStats(hero, id) : null;   // effective values for THIS hero (level + skill rank)
  const b=[];
  if (ab.dmg){ const eff = st ? st.dmg : ab.dmg;
    b.push(`• ${eff} ${t('AoE damage')}` + (st && eff!==ab.dmg ? ` <span class='tc'>(${t('base')} ${ab.dmg})</span>` : '')); }
  if (ab.heal) b.push(`• +${ab.heal} ${t('heal')}`);
  if (ab.shield) b.push(`• ${ab.shield} ${t('shield')}`);
  if (ab.burn) b.push(`• ${ab.burn}/s ${t('burn')}`);
  if (ab.stun) b.push(`• ${ab.stun}s ${t('stun')}`);
  if (ab.slow) b.push(`• ${t('slow')} ${Math.round((1-ab.slow)*100)}%${ab.slowT?` (${ab.slowT}s)`:''}`);
  if (ab.push) b.push(`• ${t('knockback')}`);
  if (ab.haste) b.push(`• +${Math.round(ab.haste*100)}% ${t('attack/move speed')}${ab.dur?` (${ab.dur}s)`:''}`);
  if (ab.lifesteal) b.push(`• +${Math.round(ab.lifesteal*100)}% ${t('lifesteal')}`);
  if (ab.summon) b.push(`• ${t('summons')} ${ab.count||1}`);
  if (ab.radius) b.push(`• ${t('radius')} ${ab.radius}`);
  b.push(`• ${t('cooldown')} ${st ? st.cd : ab.cd}s` + (st && st.mana ? ` · ${st.mana} ${t('mana')}` : ''));
  const rankLine = st ? `<br><span class='tc'>${t('Rank')} ${st.rank}/${st.maxRank}${st.learned?'':` · ${t('not learned')}`}</span>` : '';
  const ult = ULTIMATES[id] ? `<br><span class='tc'>★ ${t('SUPER ABILITY')}</span>` : (ab.unlock>=4?`<br><span class='tc'>★ ULTIMATE</span>`:'');
  return `<b>${t(ab.name)}</b><br><small>${t(ab.desc)}</small><br>${b.join('<br>')}${rankLine}${ult}`;
}
function itemTip(key){
  const it = ITEMS[key]; if (!it) return '';
  const stats = statBits(it).map(s=>'• '+s).join('<br>') || '—';
  return `<b>${it.icon} ${t(it.name)}</b>${it.slot?` <i>${it.slot}</i>`:''}<br>${stats}` +
         (it.cost?`<br><span class='tc'>${it.cost} gold</span>`:'') + (it.boss?`<br><span class='tc'>★ boss loot</span>`:'');
}
function renderCmds(specs){
  const cmds = $('cmds');
  const sig = specs.map(s=>s.key).join('|');
  if (sig===_sig && cmds.children.length===specs.length){
    for (let i=0;i<specs.length;i++) applyBtn(cmds.children[i], specs[i]);   // update in place, nodes stay
  } else {
    _sig = sig; cmds.innerHTML='';
    for (const s of specs){ const d=makeBtnEl(); applyBtn(d,s); cmds.appendChild(d); }
  }
}

// hero artifact slots (shown only for your selected hero) — click a filled slot to sell it
const _invEl = $('inv'); let _invHero = null;
function renderInv(hero){
  if (!_invEl) return;
  _invHero = (hero && hero.isHero && hero.owner===0) ? hero : null;
  if (!_invHero){ if (_invEl.className){ _invEl.className=''; _invEl.innerHTML=''; } return; }
  const items = _invHero.items || [];
  let html = '<div class="cap">'+t('Artifacts')+'</div>';
  for (let i=0;i<ITEM_MAX;i++){ const k=items[i], it=k&&ITEMS[k];
    const tip = it ? itemTip(k) + `<br><span class='tc'>▾ ${t('click to sell')} ${S.itemSellValue(k)}g</span>` : '';
    const bg = it ? ` style="background-image:url(&quot;${itemIconURL(k, it)}&quot;)"` : '';
    html += `<div class="slot${it?' full art':''}" data-slot="${i}" data-tip="${tip}"${bg}></div>`; }
  _invEl.innerHTML = html; _invEl.className = 'show';
}
if (_invEl) _invEl.addEventListener('click', e => {     // click a filled slot → sell that artifact (50% refund)
  const slot = e.target.closest('.slot.full'); if (!slot || !_invHero) return;
  if (S.sellItem(_invHero, +slot.dataset.slot)) updateCard();
});

export function updateCard(){
  const specs = [];
  const add = (key,label,icon,enabled,cost,fn,tip,img) => specs.push({ key, label:t(label), icon, enabled, cost:t(cost), fn, tip, img });
  const mine = selection.filter(s => s.owner===0);
  const sel = selection[0];
  // artifacts: the selected hero, or (on mobile, where you don't "select" the hero) the player's hero
  const invHero = (sel && sel.isHero && sel.owner===0) ? sel
    : (document.body.classList.contains('touch') ? S.units().find(u=>u.owner===0 && u.isHero && u.alive) : null);
  renderInv(invHero);

  if (!sel){
    if (S.state.mode==='td'){    // Tower Defense: no army/workers — the only base action is to build a tower (then select it to upgrade)
      $('portrait').textContent='🏰'; $('cname').textContent=t('Defense'); $('cdesc').textContent=t('Build towers along the road · select a tower to upgrade it');
      add('bd:tower', BUILDING.tower.label, ICON.tower, S.canAfford(0,'tower'), costStr('tower'), ()=> enterPlacement('tower'), t('Build a tower — auto-fires at passing monsters. Upgrade it (cannon/tesla/flame) once placed.'));
      const cd = S.state.tdCd || {};
      add('td:meteor', 'Meteor', '☄', (cd.meteor||0)<=0, cd.meteor>0?Math.ceil(cd.meteor)+'s':'ready', ()=> window.tdCast && window.tdCast('meteor'), t('Drop a meteor on the monsters nearest your Core (free, on cooldown)'));
      add('td:freeze', 'Freeze', '❄', (cd.freeze||0)<=0, cd.freeze>0?Math.ceil(cd.freeze)+'s':'ready', ()=> window.tdCast && window.tdCast('freeze'), t('Freeze every monster on the road for a few seconds'));
      add('td:goldrush', 'Gold Rush', '💰', (cd.goldrush||0)<=0, cd.goldrush>0?Math.ceil(cd.goldrush)+'s':'ready', ()=> window.tdCast && window.tdCast('goldrush'), t('Instant gold injection — afford a clutch tower or upgrade (scales with wave)'));
      const coreFull = (S.state.tdLives||0) >= (S.state.tdLivesMax||20);
      add('td:repair', 'Repair Core', '🔧', (cd.repair||0)<=0 && !coreFull, coreFull?'full':(cd.repair>0?Math.ceil(cd.repair)+'s':'ready'), ()=> window.tdCast && window.tdCast('repair'), t('Restore Core lives — long cooldown, use it as a save'));
      add('td:overcharge', 'Overcharge', '⚡', (cd.overcharge||0)<=0, cd.overcharge>0?Math.ceil(cd.overcharge)+'s':'ready', ()=> window.tdCast && window.tdCast('overcharge'), t('All your towers fire much faster for a few seconds — burst down a big wave or boss'));
      if (S.state.tdCanCall) add('tdwave', 'Call Wave', '⚑', true, '+gold', ()=> window.tdCallWave && window.tdCallWave(), t('Start the next wave now — stack waves for bonus gold'));
      return renderCmds(specs);
    }
    $('portrait').textContent='⚔'; $('cname').textContent=t('Selection'); $('cdesc').textContent=t('Left-drag to box-select · right-click to move');
    add('army','All Army','⚔', true, 'Z', ()=> selectAllArmy());
    const idle = S.units().filter(u=>u.owner===0&&u.type==='worker'&&u.alive&&u.st==='idle').length;
    add('idle','Idle Workers'+(idle?' ('+idle+')':''),'⛏', idle>0, 'C', ()=> selectIdleWorkers());
    return renderCmds(specs); }

  // resource node selected -> show remaining amount
  if (sel.kind==='node'){
    $('portrait').textContent = sel.type==='gold' ? (sel.rich?'⛁':'⛀') : '♣';
    $('cname').textContent = t(sel.rich ? 'Super Gold Mine' : (sel.type==='gold' ? 'Gold Mine' : 'Forest'));
    $('cdesc').textContent = `${Math.ceil(sel.amount)} / ${sel.max} ${t(sel.type)}` + (sel.rich ? ' · 4×' : '');
    return renderCmds(specs);
  }

  // Mystic Merchant selected -> buy items / hire mercs if your hero is nearby
  if (sel.isShop){
    $('portrait').textContent = '$'; $('cname').textContent = t('Mystic Merchant');
    const hero = S.heroAtShop(sel);
    if (hero){
      $('cdesc').textContent = `Trading · ${(HERO_CLASSES[hero.heroClass]||{}).name} · gold ${Math.floor(S.state.res[0].gold)}`;
      const full = (hero.items?hero.items.length:0) >= ITEM_MAX;
      for (const k of SHOP_ITEMS){ const it=ITEMS[k];
        add('buy:'+k, it.name.split(' ')[0], it.icon, !full && S.state.res[0].gold>=it.cost, it.cost+'g', ()=> S.buyItem(hero, k), itemTip(k), itemIconURL(k, it)); }
      for (const k of SHOP_ACTIVES){ const a=ACTIVES[k];
        add('ba:'+k, a.name.split(' ')[0], a.icon, S.state.res[0].gold>=a.cost, a.cost+'g', ()=> S.buyActive(hero, k), '', itemIconURL(k, a)); }
      for (const m of SHOP_MERCS){
        add('merc:'+m.type, 'Hire', ICON[m.type], S.state.res[0].gold>=m.gold, m.gold+'g', ()=> S.hireMerc(0, m.type, sel)); }
    } else $('cdesc').textContent = 'Bring your HERO next to the merchant to buy items, actives & hire mercs';
    return renderCmds(specs);
  }

  // portrait + title + desc
  $('portrait').textContent = ICON[sel.type] || '⚔';
  if (selection.length>1){ $('cname').textContent = selection.length+' units'; $('cdesc').textContent = 'Group selected'; }
  else {
    const nm = sel.isHero ? `${t('Hero')} · Lv ${sel.level}` : t(BUILDING[sel.type]?BUILDING[sel.type].label:(sel.type[0].toUpperCase()+sel.type.slice(1)));
    $('cname').textContent = nm;
    let d = `HP ${Math.ceil(sel.hp)}/${sel.maxHp}`;
    if (sel.kind==='building'&&sel.state==='building') d += ` · building ${Math.floor(sel.prog*100)}%`;
    if (sel.isHero){ d += ` · XP ${sel.xp}/${sel.xpNext}`;
      if (sel.items && sel.items.length) d += ' · ' + sel.items.map(k=>ITEMS[k].icon).join(' '); }
    else if (sel.vet>0) d += ` · ${['','Veteran','Elite','Champion'][sel.vet]}`;
    if (sel.type==='tower' && sel.branch) d += ` · ${sel.branch[0].toUpperCase()+sel.branch.slice(1)} Lv${sel.tlvl} · ${sel.dmg}dmg`;
    // counter legibility: show a combat unit's attack-type + armour and what it's strong/weak against
    const cp = S.combatProfile(sel);
    if (cp){ const cap = s => s[0].toUpperCase()+s.slice(1);
      d += ` · ${cp.icon} ${cap(cp.atkType)} · ${cap(cp.armor)} armor`;
      if (cp.strong.length) d += ` · ▲ ${cp.strong.map(cap).join('/')}`;
      if (cp.weak.length)   d += ` · ▽ ${cp.weak.map(cap).join('/')}`;
    }
    if (sel._auraDmg>0) d += ` · ⚑ +${Math.round(sel._auraDmg*100)}% dmg`;                         // under a Banneret command aura
    if (sel._vuln>0)    d += ` · ☠ +${Math.round(sel._vuln*100)}% dmg taken`;                       // under a Dreadhorn vulnerability aura
    if (sel.rage) d += sel._raged ? ` · 😡 RAGE +${Math.round(sel.rage.dmg*100)}% dmg` : ` · 🪓 rage <${Math.round(sel.rage.below*100)}% hp`;   // Berserker: show the threshold, then the live buff
    if (sel.evasion>0) d += ` · 💨 dodge ${Math.round(sel.evasion*100)}%`;                          // Glaivedancer evasion
    if (sel.formation){ const fn = S.formationCount(sel);   // live phalanx readout: current −% with N legionnaires nearby
      d += fn>0 ? ` · 🛡️ phalanx -${Math.round(fn*sel.formation.dr*100)}% (×${fn})` : ` · 🛡️ phalanx -${Math.round(sel.formation.dr*100)}%/legionnaire (max ${sel.formation.cap})`;
    }
    if (sel.kind==='building' && BUILDING[sel.type] && BUILDING[sel.type].healAura){ const ha = sel.healAura || BUILDING[sel.type].healAura; d += ` · ❤ +${ha.hps} hp/s aura`; }   // Shrine of Vigor (Sanctuary shows the boosted value)
    $('cdesc').textContent = d;
  }

  if (sel.owner!==0){ $('cdesc').textContent += sel.isShop ? ' · neutral · bring a HERO here to buy items & hire mercs' : ' · enemy'; return renderCmds(specs); }

  // ---- single player building ----
  if (selection.length===1 && sel.kind==='building'){
    if (sel.state!=='done'){ if (sel.type==='keep') $('cdesc').textContent += ' · Tier '+(sel.tier||1); return renderCmds(specs); }
    const tier = S.ownerTier(0);
    const ELITE = { human:'Champion', orc:'Warbringer', elf:'Warden' };   // orc elite renamed: 'Berserker' is now the orc-exclusive T2 unit
    for (const t of (TRAINS[sel.type] || [])){
      if (RACE_LOCK[t] && RACE_LOCK[t] !== S.state.race[sel.owner]) continue;   // race-exclusive units don't show on other races' cards
      const need = TIER_REQ[t]||1, ok = S.canAfford(0,t) && need<=tier;
      const lbl = t==='champion' ? (ELITE[S.state.race[0]] || 'Champion') : t[0].toUpperCase()+t.slice(1);
      add('tr:'+t, lbl, ICON[t], ok, need>tier?`needs T${need}`:costStr(t), ()=> S.queueTrain(sel, t));
    }
    if (sel.type==='keep'){
      if (!heroAlive() && !sel.queue.includes('hero')){
        const snap = S.heroSnapshot(0);
        if (snap){ const cost=S.reviveCost(snap); const nm=(HERO_CLASSES[snap.heroClass]||{}).name||'Hero';
          add('hero','Revive '+nm,'✚', S.state.res[0].gold>=cost, cost+'g (Lv'+snap.level+')', ()=> S.reviveHero(sel)); }
        else {
          const tierOk = (TIER_REQ.hero||1)<=tier;
          for (const ck of HERO_PICKS){ const HC=HERO_CLASSES[ck];
            const ok = tierOk && S.canAfford(0,'hero');
            add('hr:'+ck, HC.name, '★', ok, tierOk?costStr('hero'):`needs T${TIER_REQ.hero}`, ()=> S.queueTrain(sel,'hero',ck));
          }
        }
      }
      const up = S.keepUpgradeInfo(sel);
      if (up){ const ok=S.state.res[0].gold>=up.gold&&S.state.res[0].wood>=up.wood; add('kup',up.label,'⬆', ok, `${up.gold}g ${up.wood}w`, ()=> S.upgradeKeep(sel)); }
      $('cdesc').textContent += ' · Tier '+(sel.tier||1) + (sel.upgrading?` · upgrading ${Math.floor((1-sel.upgrading.timer/sel.upgrading.total)*100)}%`:'');
    }
    if (sel.type==='tower'){
      for (const up of S.towerUpgrades(sel)){
        const ok = S.state.res[0].gold>=up.cost.gold && S.state.res[0].wood>=up.cost.wood;
        add('tup:'+up.branch+up.lvl, up.label, ICON.tower, ok, `${up.cost.gold}g ${up.cost.wood}w`, ()=> S.upgradeTower(sel, up.branch, up.lvl));
      }
      if (sel.branch==='beacon'){ $('cdesc').textContent += ` · ⊹ +${Math.round((sel.amp||0)*100)}% to nearby towers`; }   // a Beacon doesn't shoot/garrison — show its amp instead of firing controls
      else {
        const tm = sel.targetMode || 'near';
        const tlbl = (S.TARGET_LABEL && S.TARGET_LABEL[tm]) || tm;
        add('ttgt', t('Target')+': '+t(tlbl), '🎯', true, 'cycle', ()=> { S.cycleTowerTarget(sel); updateCard(); }, t('Cycle which enemy this tower fires at: Closest → First → Last → Strongest'));
        const gn = sel.garrison ? sel.garrison.length : 0;
        $('cdesc').textContent += ` · garrison ${gn}/${TOWER_GARRISON}`;
        if (gn>0) add('empty','Empty','⤓', true, 'unload', ()=> S.cmdUngarrison(sel));
      }
    }
    if (sel.type==='forge'){
      const FLBL = { weapon:['Weapon','⚔'], armor:['Armor','⛊'], edge:['Edge','🗡'] };   // edge = Sharpened Edge counter doctrine
      for (const kind of ['weapon','armor','edge']){
        const [lbl, ic] = FLBL[kind];
        const info = S.forgeInfo(sel, kind);
        if (info){ const ok=S.state.res[0].gold>=info.gold&&S.state.res[0].wood>=info.wood&&!sel.research;
          add('fg:'+kind, lbl+' +'+info.lvl, ic, ok, `${info.gold}g ${info.wood}w`, ()=> S.forgeResearch(sel, kind)); }
        else add('fg:'+kind, lbl+' Max', ic, false, 'max', ()=>{});
      }
      if (sel.research) $('cdesc').textContent += ` · ${sel.research.kind} +${sel.research.lvl} ${Math.floor((1-sel.research.timer/sel.research.total)*100)}%`;
    }
    if (sel.type==='spire'){
      for (const kind of ['arcane','divine']){
        const info = S.spireInfo(sel, kind), lbl = kind==='arcane'?'Arcane':'Divine', ic = kind==='arcane'?'✦':'✚';
        if (info){ const ok=S.state.res[0].gold>=info.gold&&S.state.res[0].wood>=info.wood&&!sel.research;
          add('sp:'+kind, lbl+' +'+info.lvl, ic, ok, `${info.gold}g ${info.wood}w`, ()=> S.spireResearch(sel, kind)); }
        else add('sp:'+kind, lbl+' Max', ic, false, 'max', ()=>{});
      }
      if (sel.research) $('cdesc').textContent += ` · ${sel.research.kind} +${sel.research.lvl} ${Math.floor((1-sel.research.timer/sel.research.total)*100)}%`;
    }
    for (const u of S.buildingUpgrades(sel)){
      const ok = S.state.res[0].gold>=u.gold && S.state.res[0].wood>=u.wood && !sel.up2;
      add('bup:'+u.key, u.name, u.icon, ok, `${u.gold}g ${u.wood}w`, ()=> S.startBuildingUpgrade(sel, u.key));
    }
    if (sel.up2) $('cdesc').textContent += ` · upgrading ${Math.floor((1-sel.up2.timer/sel.up2.total)*100)}%`;
    if (sel.hp < sel.maxHp) add('fix','Repair','🔧', true, 'send worker', ()=> S.sendWorkerToRepair(sel));
    add('sell','Sell','✖', true, 'refund', ()=> S.sellBuilding(sel));
    if (sel.queue.length){ $('cdesc').textContent += ' · queue: ' + sel.queue.map(q=>ICON[q]).join(' ') + ` (${Math.floor(sel.ptimer/UNIT[sel.queue[0]].build*100)}%)`; }
    return renderCmds(specs);
  }

  // ---- single hero: class abilities (+ Merchant trade when nearby) ----
  if (selection.length===1 && sel.isHero){
    $('cname').textContent = t((HERO_CLASSES[sel.heroClass]||{}).name) + ` · Lv ${sel.level}`;
    const _ABK = ['Q','W','E']; let _abk = 0;                                 // Dota ability hotkeys shown on the bar
    for (const id of (sel.abilities||HERO.abilities)){
      const ab = ABILITIES[id], cd = sel.cds[id]||0, locked = sel.level < ab.unlock;
      const label = locked ? `Lv${ab.unlock}` : (cd>0 ? Math.ceil(cd)+'s' : ab.name.split(' ')[0]);
      add('ab:'+id, label, ab.icon, !locked && cd<=0, locked?'locked':'', ()=> armAbility(sel, id), abilityTip(id, sel), skillIconURL(id, ab.color, ab.art));
      specs[specs.length-1].hk = _ABK[_abk++] || '';
    }
    if (sel.ult && ULTIMATES[sel.ult.key]){                                   // chosen SUPER ABILITY (active ultimate)
      const uk=sel.ult.key, ua=ULTIMATES[uk], ucd=sel.cds[uk]||0;
      const ulabel = ucd>0 ? Math.ceil(ucd)+'s' : ua.name.split(' ')[0];
      add('ult:'+uk, ulabel, '★', ucd<=0, ucd>0?'':'ULT', ()=> armAbility(sel, uk), abilityTip(uk, sel), skillIconURL(uk, ua.color, ua.art));
      specs[specs.length-1].hk = 'R';
    }
    for (const act of (sel.actives||[])){ const a = ACTIVES[act.key];      // USE owned active items
      const label = act.cd>0 ? Math.ceil(act.cd)+'s' : a.name.split(' ')[0];
      const cost = a.charges ? (act.charges+'×') : 'ready';
      add('use:'+act.key, label, a.icon, (act.cd||0)<=0, cost, ()=> S.useActive(sel, act.key), '', itemIconURL(act.key, a)); }
    const shop = S.nearMerchant(sel);
    if (shop){
      $('cdesc').textContent += ' · at Merchant';
      const full = (sel.items?sel.items.length:0) >= ITEM_MAX;
      for (const k of SHOP_ITEMS){ const it = ITEMS[k];
        add('buy:'+k, it.name.split(' ')[0], it.icon, !full && S.state.res[0].gold>=it.cost, it.cost+'g', ()=> S.buyItem(sel, k), itemTip(k), itemIconURL(k, it)); }
      for (const k of SHOP_ACTIVES){ const a = ACTIVES[k];
        add('ba:'+k, a.name.split(' ')[0], a.icon, S.state.res[0].gold>=a.cost, a.cost+'g', ()=> S.buyActive(sel, k), '', itemIconURL(k, a)); }
      for (const m of SHOP_MERCS){
        add('merc:'+m.type, 'Hire', ICON[m.type], S.state.res[0].gold>=m.gold, m.gold+'g', ()=> S.hireMerc(0, m.type, shop)); }
      if (sel.isHero) for (const k of HERO_UPGRADE_KEYS){ const up=HERO_UPGRADES[k];   // permanent stat upgrades — don't use item slots, persist through death
        const lvl=S.heroUpgradeLevel(sel,k), maxed=lvl>=up.max, cost=S.upgradeCost(k,lvl);
        add('upg:'+k, up.name+(lvl?(' '+lvl):''), up.icon, !maxed && S.state.res[0].gold>=cost, maxed?'MAX':cost+'g',
          ()=> S.buyUpgrade(sel, k), up.desc+(maxed?' · maxed':` → Lv ${lvl+1} (${lvl}/${up.max})`)); }
    }
    add('stop','Stop','■', true, 'X', ()=> S.cmdStop(mine));
    return renderCmds(specs);
  }

  // ---- units ----
  const allWorkers = mine.length>0 && mine.every(u => u.type==='worker');
  const anyFighter = mine.some(u => u.type!=='worker');
  if (allWorkers){
    for (const t of BUILDS) add('bd:'+t, BUILDING[t].label, ICON[t], S.canAfford(0,t), costStr(t), ()=> enterPlacement(t));
    add('gather','Gather','◉', true, '', ()=>{ for (const u of mine){ const n=S.nearestNode(u,'gold'); if (n) S.assignGather(u,n); } });
    add('repair','Repair','🔧', true, 'click bld', ()=> armRepair());
  } else if (anyFighter){
    add('atk','Attack','⚔', true, 'G', ()=> armAttackMove());
    add('patrol','Patrol','⇄', true, 'P', ()=> armPatrol());
    add('stop','Stop','■', true, 'X', ()=> S.cmdStop(mine));
    add('hold','Hold','⊞', true, 'H', ()=> S.cmdHold(mine));
    const fl = mine.filter(u=>u.type!=='worker'); const stc = (fl[0]&&fl[0].stance) || 'aggressive';
    const STN = { aggressive:['Aggressive','⚔','defensive'], defensive:['Defensive','⛊','hold'], hold:['Hold Pos','⊟','brace'], brace:['Brace','⛨','aggressive'] };
    if (fl.length){ const [lbl,ico,nxt] = STN[stc]; add('stance','Stance: '+lbl, ico, true, 'cycle', ()=> S.cmdStance(mine, nxt)); }
    const fm = S.getFormation();
    add('form','Form: '+(fm==='line'?'Line':'Box'), fm==='line'?'≡':'▦', true, 'F', ()=> S.setFormation(fm==='box'?'line':'box'));
    const q = mine.reduce((m,u)=>Math.max(m,(u.orders&&u.orders.length)||0),0);
    if (q>0) $('cdesc').textContent += ` · queue: ${q} (Shift+RMB)`;
    else if (mine.some(u=>u.patrol)) $('cdesc').textContent += ' · patrolling';
  }
  renderCmds(specs);
}

// ---------------- minimap ----------------
const mc = $('minicv'), mctx = mc.getContext('2d');
const MW = mc.width, MH = mc.height;
export function drawMini(){
  mctx.fillStyle = '#0a120c'; mctx.fillRect(0,0,MW,MH);
  const sx = MW/MAP, sz = MH/MAP, ox = MW/2, oz = MH/2;
  const seen = fogIsExplored, vis = fogIsVisible;
  for (const n of S.nodes){ if (!n.alive || !seen(n.mesh.position.x,n.mesh.position.z)) continue; mctx.fillStyle = n.type==='gold'?'#7a5e1e':'#2c5733'; mctx.fillRect(ox+n.mesh.position.x*sx-1, oz+n.mesh.position.z*sz-1, 3,3); }
  for (const b of S.buildings()){ if (b.owner!==0 && !seen(b.mesh.position.x,b.mesh.position.z)) continue; mctx.fillStyle = b.owner===0?'#5ab0ff':'#e0623a'; mctx.fillRect(ox+b.mesh.position.x*sx-2.5, oz+b.mesh.position.z*sz-2.5, 5,5); }
  for (const u of S.units()){ if (u.owner!==0 && !vis(u.mesh.position.x,u.mesh.position.z)) continue; mctx.fillStyle = u.owner===0?'#bfe3ff':u.owner===2?'#c9a0e0':'#ffb0a0'; mctx.fillRect(ox+u.mesh.position.x*sx-1, oz+u.mesh.position.z*sz-1, 2,2); }
  for (const ob of S.obelisks){ mctx.fillStyle = ob.owner===0?'#7fd0ff':ob.owner===1?'#ff8a6a':'#d0d0d0'; mctx.fillRect(ox+ob.mesh.position.x*sx-2, oz+ob.mesh.position.z*sz-2, 4,4); }
  for (const u of S.units()){ if (!u.isHero) continue; if (u.owner!==0 && !vis(u.mesh.position.x,u.mesh.position.z)) continue;   // heroes: bigger dots so positions read at a glance
    mctx.fillStyle = u._isMine?'#ffe07a':(u.owner===0?'#7fd0ff':'#ff6a4a'); mctx.beginPath(); mctx.arc(ox+u.mesh.position.x*sx, oz+u.mesh.position.z*sz, u._isMine?3:2.3, 0, 6.283); mctx.fill(); }
  for (const p of (S.state.pings||[])){ const k=1-(p.t%1); mctx.strokeStyle = p.owner===1?`rgba(255,122,90,${0.4+0.5*k})`:`rgba(255,210,74,${0.4+0.5*k})`;   // map pings
    mctx.lineWidth=1.6; mctx.beginPath(); mctx.arc(ox+p.x*sx, oz+p.z*sz, 2+(1-k)*5, 0, 6.283); mctx.stroke(); }
  if (S.state.alert.age < 3){ const a=S.state.alert, pulse=0.5+0.5*Math.sin(S.state.time*8);   // under-attack ping
    mctx.strokeStyle=`rgba(255,90,70,${0.45+0.45*pulse})`; mctx.lineWidth=2; mctx.beginPath(); mctx.arc(ox+a.x*sx, oz+a.z*sz, 3+pulse*5, 0, 6.283); mctx.stroke(); }
  mctx.strokeStyle='rgba(255,255,255,.7)'; mctx.lineWidth=1;
  mctx.strokeRect(ox+cam.focus.x*sx-13, oz+cam.focus.z*sz-9, 26,18);
}
const miniWorld = e => { const r = mc.getBoundingClientRect();
  return { x: ((e.clientX-r.left)/r.width*MAP) - MAP/2, z: ((e.clientY-r.top)/r.height*MAP) - MAP/2 }; };
mc.addEventListener('mousedown', e => {                       // left-click = jump camera there
  if (e.button!==0) return;
  if (document.body.classList.contains('touch')){             // mobile: small map → first tap OPENS; tap a spot → move camera & close
    const mini = $('mini');
    if (!mini.classList.contains('open')){ mini.classList.add('open'); return; }
    const p = miniWorld(e); focusOn(p.x, p.z); setCamFollow(false); mini.classList.remove('open');
    return;
  }
  const p = miniWorld(e); focusOn(p.x, p.z);
});
mc.addEventListener('contextmenu', e => {                     // right-click = command selected units there (Shift queues)
  e.preventDefault();
  const p = miniWorld(e);
  const u = selection.filter(s=>s.kind==='unit'&&s.owner===0);
  if (u.length) S.cmdMove(u, p.x, p.z, true, e.shiftKey);     // attack-move so they engage en route
});

// ---------------- post-match: KDA board + a local rank (offline progression) ----------------
const RANKS = ['Bronze','Silver','Gold','Platinum','Diamond','Master','Grandmaster'];
function rankFor(mmr){ return RANKS[Math.max(0, Math.min(RANKS.length-1, Math.floor(mmr/100)))]; }
function renderPostMatch(win){
  const board = $('ov-board'); const rk = $('ov-rank');
  if (board && S.scoreboard){
    const rows = S.scoreboard(); const A = rows.filter(r=>r.owner===0), B = rows.filter(r=>r.owner===1);
    // MVP = best overall impact (kills weighted, assists +, deaths −, net worth & level as tiebreak)
    let mvp=null, best=-1e9;
    for (const r of rows){ const sc = r.k*2 + r.a - r.d + (r.worth||0)/3000 + (r.level||0)*0.05; if (sc>best){ best=sc; mvp=r; } }
    const fmtNet = g => g>=1000 ? (g/1000).toFixed(1)+'k' : String(g|0);
    const itemCells = r => (r.items||[]).slice(0,6).map(k=>{ const it=ITEMS[k]; if(!it) return '';
        return `<span class="bi" title="${it.name}" style="background-image:url(&quot;${itemIconURL(k, it)}&quot;)"></span>`; }).join('') || '<span class="bi-x">—</span>';
    const tbl = (list, team) => `<table class="team${team}"><thead><tr><th class="nm">${team==='A'?t('Team A'):t('Team B')}</th><th>Lv</th><th>K/D/A</th><th>Net</th><th class="it">${t('Items')}</th></tr></thead><tbody>`
      + list.map(r=>`<tr class="${r.mine?'me':''}${r===mvp?' mvp':''}"><td class="nm">${r===mvp?'<span class="mv">★</span> ':''}${r.name}${r.alive?'':' <span class="dead">†</span>'}</td><td>${r.level}</td><td>${r.k}/${r.d}/${r.a}</td><td class="net">${fmtNet(r.worth||0)}</td><td class="it">${itemCells(r)}</td></tr>`).join('') + `</tbody></table>`;
    const mvpLine = mvp ? `<div class="mvp-line"><span class="mv">★</span> ${t('MVP')}: <b>${mvp.name}</b> · ${mvp.k}/${mvp.d}/${mvp.a}</div>` : '';
    board.innerHTML = mvpLine + `<div style="display:flex;gap:16px">${A.length?`<div style="flex:1">${tbl(A,'A')}</div>`:''}${B.length?`<div style="flex:1">${tbl(B,'B')}</div>`:''}</div>`;
  }
  if (rk){
    let mmr=200, w=0, l=0; try { mmr=parseInt(localStorage.getItem('so_mmr')||'200')||200; w=parseInt(localStorage.getItem('so_wins')||'0')||0; l=parseInt(localStorage.getItem('so_losses')||'0')||0; } catch(e){}
    if (S.state.netMatch){   // ONLINE: the server owns MMR (the host reports the result → 'mmr' updates localStorage); just display + wait for the live update
      rk.dataset.win = win ? '1' : '0';
      rk.innerHTML = `Rank: <b>${rankFor(mmr)}</b> · ${mmr} MMR <span class="dl">updating…</span> · ${w}W ${l}L`;
    } else {                 // OFFLINE: progress the local rank
      const delta = win ? 25 : -15; const next = Math.max(0, mmr + delta);
      if (win) w++; else l++;
      try { localStorage.setItem('so_mmr', String(next)); localStorage.setItem('so_wins', String(w)); localStorage.setItem('so_losses', String(l)); } catch(e){}
      rk.innerHTML = `Rank: <b>${rankFor(next)}</b> · ${next} MMR <span class="dl" style="color:${win?'#7fe0a0':'#ff7a6a'}">${win?'+':''}${delta}</span> · ${w}W ${l}L`;
    }
  }
}
// the authoritative server rating arrived (online) — refresh the post-match rank line live
export function applyServerMMR(m){
  const rk = $('ov-rank'); if (!rk) return;
  const up = (m.delta||0) >= 0;
  rk.innerHTML = `Rank: <b>${rankFor(m.mmr||1000)}</b> · ${m.mmr} MMR <span class="dl" style="color:${up?'#7fe0a0':'#ff7a6a'}">${up?'+':''}${m.delta||0}</span> · ${m.wins||0}W ${m.losses||0}L`;
}
// ---------------- overlay ----------------
let lastStatus = 'play';
export function checkOverlay(){
  if (S.state.status===lastStatus) return;
  lastStatus = S.state.status;
  if (S.state.status==='play'){ $('overlay').style.display='none'; return; }
  // Tower Defense has its own end screen (no hero scoreboard)
  if (S.state.mode==='td'){
    const won = S.state.status==='won', ru = (typeof getLang==='function' && getLang()==='ru'), endless = !!S.state.tdEndless, best = S.state.tdBest||0;
    recordMatch({ won, kills: S.state.stats.kills });   // lifetime profile
    $('ov-title').textContent = won ? (ru?'ОБОРОНА УСТОЯЛА!':'DEFENSE HELD!') : (ru?'ЯДРО ПАЛО':'CORE FALLEN');
    $('ov-title').style.color = won ? '#7fe0a0' : '#ff7a6a';
    const waveStr = endless ? `${S.state.tdWave||0} ♾` : `${S.state.tdWave||0}/100`;
    $('ov-sub').textContent = `${ru?'Волн':'Waves'} ${waveStr} · ${ru?'убито':'kills'} ${S.state.stats.kills} · ${Math.floor(S.state.time)}s${best>0?` · ${ru?'рекорд':'best'} ${best}`:''}`;
    $('ov-rank').innerHTML = (won ? '🏆 ' + (ru?'Все 100 волн отражены!':'All 100 waves repelled!') : `❤ 0 · ${ru?'дошёл до волны':'reached wave'} ${S.state.tdWave||0}${endless?' ♾':''}`) + `<br><span style="opacity:.7;font-size:12px">${profileLine(ru)}</span>` + unlockedBanner(ru);
    $('ov-board').innerHTML = '';
    $('overlay').style.display='flex'; stopAmbient(); sfx(won?'victory':'defeat'); return;
  }
  // Campaign: mission-aware victory / defeat screen (objectives-driven win/lose)
  if (S.state.mode==='campaign' && S.state.campaign){
    const c = S.state.campaign, won = S.state.status==='won', ru = (typeof getLang==='function' && getLang()==='ru');
    const missionKills = Math.max(0, S.state.stats.kills - (c.startKills||0));   // per-mission delta (stats.kills is a lifetime/session counter, never reset by resetWorld)
    recordMatch({ won, kills: missionKills });
    $('ov-title').textContent = won ? (ru?'МИССИЯ ПРОЙДЕНА':'MISSION COMPLETE') : (ru?'МИССИЯ ПРОВАЛЕНА':'MISSION FAILED');
    $('ov-title').style.color = won ? '#7fe0a0' : '#ff7a6a';
    $('ov-sub').textContent = `${c.name} · ${ru?'убито':'kills'} ${missionKills} · ${Math.floor(S.state.time)}s`;
    const guide = won
      ? (c.last ? (ru?`🏆 «${c.chapterName||'Кампания'}» пройдена!`:'🏆 Campaign complete!')
                : (ru?`Открыта миссия ${(c.pos||0)+2}.`:`Mission ${(c.pos||0)+2} unlocked.`))
      : (ru?'Перегруппируйся и попробуй снова.':'Regroup and try again.');
    const action = won
      ? (c.last ? '' : `<button class="cp-btn cp-go" onclick="window.__cpNext&&window.__cpNext()">${ru?'Следующая миссия ⚔':'Next mission ⚔'}</button>`)
      : `<button class="cp-btn cp-go" onclick="window.__cpRetry&&window.__cpRetry()">${ru?'Заново ⟲':'Retry ⟲'}</button>`;
    $('ov-rank').innerHTML = `${guide}${action ? `<div class="cp-btnrow">${action}</div>` : ''}`;
    $('ov-board').innerHTML = '';   // the generic #ov-btn ("Play again" → reload) remains as the "to menu" fallback
    $('overlay').style.display='flex'; stopAmbient(); sfx(won?'victory':'defeat'); return;
  }
  // status is set from team A's view ('won' = team A razed B). A team-B (PvP) local player sees it flipped.
  const win = S.state.status === (S.state.myOwner===ENEMY ? 'lost' : 'won');
  recordMatch({ won: win, kills: S.state.stats.kills });   // lifetime profile
  $('ov-title').textContent = t(win ? 'VICTORY' : 'DEFEAT');
  $('ov-title').style.color = win ? '#7fe0a0' : '#ff7a6a';
  $('ov-sub').innerHTML = `${t('Kills')} ${S.state.stats.kills} · ${t('Losses')} ${S.state.stats.lost} · ${Math.floor(S.state.time)}s · ${profileLine(getLang()==='ru')}` + unlockedBanner(getLang()==='ru');
  renderPostMatch(win);
  $('overlay').style.display='flex';
  stopAmbient(); sfx(win ? 'victory' : 'defeat');   // cut the drone, play the win/lose sting
}

// ---------------- under-attack alert ----------------
const _alertEl = $('alert');
if (_alertEl) _alertEl.onclick = () => { focusOn(S.state.alert.x, S.state.alert.z); _alertEl.style.display='none'; };
export function checkAlert(){ if (_alertEl) _alertEl.style.display = S.state.alert.age < 4 ? 'block' : 'none'; }

// transient center-screen combat banner (First Blood / kill streaks) — restarts its CSS animation on each new announce
const _annEl = $('announce'); let _annLast = null;
export function renderAnnounce(){
  if (!_annEl) return;
  const a = S.state.announce;
  if (a !== _annLast && a.age < 2.4){
    _annLast = a;
    _annEl.textContent = t(a.text); _annEl.style.color = a.color;
    _annEl.classList.remove('show'); void _annEl.offsetWidth; _annEl.classList.add('show'); _annEl.style.display='block';
  } else if (a.age >= 2.4 && _annEl.style.display!=='none'){ _annEl.style.display='none'; _annEl.classList.remove('show'); }
}
export function jumpToAlert(){ if (S.state.alert.age < 30){ focusOn(S.state.alert.x, S.state.alert.z); if (_alertEl) _alertEl.style.display='none'; } }

// collapsible bar
$('bartab').onclick = () => { const b=$('bar'), t=$('bartab'); const c=b.classList.toggle('collapsed'); t.textContent=c?'▴':'▾'; };

// ---------------- rich hover tooltip (artifact buff stats on any [data-tip] element) ----------------
const _tipEl = $('tooltip');
if (_tipEl){
  addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-tip]');
    if (el && el.dataset.tip){ _tipEl.innerHTML = el.dataset.tip; _tipEl.style.display='block'; } });
  addEventListener('mousemove', e => { if (_tipEl.style.display==='block'){
    const w=_tipEl.offsetWidth, h=_tipEl.offsetHeight;
    _tipEl.style.left = Math.min(innerWidth-w-12, e.clientX+16) + 'px';
    _tipEl.style.top  = Math.max(8, e.clientY-h-12) + 'px'; } });
  addEventListener('mouseout', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) _tipEl.style.display='none'; });
}
