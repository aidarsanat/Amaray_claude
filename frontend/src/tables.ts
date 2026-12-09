import type { RefType } from './api/types'

/**
 * Как показывать столбец в таблице.
 *  name        — имя или название (у персонажа имя + фамилия), ссылка на страницу записи;
 *  field       — простое поле из fields;
 *  cell        — ячейка со ссылками, тегами или парами (cells[key]);
 *  age         — возраст персонажа: промежуток, годы жизни и вычисленный возраст;
 *  appearance  — рост и цвета внешности;
 *  years       — годы события «начало–конец».
 */
export type ColumnView = 'name' | 'field' | 'cell' | 'age' | 'appearance' | 'years'

/**
 * Сортировка по клику на заголовок.
 *  sortBy  — что отправить на сервер (по умолчанию key);
 *  choice  — сортировка с выбором: перед сортировкой нужно выбрать таблицу, часть пары или верхнюю папку;
 *  noSort  — столбец не сортируется (зеркало).
 */
export type Choice =
  | { kind: 'pair' } // tag или ref
  | { kind: 'table'; tables: RefType[] } // одна из таблиц ссылки
  | { kind: 'folder'; category: string } // верхняя папка справочника (для ссылок: папка «Типа» той таблицы)

export interface Column {
  key: string
  title: string
  view: ColumnView
  noSort?: boolean
  choice?: Choice
  sortBy?: string
}

export interface TableDef {
  path: string
  type: RefType
  title: string
  columns: Column[]
}

const name = (title = 'Название'): Column => ({ key: 'name', title, view: 'name' })
const cell = (key: string, title: string, choice?: Choice): Column => ({ key, title, view: 'cell', choice })
const pair: Choice = { kind: 'pair' }
const folder = (category: string): Choice => ({ kind: 'folder', category })
const tables = (...t: RefType[]): Choice => ({ kind: 'table', tables: t })

// Порядок столбцов как в разделе «Описание столбцов и значений строк».
// Длинные поля (описание, особенности) в таблице не показываются, только на странице записи.
export const TABLES: TableDef[] = [
  {
    path: 'characters',
    type: 'CHARACTER',
    title: 'Персонажи',
    columns: [
      name('Имя'),
      { key: 'nickname', title: 'Прозвище', view: 'field' },
      cell('affiliation', 'Фракция', folder('FACTION_TYPE')),
      cell('race', 'Раса'),
      cell('role', 'Роль', folder('ROLE_TYPE')),
      { key: 'age', title: 'Возраст', view: 'age', sortBy: 'age' },
      cell('power', 'Общая сила'),
      cell('gender', 'Пол'),
      cell('appearanceRating', 'Оценка внешности'),
      { key: 'appearance', title: 'Внешность', view: 'appearance', sortBy: 'height' },
    ],
  },
  {
    path: 'factions',
    type: 'FACTION',
    title: 'Фракции',
    columns: [
      name(),
      cell('leaders', 'Лидеры'),
      { ...cell('lands', 'Земли'), noSort: true },
      cell('origin', 'Происхождение'),
      cell('status', 'Статус', pair),
      cell('type', 'Тип'),
      cell('power', 'Мощь', folder('FACTION_POWER')),
    ],
  },
  {
    path: 'roles',
    type: 'ROLE',
    title: 'Роли',
    columns: [name(), cell('lands', 'Земли'), cell('affiliation', 'Принадлежность'), cell('type', 'Тип'), cell('rating', 'Оценка', folder('ROLE_RATING'))],
  },
  {
    path: 'races',
    type: 'RACE',
    title: 'Расы',
    columns: [
      name(),
      cell('lands', 'Земли'),
      cell('reproduction', 'Размножение', pair),
      cell('type', 'Тип'),
      cell('origin', 'Происхождение', pair),
    ],
  },
  {
    path: 'lands',
    type: 'LAND',
    title: 'Земли',
    columns: [name(), cell('affiliation', 'Принадлежность'), cell('type', 'Тип'), cell('style', 'Стиль')],
  },
  {
    path: 'settlements',
    type: 'SETTLEMENT',
    title: 'Населённые пункты',
    columns: [name(), cell('lands', 'Земли'), cell('affiliation', 'Принадлежность'), cell('type', 'Тип'), cell('style', 'Стиль')],
  },
  {
    path: 'places',
    type: 'PLACE',
    title: 'Места',
    columns: [name(), cell('lands', 'Земли', tables('LAND', 'SETTLEMENT')), cell('affiliation', 'Принадлежность'), cell('type', 'Тип')],
  },
  {
    path: 'items',
    type: 'ITEM',
    title: 'Предметы',
    columns: [
      name(),
      cell('type', 'Тип'),
      cell('owner', 'Владелец'),
      cell('creator', 'Создатель', tables('FACTION', 'CHARACTER')),
      cell('location', 'Местонахождение', tables('LAND', 'FACTION', 'PLACE', 'SETTLEMENT')),
      cell('quality', 'Качество', folder('ITEM_QUALITY')),
    ],
  },
  {
    path: 'events',
    type: 'EVENT',
    title: 'События',
    columns: [
      name(),
      cell('participants', 'Участники', tables('FACTION', 'CHARACTER')),
      cell('type', 'Тип'),
      cell('ageRange', 'Промежуток'),
      { key: 'years', title: 'Годы', view: 'years', sortBy: 'year' },
    ],
  },
]

export const tableByPath = (path: string | undefined) => TABLES.find((t) => t.path === path)
export const tableByType = (type: RefType) => TABLES.find((t) => t.type === type)

/** Все подписи столбцов, нужны на странице записи и в обратных ссылках. */
export function columnTitle(type: RefType, key: string): string {
  return tableByType(type)?.columns.find((c) => c.key === key)?.title ?? key
}
