// Типы ответов бэкенда. Повторяют record-классы из пакета dto.

export type RefType = 'TAG' | 'CHARACTER' | 'FACTION' | 'ROLE' | 'RACE' | 'LAND' | 'SETTLEMENT' | 'PLACE' | 'ITEM' | 'EVENT'

/** Короткая карточка записи или тега (плашка). */
export interface RefDto {
  id: number
  name: string
  type: RefType
  color: string | null
}

/** Пара «тег + необязательная ссылка»: статус фракции, размножение и происхождение расы. */
export interface PairDto {
  tag: RefDto | null
  ref: RefDto | null
}

/** Ячейка: ссылки или пары плюс свободный текст. */
export interface CellDto {
  refs: RefDto[]
  pairs: PairDto[]
  text: string | null
}

export interface BacklinkDto {
  type: RefType
  column: string
  refs: RefDto[]
}

/** ALIVE, DEAD, NOT_BORN или MANUAL (нет года мира или года рождения). */
export interface CharacterAge {
  age: number | null
  state: 'ALIVE' | 'DEAD' | 'NOT_BORN' | 'MANUAL'
}

export interface RecordDto {
  id: number
  type: RefType
  name: string
  syncState: string
  fields: Record<string, unknown>
  cells: Record<string, CellDto>
  extras: Record<string, unknown> | null
  backlinks: BacklinkDto[] | null
}

export interface PageResult {
  items: RecordDto[]
  total: number
  hidden: number
}

export interface TagDto {
  id: number
  name: string
  category: string
  parentId: number | null
  isFolder: boolean
  selectable: boolean
  /** Цвет для показа, уже с учётом наследования от папки. */
  color: string | null
  /** Свой цвет тега, null = наследуется. */
  ownColor: string | null
  sortOrder: number
}

export interface TagNode {
  tag: TagDto
  children: TagNode[]
}

/** Где используется запись или тег. */
export interface UsageDto {
  entity: RefType
  id: number
  name: string
  column: string
}

/** Документ лора или папка документов. content приходит только при запросе одного документа. */
export interface DocDto {
  id: number
  title: string
  content: string | null
  parentId: number | null
  isFolder: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface DocNode {
  doc: DocDto
  children: DocNode[]
}

/** Копия в папке синхронизации. ready = false, пока файл ещё передаётся с другого компьютера. */
export interface SyncRemote {
  id: string
  savedAt: string | null
  device: string
  sha256: string
  ready: boolean
}

export interface SyncStatus {
  enabled: boolean
  dir: string
  device: string
  remote: SyncRemote | null
  /** В папке копия, которой этот компьютер ещё не видел. Пока true, выгрузка отсюда приостановлена. */
  remoteNewer: boolean
  lastExportAt: string | null
  exportPending: boolean
  lastError: string | null
}
