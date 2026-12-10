/** Справочники тегов по таблицам. Категория соответствует столбцу, а не таблице. */
export interface CategoryGroup {
  table: string
  items: { category: string; title: string; isType?: boolean }[]
}

export const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    table: 'Персонажи',
    items: [
      { category: 'AGE_RANGE', title: 'Промежутки времени' },
      { category: 'CHARACTER_POWER', title: 'Общая сила' },
      { category: 'GENDER', title: 'Пол' },
      { category: 'APPEARANCE_RATING', title: 'Оценка внешности' },
    ],
  },
  {
    table: 'Фракции',
    items: [
      { category: 'FACTION_TYPE', title: 'Тип', isType: true },
      { category: 'FACTION_STATUS', title: 'Статус' },
      { category: 'FACTION_POWER', title: 'Мощь' },
    ],
  },
  {
    table: 'Роли',
    items: [
      { category: 'ROLE_TYPE', title: 'Тип', isType: true },
      { category: 'ROLE_RATING', title: 'Оценка' },
    ],
  },
  {
    table: 'Расы',
    items: [
      { category: 'RACE_TYPE', title: 'Тип', isType: true },
      { category: 'RACE_REPRODUCTION', title: 'Размножение' },
      { category: 'RACE_ORIGIN_CAUSE', title: 'Причина происхождения' },
    ],
  },
  {
    table: 'Земли',
    items: [
      { category: 'LAND_TYPE', title: 'Тип', isType: true },
      { category: 'LAND_STYLE', title: 'Стиль' },
    ],
  },
  {
    table: 'Населённые пункты',
    items: [
      { category: 'SETTLEMENT_TYPE', title: 'Тип', isType: true },
      { category: 'SETTLEMENT_STYLE', title: 'Стиль' },
    ],
  },
  { table: 'Места', items: [{ category: 'PLACE_TYPE', title: 'Тип', isType: true }] },
  {
    table: 'Предметы',
    items: [
      { category: 'ITEM_TYPE', title: 'Тип', isType: true },
      { category: 'ITEM_QUALITY', title: 'Качество' },
    ],
  },
  { table: 'События', items: [{ category: 'EVENT_TYPE', title: 'Тип', isType: true }] },
]

export function categoryInfo(category: string | undefined) {
  for (const g of CATEGORY_GROUPS) {
    const item = g.items.find((i) => i.category === category)
    if (item) return { ...item, table: g.table }
  }
  return null
}
