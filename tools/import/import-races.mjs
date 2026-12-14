// Загрузка листа «Расы и существа» в таблицу «Расы».
//
// Сначала посмотреть, без записи:  node tools/import/import-races.mjs --dry
// Загрузить (бэкенд должен работать): node tools/import/import-races.mjs
//
// Что делает:
//  1. Справочники «Тип расы» и «Размножение»: теги в порядке появления в таблице.
//  2. Расы: название (без знаков ударения), описание, тип (тег), размножение (тег без ссылки на расу),
//     земли — текстом (в таблице там фольклор: «Кельтские», «Славянские», а не настоящие земли).
//  «Происхождение» не трогает: оно заполняется вручную в приложении. «-» в таблице считается пустым.
//
// Повторный запуск безопасен: существующие теги и расы с тем же названием пропускаются.

import { ROWS } from './races-data.mjs'

const BASE = process.env.AMARAY_URL ?? 'http://localhost:8080'
const DRY = process.argv.includes('--dry')

/** Убрать знаки ударения (Бу́грим → Бугрим), не трогая й и ё. */
const noStress = (s) => s.normalize('NFD').replace(/́/g, '').normalize('NFC')
const clean = (s) => {
  const v = noStress(s ?? '').replace(/\s+/g, ' ').trim()
  return v === '-' ? '' : v
}
const key = (s) => clean(s).toLowerCase()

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
const races = ROWS.map(([name, description, lands, type, reproduction], i) => ({
  n: i + 1,
  name: clean(name),
  description: clean(description),
  lands: clean(lands),
  type: clean(type),
  reproduction: clean(reproduction),
}))

const problems = []
const seen = new Map()
for (const r of races) {
  if (!r.name) problems.push(`строка ${r.n}: нет названия`)
  if (seen.has(key(r.name))) problems.push(`одинаковое название «${r.name}» (строки ${seen.get(key(r.name))} и ${r.n})`)
  seen.set(key(r.name), r.n)
}
if (problems.length) {
  console.error('Остановлено, в данных есть проблемы:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const typeTags = [...new Set(races.map((r) => r.type).filter(Boolean))]
const reproTags = [...new Set(races.map((r) => r.reproduction).filter(Boolean))]
const renamed = ROWS.map((r) => r[0]).filter((n) => /́/.test(n.normalize('NFD')))

// ── Просмотр ───────────────────────────────────────────────────
if (DRY) {
  const count = (f) => races.filter(f).length
  console.log(`Рас: ${races.length}`)
  console.log(`  с описанием: ${count((r) => r.description)}, с типом: ${count((r) => r.type)}, с размножением: ${count((r) => r.reproduction)}`)
  console.log(`\nТеги «Тип расы» (${typeTags.length}):`)
  for (const t of typeTags) console.log(`  ${t} — ${count((r) => r.type === t)}`)
  console.log(`\nТеги «Размножение» (${reproTags.length}):`)
  for (const t of reproTags) console.log(`  ${t} — ${count((r) => r.reproduction === t)}`)
  console.log('\nЗемли текстом:')
  for (const r of races.filter((x) => x.lands)) console.log(`  ${r.name} → «${r.lands}»`)
  console.log(`\nУбраны ударения: ${renamed.map((n) => `${n} → ${clean(n)}`).join(', ')}`)
  console.log('\n«Происхождение» не заполняется. Это был просмотр (--dry), ничего не записано.')
  process.exit(0)
}

// ── Запись ─────────────────────────────────────────────────────
try {
  await api('GET', '/api/settings/world-year')
} catch (e) {
  console.error(`Бэкенд не отвечает на ${BASE}. Запусти приложение и повтори.\n(${e.message})`)
  process.exit(1)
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
const typeIds = await ensureTags('RACE_TYPE', typeTags)
const reproIds = await ensureTags('RACE_REPRODUCTION', reproTags)

const existing = new Set((await api('GET', '/api/races')).map((r) => key(r.fields.name)))
let created = 0
let skipped = 0
const failed = []
for (const r of races) {
  if (existing.has(key(r.name))) {
    skipped++
    continue
  }
  const fields = { name: r.name }
  if (r.description) fields.description = r.description
  const cells = {}
  if (r.type) cells.type = { refs: [{ id: typeIds.get(key(r.type)), type: 'TAG' }], pairs: [], text: null }
  if (r.reproduction)
    cells.reproduction = {
      refs: [],
      pairs: [{ tag: { id: reproIds.get(key(r.reproduction)), type: 'TAG' }, ref: null }],
      text: null,
    }
  if (r.lands) cells.lands = { refs: [], pairs: [], text: r.lands }
  try {
    await api('POST', '/api/races', { fields, cells })
    created++
  } catch (err) {
    failed.push(`«${r.name}»: ${err.message}`)
  }
}
console.log(`Расы: создано ${created}, уже были ${skipped}, ошибок ${failed.length}.`)
if (failed.length) console.log('Ошибки:\n  ' + failed.join('\n  '))
