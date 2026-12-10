import { Box, ColorInput, Group, NumberInput, Text, Textarea, TextInput } from '@mantine/core'
import { useState, type ReactNode } from 'react'

type Kind = 'text' | 'number' | 'multiline' | 'color'

interface Props {
  value: unknown
  kind?: Kind
  placeholder?: string
  /** Сохранить новое значение. null значит «очистить». Ошибка показывается под полем. */
  onSave: (v: string | number | null) => Promise<unknown>
  /** Как показывать значение, когда поле не правится. По умолчанию просто текст. */
  display?: ReactNode
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  fw?: number
}

/**
 * Поле, которое правится по клику, как ячейка в Google Таблицах.
 * Enter или уход с поля сохраняет, Escape отменяет. В многострочном поле Enter переносит строку,
 * а сохраняет Ctrl+Enter или уход с поля.
 */
export function EditableField({ value, kind = 'text', placeholder = '—', onSave, display, size = 'sm', fw }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<string | number>('')
  const [error, setError] = useState<string | null>(null)

  const start = () => {
    setDraft(value == null ? '' : (value as string | number))
    setError(null)
    setEditing(true)
  }

  const commit = async () => {
    const next = typeof draft === 'string' ? (draft.trim() === '' ? null : draft) : draft
    if (next === (value ?? null)) return setEditing(false)
    try {
      await onSave(next)
      setEditing(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setEditing(false)
    if (e.key === 'Enter' && (kind !== 'multiline' || e.ctrlKey)) {
      e.preventDefault()
      commit()
    }
  }

  if (!editing) {
    const empty = value == null || value === ''
    return (
      <Box onClick={start} style={{ cursor: 'text', minHeight: 22, minWidth: 40 }} title="Нажмите, чтобы изменить">
        {display && !empty ? (
          display
        ) : (
          <Text size={size} fw={fw} c={empty ? 'dimmed' : undefined} style={{ whiteSpace: 'pre-wrap' }}>
            {empty ? placeholder : String(value)}
          </Text>
        )}
      </Box>
    )
  }

  const common = { size, error, autoFocus: true, onBlur: commit, onKeyDown: keys }
  return (
    <Group gap={4} wrap="nowrap" onClick={(e) => e.stopPropagation()}>
      {kind === 'number' && (
        <NumberInput {...common} value={draft} onChange={(v) => setDraft(v === '' ? '' : v)} allowDecimal={false} w={140} />
      )}
      {kind === 'text' && (
        <TextInput {...common} value={String(draft)} onChange={(e) => setDraft(e.currentTarget.value)} style={{ flex: 1 }} />
      )}
      {kind === 'multiline' && (
        <Textarea
          {...common}
          autosize
          minRows={3}
          value={String(draft)}
          onChange={(e) => setDraft(e.currentTarget.value)}
          description="Ctrl+Enter или клик мимо поля сохраняет, Escape отменяет"
          style={{ flex: 1 }}
        />
      )}
      {kind === 'color' && (
        <ColorInput
          {...common}
          format="hex"
          value={String(draft)}
          onChange={setDraft}
          // выбор в палитре тоже сохраняется: onBlur срабатывает при уходе с поля
          w={160}
        />
      )}
    </Group>
  )
}
