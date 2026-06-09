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
  return p;
}

export function resetProfile(){ try { localStorage.removeItem(KEY); } catch (e) {} }
