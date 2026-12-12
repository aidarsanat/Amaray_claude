import { Loader, Menu, Table, Text, UnstyledButton } from '@mantine/core'
import { useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { useTagTree, type ListParams } from '../api/client'
import type { RefType } from '../api/types'
import { tableByType, type Choice, type Column } from '../tables'

interface Props {
  col: Column
  sort: ListParams
  onSort: (s: ListParams) => void
  /** Ширина, ссылка на ячейку и полоска для изменения ширины (их задаёт таблица). */
  thRef?: Ref<HTMLTableCellElement>
  thStyle?: CSSProperties
  extra?: ReactNode
}

const arrow = (sort: ListParams) => (sort.direction === 'desc' ? '▼' : '▲')

/**
 * Заголовок столбца.
 * Обычный столбец: клик сортирует по возрастанию, второй по убыванию, третий снимает сортировку.
 * Столбец с выбором: клик открывает меню, где выбирается таблица, часть пары или верхняя папка.
 */
export function SortHeader(props: Props) {
  const { col, sort, onSort, thRef, thStyle, extra } = props
  if (col.noSort)
    return (
      <Table.Th ref={thRef} style={thStyle}>
        {col.title}
        {extra}
      </Table.Th>
    )
  if (col.choice) return <ChoiceHeader {...props} choice={col.choice} />

  const key = col.sortBy ?? col.key
  const active = sort.sortBy === key
  const next = (): ListParams => {
    if (!active) return { sortBy: key, direction: 'asc' }
    if (sort.direction === 'asc') return { sortBy: key, direction: 'desc' }
    return {}
  }
  return (
    <Table.Th ref={thRef} style={thStyle}>
      <UnstyledButton onClick={() => onSort(next())} fw={700} fz="sm">
        {col.title} {active && arrow(sort)}
      </UnstyledButton>
      {extra}
    </Table.Th>
  )
}

interface Option {
  value: string
  label: string
}

function tableOptions(tables: RefType[]): Option[] {
  return tables.map((t) => ({ value: t, label: tableByType(t)?.title ?? t }))
}

const PAIR_OPTIONS: Option[] = [
  { value: 'tag', label: 'По тегу' },
  { value: 'ref', label: 'По ссылке' },
]

function ChoiceHeader({ col, choice, sort, onSort, thRef, thStyle, extra }: Props & { choice: Choice }) {
  const [opened, setOpened] = useState(false)
  // Папки грузятся только когда меню открыто
  const folders = useTagTree(choice.kind === 'folder' ? choice.category : '', opened && choice.kind === 'folder')

  let options: Option[] = []
  if (choice.kind === 'pair') options = PAIR_OPTIONS
  else if (choice.kind === 'table') options = tableOptions(choice.tables)
  else if (folders.data) {
    options = folders.data.filter((n) => n.tag.isFolder).map((n) => ({ value: String(n.tag.id), label: n.tag.name }))
  }

  const active = sort.sortBy === col.key
  // Подпись выбранного варианта под заголовком. Для папки берём из загруженного списка, если он уже есть.
  const chosenLabel = active ? (options.find((o) => o.value === sort.choice)?.label ?? sort.choice) : null

  const pick = (value: string) => onSort({ sortBy: col.key, choice: value, direction: 'asc' })

  return (
    <Table.Th ref={thRef} style={thStyle}>
      <Menu opened={opened} onChange={setOpened} position="bottom-start" withinPortal>
        <Menu.Target>
          <UnstyledButton fw={700} fz="sm">
            {col.title} {active ? arrow(sort) : '▾'}
            {chosenLabel && (
              <Text size="xs" c="dimmed" fw={400}>
                {chosenLabel}
              </Text>
            )}
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>{choice.kind === 'folder' ? 'Сортировать по папке' : 'Сортировать по'}</Menu.Label>
          {choice.kind === 'folder' && folders.isLoading && (
            <Menu.Item disabled leftSection={<Loader size={12} />}>
              Загрузка
            </Menu.Item>
          )}
          {choice.kind === 'folder' && folders.data && options.length === 0 && (
            <Menu.Item disabled>В справочнике нет папок</Menu.Item>
          )}
          {options.map((o) => (
            <Menu.Item key={o.value} onClick={() => pick(o.value)} fw={active && sort.choice === o.value ? 700 : 400}>
              {o.label}
            </Menu.Item>
          ))}
          {active && (
            <>
              <Menu.Divider />
              <Menu.Item onClick={() => onSort({ ...sort, direction: sort.direction === 'desc' ? 'asc' : 'desc' })}>
                {sort.direction === 'desc' ? 'По возрастанию ▲' : 'По убыванию ▼'}
              </Menu.Item>
              <Menu.Item color="red" onClick={() => onSort({})}>
                Сбросить сортировку
              </Menu.Item>
            </>
          )}
        </Menu.Dropdown>
      </Menu>
      {extra}
    </Table.Th>
  )
}
