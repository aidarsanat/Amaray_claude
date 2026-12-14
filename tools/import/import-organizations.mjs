// Загрузка листа «Организации» в таблицу «Фракции».
//
// Сначала посмотреть, без записи:  node tools/import/import-organizations.mjs --dry
// Загрузить (бэкенд работает, Фракции и Персонажи уже загружены): node tools/import/import-organizations.mjs
//
// Что делает:
//  1. Теги «Тип фракции» (Территориальное, Орден, Религия, Торгово-Экономическая, Наемники, Диаспора)
//     и тег статуса «Входит в».
//  2. Фракции: название (каждое слово с большой буквы), описание, тип,
//     лидер — плашка персонажа (если такой персонаж один; иначе текстом),
//     принадлежность — статус «Входит в» + плашка фракции (Марийский орден → Входит в · Марийская империя).
//
// Повторный запуск безопасен: существующие теги и фракции с тем же названием пропускаются.

import { ROWS } from './organizations-data.mjs'

const BASE = process.env.AMARAY_URL ?? 'http://localhost:8080'
const DRY = process.argv.includes('--dry')

const STATUS_TAG = 'Входит в'
const EXTRA_TYPES = ['Диаспора'] // в таблице есть только как тип, без организации
// Принадлежность в листе → полное название фракции
const FACTION_ALIASES = {
  излимор: 'Варварское королевство Излимор',
  феанвит: 'Королевство Феанвит',
  назирмат: 'Королевство Назирмат',
  сицилия: 'Королевство Сицилия',
}

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
const key = (s) => clean(s).toLowerCase()
/** Каждое слово с большой буквы: «рыцари крови» → «Рыцари Крови». Остальные буквы не трогаются. */
const titleCase = (s) =>
  clean(s)
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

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

function flatten(nodes, out = new Map()) {
  for (const n of nodes) {
    out.set(key(n.tag.name), n.tag.id)
    flatten(n.children ?? [], out)
  }
  return out
}

// ── Разбор строк ───────────────────────────────────────────────
const orgs = ROWS.map(([name, leader, description, affiliation, type], i) => {
  const a = clean(affiliation)
  return {
    n: i + 2,
    original: clean(name),
    name: titleCase(name),
    leader: clean(leader) || null,
    description: clean(description),
    parent: a ? (FACTION_ALIASES[key(a)] ?? a) : null,
    type: clean(type),
  }
})

const problems = []
const seen = new Map()
for (const o of orgs) {
  if (!o.name) problems.push(`строка ${o.n}: нет названия`)
  if (seen.has(key(o.name))) problems.push(`одинаковое название «${o.name}»`)
  seen.set(key(o.name), o.n)
}
if (problems.length) {
  console.error('Остановлено, в данных есть проблемы:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const typeTags = [...new Set([...orgs.map((o) => o.type).filter(Boolean), ...EXTRA_TYPES])]
const parents = [...new Set(orgs.map((o) => o.parent).filter(Boolean))]
const renamed = orgs.filter((o) => o.name !== o.original)

// ── Просмотр ───────────────────────────────────────────────────
if (DRY) {
  console.log(`Организаций (станут фракциями): ${orgs.length}`)
  console.log(`\nНазвания с большой буквы (${renamed.length}):`)
  for (const o of renamed) console.log(`  ${o.original} → ${o.name}`)
  console.log(`\nТеги «Тип фракции»: ${typeTags.join(', ')}`)
  for (const t of typeTags) console.log(`  ${t}: ${orgs.filter((o) => o.type === t).map((o) => o.name).join(', ') || '— (только тег)'}`)
  console.log(`\nСтатус «${STATUS_TAG}» + фракция:`)
  for (const p of parents) console.log(`  ${p}: ${orgs.filter((o) => o.parent === p).map((o) => o.name).join(', ')}`)
  console.log(`\nЛидеры (плашка персонажа, если найдётся): ${orgs.filter((o) => o.leader).map((o) => `${o.name} → ${o.leader}`).join('; ')}`)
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

const factions = await api('GET', '/api/factions')
const factionIds = new Map(factions.map((r) => [key(r.fields.name), r.id]))
const missing = parents.filter((p) => !factionIds.has(key(p)))
if (missing.length) {
  console.error(`Нет фракций: ${missing.join(', ')}. Сначала загрузи Фракции (import-factions.mjs).`)
  process.exit(1)
}

// Лидеры: ищем персонажа по имени; плашка, только если такой персонаж ровно один
const characters = await api('GET', '/api/characters')
if (!characters.length) {
  console.error('Персонажей ещё нет. Сначала загрузи Персонажей (import-characters.mjs), иначе лидеры будут текстом.')
  process.exit(1)
}
const byFirstName = new Map()
for (const c of characters) {
  const k = key(c.fields.firstName)
  byFirstName.set(k, [...(byFirstName.get(k) ?? []), c.id])
}

async function ensureTags(category, names) {
  const ids = flatten(await api('GET', `/api/tags?category=${category}`))
  let created = 0
  for (const name of names) {
    if (ids.has(key(name))) continue
    const t = await api('POST', '/api/tags', { name, category })
    ids.set(key(name), t.id)
    created++
  }
  console.log(`Теги ${category}: создано ${created}, уже были ${names.length - created}.`)
  return ids
}
const typeIds = await ensureTags('FACTION_TYPE', typeTags)
const statusIds = await ensureTags('FACTION_STATUS', [STATUS_TAG])

let created = 0
let already = 0
const failed = []
const leaderText = []
for (const o of orgs) {
  if (factionIds.has(key(o.name))) {
    already++
    continue
  }
  const fields = { name: o.name }
  if (o.description) fields.description = o.description
  const cells = {}
  if (o.type) cells.type = { refs: [{ id: typeIds.get(key(o.type)), type: 'TAG' }], pairs: [], text: null }
  if (o.parent)
    cells.status = {
      refs: [],
      pairs: [{ tag: { id: statusIds.get(key(STATUS_TAG)), type: 'TAG' }, ref: { id: factionIds.get(key(o.parent)), type: 'FACTION' } }],
      text: null,
    }
  if (o.leader) {
    const found = byFirstName.get(key(o.leader)) ?? []
    if (found.length === 1) cells.leaders = { refs: [{ id: found[0], type: 'CHARACTER' }], pairs: [], text: null }
    else {
      cells.leaders = { refs: [], pairs: [], text: o.leader }
      leaderText.push(`${o.name} → «${o.leader}» (${found.length ? `персонажей с таким именем: ${found.length}` : 'нет такого персонажа'})`)
    }
  }
  try {
    const r = await api('POST', '/api/factions', { fields, cells })
    factionIds.set(key(o.name), r.id)
    created++
  } catch (err) {
    failed.push(`«${o.name}»: ${err.message}`)
  }
}
console.log(`Фракции из Организаций: создано ${created}, уже были ${already}, ошибок ${failed.length}.`)
if (leaderText.length) console.log('Лидер записан текстом:\n  ' + leaderText.join('\n  '))
if (failed.length) console.log('Ошибки:\n  ' + failed.join('\n  '))
