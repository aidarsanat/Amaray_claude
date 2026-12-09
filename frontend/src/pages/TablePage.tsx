import { Alert, Anchor, Group, Loader, Table, Text, TextInput, Title, Tooltip, UnstyledButton } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useRecords, type ListParams } from '../api/client'
import type { RecordDto } from '../api/types'
import { CellView } from '../components/CellView'
import { AgeView, AppearanceView, YearsView } from '../components/SpecialCells'
import { tableByPath, type Column, type TableDef } from '../tables'

function CellFor({ col, r, path }: { col: Column; r: RecordDto; path: string }) {
  switch (col.view) {
    case 'name':
      return (
        <Anchor component={Link} to={`/${path}/${r.id}`} fw={500}>
          {r.name || '—'}
        </Anchor>
      )
    case 'field': {
      const v = r.fields[col.key]
      return v == null ? null : <Text size="sm">{String(v)}</Text>
    }
    case 'cell':
      return <CellView cell={r.cells[col.key]} />
    case 'age':
      return <AgeView r={r} />
    case 'appearance':
      return <AppearanceView r={r} />
    case 'years':
      return <YearsView r={r} />
  }
}

/** Заголовок столбца: клик сортирует по возрастанию, второй клик по убыванию, третий снимает сортировку. */
function HeaderCell({ col, sort, onSort }: { col: Column; sort: ListParams; onSort: (s: ListParams) => void }) {
  if (col.sort === 'none') return <Table.Th>{col.title}</Table.Th>
  if (col.sort === 'choice') {
    return (
      <Table.Th>
        <Tooltip label="Сортировка с выбором появится следующим шагом">
          <span>{col.title}</span>
        </Tooltip>
      </Table.Th>
    )
  }
  const key = col.sortBy ?? col.key
  const active = sort.sortBy === key
  const next = (): ListParams => {
    if (!active) return { sortBy: key, direction: 'asc' }
    if (sort.direction === 'asc') return { sortBy: key, direction: 'desc' }
    return {}
  }
  return (
    <Table.Th>
      <UnstyledButton onClick={() => onSort(next())} fw={700} fz="sm">
        {col.title} {active ? (sort.direction === 'desc' ? '▼' : '▲') : ''}
      </UnstyledButton>
    </Table.Th>
  )
}

function RecordsTable({ table }: { table: TableDef }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [debounced] = useDebouncedValue(search, 300)
  const [sort, setSort] = useState<ListParams>({})
  const { data, isLoading, isFetching, error } = useRecords(table.path, { search: debounced.trim(), ...sort })

  return (
    <>
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <Title order={2}>{table.title}</Title>
          {isFetching && <Loader size="xs" />}
        </Group>
        <TextInput placeholder="Поиск" value={search} onChange={(e) => setSearch(e.currentTarget.value)} w={280} />
      </Group>

      {error && (
        <Alert color="red" mb="md" title="Не удалось загрузить">
          {error.message}. Проверьте, что бэкенд запущен на порту 8080.
        </Alert>
      )}
      {isLoading && <Loader />}

      {data && (
        <>
          <Table.ScrollContainer minWidth={800}>
            <Table striped highlightOnHover withTableBorder verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  {table.columns.map((c) => (
                    <HeaderCell key={c.key} col={c} sort={sort} onSort={setSort} />
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.items.map((r) => (
                  <Table.Tr key={r.id} onClick={() => navigate(`/${table.path}/${r.id}`)} style={{ cursor: 'pointer' }}>
                    {table.columns.map((c) => (
                      <Table.Td key={c.key}>
                        <CellFor col={c} r={r} path={table.path} />
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm" c="dimmed" mt="xs">
            {data.items.length === 0 ? 'Записей нет' : `Всего: ${data.total}`}
          </Text>
        </>
      )}
    </>
  )
}

export function TablePage() {
  const { table: path } = useParams()
  const table = tableByPath(path)
  if (!table) return <Text>Такой таблицы нет</Text>
  // key сбрасывает поиск и сортировку при переходе на другую таблицу
  return <RecordsTable key={table.path} table={table} />
}
