import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Card,
  FileButton,
  Group,
  Image,
  Modal,
  SimpleGrid,
  Text,
  Title,
  Tooltip,
} from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { setGallery, uploadImage } from '../api/client'
import { useSaveFields } from '../api/useSaveFields'

/**
 * Дополнительные картинки записи. Можно добавить сразу несколько, убрать, поменять порядок стрелками,
 * сделать любую картинку главной (аватаркой). Клик открывает картинку крупно.
 */
export function Gallery({ path, id, urls }: { path: string; id: number; urls: string[] }) {
  const queryClient = useQueryClient()
  const saveFields = useSaveFields(path, id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await queryClient.invalidateQueries()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const add = (files: File[]) =>
    run(async () => {
      const uploaded: string[] = []
      for (const f of files) uploaded.push(await uploadImage(f))
      await setGallery(path, id, [...urls, ...uploaded])
    })

  const remove = (url: string) =>
    run(() =>
      setGallery(
        path,
        id,
        urls.filter((u) => u !== url),
      ),
    )

  const shift = (i: number, by: number) => {
    const next = [...urls]
    const [u] = next.splice(i, 1)
    next.splice(i + by, 0, u)
    return run(() => setGallery(path, id, next))
  }

  return (
    <Card withBorder>
      <Group justify="space-between" mb="xs">
        <Title order={4}>Картинки</Title>
        <FileButton onChange={add} accept="image/*" multiple>
          {(props) => (
            <Button {...props} size="xs" variant="default" loading={busy}>
              + Добавить
            </Button>
          )}
        </FileButton>
      </Group>
      {error && (
        <Alert color="red" mb="xs" withCloseButton onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {urls.length === 0 ? (
        <Text size="sm" c="dimmed">
          Дополнительных картинок нет
        </Text>
      ) : (
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          {urls.map((url, i) => (
            <Box key={url}>
              <Image src={url} radius="sm" h={160} fit="cover" style={{ cursor: 'zoom-in' }} onClick={() => setPreview(url)} />
              <Group gap={2} mt={4} justify="center">
                <Tooltip label="Левее">
                  <ActionIcon size="sm" variant="subtle" disabled={i === 0} onClick={() => shift(i, -1)}>
                    ←
                  </ActionIcon>
                </Tooltip>
                <Tooltip label="Правее">
                  <ActionIcon size="sm" variant="subtle" disabled={i === urls.length - 1} onClick={() => shift(i, 1)}>
                    →
                  </ActionIcon>
                </Tooltip>
                <Tooltip label="Сделать главной картинкой">
                  <ActionIcon size="sm" variant="subtle" onClick={() => run(() => saveFields({ image: url }))}>
                    ★
                  </ActionIcon>
                </Tooltip>
                <Tooltip label="Убрать из галереи">
                  <ActionIcon size="sm" variant="subtle" color="red" onClick={() => remove(url)}>
                    ✕
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Box>
          ))}
        </SimpleGrid>
      )}
      <Modal opened={preview != null} onClose={() => setPreview(null)} size="auto" withCloseButton={false} centered>
        {preview && <Image src={preview} mah="85vh" fit="contain" onClick={() => setPreview(null)} />}
      </Modal>
    </Card>
  )
}
