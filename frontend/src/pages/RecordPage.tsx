import { Alert, Anchor, Card, Group, Image, Loader, SimpleGrid, Stack, Table, Text, Title, Typography } from '@mantine/core'
import { Link, useParams } from 'react-router'
import { useRecord } from '../api/client'
import type { RecordDto } from '../api/types'
import { CellView, RefChip } from '../components/CellView'
import { AgeView, AppearanceView, YearsView } from '../components/SpecialCells'
import { CellEditor } from '../components/editor/CellEditor'
import { AGE_RANGE_EDIT, columnTitle, tableByPath, tableByType, type TableDef } from '../tables'

// Пока страница только показывает данные. Правка полей и редактор текста появятся позже.

function LongText({ title, html }: { title: string; html: unknown }) {
  if (typeof html !== 'string' || !html.trim()) return null
  return (
    <Card withBorder>
      <Title order={4} mb="xs">
        {title}
      </Title>
      {/* Текст хранится как HTML (так его будет сохранять редактор Tiptap) */}
      <Typography>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </Typography>
    </Card>
  )
}

function Values({ table, r }: { table: TableDef; r: RecordDto }) {
  const rows = table.columns.filter((c) => c.view !== 'name')
  return (
    <Table withRowBorders={false} verticalSpacing={6}>
      <Table.Tbody>
        {rows.map((c) => (
          <Table.Tr key={c.key}>
            <Table.Td w={180} c="dimmed" style={{ verticalAlign: 'top' }}>
              {c.title}
            </Table.Td>
            <Table.Td>
              {c.view === 'field' && <Text size="sm">{r.fields[c.key] == null ? '' : String(r.fields[c.key])}</Text>}
              {c.view === 'cell' &&
                (c.edit ? (
                  <CellEditor path={table.path} recordId={r.id} column={c.key} title={c.title} edit={c.edit} cell={r.cells[c.key]}>
                    <CellView cell={r.cells[c.key]} />
                  </CellEditor>
                ) : (
                  <CellView cell={r.cells[c.key]} />
                ))}
              {c.view === 'age' && (
                <CellEditor path={table.path} recordId={r.id} column="ageRange" title="Промежуток" edit={AGE_RANGE_EDIT} cell={r.cells.ageRange}>
                  <AgeView r={r} />
                </CellEditor>
              )}
              {c.view === 'appearance' && <AppearanceView r={r} />}
              {c.view === 'years' && <YearsView r={r} />}
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}

export function RecordPage() {
  const { table: path, id } = useParams()
  const table = tableByPath(path)
  const { data: r, isLoading, error } = useRecord(path ?? '', id ?? '')

  if (!table) return <Text>Такой таблицы нет</Text>
  if (isLoading) return <Loader />
  if (error) return <Alert color="red">{error.message}</Alert>
  if (!r) return null

  const image = typeof r.fields.image === 'string' ? r.fields.image : null
  const gallery = (r.extras?.gallery as string[] | undefined) ?? []
  const appearance = r.fields.appearance as Record<string, unknown> | null

  return (
    <Stack>
      <Anchor component={Link} to={`/${table.path}`} size="sm">
        ← {table.title}
      </Anchor>

      <Group align="flex-start" wrap="nowrap" gap="xl">
        {image && <Image src={image} w={220} radius="md" />}
        <Stack gap="xs" style={{ flex: 1 }}>
          <Title order={2}>{r.name || '—'}</Title>
          {typeof r.fields.nickname === 'string' && r.fields.nickname && (
            <Text c="dimmed">«{r.fields.nickname}»</Text>
          )}
          <Values table={table} r={r} />
        </Stack>
      </Group>

      <LongText title="Описание" html={r.fields.description} />
      <LongText title="Особенности" html={r.fields.features} />
      <LongText title="Особенности внешности" html={appearance?.features} />

      {r.backlinks && r.backlinks.length > 0 && (
        <Card withBorder>
          <Title order={4} mb="xs">
            Упоминается в
          </Title>
          <Stack gap={6}>
            {r.backlinks.map((b) => (
              <Group key={`${b.type}:${b.column}`} gap="xs">
                <Text size="sm" c="dimmed">
                  {tableByType(b.type)?.title} → {columnTitle(b.type, b.column)}:
                </Text>
                {b.refs.map((ref) => (
                  <RefChip key={ref.id} r={ref} />
                ))}
              </Group>
            ))}
          </Stack>
        </Card>
      )}

      {gallery.length > 0 && (
        <Card withBorder>
          <Title order={4} mb="xs">
            Картинки
          </Title>
          <SimpleGrid cols={{ base: 2, sm: 4 }}>
            {gallery.map((url) => (
              <Image key={url} src={url} radius="sm" />
            ))}
          </SimpleGrid>
        </Card>
      )}
    </Stack>
  )
}
