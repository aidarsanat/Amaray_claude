// Загрузка листа «Земли» в таблицу «Земли».
//
// Сначала посмотреть, без записи:  node tools/import/import-lands.mjs --dry
// Загрузить (бэкенд работает, Фракции уже загружены): node tools/import/import-lands.mjs
//
// Что делает:
//  1. Справочники «Тип земли» и «Стиль земли»: теги в порядке появления в таблице (от крупного к мелкому).
//  2. Земли: название (без знаков ударения), описание, тип, стиль, принадлежность (плашка фракции).
//  Загружаются все строки листа, в том числе названия без типа и стиля.
//
// Повторный запуск безопасен: существующие теги и земли с тем же названием пропускаются.

import { ROWS } from './lands-data.mjs'

const BASE = process.env.AMARAY_URL ?? 'http://localhost:8080'
const DRY = process.argv.includes('--dry')

// «Принадлежность» в таблице → настоящая фракция. Если в таблице не название, а пояснение,
// оно переносится в описание (когда описание пустое).
const AFFILIATION = {
  'клан дракал': { faction: 'Клан Дракал' },
  мария: { faction: 'Марийская империя' },
  альдемар: { faction: 'Альдемарская империя' },
  'путь в королевство ур': { faction: 'Королевство Ур', note: 'Путь в Королевство Ур' },
}

/** Убрать знаки ударения (Андало́за → Андалоза), не трогая й и ё. */
const noStress = (s) => s.normalize('NFD').replace(/́/g, '').normalize('NFC')
const clean = (s) => noStress(s ?? '').replace(/\s+/g, ' ').trim()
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
const problems = []
const lands = ROWS.map(([name, description, style, affiliation, type], i) => {
  const land = { n: i + 1, name: clean(name), description: clean(description), style: clean(style), type: clean(type) }
  const a = clean(affiliation)
  if (a) {
    const m = AFFILIATION[key(a)]
    if (!m) problems.push(`«${land.name}»: не знаю, какая фракция «${a}»`)
    else {
      land.faction = m.faction
      if (m.note && !land.description) land.description = m.note
    }
  }
  return land
})

const seen = new Map()
for (const l of lands) {
  if (!l.name) problems.push(`строка ${l.n}: нет названия`)
  if (seen.has(key(l.name))) problems.push(`одинаковое название «${l.name}» (строки ${seen.get(key(l.name))} и ${l.n})`)
  seen.set(key(l.name), l.n)
}
if (problems.length) {
  console.error('Остановлено, в данных есть проблемы:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const typeTags = [...new Set(lands.map((l) => l.type).filter(Boolean))]
const styleTags = [...new Set(lands.map((l) => l.style).filter(Boolean))]
const factionNames = [...new Set(lands.map((l) => l.faction).filter(Boolean))]
const renamed = ROWS.map((r) => r[0]).filter((n) => /́/.test(n.normalize('NFD')))

// ── Просмотр ───────────────────────────────────────────────────
if (DRY) {
  const withType = lands.filter((l) => l.type).length
  const withStyleOnly = lands.filter((l) => !l.type && l.style).length
  console.log(`Земель: ${lands.length} (с типом: ${withType}, только стиль: ${withStyleOnly}, только название: ${lands.length - withType - withStyleOnly})`)
  console.log(`\nТеги «Тип земли» (${typeTags.length}), в этом порядке:\n  ${typeTags.join('\n  ')}`)
  console.log(`\nТеги «Стиль земли» (${styleTags.length}): ${styleTags.join(', ')}`)
  console.log('\nПринадлежность:')
  for (const l of lands.filter((x) => x.faction)) {
    console.log(`  ${l.name} → плашка «${l.faction}»${l.description ? `, описание: «${l.description}»` : ''}`)
  }
  console.log(`\nУбраны ударения: ${renamed.map((n) => `${n} → ${clean(n)}`).join(', ')}`)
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

// Фракции для «Принадлежности» должны быть уже загружены
const factionIds = new Map((await api('GET', '/api/factions')).map((r) => [key(r.fields.name), r.id]))
const missing = factionNames.filter((f) => !factionIds.has(key(f)))
if (missing.length) {
  console.error(`Нет фракций: ${missing.join(', ')}. Сначала загрузи Фракции (import-factions.mjs).`)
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
const typeIds = await ensureTags('LAND_TYPE', typeTags)
const styleIds = await ensureTags('LAND_STYLE', styleTags)

const existing = new Set((await api('GET', '/api/lands')).map((r) => key(r.fields.name)))
let created = 0
let skipped = 0
const failed = []
for (const l of lands) {
  if (existing.has(key(l.name))) {
    skipped++
    continue
  }
  const fields = { name: l.name }
  if (l.description) fields.description = l.description
  const tag = (id) => ({ refs: [{ id, type: 'TAG' }], pairs: [], text: null })
  const cells = {}
  if (l.type) cells.type = tag(typeIds.get(key(l.type)))
  if (l.style) cells.style = tag(styleIds.get(key(l.style)))
  if (l.faction) cells.affiliation = { refs: [{ id: factionIds.get(key(l.faction)), type: 'FACTION' }], pairs: [], text: null }
  try {
    await api('POST', '/api/lands', { fields, cells })
    created++
  } catch (err) {
    failed.push(`«${l.name}»: ${err.message}`)
  }
}
console.log(`Земли: создано ${created}, уже были ${skipped}, ошибок ${failed.length}.`)
if (failed.length) console.log('Ошибки:\n  ' + failed.join('\n  '))
