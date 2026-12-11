import { Box, Button, Divider, Group, Popover, Stack, Table, Text } from '@mantine/core'
import { useState, type ReactNode } from 'react'
import { useSaveFields } from '../../api/useSaveFields'
import type { CharacterAge, RecordDto } from '../../api/types'
import { AGE_RANGE_EDIT } from '../../tables'
import { EditableField } from '../fields/EditableField'
import { Picker } from './CellEditor'

const EMPTY = { refs: [], pairs: [], text: null }

/**
 * Окно правки возраста персонажа: все 4 значения из дока в одном месте.
 * 1) промежуток (тег), 2) год рождения, 3) год смерти,
 * 4) возраст: считается сам по текущему году мира, а вручную вписывается, только если года мира или года рождения нет.
 */
export function AgeEditor({ path, r, children }: { path: string; r: RecordDto; children: ReactNode }) {
  const [opened, setOpened] = useState(false)
  const save = useSaveFields(path, r.id)
  const age = r.extras?.age as CharacterAge | undefined
  const manual = !age || age.state === 'MANUAL'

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
              Возраст
            </Text>
            <Table withRowBorders={false} verticalSpacing={4}>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td w={130} c="dimmed">
                    Год рождения
                  </Table.Td>
                  <Table.Td>
                    <EditableField kind="number" value={r.fields.birthYear} onSave={(v) => save({ birthYear: v })} />
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td c="dimmed">Год смерти</Table.Td>
                  <Table.Td>
                    <EditableField
                      kind="number"
                      value={r.fields.deathYear}
                      placeholder="— (жив или неизвестно)"
                      onSave={(v) => save({ deathYear: v })}
                    />
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td c="dimmed">Возраст</Table.Td>
                  <Table.Td>
                    {manual ? (
                      <EditableField
                        kind="number"
                        value={r.fields.age}
                        placeholder="— (вписать вручную)"
                        onSave={(v) => save({ age: v })}
                      />
                    ) : (
                      <Text size="sm">
                        <b>{age.state === 'NOT_BORN' ? 'не родился' : age.state === 'DEAD' ? `умер в ${age.age}` : age.age}</b>{' '}
                        <Text span size="xs" c="dimmed">
                          считается по году мира
                        </Text>
                      </Text>
                    )}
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
