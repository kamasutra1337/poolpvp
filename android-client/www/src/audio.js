// audio.js — tiny procedural Web Audio SFX. No assets; started on first user gesture.
let AC = null, master = null;
let muted = false; try { muted = localStorage.getItem('so_muted')==='1'; } catch(e){}
let vol = 0.8;   // master volume 0..1 (persisted) — every sound routes through a master GainNode
try { const v = parseFloat(localStorage.getItem('so_vol')); if (!isNaN(v)) vol = Math.max(0, Math.min(1, v)); } catch(e){}
export const isMuted = () => muted;
export const getVolume = () => vol;
export function setVolume(v){ vol = Math.max(0, Math.min(1, v)); try { localStorage.setItem('so_vol', String(vol)); } catch(e){}
  if (master) master.gain.value = vol; return vol; }
export function toggleMute(){ muted = !muted; try { localStorage.setItem('so_muted', muted?'1':'0'); } catch(e){}
  if (muted) stopAmbient(); else startAmbient(); return muted; }
const dest = () => master || (AC && AC.destination);   // route through master gain when available
export function startAudio(){ if (!AC){ try { AC = new (window.AudioContext||window.webkitAudioContext)(); } catch(e){} }
  if (AC && !master){ master = AC.createGain(); master.gain.value = vol; master.connect(AC.destination); }
  if (AC && AC.state==='suspended') AC.resume(); }

function tone(freq, dur, type='sine', gain=0.12, slideTo=null, at=0){
  if (!AC) return;
  const t = AC.currentTime + at;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t+dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  o.connect(g).connect(dest()); o.start(t); o.stop(t+dur);
}
function noise(dur, gain=0.18){
  if (!AC) return;
  const n = Math.floor(AC.sampleRate*dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i=0;i<n;i++) d[i] = (Math.random()*2-1)*Math.pow(1-i/n, 2);
  const src = AC.createBufferSource(); src.buffer = buf;
  const g = AC.createGain(); g.gain.value = gain;
  src.connect(g).connect(dest()); src.start();
}

const last = {};
export function sfx(name, v){
  if (!AC || muted) return;
  // throttle spammy sfx
  const now = AC.currentTime; if (last[name] && now-last[name] < 0.045) return; last[name]=now;
  switch(name){
    case 'click': tone(520, 0.06, 'triangle', 0.08); break;
    case 'build': tone(300, 0.12, 'square', 0.08, 420); break;
    case 'done':  tone(440, 0.14, 'sine', 0.1, 660); break;
    case 'coin':  tone(880, 0.07, 'triangle', 0.06, 1200); break;
    case 'hit':   noise(0.06, 0.12); tone(180, 0.06, 'square', 0.05); break;
    case 'bow':   tone(700, 0.08, 'sine', 0.05, 380); break;
    case 'zap':   tone(900, 0.12, 'sawtooth', 0.06, 300); break;
    case 'thock': tone(140, 0.12, 'square', 0.09, 80); break;
    case 'boom':  noise(0.25, 0.22); tone(90, 0.25, 'sine', 0.12, 45); break;
    case 'die':   tone(220, 0.18, 'sawtooth', 0.07, 90); break;
    case 'level': tone(523, 0.1, 'triangle', 0.09, 784); tone(784, 0.18, 'sine', 0.07, 1046); break;   // rising level-up chime
    case 'kill':  tone(330, 0.1, 'square', 0.08, 160); noise(0.08, 0.1); break;
    case 'victory': [523,659,784,1046].forEach((f,i)=>tone(f, 0.5, 'triangle', 0.10, null, i*0.15)); tone(784, 0.9, 'sine', 0.05, 1568, 0.6); break;   // rising major fanfare
    case 'defeat':  [392,311,262,196].forEach((f,i)=>tone(f, 0.6, 'sawtooth', 0.07, null, i*0.20)); break;                                            // descending minor knell
    case 'multikill': { const steps = 3 + (v||0);                                                                 // escalating stab — longer & higher per streak tier
      for (let i=0;i<steps;i++) tone(440*Math.pow(1.18,i), 0.18, 'square', 0.09, null, i*0.085);
      if ((v||0)>=3) tone(1180, 0.55, 'sawtooth', 0.06, 2360, steps*0.085); break; }                              // rampage flourish
    case 'firstblood': noise(0.12, 0.16); tone(160, 0.32, 'sawtooth', 0.10, 540); tone(1046, 0.5, 'sine', 0.05, 1568, 0.12); break;   // dramatic stab + high ring
    case 'streak': { const n = 2 + Math.min(5, (v||0)); for (let i=0;i<n;i++) tone(392*Math.pow(1.16,i), 0.16, 'triangle', 0.085, null, i*0.07); break; }   // rising fanfare, taller per tier
    case 'buy': tone(784, 0.07, 'triangle', 0.08, 1046); tone(1046, 0.12, 'sine', 0.06, 1318, 0.06); break;       // two-note purchase chime (distinct from coin pickup)
  }
}

// ---- ambient drone: a soft evolving pad under the match (subtle, atmospheric) ----
let amb = null;
export function startAmbient(){
  if (muted) return;
  startAudio(); if (!AC || amb) return;
  const t = AC.currentTime;
  const out = AC.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(0.05, t+3); out.connect(dest());
  const lp = AC.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=440; lp.Q.value=3.5; lp.connect(out);
  const freqs = [55, 82.4, 110, 164.8];   // A1 / E2 / A2 / E3 drone
  const oscs = freqs.map((f,i)=>{ const o=AC.createOscillator(); o.type = i%2 ? 'sine' : 'triangle'; o.frequency.value = f*(1+(i-1.5)*0.004);
    const g=AC.createGain(); g.gain.value = 0.5/freqs.length; o.connect(g).connect(lp); o.start(t); return o; });
  const lfo = AC.createOscillator(); lfo.frequency.value = 0.05; const lg = AC.createGain(); lg.gain.value = 200; lfo.connect(lg).connect(lp.frequency); lfo.start(t);
  amb = { out, oscs, lfo };
}
export function stopAmbient(){ if (!amb || !AC) return; try { amb.out.gain.linearRampToValueAtTime(0.0001, AC.currentTime+1.2); } catch(e){} amb = null; }
