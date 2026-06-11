// icons.js — hand-drawn SVG emblem art for every hero ability & super-ability.
// Each skill renders as a framed illustration (radial-glow disc + rune ring + a motif drawing),
// not just a glyph. skillIconURL(id, color) → a data: URI usable as <img src> or background-image.

// --- which motif each ability id draws (ultimates carry their own `art` field in data.js) ---
const MOTIF = {
  enslave:'vines', mindspike:'shadowblades', dominion:'storm',
  warstrike:'sword', rally:'heal', bulwark:'shield',
  chainbolt:'lightning', frostnova:'frost', glacialrift:'frost', soulsiphon:'shadowblades', tempest:'storm',
  volley:'arrows', ensnare:'vines', shadowstorm:'shadowblades',
  harpoon:'hook', bloodthirst:'fang', quakeslam:'quake', rend:'fang',
  bladedash:'daggers', moonward:'moonshield', bladestorm:'whirlblades',
  waterbolt:'drop', tidalsurge:'wave', tsunami:'wave',
  fireball:'fire', cinderchain:'firechain', inferno:'firestorm',
  gustlance:'wind', airburst:'windburst', cyclone:'tornado',
  boltspray:'crossbow', shadowstep:'blink', hailofbolts:'boltrain',
  bola:'bola', callwolves:'wolf', stampede:'boar',
  piercingshot:'arrow', entangle:'vines', arrowstorm:'arrows',
  // ultimate motifs (also addressable directly via the `art` field)
  leap:'leap', heal:'heal', sprint:'sprint', stun:'quake', blink:'blink',
  berserk:'fang', meteor:'meteor', frost:'frost',
  // newer role-hero kits (guardian/seraph/reaper/gunner/bruiser/sorceress/beastmaster/juggernaut/oracle)
  chargeslam:'charge', aegisguard:'aegis', seismicwave:'shockwave',
  mendlight:'heal', blessward:'blessing', radiantnova:'radiance',
  shadowblink:'blink', reaversweep:'scythe', deathmark:'deathmark',
  quickdraw:'gun', piercerounds:'bullet', scattershot:'scatter',
  flyingknee:'fist', warcry:'roar', crushblow:'crush',
  arcaneburst:'arcaneburst', phaseblink:'blink', starfall:'starfall',
  summonbeasts:'wolf', packfury:'claw', wildstampede:'boar',
  warleap:'leap', bladewhirl:'whirlblades', avatar:'aura',
  hexbolt:'hex', wardveil:'eye', oblivion:'void',
};

// lighten/darken a #rrggbb hex by amount (-1..1)
function shade(hex, amt){
  const c = hex.replace('#',''); const n = parseInt(c.length===3 ? c.split('').map(x=>x+x).join('') : c, 16);
  let r=(n>>16)&255, g=(n>>8)&255, b=n&255;
  const f = amt<0 ? 0 : 255, t = Math.abs(amt);
  r=Math.round(r+(f-r)*t); g=Math.round(g+(f-g)*t); b=Math.round(b+(f-b)*t);
  return '#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
}

// motif foreground paths (drawn on a 64×64 canvas, centred ~32,32). `c` = accent, `lo`/`hi` = shades.
function motifSVG(motif, c, lo, hi){
  const stroke = `stroke="${hi}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  const fillC = `fill="${c}"`;
  switch (motif){
    case 'attack': return `
      <g stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 16 L44 44" stroke="${hi}" stroke-width="5"/>
        <path d="M48 16 L20 44" stroke="${hi}" stroke-width="5"/>
        <path d="M16 16 L24 18 L18 24 Z" fill="${c}"/>
        <path d="M48 16 L40 18 L46 24 Z" fill="${c}"/>
        <path d="M14 46 L22 46 M14 46 L14 38" stroke="${lo}" stroke-width="3"/>
        <path d="M50 46 L42 46 M50 46 L50 38" stroke="${lo}" stroke-width="3"/></g>`;
    case 'sword': return `
      <path d="M32 10 L37 15 L24 46 L20 50 L19 42 L29 13 Z" fill="${hi}" stroke="${lo}" stroke-width="1.2"/>
      <path d="M38 44 L52 50 M44 41 L48 53" ${stroke}/>
      <rect x="33" y="44" width="14" height="4" rx="2" transform="rotate(35 40 46)" fill="${c}"/>
      <circle cx="50" cy="52" r="3" fill="${hi}"/>`;
    case 'daggers': return `
      <g stroke="${lo}" stroke-width="1">
        <path d="M22 12 L26 16 L20 40 L17 43 L16 37 Z" fill="${hi}"/>
        <path d="M42 12 L46 16 L40 40 L37 43 L36 37 Z" fill="${hi}" transform="scale(-1,1) translate(-64,0)"/>
      </g>
      <path d="M14 42 L24 46 M50 42 L40 46" ${stroke}/>`;
    case 'whirlblades': return `
      <g ${stroke}><circle cx="32" cy="32" r="16"/>
        <path d="M32 16 q12 4 14 16"/><path d="M48 32 q-4 12 -16 14"/>
        <path d="M32 48 q-12 -4 -14 -16"/><path d="M16 32 q4 -12 16 -14"/></g>
      <path d="M32 24 L36 32 L32 40 L28 32 Z" fill="${c}"/>`;
    case 'shield': return `
      <path d="M32 11 L50 18 V33 C50 44 42 51 32 54 C22 51 14 44 14 33 V18 Z" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <path d="M32 11 L50 18 V33 C50 44 42 51 32 54 Z" fill="${lo}" opacity="0.45"/>
      <path d="M32 20 L32 46 M22 28 H42" ${stroke}/>`;
    case 'moonshield': return `
      <path d="M32 11 L50 18 V33 C50 44 42 51 32 54 C22 51 14 44 14 33 V18 Z" fill="${lo}" stroke="${hi}" stroke-width="2"/>
      <path d="M37 22 a11 11 0 1 0 0 20 a8 8 0 1 1 0 -20 Z" fill="${hi}"/>`;
    case 'heal': return `
      <circle cx="32" cy="32" r="17" fill="none" stroke="${hi}" stroke-width="2" opacity="0.5"/>
      <path d="M27 18 H37 V27 H46 V37 H37 V46 H27 V37 H18 V27 H27 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>`;
    case 'lightning': return `
      <path d="M36 10 L20 35 H31 L27 54 L46 27 H34 Z" fill="${hi}" stroke="${lo}" stroke-width="1.2"/>`;
    case 'storm': return `
      <path d="M22 16 a10 9 0 1 0 4 18 H44 a8 8 0 0 0 1 -16 a11 10 0 0 0 -23 -2 Z" fill="${lo}"/>
      <path d="M34 34 L26 46 H32 L28 56 L42 40 H35 Z" fill="${hi}"/>`;
    case 'boltrain': return `
      ${[14,26,38,50].map((x,i)=>`<path d="M${x} ${12+(i%2)*3} L${x-5} ${30} H${x} L${x-4} ${50}" stroke="${hi}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`).join('')}`;
    case 'frost': return `
      <g ${stroke}>${[0,60,120,180,240,300].map(a=>{const r=a*Math.PI/180,x=32+Math.sin(r)*20,y=32-Math.cos(r)*20;return `<path d="M32 32 L${x.toFixed(1)} ${y.toFixed(1)}"/><path d="M${(32+Math.sin(r)*12).toFixed(1)} ${(32-Math.cos(r)*12).toFixed(1)} l${(Math.sin(r+0.9)*6).toFixed(1)} ${(-Math.cos(r+0.9)*6).toFixed(1)} M${(32+Math.sin(r)*12).toFixed(1)} ${(32-Math.cos(r)*12).toFixed(1)} l${(Math.sin(r-0.9)*6).toFixed(1)} ${(-Math.cos(r-0.9)*6).toFixed(1)}"/>`;}).join('')}</g>`;
    case 'fire': return `
      <path d="M32 12 C40 22 44 28 40 38 C46 34 45 28 44 26 C50 34 49 46 38 51 C42 46 40 42 36 42 C40 48 32 52 28 47 C32 45 30 40 28 39 C26 46 20 44 22 37 C24 40 27 39 27 36 C24 38 22 34 26 30 C27 34 30 33 30 30 C28 24 32 18 32 12 Z" fill="${c}"/>
      <path d="M32 24 C36 30 36 36 32 44 C28 38 28 32 32 24 Z" fill="${hi}"/>`;
    case 'firestorm': return `
      <path d="M22 18 a10 9 0 1 0 4 18 H44 a8 8 0 0 0 1 -16 a11 10 0 0 0 -23 -2 Z" fill="${lo}"/>
      <path d="M30 30 C34 36 34 42 30 50 C26 44 26 38 30 30 Z" fill="${hi}"/>
      <path d="M40 34 C43 38 43 43 40 49 C37 44 37 39 40 34 Z" fill="${c}"/>`;
    case 'firechain': return `
      <path d="M16 40 C20 30 26 36 30 28 C34 20 42 26 46 18" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="1 6"/>
      <path d="M44 14 C48 20 48 25 45 30 C42 25 42 20 44 14 Z" fill="${c}"/>`;
    case 'drop': return `
      <path d="M32 12 C40 26 46 33 46 41 a14 14 0 0 1 -28 0 C18 33 24 26 32 12 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M27 38 a6 9 0 0 0 5 9" stroke="${hi}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case 'wave': return `
      <path d="M12 40 C18 26 30 24 36 34 C40 40 46 38 48 32 C50 42 44 50 34 49 C22 48 18 40 12 40 Z" fill="${c}"/>
      <path d="M12 46 q8 -6 16 0 t16 0" stroke="${hi}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M38 30 a8 8 0 0 1 8 -4" stroke="${hi}" stroke-width="2" fill="none"/>`;
    case 'wind': case 'windburst': return `
      <g stroke="${hi}" stroke-width="2.6" fill="none" stroke-linecap="round">
        <path d="M14 24 H40 a5 5 0 1 0 -5 -5"/>
        <path d="M16 34 H46 a5 5 0 1 1 -5 5"/>
        <path d="M14 44 H34 a4 4 0 1 0 -4 -4"/></g>`;
    case 'tornado': return `
      <g stroke="${hi}" stroke-width="2.4" fill="none" stroke-linecap="round">
        <path d="M16 16 H48"/><path d="M19 23 H45"/><path d="M22 30 H42"/>
        <path d="M25 37 H39"/><path d="M28 44 H36"/><path d="M30 51 H34"/></g>`;
    case 'arrow': return `
      <path d="M14 50 L50 14" stroke="${hi}" stroke-width="3" stroke-linecap="round"/>
      <path d="M50 14 L40 16 L48 24 Z" fill="${c}"/>
      <path d="M14 50 L20 48 M14 50 L16 44" stroke="${hi}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'arrows': return `
      <g stroke="${hi}" stroke-width="2.4" stroke-linecap="round" fill="none">
        <path d="M16 52 L40 18"/><path d="M26 54 L48 22"/><path d="M12 42 L34 12"/></g>
      ${[[40,18],[48,22],[34,12]].map(([x,y])=>`<path d="M${x} ${y} l-7 1 l5 6 Z" fill="${c}"/>`).join('')}`;
    case 'crossbow': return `
      <path d="M14 26 Q32 18 50 26" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M14 26 L50 26" stroke="${lo}" stroke-width="1.5"/>
      <rect x="30" y="24" width="5" height="26" rx="2" fill="${c}"/>
      <path d="M32 24 L32 12" stroke="${hi}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M32 12 l-3 4 l6 0 Z" fill="${hi}"/>`;
    case 'hook': return `
      <path d="M40 12 L40 34 a10 10 0 1 1 -16 8" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M24 42 l-6 -3 l1 7 Z" fill="${c}"/>
      <path d="M34 12 H46 M40 12 V18" stroke="${hi}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M16 18 L40 30" stroke="${lo}" stroke-width="2" stroke-dasharray="2 4"/>`;
    case 'fang': return `
      <path d="M20 16 C24 30 26 40 26 50 C30 42 30 30 30 16 Z" fill="${hi}"/>
      <path d="M44 16 C40 30 38 40 38 50 C34 42 34 30 34 16 Z" fill="${hi}"/>
      <path d="M18 16 H46" stroke="${c}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="32" cy="40" r="3" fill="${c}"/>`;
    case 'quake': return `
      <path d="M10 40 H22 L26 30 L31 46 L37 22 L42 40 H54" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 50 L24 42 M40 42 L48 50 M28 52 L32 46 L36 52" stroke="${c}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
    case 'meteor': return `
      <circle cx="38" cy="26" r="11" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <circle cx="35" cy="23" r="3" fill="${lo}" opacity="0.6"/><circle cx="41" cy="29" r="2" fill="${lo}" opacity="0.6"/>
      <path d="M12 52 L30 34 M16 54 L34 40 M22 56 L40 44" stroke="${hi}" stroke-width="2.6" stroke-linecap="round"/>`;
    case 'vines': return `
      <path d="M32 54 C26 44 38 40 30 30 C24 22 38 18 32 10" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M30 30 q-10 -3 -12 -12 q9 0 12 8" fill="${c}"/>
      <path d="M30 42 q10 -2 13 -11 q-9 0 -13 7" fill="${c}"/>`;
    case 'bola': return `
      <circle cx="20" cy="44" r="6" fill="${c}"/><circle cx="44" cy="44" r="6" fill="${c}"/><circle cx="32" cy="16" r="6" fill="${c}"/>
      <path d="M32 16 L20 44 M32 16 L44 44 M20 44 L44 44" stroke="${hi}" stroke-width="2" fill="none"/>`;
    case 'wolf': return `
      <path d="M16 22 L22 14 L26 24 L38 24 L42 14 L48 22 L46 38 C46 46 38 50 32 50 C26 50 18 46 18 38 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M26 32 h4 M34 32 h4" stroke="${hi}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M30 40 L32 44 L34 40 Z" fill="${hi}"/>`;
    case 'boar': return `
      <ellipse cx="32" cy="36" rx="18" ry="12" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M16 34 q-6 0 -8 6 M48 34 q6 0 8 6" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="24" cy="32" r="2.4" fill="${hi}"/><circle cx="40" cy="32" r="2.4" fill="${hi}"/>
      <path d="M28 42 h8" stroke="${hi}" stroke-width="2" stroke-linecap="round"/>`;
    case 'shadowblades': return `
      <g fill="${hi}" stroke="${lo}" stroke-width="0.8">
        <path d="M20 14 L24 18 L18 40 L15 42 Z"/><path d="M32 12 L36 16 L32 42 L29 44 Z"/><path d="M44 14 L48 18 L42 40 L39 42 Z"/></g>
      <circle cx="32" cy="48" r="9" fill="${c}" opacity="0.4"/>`;
    case 'leap': return `
      <path d="M14 50 Q32 8 50 50" stroke="${hi}" stroke-width="2.6" fill="none" stroke-dasharray="2 5"/>
      <circle cx="14" cy="50" r="4" fill="${lo}"/>
      <path d="M50 46 l-3 8 l8 -2 Z" fill="${c}"/>
      <circle cx="32" cy="18" r="5" fill="${c}" stroke="${hi}" stroke-width="1.5"/>`;
    case 'sprint': return `
      <g stroke="${hi}" stroke-width="3" stroke-linecap="round" fill="none">
        <path d="M40 16 L24 32 L34 36 L20 50"/></g>
      <path d="M12 24 H26 M10 34 H22 M14 44 H24" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'blink': return `
      <path d="M40 12 L18 36 H30 L24 52 L46 28 H34 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <g stroke="${hi}" stroke-width="2" stroke-linecap="round"><path d="M50 18 l5 -3 M52 30 l6 1 M48 44 l5 4"/></g>`;
    case 'charge': return `
      <path d="M26 14 L44 20 V32 C44 42 37 48 30 50 C25 47 20 42 20 33 V20 Z" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <path d="M30 22 L30 44 M22 30 H38" ${stroke}/>
      <g stroke="${hi}" stroke-width="2.6" stroke-linecap="round"><path d="M6 22 H16 M3 32 H14 M6 42 H16"/></g>`;
    case 'aegis': return `
      <path d="M32 14 L46 19 V31 C46 41 40 47 32 50 C24 47 18 41 18 31 V19 Z" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <path d="M18 22 q-9 1 -12 7 q7 -1 11 2 Z M46 22 q9 1 12 7 q-7 -1 -11 2 Z" fill="${hi}" opacity="0.85"/>
      <path d="M32 22 l4 9 h-8 Z" fill="${hi}"/>`;
    case 'shockwave': return `
      <g stroke="${hi}" stroke-width="2.6" fill="none" stroke-linecap="round">
        <path d="M14 28 a20 20 0 0 1 36 0"/><path d="M20 34 a13 13 0 0 1 24 0"/></g>
      <path d="M22 42 L29 34 L33 46 L38 36 L43 48" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'blessing': return `
      <circle cx="32" cy="30" r="11" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <path d="M32 23 V37 M26 30 H38" stroke="${hi}" stroke-width="2.6" stroke-linecap="round"/>
      <g stroke="${hi}" stroke-width="2" stroke-linecap="round">${[0,45,90,135,180,225,270,315].map(a=>{const r=a*Math.PI/180;return `<path d="M${(32+Math.cos(r)*15).toFixed(1)} ${(30+Math.sin(r)*15).toFixed(1)} L${(32+Math.cos(r)*21).toFixed(1)} ${(30+Math.sin(r)*21).toFixed(1)}"/>`;}).join('')}</g>`;
    case 'radiance': return `
      <circle cx="32" cy="32" r="9" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <g stroke="${hi}" stroke-width="2.8" stroke-linecap="round">${[0,30,60,90,120,150,180,210,240,270,300,330].map(a=>{const r=a*Math.PI/180;return `<path d="M${(32+Math.cos(r)*13).toFixed(1)} ${(32+Math.sin(r)*13).toFixed(1)} L${(32+Math.cos(r)*22).toFixed(1)} ${(32+Math.sin(r)*22).toFixed(1)}"/>`;}).join('')}</g>`;
    case 'scythe': return `
      <path d="M44 12 C24 14 14 26 16 44" stroke="${lo}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M44 12 C26 12 16 24 16 40 C26 30 36 24 46 24 C46 18 46 14 44 12 Z" fill="${hi}"/>
      <path d="M16 40 L21 54" stroke="${lo}" stroke-width="3" stroke-linecap="round"/>`;
    case 'deathmark': return `
      <path d="M22 26 a10 11 0 0 1 20 0 c0 6 -3 8 -3 12 H25 c0 -4 -3 -6 -3 -12 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <circle cx="28" cy="28" r="2.6" fill="${lo}"/><circle cx="36" cy="28" r="2.6" fill="${lo}"/>
      <path d="M30 37 l2 -3 l2 3" stroke="${lo}" stroke-width="1.6" fill="none"/>
      <g stroke="${hi}" stroke-width="2.4" stroke-linecap="round"><path d="M14 14 H20 M14 14 V20 M50 14 H44 M50 14 V20 M14 50 H20 M14 50 V44 M50 50 H44 M50 50 V44"/></g>`;
    case 'gun': return `
      <path d="M12 26 H42 V34 H30 L26 47 H18 L22 34 H12 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <circle cx="20" cy="30" r="3" fill="${hi}"/>
      <path d="M42 28 H53" stroke="${lo}" stroke-width="3" stroke-linecap="round"/>`;
    case 'bullet': return `
      <path d="M30 24 H46 a8 8 0 0 1 0 16 H30 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M30 24 V40" stroke="${lo}" stroke-width="2"/>
      <g stroke="${hi}" stroke-width="2.6" stroke-linecap="round"><path d="M6 26 H22 M3 32 H18 M6 38 H22"/></g>`;
    case 'scatter': return `
      <circle cx="15" cy="44" r="3.4" fill="${lo}"/>
      <g stroke="${hi}" stroke-width="1.6" opacity="0.7">${[[44,16],[50,28],[52,42],[48,52]].map(([x,y])=>`<path d="M17 42 L${x-3} ${y+1}"/>`).join('')}</g>
      <g fill="${c}">${[[44,16],[50,28],[40,30],[52,42],[38,42],[48,52]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.4"/>`).join('')}</g>`;
    case 'fist': return `
      <path d="M22 30 V24 a3 3 0 0 1 6 0 V22 a3 3 0 0 1 6 0 V24 a3 3 0 0 1 6 0 V26 a3 3 0 0 1 5 2 V40 a10 10 0 0 1 -20 0 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M22 33 H40" stroke="${lo}" stroke-width="1.6"/>
      <g stroke="${hi}" stroke-width="2.4" stroke-linecap="round"><path d="M50 18 l5 -4 M54 30 l6 0 M50 42 l5 4"/></g>`;
    case 'roar': return `
      <path d="M22 22 a11 11 0 1 0 4 20 l-3 6 l9 -3 a11 11 0 0 0 -10 -23 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <circle cx="24" cy="28" r="2.2" fill="${lo}"/>
      <path d="M20 36 q6 4 12 1" stroke="${lo}" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g stroke="${hi}" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M42 24 a10 10 0 0 1 0 16"/><path d="M48 20 a16 16 0 0 1 0 24"/></g>`;
    case 'crush': return `
      <rect x="20" y="12" width="24" height="14" rx="2" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <rect x="29" y="24" width="6" height="20" rx="2" fill="${lo}"/>
      <g stroke="${hi}" stroke-width="2.6" stroke-linecap="round"><path d="M14 50 l6 -6 M32 53 V47 M50 50 l-6 -6 M22 53 l3 -5 M42 53 l-3 -5"/></g>`;
    case 'arcaneburst': return `
      <circle cx="32" cy="32" r="10" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <circle cx="32" cy="32" r="4" fill="${hi}"/>
      <g stroke="${hi}" stroke-width="2.2" stroke-linecap="round" fill="none">${[20,80,150,210,290].map(a=>{const r=a*Math.PI/180;return `<path d="M${(32+Math.cos(r)*14).toFixed(1)} ${(32+Math.sin(r)*14).toFixed(1)} l${(Math.cos(r)*9).toFixed(1)} ${(Math.sin(r)*9).toFixed(1)}"/>`;}).join('')}</g>
      <g fill="${hi}">${[55,120,250,320].map(a=>{const r=a*Math.PI/180,x=32+Math.cos(r)*19,y=32+Math.sin(r)*19;return `<path d="M${x.toFixed(1)} ${(y-3).toFixed(1)} l2.5 3 l-2.5 3 l-2.5 -3 Z"/>`;}).join('')}</g>`;
    case 'starfall': return `
      <g stroke="${hi}" stroke-width="2" stroke-linecap="round">${[[16,10,26,26],[34,8,42,24],[10,28,18,42]].map(([x1,y1,x2,y2])=>`<path d="M${x1} ${y1} L${x2} ${y2}"/>`).join('')}</g>
      <g fill="${c}">${[[28,28],[44,26],[20,44],[40,46]].map(([x,y])=>{const pts=[];for(let i=0;i<5;i++){const a=(i*144-90)*Math.PI/180;pts.push((x+Math.cos(a)*5).toFixed(1)+' '+(y+Math.sin(a)*5).toFixed(1));}return `<path d="M${pts.join(' L')} Z"/>`;}).join('')}</g>`;
    case 'claw': return `
      <g stroke="${hi}" stroke-width="4" stroke-linecap="round" fill="none">
        <path d="M16 14 C22 28 24 40 22 52"/><path d="M30 12 C34 28 34 40 32 54"/><path d="M44 14 C44 28 42 40 38 52"/></g>
      <g stroke="${c}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.8">
        <path d="M18 16 C23 28 24 38 23 48"/><path d="M44 16 C44 28 42 38 39 48"/></g>`;
    case 'aura': return `
      <circle cx="32" cy="20" r="6" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M24 50 C24 38 28 30 32 30 C36 30 40 38 40 50 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <g stroke="${hi}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity="0.9">
        <path d="M14 44 a22 22 0 0 1 0 -24"/><path d="M50 44 a22 22 0 0 0 0 -24"/>
        <path d="M8 46 a30 30 0 0 1 0 -30"/><path d="M56 46 a30 30 0 0 0 0 -30"/></g>`;
    case 'hex': return `
      <g stroke="${hi}" stroke-width="2.2" fill="none">
        <path d="M32 12 L50 42 H14 Z"/><path d="M32 52 L14 22 H50 Z"/></g>
      <circle cx="32" cy="32" r="5" fill="${c}"/>`;
    case 'eye': return `
      <path d="M10 32 Q32 16 54 32 Q32 48 10 32 Z" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <circle cx="32" cy="32" r="7" fill="${lo}"/><circle cx="32" cy="32" r="3.2" fill="${hi}"/>
      <g stroke="${hi}" stroke-width="2" stroke-linecap="round"><path d="M32 12 V6 M14 18 L10 14 M50 18 L54 14"/></g>`;
    case 'void': return `
      <circle cx="32" cy="32" r="8" fill="${lo}"/>
      <g stroke="${hi}" stroke-width="2.4" fill="none">
        <circle cx="32" cy="32" r="13" stroke-dasharray="3 4"/>
        <circle cx="32" cy="32" r="19" stroke-dasharray="2 6" opacity="0.7"/></g>
      <g stroke="${c}" stroke-width="2.4" stroke-linecap="round" fill="none">
        <path d="M32 13 a19 19 0 0 1 13 6"/><path d="M32 51 a19 19 0 0 1 -13 -6"/></g>`;
    // --- item motifs (weapons / armor / trinkets / consumables) ---
    case 'bow': return `
      <path d="M20 10 C40 18 40 46 20 54" stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M20 10 L20 54" stroke="${c}" stroke-width="1.6"/>
      <path d="M14 32 H48" stroke="${lo}" stroke-width="2"/>
      <path d="M48 32 l-8 -3 l0 6 Z" fill="${c}"/>`;
    case 'axe': return `
      <rect x="30" y="12" width="4" height="40" rx="2" fill="${lo}"/>
      <path d="M34 14 C46 14 52 22 50 32 C44 26 38 26 34 28 Z" fill="${c}" stroke="${hi}" stroke-width="1.2"/>
      <path d="M30 14 C18 14 12 22 14 32 C20 26 26 26 30 28 Z" fill="${hi}" stroke="${lo}" stroke-width="1.2"/>`;
    case 'hammer': return `
      <rect x="18" y="14" width="28" height="16" rx="3" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <rect x="20" y="16" width="6" height="12" fill="${lo}" opacity="0.5"/>
      <rect x="30" y="28" width="4" height="24" rx="2" fill="${lo}"/>`;
    case 'trident': return `
      <rect x="30" y="22" width="4" height="32" rx="2" fill="${lo}"/>
      <g stroke="${hi}" stroke-width="3" fill="none" stroke-linecap="round">
        <path d="M18 26 V12"/><path d="M32 24 V8"/><path d="M46 26 V12"/><path d="M18 26 H46"/></g>
      <g fill="${c}"><path d="M18 12 l-3 5 h6 Z"/><path d="M32 8 l-3 5 h6 Z"/><path d="M46 12 l-3 5 h6 Z"/></g>`;
    case 'spear': return `
      <path d="M16 50 L46 18" stroke="${lo}" stroke-width="3" stroke-linecap="round"/>
      <path d="M46 18 L40 14 L48 8 L52 12 Z" fill="${c}" stroke="${hi}" stroke-width="1.2"/>
      <path d="M14 52 l4 -2 l-2 -4 Z" fill="${hi}"/>`;
    case 'staff': return `
      <path d="M22 54 L40 16" stroke="${lo}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="42" cy="14" r="7" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <circle cx="42" cy="14" r="2.6" fill="${hi}"/>
      <g stroke="${hi}" stroke-width="1.6" stroke-linecap="round" opacity="0.8"><path d="M42 3 V7 M53 14 H49 M50 6 l-3 3"/></g>`;
    case 'helm': return `
      <path d="M18 40 C18 24 24 16 32 16 C40 16 46 24 46 40 L42 40 L40 30 H24 L22 40 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M24 30 H40 M32 16 V30" stroke="${lo}" stroke-width="2"/>
      <rect x="20" y="40" width="24" height="5" rx="2" fill="${lo}"/>`;
    case 'plate': return `
      <path d="M22 16 L32 20 L42 16 L46 24 L40 28 V44 C40 50 36 52 32 54 C28 52 24 50 24 44 V28 L18 24 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M32 20 V54 M24 32 H40" stroke="${lo}" stroke-width="1.6"/>`;
    case 'boots': return `
      <path d="M24 12 H34 V34 C34 38 38 40 44 42 L50 46 V52 H22 V40 C22 24 24 20 24 12 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M22 47 H50" stroke="${lo}" stroke-width="2"/>
      <g stroke="${hi}" stroke-width="1.6" stroke-linecap="round" opacity="0.8"><path d="M12 22 H22 M10 30 H20 M12 38 H22"/></g>`;
    case 'cloak': return `
      <path d="M32 12 C26 12 22 16 22 20 L12 50 C20 52 26 50 32 50 C38 50 44 52 52 50 L42 20 C42 16 38 12 32 12 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M22 20 C26 26 38 26 42 20 M32 26 V50" stroke="${lo}" stroke-width="1.6" fill="none"/>`;
    case 'gem': return `
      <path d="M22 22 H42 L52 32 L32 54 L12 32 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M22 22 L28 32 H36 L42 22 M12 32 H52 M28 32 L32 54 L36 32" stroke="${hi}" stroke-width="1.4" fill="none" opacity="0.8"/>`;
    case 'ring': return `
      <circle cx="32" cy="38" r="13" fill="none" stroke="${c}" stroke-width="5"/>
      <path d="M26 24 L32 14 L38 24 L32 30 Z" fill="${hi}" stroke="${lo}" stroke-width="1"/>`;
    case 'amulet': return `
      <path d="M16 16 C24 28 40 28 48 16" stroke="${hi}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <circle cx="32" cy="40" r="11" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <circle cx="32" cy="40" r="4" fill="${hi}"/>`;
    case 'orb': return `
      <circle cx="32" cy="34" r="15" fill="${c}" stroke="${hi}" stroke-width="2"/>
      <ellipse cx="27" cy="28" rx="5" ry="3" fill="${hi}" opacity="0.7"/>
      <path d="M20 48 Q32 54 44 48" stroke="${lo}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case 'crystal': return `
      <path d="M32 8 L42 26 L36 54 H28 L22 26 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M32 8 L32 54 M22 26 H42" stroke="${hi}" stroke-width="1.3" opacity="0.7"/>`;
    case 'feather': return `
      <path d="M46 12 C30 16 20 30 16 50 C18 48 22 46 26 46 C24 40 28 30 46 12 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M40 18 L22 42 M44 14 L26 40" stroke="${lo}" stroke-width="1.4"/>
      <path d="M16 50 L14 56" stroke="${lo}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'crown': return `
      <path d="M14 44 L18 22 L26 34 L32 18 L38 34 L46 22 L50 44 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <rect x="14" y="44" width="36" height="6" rx="2" fill="${lo}"/>
      <g fill="${hi}"><circle cx="18" cy="22" r="2.4"/><circle cx="32" cy="18" r="2.6"/><circle cx="46" cy="22" r="2.4"/></g>`;
    case 'totem': return `
      <rect x="22" y="14" width="20" height="38" rx="4" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <circle cx="32" cy="24" r="4" fill="${lo}"/>
      <path d="M26 24 h-6 M44 24 h-6" stroke="${hi}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M27 36 q5 5 10 0 M27 44 h10" stroke="${lo}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'heart': return `
      <path d="M32 50 C14 38 14 22 24 20 C29 19 32 23 32 26 C32 23 35 19 40 20 C50 22 50 38 32 50 Z" fill="${c}" stroke="${hi}" stroke-width="1.5"/>
      <path d="M26 26 q-3 6 2 11" stroke="${hi}" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.7"/>`;
    case 'potion': return `
      <path d="M27 12 H37 V22 L43 40 C45 48 40 52 32 52 C24 52 19 48 21 40 L27 22 Z" fill="none" stroke="${hi}" stroke-width="2"/>
      <path d="M24 34 H40 L43 42 C45 49 40 52 32 52 C24 52 19 49 21 42 Z" fill="${c}"/>
      <rect x="25" y="9" width="14" height="5" rx="2" fill="${lo}"/>
      <circle cx="29" cy="42" r="1.8" fill="${hi}"/><circle cx="35" cy="46" r="1.4" fill="${hi}"/>`;
    case 'scroll': return `
      <path d="M16 18 C16 14 20 14 20 18 V46 C20 50 16 50 16 46 Z" fill="${lo}"/>
      <path d="M44 18 C44 14 48 14 48 18 V46 C48 50 44 50 44 46 Z" fill="${lo}"/>
      <rect x="20" y="16" width="24" height="32" fill="${c}" stroke="${hi}" stroke-width="1.2"/>
      <g stroke="${hi}" stroke-width="1.8" stroke-linecap="round" opacity="0.8"><path d="M25 26 H39 M25 32 H39 M25 38 H34"/></g>`;
    default: return `<circle cx="32" cy="32" r="13" fill="${c}" stroke="${hi}" stroke-width="2"/>`;
  }
}

const _cache = {};
export function skillSVG(id, color, art){
  const motif = art || MOTIF[id] || 'default';
  const c = color || '#9fd0ff', hi = shade(c, 0.45), lo = shade(c, -0.45);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <defs>
      <radialGradient id="bg" cx="38%" cy="32%" r="75%">
        <stop offset="0%" stop-color="${shade(c,0.25)}"/>
        <stop offset="55%" stop-color="${shade(c,-0.35)}"/>
        <stop offset="100%" stop-color="${shade(c,-0.7)}"/>
      </radialGradient>
      <filter id="gl"><feGaussianBlur stdDeviation="1.1"/></filter>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg)" stroke="${hi}" stroke-width="1.6"/>
    <circle cx="32" cy="32" r="26" fill="none" stroke="${shade(c,0.3)}" stroke-width="1" opacity="0.35" stroke-dasharray="3 4"/>
    <g filter="url(#gl)" opacity="0.6">${motifSVG(motif, c, lo, hi)}</g>
    <g>${motifSVG(motif, c, lo, hi)}</g>
  </svg>`;
}
export function skillIconURL(id, color, art){
  const key = (art||id)+'|'+color;
  if (_cache[key]) return _cache[key];
  const url = 'data:image/svg+xml,' + encodeURIComponent(skillSVG(id, color, art));
  _cache[key] = url; return url;
}

// --- shop/inventory artifacts & consumables get the same framed-illustration treatment ---
const ITEM_MOTIF = {
  // weapons
  dagger:'daggers', warblade:'sword', longbow:'bow', broadaxe:'axe', warhammer:'hammer',
  katar:'daggers', trident:'trident', riftglaive:'scythe', berserkaxe:'axe', fervorblade:'sword',
  huntspear:'spear', runestaff:'staff',
  // armor
  helm:'helm', aegis:'aegis', towershield:'shield', bulwark:'moonshield', platemail:'plate', frostplate:'frost',
  // trinkets
  swiftboots:'boots', windcloak:'cloak', bloodgem:'gem', ring:'ring', amulet:'amulet', manaorb:'orb',
  vampfang:'fang', powercrystal:'crystal', phoenix:'feather', warcrown:'crown', arcaneboots:'boots',
  voidcore:'void', packtotem:'totem', riftcrown:'crown',
  // recipes
  bloodreaver:'drop', juggernaut:'axe', stormcaller:'storm', sentinelplate:'plate', phantomstep:'boots',
  warlordheart:'heart', archmagestaff:'staff', juggerheart:'heart', tempestblade:'sword', soulharvest:'gem',
  // active consumables
  potion:'potion', scroll:'scroll', blink:'blink', forcestaff:'staff', glyph:'shield',
  observerward:'eye', sentryward:'eye',
};
const SLOT_COLOR = { weapon:'#e0a85c', armor:'#7fa8d8', trinket:'#b98be0' };
export function itemIconURL(key, item){
  const motif = (item && item.iconMotif) || ITEM_MOTIF[key] || 'gem';
  const color = (item && item.color) || SLOT_COLOR[item && item.slot] || '#cdb682';
  return skillIconURL('item:'+key, color, motif);
}

// a hero's crest = its signature (first) ability motif, tinted with the class accent colour
export function heroIconURL(hc){
  if (!hc) return '';
  const sig = (hc.abilities && hc.abilities[0]) || 'warstrike';
  return skillIconURL(sig, hc.accent || '#9fd0ff');
}
