import { Box, Button, Divider, Group, Popover, Stack, Table, Text } from '@mantine/core'
import { useState, type ReactNode } from 'react'
import { useSaveFields } from '../../api/useSaveFields'
import type { RecordDto } from '../../api/types'
import { AGE_RANGE_EDIT } from '../../tables'
import { EditableField } from '../fields/EditableField'
import { Picker } from './CellEditor'

const EMPTY = { refs: [], pairs: [], text: null }

/**
 * Окно правки периода события: все 3 значения из дока в одном месте, как «Возраст» у персонажа.
 * 1) промежуток (тег), 2) год начала, 3) год конца. Конец не может быть раньше начала (проверяет сервер).
 */
export function PeriodEditor({ path, r, children }: { path: string; r: RecordDto; children: ReactNode }) {
  const [opened, setOpened] = useState(false)
  const save = useSaveFields(path, r.id)

  return (
    <Popover opened={opened} onChange={setOpened} width={400} position="bottom-start" shadow="md" withinPortal>
      <Popover.Target>
        <Box
          onClick={(e) => {
            e.stopPropagation()
            setOpened((o) => !o)
          }}
          className="cell-hit"
          style={{ cursor: 'pointer', minHeight: 24, minWidth: 40 }}
        >
          {children}
        </Box>
      </Popover.Target>
      <Popover.Dropdown onClick={(e) => e.stopPropagation()}>
        {opened && (
          <Stack gap="xs">
            <Text size="sm" fw={700}>
              Период
            </Text>
            <Table withRowBorders={false} verticalSpacing={4}>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td w={130} c="dimmed">
                    Год начала
                  </Table.Td>
                  <Table.Td>
                    <EditableField kind="number" value={r.fields.year} onSave={(v) => save({ year: v })} />
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td c="dimmed">Год конца</Table.Td>
                  <Table.Td>
                    <EditableField
                      kind="number"
                      value={r.fields.endYear}
                      placeholder="— (если событие длилось)"
                      onSave={(v) => save({ endYear: v })}
                    />
                  </Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
            <Divider label="Промежуток" labelPosition="left" />
            <Picker
              path={path}
              recordId={r.id}
              column="ageRange"
              title=""
              edit={AGE_RANGE_EDIT}
              cell={r.cells.ageRange ?? EMPTY}
            />
            <Group justify="flex-end">
              <Button size="xs" variant="default" onClick={() => setOpened(false)}>
                Закрыть
              </Button>
            </Group>
          </Stack>
        )}
      </Popover.Dropdown>
    </Popover>
  )
}
