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
  if (muted){ stopAmbient(); stopMusic(); } else { startAmbient(); startMusic(); } return muted; }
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

// ---- adaptive procedural MUSIC: chord progression + arpeggio, with a battle-intensity layer ----
// Am – F – C – G : a warm minor-modal loop (all consonant, "epic fantasy" safe). A look-ahead
// scheduler arpeggiates the chord (calm) and layers a soft kick + denser plucks as intensity rises.
const CHORDS = [
  [220.00, 261.63, 329.63],   // Am : A3 C4 E4
  [174.61, 220.00, 261.63],   // F  : F3 A3 C4
  [261.63, 329.63, 392.00],   // C  : C4 E4 G4
  [196.00, 246.94, 293.66],   // G  : G3 B3 D4
];
let music = null;
function mPluck(freq, t, gain, type='triangle'){
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t+0.014); g.gain.exponentialRampToValueAtTime(0.0001, t+0.85);
  o.connect(g).connect(music.bus); o.start(t); o.stop(t+0.9);
}
function mPad(freqs, t, dur, gain){
  for (const f of freqs){ const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine'; o.frequency.value = f*0.5;                                  // pad one octave below the arp
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t+0.5);
    g.gain.setValueAtTime(gain, t+dur-0.5); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g).connect(music.bus); o.start(t); o.stop(t+dur+0.05); }
}
function mKick(t, gain){
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(45, t+0.12);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t+0.18);
  o.connect(g).connect(music.bus); o.start(t); o.stop(t+0.2);
}
export function startMusic(){
  if (muted) return; startAudio(); if (!AC || music) return;
  const bus = AC.createGain(); bus.gain.setValueAtTime(0.0001, AC.currentTime);
  bus.gain.linearRampToValueAtTime(0.55, AC.currentTime+5); bus.connect(dest());   // slow fade-in
  music = { bus, beat:0, bar:0, next: AC.currentTime+0.15, bpm:76, intensity:0, target:0 };
  music.timer = setInterval(schedMusic, 30);
}
function schedMusic(){
  if (!AC || !music) return;
  const spb = 60/music.bpm;                                                        // seconds per beat
  music.intensity += (music.target - music.intensity) * 0.04;                      // smooth ramp toward battle/calm
  let guard = 0;
  while (music.next < AC.currentTime + 0.25 && guard++ < 16){
    const t = music.next, beat = music.beat % 4, chord = CHORDS[music.bar % CHORDS.length], I = music.intensity;
    if (beat === 0) mPad(chord, t, spb*4, 0.05 + I*0.03);                          // sustained chord pad each bar
    mPluck(chord[music.beat % chord.length]*2, t, 0.045 + I*0.03);                 // arpeggio melody (octave up)
    if (I > 0.3 && beat % 2 === 1) mPluck(chord[(music.beat+2) % chord.length]*2, t + spb*0.5, 0.03 + I*0.02);   // off-beat fill when intense
    if (I > 0.22){ mKick(t, 0.13*I); if (I > 0.55 && beat % 2 === 0) mKick(t + spb*0.5, 0.07*I); }               // battle percussion
    music.beat++; if (music.beat % 4 === 0) music.bar++;
    music.next += spb;
  }
}
export function setMusicIntensity(x){ if (music) music.target = Math.max(0, Math.min(1, x)); }
export function stopMusic(){ if (!music || !AC) return; try { music.bus.gain.linearRampToValueAtTime(0.0001, AC.currentTime+1); clearInterval(music.timer); } catch(e){} music = null; }
