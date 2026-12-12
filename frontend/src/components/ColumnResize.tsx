import { useCallback, useRef, useState } from 'react'

/** Ширина столбцов таблицы: ключ столбца → пиксели. */
export type Widths = Record<string, number>

const MIN_WIDTH = 60
const storageKey = (table: string) => `amaray.columnWidths.${table}`

function load(table: string): Widths {
  try {
    const raw = localStorage.getItem(storageKey(table))
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function save(table: string, widths: Widths | null) {
  try {
    if (widths) localStorage.setItem(storageKey(table), JSON.stringify(widths))
    else localStorage.removeItem(storageKey(table))
  } catch {
    // браузер не дал сохранить: ширина просто не запомнится до следующего раза
  }
}

/**
 * Ширина столбцов, которую можно менять мышью, как в Google Таблицах.
 * Пока ширину ни разу не трогали, таблица раскладывается сама (как раньше).
 * При первом перетаскивании текущие ширины всех столбцов замеряются и фиксируются,
 * дальше каждый столбец держит свою ширину. Ширины запоминаются в этом браузере для каждой таблицы.
 */
export function useColumnWidths(table: string, columnKeys: string[]) {
  const [widths, setWidths] = useState<Widths>(() => load(table))
  const headerCells = useRef(new Map<string, HTMLTableCellElement>())

  // Ширина задана у всех столбцов → таблица в режиме фиксированных ширин
  const fixed = columnKeys.every((k) => widths[k] > 0)

  const cellRef = useCallback(
    (key: string) => (el: HTMLTableCellElement | null) => {
      if (el) headerCells.current.set(key, el)
      else headerCells.current.delete(key)
    },
    [],
  )

  /** Начать перетаскивание правой границы столбца key. */
  const startResize = (key: string, startX: number) => {
    // Замеряем все столбцы как есть, чтобы при переходе к фиксированным ширинам ничего не прыгнуло
    const base: Widths = { ...widths }
    for (const k of columnKeys) {
      if (!(base[k] > 0)) base[k] = Math.round(headerCells.current.get(k)?.getBoundingClientRect().width ?? 150)
    }
    const startWidth = base[key]
    let current = base
    setWidths(base)

    const move = (e: MouseEvent) => {
      current = { ...current, [key]: Math.max(MIN_WIDTH, Math.round(startWidth + e.clientX - startX)) }
      setWidths(current)
    }
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      document.body.classList.remove('col-resizing')
      save(table, current)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    document.body.classList.add('col-resizing')
  }

  /** Вернуть всем столбцам автоматическую ширину. */
  const reset = () => {
    setWidths({})
    save(table, null)
  }

  return { widths, fixed, cellRef, startResize, reset }
}

/** Полоска на правой границе заголовка: тянуть, чтобы менять ширину; двойной клик сбрасывает все ширины. */
export function ResizeHandle({ onStart, onReset }: { onStart: (x: number) => void; onReset: () => void }) {
  // Не даём клику по полоске сработать как клик по заголовку (сортировка)
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  return (
    <div
      className="col-resize-handle"
      title="Потяните, чтобы изменить ширину. Двойной щелчок — вернуть автоматическую ширину всем столбцам"
      onMouseDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onStart(e.clientX)
      }}
      onClick={stop}
      onDoubleClick={(e) => {
        e.stopPropagation()
        onReset()
      }}
    />
  )
}
