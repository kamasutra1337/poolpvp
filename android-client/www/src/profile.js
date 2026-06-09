// profile.js — lightweight persistent player profile (localStorage). Cross-mode lifetime stats
// (games, wins, total kills). Survives reloads; cheap to read/write. No network, purely local.
const KEY = 'so_profile';
const DEF = { games: 0, wins: 0, kills: 0 };

export function getProfile(){
  try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { return Object.assign({}, DEF); }
}

// record one finished match. { won:bool, kills:number }
export function recordMatch({ won, kills } = {}){
  const p = getProfile();
  p.games += 1;
  if (won) p.wins += 1;
  p.kills += Math.max(0, Math.round(kills || 0));
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {}
  evalAchievements();   // unlock any milestone badges this result crossed (sets lastUnlock)
  return p;
}

export function resetProfile(){ try { localStorage.removeItem(KEY); } catch (e) {} }

// ---- achievements: milestone badges unlocked from lifetime profile + TD best wave ----
const A_KEY = 'so_achv';
const tdBestStored = () => { try { return parseInt(localStorage.getItem('so_td_best')) || 0; } catch (e) { return 0; } };
export const ACHIEVEMENTS = [
  { id:'firstwin', icon:'🥇', name:'First Victory',   test: s => s.wins  >= 1 },
  { id:'games10',  icon:'🎮', name:'Getting Started',  test: s => s.games >= 10 },
  { id:'wins10',   icon:'👑', name:'Champion',         test: s => s.wins  >= 10 },
  { id:'kills500', icon:'⚔',  name:'Slayer',           test: s => s.kills >= 500 },
  { id:'td25',     icon:'🏰', name:'Tower Lord',       test: s => s.tdBest >= 25 },
  { id:'td100',    icon:'🛡', name:'Unbreakable',      test: s => s.tdBest >= 100 },
];
const getAchvSet = () => { try { return new Set(JSON.parse(localStorage.getItem(A_KEY) || '[]')); } catch (e) { return new Set(); } };
export function getAchievements(){ return getAchvSet(); }
export let lastUnlock = [];   // achievement ids newly unlocked by the most recent recordMatch (live binding)
export function resetAchievements(){ try { localStorage.removeItem(A_KEY); } catch (e) {} lastUnlock = []; }
// evaluate against current profile + TD best; persist + remember what just unlocked
function evalAchievements(){
  const s = Object.assign({}, getProfile(), { tdBest: tdBestStored() });
  const have = getAchvSet(); lastUnlock = [];
  for (const a of ACHIEVEMENTS) if (!have.has(a.id) && a.test(s)){ have.add(a.id); lastUnlock.push(a.id); }
  if (lastUnlock.length){ try { localStorage.setItem(A_KEY, JSON.stringify([...have])); } catch (e) {} }
  return lastUnlock;
}
