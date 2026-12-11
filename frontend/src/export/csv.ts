import type { CellDto, CharacterAge, RecordDto } from '../api/types'
import type { TableDef } from '../tables'

/**
 * Выгрузка таблицы в CSV (для Google Таблиц или Excel).
 * Ячейки со ссылками и тегами пишутся названиями через запятую, пары — «тег: ссылка»,
 * свободный текст ячейки — после значений через «; ». Длинные поля (описание, особенности)
 * выгружаются без разметки, как и задумано в доке.
 */

type Column = { title: string; value: (r: RecordDto) => string }

/** HTML из редактора → простой текст с переносами строк. */
export function htmlToText(html: unknown): string {
  if (typeof html !== 'string' || !html) return ''
  if (!/<\w+[^>]*>/.test(html)) return html
  const doc = new DOMParser().parseFromString(
    html.replace(/<\/(p|h1|h2|li|blockquote)>/gi, '</$1>\n').replace(/<br\s*\/?>/gi, '\n'),
    'text/html',
  )
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

export function cellText(cell: CellDto | undefined): string {
  if (!cell) return ''
  const parts: string[] = []
  if (cell.refs.length) parts.push(cell.refs.map((r) => r.name).join(', '))
  if (cell.pairs.length) {
    parts.push(cell.pairs.map((p) => [p.tag?.name, p.ref?.name].filter(Boolean).join(': ')).join(', '))
  }
  if (cell.text) parts.push(cell.text)
  return parts.join('; ')
}

const field = (key: string) => (r: RecordDto) => {
  const v = r.fields[key]
  return v == null ? '' : String(v)
}

function columnsFor(table: TableDef): Column[] {
  const cols: Column[] = [{ title: 'id', value: (r) => String(r.id) }]
  for (const c of table.columns) {
    if (c.view === 'name') cols.push({ title: c.title, value: field(c.key) })
    else if (c.view === 'field') cols.push({ title: c.title, value: field(c.key) })
    else if (c.view === 'cell') cols.push({ title: c.title, value: (r) => cellText(r.cells[c.key]) })
    else if (c.view === 'age') {
      cols.push(
        { title: 'Промежуток', value: (r) => cellText(r.cells.ageRange) },
        { title: 'Год рождения', value: field('birthYear') },
        { title: 'Год смерти', value: field('deathYear') },
        {
          title: 'Возраст',
          value: (r) => {
            const a = r.extras?.age as CharacterAge | undefined
            if (a?.state === 'NOT_BORN') return 'не родился'
            if (a?.state === 'DEAD') return a.age != null ? `умер в ${a.age}` : 'умер'
            return a?.age != null ? String(a.age) : field('age')(r)
          },
        },
      )
    } else if (c.view === 'appearance') {
      const ap = (key: string) => (r: RecordDto) => {
        const a = r.fields.appearance as Record<string, unknown> | null
        const v = a?.[key]
        return v == null ? '' : key === 'features' ? htmlToText(v) : String(v)
      }
      cols.push(
        { title: 'Рост', value: ap('height') },
        { title: 'Цвет кожи', value: ap('skinColor') },
        { title: 'Цвет волос', value: ap('hairColor') },
        { title: 'Цвет глаз', value: ap('eyeColor') },
        { title: 'Особенности внешности', value: ap('features') },
      )
    } else if (c.view === 'period') {
      cols.push(
        { title: 'Промежуток', value: (r) => cellText(r.cells.ageRange) },
        { title: 'Год начала', value: field('year') },
        { title: 'Год конца', value: field('endYear') },
      )
    }
  }
  // Длинные поля в конце: они есть не у всех таблиц
  cols.push(
    { title: 'Описание', value: (r) => htmlToText(r.fields.description) },
    { title: 'Особенности', value: (r) => htmlToText(r.fields.features) },
  )
  return cols
}

/** Значение в кавычках, если внутри есть запятая, кавычка или перенос строки. */
function quote(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function toCsv(table: TableDef, records: RecordDto[]): string {
  const cols = columnsFor(table).filter(
    // пустые столбцы «Описание» и «Особенности» у таблиц, где их нет, не выгружаем
    (c) => !['Описание', 'Особенности'].includes(c.title) || records.some((r) => c.value(r) !== ''),
  )
  const lines = [cols.map((c) => quote(c.title)).join(',')]
  for (const r of records) lines.push(cols.map((c) => quote(c.value(r))).join(','))
  return lines.join('\r\n')
}

/** Скачать текст файлом. BOM в начале нужен, чтобы Excel правильно понял кириллицу. */
export function downloadText(filename: string, text: string) {
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
