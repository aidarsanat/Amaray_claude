import {
  ActionIcon,
  Alert,
  Box,
  Button,
  ColorInput,
  Group,
  List,
  Modal,
  Popover,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type DragEvent } from 'react'
import { createTagFull, deleteTag, moveTag, tagUsages, updateTag } from '../../api/client'
import type { TagDto, TagNode, UsageDto } from '../../api/types'
import { columnTitle, tableByType } from '../../tables'
import { EditableField } from '../fields/EditableField'

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

type Where = 'before' | 'after' | 'inside'

/** Где лежит каждый тег: родитель и соседи по порядку. Нужно для переноса. */
function indexTree(tree: TagNode[]) {
  const info = new Map<number, { parentId: number | null; siblings: number[]; children: number[] }>()
  const walk = (nodes: TagNode[], parentId: number | null) => {
    const ids = nodes.map((n) => n.tag.id)
    for (const n of nodes) {
      info.set(n.tag.id, { parentId, siblings: ids, children: n.children.map((c) => c.tag.id) })
      walk(n.children, n.tag.id)
    }
  }
  walk(tree, null)
  return info
}

/** Все вложенные id (чтобы не дать перенести папку внутрь самой себя). */
function descendants(tree: TagNode[], id: number): Set<number> {
  const out = new Set<number>()
  const find = (nodes: TagNode[]): TagNode | null => {
    for (const n of nodes) {
      if (n.tag.id === id) return n
      const f = find(n.children)
      if (f) return f
    }
    return null
  }
  const collect = (n: TagNode) => n.children.forEach((c) => (out.add(c.tag.id), collect(c)))
  const node = find(tree)
  if (node) collect(node)
  return out
}

interface Props {
  category: string
  tree: TagNode[]
}

/**
 * Дерево справочника: переименование по клику, цвет, «выбираемая» у папок, вложение, удаление,
 * перетаскивание. Тег, брошенный на середину строки, ложится внутрь (родитель становится папкой),
 * на верхний или нижний край — перед или после неё.
 */
export function TagTree({ category, tree }: Props) {
  const queryClient = useQueryClient()
  const [dragId, setDragId] = useState<number | null>(null)
  const [drop, setDrop] = useState<{ id: number | 'root'; where: Where } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<{ tag: TagDto; usages: UsageDto[] } | null>(null)

  const info = indexTree(tree)
  const blocked = dragId != null ? descendants(tree, dragId) : new Set<number>()

  async function run(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errText(e))
    } finally {
      await queryClient.invalidateQueries() // справочник, окна выбора и цвета плашек в таблицах
    }
  }

  // ───── Перетаскивание ─────
  function whereOf(e: DragEvent<HTMLDivElement>): Where {
    const rect = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - rect.top) / rect.height
    return y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'inside'
  }

  function onDragOver(e: DragEvent<HTMLDivElement>, id: number) {
    if (dragId == null || id === dragId || blocked.has(id)) return
    e.preventDefault()
    const where = whereOf(e)
    if (drop?.id !== id || drop.where !== where) setDrop({ id, where })
  }

  function onDrop(e: DragEvent<HTMLDivElement>, target: number | 'root') {
    e.preventDefault()
    const moving = dragId
    const where = drop?.where ?? 'inside'
    setDragId(null)
    setDrop(null)
    if (moving == null || target === moving) return

    if (target === 'root') {
      const roots = tree.map((n) => n.tag.id).filter((id) => id !== moving)
      return run(() => moveTag(moving, null, roots.length))
    }
    const t = info.get(target)!
    if (where === 'inside') {
      const children = t.children.filter((id) => id !== moving)
      return run(() => moveTag(moving, target, children.length))
    }
    // position считается среди соседей без переносимого тега
    const sibs = t.siblings.filter((id) => id !== moving)
    const idx = sibs.indexOf(target) + (where === 'after' ? 1 : 0)
    return run(() => moveTag(moving, t.parentId, idx))
  }

  // ───── Удаление с предупреждением ─────
  async function askDelete(tag: TagDto) {
    try {
      setDeleting({ tag, usages: await tagUsages(tag.id) })
    } catch (e) {
      setError(errText(e))
    }
  }

  const ctx: RowCtx = { category, dragId, drop, setDragId, setDrop, onDragOver, onDrop, run, askDelete }

  return (
    <Stack gap="xs">
      <Group gap="xs">
        <AddButton
          label="+ Добавить"
          onAdd={(name, isFolder) => run(() => createTagFull({ name, category, parentId: null, isFolder }))}
        />
        <Text size="xs" c="dimmed">
          Клик по названию переименовывает. Перетащите строку на другую, чтобы вложить, или на край строки, чтобы поставить рядом.
        </Text>
      </Group>

      {error && (
        <Alert color="red" withCloseButton onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Stack gap={0}>
        {tree.map((n) => (
          <Row key={n.tag.id} node={n} depth={0} ctx={ctx} />
        ))}
        {tree.length === 0 && (
          <Text size="sm" c="dimmed">
            Справочник пуст
          </Text>
        )}
      </Stack>

      {/* Зона, куда бросить тег, чтобы вынуть его в корень справочника */}
      {dragId != null && (
        <Box
          onDragOver={(e) => {
            e.preventDefault()
            setDrop({ id: 'root', where: 'inside' })
          }}
          onDrop={(e) => onDrop(e, 'root')}
          p="sm"
          style={{
            border: '2px dashed var(--mantine-color-dimmed)',
            borderRadius: 6,
            textAlign: 'center',
            background: drop?.id === 'root' ? 'var(--mantine-color-blue-light)' : undefined,
          }}
        >
          <Text size="sm" c="dimmed">
            Бросьте сюда, чтобы вынуть в корень справочника
          </Text>
        </Box>
      )}

      <Modal opened={deleting != null} onClose={() => setDeleting(null)} title={`Удалить «${deleting?.tag.name}»?`}>
        {deleting && (
          <Stack>
            {deleting.usages.length > 0 ? (
              <>
                <Text size="sm">Значение пропадёт из этих ячеек, сами записи останутся:</Text>
                <List size="sm" spacing={4}>
                  {deleting.usages.map((u, i) => (
                    <List.Item key={i}>
                      {tableByType(u.entity)?.title} → {u.name || '—'} → {columnTitle(u.entity, u.column)}
                    </List.Item>
                  ))}
                </List>
              </>
            ) : (
              <Text size="sm">Значение нигде не используется.</Text>
            )}
            {deleting.tag.isFolder && <Text size="sm">Содержимое папки не удалится, а поднимется на уровень выше.</Text>}
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setDeleting(null)}>
                Отмена
              </Button>
              <Button
                color="red"
                onClick={() => {
                  const id = deleting.tag.id
                  setDeleting(null)
                  run(() => deleteTag(id))
                }}
              >
                Удалить
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  )
}

interface RowCtx {
  category: string
  dragId: number | null
  drop: { id: number | 'root'; where: Where } | null
  setDragId: (id: number | null) => void
  setDrop: (d: { id: number | 'root'; where: Where } | null) => void
  onDragOver: (e: DragEvent<HTMLDivElement>, id: number) => void
  onDrop: (e: DragEvent<HTMLDivElement>, target: number | 'root') => void
  run: (action: () => Promise<unknown>) => Promise<void>
  askDelete: (tag: TagDto) => void
}

/** Строка дерева: тег и его вложенные теги. */
function Row({ node, depth, ctx }: { node: TagNode; depth: number; ctx: RowCtx }) {
  const { category, dragId, drop, setDragId, setDrop, onDragOver, onDrop, run, askDelete } = ctx
  const queryClient = useQueryClient()
  const t = node.tag
  const isDrop = drop?.id === t.id
  const line = '2px solid var(--mantine-color-blue-5)'
  return (
    <>
      <Box
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move'
          setDragId(t.id)
        }}
        onDragEnd={() => {
          setDragId(null)
          setDrop(null)
        }}
        onDragOver={(e) => onDragOver(e, t.id)}
        onDragLeave={() => isDrop && setDrop(null)}
        onDrop={(e) => onDrop(e, t.id)}
        pl={depth * 24}
        py={2}
        style={{
          opacity: dragId === t.id ? 0.4 : 1,
          borderTop: isDrop && drop.where === 'before' ? line : '2px solid transparent',
          borderBottom: isDrop && drop.where === 'after' ? line : '2px solid transparent',
          background: isDrop && drop.where === 'inside' ? 'var(--mantine-color-blue-light)' : undefined,
          borderRadius: 4,
        }}
      >
        <Group gap={8} wrap="nowrap">
          <Text c="dimmed" style={{ cursor: 'grab', userSelect: 'none' }} title="Перетащите, чтобы переставить или вложить">
            ⠿
          </Text>
          <ColorDot tag={t} onChange={(color) => run(() => updateTag(t.id, { color }))} />
          <Text size="sm">{t.isFolder ? '📁' : ''}</Text>
          <Box style={{ flex: 1 }}>
            <EditableField
              value={t.name}
              onSave={(v) => updateTag(t.id, { name: String(v ?? '') }).then(() => queryClient.invalidateQueries())}
            />
          </Box>
          {t.isFolder && (
            <Tooltip label="Можно ли выбрать саму папку как значение">
              <Switch
                size="xs"
                label="выбираемая"
                checked={t.selectable}
                onChange={(e) => run(() => updateTag(t.id, { selectable: e.currentTarget.checked }))}
              />
            </Tooltip>
          )}
          <AddButton
            label="+ вложить"
            onAdd={(name, isFolder) => run(() => createTagFull({ name, category, parentId: t.id, isFolder }))}
          />
          <ActionIcon variant="subtle" color="red" onClick={() => askDelete(t)} title="Удалить">
            ✕
          </ActionIcon>
        </Group>
      </Box>
      {node.children.map((c) => (
        <Row key={c.tag.id} node={c} depth={depth + 1} ctx={ctx} />
      ))}
    </>
  )
}

/** Кружок цвета. Клик открывает выбор цвета; «от папки» возвращает унаследованный цвет. */
function ColorDot({ tag, onChange }: { tag: TagDto; onChange: (color: string) => void }) {
  const [opened, setOpened] = useState(false)
  const [draft, setDraft] = useState(tag.ownColor ?? tag.color ?? '#228be6')
  return (
    <Popover opened={opened} onChange={setOpened} withinPortal>
      <Popover.Target>
        <Box
          onClick={() => {
            setDraft(tag.ownColor ?? tag.color ?? '#228be6')
            setOpened((o) => !o)
          }}
          title={tag.ownColor ? 'Свой цвет' : tag.color ? 'Цвет от папки' : 'Без цвета'}
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            cursor: 'pointer',
            flexShrink: 0,
            background: tag.color ?? 'transparent',
            border: tag.ownColor ? '2px solid white' : '1px dashed var(--mantine-color-dimmed)',
          }}
        />
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <ColorInput format="hex" value={draft} onChange={setDraft} label="Цвет" />
          <Group gap={6}>
            <Button
              size="xs"
              onClick={() => {
                setOpened(false)
                onChange(draft)
              }}
            >
              Сохранить
            </Button>
            <Button
              size="xs"
              variant="default"
              onClick={() => {
                setOpened(false)
                onChange('') // пустая строка: цвет снова наследуется от папки
              }}
            >
              От папки
            </Button>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}

/** Кнопка добавления: название и выбор, тег это или папка. */
function AddButton({ label, onAdd }: { label: string; onAdd: (name: string, isFolder: boolean) => void }) {
  const [opened, setOpened] = useState(false)
  const [name, setName] = useState('')
  const submit = (isFolder: boolean) => {
    if (!name.trim()) return
    onAdd(name.trim(), isFolder)
    setName('')
    setOpened(false)
  }
  return (
    <Popover opened={opened} onChange={setOpened} withinPortal trapFocus>
      <Popover.Target>
        <Button size="compact-xs" variant="subtle" onClick={() => setOpened((o) => !o)}>
          {label}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <TextInput
            size="xs"
            placeholder="Название"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit(false)}
            data-autofocus
          />
          <Group gap={6}>
            <Button size="xs" onClick={() => submit(false)} disabled={!name.trim()}>
              Тег
            </Button>
            <Button size="xs" variant="light" onClick={() => submit(true)} disabled={!name.trim()}>
              📁 Папка
            </Button>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}
