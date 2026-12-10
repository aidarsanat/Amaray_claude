import { Paper, Text, UnstyledButton } from '@mantine/core'
import type { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion'
import { forwardRef, useImperativeHandle, useState } from 'react'
import type { RefDto } from '../../api/types'
import { tableByType } from '../../tables'

export interface ListHandle {
  onKeyDown: (p: SuggestionKeyDownProps) => boolean
}

/** Выпадающий список подсказок под курсором. */
export const MentionList = forwardRef<ListHandle, SuggestionProps<RefDto>>(function MentionList({ items, command }, ref) {
  const [selected, setSelected] = useState(0)
  const [prevItems, setPrevItems] = useState(items)
  if (prevItems !== items) {
    // новый список подсказок: выделение снова на первом пункте
    setPrevItems(items)
    setSelected(0)
  }

  const pick = (i: number) => {
    const r = items[i]
    if (r) command({ id: `${r.type}:${r.id}`, label: r.name })
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (event.key === 'ArrowUp') {
        setSelected((s) => (s + items.length - 1) % Math.max(items.length, 1))
        return true
      }
      if (event.key === 'ArrowDown') {
        setSelected((s) => (s + 1) % Math.max(items.length, 1))
        return true
      }
      if (event.key === 'Enter') {
        pick(selected)
        return true
      }
      return false
    },
  }))

  return (
    <Paper shadow="md" withBorder p={4} miw={240}>
      {items.length === 0 && (
        <Text size="sm" c="dimmed" p={4}>
          Ничего не найдено
        </Text>
      )}
      {items.map((r, i) => (
        <UnstyledButton
          key={`${r.type}:${r.id}`}
          onClick={() => pick(i)}
          display="block"
          w="100%"
          p={4}
          style={{ borderRadius: 4, background: i === selected ? 'var(--mantine-color-blue-light)' : undefined }}
        >
          <Text size="sm">
            {r.name || '—'}{' '}
            <Text span size="xs" c="dimmed">
              {tableByType(r.type)?.title}
            </Text>
          </Text>
        </UnstyledButton>
      ))}
    </Paper>
  )
})
