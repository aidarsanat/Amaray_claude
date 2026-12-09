import { Alert, Anchor, Card, Group, Image, Loader, SimpleGrid, Stack, Table, Text, Title, Typography } from '@mantine/core'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useRecord } from '../api/client'
import type { CharacterAge, RecordDto } from '../api/types'
import { CellView, RefChip } from '../components/CellView'
import { CellEditor } from '../components/editor/CellEditor'
import { EditableField } from '../components/fields/EditableField'
import { useSaveFields } from '../api/useSaveFields'
import { DeleteRecordButton, ImageButtons } from '../components/RecordActions'
import { AGE_RANGE_EDIT, columnTitle, tableByPath, tableByType, type Column, type TableDef } from '../tables'

type Save = (fields: Record<string, unknown>) => Promise<void>

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Table.Tr>
      <Table.Td w={190} c="dimmed" style={{ verticalAlign: 'top' }}>
        {label}
      </Table.Td>
      <Table.Td>{children}</Table.Td>
    </Table.Tr>
  )
}

/** Длинное поле (описание, особенности). Пока простой текст, позже здесь будет редактор Tiptap. */
function LongText({ title, value, onSave }: { title: string; value: unknown; onSave: (v: string | null) => Promise<unknown> }) {
  const html = typeof value === 'string' ? value : null
  // Текст из старого редактора хранится как HTML: его показываем с разметкой
  const looksLikeHtml = html != null && /<\w+[^>]*>/.test(html)
  return (
    <Card withBorder>
      <Title order={4} mb="xs">
        {title}
      </Title>
      <EditableField
        kind="multiline"
        value={html}
        placeholder="Нажмите, чтобы написать"
        onSave={(v) => onSave(v as string | null)}
        display={
          looksLikeHtml ? (
            <Typography>
              <div dangerouslySetInnerHTML={{ __html: html! }} />
            </Typography>
          ) : undefined
        }
      />
    </Card>
  )
}

/** Годы жизни, ручной возраст и промежуток персонажа. */
function AgeRows({ r, path, save }: { r: RecordDto; path: string; save: Save }) {
  const age = r.extras?.age as CharacterAge | undefined
  const computed =
    age?.state === 'NOT_BORN' ? 'ещё не родился' : age?.age != null && age.state !== 'MANUAL' ? `${age.age}${age.state === 'DEAD' ? ' (умер)' : ''}` : null
  return (
    <>
      <Row label="Промежуток">
        <CellEditor path={path} recordId={r.id} column="ageRange" title="Промежуток" edit={AGE_RANGE_EDIT} cell={r.cells.ageRange}>
          <CellView cell={r.cells.ageRange} />
        </CellEditor>
      </Row>
      <Row label="Год рождения">
        <EditableField kind="number" value={r.fields.birthYear} onSave={(v) => save({ birthYear: v })} />
      </Row>
      <Row label="Год смерти">
        <EditableField kind="number" value={r.fields.deathYear} onSave={(v) => save({ deathYear: v })} />
      </Row>
      <Row label="Возраст">
        {computed ? (
          <Text size="sm">
            <b>{computed}</b>{' '}
            <Text span size="xs" c="dimmed">
              по текущему году мира
            </Text>
          </Text>
        ) : (
          // Нет года мира или года рождения: возраст вписывается вручную
          <EditableField kind="number" value={r.fields.age} placeholder="— (вписать вручную)" onSave={(v) => save({ age: v })} />
        )}
      </Row>
    </>
  )
}

function AppearanceRows({ r, save }: { r: RecordDto; save: Save }) {
  const a = (r.fields.appearance as Record<string, unknown> | null) ?? {}
  const set = (key: string) => (v: string | number | null) => save({ appearance: { [key]: v } })
  return (
    <>
      <Row label="Рост, см">
        <EditableField kind="number" value={a.height} onSave={set('height')} />
      </Row>
      {(
        [
          ['skinColor', 'Цвет кожи'],
          ['hairColor', 'Цвет волос'],
          ['eyeColor', 'Цвет глаз'],
        ] as const
      ).map(([key, label]) => (
        <Row key={key} label={label}>
          <EditableField
            kind="color"
            value={a[key]}
            onSave={set(key)}
            display={
              <Group gap={6}>
                <div style={{ width: 18, height: 18, borderRadius: 9, background: String(a[key]), border: '1px solid #888' }} />
                <Text size="sm">{String(a[key])}</Text>
              </Group>
            }
          />
        </Row>
      ))}
    </>
  )
}

function Values({ table, r, save }: { table: TableDef; r: RecordDto; save: Save }) {
  const rows: ReactNode[] = []
  const cellRow = (c: Column) => (
    <Row key={c.key} label={c.title}>
      {c.edit ? (
        <CellEditor path={table.path} recordId={r.id} column={c.key} title={c.title} edit={c.edit} cell={r.cells[c.key]}>
          <CellView cell={r.cells[c.key]} />
        </CellEditor>
      ) : (
        <CellView cell={r.cells[c.key]} />
      )}
    </Row>
  )

  for (const c of table.columns) {
    if (c.view === 'name') continue
    if (c.view === 'field') {
      rows.push(
        <Row key={c.key} label={c.title}>
          <EditableField value={r.fields[c.key]} onSave={(v) => save({ [c.key]: v })} />
        </Row>,
      )
    } else if (c.view === 'cell') rows.push(cellRow(c))
    else if (c.view === 'age') rows.push(<AgeRows key="age" r={r} path={table.path} save={save} />)
    else if (c.view === 'appearance') rows.push(<AppearanceRows key="appearance" r={r} save={save} />)
    else if (c.view === 'years') {
      rows.push(
        <Row key="year" label="Год начала">
          <EditableField kind="number" value={r.fields.year} onSave={(v) => save({ year: v })} />
        </Row>,
        <Row key="endYear" label="Год окончания">
          <EditableField kind="number" value={r.fields.endYear} onSave={(v) => save({ endYear: v })} />
        </Row>,
      )
    }
  }

  return (
    <Table withRowBorders={false} verticalSpacing={6}>
      <Table.Tbody>{rows}</Table.Tbody>
    </Table>
  )
}

/** Название записи: у персонажа имя и фамилия отдельными полями. */
function NameFields({ table, r, save }: { table: TableDef; r: RecordDto; save: Save }) {
  if (table.type !== 'CHARACTER') {
    return <EditableField value={r.fields.name} size="xl" fw={700} placeholder="Без названия" onSave={(v) => save({ name: v })} />
  }
  return (
    <Group gap="md" align="flex-start">
      <EditableField value={r.fields.firstName} size="xl" fw={700} placeholder="Имя" onSave={(v) => save({ firstName: v })} />
      <EditableField value={r.fields.lastName} size="xl" fw={700} placeholder="Фамилия" onSave={(v) => save({ lastName: v })} />
    </Group>
  )
}

function RecordView({ table, r }: { table: TableDef; r: RecordDto }) {
  const save = useSaveFields(table.path, r.id)
  const image = typeof r.fields.image === 'string' ? r.fields.image : null
  const gallery = (r.extras?.gallery as string[] | undefined) ?? []
  const appearance = r.fields.appearance as Record<string, unknown> | null
  const has = (key: string) => key in r.fields

  return (
    <Stack>
      <Group justify="space-between">
        <Anchor component={Link} to={`/${table.path}`} size="sm">
          ← {table.title}
        </Anchor>
        <DeleteRecordButton table={table} id={r.id} name={r.name} />
      </Group>

      <Group align="flex-start" wrap="nowrap" gap="xl">
        <Stack gap={6} w={220} style={{ flexShrink: 0 }}>
          {image && <Image src={image} radius="md" />}
          <ImageButtons path={table.path} id={r.id} hasImage={!!image} />
        </Stack>
        <Stack gap="xs" style={{ flex: 1 }}>
          <NameFields table={table} r={r} save={save} />
          <Values table={table} r={r} save={save} />
        </Stack>
      </Group>

      {has('description') && <LongText title="Описание" value={r.fields.description} onSave={(v) => save({ description: v })} />}
      {has('features') && <LongText title="Особенности" value={r.fields.features} onSave={(v) => save({ features: v })} />}
      {table.type === 'CHARACTER' && (
        <LongText
          title="Особенности внешности"
          value={appearance?.features}
          onSave={(v) => save({ appearance: { features: v } })}
        />
      )}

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

export function RecordPage() {
  const { table: path, id } = useParams()
  const table = tableByPath(path)
  const { data: r, isLoading, error } = useRecord(path ?? '', id ?? '')

  if (!table) return <Text>Такой таблицы нет</Text>
  if (isLoading) return <Loader />
  if (error) return <Alert color="red">{error.message}</Alert>
  if (!r) return null
  return <RecordView table={table} r={r} />
}
