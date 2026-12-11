import { Alert, Button, Checkbox, Group, Modal, Stack, Text, Tooltip } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { syncLoad, syncPush, useSyncStatus } from '../api/client'

/** Время из ответа бэкенда (ISO-строка или секунды) в виде «11.12, 10:15». */
function fmt(v: string | number | null | undefined): string {
  if (v == null) return '—'
  const d = typeof v === 'number' ? new Date(v * 1000) : new Date(v)
  if (Number.isNaN(d.getTime())) return String(v)
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/**
 * Значок в шапке: состояние синхронизации с папкой (Syncthing).
 * Зелёный — данные выгружены, жёлтый — есть данные новее с другого компьютера, красный — ошибка.
 */
export function SyncIndicator() {
  const { data } = useSyncStatus()
  if (!data?.enabled) return null
  const [color, text] = data.lastError
    ? ['red', 'ошибка']
    : data.remoteNewer
      ? ['orange', 'есть данные новее']
      : data.exportPending
        ? ['gray', 'сохраняю…']
        : ['teal', `выгружено ${fmt(data.lastExportAt ?? data.remote?.savedAt)}`]
  return (
    <Tooltip
      multiline
      w={320}
      label={
        <>
          Папка синхронизации: {data.dir}
          <br />
          Этот компьютер: {data.device}
          {data.lastError && (
            <>
              <br />
              {data.lastError}
            </>
          )}
        </>
      }
    >
      <Text size="xs" c={color} style={{ cursor: 'help' }}>
        ⟳ {text}
      </Text>
    </Tooltip>
  )
}

/**
 * Плашка над страницей, когда в папке синхронизации есть копия с другого компьютера, которой здесь ещё нет.
 * Пока выбор не сделан, этот компьютер ничего в папку не выгружает, чтобы не затереть те правки.
 */
export function SyncBanner() {
  const queryClient = useQueryClient()
  const { data } = useSyncStatus()
  const [confirm, setConfirm] = useState<'load' | 'push' | null>(null)
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!data?.enabled || !data.remoteNewer || !data.remote) return null
  const remote = data.remote

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      setConfirm(null)
      setAgree(false)
      await queryClient.invalidateQueries() // данные могли полностью смениться
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Alert color="orange" mb="md" title="Есть данные новее с другого компьютера">
        <Stack gap="xs">
          <Text size="sm">
            В папке синхронизации лежит копия с компьютера <b>{remote.device}</b> от <b>{fmt(remote.savedAt)}</b>. Пока вы не
            выберете, что с ней делать, правки с этого компьютера в папку не выгружаются.
          </Text>
          {!remote.ready && (
            <Text size="sm" c="dimmed">
              Копия ещё передаётся. Подождите немного, кнопка «Загрузить» станет доступна.
            </Text>
          )}
          <Group gap="xs">
            <Button size="xs" color="orange" disabled={!remote.ready} onClick={() => setConfirm('load')}>
              Загрузить их
            </Button>
            <Button size="xs" variant="default" onClick={() => setConfirm('push')}>
              Оставить данные этого компьютера
            </Button>
          </Group>
          {error && (
            <Text size="sm" c="red">
              {error}
            </Text>
          )}
        </Stack>
      </Alert>

      <Modal
        opened={confirm != null}
        onClose={() => {
          setConfirm(null)
          setAgree(false)
        }}
        title={confirm === 'load' ? 'Загрузить данные с другого компьютера?' : 'Оставить данные этого компьютера?'}
      >
        <Stack>
          {confirm === 'load' ? (
            <Text size="sm">
              Все данные на этом компьютере заменятся данными с <b>{remote.device}</b>. Если здесь были правки, которых там нет,
              они пропадут из таблиц, но их копия сохранится в папку <b>data/backups</b>.
            </Text>
          ) : (
            <Text size="sm">
              Данные этого компьютера выгрузятся в папку поверх копии с <b>{remote.device}</b>. Правки, сделанные там после
              последней синхронизации, не попадут сюда, и при следующем запуске там предложат загрузить эти данные.
            </Text>
          )}
          <Checkbox checked={agree} onChange={(e) => setAgree(e.currentTarget.checked)} label="Понимаю" />
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={() => {
                setConfirm(null)
                setAgree(false)
              }}
            >
              Отмена
            </Button>
            <Button
              color={confirm === 'load' ? 'orange' : 'blue'}
              disabled={!agree}
              loading={busy}
              onClick={() => run(confirm === 'load' ? syncLoad : syncPush)}
            >
              {confirm === 'load' ? 'Загрузить' : 'Оставить мои'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
