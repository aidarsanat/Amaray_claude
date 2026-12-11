// Загрузка листа «Хронология» в таблицу «События».
//
// Запуск (бэкенд должен работать):   node tools/import/import-chronology.mjs
// Сначала только посмотреть, без записи: node tools/import/import-chronology.mjs --dry
//
// Что делает:
//  1. Справочник «Промежуток»: создаёт недостающие теги (д1, д2 … м1) в корне,
//     в порядке появления в Хронологии, то есть хронологически. От этого порядка зависит сортировка «Периода».
//  2. События: Название (пустое → берётся Описание, а описание остаётся пустым),
//     Описание, Период = промежуток + год начала из «Годы». Участники и Тип в таблице пустые, их не трогаем.
//
// Повторный запуск безопасен: уже существующие теги и события с тем же названием пропускаются.

import { ROWS } from './chronology-data.mjs'

const BASE = process.env.AMARAY_URL ?? 'http://localhost:8080'
const DRY = process.argv.includes('--dry')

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

/** Все теги справочника, включая вложенные в папки: имя → id. */
function flatten(nodes, out = new Map()) {
  for (const n of nodes) {
    out.set(n.tag.name, n.tag.id)
    flatten(n.children ?? [], out)
  }
  return out
}

// ── Подготовка строк ─────────────────────────────────────────────
const events = ROWS.map(([name, description, time, years], i) => {
  name = name.trim()
  description = description.trim()
  if (!name) {
    name = description
    description = ''
  }
  return { row: i + 2, name, description, time: time.trim(), year: years.trim() === '' ? null : Number(years) }
})

const problems = []
const seen = new Map()
for (const e of events) {
  if (!e.name) problems.push(`строка ${e.row}: нет ни названия, ни описания`)
  if (seen.has(e.name)) problems.push(`строки ${seen.get(e.name)} и ${e.row}: одинаковое название «${e.name}»`)
  seen.set(e.name, e.row)
  if (e.year !== null && !Number.isInteger(e.year)) problems.push(`строка ${e.row}: год не число`)
}
if (problems.length) {
  console.error('Остановлено, в данных есть проблемы:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const ranges = [...new Set(events.map((e) => e.time).filter(Boolean))]
console.log(`Строк: ${events.length}. Промежутков: ${ranges.length} (${ranges.join(', ')}).`)

if (DRY) {
  for (const e of events) {
    console.log(`  [${e.time}${e.year !== null ? ' ' + e.year : ''}] ${e.name}${e.description ? ' — ' + e.description : ''}`)
  }
  console.log('\nЭто был просмотр (--dry), ничего не записано.')
  process.exit(0)
}

// ── 1. Теги «Промежуток» ─────────────────────────────────────────
try {
  await api('GET', '/api/tags?category=AGE_RANGE')
} catch (e) {
  console.error(`Бэкенд не отвечает на ${BASE}. Запусти приложение и повтори.\n(${e.message})`)
  process.exit(1)
}

const tagIds = flatten(await api('GET', '/api/tags?category=AGE_RANGE'))
let tagsCreated = 0
for (const name of ranges) {
  if (tagIds.has(name)) continue
  const t = await api('POST', '/api/tags', { name, category: 'AGE_RANGE' })
  tagIds.set(name, t.id)
  tagsCreated++
}
console.log(`Теги «Промежуток»: создано ${tagsCreated}, уже были ${ranges.length - tagsCreated}.`)

// ── 2. События ──────────────────────────────────────────────────
const existing = new Set((await api('GET', '/api/events')).map((r) => r.fields.name))
let created = 0
const skipped = []
const failed = []
for (const e of events) {
  if (existing.has(e.name)) {
    skipped.push(e.name)
    continue
  }
  const fields = { name: e.name }
  if (e.description) fields.description = e.description
  if (e.year !== null) fields.year = e.year
  const cells = {}
  if (e.time) cells.ageRange = { refs: [{ id: tagIds.get(e.time), type: 'TAG' }], pairs: [], text: null }
  try {
    await api('POST', '/api/events', { fields, cells })
    created++
  } catch (err) {
    failed.push(`строка ${e.row} «${e.name}»: ${err.message}`)
  }
}

console.log(`События: создано ${created}, пропущено (уже есть) ${skipped.length}, ошибок ${failed.length}.`)
if (failed.length) console.log('Ошибки:\n  ' + failed.join('\n  '))
