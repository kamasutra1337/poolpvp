// data.js — gameplay constants and balance tables (ported & tuned from the 2D prototype).
export const PLAYER = 0, ENEMY = 1, NEUTRAL = 2;

// unit stats: hp, dmg, range(world units), speed, atkCd(s), food, gold, wood, build(s), atk('melee'|'ranged'|'siege')
export const UNIT = {
  worker:   { hp:60,  dmg:5,  range:2.5, speed:9,   atkCd:1.0,  food:1, gold:50,  wood:0,  build:6,  atk:'melee'  },
  soldier:  { hp:150, dmg:15, range:2.6, speed:8.5, atkCd:0.9,  food:2, gold:85,  wood:10, build:9,  atk:'melee'  },
  pikeman:  { hp:120, dmg:13, range:3.4, speed:8,   atkCd:1.05, food:2, gold:75,  wood:15, build:9,  atk:'melee'  },   // long-reach pierce spear — shreds light/ranged, weak vs heavy knights
  raider:   { hp:140, dmg:17, range:2.5, speed:12,  atkCd:0.85, food:2, gold:100, wood:10, build:11, atk:'melee'  },   // fastest ground flanker — runs down ranged/workers, but light armour folds to pikemen (pierce 1.5x)
  banneret: { hp:240, dmg:14, range:2.6, speed:7,   atkCd:1.15, food:3, gold:150, wood:30, build:16, atk:'melee', aura:{ range:11, dmg:0.15 } },   // support officer — +15% damage AURA to nearby friendly fighters; reward keeping a tight formation
  dreadhorn:{ hp:200, dmg:12, range:2.6, speed:7,   atkCd:1.2,  food:3, gold:150, wood:40, build:16, atk:'melee', aura:{ range:11, debuff:0.13 } },   // dark herald — DEBUFF aura: nearby ENEMIES take +13% damage (offensive complement to the Banneret)
  berserker:{ hp:200, dmg:16, range:2.4, speed:9,   atkCd:0.95, food:3, gold:110, wood:15, build:15, atk:'melee', rage:{ below:0.5, dmg:0.4, aspd:0.25 } },   // ORC-ONLY (RACE_LOCK): RAGE below 50% hp → +40% dmg +25% atk speed. Sidegrade to the knight: cheaper glass-bruiser with a real rage window (audit BAL-2 — the 40% band was a trap pick vs the knight)
  glaivedancer:{ hp:130, dmg:15, range:3.0, speed:11, atkCd:0.95, food:2, gold:110, wood:15, build:14, atk:'melee', evasion:0.3 },   // ELF-ONLY (RACE_LOCK): dodges 30% of physical (normal/pierce) hits; magic & siege always connect
  legionnaire:{ hp:170, dmg:14, range:2.5, speed:7.5, atkCd:1.1, food:2, gold:105, wood:20, build:14, atk:'melee', formation:{ range:6, dr:0.08, cap:3 } },   // HUMAN-ONLY (RACE_LOCK): FORMATION — -8% damage taken per nearby legionnaire (max 3 = -24%); rewards tight disciplined lines
  knight:   { hp:300, dmg:20, range:2.6, speed:7,   atkCd:1.15, food:3, gold:130, wood:20, build:15, atk:'melee'  },
  halberdier:{ hp:210, dmg:24, range:3.2, speed:7.5, atkCd:1.2, food:3, gold:120, wood:25, build:14, atk:'melee'  },   // tier-2 elite polearm — long-reach PIERCE that shreds heavy knights & flyers-on-ground; a sturdier upgrade to the pikeman
  champion: { hp:560, dmg:52, range:2.9, speed:7.6, atkCd:1.1,  food:4, gold:210, wood:70, build:22, atk:'melee'  },   // tier-3 elite polearm
  archer:   { hp:90,  dmg:16, range:16,  speed:8,   atkCd:1.0,  food:2, gold:95,  wood:15, build:10, atk:'ranged' },
  mage:     { hp:85,  dmg:24, range:18,  speed:8,   atkCd:1.4,  food:3, gold:140, wood:30, build:14, atk:'ranged' },
  catapult: { hp:160, dmg:60, range:22,  speed:5,   atkCd:2.6,  food:4, gold:180, wood:60, build:18, atk:'siege'  },
  ballista: { hp:140, dmg:34, range:21,  speed:5.5, atkCd:2.0,  food:4, gold:175, wood:65, build:18, atk:'ranged' },   // long-range siege bolt — hits AIR (anti-flyer) & buildings
  cleric:   { hp:120, dmg:28, range:14,  speed:8.5, atkCd:1.0,  food:2, gold:115, wood:10, build:12, atk:'heal', heal:34 },
  galewing: { hp:150, dmg:22, range:15,  speed:11,  atkCd:1.0,  food:3, gold:150, wood:40, build:16, atk:'ranged', flying:true },
  hero:     { hp:520, dmg:36, range:2.8, speed:9,   atkCd:0.85, food:5, gold:220, wood:20, build:24, atk:'melee', hero:true },
  // neutral monsters (creep camps + boss) — not trainable; bounty/xp awarded to the killer
  creep:    { hp:220, dmg:18, range:2.6, speed:6,   atkCd:1.1,  food:0, gold:0, wood:0, build:1, atk:'melee', bounty:30, xp:14 },
  golem:    { hp:1150,dmg:48, range:3.0, speed:4,   atkCd:1.7,  food:0, gold:0, wood:0, build:1, atk:'melee', bounty:130, xp:55 },   // ancient stone guardian — tanky elite camp guard; big bounty + item drop, but slow (kite it)
  behemoth: { hp:2600,dmg:78, range:3.2, speed:5,   atkCd:1.8,  food:0, gold:0, wood:0, build:1, atk:'melee', bounty:340, xp:90, boss:true },
};

// hero level scaling (shared); per-class stats & ability loadout live in HERO_CLASSES.
export const HERO = {
  maxLevel: 10,
  xpPerKill: 12, xpPerHero: 40,
  xpPerDmg: 0.09,                 // XP gained per point of damage DEALT (from every attack, not just kills)
  xpNext: lvl => Math.round(70 * Math.pow(1.35, lvl-1)),
  hpPerLvl: 60, dmgPerLvl: 6,
  abilities: ['warstrike','rally','bulwark'],   // fallback loadout (Warden)
};
// three playable hero classes — the player picks one when recruiting at the Town Hall.
export const HERO_CLASSES = {
  warden:     { key:'warden',     name:'Warden',     model:'Knight', accent:'#6ab0ff',
    hp:600, dmg:36, range:2.8, atk:'melee',  atkType:'normal', armor:'heavy', speed:9, mana:260, manaRegen:7,
    abilities:['warstrike','rally','bulwark'],  desc:'Frontline guardian — strikes, heals & shields' },
  archon:     { key:'archon',     name:'Archon',     model:'Mage',   accent:'#9fe8ff',
    hp:430, dmg:30, range:18,  atk:'ranged', atkType:'magic',  armor:'light', speed:8.5, mana:460, manaRegen:11,
    abilities:['chainbolt','frostnova','tempest'], desc:'Storm caster — chain lightning & frost' },
  nightshade: { key:'nightshade', name:'Nightshade', model:'Rogue',  accent:'#c79be8',
    hp:480, dmg:34, range:16,  atk:'ranged', atkType:'pierce', armor:'light', speed:9.5, mana:340, manaRegen:9,
    abilities:['volley','ensnare','shadowstorm'], desc:'Shadow ranger — volleys, roots & shadow' },
  // ── new role heroes (one ability set for all races; visualAs reuses an existing rig with its own accent colour) ──
  guardian:   { key:'guardian',   name:'Guardian',   model:'Knight', accent:'#5a86d0', visualAs:'warden', role:'Tank',
    hp:760, dmg:30, range:2.8, atk:'melee',  atkType:'normal', armor:'heavy', speed:8.4, mana:240, manaRegen:7,
    abilities:['chargeslam','aegisguard','seismicwave'], desc:'Tank / Initiator — charges in, stuns & shields the team' },
  seraph:     { key:'seraph',     name:'Seraph',     model:'Mage',   accent:'#ffe07a', visualAs:'archon', role:'Support',
    hp:440, dmg:26, range:16,  atk:'ranged', atkType:'magic',  armor:'light', speed:8.8, mana:480, manaRegen:12,
    abilities:['mendlight','blessward','radiantnova'], desc:'Healer / Support — heals, shields & smites' },
  reaper:     { key:'reaper',     name:'Reaper',     model:'Rogue',  accent:'#e0506a', visualAs:'nightshade', role:'Assassin',
    hp:470, dmg:38, range:13,  atk:'ranged', atkType:'pierce', armor:'light', speed:9.8, mana:320, manaRegen:9,
    abilities:['shadowblink','reaversweep','deathmark'], desc:'Assassin — blinks in for burst, then vanishes' },
  gunner:     { key:'gunner',     name:'Gunner',     model:'Rogue',  accent:'#ffae3a', visualAs:'nightshade', role:'Carry',
    hp:450, dmg:36, range:17,  atk:'ranged', atkType:'pierce', armor:'light', speed:9.2, mana:320, manaRegen:9,
    abilities:['quickdraw','piercerounds','scattershot'], desc:'Hyper-carry marksman — weak early, scales hard with items & attack speed' },
  bruiser:    { key:'bruiser',    name:'Bruiser',    model:'Knight', accent:'#d06a3a', visualAs:'warden', role:'Fighter',
    hp:660, dmg:34, range:2.8, atk:'melee',  atkType:'normal', armor:'medium', speed:8.8, mana:260, manaRegen:8,
    abilities:['flyingknee','warcry','crushblow'], desc:'Off-tank fighter — leaps in, sustains & crushes' },
  sorceress:  { key:'sorceress',  name:'Sorceress',  model:'Mage',   accent:'#c79bff', visualAs:'archon', role:'Burst Mage',
    hp:420, dmg:29, range:18,  atk:'ranged', atkType:'magic',  armor:'light', speed:8.6, mana:500, manaRegen:12,
    abilities:['arcaneburst','phaseblink','starfall'], desc:'Burst mage — deletes single targets with raw mana, then blinks away' },
  beastmaster:{ key:'beastmaster',name:'Beastmaster',model:'Rogue',  accent:'#caa24e', visualAs:'nightshade', role:'Summoner',
    hp:560, dmg:33, range:14,  atk:'ranged', atkType:'pierce', armor:'medium', speed:9.0, mana:340, manaRegen:9,
    abilities:['summonbeasts','packfury','wildstampede'], desc:'Summoner — fights alongside a beast pack & buffs the team' },
  juggernaut: { key:'juggernaut', name:'Juggernaut', model:'Knight', accent:'#4ad0c0', visualAs:'warden', role:'Melee Carry',
    hp:540, dmg:38, range:2.8, atk:'melee',  atkType:'normal', armor:'medium', speed:9.4, mana:260, manaRegen:8,
    abilities:['warleap','bladewhirl','avatar'], desc:'Melee carry — leaps in, whirls through crowds, becomes unstoppable' },
  oracle:     { key:'oracle',     name:'Oracle',     model:'Mage',   accent:'#6affb0', visualAs:'archon', role:'Controller',
    hp:440, dmg:28, range:18,  atk:'ranged', atkType:'magic',  armor:'light', speed:8.6, mana:500, manaRegen:12,
    abilities:['hexbolt','wardveil','oblivion'], desc:'Control mage — hexes, shields the team & locks down a teamfight' },
  pyromancer: { key:'pyromancer', name:'Pyromancer', model:'Mage',   accent:'#ff6a2a', visualAs:'archon', role:'AoE Mage',
    hp:440, dmg:30, range:18,  atk:'ranged', atkType:'magic',  armor:'light', speed:8.6, mana:480, manaRegen:12,
    abilities:['fireball','cinderchain','inferno'], desc:'Fire mage — burning AoE bursts, chaining flames & a raging inferno ultimate' },
  harbinger:  { key:'harbinger',  name:'Harbinger',  model:'Knight', accent:'#5fd8e0', visualAs:'warden', role:'Disruptor',
    hp:620, dmg:33, range:2.8, atk:'melee',  atkType:'normal', armor:'medium', speed:8.8, mana:300, manaRegen:8,
    abilities:['harpoon','glacialrift','quakeslam'], desc:'Disruptor — hooks a foe in, drags the pack into a frozen rift, then shatters the ground' },
  revenant:   { key:'revenant',   name:'Revenant',   model:'Mage',   accent:'#9a5cff', visualAs:'archon', role:'Lifedrain',
    hp:520, dmg:30, range:17, atk:'ranged', atkType:'magic', armor:'light', speed:8.6, mana:460, manaRegen:11,
    abilities:['soulsiphon','frostnova','shadowstorm'], desc:'Lifedrain caster — siphons life from foes to sustain, chills them, then unleashes a shadow storm' },
  ravager:    { key:'ravager',    name:'Ravager',    model:'Knight', accent:'#b5392b', visualAs:'warden', role:'Anti-tank',
    hp:660, dmg:34, range:2.8, atk:'melee', atkType:'normal', armor:'medium', speed:9.0, mana:280, manaRegen:8,
    abilities:['rend','bloodthirst','quakeslam'], desc:'Anti-tank bruiser — Rend bleeds out the beefiest foes, then sustains & shatters the ground' },
  dominator:  { key:'dominator',  name:'Dominator',  model:'Mage',   accent:'#a06ad0', visualAs:'archon', role:'Controller',
    hp:460, dmg:30, range:16, atk:'ranged', atkType:'magic', armor:'light', speed:8, mana:480, manaRegen:10,
    abilities:['enslave','mindspike','dominion'], desc:'Controller — ENSLAVES an enemy unit to fight for you, spikes minds, and unleashes Dominion' },
  // ── NEW: holy knight with its OWN visual rig (no visualAs → cls resolves to 'templar' → dedicated model branch) ──
  templar:    { key:'templar',    name:'Templar',    model:'Knight', accent:'#ffd76a', role:'Paladin',
    hp:700, dmg:34, range:2.8, atk:'melee', atkType:'normal', armor:'heavy', speed:8.6, mana:300, manaRegen:8,
    abilities:['warstrike','rally','bulwark'], desc:'Holy paladin — a gilded frontline guardian: smites, rallies allies & shields the line' },
};
// MOBA economy — gold from kills (last-hit/farm), hero bounties (+streak), structures, and recall
export const ECON = {
  creep: 26,          // gold to the killer for last-hitting a lane creep
  creepAssist: 8,     // shared gold to nearby allied heroes
  heroBase: 180,      // base bounty for a hero kill
  heroPerLevel: 22,   // + per victim level
  heroStreakBonus: 40,// + per consecutive kill the VICTIM had on its streak (shutdown)
  assist: 70,         // gold to each nearby allied hero on a kill
  assistRadius: 30,
  tower: 160,         // gold (whole team) for razing a tower
  keep: 350,
  passive: 2.2,       // small trickle/sec (was 8 — farming now carries the economy)
  recallTime: 4.0,    // seconds channeling before teleport home
  comebackBehind: 0.82,  // if killer team net-worth < this × enemy → comeback bonus
  comebackMul: 1.5,      // ×bounty when behind (anti-snowball catch-up)
  megaStep: 0.24,        // creep HP/dmg buff per enemy tower razed
  megaMax: 4,            // cap on mega-creep buff stacks
  multiKillWindow: 4.5,  // seconds between kills to chain a multi-kill
};
export const HERO_PICKS = ['warden','archon','nightshade','templar','guardian','seraph','reaper','gunner','bruiser','sorceress','beastmaster','juggernaut','oracle','pyromancer','harbinger','revenant','ravager','dominator'];
// per-(class × race) ability sets — every hero of every race plays differently (human Warden stays the classic set)
export const HERO_ABILITIES = {
  warden:     { human:['warstrike','rally','bulwark'], orc:['harpoon','bloodthirst','quakeslam'], elf:['bladedash','moonward','bladestorm'] },
  archon:     { human:['waterbolt','tidalsurge','tsunami'], orc:['fireball','cinderchain','inferno'], elf:['gustlance','airburst','cyclone'] },   // water / fire / air
  nightshade: { human:['boltspray','shadowstep','hailofbolts'], orc:['bola','callwolves','stampede'], elf:['piercingshot','entangle','arrowstorm'] },
};

// playable races: same roster shape, different stat profile, look (model set + scale) & passive.
// faction colour (blue player / red enemy) still tells sides apart; race = silhouette + size + stats.
export const RACES = {
  human: { name:'Humans', color:'#5a8fd8', scale:1.0,  hpMul:1.0,  dmgMul:1.0,  speedMul:1.0,  perk:'economy',
    models:{ worker:'Rogue_Hooded', soldier:'Knight', knight:'Barbarian', archer:'Rogue', mage:'Mage', cleric:'Mage' },
    perkDesc:'Disciplined — +15% gold from mining', desc:'Balanced & versatile' },
  orc:   { name:'Orcs', color:'#7faa3a', scale:1.14, hpMul:1.24, dmgMul:1.08, speedMul:0.9,  perk:'regen',
    models:{ worker:'Barbarian', soldier:'Barbarian', knight:'Barbarian', archer:'Rogue', mage:'Mage', cleric:'Mage' },
    perkDesc:'Brutal — +24% HP, +8% dmg, units regenerate HP, but slower', desc:'Tough frontline brawlers' },
  elf:   { name:'Elves', color:'#9fd86a', scale:0.95, hpMul:0.84, dmgMul:1.0,  speedMul:1.18, perk:'range',
    models:{ worker:'Rogue_Hooded', soldier:'Rogue', knight:'Knight', archer:'Rogue', mage:'Mage', cleric:'Mage' },
    perkDesc:'Agile — +18% move speed, +2 ranged range, but fragile', desc:'Swift archers & mages' },
};
export const RACE_PICKS = ['human','orc','elf'];
// Dota-style talent tree: at these hero levels you pick ONE permanent perk
export const TALENTS = [
  { level:2, choices:[
    { key:'dmg',       name:'Bloodthirst', icon:'⚔', desc:'+8 attack damage' },
    { key:'hp',        name:'Vitality',    icon:'❤', desc:'+150 max HP' } ] },
  { level:4, choices:[
    { key:'lifesteal', name:'Lifesteal',   icon:'🩸', desc:'Heal for 18% of all damage you deal' },
    { key:'speed',     name:'Swiftness',   icon:'❯', desc:'+2.5 move speed' } ] },
  { level:6, choices:[
    { key:'cdr',       name:'Arcane Focus', icon:'⏱', desc:'-25% ability cooldown' },
    { key:'radius',    name:'Wide Magic',   icon:'◎', desc:'+30% ability area' } ] },
  { level:8, choices:[
    { key:'crit',      name:'Deadly Strikes', icon:'✸', desc:'25% chance to crit for ×2 damage' },
    { key:'thorns',    name:'Spiked Aegis',   icon:'⛨', desc:'Reflect 30% of damage taken' } ] },
];
export const ABILITIES = {
  // Warden
  warstrike: { name:'War Strike', icon:'✸', cd:9,  radius:7,  dmg:46, kind:'damage', stun:1.0, leap:true, unlock:1, color:'#ff8a3a', desc:'LEAP to the target and slam down — AoE damage & brief stun' },
  rally:     { name:'Rally',      icon:'✚', cd:14, radius:9,  heal:90, kind:'heal',           unlock:2, color:'#7fe0a0', desc:'Heals nearby allied units' },
  bulwark:   { name:'Bulwark',    icon:'⛊', cd:28, radius:11, shield:140, heal:40, kind:'shield', unlock:4, color:'#9fd0ff', desc:'ULTIMATE: shields & heals all nearby allies' },
  // Archon
  chainbolt: { name:'Chain Bolt', icon:'⚡', cd:8,  radius:6,  dmg:42, kind:'chain', chain:4,  unlock:1, color:'#9fe8ff', desc:'Lightning that arcs between enemies' },
  frostnova: { name:'Frost Nova', icon:'❄', cd:11, radius:8,  dmg:30, kind:'slow', slow:0.45, slowT:4, unlock:2, color:'#bfe9ff', desc:'AoE frost: damages & slows enemies' },
  glacialrift:{ name:'Glacial Rift', icon:'❄', cd:13, radius:9, dmg:34, kind:'vortex', pull:11, slow:0.5, slowT:3.5, unlock:2, color:'#7fe0ff', desc:'DRAG nearby enemies toward the rift — damage & chill (Harbinger gather)' },
  soulsiphon: { name:'Soul Siphon', icon:'💜', cd:9, radius:8, dmg:40, kind:'drain', drain:0.6, unlock:1, color:'#9a5cff', desc:'SIPHON life from all nearby enemies — damage them & heal yourself for 60% dealt' },
  rend:       { name:'Rend', icon:'🩸', cd:8, radius:6, dmg:30, kind:'bleed', bleedPct:0.05, unlock:1, color:'#c0392b', desc:'Tear nearby foes — damage + a heavy BLEED scaled to their max HP (shreds tanks)' },
  enslave:    { name:'Enslave', icon:'🕸', cd:20, radius:6, kind:'enslave', dur:8, unlock:1, color:'#a06ad0', desc:'MIND-CONTROL the nearest enemy unit (not heroes) for 8s — it fights for you, then reverts' },
  mindspike:  { name:'Mind Spike', icon:'🔮', cd:7, radius:6, dmg:56, kind:'damage', unlock:1, color:'#b98be0', desc:'A psychic burst — AoE magic damage' },
  dominion:   { name:'Dominion', icon:'👁', cd:50, radius:12, dmg:90, mana:200, kind:'storm', slow:0.4, slowT:3, stun:0.7, unlock:6, color:'#9a5ad0', desc:'ULTIMATE: a wave of domination — heavy AoE damage, slow & brief stun' },
  tempest:   { name:'Tempest',    icon:'✺', cd:32, radius:12, dmg:74, kind:'storm', stun:1.2, unlock:4, color:'#cfe8ff', desc:'ULTIMATE: a storm devastates a wide area' },
  // Nightshade
  volley:    { name:'Arrow Volley',icon:'➶', cd:8,  radius:7,  dmg:38, kind:'damage',          unlock:1, color:'#ffe0a0', desc:'Rain of arrows over an area' },
  ensnare:   { name:'Ensnare',    icon:'✦', cd:12, radius:7,  dmg:14, kind:'slow', slow:0.2, slowT:3.5, unlock:2, color:'#a0e0b0', desc:'Roots enemies in place' },
  shadowstorm:{name:'Shadowstorm',icon:'☠', cd:30, radius:10, dmg:66, kind:'storm', stun:0.7, unlock:4, color:'#b07ad0', desc:'ULTIMATE: shadow blades shred a wide area' },
  // ===== per-race hero ability sets =====
  // Orc Warden (axe)
  harpoon:    { name:'Harpoon',     icon:'⚓', cd:9,  range:22, radius:6, dmg:34, kind:'hook', stun:0.8, unlock:1, color:'#d8b44a', desc:'Hurl a chain — YANK the nearest enemy to you, damage & stun' },
  bloodthirst:{ name:'Bloodthirst', icon:'🩸', cd:16, radius:11, heal:60, kind:'buff', haste:0.4, lifesteal:0.2, dur:6, unlock:2, color:'#c0392b', desc:'You & nearby allies gain attack speed + lifesteal (6s)' },
  quakeslam:  { name:'Quake Slam',  icon:'☄', cd:30, radius:11, dmg:70, kind:'knockback', stun:1.0, push:11, unlock:4, color:'#a06a30', desc:'ULTIMATE: smash the ground — AoE, knock enemies back & stun' },
  // Elf Warden (twin daggers)
  bladedash:  { name:'Blade Dash',  icon:'⚡', cd:8,  radius:4.6, dmg:40, kind:'dash', unlock:1, color:'#9ff0c0', desc:'Dash through a line of enemies, slashing all in your path' },
  moonward:   { name:'Moonward',    icon:'☾', cd:15, radius:9, shield:90, heal:30, kind:'shield', unlock:2, color:'#bfe6c8', desc:'Shield & mend nearby allies' },
  bladestorm: { name:'Blade Storm', icon:'✺', cd:30, radius:9, dmg:60, kind:'storm', slow:0.5, slowT:3, unlock:4, color:'#a0ffd0', desc:'ULTIMATE: whirl your blades — AoE damage & slow' },
  // Human Archon (water)
  waterbolt:  { name:'Water Bolt',  icon:'💧', cd:8,  radius:6, dmg:44, kind:'damage', unlock:1, color:'#5ab0ff', desc:'A bursting torrent — AoE damage' },
  tidalsurge: { name:'Tidal Surge', icon:'🌊', cd:11, radius:8, dmg:30, kind:'slow', slow:0.45, slowT:4, unlock:2, color:'#3f9fe0', desc:'A surging wave — damage & slow' },
  tsunami:    { name:'Tsunami',     icon:'🌊', cd:32, radius:12, dmg:76, kind:'knockback', push:9, unlock:4, color:'#2f7fd0', desc:'ULTIMATE: a tsunami sweeps the area — AoE & knockback' },
  // Orc Archon (fire)
  fireball:   { name:'Fireball',    icon:'🔥', cd:8,  radius:6, dmg:46, burn:8, kind:'damage', unlock:1, color:'#ff7a2a', desc:'A blazing burst — AoE damage & burn' },
  cinderchain:{ name:'Cinder Chain',icon:'⚡', cd:9,  radius:6, dmg:38, kind:'chain', chain:4, unlock:2, color:'#ff9a3a', desc:'Fire that leaps between enemies' },
  inferno:    { name:'Inferno',     icon:'☄', cd:32, radius:12, dmg:74, burn:10, kind:'storm', unlock:4, color:'#ff5a1a', desc:'ULTIMATE: a raging inferno engulfs the area' },
  // Elf Archon (air)
  gustlance:  { name:'Gust Lance',  icon:'🌀', cd:9,  radius:5, dmg:36, kind:'slow', slow:0.4, slowT:5, unlock:1, color:'#bfe9ff', desc:'A piercing gale — damage & SLOW for 5s' },
  airburst:   { name:'Air Burst',   icon:'✺', cd:11, radius:8, dmg:40, kind:'knockback', push:8, unlock:2, color:'#cfeaff', desc:'A burst of wind — damage & knock enemies back' },
  cyclone:    { name:'Cyclone',     icon:'🌪', cd:32, radius:12, dmg:66, kind:'storm', slow:0.5, slowT:4, unlock:4, color:'#e6f6ff', desc:'ULTIMATE: a cyclone tears the area — damage & slow' },
  // Human Nightshade (crossbow)
  boltspray:  { name:'Bolt Spray',  icon:'➶', cd:8,  radius:7, dmg:38, kind:'damage', unlock:1, color:'#cfd6e8', desc:'A spray of crossbow bolts over an area' },
  shadowstep: { name:'Shadowstep',  icon:'✦', cd:12, radius:6, dmg:24, kind:'blink', haste:0.0, speed:2, dur:3, unlock:2, color:'#9b7ad0', desc:'BLINK to a point + briefly gain speed' },
  hailofbolts:{ name:'Hail of Bolts',icon:'☄', cd:30, radius:11, dmg:70, kind:'storm', unlock:4, color:'#aeb6d0', desc:'ULTIMATE: a hail of bolts rains down' },
  // Orc Nightshade (slingshot)
  bola:       { name:'Bola',        icon:'✦', cd:10, radius:5, dmg:22, kind:'slow', slow:0.05, slowT:3, unlock:1, color:'#8a9a4e', desc:'Throw a bola — ROOT enemies in place' },
  callwolves: { name:'Call Wolves', icon:'🐺', cd:20, kind:'summon', summon:'creep', count:2, dur:18, unlock:2, color:'#caa24e', desc:'Summon 2 wolves to fight for you' },
  stampede:   { name:'Stampede',    icon:'🐗', cd:32, radius:9, dmg:40, kind:'summon', summon:'creep', count:3, dur:14, unlock:4, color:'#a06a30', desc:'ULTIMATE: summon a beast pack + AoE damage' },
  // Elf Nightshade (bow)
  piercingshot:{name:'Piercing Shot',icon:'➶', cd:8, radius:5, dmg:44, kind:'damage', unlock:1, color:'#eaf1fb', desc:'A piercing shot — heavy single-area damage' },
  entangle:   { name:'Entangle',    icon:'❦', cd:12, radius:7, dmg:14, kind:'slow', slow:0.1, slowT:3.5, unlock:2, color:'#6abf6a', desc:'Vines root enemies in an area' },
  arrowstorm: { name:'Arrow Storm', icon:'➶', cd:30, radius:11, dmg:66, kind:'storm', unlock:4, color:'#ffe0a0', desc:'ULTIMATE: a rain of arrows over a wide area' },
  // ===== NEW ROLE HEROES (DOTA / Mobile-Legends archetypes) =====
  // GUARDIAN — tank / initiator (charge + stun, team shield, AoE slam) · like Tigreal / Centaur
  chargeslam:  { name:'Charge Slam',  icon:'🛡', cd:11, radius:6,  dmg:42, kind:'dash',   stun:1.2, unlock:1, color:'#7fb0ff', desc:'CHARGE to the target and slam — AoE damage & stun' },
  aegisguard:  { name:'Aegis Guard',  icon:'🔰', cd:15, radius:11, shield:170, heal:40, kind:'shield',     unlock:2, color:'#9fd0ff', desc:'Shields & heals all nearby allies' },
  seismicwave: { name:'Seismic Wave', icon:'〰', cd:30, radius:13, dmg:80, kind:'damage', stun:0.7, slow:0.5, slowT:3, unlock:4, color:'#caa070', desc:'ULTIMATE: a shockwave damages, stuns & slows a wide area' },
  // SERAPH — healer / support (heal, team shield, holy nuke) · like Rafaela / Dazzle
  mendlight:   { name:'Mending Light',icon:'✚', cd:8,  radius:9,  heal:90, kind:'heal',                   unlock:1, color:'#ffe9a0', desc:'Heals nearby allies' },
  blessward:   { name:'Blessing Ward', icon:'🔆', cd:14, radius:10, shield:130, heal:45, kind:'shield',    unlock:2, color:'#fff0b0', desc:'Shields & heals allies' },
  radiantnova: { name:'Radiant Nova', icon:'☀', cd:28, radius:11, dmg:72, kind:'damage', stun:0.9, unlock:4, color:'#ffd24a', desc:'ULTIMATE: a holy burst damages & briefly stuns enemies' },
  // REAPER — assassin / burst (blink-strike, slowing crescent, single-target execute) · like Saber / Nyx
  shadowblink: { name:'Shadow Blink', icon:'🌑', cd:9,  radius:5,  dmg:58, kind:'blink',  haste:0.4, dur:2.5, unlock:1, color:'#c83a5a', desc:'BLINK to the target and strike for heavy burst' },
  reaversweep: { name:'Reaver Sweep', icon:'🔪', cd:11, radius:7,  dmg:50, kind:'slow',   slow:0.35, slowT:2.5, unlock:2, color:'#e05a7a', desc:'A crescent slash damages & slows' },
  deathmark:   { name:'Death Mark',   icon:'☠', cd:28, radius:6,  dmg:112, kind:'damage', unlock:4, color:'#ff3a5a', desc:'ULTIMATE: a devastating burst on a tight area' },
  // GUNNER — hyper-carry / marksman (attack-speed surge, piercing burst, wide spray) · like Clint / Sniper
  quickdraw:   { name:'Quickdraw',    icon:'🔫', cd:14, radius:9,  kind:'buff', haste:0.6, dur:6, unlock:1, color:'#ffd24a', desc:'Surge of attack & move speed for you and nearby allies' },
  piercerounds:{ name:'Piercing Rounds',icon:'➳', cd:9, radius:7,  dmg:54, kind:'damage', unlock:2, color:'#ffb03a', desc:'A burst of armour-piercing fire' },
  scattershot: { name:'Scattershot',  icon:'💥', cd:26, radius:11, dmg:78, kind:'damage', slow:0.3, slowT:2, unlock:4, color:'#ff8a3a', desc:'ULTIMATE: a wide spray that damages & slows' },
  // BRUISER — off-tank fighter (leap-knee, sustain roar, ground-shaking slam) · like Chou / Slardar
  flyingknee:  { name:'Flying Knee',  icon:'🦵', cd:10, radius:5,  dmg:46, kind:'dash',   stun:0.7, unlock:1, color:'#e07a4a', desc:'Leap to the target with a stunning knee' },
  warcry:      { name:'War Cry',      icon:'📣', cd:16, radius:9,  heal:60, kind:'buff', haste:0.4, lifesteal:0.25, dur:7, unlock:2, color:'#ff9a5a', desc:'Rallying roar — haste, lifesteal & heal' },
  crushblow:   { name:'Crushing Blow',icon:'🔨', cd:28, radius:9,  dmg:90, kind:'damage', stun:1.0, unlock:4, color:'#caa070', desc:'ULTIMATE: a ground-shaking AoE stun' },
  // SORCERESS — burst mage (single nuke, escape blink, star storm) · like Eudora / Lina
  arcaneburst: { name:'Arcane Burst', icon:'🔮', cd:7,  radius:5.5, dmg:62, kind:'damage', unlock:1, color:'#c79bff', desc:'A bursting orb of raw mana — heavy single-area magic damage' },
  phaseblink:  { name:'Phase Blink',  icon:'✦', cd:11, radius:5,   dmg:30, kind:'blink', haste:0.3, dur:2, unlock:2, color:'#b08aff', desc:'BLINK to a point with a magic burst — briefly faster' },
  starfall:    { name:'Starfall',     icon:'✺', cd:30, radius:12,  dmg:80, kind:'storm', slow:0.3, slowT:2.5, unlock:4, color:'#9f7ad0', desc:'ULTIMATE: stars rain across a wide area — damage & slow' },
  // BEASTMASTER — summoner (beast pack, pack buff, stampede) · like Beastmaster / Lone Druid
  summonbeasts:{ name:'Summon Beasts',icon:'🐺', cd:18, kind:'summon', summon:'creep', count:2, dur:20, unlock:1, color:'#caa24e', desc:'Summon 2 beasts to fight for you' },
  packfury:    { name:'Pack Fury',    icon:'🐾', cd:16, radius:10, heal:50, kind:'buff', haste:0.4, lifesteal:0.2, dur:6, unlock:2, color:'#d8a84a', desc:'You & nearby allies gain attack speed, lifesteal & heal' },
  wildstampede:{ name:'Wild Stampede',icon:'🐗', cd:32, radius:10, dmg:50, kind:'summon', summon:'creep', count:3, dur:16, unlock:4, color:'#a06a30', desc:'ULTIMATE: summon a beast pack + AoE damage' },
  // JUGGERNAUT — melee carry (gap-close leap, spin, self-steroid) · like Juggernaut / Sven
  warleap:     { name:'War Leap',     icon:'🌀', cd:9,  radius:4.6, dmg:42, kind:'dash',  unlock:1, color:'#7ff0e0', desc:'Leap through a line of enemies, slashing all in your path' },
  bladewhirl:  { name:'Blade Whirl',  icon:'🌀', cd:12, radius:8,   dmg:44, kind:'storm', slow:0.2, slowT:1.5, unlock:2, color:'#9ff0e0', desc:'Whirl your blade — AoE damage to everything around the point' },
  avatar:      { name:'Avatar',       icon:'⚔', cd:34, radius:3,   heal:60, kind:'buff', haste:0.7, lifesteal:0.35, dur:7, unlock:4, color:'#4ad0c0', desc:'ULTIMATE: become unstoppable — huge attack speed, lifesteal & heal' },
  // ORACLE — control mage (hex-slow, team shield, lockdown storm) · like Oracle / Crystal Maiden
  hexbolt:     { name:'Hex Bolt',     icon:'❄', cd:8,  radius:7,   dmg:34, kind:'slow', slow:0.5, slowT:4, unlock:1, color:'#6affb0', desc:'A hex that damages & heavily slows a group' },
  wardveil:    { name:'Warding Veil', icon:'🔰', cd:14, radius:11,  shield:150, heal:30, kind:'shield', unlock:2, color:'#9fffd0', desc:'Shields & mends nearby allies' },
  oblivion:    { name:'Oblivion',     icon:'✺', cd:30, radius:12,  dmg:70, kind:'storm', stun:1.0, slow:0.4, slowT:2.5, unlock:4, color:'#4ad08a', desc:'ULTIMATE: a void storm damages, STUNS & slows a wide area' },
};
// ===== SUPER ABILITIES (active ultimates) — you pick ONE before the hero enters the Rift (MOBA) =====
// Routed through castAbility just like ABILITIES; `art` selects the drawn icon, `self` casts instantly on you.
export const ULTIMATES = {
  valorleap:  { name:'Valor Leap',    art:'leap',    kind:'dash',      cd:15, radius:6,  dmg:64, stun:0.7,              unlock:1, color:'#ff9a3a', desc:'Leap to a point and crash down — AoE damage & stun' },
  secondwind: { name:'Second Wind',   art:'heal',    kind:'heal', self:true, cd:22, radius:3, heal:280,                unlock:1, color:'#62e0a0', desc:'Instantly restore a large chunk of your health' },
  sprint:     { name:'Sprint',        art:'sprint',  kind:'buff', self:true, cd:14, radius:2, haste:0.85, dur:4,       unlock:1, color:'#ffe04a', desc:'Surge of speed — +85% movement for 4s' },
  warstomp:   { name:'War Stomp',     art:'stun',    kind:'knockback', cd:17, radius:9,  dmg:42, push:9, stun:1.4,     unlock:1, color:'#caa070', desc:'Stomp the earth — knock back & STUN all around you' },
  aegis:      { name:'Aegis',         art:'shield',  kind:'shield', self:true, cd:24, radius:9, shield:240, heal:40,   unlock:1, color:'#9fd0ff', desc:'Wrap yourself & allies in a damage-absorbing shield' },
  phaseshift: { name:'Phase Shift',   art:'blink',   kind:'blink',     cd:11, radius:5,  dmg:22, haste:0.4, dur:2,     unlock:1, color:'#c79bff', desc:'Blink to a point with a burst — briefly faster' },
  berserk:    { name:'Berserk',       art:'berserk', kind:'buff', self:true, cd:20, radius:2, haste:0.6, lifesteal:0.35, dur:6, unlock:1, color:'#ff4530', desc:'Frenzy — +attack speed & 35% lifesteal for 6s' },
  meteor:     { name:'Meteor',        art:'meteor',  kind:'storm',     cd:19, radius:11, dmg:92, burn:12, stun:0.5,    unlock:1, color:'#ff5a1a', desc:'Call a meteor — massive AoE damage, burn & stun' },
  frostfield: { name:'Frost Field',   art:'frost',   kind:'storm',     cd:16, radius:11, dmg:40, slow:0.4, slowT:5,    unlock:1, color:'#bfe9ff', desc:'Freeze a wide area — damage & heavy slow for 5s' },
  singularity:{ name:'Singularity',   art:'storm',   kind:'vortex',    cd:20, radius:12, dmg:78, pull:14, slow:0.45, slowT:3, unlock:1, color:'#b07ad0', desc:'Collapse a rift — DRAG every enemy to the centre, damaging & chilling them' },
  phantomhost:{ name:'Phantom Host',   art:'wolf',    kind:'summon',    cd:42, summon:'soldier', count:4, dmg:34, dur:16,   unlock:1, color:'#9fd0ff', desc:'Summon 4 phantom warriors that fight for you for 16s — push a lane or swing a teamfight' },
};
export const ULTIMATE_PICKS = ['valorleap','secondwind','sprint','warstomp','aegis','phaseshift','berserk','meteor','frostfield','singularity','phantomhost'];

// tower upgrade tree: base 'dart' → pick a branch → level up. towerStats(branch,lvl)
export const TOWER = {
  dart:   { 1:{ dmg:22, range:24, atkCd:1.0, proj:'arrow', color:'#ffe6a0' } },
  cannon: { 2:{ dmg:46, range:22, atkCd:1.5, proj:'siege', splash:5, color:'#ffb070', cost:{gold:120,wood:60} },
           3:{ dmg:78,  range:24, atkCd:1.5, proj:'siege', splash:6, color:'#ff9a4a', cost:{gold:170,wood:90} },
           4:{ dmg:120, range:26, atkCd:1.45,proj:'siege', splash:7, color:'#ff8a30', cost:{gold:240,wood:130} },
           5:{ dmg:175, range:28, atkCd:1.4, proj:'siege', splash:9, color:'#ff7414', cost:{gold:330,wood:190} },
           6:{ dmg:240, range:29, atkCd:1.35,proj:'siege', splash:10,color:'#ff6a10', cost:{gold:460,wood:260} },
           7:{ dmg:320, range:30, atkCd:1.3, proj:'siege', splash:11,color:'#ff5e0c', cost:{gold:620,wood:350} },
           8:{ dmg:420, range:31, atkCd:1.25,proj:'siege', splash:12,color:'#ff5208', cost:{gold:820,wood:460} },
           9:{ dmg:545, range:32, atkCd:1.2, proj:'siege', splash:13,color:'#ff4604', cost:{gold:1080,wood:600} },
          10:{ dmg:700, range:34, atkCd:1.15,proj:'siege', splash:15,color:'#ff3a00', cost:{gold:1400,wood:780} } },
  tesla:  { 2:{ dmg:20, range:23, atkCd:0.6, proj:'chain', chain:3, color:'#9fe8ff', cost:{gold:140,wood:70} },
           3:{ dmg:30, range:25, atkCd:0.55,proj:'chain', chain:4, color:'#cfffff', cost:{gold:190,wood:100} },
           4:{ dmg:42, range:27, atkCd:0.5, proj:'chain', chain:5, color:'#aef2ff', cost:{gold:260,wood:140} },
           5:{ dmg:58, range:29, atkCd:0.45,proj:'chain', chain:6, color:'#e0ffff', cost:{gold:350,wood:200} },
           6:{ dmg:78, range:30, atkCd:0.42,proj:'chain', chain:7, color:'#d0fbff', cost:{gold:480,wood:270} },
           7:{ dmg:104,range:31, atkCd:0.4, proj:'chain', chain:8, color:'#c0f8ff', cost:{gold:640,wood:360} },
           8:{ dmg:135,range:32, atkCd:0.38,proj:'chain', chain:9, color:'#b0f5ff', cost:{gold:850,wood:480} },
           9:{ dmg:172,range:33, atkCd:0.36,proj:'chain', chain:10,color:'#a0f2ff', cost:{gold:1120,wood:620} },
          10:{ dmg:220,range:35, atkCd:0.34,proj:'chain', chain:12,color:'#ffffff', cost:{gold:1450,wood:800} } },
  flame:  { 2:{ dmg:14, range:14, atkCd:0.35,proj:'flame', burn:6,  color:'#ff7a2a', cost:{gold:130,wood:70} },
           3:{ dmg:20, range:16, atkCd:0.3, proj:'flame', burn:9,  color:'#ff5a14', cost:{gold:180,wood:100} },
           4:{ dmg:28, range:18, atkCd:0.28,proj:'flame', burn:13, color:'#ff4a0a', cost:{gold:250,wood:140} },
           5:{ dmg:38, range:20, atkCd:0.25,proj:'flame', burn:18, color:'#ff3a04', cost:{gold:340,wood:200} },
           6:{ dmg:52, range:21, atkCd:0.24,proj:'flame', burn:24, color:'#ff3300', cost:{gold:470,wood:270} },
           7:{ dmg:70, range:22, atkCd:0.23,proj:'flame', burn:31, color:'#ff2c00', cost:{gold:630,wood:360} },
           8:{ dmg:92, range:23, atkCd:0.22,proj:'flame', burn:39, color:'#ff2600', cost:{gold:840,wood:480} },
           9:{ dmg:120,range:24, atkCd:0.21,proj:'flame', burn:50, color:'#ff2000', cost:{gold:1100,wood:620} },
          10:{ dmg:155,range:26, atkCd:0.2, proj:'flame', burn:64, color:'#ff1500', cost:{gold:1420,wood:800} } },
  // FROST — control tower: low damage, but every hit CHILLS the target (slow = speed multiplier; lower = slower).
  // Higher levels slow harder & longer — pairs with cannon/tesla to hold a clump while they finish it.
  frost:  { 2:{ dmg:12, range:22, atkCd:1.1, proj:'frost', slow:0.62, slowT:1.6, color:'#9fe8ff', cost:{gold:130,wood:70} },
           3:{ dmg:18, range:23, atkCd:1.05,proj:'frost', slow:0.58, slowT:1.8, color:'#bfeeff', cost:{gold:180,wood:100} },
           4:{ dmg:26, range:24, atkCd:1.0, proj:'frost', slow:0.54, slowT:2.0, color:'#cff4ff', cost:{gold:250,wood:140} },
           5:{ dmg:36, range:25, atkCd:0.95,proj:'frost', slow:0.50, slowT:2.2, color:'#dffaff', cost:{gold:340,wood:200} },
           6:{ dmg:50, range:26, atkCd:0.9, proj:'frost', slow:0.46, slowT:2.4, color:'#e6fbff', cost:{gold:470,wood:270} },
           7:{ dmg:68, range:27, atkCd:0.85,proj:'frost', slow:0.42, slowT:2.6, color:'#ecffff', cost:{gold:630,wood:360} },
           8:{ dmg:90, range:28, atkCd:0.8, proj:'frost', slow:0.38, slowT:2.8, color:'#f2ffff', cost:{gold:840,wood:480} },
           9:{ dmg:118,range:29, atkCd:0.75,proj:'frost', slow:0.34, slowT:3.0, color:'#f8ffff', cost:{gold:1100,wood:620} },
          10:{ dmg:150,range:30, atkCd:0.7, proj:'frost', slow:0.30, slowT:3.2, color:'#ffffff', cost:{gold:1420,wood:800} } },
  // SNIPER — extreme range, heavy single-target hits, slow reload. The anti-boss / anti-brute pick;
  // pair with the 'Strongest' target mode to snipe the biggest threat from across the map.
  sniper: { 2:{ dmg:70,  range:32, atkCd:1.8, proj:'arrow', color:'#b6ff7a', cost:{gold:150,wood:80} },
           3:{ dmg:115, range:33, atkCd:1.75,proj:'arrow', color:'#c2ff8a', cost:{gold:200,wood:110} },
           4:{ dmg:175, range:34, atkCd:1.7, proj:'arrow', color:'#ccff96', cost:{gold:280,wood:150} },
           5:{ dmg:255, range:35, atkCd:1.65,proj:'arrow', color:'#d6ffa6', cost:{gold:380,wood:210} },
           6:{ dmg:355, range:36, atkCd:1.6, proj:'arrow', color:'#deffb4', cost:{gold:520,wood:290} },
           7:{ dmg:480, range:37, atkCd:1.55,proj:'arrow', color:'#e6ffc2', cost:{gold:700,wood:390} },
           8:{ dmg:640, range:38, atkCd:1.5, proj:'arrow', color:'#eeffd0', cost:{gold:920,wood:510} },
           9:{ dmg:840, range:39, atkCd:1.45,proj:'arrow', color:'#f6ffe0', cost:{gold:1200,wood:660} },
          10:{ dmg:1100,range:41, atkCd:1.4, proj:'arrow', color:'#ffffff', cost:{gold:1550,wood:860} } },
  // BEACON — a support pylon: does NOT shoot (dmg 0), instead AMPLIFIES the damage of nearby friendly towers. Place at the heart of a tower cluster.
  beacon: { 2:{ dmg:0, range:16, atkCd:1, amp:0.18, color:'#7affb0', cost:{gold:120,wood:70} },
            3:{ dmg:0, range:18, atkCd:1, amp:0.26, color:'#8affbc', cost:{gold:180,wood:110} },
            4:{ dmg:0, range:20, atkCd:1, amp:0.34, color:'#9affc8', cost:{gold:260,wood:160} },
            5:{ dmg:0, range:22, atkCd:1, amp:0.44, color:'#aaffd4', cost:{gold:380,wood:230} } },
};
export const TOWER_BRANCHES = ['cannon','tesla','flame','frost','sniper','beacon'];
// garrison: shelter combat units inside a tower — each adds damage to the tower's shots
export const TOWER_GARRISON = 3;     // max units inside a tower
export const GARRISON_DMG = 9;       // +damage per garrisoned unit

// veterancy: kills thresholds → rank; each rank multiplies hp & dmg
// veterancy ranks from accumulated DAMAGE DEALT (not kill count): Veteran/Elite/Champion
export const VET = { thresholds:[300,800,1600], hpMul:1.18, dmgMul:1.16, names:['','Veteran','Elite','Champion'] };

// building stats: hp, gold, wood, build(s), food(provided), sight; plus a `make` key resolved in main
export const BUILDING = {
  keep:     { hp:1400, gold:400, wood:200, build:40, food:12, sight:60, label:'Town Hall' },
  barracks: { hp:900,  gold:160, wood:40,  build:26, food:0,  sight:30, label:'Barracks' },
  farm:     { hp:420,  gold:80,  wood:20,  build:18, food:10, sight:20, label:'Farm' },
  forge:    { hp:700,  gold:140, wood:60,  build:24, food:0,  sight:20, label:'Forge' },
  tower:    { hp:650,  gold:130, wood:50,  build:20, food:0,  sight:34, dmg:22, range:24, atkCd:1.0, label:'Tower' },
  spire:    { hp:760,  gold:180, wood:90,  build:28, food:0,  sight:26, label:'Arcane Spire' },
  wall:     { hp:500,  gold:30,  wood:30,  build:8,  food:0,  sight:8,  label:'Wall' },
  gate:     { hp:520,  gold:40,  wood:40,  build:10, food:0,  sight:8,  label:'Gate' },
  shrine:   { hp:600,  gold:150, wood:80,  build:24, food:0,  sight:24, label:'Shrine of Vigor', healAura:{ range:14, hps:6 } },   // defensive anchor — passively regenerates nearby friendly units
  merchant: { hp:3000, gold:0,   wood:0,   build:1,  food:0,  sight:26, label:'Mystic Merchant', shop:true },
};

// what each producer can train / build
export const TRAINS = {
  keep:     ['worker'],
  barracks: ['soldier','pikeman','raider','banneret','dreadhorn','berserker','glaivedancer','legionnaire','archer','knight','halberdier','catapult','ballista','champion'],
  spire:    ['mage','cleric','galewing'],
};
export const BUILDS = ['keep','barracks','farm','forge','tower','spire','shrine','wall','gate'];

export const START = {
  [PLAYER]: { gold:500, wood:300 },
  [ENEMY]:  { gold:600, wood:400 },
};

// difficulty: scales the enemy's economy, training speed, wave aggression, and passive income.
// recruit/veteran are CAMPAIGN-only steps (kept out of DIFF_PICKS): every chapter's intended curve
// is recruit → captain → captain → veteran → warlord — without these keys setDifficulty silently
// coerced both to captain, flattening missions 1 and 4 of all three campaigns.
// botReactMul scales the MOBA hero-bot decision tick (lower = faster reactions / sharper micro);
// botKite enables ranged-hero stutter-step kiting (captain+). Both default safely if a preset omits them.
export const DIFFICULTY = {
  recruit:  { label:'Recruit',  gold:300, wood:180, trainMul:1.6,  waveMul:1.5,  income:0, botReactMul:1.7,  botKite:false, workers:5,  desc:'Gentle — a green, slow enemy' },
  skirmish: { label:'Skirmish', gold:400, wood:250, trainMul:1.35, waveMul:1.3,  income:0, botReactMul:1.4,  botKite:false, workers:6,  desc:'Relaxed — a weaker, slower enemy' },
  captain:  { label:'Captain',  gold:600, wood:400, trainMul:1.0,  waveMul:1.0,  income:0, botReactMul:1.0,  botKite:true,  workers:8,  desc:'A balanced, fair challenge' },
  veteran:  { label:'Veteran',  gold:780, wood:520, trainMul:0.82, waveMul:0.85, income:3, botReactMul:0.78, botKite:true,  workers:10, desc:'Hard — a richer, quicker enemy' },
  warlord:  { label:'Warlord',  gold:950, wood:650, trainMul:0.68, waveMul:0.7,  income:7, botReactMul:0.6,  botKite:true,  workers:12, desc:'Brutal — richer, faster, relentless' },
};
export const DIFF_PICKS = ['skirmish','captain','warlord'];
// race-exclusive units: trainable ONLY by this race (queueTrain gate + hud filters the button away)
export const RACE_LOCK = { berserker:'orc', glaivedancer:'elf', legionnaire:'human' };

// adaptive AI: counter the player's dominant armour type (per ARMOR_MUL), + defensive tower limits
export const COUNTER_PICK = { heavy:'mage', light:'archer', medium:'knight', fortified:'catapult' };
export const TOWER_BUILD_CHANCE = 0.5;
export const MAX_TOWERS = 5;

export const NODE_AMOUNT = { gold: 6000, wood: 1500 };
export const GATHER = { amount: 10, time: 1.4, capDist: 3.5 };

// ---- counter system: attack type vs armour type multipliers (WC3-flavoured) ----
export const ATK_TYPE = { worker:'normal', soldier:'normal', pikeman:'pierce', raider:'normal', berserker:'normal', glaivedancer:'normal', legionnaire:'normal', banneret:'normal', dreadhorn:'normal', knight:'normal', halberdier:'pierce', champion:'normal', archer:'pierce', mage:'magic', catapult:'siege', ballista:'siege', cleric:'magic', galewing:'pierce', hero:'normal', creep:'normal', behemoth:'siege', golem:'siege' };
export const ARMOR    = { worker:'light',  soldier:'medium', pikeman:'medium', raider:'light',  berserker:'medium', glaivedancer:'light',  legionnaire:'medium',  banneret:'heavy', dreadhorn:'medium', knight:'heavy', halberdier:'medium', champion:'heavy', archer:'light',  mage:'light', catapult:'medium', ballista:'medium', cleric:'light', galewing:'light', hero:'heavy', creep:'medium', behemoth:'heavy', golem:'heavy' };
export const ARMOR_MUL = {
  normal: { light:1.0,  medium:1.0,  heavy:1.0,  fortified:0.7 },
  pierce: { light:1.5,  medium:1.0,  heavy:0.65, fortified:0.5 },
  magic:  { light:1.25, medium:1.0,  heavy:1.4,  fortified:0.5 },
  siege:  { light:0.7,  medium:0.85, heavy:0.8,  fortified:1.6 },
};
export const TOWER_ATK = { dart:'pierce', cannon:'siege', tesla:'magic', flame:'magic', frost:'magic', sniper:'pierce', beacon:'magic' };

// ---- tech tiers: keep → Fortress → Castle (gates higher units) ----
export const TIER_REQ = { worker:1, soldier:1, pikeman:1, archer:1, hero:1, raider:2, berserker:2, glaivedancer:2, legionnaire:2, banneret:2, dreadhorn:2, knight:2, halberdier:2, mage:2, cleric:2, galewing:2, catapult:3, ballista:3, champion:3 };
export const KEEP_UP  = { 2:{ gold:220, wood:120, time:28, label:'Fortress' }, 3:{ gold:380, wood:240, time:42, label:'Castle' } };

// ---- forge research: weapon/armour upgrades applied army-wide ----
export const FORGE_UP = {
  weapon: [ {gold:100,wood:40,time:18}, {gold:170,wood:80,time:28}, {gold:240,wood:130,time:38} ],
  armor:  [ {gold:100,wood:40,time:18}, {gold:170,wood:80,time:28}, {gold:240,wood:130,time:38} ],
  // "Sharpened Edge" counter doctrine — each level boosts damage ONLY on super-effective (counter) hits, so it rewards fielding the right counter units
  edge:   [ {gold:130,wood:70,time:24}, {gold:210,wood:120,time:34}, {gold:300,wood:170,time:44} ],
  weaponBonus: 4, armorBonus: 2, edgeBonus: 0.12,   // per level: +dmg / -incoming / +% on counter hits
};
export const SELL_REFUND = 0.5;

// per-building upgrades for the buildings that lack their own system (keep=tiers, tower=branches,
// forge/spire=research already). `army` = one-time global boost; `self` = boosts this building only.
export const BUILDING_UP = {
  barracks: [
    { key:'drill',  name:'Drill Grounds', icon:'⛨', gold:150, wood:70, time:22, army:{ hp:35 },    desc:'+35 HP to all your fighters' },
    { key:'banner', name:'War Banner',    icon:'⚑', gold:180, wood:90, time:28, army:{ speed:1.6 }, desc:'+1.6 move speed to your army' },
  ],
  farm:  [
    { key:'g1', name:'Granary I',   icon:'≋', gold:90,  wood:50,  time:16,          self:{ food:8 },  desc:'+8 max supply (more units)' },
    { key:'g2', name:'Granary II',  icon:'≋', gold:140, wood:80,  time:22, req:'g1', self:{ food:10 }, desc:'+10 max supply (needs Granary I)' },
    { key:'g3', name:'Granary III', icon:'≋', gold:200, wood:120, time:28, req:'g2', self:{ food:12 }, desc:'+12 max supply (needs Granary II)' },
  ],
  wall:  [ { key:'reinf',   name:'Reinforce', icon:'▮', gold:40, wood:40, time:9,  self:{ hpMul:1.6 }, desc:'+60% wall HP' } ],
  gate:  [ { key:'portc',   name:'Portcullis',icon:'╫', gold:50, wood:40, time:11, self:{ hpMul:1.6 }, desc:'+60% gate HP' } ],
  shrine:[ { key:'sanctuary', name:'Sanctuary', icon:'⛩', gold:180, wood:120, time:26, self:{ healAura:{ range:18, hps:11 }, hpMul:1.4 }, desc:'Sanctuary: wider, stronger heal aura (range 18 · +11 hp/s)' } ],
};

// ---- Arcane Spire research: empowers caster units (parallels the Forge) ----
export const SPIRE_UP = {
  arcane: [ {gold:130,wood:70,time:26}, {gold:210,wood:120,time:38} ],   // +dmg to Mage & Galewing
  divine: [ {gold:120,wood:60,time:24}, {gold:200,wood:110,time:36} ],   // +heal to Cleric
  arcaneBonus: 9, divineBonus: 16, max: 2,
};

// ---- hero ARTIFACTS: bought at the Merchant, dropped by neutral monsters, or looted from slain enemy heroes ----
// slot: 'weapon' | 'armor' | 'trinket' (for shop grouping + future per-slot rules). Stat fields are all optional &
// additive: dmg, hp(+maxHp), speed, range, lifesteal(0..1), crit(0..1), regen(hp/sec). Equipped into ITEM_MAX slots.
export const ITEMS = {
  // — weapons (offense) —
  dagger:     { name:'Shadow Dagger',  icon:'🗡', slot:'weapon', dmg:6,  speed:1, crit:0.08,  cost:200, desc:'+6 dmg · +1 spd · +8% crit' },
  warblade:   { name:'War Blade',      icon:'⚔',  slot:'weapon', dmg:10,            cost:240, desc:'+10 attack damage' },
  longbow:    { name:'Elven Longbow',  icon:'🏹', slot:'weapon', dmg:8,  range:3,   cost:300, desc:'+8 dmg · +3 attack range' },
  broadaxe:   { name:'Broadaxe',       icon:'🪓', slot:'weapon', dmg:18, speed:-1,  cost:340, desc:'+18 dmg · −1 spd' },
  warhammer:  { name:'War Hammer',     icon:'🔨', slot:'weapon', dmg:15, hp:60,     cost:360, desc:'+15 dmg · +60 HP' },
  katar:      { name:'Reaver Katar',   icon:'🔪', slot:'weapon', dmg:9,  lifesteal:0.12, cost:380, desc:'+9 dmg · 12% lifesteal' },
  trident:    { name:'Storm Trident',  icon:'🔱', slot:'weapon', dmg:11, range:2,   cost:340, desc:'+11 dmg · +2 range' },
  riftglaive: { name:'Rift Glaive',    icon:'💠', slot:'weapon', dmg:13, crit:0.12, cost:440, desc:'+13 dmg · +12% crit' },
  // — armor (defense) —
  helm:       { name:'Iron Helm',      icon:'⛑',  slot:'armor',  hp:90,             cost:150, desc:'+90 max HP' },
  aegis:      { name:'Aegis',          icon:'⛨',  slot:'armor',  hp:140,            cost:220, desc:'+140 max HP' },
  towershield:{ name:'Tower Shield',   icon:'🛡', slot:'armor',  hp:160, speed:-0.5,cost:300, desc:'+160 HP · −0.5 spd' },
  bulwark:    { name:'Bulwark',        icon:'🔰', slot:'armor',  hp:180, regen:2,   cost:340, desc:'+180 HP · regen 2/s' },
  platemail:  { name:'Plate Armor',    icon:'🦺', slot:'armor',  hp:240, speed:-0.5,cost:400, desc:'+240 HP · −0.5 spd' },
  // — trinkets (utility) —
  swiftboots: { name:'Swift Boots',    icon:'👢', slot:'trinket',speed:2,           cost:180, desc:'+2 move speed' },
  windcloak:  { name:'Wind Cloak',     icon:'🧥', slot:'trinket',speed:3,           cost:260, desc:'+3 move speed' },
  bloodgem:   { name:'Blood Gem',      icon:'🩸', slot:'trinket',dmg:5, hp:80,      cost:280, desc:'+5 dmg · +80 HP' },
  ring:       { name:'Ring of Might',  icon:'💍', slot:'trinket',dmg:7,             cost:220, desc:'+7 attack damage' },
  amulet:     { name:'Vitality Amulet',icon:'📿', slot:'trinket',hp:110, regen:3,   cost:300, desc:'+110 HP · regen 3/s' },
  manaorb:    { name:'Arcane Orb',     icon:'🔮', slot:'trinket',dmg:12,            cost:340, desc:'+12 spell/attack power' },
  vampfang:   { name:'Vampiric Fang',  icon:'🦷', slot:'trinket',lifesteal:0.2,     cost:400, desc:'20% lifesteal' },
  powercrystal:{name:'Power Crystal',  icon:'💎', slot:'trinket',dmg:10, crit:0.12, cost:460, desc:'+10 dmg · +12% crit' },
  phoenix:    { name:'Phoenix Plume',  icon:'🪶', slot:'trinket',speed:1, regen:4,  cost:320, desc:'+1 spd · regen 4/s' },
  warcrown:   { name:"Warlord's Crown",icon:'👑', slot:'trinket',dmg:8, hp:130,     cost:500, desc:'+8 dmg · +130 HP' },
  // — arcane / extra components —
  arcaneboots:{ name:'Arcane Boots',   icon:'🥾', slot:'trinket',speed:2, mana:130, manaReg:4, cost:240, desc:'+2 spd · +130 mana · +4 mana/s' },
  voidcore:   { name:'Void Core',      icon:'🌀', slot:'trinket',dmg:14, mana:90,            cost:380, desc:'+14 power · +90 mana' },
  frostplate: { name:'Frost Plate',    icon:'🧊', slot:'armor',  hp:150, regen:3,           cost:300, desc:'+150 HP · regen 3/s' },
  berserkaxe: { name:'Berserker Axe',  icon:'🪚', slot:'weapon', dmg:17, speed:1, lifesteal:0.1, cost:430, desc:'+17 dmg · +1 spd · 10% lifesteal' },
  // — attack-speed (aspd = % faster attacks) & extra components —
  fervorblade:{ name:'Fervor Blade',   icon:'🗡', slot:'weapon', dmg:8,  aspd:0.35,           cost:300, desc:'+8 dmg · +35% attack speed' },
  huntspear:  { name:'Hunter Spear',   icon:'🔱', slot:'weapon', dmg:14, aspd:0.22, lifesteal:0.08, cost:430, desc:'+14 dmg · +22% attack speed · 8% lifesteal' },
  runestaff:  { name:'Rune Staff',     icon:'📜', slot:'trinket',dmg:20, mana:120, manaReg:3, cost:520, desc:'+20 power · +120 mana · +3 mana/s' },
  packtotem:  { name:'Pack Totem',     icon:'🪬', slot:'trinket',hp:150, dmg:10, regen:2,     cost:360, desc:'+150 HP · +10 power · regen 2/s' },
  // — boss loot —
  riftcrown:  { name:'Riftcrown',      icon:'☄',  slot:'trinket',dmg:18, hp:260, speed:1, lifesteal:0.1, crit:0.1, boss:true, desc:'BOSS: +18 dmg, +260 HP, +1 spd, lifesteal+crit' },
  // — RECIPES (combine two owned components at the shop for a discount; frees an inventory slot) —
  bloodreaver:  { name:'Bloodreaver',   icon:'🩸', slot:'weapon',  dmg:24, lifesteal:0.26, crit:0.10, cost:740,  recipe:{ from:['katar','warblade'],    combine:120 }, desc:'RECIPE Katar + War Blade · +24 dmg · 26% lifesteal · +10% crit' },
  juggernaut:   { name:'Juggernaut',    icon:'🪓', slot:'weapon',  dmg:30, hp:120,                    cost:860,  recipe:{ from:['broadaxe','warhammer'],combine:160 }, desc:'RECIPE Broadaxe + War Hammer · +30 dmg · +120 HP' },
  stormcaller:  { name:'Stormcaller',   icon:'🔱', slot:'weapon',  dmg:26, range:4, crit:0.08,        cost:900,  recipe:{ from:['trident','manaorb'],   combine:220 }, desc:'RECIPE Trident + Arcane Orb · +26 dmg · +4 range · +8% crit' },
  sentinelplate:{ name:'Sentinel Plate',icon:'🛡', slot:'armor',   hp:380, regen:4, speed:-0.5,       cost:900,  recipe:{ from:['platemail','bulwark'], combine:160 }, desc:'RECIPE Plate + Bulwark · +380 HP · regen 4/s' },
  phantomstep:  { name:'Phantom Step',  icon:'👢', slot:'trinket', dmg:14, speed:4, crit:0.12,        cost:880,  recipe:{ from:['riftglaive','windcloak'],combine:180 }, desc:'RECIPE Rift Glaive + Wind Cloak · +14 dmg · +4 spd · +12% crit' },
  warlordheart: { name:'Warlord Heart', icon:'❤', slot:'trinket', dmg:16, hp:300, lifesteal:0.12,    cost:1020, recipe:{ from:['warcrown','vampfang'], combine:120 }, desc:'RECIPE Crown + Fang · +16 dmg · +300 HP · 12% lifesteal' },
  archmagestaff:{ name:'Archmage Staff', icon:'🔱', slot:'trinket', dmg:30, mana:200, crit:0.06,       cost:850,  recipe:{ from:['manaorb','voidcore'],  combine:160 }, desc:'RECIPE Arcane Orb + Void Core · +30 power · +200 mana · +6% crit' },
  juggerheart:  { name:'Juggernaut Heart',icon:'💗',slot:'armor',  dmg:22, hp:360, lifesteal:0.14,    cost:1020, recipe:{ from:['frostplate','berserkaxe'],combine:160 }, desc:'RECIPE Frost Plate + Berserker Axe · +22 dmg · +360 HP · 14% lifesteal' },
  tempestblade: { name:'Tempest Blade', icon:'🌪', slot:'weapon',  dmg:18, aspd:0.5, crit:0.08,       cost:850,  recipe:{ from:['fervorblade','katar'], combine:170 }, desc:'RECIPE Fervor Blade + Katar · +18 dmg · +50% atk speed · +8% crit' },
  soulharvest:  { name:'Soul Harvest',  icon:'💜', slot:'trinket', dmg:24, mana:140, lifesteal:0.12,   cost:950,  recipe:{ from:['runestaff','bloodgem'],combine:150 }, desc:'RECIPE Rune Staff + Blood Gem · +24 power · +140 mana · 12% lifesteal' },
  voidreaver:   { name:'Voidreaver',    icon:'🌑', slot:'weapon',  dmg:32, crit:0.18, lifesteal:0.18, speed:1, cost:1080, recipe:{ from:['berserkaxe','powercrystal'], combine:190 }, desc:'RECIPE Berserker Axe + Power Crystal · +32 dmg · +18% crit · 18% lifesteal · +1 spd' },
};
// shop recipe tab (build paths) — order shown in the merchant UI
export const RECIPE_ITEMS = ['bloodreaver','juggernaut','stormcaller','sentinelplate','phantomstep','warlordheart','archmagestaff','juggerheart','tempestblade','soulharvest','voidreaver'];
// drop pool from neutral monsters + slain enemy heroes (excludes the boss-only Riftcrown)
export const ITEM_DROPS = ['dagger','warblade','longbow','broadaxe','warhammer','katar','trident','riftglaive',
  'helm','aegis','towershield','bulwark','platemail','swiftboots','windcloak','bloodgem','ring','amulet','manaorb','vampfang','powercrystal','phoenix','warcrown',
  'voidcore','frostplate','berserkaxe','huntspear','runestaff','packtotem'];
export const ITEM_DROP_CHANCE = 0.28;
export const ITEM_MAX = 6;

// ---- Mystic Merchant (neutral shop): a hero standing nearby buys items / hires mercenaries ----
export const SHOP_ITEMS = ['dagger','warblade','longbow','broadaxe','warhammer','katar','trident','riftglaive',
  'helm','aegis','towershield','bulwark','platemail','swiftboots','windcloak','bloodgem','ring','amulet','manaorb','vampfang','powercrystal','warcrown',
  'arcaneboots','voidcore','frostplate','berserkaxe','fervorblade','huntspear','runestaff','packtotem'];
export const SHOP_MERCS = [
  { type:'soldier', gold:130 }, { type:'archer', gold:160 }, { type:'knight', gold:220 },
];
export const SHOP_RANGE = 22;

// active/consumable items the hero buys at the Merchant and triggers from its command card
export const ACTIVES = {
  potion: { name:'Healing Potion', icon:'🧪', cost:120, charges:2, heal:320,  desc:'Instantly heal 320 HP (2 charges)' },
  scroll: { name:'Town Portal',    icon:'🌀', cost:150, cd:35,                desc:'Teleport your hero to your Town Hall (35s cd)' },
  blink:  { name:'Blink Charm',    icon:'✦', cost:260, cd:14, range:34,       desc:'Blink your hero a short distance (14s cd)' },
  observerward: { name:'Observer Ward', icon:'👁', cost:75, charges:2, ward:'observer', sight:36, life:120, desc:'Place a ward that reveals an area for 120s (2 charges)' },
  sentryward:   { name:'Sentry Ward',   icon:'🔭', cost:55, charges:2, ward:'sentry',   sight:22, life:90,  desc:'Reveals & destroys nearby enemy wards for 90s (2 charges)' },
  glyph:        { name:'Glyph of Sundering', icon:'🌟', cost:600, cd:60, invuln:2.5,    desc:'Become INVULNERABLE for 2.5s & cleanse slows/burns (60s cd)' },
  forcestaff:   { name:'Force Staff',   icon:'🌬', cost:320, cd:16, radius:9, push:11, heal:60, desc:'Shove nearby enemies away & heal yourself (16s cd)' },
  soulbolt:     { name:'Soul Bolt',     icon:'⚡', cost:280, cd:10, range:26, dmg:240,           desc:'Hurl a bolt at the nearest enemy for 240 magic damage (10s cd)' },
  warhorn:      { name:'War Horn',      icon:'📯', cost:300, cd:30, radius:13, haste:0.4, dmg:0.25, dur:7, desc:'Rally — nearby allies gain +25% damage & +40% attack/move speed for 7s (30s cd)' },
  fortify:      { name:'Glyph of Fortification', icon:'🛡', cost:500, cd:110, radius:44, shield:260, heal:200, desc:'Shield & heal your buildings NEAR your hero — a reactive defend-the-push tool (110s cd)' },
  cheese:       { name:'Cheese',        icon:'🧀', charges:1, shield:220, desc:'Instantly restore FULL HP + a 220 shield — a contestable Rift Lord drop' },
  smoke:        { name:'Smoke of Deceit', icon:'💨', cost:100, charges:2, cd:10, radius:16, dur:8, haste:0.3, desc:'You & nearby allied heroes turn INVISIBLE (+30% speed) for 8s — breaks on attack/cast or near an enemy hero/tower/Sentry (2 charges, 10s between)' },
};
export const SHOP_ACTIVES = ['potion','scroll','blink','soulbolt','warhorn','forcestaff','fortify','smoke','glyph','observerward','sentryward'];   // cheese is a Rift Lord drop, not sold

// ---- Permanent hero upgrades bought at the Merchant for gold (don't use item slots; persist through death) ----
// cost for the NEXT level = round(base * grow^currentLevel). `stat` is applied straight onto the live hero each buy.
export const HERO_UPGRADES = {
  might:  { name:'Might',     icon:'⚔️', stat:'dmg',   per:7,   base:150, grow:1.55, max:8, desc:'+7 attack damage' },
  vigor:  { name:'Vigor',     icon:'❤️', stat:'maxHp', per:130, base:170, grow:1.55, max:8, desc:'+130 max health' },
  guard:  { name:'Guard',     icon:'🛡️', stat:'armor', per:2.5, base:150, grow:1.5,  max:6, desc:'+2.5 armor' },
  swift:  { name:'Swiftness', icon:'🥾', stat:'speed', per:0.7, base:200, grow:1.6,  max:5, desc:'+move speed' },
  haste:  { name:'Frenzy',    icon:'⚡', stat:'aspd',  per:0.12,base:220, grow:1.6,  max:5, desc:'+12% attack speed' },
};
export const HERO_UPGRADE_KEYS = ['might','vigor','guard','swift','haste'];

// ---- GAME MODES (architecture hook for the upcoming DOTA-style maps) ----
// 'skirmish' = the current full RTS. 'moba' = hero-only lane-push: every player drives ONE hero, no workers/
// buildings to make; the map ships PRE-PLACED tower lanes + a Town Hall ("Ancient") per team; you buy artifacts
// at fountains/shops, farm neutral camps + enemy heroes for loot, and win by razing the enemy Ancient.
// The item system (24 artifacts, slots, hero-kill loot) is shared by both modes — see ITEMS / equipItem.
export const GAME_MODES = {
  skirmish: { name:'Skirmish', heroesOnly:false, canBuild:true,  lanes:0, win:'razeKeep',
              desc:'Full RTS — build, train armies, destroy the enemy Town Hall' },
  moba:     { name:'Rift Clash', heroesOnly:true, canBuild:false, lanes:3, towersPerLane:3, win:'razeAncient',
              desc:'DOTA-style — pick one hero, push 3 lanes of towers, raze the enemy Ancient. Pre-built towers + Town Halls only' },
  td:       { name:'Tower Defense', heroesOnly:false, canBuild:true, lanes:1, win:'survive',
              desc:'Build towers along the road and stop waves of monsters marching to your Core. Survive all waves!' },
  campaign: { name:'Campaign', heroesOnly:false, canBuild:true, lanes:0, win:'objectives',
              desc:'Scripted single-player missions — briefings, objectives and timed events. A story across five battles.' },
};
export const DEFAULT_MODE = 'skirmish';

// ---- capturable Arcane Obelisks: stand a unit nearby to capture; held = passive bonus ----
export const OBELISK = {
  gold:  { name:'Gold Obelisk',  icon:'⛁', color:'#f6c453', gold:6,      desc:'+6 gold/sec while you hold it' },
  war:   { name:'War Obelisk',   icon:'⚔', color:'#ff6a4a', dmgMul:1.15, desc:'+15% damage to your whole army' },
  sight: { name:'Watch Obelisk', icon:'◉', color:'#7fd0ff', sight:48,    desc:'reveals a wide area of the map' },
  merc:  { name:'Mercenary Camp', icon:'⚑', color:'#c0883a', gold:3, sight:22, merc:['soldier','soldier','archer'], mercEvery:24,
           desc:'clear its guards to claim it · +3 gold/sec and a free merc squad every 24s while held' },
};
export const OBELISK_CAP_TIME = 4;   // seconds of uncontested presence to capture
export const OBELISK_RANGE = 9;      // capture radius

// neutral monster camps respawn this many seconds after being wiped out
export const CAMP_RESPAWN = 70;
