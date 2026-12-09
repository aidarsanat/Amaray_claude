import type { RefDto, RefType, TagDto, TagNode } from '../../api/types'

/** Тег как плашка-ссылка (для отправки в ячейку). */
export const tagRef = (t: TagDto): RefDto => ({ id: t.id, name: t.name, type: 'TAG', color: t.color })

/** Дети папки в дереве справочника. folderId = null значит корень. */
export function childrenOf(tree: TagNode[], folderId: number | null): TagNode[] {
  if (folderId == null) return tree
  const stack = [...tree]
  while (stack.length) {
    const n = stack.pop()!
    if (n.tag.id === folderId) return n.children
    stack.push(...n.children)
  }
  return []
}

/** Где мы в окне выбора записи: таблица (папка-класс) и открытые папки-типы. */
export interface RefNav {
  table: RefType | null
  folders: TagDto[]
}

export const EMPTY_NAV: RefNav = { table: null, folders: [] }
