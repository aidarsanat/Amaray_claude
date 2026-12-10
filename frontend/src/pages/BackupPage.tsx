import { Alert, Button, Card, Checkbox, FileButton, Group, List, Modal, Stack, Text, Title } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { restoreBackup } from '../api/client'

/**
 * Резервная копия всех данных одним файлом: записи всех таблиц, справочники тегов, документы, год мира и картинки.
 * Нужна, чтобы перенести проект на другой компьютер или вернуть всё как было.
 */
export function BackupPage() {
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const restore = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const saved = await restoreBackup(file)
      setDone(saved)
      setFile(null)
      await queryClient.invalidateQueries() // все таблицы теперь другие
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack maw={720}>
      <Title order={2}>Резервная копия</Title>
      <Text size="sm" c="dimmed">
        Один файл со всеми данными: записи всех таблиц, справочники тегов с папками и цветами, документы, текущий год мира и
        картинки. Подходит, чтобы перенести проект на другой компьютер или вернуть всё как было.
      </Text>

      <Card withBorder>
        <Title order={4} mb="xs">
          Выгрузить всё
        </Title>
        <Text size="sm" mb="sm">
          Скачивается файл вида <b>amaray-2026-12-10.zip</b>. Храните его где удобно: на флешке, в облаке.
        </Text>
        <Button component="a" href="/api/backup" download>
          Скачать резервную копию
        </Button>
      </Card>

      <Card withBorder>
        <Title order={4} mb="xs">
          Загрузить всё
        </Title>
        <List size="sm" spacing={4} mb="sm">
          <List.Item>
            <b>Заменяет</b> все данные на этом компьютере данными из файла. Объединять две базы копия не умеет.
          </List.Item>
          <List.Item>
            Перед заменой текущие данные сами сохраняются в папку <b>data/backups</b> проекта, так что ошибку можно исправить,
            загрузив оттуда копию.
          </List.Item>
          <List.Item>Файл должен быть сделан этим же приложением (кнопкой «Скачать резервную копию»).</List.Item>
        </List>
        <FileButton onChange={setFile} accept=".zip,application/zip">
          {(props) => (
            <Button {...props} variant="default">
              Выбрать файл копии
            </Button>
          )}
        </FileButton>
        {error && (
          <Alert color="red" mt="sm" withCloseButton onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {done && (
          <Alert color="green" mt="sm" withCloseButton onClose={() => setDone(null)}>
            Данные загружены. Прежнее состояние сохранено в файл: <code>{done}</code>
          </Alert>
        )}
      </Card>

      <Modal
        opened={file != null}
        onClose={() => {
          setFile(null)
          setAgree(false)
        }}
        title="Заменить все данные?"
      >
        <Stack>
          <Text size="sm">
            Все записи, теги, документы и картинки на этом компьютере заменятся содержимым файла <b>{file?.name}</b>.
          </Text>
          <Checkbox
            checked={agree}
            onChange={(e) => setAgree(e.currentTarget.checked)}
            label="Понимаю, что текущие данные заменятся (их копия сохранится в data/backups)"
          />
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={() => {
                setFile(null)
                setAgree(false)
              }}
            >
              Отмена
            </Button>
            <Button
              color="red"
              disabled={!agree}
              loading={busy}
              onClick={async () => {
                await restore()
                setAgree(false)
              }}
            >
              Заменить
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
