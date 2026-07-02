// account.js — lightweight register/login. Local-first (offline): users live in localStorage, no email
// confirmation while registration is open. When ONLINE, auth is delegated to the server via net.js.
// NOTE: local passwords are stored for the offline demo only (not hashed) — real auth happens server-side.
const USERS = 'so-users', SESSION = 'so-session';
const load = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };
const save = (k,v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };

const users = () => load(USERS) || {};
export const currentUser = () => load(SESSION);
export const isLoggedIn = () => !!currentUser();

const validEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

export function register(email, pass, name){
  email = (email||'').trim().toLowerCase();
  if (!validEmail(email)) return { error:'Enter a valid email' };
  if ((pass||'').length < 4) return { error:'Password needs at least 4 characters' };
  const all = users(); if (all[email]) return { error:'This email is already registered' };
  const user = { email, name:(name||email.split('@')[0]).slice(0,16) || 'Player', pass };
  all[email] = user; save(USERS, all);
  save(SESSION, { email, name:user.name });
  return { user:{ email, name:user.name } };
}
export function login(email, pass){
  email = (email||'').trim().toLowerCase();
  const u = users()[email];
  if (!u || u.pass !== pass) return { error:'Wrong email or password' };
  save(SESSION, { email, name:u.name });
  return { user:{ email, name:u.name } };
}
export function setSession(user){ if (user && user.email!==undefined) save(SESSION, { email:user.email||'', name:user.name||'Player' }); }
// stored credentials for the logged-in user (used to re-establish a server session when going online)
export function credentials(){ const s = load(SESSION); const u = s && users()[s.email]; return u ? { email:u.email, pass:u.pass, name:u.name } : (s ? { email:s.email||'', pass:'', name:s.name } : null); }
export function logout(){ try { localStorage.removeItem(SESSION); } catch(e){} }
// rename the current player (chosen on the nickname screen). Updates the live session and,
// if this email is a registered local user, its stored record too. No-op when logged out.
export function rename(name){
  name = (name||'').trim().slice(0,16); if (!name) return;
  const s = load(SESSION); if (!s) return;
  s.name = name; save(SESSION, s);
  const all = users(); if (s.email && all[s.email]){ all[s.email].name = name; save(USERS, all); }
}
