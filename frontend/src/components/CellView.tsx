import { Badge, Group, Text } from '@mantine/core'
import { Link } from 'react-router'
import type { CellDto, PairDto, RefDto } from '../api/types'
import { tableByType } from '../tables'

/** Плашка: тег (цветной, без страницы) или ссылка на запись (кликабельная). */
export function RefChip({ r }: { r: RefDto }) {
  if (r.type === 'TAG') {
    return (
      <Badge color={r.color ?? 'gray'} variant="light" radius="sm" tt="none">
        {r.name}
      </Badge>
    )
  }
  const table = tableByType(r.type)
  return (
    <Badge
      component={Link}
      to={`/${table?.path}/${r.id}`}
      color="blue"
      variant="outline"
      radius="sm"
      tt="none"
      style={{ cursor: 'pointer' }}
      onClick={(e) => e.stopPropagation()}
    >
      {r.name}
    </Badge>
  )
}

/** Пары с одним тегом собираются в одну плашку: «Межвидовое: Люди, Гномы». */
function groupPairs(pairs: PairDto[]) {
  const groups: { tag: RefDto | null; refs: RefDto[] }[] = []
  for (const p of pairs) {
    const last = groups[groups.length - 1]
    if (last && p.tag && last.tag?.id === p.tag.id) {
      if (p.ref) last.refs.push(p.ref)
    } else {
      groups.push({ tag: p.tag, refs: p.ref ? [p.ref] : [] })
    }
  }
  return groups
}

/** Содержимое ячейки: плашки по порядку, затем свободный текст. */
export function CellView({ cell }: { cell: CellDto | undefined }) {
  if (!cell) return null
  const hasValues = cell.refs.length > 0 || cell.pairs.length > 0
  if (!hasValues && !cell.text) return null

  return (
    <Group gap={4} wrap="wrap">
      {cell.refs.map((r) => (
        <RefChip key={`${r.type}:${r.id}`} r={r} />
      ))}
      {groupPairs(cell.pairs).map((g, i) => (
        <Group key={i} gap={2} wrap="nowrap">
          {g.tag && <RefChip r={g.tag} />}
          {g.tag && g.refs.length > 0 && <Text size="xs">:</Text>}
          {g.refs.map((r) => (
            <RefChip key={`${r.type}:${r.id}`} r={r} />
          ))}
        </Group>
      ))}
      {cell.text && (
        <Text size="sm" c="dimmed" fs="italic">
          {cell.text}
        </Text>
      )}
    </Group>
  )
}
