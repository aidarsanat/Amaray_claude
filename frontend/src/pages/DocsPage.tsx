import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Group,
  Loader,
  Modal,
  Popover,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type DragEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { createDoc, deleteDoc, moveDoc, updateDoc, useDoc, useDocTree } from '../api/client'
import type { DocDto, DocNode } from '../api/types'
import { EditableField } from '../components/fields/EditableField'
import { isEmptyHtml } from '../components/rich/html'
import { RichEditor } from '../components/rich/RichEditor'
import { SAVE_LABEL, useAutosave } from '../components/rich/useAutosave'
import { useRichEditor } from '../components/rich/useRichEditor'

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
type Where = 'before' | 'after' | 'inside'

/** Родитель и соседи каждого документа: нужно для переноса. */
function indexTree(tree: DocNode[]) {
  const info = new Map<number, { parentId: number | null; siblings: number[]; children: number[]; isFolder: boolean }>()
  const walk = (nodes: DocNode[], parentId: number | null) => {
    const ids = nodes.map((n) => n.doc.id)
    for (const n of nodes) {
      info.set(n.doc.id, { parentId, siblings: ids, children: n.children.map((c) => c.doc.id), isFolder: n.doc.isFolder })
      walk(n.children, n.doc.id)
    }
  }
  walk(tree, null)
  return info
}

function descendants(tree: DocNode[], id: number): Set<number> {
  const out = new Set<number>()
  const visit = (nodes: DocNode[], inside: boolean) => {
    for (const n of nodes) {
      if (inside) out.add(n.doc.id)
      visit(n.children, inside || n.doc.id === id)
    }
  }
  visit(tree, false)
  return out
}

/**
 * Документы лора (замена Google Документов): слева дерево папок и документов, справа открытый документ.
 * Документ правится сразу и сохраняется сам. Дерево переставляется перетаскиванием,
 * как справочники тегов: на середину папки — внутрь, на край строки — рядом.
 */
export function DocsPage() {
  const { id } = useParams()
  const docId = id ? Number(id) : null
  const tree = useDocTree()

  return (
    <Group align="flex-start" gap="xl" wrap="nowrap">
      <Box w={280} style={{ flexShrink: 0 }}>
        <Title order={3} mb="xs">
          Документы
        </Title>
        {tree.isLoading && <Loader size="sm" />}
        {tree.error && <Alert color="red">{tree.error.message}</Alert>}
        {tree.data && <DocTree tree={tree.data} openId={docId} />}
      </Box>
      <Box style={{ flex: 1, minWidth: 0 }}>
        {docId == null ? <Text c="dimmed">Выберите документ слева или создайте новый</Text> : <DocView key={docId} id={docId} />}
      </Box>
    </Group>
  )
}

// ───────────────────────── Дерево ─────────────────────────

function DocTree({ tree, openId }: { tree: DocNode[]; openId: number | null }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [dragId, setDragId] = useState<number | null>(null)
  const [drop, setDrop] = useState<{ id: number | 'root'; where: Where } | null>(null)
  const [closed, setClosed] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<DocDto | null>(null)

  const info = indexTree(tree)
  const blocked = dragId != null ? descendants(tree, dragId) : new Set<number>()

  async function run(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errText(e))
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['docs'] })
    }
  }

  const create = (title: string, parentId: number | null, isFolder: boolean) =>
    run(async () => {
      const d = await createDoc({ title, parentId, isFolder })
      if (parentId != null) setClosed((c) => new Set([...c].filter((x) => x !== parentId)))
      if (!isFolder) navigate(`/docs/${d.id}`)
    })

  function whereOf(e: DragEvent<HTMLDivElement>, isFolder: boolean): Where {
    const rect = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - rect.top) / rect.height
    if (!isFolder) return y < 0.5 ? 'before' : 'after' // в документ вложить нельзя
    return y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'inside'
  }

  function onDragOver(e: DragEvent<HTMLDivElement>, node: DocDto) {
    if (dragId == null || node.id === dragId || blocked.has(node.id)) return
    e.preventDefault()
    const where = whereOf(e, node.isFolder)
    if (drop?.id !== node.id || drop.where !== where) setDrop({ id: node.id, where })
  }

  function onDrop(e: DragEvent<HTMLDivElement>, target: number | 'root') {
    e.preventDefault()
    const moving = dragId
    const where = drop?.where ?? 'inside'
    setDragId(null)
    setDrop(null)
    if (moving == null || target === moving) return
    if (target === 'root') {
      return run(() => moveDoc(moving, null, tree.filter((n) => n.doc.id !== moving).length))
    }
    const t = info.get(target)!
    if (where === 'inside') return run(() => moveDoc(moving, target, t.children.filter((x) => x !== moving).length))
    const sibs = t.siblings.filter((x) => x !== moving)
    return run(() => moveDoc(moving, t.parentId, sibs.indexOf(target) + (where === 'after' ? 1 : 0)))
  }

  const renderNode = (n: DocNode, depth: number) => {
    const d = n.doc
    const isDrop = drop?.id === d.id
    const line = '2px solid var(--mantine-color-blue-5)'
    const isOpen = !closed.has(d.id)
    return (
      <Box key={d.id}>
        <Group
          gap={4}
          wrap="nowrap"
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move'
            setDragId(d.id)
          }}
          onDragEnd={() => {
            setDragId(null)
            setDrop(null)
          }}
          onDragOver={(e) => onDragOver(e, d)}
          onDrop={(e) => onDrop(e, d.id)}
          pl={depth * 16}
          py={2}
          style={{
            opacity: dragId === d.id ? 0.4 : 1,
            borderTop: isDrop && drop.where === 'before' ? line : '2px solid transparent',
            borderBottom: isDrop && drop.where === 'after' ? line : '2px solid transparent',
            background:
              isDrop && drop.where === 'inside'
                ? 'var(--mantine-color-blue-light)'
                : openId === d.id
                  ? 'var(--mantine-color-default-hover)'
                  : undefined,
            borderRadius: 4,
          }}
        >
          {d.isFolder ? (
            <>
              <ActionIcon
                size="xs"
                variant="subtle"
                color="gray"
                onClick={() =>
                  setClosed((c) => (c.has(d.id) ? new Set([...c].filter((x) => x !== d.id)) : new Set([...c, d.id])))
                }
              >
                {isOpen ? '▾' : '▸'}
              </ActionIcon>
              <Box style={{ flex: 1, minWidth: 0 }}>
                <EditableField
                  value={d.title}
                  display={<Text size="sm">📁 {d.title}</Text>}
                  onSave={(v) => run(() => updateDoc(d.id, { title: String(v ?? '') }))}
                />
              </Box>
              <AddButton compact onAdd={(title, isFolder) => create(title, d.id, isFolder)} />
            </>
          ) : (
            <Text
              size="sm"
              component={Link}
              to={`/docs/${d.id}`}
              pl={22}
              style={{
                flex: 1,
                minWidth: 0,
                textDecoration: 'none',
                color: 'inherit',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              📄 {d.title}
            </Text>
          )}
          <ActionIcon size="xs" variant="subtle" color="red" onClick={() => setDeleting(d)} title="Удалить">
            ✕
          </ActionIcon>
        </Group>
        {d.isFolder && isOpen && n.children.map((c) => renderNode(c, depth + 1))}
      </Box>
    )
  }

  return (
    <Stack gap="xs">
      <AddButton onAdd={(title, isFolder) => create(title, null, isFolder)} />
      {error && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(null)}>
          <Text size="xs">{error}</Text>
        </Alert>
      )}
      <ScrollArea.Autosize mah="calc(100vh - 220px)">
        {tree.map((n) => renderNode(n, 0))}
        {tree.length === 0 && (
          <Text size="sm" c="dimmed">
            Документов пока нет
          </Text>
        )}
      </ScrollArea.Autosize>
      {dragId != null && (
        <Box
          onDragOver={(e) => {
            e.preventDefault()
            setDrop({ id: 'root', where: 'inside' })
          }}
          onDrop={(e) => onDrop(e, 'root')}
          p="xs"
          style={{
            border: '2px dashed var(--mantine-color-dimmed)',
            borderRadius: 6,
            textAlign: 'center',
            background: drop?.id === 'root' ? 'var(--mantine-color-blue-light)' : undefined,
          }}
        >
          <Text size="xs" c="dimmed">
            Сюда — вынуть в корень
          </Text>
        </Box>
      )}

      <Modal opened={deleting != null} onClose={() => setDeleting(null)} title={`Удалить «${deleting?.title}»?`}>
        <Stack>
          <Text size="sm">
            {deleting?.isFolder
              ? 'Папка удалится, а документы из неё поднимутся на уровень выше.'
              : 'Документ удалится вместе с текстом. Отменить это нельзя.'}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleting(null)}>
              Отмена
            </Button>
            <Button
              color="red"
              onClick={() => {
                const d = deleting!
                setDeleting(null)
                run(async () => {
                  await deleteDoc(d.id)
                  if (d.id === openId) navigate('/docs')
                })
              }}
            >
              Удалить
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

/** Создать документ или папку: спрашивает название. */
function AddButton({ onAdd, compact }: { onAdd: (title: string, isFolder: boolean) => void; compact?: boolean }) {
  const [opened, setOpened] = useState(false)
  const [title, setTitle] = useState('')
  const submit = (isFolder: boolean) => {
    if (!title.trim()) return
    onAdd(title.trim(), isFolder)
    setTitle('')
    setOpened(false)
  }
  return (
    <Popover opened={opened} onChange={setOpened} withinPortal trapFocus position="bottom-start">
      <Popover.Target>
        {compact ? (
          <ActionIcon size="xs" variant="subtle" onClick={() => setOpened((o) => !o)} title="Создать внутри">
            +
          </ActionIcon>
        ) : (
          <Button size="xs" variant="light" onClick={() => setOpened((o) => !o)}>
            + Создать
          </Button>
        )}
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <TextInput
            size="xs"
            placeholder="Название"
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit(false)}
            data-autofocus
          />
          <Group gap={6}>
            <Button size="xs" onClick={() => submit(false)} disabled={!title.trim()}>
              📄 Документ
            </Button>
            <Button size="xs" variant="light" onClick={() => submit(true)} disabled={!title.trim()}>
              📁 Папка
            </Button>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
}

// ───────────────────────── Открытый документ ─────────────────────────

function DocView({ id }: { id: number }) {
  const doc = useDoc(id)
  if (doc.isLoading) return <Loader />
  if (doc.error) return <Alert color="red">{doc.error.message}</Alert>
  if (!doc.data) return null
  if (doc.data.isFolder) return <Text c="dimmed">Это папка. Выберите документ внутри неё.</Text>
  return <DocEditor doc={doc.data} />
}

function DocEditor({ doc }: { doc: DocDto }) {
  const queryClient = useQueryClient()
  const autosave = useAutosave(async (html) => {
    await updateDoc(doc.id, { content: isEmptyHtml(html) ? '' : html })
  })
  const editor = useRichEditor(doc.content ?? '', autosave.change)

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-start">
        <EditableField
          value={doc.title}
          size="xl"
          fw={700}
          onSave={async (v) => {
            await updateDoc(doc.id, { title: String(v ?? '') })
            await queryClient.invalidateQueries({ queryKey: ['docs'] })
          }}
        />
        <Text size="xs" c={autosave.state === 'error' ? 'red' : 'dimmed'}>
          {SAVE_LABEL[autosave.state]}
          {autosave.error && `: ${autosave.error}`}
        </Text>
      </Group>
      <RichEditor editor={editor} minHeight={400} />
    </Stack>
  )
}
