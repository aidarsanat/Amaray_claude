import { Badge, Loader, ScrollArea, Stack, Text, UnstyledButton } from '@mantine/core'
import { useRefSuggest, useTagTree } from '../../api/client'
import type { RefDto, RefType } from '../../api/types'
import { tableByType, TYPE_CATEGORY } from '../../tables'
import { Breadcrumbs } from './Breadcrumbs'
import { childrenOf, EMPTY_NAV, type RefNav } from './helpers'

interface Props {
  targets: RefType[]
  query: string
  nav: RefNav
  setNav: (n: RefNav) => void
  onPick: (r: RefDto) => void
  /** Записи, которые уже выбраны: в списке они отмечены. */
  selected: RefDto[]
}

const tableTitle = (t: RefType) => tableByType(t)?.title ?? t

/**
 * Выбор записи. Если столбец принимает несколько таблиц, сначала выбирается таблица (папка-класс),
 * затем папки-типы этой таблицы (только для навигации), затем сама запись.
 * При наборе поиск идёт по текущей таблице и папке, а если таблица не выбрана, то по всем.
 */
export function RefBrowser({ targets, query, nav, setNav, onPick, selected }: Props) {
  const table = nav.table ?? (targets.length === 1 ? targets[0] : null)
  const typeCategory = table ? TYPE_CATEGORY[table] : undefined
  const folder = nav.folders[nav.folders.length - 1] ?? null
  const q = query.trim()

  const tree = useTagTree(typeCategory ?? '', !!typeCategory)
  const records = useRefSuggest(table ? [table] : targets, q, folder?.id ?? null, table != null || q.length > 0)

  const crumbs = [
    ...(targets.length > 1 ? [{ label: 'Все', onClick: () => setNav(EMPTY_NAV) }] : []),
    ...(table ? [{ label: tableTitle(table), onClick: () => setNav({ table: nav.table, folders: [] }) }] : []),
    ...nav.folders.map((f, i) => ({ label: f.name, onClick: () => setNav({ ...nav, folders: nav.folders.slice(0, i + 1) }) })),
  ]

  const isSelected = (r: RefDto) => selected.some((s) => s.type === r.type && s.id === r.id)

  // Несколько таблиц и ничего не набрано: показываем папки-классы
  if (!table && !q) {
    return (
      <Stack gap={4}>
        {targets.map((t) => (
          <UnstyledButton key={t} onClick={() => setNav({ table: t, folders: [] })}>
            <Text size="sm">🗂 {tableTitle(t)}</Text>
          </UnstyledButton>
        ))}
      </Stack>
    )
  }

  const typeFolders = typeCategory && !q && tree.data ? childrenOf(tree.data, folder?.id ?? null) : []

  return (
    <Stack gap={6}>
      <Breadcrumbs items={crumbs} />
      <ScrollArea.Autosize mah={260}>
        <Stack gap={4}>
          {typeFolders.map((n) => (
            <UnstyledButton key={n.tag.id} onClick={() => setNav({ table: nav.table, folders: [...nav.folders, n.tag] })}>
              <Text size="sm">📁 {n.tag.name}</Text>
            </UnstyledButton>
          ))}
          {records.isLoading && <Loader size="sm" />}
          {records.data?.map((r) => (
            <UnstyledButton key={`${r.type}:${r.id}`} onClick={() => onPick(r)}>
              <Text size="sm" fw={isSelected(r) ? 700 : 400}>
                {r.name || '—'}
                {!table && (
                  <Badge ml={6} size="xs" variant="default" tt="none">
                    {tableTitle(r.type)}
                  </Badge>
                )}
                {isSelected(r) && ' ✓'}
              </Text>
            </UnstyledButton>
          ))}
          {records.data && records.data.length === 0 && typeFolders.length === 0 && (
            <Text size="sm" c="dimmed">
              {q ? 'Ничего не найдено' : 'Записей нет. Наберите название и нажмите «+»'}
            </Text>
          )}
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  )
}
