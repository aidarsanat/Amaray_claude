import {
  Alert,
  Badge,
  Box,
  Button,
  CloseButton,
  Divider,
  Group,
  Popover,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { createRecord, createTag, getRecord, updateRecord } from '../../api/client'
import type { CellDto, PairDto, RefDto, RefType, TagDto } from '../../api/types'
import { tableByPath, tableByType, type Edit } from '../../tables'
import { EMPTY_NAV, tagRef, type RefNav } from './helpers'
import { RefBrowser } from './RefBrowser'
import { TagBrowser } from './TagBrowser'

const EMPTY: CellDto = { refs: [], pairs: [], text: null }
const same = (a: RefDto | null, b: RefDto | null) => !!a && !!b && a.type === b.type && a.id === b.id

interface Props {
  /** Таблица и запись, чью ячейку правим. */
  path: string
  recordId: number
  /** Ключ столбца (cells[key]). */
  column: string
  title: string
  edit: Edit
  cell: CellDto | undefined
  /** Что показывать в самой ячейке. Клик по ней открывает окно. */
  children: ReactNode
}

/**
 * Окно правки ячейки (раздел «Правила поведения» в доке):
 * сверху выбранные значения с крестиком, ниже поиск и переходы по папкам,
 * внизу кнопки «+» (создать набранное), «Текст» (свободный текст) и «Закрыть».
 * Каждое действие сразу сохраняется на сервере.
 */
export function CellEditor({ path, recordId, column, title, edit, cell, children }: Props) {
  const [opened, setOpened] = useState(false)
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      width={380}
      position="bottom-start"
      shadow="md"
      withinPortal
      trapFocus
      closeOnEscape
    >
      <Popover.Target>
        <Box
          onClick={(e) => {
            e.stopPropagation()
            setOpened((o) => !o)
          }}
          className="cell-hit"
          style={{ cursor: 'pointer', minHeight: 24, minWidth: 40 }}
        >
          {children}
        </Box>
      </Popover.Target>
      <Popover.Dropdown onClick={(e) => e.stopPropagation()}>
        {opened && (
          <Picker
            path={path}
            recordId={recordId}
            column={column}
            title={title}
            edit={edit}
            cell={cell ?? EMPTY}
            onClose={() => setOpened(false)}
          />
        )}
      </Popover.Dropdown>
    </Popover>
  )
}

export interface PickerProps extends Omit<Props, 'children' | 'cell'> {
  cell: CellDto
  onClose?: () => void
}

/** Содержимое окна выбора. Можно встроить и в другое окно (например, в окно возраста). */
export function Picker({ path, recordId, column, title, edit, cell, onClose }: PickerProps) {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [tagPath, setTagPath] = useState<TagDto[]>([])
  const [refNav, setRefNav] = useState<RefNav>(EMPTY_NAV)
  const [pairMode, setPairMode] = useState<'tag' | 'ref'>('tag')
  const [pending, setPending] = useState<PairDto>({ tag: null, ref: null })
  const [textMode, setTextMode] = useState(false)
  const [text, setText] = useState(cell.text ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isMirror = edit.kind === 'mirror'
  const browsingTags = edit.kind === 'tags' || (edit.kind === 'pairs' && pairMode === 'tag')
  const refTargets: RefType[] =
    edit.kind === 'refs' || edit.kind === 'pairs' ? edit.targets : edit.kind === 'mirror' ? edit.owners : []

  /** Выполнить действие с сервером и обновить все таблицы (в других записях могли поменяться зеркала и упоминания). */
  async function run(action: () => Promise<unknown>) {
    setSaving(true)
    setError(null)
    try {
      await action()
      await queryClient.invalidateQueries()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const save = (next: CellDto) => run(() => updateRecord(path, recordId, { cells: { [column]: next } }))

  // ───── Зеркало: значение пишется в столбец хозяина (земли или поселения) ─────
  async function changeOwner(owner: RefDto, add: boolean) {
    const ownerPath = tableByType(owner.type)!.path
    const ownerCol = (edit as { ownerCol: string }).ownerCol
    const rec = await getRecord(ownerPath, owner.id)
    const current = rec.cells[ownerCol] ?? EMPTY
    const me: RefDto = { id: recordId, name: '', type: tableByPath(path)!.type, color: null }
    const refs = add ? [...current.refs.filter((r) => !same(r, me)), me] : current.refs.filter((r) => !same(r, me))
    await updateRecord(ownerPath, owner.id, { cells: { [ownerCol]: { ...current, refs } } })
  }

  // ───── Добавить значение ─────
  function addRef(r: RefDto) {
    if (isMirror) {
      if (cell.refs.some((x) => same(x, r))) return
      return run(() => changeOwner(r, true))
    }
    if (edit.kind === 'pairs') {
      const p = pairMode === 'tag' ? { ...pending, tag: r } : { ...pending, ref: r }
      setPending(p)
      if (pairMode === 'tag' && !p.ref) setPairMode('ref') // после тега сразу предлагаем ссылку
      setQuery('')
      return
    }
    const ordered = edit.kind === 'tags' && edit.ordered
    if (!ordered && cell.refs.some((x) => same(x, r))) return
    const single = edit.single
    setQuery('')
    return save({ ...cell, refs: single ? [r] : [...cell.refs, r] })
  }

  function addPair() {
    if (!pending.tag && !pending.ref) return
    const single = edit.kind === 'pairs' && edit.single
    setPending({ tag: null, ref: null })
    setPairMode('tag')
    return save({ ...cell, pairs: single ? [pending] : [...cell.pairs, pending] })
  }

  // ───── Убрать значение из ячейки (крестик) ─────
  function removeRef(i: number) {
    if (isMirror) return run(() => changeOwner(cell.refs[i], false))
    return save({ ...cell, refs: cell.refs.filter((_, j) => j !== i) })
  }
  const removePair = (i: number) => save({ ...cell, pairs: cell.pairs.filter((_, j) => j !== i) })

  // ───── Порядок значений (перетаскивание плашек) ─────
  const [drag, setDrag] = useState<DragState | null>(null)
  const moveRef = (from: number, to: number) => save({ ...cell, refs: moved(cell.refs, from, to) })
  const movePair = (from: number, to: number) => save({ ...cell, pairs: moved(cell.pairs, from, to) })

  // ───── «+»: создать набранное значение и сразу добавить ─────
  const name = query.trim()
  const currentTable: RefType | null = refNav.table ?? (refTargets.length === 1 ? refTargets[0] : null)
  const canCreate = name.length > 0 && (browsingTags || currentTable != null)

  function create() {
    if (!canCreate) return
    if (browsingTags) {
      const category = (edit as { category: string }).category
      return run(async () => {
        const t = await createTag({ name, category, parentId: tagPath[tagPath.length - 1]?.id ?? null })
        setQuery('')
        await addRefAfterCreate(tagRef(t))
      })
    }
    const table = tableByType(currentTable!)!
    const folder = refNav.folders[refNav.folders.length - 1]
    return run(async () => {
      const rec = await createRecord(table.path, {
        fields: currentTable === 'CHARACTER' ? { firstName: name } : { name },
        // новая запись сразу получает тип той папки, в которой мы находимся
        cells: folder ? { type: { refs: [tagRef(folder)], pairs: [], text: null } } : undefined,
      })
      setQuery('')
      await addRefAfterCreate({ id: rec.id, name: rec.name, type: rec.type, color: null })
    })
  }

  /** Как addRef, но внутри уже идущего run (без второго индикатора). */
  async function addRefAfterCreate(r: RefDto) {
    if (isMirror) return changeOwner(r, true)
    if (edit.kind === 'pairs') {
      setPending(pairMode === 'tag' ? { ...pending, tag: r } : { ...pending, ref: r })
      if (pairMode === 'tag') setPairMode('ref')
      return
    }
    const single = edit.single
    await updateRecord(path, recordId, { cells: { [column]: { ...cell, refs: single ? [r] : [...cell.refs, r] } } })
  }

  const saveText = () => save({ ...cell, text: text.trim() ? text : null })

  const selectedRefs = edit.kind === 'pairs' ? cell.pairs.flatMap((p) => (p.ref ? [p.ref] : [])) : cell.refs

  return (
    <Stack gap="xs">
      {title && (
        <Text size="sm" fw={700}>
          {title}
        </Text>
      )}

      {/* Выбранные значения с крестиком: крестик убирает значение только из этой ячейки.
          Перетаскивание меняет порядок значений (у зеркала порядок задаётся у хозяина, его не двигаем). */}
      <Group gap={4}>
        {cell.refs.map((r, i) => (
          <Sortable
            key={`${r.type}:${r.id}:${i}`}
            list="refs"
            index={i}
            drag={drag}
            setDrag={setDrag}
            onMove={moveRef}
            disabled={isMirror}
          >
            <Chip r={r} onRemove={() => removeRef(i)} />
          </Sortable>
        ))}
        {cell.pairs.map((p, i) => (
          <Sortable key={i} list="pairs" index={i} drag={drag} setDrag={setDrag} onMove={movePair}>
            <Group
              gap={2}
              wrap="nowrap"
              style={{ border: '1px dashed var(--mantine-color-dimmed)', borderRadius: 6, padding: '1px 4px' }}
            >
              {p.tag && <Chip r={p.tag} />}
              {p.tag && p.ref && <Text size="xs">:</Text>}
              {p.ref && <Chip r={p.ref} />}
              <CloseButton size="xs" onClick={() => removePair(i)} aria-label="Убрать пару" />
            </Group>
          </Sortable>
        ))}
        {cell.refs.length === 0 && cell.pairs.length === 0 && (
          <Text size="xs" c="dimmed">
            Пусто
          </Text>
        )}
      </Group>
      {!isMirror && cell.refs.length + cell.pairs.length > 1 && (
        <Text size="xs" c="dimmed">
          Порядок меняется перетаскиванием плашек
        </Text>
      )}
      {cell.text && !textMode && (
        <Text size="xs" c="dimmed" fs="italic">
          Текст: {cell.text}
        </Text>
      )}

      {textMode ? (
        <Stack gap={6}>
          <Textarea
            autosize
            minRows={2}
            maxRows={6}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
            placeholder="Например: фракция похожая на викингов"
            data-autofocus
          />
          <Group gap={6}>
            <Button size="xs" onClick={saveText} loading={saving}>
              Сохранить текст
            </Button>
            <Button size="xs" variant="default" onClick={() => setTextMode(false)}>
              К выбору
            </Button>
          </Group>
        </Stack>
      ) : (
        <>
          {edit.kind === 'pairs' && (
            <Stack gap={6}>
              <Group gap={4}>
                <Text size="xs" c="dimmed">
                  Новая пара:
                </Text>
                {pending.tag ? (
                  <Chip r={pending.tag} onRemove={() => setPending({ ...pending, tag: null })} />
                ) : (
                  <Text size="xs">тег?</Text>
                )}
                <Text size="xs">:</Text>
                {pending.ref ? (
                  <Chip r={pending.ref} onRemove={() => setPending({ ...pending, ref: null })} />
                ) : (
                  <Text size="xs">ссылка?</Text>
                )}
                <Button size="compact-xs" disabled={!pending.tag && !pending.ref} onClick={addPair} loading={saving}>
                  Добавить
                </Button>
              </Group>
              <SegmentedControl
                size="xs"
                value={pairMode}
                onChange={(v) => {
                  setPairMode(v as 'tag' | 'ref')
                  setQuery('')
                }}
                data={[
                  { value: 'tag', label: 'Тег' },
                  { value: 'ref', label: 'Ссылка' },
                ]}
              />
            </Stack>
          )}

          <TextInput
            size="xs"
            placeholder="Поиск или новое значение"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canCreate) create()
            }}
            data-autofocus
          />

          {browsingTags ? (
            <TagBrowser
              category={(edit as { category: string }).category}
              query={query}
              path={tagPath}
              setPath={setTagPath}
              onPick={(t) => addRef(tagRef(t))}
            />
          ) : (
            <RefBrowser
              targets={refTargets}
              query={query}
              nav={refNav}
              setNav={setRefNav}
              onPick={addRef}
              selected={selectedRefs}
            />
          )}
        </>
      )}

      {error && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(null)}>
          <Text size="xs">{error}</Text>
        </Alert>
      )}

      <Divider />
      <Group gap={6} justify="space-between">
        <Group gap={6}>
          <Button
            size="xs"
            variant="light"
            onClick={create}
            disabled={!canCreate || textMode}
            title={!name ? 'Наберите название' : canCreate ? `Создать «${name}»` : 'Сначала выберите таблицу'}
          >
            + {name && canCreate ? `«${name.length > 16 ? name.slice(0, 16) + '…' : name}»` : ''}
          </Button>
          {!isMirror && (
            <Button size="xs" variant={textMode ? 'filled' : 'default'} onClick={() => setTextMode((t) => !t)}>
              Текст
            </Button>
          )}
        </Group>
        {onClose && (
          <Button size="xs" variant="default" onClick={onClose}>
            Закрыть
          </Button>
        )}
      </Group>
    </Stack>
  )
}

/** Плашка значения в окне: тег своим цветом, запись синей рамкой. Крестик, если можно убрать. */
function Chip({ r, onRemove }: { r: RefDto; onRemove?: () => void }) {
  return (
    <Badge
      color={r.type === 'TAG' ? (r.color ?? 'gray') : 'blue'}
      variant={r.type === 'TAG' ? 'light' : 'outline'}
      tt="none"
      radius="sm"
      pr={onRemove ? 2 : undefined}
      rightSection={onRemove && <CloseButton size={14} onClick={onRemove} aria-label="Убрать" />}
    >
      {r.name}
    </Badge>
  )
}

/** Список с переставленным элементом: from уходит на место to. */
function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

interface DragState {
  list: 'refs' | 'pairs'
  from: number
  over: number | null
}

/** Плашка, которую можно перетащить на место другой плашки того же списка. */
function Sortable({
  list,
  index,
  drag,
  setDrag,
  onMove,
  disabled,
  children,
}: {
  list: DragState['list']
  index: number
  drag: DragState | null
  setDrag: (d: DragState | null) => void
  onMove: (from: number, to: number) => void
  disabled?: boolean
  children: ReactNode
}) {
  if (disabled) return <>{children}</>
  const isOver = drag?.list === list && drag.over === index && drag.from !== index
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        setDrag({ list, from: index, over: null })
      }}
      onDragOver={(e) => {
        if (drag?.list !== list) return
        e.preventDefault()
        if (drag.over !== index) setDrag({ ...drag, over: index })
      }}
      onDrop={(e) => {
        e.preventDefault()
        if (drag?.list === list && drag.from !== index) onMove(drag.from, index)
        setDrag(null)
      }}
      onDragEnd={() => setDrag(null)}
      style={{
        cursor: 'grab',
        opacity: drag?.list === list && drag.from === index ? 0.4 : 1,
        // синяя черта показывает, куда встанет плашка
        boxShadow: isOver
          ? drag!.from < index
            ? '3px 0 0 var(--mantine-color-blue-5)'
            : '-3px 0 0 var(--mantine-color-blue-5)'
          : undefined,
        borderRadius: 4,
      }}
    >
      {children}
    </div>
  )
}
