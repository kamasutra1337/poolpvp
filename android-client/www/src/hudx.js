// hudx.js — MOBA HUD extras: kill feed, allied team-HP panel, and the K/D/A scoreboard overlay.
import * as S from './sim.js';
import { HERO_CLASSES, ITEMS } from './data.js';
import { itemIconURL } from './icons.js';

const $ = id => document.getElementById(id);
const initial = name => (name || '?').slice(0, 1).toUpperCase();
const clsName = c => (HERO_CLASSES[c] && HERO_CLASSES[c].name) || c || 'Hero';

// ---- kill feed (top-right, fades out) ----
export function renderKillFeed(){
  const el = $('killfeed'); if (!el) return;
  const feed = S.state.killFeed || [];
  const col = o => o === 0 ? '#7fb4ff' : '#ff8a6a';   // team A blue / team B red (matches scoreboard)
  el.innerHTML = '';
  for (const k of feed.slice(0, 5)){
    const row = document.createElement('div'); row.className = 'kf';
    row.style.opacity = Math.max(0.12, 1 - k.t / 7);
    row.innerHTML = `<b style="color:${col(k.ko)}">${k.killer || '⚔'}</b><span class="sk">🗡</span><span class="vt" style="color:${col(k.vo)}">${k.victim}</span>`;
    el.appendChild(row);
  }
}

// ---- allied team-HP panel (top-centre) ----
export function renderTeamHP(){
  const el = $('teamhp'); if (!el) return;
  if (S.state.mode !== 'moba' || S.state.status !== 'play'){ if (el.childElementCount) el.innerHTML = ''; return; }
  const mo = S.state.myOwner != null ? S.state.myOwner : 0;
  el.innerHTML = '';
  for (const e of S.entities){
    if (!e.isHero || !e.alive || e.owner !== mo) continue;
    const d = document.createElement('div'); d.className = 'th' + (e._isMine ? ' me' : '');
    const hp = Math.max(0, e.hp / e.maxHp) * 100, mp = e.maxMana ? Math.max(0, e.mana / e.maxMana) * 100 : 0;
    d.innerHTML = `<div class="nm"><span>${initial(S.heroName(e))}</span><span class="lv">${e.level || 1}</span></div>`
      + `<div class="hb"><i style="width:${hp}%"></i></div><div class="mb"><i style="width:${mp}%"></i></div>`;
    el.appendChild(d);
  }
  for (const r of S.state.respawns){
    if (r.owner !== mo || !r.snap) continue;
    const d = document.createElement('div'); d.className = 'th dead' + (r.snap._isMine ? ' me' : '');
    d.innerHTML = `<div class="nm"><span>${initial(clsName(r.snap.heroClass))}</span><span class="lv">${Math.ceil(r.t)}s</span></div>`
      + `<div class="hb"><i style="width:0%"></i></div><div class="mb"><i style="width:0%"></i></div>`;
    el.appendChild(d);
  }
}

// ---- player hero portrait HUD (desktop bottom-left) ----
const CLS_ICON = { warden: '🛡', archon: '🔮', nightshade: '🏹' };
export function renderHeroHUD(){
  const el = $('herohud'); if (!el) return;
  if (document.body.classList.contains('touch')){ el.style.display = 'none'; return; }   // mobile uses the team panel
  const h = S.playerHero();
  if (!h || S.state.mode !== 'moba' || S.state.status !== 'play'){ el.style.display = 'none'; return; }
  el.style.display = 'flex';
  const hp = Math.max(0, h.hp / h.maxHp) * 100, mp = h.maxMana ? Math.max(0, h.mana / h.maxMana) * 100 : 0;
  const xp = h.xpNext ? Math.max(0, Math.min(1, h.xp / h.xpNext)) * 100 : 0;
  const gold = Math.floor(S.state.res[h.owner] ? S.state.res[h.owner].gold : 0);
  el.innerHTML = `<div class="pf">${CLS_ICON[h.heroClass] || '★'}<span class="lv">${h.level || 1}</span></div>`
    + `<div class="col"><div class="nm">${S.heroName(h)}<span class="kda">${h.kills || 0}/${h.deaths || 0}/${h.assists || 0}</span></div>`
    + `<div class="bar hpb"><i style="width:${hp}%"></i></div><div class="bar mpb"><i style="width:${mp}%"></i></div>`
    + `<div class="bar xpb"><i style="width:${xp}%"></i></div></div><div class="gold">⛁ ${gold}</div>`;
}

// ---- low-HP danger vignette (both platforms) ----
export function updateVignette(){
  const el = $('vignette'); if (!el) return;
  const h = S.playerHero();
  const frac = h && h.alive ? h.hp / h.maxHp : 1;
  const danger = h && S.state.status === 'play' && frac < 0.32;
  el.classList.toggle('on', !!danger);
  el.style.opacity = danger ? String(Math.min(1, (0.32 - frac) / 0.32 + 0.3)) : '0';
}

// ---- scoreboard overlay (toggle) ----
let sbOpen = false;
export function isScoreboardOpen(){ return sbOpen; }
export function toggleScoreboard(force){
  sbOpen = force != null ? !!force : !sbOpen;
  const el = $('scoreboard'); if (el) el.classList.toggle('show', sbOpen);
  if (sbOpen) renderScoreboard();
}
export function renderScoreboard(){
  if (!sbOpen) return;
  const body = $('sb-body'); if (!body) return;
  const rows = S.scoreboard();
  const side = o => rows.filter(r => r.owner === o);
  const kills = list => list.reduce((s, r) => s + r.k, 0);
  const fmtNet = g => g >= 1000 ? (g / 1000).toFixed(1) + 'k' : String(g | 0);
  const itemCells = r => (r.items || []).slice(0, 6).map(k => { const it = ITEMS[k]; if (!it) return '';
      return `<span class="bi" title="${it.name}" style="background-image:url(&quot;${itemIconURL(k, it)}&quot;)"></span>`; }).join('') || '<span class="bi-x">—</span>';
  const table = (list, team) => `<table class="team${team}"><thead><tr><th class="nm" style="text-align:left">Hero</th><th>Lv</th><th>K/D/A</th><th>Net</th><th class="it" style="text-align:left">Items</th></tr></thead><tbody>`
    + list.map(r => `<tr class="${r.mine ? 'me' : ''}"><td class="nm">${r.name}${r.alive ? '' : ` · ☠${r.respawn || 0}s`}</td><td>${r.level}</td><td>${r.k}/${r.d}/${r.a}</td><td class="net">${fmtNet(r.worth || 0)}</td><td class="it">${itemCells(r)}</td></tr>`).join('')
    + `</tbody></table>`;
  const A = side(0), B = side(1);
  body.innerHTML = `<div style="display:flex;gap:18px"><div style="flex:1"><div style="color:#7fb4ff;font-weight:800;margin-bottom:5px">TEAM A · ${kills(A)} kills</div>${table(A, 'A')}</div>`
    + `<div style="flex:1"><div style="color:#ff8a6a;font-weight:800;margin-bottom:5px">TEAM B · ${kills(B)} kills</div>${table(B, 'B')}</div></div>`;
}

let _wired = false;
export function initHudx(){
  if (_wired) return; _wired = true;
  const c = $('sb-close'); if (c) c.onclick = () => toggleScoreboard(false);
  const sc = $('scoreboard'); if (sc) sc.onclick = e => { if (e.target === sc) toggleScoreboard(false); };   // tap backdrop to close
}
