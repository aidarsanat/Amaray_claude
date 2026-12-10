import type { RefType } from './api/types'

/**
 * Как показывать столбец в таблице.
 *  name        — название (у персонажа имя): правится по клику, рядом значок ↗ открывает страницу записи;
 *  field       — простое поле из fields;
 *  cell        — ячейка со ссылками, тегами или парами (cells[key]);
 *  age         — возраст персонажа из 4 значений: промежуток, год рождения, год смерти и сам возраст;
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

/**
 * Как правится ячейка. Повторяет Schema.java на бэкенде.
 *  tags    — теги одного справочника; ordered: порядок важен и повторы разрешены («Сила»);
 *  refs    — ссылки на записи одной или нескольких таблиц;
 *  pairs   — пара «тег + необязательная ссылка»;
 *  mirror  — зеркало: значения хранятся у хозяина (земли и поселения в столбце ownerCol).
 */
export type Edit =
  | { kind: 'tags'; category: string; single?: boolean; ordered?: boolean }
  | { kind: 'refs'; targets: RefType[]; single?: boolean }
  | { kind: 'pairs'; category: string; targets: RefType[]; single?: boolean }
  | { kind: 'mirror'; owners: RefType[]; ownerCol: string }

export interface Column {
  key: string
  title: string
  view: ColumnView
  noSort?: boolean
  choice?: Choice
  sortBy?: string
  edit?: Edit
}

export interface TableDef {
  path: string
  type: RefType
  title: string
  columns: Column[]
}

const name = (title = 'Название'): Column => ({ key: 'name', title, view: 'name' })
const cell = (key: string, title: string, edit: Edit, choice?: Choice): Column => ({ key, title, view: 'cell', edit, choice })
const tg = (category: string, single = false): Edit => ({ kind: 'tags', category, single })
const rf = (...targets: RefType[]): Edit => ({ kind: 'refs', targets })
const rf1 = (...targets: RefType[]): Edit => ({ kind: 'refs', targets, single: true })
const pr = (category: string, targets: RefType[], single = false): Edit => ({ kind: 'pairs', category, targets, single })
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
      { key: 'firstName', title: 'Имя', view: 'name' },
      { key: 'lastName', title: 'Фамилия', view: 'field' },
      { key: 'nickname', title: 'Прозвище', view: 'field' },
      cell('affiliation', 'Фракция', rf('FACTION'), folder('FACTION_TYPE')),
      cell('race', 'Раса', rf('RACE')),
      cell('role', 'Роль', rf('ROLE'), folder('ROLE_TYPE')),
      { key: 'age', title: 'Возраст', view: 'age', sortBy: 'age' },
      cell('power', 'Общая сила', { kind: 'tags', category: 'CHARACTER_POWER', ordered: true }),
      cell('gender', 'Пол', tg('GENDER', true)),
      cell('appearanceRating', 'Оценка внешности', tg('APPEARANCE_RATING', true)),
      { key: 'appearance', title: 'Внешность', view: 'appearance', sortBy: 'height' },
    ],
  },
  {
    path: 'factions',
    type: 'FACTION',
    title: 'Фракции',
    columns: [
      name(),
      cell('leaders', 'Лидеры', rf('CHARACTER')),
      { ...cell('lands', 'Земли', { kind: 'mirror', owners: ['LAND', 'SETTLEMENT'], ownerCol: 'affiliation' }), noSort: true },
      cell('origin', 'Происхождение', rf('FACTION')),
      cell('status', 'Статус', pr('FACTION_STATUS', ['FACTION']), pair),
      cell('type', 'Тип', tg('FACTION_TYPE')),
      cell('power', 'Мощь', tg('FACTION_POWER'), folder('FACTION_POWER')),
    ],
  },
  {
    path: 'roles',
    type: 'ROLE',
    title: 'Роли',
    columns: [
      name(),
      cell('lands', 'Земли', rf('LAND')),
      cell('affiliation', 'Принадлежность', rf('FACTION')),
      cell('type', 'Тип', tg('ROLE_TYPE')),
      cell('rating', 'Оценка', tg('ROLE_RATING'), folder('ROLE_RATING')),
    ],
  },
  {
    path: 'races',
    type: 'RACE',
    title: 'Расы',
    columns: [
      name(),
      cell('lands', 'Земли', rf('LAND')),
      cell('reproduction', 'Размножение', pr('RACE_REPRODUCTION', ['RACE']), pair),
      cell('type', 'Тип', tg('RACE_TYPE')),
      cell('origin', 'Происхождение', pr('RACE_ORIGIN_CAUSE', ['RACE'], true), pair),
    ],
  },
  {
    path: 'lands',
    type: 'LAND',
    title: 'Земли',
    columns: [
      name(),
      cell('affiliation', 'Принадлежность', rf('FACTION')),
      cell('type', 'Тип', tg('LAND_TYPE')),
      cell('style', 'Стиль', tg('LAND_STYLE')),
    ],
  },
  {
    path: 'settlements',
    type: 'SETTLEMENT',
    title: 'Населённые пункты',
    columns: [
      name(),
      cell('lands', 'Земли', rf('LAND')),
      cell('affiliation', 'Принадлежность', rf('FACTION')),
      cell('type', 'Тип', tg('SETTLEMENT_TYPE')),
      cell('style', 'Стиль', tg('SETTLEMENT_STYLE')),
    ],
  },
  {
    path: 'places',
    type: 'PLACE',
    title: 'Места',
    columns: [
      name(),
      cell('lands', 'Земли', rf1('LAND', 'SETTLEMENT'), tables('LAND', 'SETTLEMENT')),
      cell('affiliation', 'Принадлежность', rf('FACTION')),
      cell('type', 'Тип', tg('PLACE_TYPE')),
    ],
  },
  {
    path: 'items',
    type: 'ITEM',
    title: 'Предметы',
    columns: [
      name(),
      cell('type', 'Тип', tg('ITEM_TYPE')),
      cell('owner', 'Владелец', rf('CHARACTER')),
      cell('creator', 'Создатель', rf('FACTION', 'CHARACTER'), tables('FACTION', 'CHARACTER')),
      cell(
        'location',
        'Местонахождение',
        rf1('LAND', 'FACTION', 'PLACE', 'SETTLEMENT'),
        tables('LAND', 'FACTION', 'PLACE', 'SETTLEMENT'),
      ),
      cell('quality', 'Качество', tg('ITEM_QUALITY'), folder('ITEM_QUALITY')),
    ],
  },
  {
    path: 'events',
    type: 'EVENT',
    title: 'События',
    columns: [
      name(),
      cell('participants', 'Участники', rf('FACTION', 'CHARACTER'), tables('FACTION', 'CHARACTER')),
      cell('type', 'Тип', tg('EVENT_TYPE')),
      cell('ageRange', 'Промежуток', tg('AGE_RANGE', true)),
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

/** Справочник «Тип» таблицы: по его папкам выбираются записи этой таблицы. У персонажей типа нет. */
export const TYPE_CATEGORY: Partial<Record<RefType, string>> = {
  FACTION: 'FACTION_TYPE',
  ROLE: 'ROLE_TYPE',
  RACE: 'RACE_TYPE',
  LAND: 'LAND_TYPE',
  SETTLEMENT: 'SETTLEMENT_TYPE',
  PLACE: 'PLACE_TYPE',
  ITEM: 'ITEM_TYPE',
  EVENT: 'EVENT_TYPE',
}

/** Возраст персонажа: ячейка «Промежуток» показывается внутри столбца «Возраст». */
export const AGE_RANGE_EDIT: Edit = { kind: 'tags', category: 'AGE_RANGE', single: true }
