// Загрузка листа «Фракции» в таблицу «Фракции».
//
// Сначала посмотреть, без записи:  node tools/import/import-factions.mjs --dry
// Загрузить (бэкенд должен работать): node tools/import/import-factions.mjs
//
// Что делает:
//  1. Справочники: «Тип фракции» (Империя, Королевство) и «Статус фракции» (Завоевано, Распалось…).
//  2. Создаёт фракции: название, описание, тип.
//  3. Вторым проходом, когда все фракции уже есть, заполняет ссылки на другие фракции:
//     • Происхождение: название фракции → плашка; расы и прочее («Эльфы», «гномы») → текстом.
//       «Восстание Эфилины(Железное Королевство)» → плашка «Железное Королевство» + текст «Восстание Эфилины».
//     • Статус: тег статуса; «Присоединилось к Марии» → тег «Примкнуло к» + плашка «Марийская империя»,
//       «Завоевано» → тег «Завоевал(а)» + плашка «Марийская империя» (все завоевания в таблице — Марии).
//  «Мощь», «Земли», «Правители» не трогает. Названия сравниваются без учёта регистра и лишних пробелов.
//
// Повторный запуск безопасен: существующие теги и фракции не дублируются, ссылки перезаписываются теми же.

import { ROWS } from './factions-data.mjs'

const BASE = process.env.AMARAY_URL ?? 'http://localhost:8080'
const DRY = process.argv.includes('--dry')

// «Присоединилось к Марии» → к какой фракции. Падеж в таблице не совпадает с названием, поэтому вручную.
const JOINED_TO = {
  марии: 'Марийская империя',
  нуфимиру: 'Нуфимирское королевство',
}
const JOINED_TAG = 'Примкнуло к'
// «Завоевано» в таблице без указания, кем: все эти земли завоевала Мария
const CONQUERED_TAG = 'Завоевал(а)'
const CONQUERED_BY = 'Марийская империя'

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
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
const factions = ROWS.map(([name, description, origin, type, status], i) => ({
  row: i + 2,
  name: clean(name),
  description: clean(description),
  origin: clean(origin),
  type: clean(type),
  status: clean(status),
}))
const byKey = new Map(factions.map((f) => [key(f.name), f]))

const problems = []
const seen = new Map()
for (const f of factions) {
  if (!f.name) problems.push(`строка ${f.row}: нет названия`)
  if (seen.has(key(f.name))) problems.push(`строки ${seen.get(key(f.name))} и ${f.row}: одинаковое название «${f.name}»`)
  seen.set(key(f.name), f.row)
}

/** Происхождение → { ref: название фракции | null, text: string | null } */
function parseOrigin(f) {
  if (!f.origin) return null
  if (byKey.has(key(f.origin))) return { ref: byKey.get(key(f.origin)).name, text: null }
  const m = /^(.*?)\s*\((.+)\)$/.exec(f.origin) // «Восстание Эфилины(Железное Королевство)»
  if (m && byKey.has(key(m[2]))) return { ref: byKey.get(key(m[2])).name, text: clean(m[1]) || null }
  return { ref: null, text: f.origin } // раса или что-то другое: просто текстом
}

/** Статус → { tag, ref: название фракции | null } */
function parseStatus(f) {
  if (!f.status) return null
  const m = /^Присоединилось к (.+)$/i.exec(f.status)
  if (m) {
    const target = JOINED_TO[key(m[1])] ?? byKey.get(key(m[1]))?.name
    if (!target || !byKey.has(key(target))) {
      problems.push(`строка ${f.row}: не знаю, к какой фракции «${f.status}»`)
      return null
    }
    return { tag: JOINED_TAG, ref: target }
  }
  if (key(f.status) === 'завоевано') return { tag: CONQUERED_TAG, ref: CONQUERED_BY }
  return { tag: f.status, ref: null }
}

for (const f of factions) {
  f.originParsed = parseOrigin(f)
  f.statusParsed = parseStatus(f)
  if (f.originParsed?.ref && key(f.originParsed.ref) === key(f.name))
    problems.push(`строка ${f.row}: фракция происходит сама от себя`)
}
if (problems.length) {
  console.error('Остановлено, в данных есть проблемы:\n  ' + problems.join('\n  '))
  process.exit(1)
}

const typeTags = [...new Set(factions.map((f) => f.type).filter(Boolean))]
const statusTags = [...new Set(factions.map((f) => f.statusParsed?.tag).filter(Boolean))]

// ── Просмотр ───────────────────────────────────────────────────
if (DRY) {
  console.log(`Фракций: ${factions.length}`)
  console.log(`Теги «Тип фракции»: ${typeTags.join(', ')}`)
  console.log(`Теги «Статус фракции»: ${statusTags.join(', ')}`)
  const count = (pred) => factions.filter(pred).length
  console.log(`\nПроисхождение плашкой: ${count((f) => f.originParsed?.ref)}, текстом: ${count((f) => f.originParsed?.text)}`)
  const groups = new Map()
  for (const f of factions) {
    const o = f.originParsed
    if (!o) continue
    const label = [o.ref && `плашка «${o.ref}»`, o.text && `текст «${o.text}»`].filter(Boolean).join(' + ')
    groups.set(label, [...(groups.get(label) ?? []), f.name])
  }
  for (const [label, names] of groups) console.log(`  ${label}: ${names.length} — ${names.join(', ')}`)
  console.log('\nСтатус:')
  const sg = new Map()
  for (const f of factions) {
    const s = f.statusParsed
    if (!s) continue
    const label = s.ref ? `«${s.tag}» + плашка «${s.ref}»` : `«${s.tag}»`
    sg.set(label, [...(sg.get(label) ?? []), f.name])
  }
  for (const [label, names] of sg) console.log(`  ${label}: ${names.length} — ${names.join(', ')}`)
  console.log(`\nТип: ${factions.filter((f) => f.type).map((f) => `${f.name} → ${f.type}`).join(', ')}`)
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
const statusIds = await ensureTags('FACTION_STATUS', statusTags)

// Проход 1: фракции
const ids = new Map((await api('GET', '/api/factions')).map((r) => [key(r.fields.name), r.id]))
let created = 0
const failed = []
for (const f of factions) {
  if (ids.has(key(f.name))) continue
  const fields = { name: f.name }
  if (f.description) fields.description = f.description
  const cells = {}
  if (f.type) cells.type = { refs: [{ id: typeIds.get(key(f.type)), type: 'TAG' }], pairs: [], text: null }
  try {
    const r = await api('POST', '/api/factions', { fields, cells })
    ids.set(key(f.name), r.id)
    created++
  } catch (err) {
    failed.push(`строка ${f.row} «${f.name}»: ${err.message}`)
  }
}
console.log(`Фракции: создано ${created}, уже были ${factions.length - created - failed.length}.`)

// Проход 2: происхождение и статус (ссылки на другие фракции)
let linked = 0
for (const f of factions) {
  const id = ids.get(key(f.name))
  if (!id || (!f.originParsed && !f.statusParsed)) continue
  const cells = {}
  if (f.originParsed) {
    const o = f.originParsed
    cells.origin = {
      refs: o.ref ? [{ id: ids.get(key(o.ref)), type: 'FACTION' }] : [],
      pairs: [],
      text: o.text,
    }
  }
  if (f.statusParsed) {
    const s = f.statusParsed
    cells.status = {
      refs: [],
      pairs: [
        {
          tag: { id: statusIds.get(key(s.tag)), type: 'TAG' },
          ref: s.ref ? { id: ids.get(key(s.ref)), type: 'FACTION' } : null,
        },
      ],
      text: null,
    }
  }
  try {
    await api('PUT', `/api/factions/${id}`, { fields: {}, cells })
    linked++
  } catch (err) {
    failed.push(`строка ${f.row} «${f.name}» (происхождение/статус): ${err.message}`)
  }
}
console.log(`Происхождение и статус заполнены у ${linked} фракций. Ошибок: ${failed.length}.`)
if (failed.length) console.log('Ошибки:\n  ' + failed.join('\n  '))
