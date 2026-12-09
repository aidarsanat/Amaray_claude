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
 *  choice  — сортировка с выбором (таблица, часть пары или папка), появится следующим шагом;
 *  none    — столбец не сортируется (зеркало).
 */
export interface Column {
  key: string
  title: string
  view: ColumnView
  sort?: 'choice' | 'none'
  sortBy?: string
}

export interface TableDef {
  path: string
  type: RefType
  title: string
  columns: Column[]
}

const name = (title = 'Название'): Column => ({ key: 'name', title, view: 'name' })
const cell = (key: string, title: string, sort?: 'choice' | 'none'): Column => ({ key, title, view: 'cell', sort })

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
      cell('affiliation', 'Фракция', 'choice'),
      cell('race', 'Раса'),
      cell('role', 'Роль', 'choice'),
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
      cell('lands', 'Земли', 'none'),
      cell('origin', 'Происхождение'),
      cell('status', 'Статус', 'choice'),
      cell('type', 'Тип'),
      cell('power', 'Мощь', 'choice'),
    ],
  },
  {
    path: 'roles',
    type: 'ROLE',
    title: 'Роли',
    columns: [name(), cell('lands', 'Земли'), cell('affiliation', 'Принадлежность'), cell('type', 'Тип'), cell('rating', 'Оценка', 'choice')],
  },
  {
    path: 'races',
    type: 'RACE',
    title: 'Расы',
    columns: [
      name(),
      cell('lands', 'Земли'),
      cell('reproduction', 'Размножение', 'choice'),
      cell('type', 'Тип'),
      cell('origin', 'Происхождение', 'choice'),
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
    columns: [name(), cell('lands', 'Земли', 'choice'), cell('affiliation', 'Принадлежность'), cell('type', 'Тип')],
  },
  {
    path: 'items',
    type: 'ITEM',
    title: 'Предметы',
    columns: [
      name(),
      cell('type', 'Тип'),
      cell('owner', 'Владелец'),
      cell('creator', 'Создатель', 'choice'),
      cell('location', 'Местонахождение', 'choice'),
      cell('quality', 'Качество', 'choice'),
    ],
  },
  {
    path: 'events',
    type: 'EVENT',
    title: 'События',
    columns: [
      name(),
      cell('participants', 'Участники', 'choice'),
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
