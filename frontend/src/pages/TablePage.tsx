import { ActionIcon, Alert, Button, Group, Loader, Switch, Table, Text, TextInput, Title } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useState } from 'react'
import { downloadText, toCsv } from '../export/csv'
import { Link, useParams } from 'react-router'
import { request, useRecords, type ListParams } from '../api/client'
import type { RecordDto } from '../api/types'
import { CellView } from '../components/CellView'
import { AgeEditor } from '../components/editor/AgeEditor'
import { PeriodEditor } from '../components/editor/PeriodEditor'
import { CellEditor } from '../components/editor/CellEditor'
import { EditableField } from '../components/fields/EditableField'
import { useSaveFields } from '../api/useSaveFields'
import { NewRecordButton } from '../components/RecordActions'
import { SortHeader } from '../components/SortHeader'
import { ResizeHandle, useColumnWidths } from '../components/ColumnResize'
import { AgeView, AppearanceView, PeriodView } from '../components/SpecialCells'
import { tableByPath, type Column, type TableDef } from '../tables'

/** Простое поле прямо в таблице (например, прозвище): клик и правка. */
function FieldCell({ path, r, field }: { path: string; r: RecordDto; field: string }) {
  const save = useSaveFields(path, r.id)
  return <EditableField value={r.fields[field]} placeholder="" onSave={(v) => save({ [field]: v })} />
}

/** Название (у персонажа имя): клик правит прямо в таблице, значок ↗ открывает страницу записи. */
function NameCell({ path, r, field }: { path: string; r: RecordDto; field: string }) {
  const save = useSaveFields(path, r.id)
  return (
    <Group gap={6} wrap="nowrap" align="flex-start">
      <ActionIcon
        component={Link}
        to={`/${path}/${r.id}`}
        title="Открыть страницу записи"
        aria-label="Открыть страницу записи"
        variant="light"
        size={26}
        fz={16}
        style={{ flexShrink: 0 }}
      >
        ↗
      </ActionIcon>
      <EditableField value={r.fields[field]} fw={500} placeholder="—" onSave={(v) => save({ [field]: v })} />
    </Group>
  )
}

function CellFor({ col, r, path }: { col: Column; r: RecordDto; path: string }) {
  switch (col.view) {
    case 'name':
      return <NameCell path={path} r={r} field={col.key} />
    case 'field':
      return <FieldCell path={path} r={r} field={col.key} />
    case 'cell':
      if (!col.edit) return <CellView cell={r.cells[col.key]} />
      return (
        <CellEditor path={path} recordId={r.id} column={col.key} title={col.title} edit={col.edit} cell={r.cells[col.key]}>
          <CellView cell={r.cells[col.key]} />
        </CellEditor>
      )
    case 'age':
      return (
        <AgeEditor path={path} r={r}>
          <AgeView r={r} />
        </AgeEditor>
      )
    case 'appearance':
      return <AppearanceView r={r} />
    case 'period':
      return (
        <PeriodEditor path={path} r={r}>
          <PeriodView r={r} />
        </PeriodEditor>
      )
  }
}

/** «Скачать CSV»: вся таблица целиком (без учёта поиска и сортировки на экране). */
function ExportButton({ table }: { table: TableDef }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const records: RecordDto[] = await (await request(`/api/${table.path}`)).json()
      const date = new Date().toISOString().slice(0, 10)
      downloadText(`${table.title} ${date}.csv`, toCsv(table, records))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button
      variant="default"
      onClick={run}
      loading={busy}
      title={error ?? 'Скачать всю таблицу в CSV для Google Таблиц или Excel'}
      color={error ? 'red' : undefined}
    >
      Скачать CSV
    </Button>
  )
}

function RecordsTable({ table }: { table: TableDef }) {
  const [search, setSearch] = useState('')
  const [debounced] = useDebouncedValue(search, 300)
  const [sort, setSort] = useState<ListParams>({})
  const [showHidden, setShowHidden] = useState(false)
  const { data, isLoading, isFetching, error } = useRecords(table.path, {
    search: debounced.trim(),
    ...sort,
    showHidden: sort.choice ? showHidden : undefined,
  })
  // Скрытые записи сервер добавляет в конец списка, поэтому они последние data.hidden строк
  const firstHidden = data && showHidden && sort.choice ? data.items.length - data.hidden : Infinity
  const cols = useColumnWidths(
    table.path,
    table.columns.map((c) => c.key),
  )
  const totalWidth = table.columns.reduce((sum, c) => sum + (cols.widths[c.key] ?? 0), 0)

  return (
    <>
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <Title order={2}>{table.title}</Title>
          {isFetching && <Loader size="xs" />}
        </Group>
        <Group gap="sm">
          <TextInput placeholder="Поиск" value={search} onChange={(e) => setSearch(e.currentTarget.value)} w={280} />
          <ExportButton table={table} />
          <NewRecordButton table={table} />
        </Group>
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
            <Table
              striped
              highlightOnHover
              withTableBorder
              withColumnBorders
              borderColor="dark.3"
              verticalSpacing="xs"
              // Когда ширины заданы, таблица держит их точно, а не подгоняет под экран
              style={cols.fixed ? { tableLayout: 'fixed', width: totalWidth } : undefined}
            >
              <Table.Thead>
                <Table.Tr>
                  {table.columns.map((c) => (
                    <SortHeader
                      key={c.key}
                      col={c}
                      sort={sort}
                      onSort={setSort}
                      thRef={cols.cellRef(c.key)}
                      thStyle={{
                        position: 'relative',
                        width: cols.fixed ? cols.widths[c.key] : undefined,
                      }}
                      extra={<ResizeHandle onStart={(x) => cols.startResize(c.key, x)} onReset={cols.reset} />}
                    />
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.items.map((r, i) => (
                  <Table.Tr key={r.id} style={{ opacity: i >= firstHidden ? 0.45 : 1 }}>
                    {table.columns.map((c) => (
                      <Table.Td key={c.key} style={{ verticalAlign: 'top', position: 'relative', overflowWrap: 'anywhere', overflow: cols.fixed ? 'hidden' : undefined }}>
                        <CellFor col={c} r={r} path={table.path} />
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Group gap="lg" mt="xs">
            <Text size="sm" c="dimmed">
              {data.items.length === 0 && data.hidden === 0 ? 'Записей нет' : `Всего: ${data.total}`}
            </Text>
            {sort.choice && data.hidden > 0 && (
              <Switch
                size="xs"
                checked={showHidden}
                onChange={(e) => setShowHidden(e.currentTarget.checked)}
                label={`Скрыто ${data.hidden}: нет значения из выбранного. Показать в конце`}
              />
            )}
          </Group>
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
