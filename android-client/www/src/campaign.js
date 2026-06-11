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
    map: 'ironpass', race: 'human', enemyRace: 'orc', diff: 'captain', weather: 'overcast',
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
      { at: 120, kind: 'spawnEnemy', units: [{ type: 'archer', n: 3 }, { type: 'glaivedancer', n: 2 }], front: 0.45 },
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
      { at: 81,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }, { type: 'berserker', n: 2 }, { type: 'behemoth', n: 1 }], front: 0.55 },
      { at: 150, kind: 'reinforce', text: '🐎 Подкрепление с тыла', units: [{ type: 'knight', n: 2 }, { type: 'cleric', n: 1 }] },
    ],
  },
  {
    id: 'riftfall', name: 'Падение Разлома', subtitle: 'Последний рубеж',
    map: 'duel', race: 'human', enemyRace: 'orc', diff: 'warlord', weather: 'rain', tod: 'night',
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
      { at: 152, kind: 'spawnEnemy', units: [{ type: 'raider', n: 5 }, { type: 'berserker', n: 2 }, { type: 'pikeman', n: 3 }, { type: 'behemoth', n: 1 }], front: 0.6 },
    ],
  },

  // ============ CHAPTER 2 — «Восход Орды» (Orc) ============
  {
    id: 'horde-blood', chapter: 'orc', name: 'Кровь и пепел', subtitle: 'Пепельные пустоши',
    map: 'duel', race: 'orc', enemyRace: 'human', diff: 'recruit', weather: 'overcast', tod: 'dawn',
    briefing: [
      'Люди жгут священные курганы Орды и гонят наш народ за Разлом.',
      'Собери боевую орду, напои топоры кровью и сровняй человеческую заставу с землёй.',
    ],
    player: { gold: 450, wood: 250, units: [{ type: 'worker', n: 1 }] },
    enemy:  { units: [{ type: 'soldier', n: 2 }] },
    objectives: [
      // NB: raiders are Tier-2-gated (need a Fortress) — too much friction for the intro mission, so the
      // muster objective uses T1 grunts (orc-skinned 'soldier', trainable immediately). Raiders arrive as
      // preset forces in later orc missions.
      { id: 'warband', text: 'Собери орду из 6 воинов', kind: 'haveN', type: 'soldier', n: 6 },
      { id: 'blood',   text: 'Перебей 10 людей', kind: 'killN', n: 10 },
      { id: 'raze',    text: 'Сожги человеческую Ратушу', kind: 'razeEnemyKeep' },
    ],
    fail: [{ id: 'base', text: 'Логово Орды пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,  kind: 'dialogue', who: 'Вождь Гром', color: '#ff7a4a', text: 'Кровь за кровь, Воевода! Собери налётчиков и покажи людишкам, чья это земля. ПУСТЬ ГОРИТ ВСЁ.' },
      { at: 30, kind: 'announce', text: '⚔ Люди высылают дозор', color: '#9fc2ea' },
      { at: 31, kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }], front: 0.5 },
      { at: 95, kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }, { type: 'knight', n: 1 }], front: 0.5 },
    ],
  },
  {
    id: 'horde-warcry', chapter: 'orc', name: 'Зов войны', subtitle: 'Кровавый кряж',
    map: 'frontier', race: 'orc', enemyRace: 'human', diff: 'captain',
    briefing: [
      'Шаман Орды читает руны Разлома — его песнь призовёт всю орду к войне.',
      'Защити шамана и продержись, пока обряд не завершится. Если он падёт — Орда останется без пророка.',
    ],
    player: { gold: 700, wood: 400, units: [{ type: 'raider', n: 3 }, { type: 'soldier', n: 3 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 3 }] },
    protect: [{ type: 'cleric', label: 'Шаман Орды', dx: -6, dz: -6 }],
    objectives: [
      { id: 'ritual', text: 'Защити обряд шамана 150 секунд', kind: 'survive', sec: 150 },
    ],
    fail: [{ id: 'base', text: 'Логово Орды пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Шаман Дрек', color: '#cda6e8', text: 'Духи Разлома слышат меня, Воевода… но людям не по нраву наша песнь. Прикрой меня, пока руны не вспыхнут.' },
      { at: 22,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }], front: 0.6 },
      { at: 60,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }, { type: 'knight', n: 2 }], front: 0.6 },
      { at: 100, kind: 'reinforce', text: '🪓 Орда отвечает на зов: бегемот!', units: [{ type: 'behemoth', n: 1 }, { type: 'raider', n: 2 }] },
      { at: 130, kind: 'announce', text: '☠ Люди бросают всё на шамана!', color: '#ff6a6a' },
      { at: 131, kind: 'spawnEnemy', units: [{ type: 'soldier', n: 4 }, { type: 'knight', n: 2 }], front: 0.65 },
    ],
  },
  {
    id: 'horde-plunder', chapter: 'orc', name: 'Костяной курган', subtitle: 'Эльфийские прииски',
    map: 'goldrush', race: 'orc', enemyRace: 'elf', diff: 'captain',
    briefing: [
      'Эльфы стерегут золото предков на Костяном кургане. Орде нужна военная казна.',
      'Награбь 1500 золота и сожги эльфийский оплот. Чем больше эльфов падёт — тем богаче трофеи.',
    ],
    player: { gold: 500, wood: 300, units: [{ type: 'worker', n: 3 }, { type: 'raider', n: 2 }] },
    enemy:  { units: [{ type: 'archer', n: 3 }] },
    objectives: [
      { id: 'loot', text: 'Награбь 1500 золота', kind: 'collectGold', n: 1500 },
      { id: 'raze', text: 'Сожги эльфийский оплот', kind: 'razeEnemyKeep' },
      { id: 'slay', text: 'Перебей 25 эльфов (трофеи)', kind: 'killN', n: 25, optional: true, reward: { gold: 300 } },
    ],
    fail: [{ id: 'base', text: 'Логово Орды пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Вождь Гром', color: '#ff7a4a', text: 'Остроухие зарылись в золоте, Воевода. Выкопай их вместе с их сокровищами — и пусть курган станет костяным.' },
      { at: 45,  kind: 'spawnEnemy', units: [{ type: 'archer', n: 3 }], front: 0.45 },
      { at: 120, kind: 'spawnEnemy', units: [{ type: 'archer', n: 3 }, { type: 'knight', n: 1 }], front: 0.45 },
    ],
  },
  {
    id: 'horde-gates', chapter: 'orc', name: 'Ворота Стормгарда', subtitle: 'Стена людей',
    map: 'ironpass', race: 'orc', enemyRace: 'human', diff: 'veteran',
    briefing: [
      'Последняя крепость людей — Стормгард — преграждает Орде путь к Разлому.',
      'Проломи их строй: перемели 25 защитников и обрушь ворота их цитадели.',
    ],
    player: { gold: 800, wood: 450, units: [{ type: 'raider', n: 4 }, { type: 'soldier', n: 2 }, { type: 'behemoth', n: 1 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 4 }, { type: 'knight', n: 2 }] },
    objectives: [
      { id: 'break', text: 'Перебей 25 защитников', kind: 'killN', n: 25 },
      { id: 'raze',  text: 'Обрушь цитадель Стормгарда', kind: 'razeEnemyKeep' },
      { id: 'siege', text: 'Поставь 4 осадные башни (трофеи)', kind: 'buildN', type: 'tower', n: 4, optional: true, reward: { gold: 400 } },
    ],
    fail: [{ id: 'base', text: 'Логово Орды пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Лорд Стормгард', color: '#9fc2ea', text: 'Зеленокожая мразь! Стены Стормгарда стоят тысячу лет и переживут твою орду. Разбейся об них!' },
      { at: 40,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }], front: 0.55 },
      { at: 90,  kind: 'spawnEnemy', units: [{ type: 'knight', n: 2 }, { type: 'legionnaire', n: 3 }, { type: 'pikeman', n: 2 }], front: 0.55 },
      { at: 150, kind: 'reinforce', text: '🪓 Свежая стая налётчиков', units: [{ type: 'raider', n: 3 }] },
    ],
  },
  {
    id: 'horde-rift', chapter: 'orc', name: 'Воля Разлома', subtitle: 'Сердце бури',
    map: 'valley', race: 'orc', enemyRace: 'human', diff: 'warlord', weather: 'rain', tod: 'night',
    briefing: [
      'У самого Разлома собралось всё, что осталось от людских королевств. Это последняя битва.',
      'Выстой против трёх валов людей и сокруши их последнюю Ратушу — и Орда станет хозяином Разлома.',
    ],
    player: { gold: 900, wood: 500, units: [{ type: 'behemoth', n: 1 }, { type: 'raider', n: 4 }, { type: 'soldier', n: 3 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 4 }, { type: 'knight', n: 3 }, { type: 'archer', n: 2 }] },
    objectives: [
      { id: 'waves', text: 'Сокруши 35 людей', kind: 'killN', n: 35 },
      { id: 'raze',  text: 'Сокруши последнюю Ратушу людей', kind: 'razeEnemyKeep' },
    ],
    fail: [{ id: 'base', text: 'Логово Орды пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Вождь Гром', color: '#ff7a4a', text: 'Это конец, Воевода. За людьми — Разлом. Сломаем их здесь — и весь мир склонится перед Ордой. ЗА КРОВЬ!' },
      { at: 30,  kind: 'announce', text: '🛡 Первый вал людей', color: '#9fc2ea' },
      { at: 31,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 4 }, { type: 'archer', n: 2 }], front: 0.6 },
      { at: 85,  kind: 'spawnEnemy', units: [{ type: 'knight', n: 3 }, { type: 'soldier', n: 2 }], front: 0.6 },
      { at: 100, kind: 'reinforce', text: '🪓 Орда шлёт бегемота', units: [{ type: 'behemoth', n: 1 }, { type: 'raider', n: 2 }] },
      { at: 150, kind: 'dialogue', who: 'Лорд Стормгард', color: '#9fc2ea', text: 'Во имя всех людских королевств… В АТАКУ! Не дайте зверю дойти до Разлома!' },
      { at: 152, kind: 'spawnEnemy', units: [{ type: 'soldier', n: 5 }, { type: 'legionnaire', n: 3 }, { type: 'knight', n: 3 }, { type: 'pikeman', n: 2 }], front: 0.6 },
    ],
  },
  // ============ CHAPTER 3 — «Песнь Эльдары» (Elf) ============
  {
    id: 'eldara-whisper', chapter: 'elf', name: 'Шёпот листвы', subtitle: 'Опушка Эльдары',
    map: 'valley', race: 'elf', enemyRace: 'orc', diff: 'recruit',
    briefing: [
      'Орда жжёт опушку древнего леса Эльдары. Дым стоит над кронами, что помнят рождение мира.',
      'Подними стражей леса: обучи лучников и сотри орочью заставу — пусть пепел падёт на тех, кто его принёс.',
    ],
    player: { gold: 450, wood: 250, units: [{ type: 'archer', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 2 }] },
    objectives: [
      // archer is T1 (TIER_REQ) so the barracks can train it from the start, BUT the mission opens
      // near the 22-food cap (base kit 12 + hero 5 + preset 4 = 21): the muster expects an early
      // farm, and Лиэль's t=2 line tells the player so. Don't add preset units without re-doing this math.
      { id: 'wardens', text: 'Собери 6 лучников', kind: 'haveN', type: 'archer', n: 6 },
      { id: 'raze',    text: 'Снеси Ратушу орочьей заставы', kind: 'razeEnemyKeep' },
    ],
    fail: [{ id: 'base', text: 'Древо Эльдары пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,  kind: 'dialogue', who: 'Страж Лиэль', color: '#8fe8a8', text: 'Командир, лес кричит от боли. Ставь ферму и поднимай лучников — каждый страж на счету, и мы вернём опушке тишину.' },
      { at: 28, kind: 'announce', text: '🪓 Орочьи поджигатели идут через реку', color: '#ff9a6a' },
      { at: 29, kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }], front: 0.5 },
      { at: 95, kind: 'announce', text: '🪓 Вторая стая налётчиков', color: '#ff9a6a' },
      { at: 96, kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }, { type: 'soldier', n: 2 }], front: 0.5 },
    ],
  },
  {
    id: 'eldara-grove', chapter: 'elf', name: 'Священная роща', subtitle: 'Золотые жилы',
    map: 'goldrush', race: 'elf', enemyRace: 'human', diff: 'captain', weather: 'overcast',
    briefing: [
      'Старатели лорда Стормгарда пришли за золотом предков — в самое сердце священной рощи.',
      'Защити Хранителя Рощи, пока он будит корни: продержись, и лес сам сомкнётся над пришельцами.',
    ],
    player: { gold: 700, wood: 400, units: [{ type: 'archer', n: 4 }, { type: 'soldier', n: 2 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 3 }] },
    protect: [{ type: 'cleric', label: 'Хранитель Рощи', dx: -6, dz: -6 }],
    objectives: [
      { id: 'ritual', text: 'Защити обряд Хранителя 160 секунд', kind: 'survive', sec: 160 },
      { id: 'thin',   text: 'Перебей 18 старателей (трофеи)', kind: 'killN', n: 18, optional: true, reward: { gold: 300 } },
    ],
    fail: [{ id: 'base', text: 'Древо Эльдары пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Хранитель Рощи', color: '#cda6e8', text: 'Корни просыпаются медленно, командир… Людям нужна лишь жила под рощей. Не подпусти их ко мне — и роща встанет сама.' },
      { at: 22,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }], front: 0.6 },
      { at: 60,  kind: 'announce', text: '🛡 Стормгард шлёт латников', color: '#9fc2ea' },
      { at: 61,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }, { type: 'knight', n: 2 }], front: 0.6 },
      { at: 105, kind: 'reinforce', text: '🏹 Из чащи выходят стражи леса', units: [{ type: 'archer', n: 3 }], gold: 150 },
      { at: 135, kind: 'announce', text: '☠ Люди бросают всё на Хранителя!', color: '#ff6a6a' },
      { at: 136, kind: 'spawnEnemy', units: [{ type: 'soldier', n: 4 }, { type: 'pikeman', n: 2 }], front: 0.65 },
    ],
  },
  {
    id: 'eldara-roots', chapter: 'elf', name: 'Золото корней', subtitle: 'Рубеж Фронтира',
    map: 'frontier', race: 'elf', enemyRace: 'orc', diff: 'captain',
    briefing: [
      'Война опустошила казну Эльдары. Под Фронтиром спят жилы, что питали лес тысячу лет.',
      'Накопи 1400 золота, воздвигни Святилище — и выжги орочий лагерь, что засел над жилами.',
    ],
    player: { gold: 500, wood: 300, units: [{ type: 'worker', n: 3 }, { type: 'archer', n: 2 }] },
    enemy:  { units: [{ type: 'raider', n: 2 }, { type: 'soldier', n: 1 }] },
    objectives: [
      { id: 'gold',   text: 'Накопи 1400 золота', kind: 'collectGold', n: 1400 },
      { id: 'shrine', text: 'Воздвигни Святилище', kind: 'buildN', type: 'shrine', n: 1 },
      { id: 'raze',   text: 'Сожги Ратушу орочьего лагеря', kind: 'razeEnemyKeep' },
      { id: 'farms',  text: 'Отстрой 2 фермы (бонус)', kind: 'buildN', type: 'farm', n: 2, optional: true, reward: { gold: 300 } },
    ],
    fail: [{ id: 'base', text: 'Древо Эльдары пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Страж Лиэль', color: '#8fe8a8', text: 'Святилище исцелит стражей у самых стен, командир. Золото — корням, Святилище — живым: так Эльдара переживала любые войны.' },
      { at: 45,  kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }], front: 0.45 },
      { at: 120, kind: 'announce', text: '🪓 Орки чуют золото', color: '#ff9a6a' },
      { at: 121, kind: 'spawnEnemy', units: [{ type: 'raider', n: 3 }, { type: 'soldier', n: 2 }], front: 0.45 },
    ],
  },
  {
    id: 'eldara-reckoning', chapter: 'elf', name: 'Расплата', subtitle: 'Поля Стормгарда',
    map: 'duel', race: 'elf', enemyRace: 'human', diff: 'veteran', tod: 'dusk',
    briefing: [
      'Лорд Стормгард не остановится, пока стоит его войско. Эльдара выносит приговор.',
      'Перебей 25 захватчиков и обрушь их Ратушу. Пусть люди запомнят: лес не прощает дважды.',
    ],
    player: { gold: 800, wood: 450, units: [{ type: 'archer', n: 4 }, { type: 'knight', n: 2 }, { type: 'cleric', n: 1 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'soldier', n: 4 }, { type: 'archer', n: 2 }] },
    objectives: [
      { id: 'cull',  text: 'Перебей 25 захватчиков', kind: 'killN', n: 25 },
      { id: 'raze',  text: 'Обрушь Ратушу Стормгарда', kind: 'razeEnemyKeep' },
      { id: 'mages', text: 'Обучи 3 магов (бонус)', kind: 'haveN', type: 'mage', n: 3, optional: true, reward: { gold: 550 } },
    ],
    fail: [{ id: 'base', text: 'Древо Эльдары пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Лорд Стормгард', color: '#9fc2ea', text: 'Остроухие вышли из своего леса? Смело. Глупо, но смело. Мои стены видели орду — увидят и вас.' },
      { at: 35,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 3 }], front: 0.55 },
      { at: 85,  kind: 'announce', text: '🛡 Контратака латников', color: '#9fc2ea' },
      { at: 86,  kind: 'spawnEnemy', units: [{ type: 'knight', n: 2 }, { type: 'legionnaire', n: 2 }, { type: 'pikeman', n: 2 }], front: 0.55 },
      { at: 150, kind: 'reinforce', text: '🏹 Эльдара шлёт стражей', units: [{ type: 'archer', n: 2 }, { type: 'cleric', n: 1 }] },
    ],
  },
  {
    id: 'eldara-song', chapter: 'elf', name: 'Песнь Разлома', subtitle: 'Железный проход',
    map: 'ironpass', race: 'elf', enemyRace: 'orc', diff: 'warlord', weather: 'snow',
    briefing: [
      'Всё сошлось у Железного прохода: за ним Разлом, и Орда рвётся к его сердцу.',
      'Выстой против трёх валов орды и сокруши её последнее логово — и песнь Эльдары запечатает Разлом.',
    ],
    player: { gold: 900, wood: 500, units: [{ type: 'archer', n: 4 }, { type: 'soldier', n: 3 }, { type: 'knight', n: 2 }, { type: 'cleric', n: 1 }, { type: 'worker', n: 2 }] },
    enemy:  { units: [{ type: 'raider', n: 4 }, { type: 'soldier', n: 3 }, { type: 'pikeman', n: 2 }] },
    objectives: [
      { id: 'waves', text: 'Сокруши 35 воинов орды', kind: 'killN', n: 35 },
      { id: 'raze',  text: 'Сокруши последнее логово Орды', kind: 'razeEnemyKeep' },
    ],
    fail: [{ id: 'base', text: 'Древо Эльдары пало', kind: 'keepLost' }],
    triggers: [
      { at: 2,   kind: 'dialogue', who: 'Королева Аэриэль', color: '#caffd8', text: 'Слушай, командир: лес поёт в последний раз. Выстоим три вала — и я завершу песнь над самим Разломом. Иного шанса не будет.' },
      { at: 30,  kind: 'announce', text: '🪓 Первый вал орды', color: '#ff9a6a' },
      { at: 31,  kind: 'spawnEnemy', units: [{ type: 'raider', n: 4 }, { type: 'soldier', n: 2 }], front: 0.6 },
      { at: 85,  kind: 'announce', text: '☠ Второй вал — ведёт бегемот', color: '#ff6a6a' },
      { at: 86,  kind: 'spawnEnemy', units: [{ type: 'soldier', n: 4 }, { type: 'behemoth', n: 1 }], front: 0.6 },
      { at: 100, kind: 'reinforce', text: '🏹 Последние стражи Эльдары с тобой', units: [{ type: 'knight', n: 2 }, { type: 'archer', n: 2 }, { type: 'cleric', n: 1 }] },
      { at: 150, kind: 'dialogue', who: 'Вождь Гром', color: '#ff7a4a', text: 'Лесные крысы встали между Ордой и Разломом?! РАЗДАВИТЕ ИХ — И ПУСТЬ ИХ ПЕСНЯ ЗАХЛЕБНЁТСЯ!' },
      { at: 151, kind: 'announce', text: '☠ Третий вал — всё или ничего!', color: '#ff6a6a' },
      { at: 152, kind: 'spawnEnemy', units: [{ type: 'raider', n: 5 }, { type: 'berserker', n: 2 }, { type: 'pikeman', n: 3 }, { type: 'behemoth', n: 1 }], front: 0.6 },
    ],
  },
];
// missions without an explicit chapter belong to the first (human) chapter
for (const m of CAMPAIGN) if (!m.chapter) m.chapter = 'human';

// chapters group the flat mission list into separate campaigns (each unlocks independently, in order)
export const CHAPTERS = [
  { id: 'human', name: 'Война Разлома', sub: 'Кампания людей',  icon: '🛡' },
  { id: 'orc',   name: 'Восход Орды',  sub: 'Кампания орков',   icon: '🪓' },
  { id: 'elf',   name: 'Песнь Эльдары', sub: 'Кампания эльфов', icon: '🏹' },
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
// missions of a chapter, preserving their GLOBAL indices: [{ mission, idx }]
export function chapterMissions(chapterId){
  return CAMPAIGN.map((m, idx) => ({ mission:m, idx })).filter(x => x.mission.chapter === chapterId);
}
// a mission is unlocked if it's the FIRST of its chapter, or the previous mission IN THE SAME CHAPTER is complete
export function isMissionUnlocked(idx, done){
  const m = CAMPAIGN[idx]; if (!m) return false;
  const list = chapterMissions(m.chapter);
  const pos = list.findIndex(x => x.idx === idx);
  if (pos <= 0) return true;
  return done.includes(list[pos - 1].mission.id);
}
// position of a mission within its chapter (for "Mission X / Y", last-mission detection, and Next)
export function missionPosition(idx){
  const m = CAMPAIGN[idx]; if (!m) return { pos:0, total:0, last:true, chapterName:'', nextIdx:idx };
  const list = chapterMissions(m.chapter);
  const pos = list.findIndex(x => x.idx === idx);
  const ch = CHAPTERS.find(c => c.id === m.chapter);
  const last = pos >= list.length - 1;
  return { pos, total:list.length, last, chapterName: ch ? ch.name : '', nextIdx: last ? idx : list[pos + 1].idx };
}

// carry-over bonus gold: optional objectives bank gold on a mission win, spent at the next mission's start.
// PER-CHAPTER key so a bonus earned in one campaign never bleeds into the other (chapters are independent).
const carryKey = chapter => `so_campaign_carry_${chapter || 'human'}_v1`;
export function campaignCarryGold(chapter){     // PEEK only — applied at mission start; cleared/overwritten when the mission is won
  try { return Math.max(0, (+localStorage.getItem(carryKey(chapter))) || 0); } catch { return 0; }
}
export function setCampaignCarry(chapter, gold){  // overwrite — banks the new bonus AND consumes the spent carry (call with 0 to clear)
  try { localStorage.setItem(carryKey(chapter), String(Math.max(0, gold|0))); } catch { /* storage unavailable */ }
}

// hero-carry: a hero CONTINUES across a chapter's missions (WC3-style) — its level/items/skills are
// banked on a mission win and re-applied at the next mission's start. PER-CHAPTER **PER-CLASS** key:
// every class keeps its own journey, so winning with a different class never destroys anyone's
// progress. PEEK-not-clear so a Retry re-enters with the same bank; overwritten on the next win.
const heroKey = (chapter, cls) => `so_campaign_hero_${chapter || 'human'}_${cls}_v1`;
export function campaignHeroSnap(chapter, cls){
  try { const v = JSON.parse(localStorage.getItem(heroKey(chapter, cls)) || 'null');
    return (v && v.level >= 1 && v.heroClass && +v.maxHp > 0 && +v.dmg > 0) ? v : null; }   // a schema-drifted/tampered bank must not produce an NaN-stat hero
  catch { return null; }
}
export function setCampaignHeroSnap(chapter, cls, snap){   // overwrite that class's bank in the chapter; null clears it
  try { if (snap) localStorage.setItem(heroKey(chapter, cls), JSON.stringify(snap)); else localStorage.removeItem(heroKey(chapter, cls)); }
  catch { /* storage unavailable (private mode) — the hero just won't persist */ }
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
