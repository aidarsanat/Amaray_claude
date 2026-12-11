import { ColorSwatch, Group, Stack, Text, Tooltip } from '@mantine/core'
import type { CellDto, CharacterAge, RecordDto } from '../api/types'
import { CellView } from './CellView'

const num = (v: unknown) => (typeof v === 'number' ? v : null)

/** Возраст: промежуток, годы жизни «326–384» и возраст по текущему году мира. */
export function AgeView({ r }: { r: RecordDto }) {
  const birth = num(r.fields.birthYear)
  const death = num(r.fields.deathYear)
  const age = r.extras?.age as CharacterAge | undefined
  const years = birth != null || death != null ? `${birth ?? '?'}–${death ?? ''}` : null

  // Не родился к текущему году мира: метка вместо возраста. Умер: метка и возраст на момент смерти
  let ageText: string | null = null
  if (age?.state === 'NOT_BORN') ageText = 'не родился'
  else if (age?.state === 'DEAD') ageText = age.age != null ? `умер в ${age.age}` : 'умер'
  else if (age?.age != null) ageText = String(age.age)

  return (
    <Stack gap={2}>
      <CellView cell={r.cells.ageRange as CellDto | undefined} />
      {(years || ageText) && (
        <Text size="sm">
          {years}
          {years && ageText && ' · '}
          {ageText && <b>{ageText}</b>}
        </Text>
      )}
    </Stack>
  )
}

/** Внешность: рост и кружки цвета кожи, волос и глаз. */
export function AppearanceView({ r }: { r: RecordDto }) {
  const a = r.fields.appearance as Record<string, unknown> | null
  if (!a) return null
  const colors: [string, unknown][] = [
    ['Кожа', a.skinColor],
    ['Волосы', a.hairColor],
    ['Глаза', a.eyeColor],
  ]
  return (
    <Group gap={6} wrap="nowrap">
      {num(a.height) != null && (
        <Text size="sm" style={{ whiteSpace: 'nowrap' }}>
          {num(a.height)} см
        </Text>
      )}
      {colors.map(([label, c]) =>
        typeof c === 'string' ? (
          <Tooltip key={label} label={`${label}: ${c}`}>
            <ColorSwatch color={c} size={16} />
          </Tooltip>
        ) : null,
      )}
    </Group>
  )
}

/** Годы события «244–256» или «244». */
function eventYears(r: RecordDto): string | null {
  const start = num(r.fields.year)
  const end = num(r.fields.endYear)
  if (start == null && end == null) return null
  return start === end || end == null ? String(start) : `${start ?? '?'}–${end}`
}

/** Период события: промежуток и под ним годы. */
export function PeriodView({ r }: { r: RecordDto }) {
  const years = eventYears(r)
  return (
    <Stack gap={2}>
      <CellView cell={r.cells.ageRange as CellDto | undefined} />
      {years && <Text size="sm">{years}</Text>}
    </Stack>
  )
}
