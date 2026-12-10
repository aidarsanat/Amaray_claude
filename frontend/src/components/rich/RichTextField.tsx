import { Button, Card, Group, Stack, Text, Title } from '@mantine/core'
import { useState } from 'react'
import { isEmptyHtml } from './html'
import { RichEditor } from './RichEditor'
import { useRichEditor } from './useRichEditor'
import { RichView } from './RichView'
import { SAVE_LABEL, useAutosave } from './useAutosave'

interface Props {
  title: string
  value: unknown
  onSave: (html: string | null) => Promise<unknown>
}

/**
 * Длинное поле записи (описание, особенности). Обычно показывается как текст,
 * кнопка «Изменить» открывает редактор. Пока редактор открыт, текст сохраняется сам.
 */
export function RichTextField({ title, value, onSave }: Props) {
  const [editing, setEditing] = useState(false)
  const html = typeof value === 'string' ? value : null

  return (
    <Card withBorder>
      <Group justify="space-between" mb="xs">
        <Title order={4}>{title}</Title>
        {!editing && (
          <Button size="xs" variant="default" onClick={() => setEditing(true)}>
            Изменить
          </Button>
        )}
      </Group>
      {editing ? (
        <FieldEditor initial={html ?? ''} onSave={onSave} onDone={() => setEditing(false)} />
      ) : html && !isEmptyHtml(html) ? (
        <RichView html={html} />
      ) : (
        <Text size="sm" c="dimmed" style={{ cursor: 'pointer' }} onClick={() => setEditing(true)}>
          Нажмите, чтобы написать
        </Text>
      )}
    </Card>
  )
}

function FieldEditor({ initial, onSave, onDone }: { initial: string; onSave: Props['onSave']; onDone: () => void }) {
  const autosave = useAutosave((v) => onSave(isEmptyHtml(v) ? null : v))
  const editor = useRichEditor(initial, autosave.change)
  return (
    <Stack gap="xs">
      <RichEditor editor={editor} />
      <Group justify="space-between">
        <Text size="xs" c={autosave.state === 'error' ? 'red' : 'dimmed'}>
          {SAVE_LABEL[autosave.state]}
          {autosave.error && `: ${autosave.error}`}
        </Text>
        <Button
          size="xs"
          onClick={async () => {
            await autosave.flush()
            onDone()
          }}
        >
          Готово
        </Button>
      </Group>
    </Stack>
  )
}
