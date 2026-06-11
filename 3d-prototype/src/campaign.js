// campaign.js — single-player CAMPAIGN: a sequence of scripted missions with objectives,
// briefings, timed triggers and per-mission win/lose. Pure-ish leaf module: it holds the
// mission DATA + objective/persistence HELPERS that operate on plain numbers, so it imports
// nothing heavy and never creates a circular dependency. main.js owns the runtime (it reads
// live entities and spawns forces), calling the pure helpers here.

// ---- mission data -----------------------------------------------------------------------
// Each mission reuses a skirmish map + the normal unit/building roster. Objective kinds:
//   razeEnemyKeep | survive(sec) | killN(n) | buildN(type,n) | haveN(type,n) | collectGold(n) | reach(x,z,r)
// Fail kinds: keepLost | timeout(sec)
// Trigger kinds (fired once when t crosses `at`): announce | reveal | spawnEnemy | reinforce
export const CAMPAIGN = [
  {
    id: 'first-light', name: 'Первый свет', subtitle: 'Долина Рассвета',
    map: 'valley', race: 'human', enemyRace: 'orc', diff: 'recruit',
    briefing: [
      'Орочьи разведчики переправились через Разлом и жгут пограничные хутора.',
      'Подними ополчение: обучи отряд, укрепи рубеж новой башней и сотри орочью заставу с лица земли.',
    ],
    player: { gold: 450, wood: 250, units: [{ type: 'soldier', n: 2 }, { type: 'worker', n: 1 }] },
    enemy:  { units: [{ type: 'soldier', n: 2 }] },
    // NB: the default base already spawns a keep, barracks, 2 towers, a forge/farm and 2 soldiers — objectives
    // must require EXPANSION beyond that starting kit, or they would auto-complete at t=0.
    objectives: [
      { id: 'army',  text: 'Собери отряд из 6 воинов', kind: 'haveN', type: 'soldier', n: 6 },
      { id: 'tower', text: 'Поставь третью сторожевую башню', kind: 'buildN', type: 'tower', n: 3 },
      { id: 'raze',  text: 'Снеси орочью Ратушу', kind: 'razeEnemyKeep' },
    ],
    fail: [{ id: 'base', text: 'Твоя Ратуша пала', kind: 'keepLost' }],
    triggers: [
      { at: 2,  kind: 'dialogue', who: 'Капитан Аэлин', color: '#7fd0ff', text: 'Командир, орки уже за рекой. Подними воинов и поставь башню на гребне — а потом мы вышибем их с заставы.' },
      { at: 25, kind: 'announce', text: '⚔ Орочьи налётчики приближаются с востока', color: '#ff9a6a' },
      { at: 26, kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }], front: 0.5 },
      { at: 90, kind: 'announce', text: '⚔ Подходит вторая волна орков', color: '#ff9a6a' },
      { at: 91, kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }, { type: 'soldier', n: 2 }], front: 0.5 },
    ],
  },
  {
    id: 'hold-the-pass', name: 'Удержать перевал', subtitle: 'Железный проход',
    map: 'ironpass', race: 'human', enemyRace: 'orc', diff: 'captain',
    briefing: [
      'Орда хлынула в Железный проход. За твоей спиной — беззащитные деревни.',
      'Держи перевал три минуты, пока подходит королевская конница. Ратуша НЕ должна пасть.',
    ],
    player: { gold: 700, wood: 400, units: [{ type: 'soldier', n: 4 }, { type: 'archer', n: 2 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 3 }] },
    protect: [{ type: 'cleric', label: 'Беженцы', dx: -6, dz: -6 }],   // a column of refugees sheltering at your keep — keep them alive
    objectives: [
      { id: 'hold', text: 'Удержать перевал 180 секунд', kind: 'survive', sec: 180 },
    ],
    fail: [{ id: 'base', text: 'Твоя Ратуша пала', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Старейшина Бром', color: '#cda6e8', text: 'Беженцы за твоей спиной, командир. Если орда прорвётся к ним — всё было зря. Держись три минуты, конница уже в пути.' },
      { at: 20,  kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }], front: 0.6 },
      { at: 55,  kind: 'announce', text: '⚔ Накатывает новая волна', color: '#ff9a6a' },
      { at: 56,  kind: 'spawnEnemy', units: [{ type: 'raider', n: 4 }, { type: 'soldier', n: 2 }], front: 0.6 },
      { at: 95,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 4 }, { type: 'pikeman', n: 2 }], front: 0.6 },
      { at: 110, kind: 'reinforce', text: '🐎 Подкрепление: рыцари!', units: [{ type: 'knight', n: 3 }], gold: 200 },
      { at: 140, kind: 'announce', text: '☠ Последний штурм орды!', color: '#ff6a6a' },
      { at: 141, kind: 'spawnEnemy', units: [{ type: 'raider', n: 5 }, { type: 'behemoth', n: 1 }], front: 0.6 },
    ],
  },
  {
    id: 'gold-rush', name: 'Золотая лихорадка', subtitle: 'Прииски Эльдары',
    map: 'goldrush', race: 'human', enemyRace: 'elf', diff: 'captain',
    briefing: [
      'Эльфы Эльдары захватили золотые жилы. Без казны войну не выиграть.',
      'Накопи 1500 золота, выстрой армию и выбей эльфов с приисков.',
    ],
    player: { gold: 500, wood: 300, units: [{ type: 'worker', n: 3 }, { type: 'soldier', n: 2 }] },
    enemy:  { units: [{ type: 'archer', n: 3 }] },
    objectives: [
      { id: 'gold', text: 'Накопи 1500 золота', kind: 'collectGold', n: 1500 },
      { id: 'raze', text: 'Снеси эльфийскую Ратушу', kind: 'razeEnemyKeep' },
      { id: 'farms', text: 'Отстрой 2 фермы', kind: 'buildN', type: 'farm', n: 2, optional: true, reward: { gold: 300 } },
    ],
    fail: [{ id: 'base', text: 'Твоя Ратуша пала', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Казначей Орин', color: '#ffd24a', text: 'Золото решает эту войну, командир. Качай экономику — и отстрой пару ферм, казна потом отблагодарит.' },
      { at: 45,  kind: 'announce', text: '🏹 Эльфийские лучники щиплют твои фланги', color: '#ffb088' },
      { at: 46,  kind: 'spawnEnemy', units: [{ type: 'archer', n: 3 }], front: 0.45 },
      { at: 120, kind: 'spawnEnemy', units: [{ type: 'archer', n: 3 }, { type: 'raider', n: 2 }], front: 0.45 },
    ],
  },
  {
    id: 'the-siege', name: 'Осада', subtitle: 'Рубеж Фронтира',
    map: 'frontier', race: 'human', enemyRace: 'orc', diff: 'veteran',
    briefing: [
      'Орочий вождь укрепил цитадель на Фронтире. Это сердце его власти.',
      'Перемели орочью армию — не меньше 25 врагов — и сравняй цитадель с землёй.',
    ],
    player: { gold: 800, wood: 450, units: [{ type: 'soldier', n: 4 }, { type: 'knight', n: 2 }, { type: 'archer', n: 2 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 4 }, { type: 'raider', n: 2 }] },
    objectives: [
      { id: 'cull', text: 'Уничтожь 25 орков', kind: 'killN', n: 25 },
      { id: 'raze', text: 'Разрушь орочью цитадель (Ратушу)', kind: 'razeEnemyKeep' },
      { id: 'purge', text: 'Перебей 40 орков (бонус)', kind: 'killN', n: 40, optional: true, reward: { gold: 400 } },
    ],
    fail: [{ id: 'base', text: 'Твоя Ратуша пала', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Вождь Гром', color: '#ff7a4a', text: 'Жалкий человечишка! Ты приполз к МОЕЙ цитадели? Мои бегемоты сотрут твою армию в пыль. Подходи и умри!' },
      { at: 35,  kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }], front: 0.55 },
      { at: 80,  kind: 'announce', text: '⚔ Орки идут в контратаку', color: '#ff9a6a' },
      { at: 81,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }, { type: 'behemoth', n: 1 }], front: 0.55 },
      { at: 150, kind: 'reinforce', text: '🐎 Подкрепление с тыла', units: [{ type: 'knight', n: 2 }, { type: 'cleric', n: 1 }] },
    ],
  },
  {
    id: 'riftfall', name: 'Падение Разлома', subtitle: 'Последний рубеж',
    map: 'duel', race: 'human', enemyRace: 'orc', diff: 'warlord',
    briefing: [
      'Разлом вот-вот поглотит королевство. Орда стоит между тобой и его сердцем.',
      'Выстой против трёх валов орды и обрушь вражескую Ратушу. Это решит исход войны.',
    ],
    player: { gold: 900, wood: 500, units: [{ type: 'knight', n: 3 }, { type: 'soldier', n: 3 }, { type: 'archer', n: 3 }, { type: 'cleric', n: 1 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 4 }, { type: 'raider', n: 3 }, { type: 'pikeman', n: 2 }] },
    objectives: [
      { id: 'survive3', text: 'Переживи 3 вала орды', kind: 'killN', n: 35 },
      { id: 'raze',     text: 'Обрушь Ратушу Орды', kind: 'razeEnemyKeep' },
    ],
    fail: [{ id: 'base', text: 'Твоя Ратуша пала', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Капитан Аэлин', color: '#7fd0ff', text: 'Это конец пути, командир. За этим валом — сердце Разлома. Выстоим три вала орды и обрушим их Ратушу — или падём здесь все.' },
      { at: 30,  kind: 'announce', text: '☠ Первый вал орды', color: '#ff6a6a' },
      { at: 31,  kind: 'spawnEnemy', units: [{ type: 'raider', n: 4 }, { type: 'soldier', n: 2 }], front: 0.6 },
      { at: 85,  kind: 'announce', text: '☠ Второй вал — ведёт бегемот', color: '#ff6a6a' },
      { at: 86,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 4 }, { type: 'behemoth', n: 1 }], front: 0.6 },
      { at: 100, kind: 'reinforce', text: '🐎 Королевская конница прибыла', units: [{ type: 'knight', n: 3 }] },
      { at: 150, kind: 'dialogue', who: 'Вождь Гром', color: '#ff7a4a', text: 'НЕВОЗМОЖНО! Вся орда — на этого одного человека! РАЗОРВИТЕ ЕГО!' },
      { at: 151, kind: 'announce', text: '☠ Третий вал — всё или ничего!', color: '#ff6a6a' },
      { at: 152, kind: 'spawnEnemy', units: [{ type: 'raider', n: 5 }, { type: 'pikeman', n: 3 }, { type: 'behemoth', n: 1 }], front: 0.6 },
    ],
  },
];

// ---- progress persistence ----------------------------------------------------------------
const LS_KEY = 'so_campaign_v1';
export function campaignProgress(){
  try { const v = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); return Array.isArray(v.done) ? v.done : []; }
  catch { return []; }
}
export function markMissionComplete(id){
  try {
    const done = campaignProgress();
    if (!done.includes(id)){ done.push(id); localStorage.setItem(LS_KEY, JSON.stringify({ done })); }
  } catch { /* storage may be unavailable (private mode) — progress just won't persist */ }
}
// a mission is unlocked if it's the first, or the previous mission is marked complete
export function isMissionUnlocked(idx, done){
  if (idx <= 0) return true;
  const prev = CAMPAIGN[idx - 1];
  return !!prev && done.includes(prev.id);
}

// carry-over bonus gold: optional objectives bank gold on a mission win, spent at the next mission's start
const CARRY_KEY = 'so_campaign_carry_v1';
export function campaignCarryGold(){            // PEEK only — applied at mission start; cleared/overwritten when the mission is won
  try { return Math.max(0, (+localStorage.getItem(CARRY_KEY)) || 0); } catch { return 0; }
}
export function setCampaignCarry(gold){         // overwrite — banks the new bonus AND consumes the spent carry (call with 0 to clear)
  try { localStorage.setItem(CARRY_KEY, String(Math.max(0, gold|0))); } catch { /* storage unavailable */ }
}

// ---- objectives HUD markup (pure: takes the evaluated objective snapshots) ---------------
// objs: [{ text, state:'done'|'active'|'failed', progress?:string }]
export function objectivesHTML(title, objs){
  const rows = objs.map(o => {
    const icon = o.state === 'done' ? '✓' : o.state === 'failed' ? '✕' : '○';
    const cls  = o.state === 'done' ? 'obj-done' : o.state === 'failed' ? 'obj-fail' : 'obj-active';
    const prog = o.progress ? ` <span class="obj-prog">${o.progress}</span>` : '';
    return `<div class="obj-row ${cls}"><span class="obj-ic">${icon}</span><span class="obj-tx">${o.text}${prog}</span></div>`;
  }).join('');
  return `<div class="obj-title">${title}</div>${rows}`;
}
