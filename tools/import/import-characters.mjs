// Загрузка листа «Персонажи» в таблицу «Персонажи».
//
// Сначала посмотреть, без записи:  node tools/import/import-characters.mjs --dry
// Загрузить (бэкенд работает, Фракции и Расы уже загружены): node tools/import/import-characters.mjs
//
// Что делает:
//  1. Справочники: Возраст (недостающие промежутки встают на своё место после соседей, иначе сломается сортировка),
//     Сила (вся шкала из документа проекта: G+, G, G-, S+ … E-), Пол (Мужчина, Женщина), Красота (1…15, затем O).
//  2. Персонажи: имя, фамилия, прозвище, внешность, фракция, раса, возраст, сила, пол, красота.
//     • Фракция: плашка, если такая фракция есть; иначе текстом.
//     • Раса: «мавриец» → Маврийцы и т. д.; несколько рас через «,» или «-» → несколько плашек.
//       Облики Аспектов (кракен, кит…) не переносятся.
//     • Сила: в таблице от слабой к сильной, в приложении первой идёт текущая → порядок разворачивается.
//       То, что в скобках, записывается текстом.
//  «Роль» и «Оружие» не переносятся. Строки без имени пропускаются (только прозвище, роль или фамилия).
//
// Повторный запуск безопасен: существующие теги и персонажи с тем же именем и фамилией пропускаются.

import { ROWS } from './characters-data.mjs'
import { ROWS as FACTION_ROWS } from './factions-data.mjs'

const BASE = process.env.AMARAY_URL ?? 'http://localhost:8080'
const DRY = process.argv.includes('--dry')

const noStress = (s) => s.normalize('NFD').replace(/́/g, '').normalize('NFC')
const clean = (s) => noStress(s ?? '').replace(/\s+/g, ' ').trim()
const key = (s) => clean(s).toLowerCase()

// ── Справочные таблицы ─────────────────────────────────────────
// Фракции, которые в листе записаны иначе, чем в таблице Фракций
const FACTION_ALIASES = {
  'элдеранское королевство': ['Элдеран'],
  'дастпусинское королевство(керунский халифат)': ['Дастпусинское королевство', 'Керунский халифат'],
}

// Раса в листе (единственное число) → название расы в таблице Рас
const RACE = {
  мавриец: 'Маврийцы',
  линдаец: 'Линдайцы',
  логрид: 'Логриды',
  андалец: 'Андальцы',
  ифермин: 'Ифермины',
  анвриец: 'Анврийцы',
  ханмут: 'Ханмуты',
  орисец: 'Орисцы',
  калдыр: 'Калдыры',
  фактар: 'Фактары',
  неркит: 'Неркиты',
  гном: 'Гномы',
  эльф: 'Эльфы',
  тэльф: 'Тэльф / Дроу',
  вульфнер: 'Вульфнер / Оборотень / Ликан',
  голиаф: 'Голиафы / Великарожденные / Столпы / Титаниды',
  драконид: 'Дракониды',
  вампир: 'Вампиры',
  'высший вампир': 'Вампиры',
  руан: 'Руаны',
  демон: 'Демоны',
  'демон плоти': 'Демон плоти',
  'демон фантом': 'Демон фантом',
  фантом: 'Демон фантом', // «демон плоти-фантом»
  'демон тени': 'Демон тень',
  сатир: 'Сатиры / Скотолюды',
  суккуб: 'Суккубы, инкубы / Проклятые эльфы',
  минотавр: 'Минотавр',
  колосс: 'Колоссы / Гиганты',
  гоблин: 'Гоблины',
  орк: 'Орк',
}
// Облики Аспектов: не расы, не переносятся (пользователь запишет сам)
const NOT_RACES = new Set(['кракен', 'кит 40 м в длину', 'дракон 54 м в длину', 'волк 12 м', 'гора', 'черепаха', 'лошадь 17 м', 'паук', 'бык'])

// Шкала силы из документа проекта, от сильного к слабому. Создаётся целиком, даже если значения ещё не используются.
const POWER_SCALE = ['G', 'S', 'A', 'B', 'C', 'D', 'E'].flatMap((l) => [`${l}+`, l, `${l}-`])
const GENDER = { m: 'Мужчина', w: 'Женщина' }
const BEAUTY_SCALE = [...Array.from({ length: 15 }, (_, i) => String(i + 1)), 'O']
// Хронологический порядок промежутков: по нему новые теги встают на своё место
const AGE_ORDER = [
  ...['д1', 'д2', 'д3', 'д4', 'д5'],
  ...['к1', 'к2', 'к3', 'к4', 'к5'],
  ...['р1', 'р2', 'р3', 'р4', 'р5'],
  ...['п1', 'п2', 'п3', 'п4', 'п5'],
  ...['с1', 'с2', 'с3', 'с4', 'с5'],
  ...['н1', 'н2', 'н3', 'н4', 'н5'],
  ...['м1', 'м2', 'м3', 'м4', 'м5'],
]

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) {
    let msg = text
    try {
      msg = JSON.parse(text).message ?? text
    } catch {}
    throw new Error(`${method} ${path}: ${res.status} ${msg}`)
  }
  return text ? JSON.parse(text) : null
}

// ── Разбор строк ───────────────────────────────────────────────
const knownFactions = new Map(FACTION_ROWS.map((r) => [key(r[0]), clean(r[0])]))
const problems = []
const skipped = { nickname: [], role: [], surname: [], empty: 0 }
const notRaceSeen = new Map()

function parseFaction(v) {
  const s = clean(v)
  if (!s) return null
  if (FACTION_ALIASES[key(s)]) return { refs: FACTION_ALIASES[key(s)], text: null }
  if (knownFactions.has(key(s))) return { refs: [knownFactions.get(key(s))], text: null }
  return { refs: [], text: s } // нет такой фракции: текстом
}

function parseRaces(v, who) {
  const s = clean(v).toLowerCase()
  if (!s) return []
  const out = []
  for (const part of s.split(',')) {
    const whole = part.trim()
    const tokens = RACE[whole] || NOT_RACES.has(whole) ? [whole] : whole.split('-').map((t) => t.trim())
    for (const t of tokens) {
      if (!t) continue
      if (RACE[t]) {
        if (!out.includes(RACE[t])) out.push(RACE[t])
      } else if (NOT_RACES.has(t)) {
        notRaceSeen.set(who, [...(notRaceSeen.get(who) ?? []), t])
      } else problems.push(`${who}: не знаю расу «${t}»`)
    }
  }
  return out
}

function parsePower(v, who) {
  const s = clean(v)
  if (!s) return { tags: [], text: null }
  const m = /^(.*?)\s*\((.*)\)\s*$/.exec(s)
  const main = m ? m[1] : s
  const list = (x) => x.split(',').map((t) => t.trim()).filter(Boolean)
  const tags = list(main)
  for (const t of tags) if (!POWER_SCALE.includes(t)) problems.push(`${who}: непонятная сила «${t}»`)
  return { tags: tags.reverse(), text: m ? `(${list(m[2]).join(', ')})` : null }
}

const people = []
for (const [row, first, last, faction, age, power, gender, beauty, race, nickname, appearance] of ROWS) {
  const firstName = clean(first)
  if (!firstName) {
    if (clean(last)) skipped.surname.push(clean(last))
    else if (clean(nickname)) skipped.nickname.push(clean(nickname))
    else if (!clean(beauty) || /,/.test(beauty)) skipped.empty++
    else skipped.empty++
    continue
  }
  const who = `строка ${row} «${clean(`${firstName} ${last}`)}»`
  const g = clean(gender).toLowerCase()
  if (g && !GENDER[g]) problems.push(`${who}: непонятный пол «${gender}»`)
  const b = clean(beauty)
  if (b && !BEAUTY_SCALE.includes(b)) problems.push(`${who}: непонятная красота «${beauty}»`)
  people.push({
    row,
    firstName,
    lastName: clean(last) || null,
    nickname: clean(nickname) || null,
    appearance: clean(appearance) || null,
    faction: parseFaction(faction),
    races: parseRaces(race, who),
    age: clean(age) || null,
    power: parsePower(power, who),
    gender: g ? GENDER[g] : null,
    beauty: b || null,
  })
}
// строки только с ролью (Король, Лорд…) попадают в «empty»: имени, фамилии и прозвища нет
const seen = new Map()
for (const p of people) {
  const k = key(`${p.firstName} ${p.lastName ?? ''}`)
  if (seen.has(k)) problems.push(`строки ${seen.get(k)} и ${p.row}: одинаковые имя и фамилия «${p.firstName} ${p.lastName ?? ''}»`)
  seen.set(k, p.row)
  if (p.age && !AGE_ORDER.includes(p.age)) problems.push(`строка ${p.row}: непонятный возраст «${p.age}»`)
}
if (problems.length) {
  console.error('Остановлено, в данных есть проблемы:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const usedAges = [...new Set(people.map((p) => p.age).filter(Boolean))].sort((a, b) => AGE_ORDER.indexOf(a) - AGE_ORDER.indexOf(b))
const usedPower = POWER_SCALE
const allFactionRefs = [...new Set(people.flatMap((p) => p.faction?.refs ?? []))]
const allRaces = [...new Set(people.flatMap((p) => p.races))]

// ── Просмотр ───────────────────────────────────────────────────
if (DRY) {
  const count = (f) => people.filter(f).length
  console.log(`Персонажей: ${people.length}`)
  console.log(
    `  с фракцией: ${count((p) => p.faction)}, с расой: ${count((p) => p.races.length)}, с возрастом: ${count((p) => p.age)}, ` +
      `с силой: ${count((p) => p.power.tags.length)}, с полом: ${count((p) => p.gender)}, с красотой: ${count((p) => p.beauty)}, ` +
      `с прозвищем: ${count((p) => p.nickname)}, с внешностью: ${count((p) => p.appearance)}`,
  )
  console.log(`\nПропущено (нет имени): только прозвище ${skipped.nickname.length} (${skipped.nickname.join(', ')}),`)
  console.log(`  только фамилия ${skipped.surname.length}, только роль или пусто ${skipped.empty}.`)

  const ft = new Map()
  for (const p of people.filter((x) => x.faction?.text)) ft.set(p.faction.text, (ft.get(p.faction.text) ?? 0) + 1)
  console.log(`\nФракция плашкой: ${count((p) => p.faction?.refs.length)} (разных фракций: ${allFactionRefs.length}), текстом: ${count((p) => p.faction?.text)}`)
  for (const [t, n] of ft) console.log(`  текст «${t}»: ${n}`)
  const two = people.filter((p) => (p.faction?.refs.length ?? 0) > 1)
  for (const p of two) console.log(`  две плашки: ${p.firstName} → ${p.faction.refs.join(' + ')}`)

  const rc = new Map()
  for (const p of people) for (const r of p.races) rc.set(r, (rc.get(r) ?? 0) + 1)
  console.log(`\nРасы плашками (${rc.size}): ${[...rc].map(([r, n]) => `${r} — ${n}`).join(', ')}`)
  console.log(`  с несколькими расами: ${count((p) => p.races.length > 1)}`)
  console.log(`  облики Аспектов не перенесены: ${[...notRaceSeen].map(([w, t]) => `${w}: ${t.join(', ')}`).join('; ')}`)

  console.log(`\nВозраст, теги (${usedAges.length}): ${usedAges.join(', ')}`)
  console.log(`Сила, теги по шкале (${usedPower.length}): ${usedPower.join(', ')}`)
  for (const p of people.filter((x) => x.power.tags.length > 1).slice(0, 3))
    console.log(`  пример: ${p.firstName}: «${ROWS.find((r) => r[0] === p.row)[5]}» → ${p.power.tags.join(', ')}`)
  for (const p of people.filter((x) => x.power.text)) console.log(`  со скобками: ${p.firstName} → ${p.power.tags.join(', ')} + текст «${p.power.text}»`)
  console.log(`Пол: Мужчина ${count((p) => p.gender === 'Мужчина')}, Женщина ${count((p) => p.gender === 'Женщина')}`)
  console.log(`Красота, теги: ${BEAUTY_SCALE.join(', ')}`)
  console.log('\nЭто был просмотр (--dry), ничего не записано.')
  process.exit(0)
}

// ── Запись ─────────────────────────────────────────────────────
try {
  await api('GET', '/api/settings/world-year')
} catch (e) {
  console.error(`Бэкенд не отвечает на ${BASE}. Запусти приложение и повтори.\n(${e.message})`)
  process.exit(1)
}

// Фракции и расы для плашек должны быть уже загружены
const factionIds = new Map((await api('GET', '/api/factions')).map((r) => [key(r.fields.name), r.id]))
const raceIds = new Map((await api('GET', '/api/races')).map((r) => [key(r.fields.name), r.id]))
const missingF = allFactionRefs.filter((f) => !factionIds.has(key(f)))
const missingR = allRaces.filter((r) => !raceIds.has(key(r)))
if (missingF.length || missingR.length) {
  if (missingF.length) console.error(`Нет фракций: ${missingF.join(', ')}. Сначала загрузи Фракции.`)
  if (missingR.length) console.error(`Нет рас: ${missingR.join(', ')}. Сначала загрузи Расы.`)
  process.exit(1)
}

/** Плоский список тегов справочника: имя → { id, parentId, siblings } */
async function tagIndex(category) {
  const map = new Map()
  const walk = (nodes, parentId) => {
    const siblings = nodes.map((n) => n.tag.id)
    for (const n of nodes) {
      map.set(key(n.tag.name), { id: n.tag.id, parentId, siblings })
      walk(n.children ?? [], n.tag.id)
    }
  }
  walk(await api('GET', `/api/tags?category=${category}`), null)
  return map
}

async function ensureTags(category, names) {
  const idx = await tagIndex(category)
  let created = 0
  for (const name of names) {
    if (idx.has(key(name))) continue
    const t = await api('POST', '/api/tags', { name, category })
    idx.set(key(name), { id: t.id })
    created++
  }
  console.log(`Теги ${category}: создано ${created}, уже были ${names.length - created}.`)
  const ids = new Map()
  for (const [k, v] of idx) ids.set(k, v.id)
  return ids
}

// Возраст: недостающий промежуток ставим сразу после ближайшего предыдущего (п2 после п1, с3 после с2)
async function ensureAgeTags(names) {
  let created = 0
  for (const name of names) {
    const idx = await tagIndex('AGE_RANGE')
    if (idx.has(key(name))) continue
    const before = AGE_ORDER.slice(0, AGE_ORDER.indexOf(name)).reverse().find((n) => idx.has(key(n)))
    const prev = before ? idx.get(key(before)) : null
    const t = await api('POST', '/api/tags', { name, category: 'AGE_RANGE', parentId: prev?.parentId ?? null })
    if (prev) await api('PATCH', `/api/tags/${t.id}/move`, { parentId: prev.parentId, position: prev.siblings.indexOf(prev.id) + 1 })
    console.log(`  Возраст: создан ${name}${before ? ` (после ${before})` : ''}`)
    created++
  }
  console.log(`Теги AGE_RANGE: создано ${created}, уже были ${names.length - created}.`)
  return new Map([...(await tagIndex('AGE_RANGE'))].map(([k, v]) => [k, v.id]))
}

const ageIds = await ensureAgeTags(usedAges)
const powerIds = await ensureTags('CHARACTER_POWER', usedPower)
const genderIds = await ensureTags('GENDER', ['Мужчина', 'Женщина'])
const beautyIds = await ensureTags('APPEARANCE_RATING', BEAUTY_SCALE)

const existing = new Set(
  (await api('GET', '/api/characters')).map((r) => key(`${r.fields.firstName ?? ''} ${r.fields.lastName ?? ''}`)),
)
let created = 0
let already = 0
const failed = []
const tag = (id) => ({ id, type: 'TAG' })
for (const p of people) {
  if (existing.has(key(`${p.firstName} ${p.lastName ?? ''}`))) {
    already++
    continue
  }
  const fields = { firstName: p.firstName }
  if (p.lastName) fields.lastName = p.lastName
  if (p.nickname) fields.nickname = p.nickname
  if (p.appearance) fields.appearance = { features: p.appearance }
  const cells = {}
  if (p.faction)
    cells.affiliation = {
      refs: p.faction.refs.map((f) => ({ id: factionIds.get(key(f)), type: 'FACTION' })),
      pairs: [],
      text: p.faction.text,
    }
  if (p.races.length) cells.race = { refs: p.races.map((r) => ({ id: raceIds.get(key(r)), type: 'RACE' })), pairs: [], text: null }
  if (p.age) cells.ageRange = { refs: [tag(ageIds.get(key(p.age)))], pairs: [], text: null }
  if (p.power.tags.length || p.power.text)
    cells.power = { refs: p.power.tags.map((t) => tag(powerIds.get(key(t)))), pairs: [], text: p.power.text }
  if (p.gender) cells.gender = { refs: [tag(genderIds.get(key(p.gender)))], pairs: [], text: null }
  if (p.beauty) cells.appearanceRating = { refs: [tag(beautyIds.get(key(p.beauty)))], pairs: [], text: null }
  try {
    await api('POST', '/api/characters', { fields, cells })
    created++
  } catch (err) {
    failed.push(`строка ${p.row} «${p.firstName} ${p.lastName ?? ''}»: ${err.message}`)
  }
}
console.log(`Персонажи: создано ${created}, уже были ${already}, ошибок ${failed.length}.`)
if (failed.length) console.log('Ошибки:\n  ' + failed.join('\n  '))
