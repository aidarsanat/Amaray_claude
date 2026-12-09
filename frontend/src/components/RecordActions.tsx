import { Alert, Button, FileButton, Group, List, Modal, Stack, Text, TextInput } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { createRecord, deleteRecord, recordUsages, uploadImage } from '../api/client'
import { useSaveFields } from '../api/useSaveFields'
import type { UsageDto } from '../api/types'
import { columnTitle, tableByType, type TableDef } from '../tables'

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Кнопка «Новая запись»: спрашивает название (у персонажа имя и фамилию) и открывает страницу записи. */
export function NewRecordButton({ table }: { table: TableDef }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [opened, setOpened] = useState(false)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const isCharacter = table.type === 'CHARACTER'

  const close = () => {
    setOpened(false)
    setFirst('')
    setLast('')
    setError(null)
  }

  const submit = async () => {
    if (!first.trim()) return
    setSaving(true)
    try {
      const fields = isCharacter ? { firstName: first.trim(), lastName: last.trim() || null } : { name: first.trim() }
      const rec = await createRecord(table.path, { fields })
      await queryClient.invalidateQueries()
      close()
      navigate(`/${table.path}/${rec.id}`)
    } catch (e) {
      setError(errText(e)) // например 409: такое название уже есть
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button onClick={() => setOpened(true)}>+ Новая запись</Button>
      <Modal opened={opened} onClose={close} title={`Новая запись: ${table.title}`}>
        <Stack>
          <TextInput
            label={isCharacter ? 'Имя' : 'Название'}
            value={first}
            onChange={(e) => setFirst(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            data-autofocus
          />
          {isCharacter && (
            <TextInput
              label="Фамилия"
              value={last}
              onChange={(e) => setLast(e.currentTarget.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
          )}
          {error && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              Отмена
            </Button>
            <Button onClick={submit} loading={saving} disabled={!first.trim()}>
              Создать
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}

/**
 * Удаление записи с предупреждением: сначала показывается, где запись используется.
 * После подтверждения удаляются только ссылки на неё, другие записи остаются.
 */
export function DeleteRecordButton({ table, id, name }: { table: TableDef; id: number; name: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [usages, setUsages] = useState<UsageDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const ask = async () => {
    setBusy(true)
    setError(null)
    try {
      setUsages(await recordUsages(table.path, id))
    } catch (e) {
      setError(errText(e))
      setUsages([])
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    setBusy(true)
    try {
      await deleteRecord(table.path, id)
      setUsages(null)
      navigate(`/${table.path}`)
      await queryClient.invalidateQueries()
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button color="red" variant="light" onClick={ask} loading={busy && usages == null}>
        Удалить
      </Button>
      <Modal opened={usages != null} onClose={() => setUsages(null)} title={`Удалить «${name}»?`}>
        <Stack>
          {usages && usages.length > 0 ? (
            <>
              <Text size="sm">Запись используется здесь. Из этих ячеек она пропадёт, сами записи останутся:</Text>
              <List size="sm" spacing={4}>
                {usages.map((u, i) => (
                  <List.Item key={i}>
                    {tableByType(u.entity)?.title} → {u.name || '—'} → {columnTitle(u.entity, u.column)}
                  </List.Item>
                ))}
              </List>
            </>
          ) : (
            <Text size="sm">Запись нигде не используется.</Text>
          )}
          {error && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setUsages(null)}>
              Отмена
            </Button>
            <Button color="red" onClick={confirm} loading={busy}>
              Удалить
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}

/** Загрузка и удаление главной картинки записи. */
export function ImageButtons({ path, id, hasImage }: { path: string; id: number; hasImage: boolean }) {
  const save = useSaveFields(path, id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upload = async (file: File | null) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      await save({ image: await uploadImage(file) })
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack gap={4}>
      <Group gap={6}>
        <FileButton onChange={upload} accept="image/*">
          {(props) => (
            <Button {...props} size="xs" variant="default" loading={busy}>
              {hasImage ? 'Заменить картинку' : 'Загрузить картинку'}
            </Button>
          )}
        </FileButton>
        {hasImage && (
          <Button size="xs" variant="subtle" color="red" onClick={() => save({ image: null })}>
            Убрать
          </Button>
        )}
      </Group>
      {error && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}
    </Stack>
  )
}
