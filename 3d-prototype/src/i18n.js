// i18n.js — bilingual (EN/RU) layer. t(en) returns the Russian string when lang==='ru', else the English source.
// UI/data code wraps displayed strings in t(...); a 🌐 toggle in the top bar flips the language.
let lang = 'en';
try { lang = localStorage.getItem('so_lang') || 'en'; } catch (e) {}
try { const p = new URLSearchParams(location.search).get('lang'); if (p==='ru' || p==='en') lang = p; } catch (e) {}

export const getLang = () => lang;
export function setLang(l){ lang = (l==='ru') ? 'ru' : 'en'; try { localStorage.setItem('so_lang', lang); } catch(e){} }
export function toggleLang(){ setLang(lang==='ru' ? 'en' : 'ru'); return lang; }

// English source string -> Russian
const RU = {
  // ---- generic HUD / commands ----
  'Selection':'Выбор', 'Left-drag to box-select · right-click to move':'Рамка — выделение · ПКМ — движение',
  'units':'юнитов','Group selected':'Группа выделена', 'enemy':'враг','queue':'очередь','building':'строится',
  'Train':'Обучить','Build':'Строить','Repair':'Чинить','Sell':'Продать','refund':'возврат','send worker':'послать воркера',
  'Stop':'Стоп','Hold':'Держать','Attack':'Атака','Gather':'Добыча','Hire':'Нанять','Empty':'Выгрузить','unload':'выгрузить',
  'Revive':'Оживить','Hero':'Герой','locked':'закрыто','max':'макс','Max':'Макс','Weapon':'Оружие','Armor':'Броня',
  'Arcane':'Магия','Divine':'Свет','Granary I':'Амбар I','Granary II':'Амбар II','Granary III':'Амбар III',
  'Drill Grounds':'Плац','War Banner':'Боевое знамя','Reinforce':'Укрепить','Portcullis':'Решётка',
  'Fortress':'Крепость','Castle':'Замок','at Merchant':'у Торговца','ready':'готов',
  'Bring your HERO next to the merchant to buy items, actives & hire mercs':'Подведи ГЕРОЯ к лавке — покупка предметов/активок/найм',
  'Bring a HERO here to buy items & hire mercs':'Подведи сюда ГЕРОЯ для покупки и найма',
  'neutral':'нейтрал',
  // ---- unit / building names ----
  'Worker':'Воркер','Soldier':'Солдат','Knight':'Рыцарь','Archer':'Лучник','Mage':'Маг','Cleric':'Жрец',
  'Galewing':'Вихрекрыл','Catapult':'Катапульта','Town Hall':'Ратуша','Barracks':'Бараки','Farm':'Ферма',
  'Forge':'Кузница','Tower':'Башня','Arcane Spire':'Шпиль','Wall':'Стена','Gate':'Ворота',
  'Pikeman':'Пикинёр','Raider':'Налётчик','Banneret':'Знаменосец','Dreadhorn':'Жуткорог','Ballista':'Баллиста','Behemoth':'Бегемот',
  'Berserker':'Берсерк','Glaivedancer':'Танцор глефы','Warbringer':'Вестник войны','Legionnaire':'Легионер',
  'Clear':'Ясно','Rain':'Дождь','Snow':'Снег','Overcast':'Пасмурно',
  'Day':'День','Dawn':'Рассвет','Dusk':'Закат','Night':'Ночь',
  'Shrine of Vigor':'Святилище','Sanctuary':'Обитель',
  'Mystic Merchant':'Торговец','Gold Mine':'Золотая шахта','Super Gold Mine':'Супер-шахта','Forest':'Лес','gold':'золото',
  // ---- hero classes ----
  'Warden':'Страж','Archon':'Архонт','Nightshade':'Тень',
  'Frontline guardian — strikes, heals & shields':'Защитник передовой — удары, лечение, щиты',
  'Storm caster — chain lightning & frost':'Маг бури — цепь молний и мороз',
  'Shadow ranger — volleys, roots & shadow':'Теневой стрелок — залпы, корни, тьма',
  // ---- abilities ----
  'War Strike':'Боевой удар','Rally':'Сплочение','Bulwark':'Оплот','Chain Bolt':'Цепь молний','Frost Nova':'Морозная нова',
  'Tempest':'Буря','Arrow Volley':'Залп стрел','Ensnare':'Путы','Shadowstorm':'Шторм теней',
  'AoE burst that damages & briefly stuns enemies':'AoE-урон + кратко оглушает врагов',
  'Heals nearby allied units':'Лечит союзников рядом',
  'ULTIMATE: shields & heals all nearby allies':'УЛЬТА: щит и лечение всем союзникам рядом',
  'Lightning that arcs between enemies':'Молния, прыгающая между врагами',
  'AoE frost: damages & slows enemies':'AoE-мороз: урон и замедление',
  'ULTIMATE: a storm devastates a wide area':'УЛЬТА: буря опустошает большую зону',
  'Rain of arrows over an area':'Ливень стрел по области',
  'Roots enemies in place':'Обездвиживает врагов',
  'ULTIMATE: shadow blades shred a wide area':'УЛЬТА: теневые клинки кромсают зону',
  // ---- races ----
  'Humans':'Люди','Orcs':'Орки','Elves':'Эльфы',
  'Disciplined — +15% gold from mining':'Дисциплина — +15% золота с добычи',
  'Brutal — +24% HP, +8% dmg, units regenerate HP, but slower':'Жестокость — +24% HP, +8% урон, реген, но медленнее',
  'Agile — +18% move speed, +2 ranged range, but fragile':'Ловкость — +18% скорость, +2 дальность, но хрупкие',
  // ---- difficulty ----
  'Skirmish':'Стычка','Captain':'Капитан','Warlord':'Военачальник','Recruit':'Новобранец','Veteran':'Ветеран',
  'Gentle — a green, slow enemy':'Мягко — зелёный, медленный враг','Hard — a richer, quicker enemy':'Тяжело — богаче и быстрее',
  'Relaxed — a weaker, slower enemy':'Расслабленно — слабый, медленный враг',
  'A balanced, fair challenge':'Сбалансированный вызов','Brutal — richer, faster, relentless':'Жёстко — богаче, быстрее, безжалостно',
  // ---- talents ----
  'Bloodthirst':'Жажда крови','Vitality':'Живучесть','Lifesteal':'Вампиризм','Swiftness':'Стремительность',
  'Arcane Focus':'Фокус магии','Wide Magic':'Широкая магия','Deadly Strikes':'Смертельные удары','Spiked Aegis':'Шипастый эгид',
  '+8 attack damage':'+8 к урону','+150 max HP':'+150 к макс. HP','Heal for 18% of all damage you deal':'Лечит на 18% нанесённого урона',
  '+2.5 move speed':'+2.5 к скорости','-25% ability cooldown':'-25% к откату скилов','+30% ability area':'+30% к радиусу скилов',
  '25% chance to crit for ×2 damage':'25% шанс крита ×2 урон','Reflect 30% of damage taken':'Отражает 30% урона',
  // ---- items / actives ----
  'War Blade':'Боевой клинок','Aegis':'Эгида','Swift Boots':'Быстрые сапоги','Blood Gem':'Кровавый камень','Riftcrown':'Корона Разлома',
  'Healing Potion':'Зелье лечения','Town Portal':'Портал домой','Blink Charm':'Амулет рывка',
  // ---- overlay / intro / misc ----
  'VICTORY':'ПОБЕДА','DEFEAT':'ПОРАЖЕНИЕ','Play again':'Заново','Kills':'Убийства','Losses':'Потери',
  'CHOOSE YOUR':'ВЫБЕРИ','HERO':'ГЕРОЯ','Pick a race & difficulty, then a champion to lead your army':'Выбери расу и сложность, затем героя',
  'Choose':'Выбрать','HERO TALENT':'ТАЛАНТ ГЕРОЯ','LEVEL':'УРОВЕНЬ','Choose one permanent perk for your hero':'Выбери постоянный перк для героя',
  'loading 3D engine…':'загрузка 3D-движка…','Under attack! — click to view':'Атака! — нажми, чтобы посмотреть',
  'Select your hero (jump camera to it)':'Выбрать героя (камера к нему)','Follow hero':'Следить за героем','Auto-battle':'Авто-бой',
};

export function t(s){ if (lang!=='ru' || s==null) return s; return RU[s] || s; }
