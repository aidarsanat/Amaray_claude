import { useQuery, keepPreviousData } from '@tanstack/react-query'
import type {
  CellDto,
  DocDto,
  DocNode,
  PageResult,
  SyncStatus,
  RecordDto,
  RefDto,
  RefType,
  TagDto,
  TagNode,
  UsageDto,
} from './types'

// Все запросы идут на /api/... Vite пересылает их на бэкенд (localhost:8080), см. vite.config.ts.

/** Ошибка бэкенда с текстом из GlobalExceptionHandler. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function request(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init)
  if (!res.ok) {
    let message = `Ошибка ${res.status}`
    try {
      const body = await res.json()
      message = body.error ?? body.message ?? message
    } catch {
      // тело не JSON, оставляем код ошибки
    }
    throw new ApiError(res.status, message)
  }
  return res
}

export interface ListParams {
  search?: string
  sortBy?: string
  direction?: 'asc' | 'desc'
  /** Для сортировки с выбором: таблица (LAND), часть пары (tag/ref) или id верхней папки. */
  choice?: string
  /** Показывать скрытые сортировкой с выбором записи в конце списка. */
  showHidden?: boolean
}

/** Список записей таблицы. Сортировку и поиск делает сервер. */
export function useRecords(path: string, params: ListParams) {
  return useQuery({
    queryKey: ['records', path, params],
    queryFn: async (): Promise<PageResult> => {
      const q = new URLSearchParams()
      if (params.search) q.set('search', params.search)
      if (params.sortBy) q.set('sortBy', params.sortBy)
      if (params.direction) q.set('direction', params.direction)
      if (params.choice) q.set('choice', params.choice)
      if (params.showHidden) q.set('showHidden', 'true')
      const res = await request(`/api/${path}?${q}`)
      return {
        items: await res.json(),
        total: Number(res.headers.get('X-Total-Count') ?? 0),
        hidden: Number(res.headers.get('X-Hidden-Count') ?? 0),
      }
    },
    placeholderData: keepPreviousData, // пока грузится новая сортировка, видна старая таблица
  })
}

/** Одна запись со всеми полями и обратными ссылками. */
export function useRecord(path: string, id: string) {
  return useQuery({
    queryKey: ['record', path, id],
    queryFn: async (): Promise<RecordDto> => (await request(`/api/${path}/${id}`)).json(),
  })
}

/** «Текущий год мира», null если не задан. */
export function useWorldYear() {
  return useQuery({
    queryKey: ['world-year'],
    queryFn: async (): Promise<number | null> => (await (await request('/api/settings/world-year')).json()).year,
  })
}

/** Дерево справочника тегов одной категории (FACTION_TYPE, ITEM_QUALITY…). */
export function useTagTree(category: string, enabled = true) {
  return useQuery({
    queryKey: ['tags', category],
    queryFn: async (): Promise<TagNode[]> => (await request(`/api/tags?category=${category}`)).json(),
    enabled,
  })
}

// ───────────────────────── Запись ─────────────────────────

const json = (body: unknown): RequestInit => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

/** Ячейка для отправки: у ссылок и тегов достаточно id и type. */
export function cellBody(cell: CellDto) {
  const ref = (r: RefDto | null) => (r ? { id: r.id, type: r.type } : null)
  return {
    refs: cell.refs.map(ref),
    pairs: cell.pairs.map((p) => ({ tag: ref(p.tag), ref: ref(p.ref) })),
    text: cell.text?.trim() ? cell.text : null,
  }
}

/** PUT записи: меняется только то, что прислано. */
export async function updateRecord(
  path: string,
  id: number,
  body: { fields?: Record<string, unknown>; cells?: Record<string, CellDto> },
): Promise<RecordDto> {
  const cells = body.cells && Object.fromEntries(Object.entries(body.cells).map(([k, c]) => [k, cellBody(c)]))
  return (await request(`/api/${path}/${id}`, { method: 'PUT', ...json({ fields: body.fields, cells }) })).json()
}

export async function createRecord(
  path: string,
  body: { fields?: Record<string, unknown>; cells?: Record<string, CellDto> },
): Promise<RecordDto> {
  const cells = body.cells && Object.fromEntries(Object.entries(body.cells).map(([k, c]) => [k, cellBody(c)]))
  return (await request(`/api/${path}`, { method: 'POST', ...json({ fields: body.fields, cells }) })).json()
}

export async function getRecord(path: string, id: number): Promise<RecordDto> {
  return (await request(`/api/${path}/${id}`)).json()
}

export async function deleteRecord(path: string, id: number): Promise<void> {
  await request(`/api/${path}/${id}`, { method: 'DELETE' })
}

/** Где используется запись: показывается в предупреждении перед удалением. */
export async function recordUsages(path: string, id: number): Promise<UsageDto[]> {
  return (await request(`/api/${path}/${id}/usages`)).json()
}

// ───────────────────────── Окно выбора ─────────────────────────

/** Подсказки тегов при наборе: только то, что можно выбрать значением. */
export function useTagSuggest(category: string, q: string, enabled: boolean) {
  return useQuery({
    queryKey: ['tag-suggest', category, q],
    queryFn: async (): Promise<TagDto[]> =>
      (await request(`/api/tags/suggest?category=${category}&q=${encodeURIComponent(q)}`)).json(),
    enabled,
    placeholderData: keepPreviousData,
  })
}

/** Записи нужных таблиц. typeTagId сужает до записей этого типа и вложенных в него. */
export function useRefSuggest(types: RefType[], q: string, typeTagId: number | null, enabled: boolean) {
  return useQuery({
    queryKey: ['ref-suggest', types.join(','), q, typeTagId],
    queryFn: async (): Promise<RefDto[]> => {
      const params = new URLSearchParams({ types: types.join(','), q })
      if (typeTagId != null) params.set('typeTagId', String(typeTagId))
      return (await request(`/api/refs/suggest?${params}`)).json()
    },
    enabled,
    placeholderData: keepPreviousData,
  })
}

export async function createTag(body: { name: string; category: string; parentId: number | null }): Promise<TagDto> {
  return (await request('/api/tags', { method: 'POST', ...json(body) })).json()
}

// ───────────────────────── Прочее ─────────────────────────

/** Загрузить картинку. Ответ: ссылка вида /api/images/abc.png, её кладут в поле image. */
export async function uploadImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  return (await (await request('/api/images', { method: 'POST', body: form })).json()).url
}

/** Задать «Текущий год мира»; null очищает. */
export async function setWorldYear(year: number | null): Promise<void> {
  await request('/api/settings/world-year', { method: 'PUT', ...json({ year }) })
}

// ───────────────────────── Справочник тегов ─────────────────────────

/** Создать тег или папку. parentId = null кладёт в корень справочника. */
export async function createTagFull(body: {
  name: string
  category: string
  parentId: number | null
  isFolder?: boolean
}): Promise<TagDto> {
  return (await request('/api/tags', { method: 'POST', ...json(body) })).json()
}

/** Меняются только присланные name, color, selectable. color = '' возвращает цвет от папки. */
export async function updateTag(id: number, body: { name?: string; color?: string; selectable?: boolean }): Promise<TagDto> {
  return (await request(`/api/tags/${id}`, { method: 'PUT', ...json(body) })).json()
}

/** Перенести тег: parentId = null в корень, position = место среди соседей с 0. */
export async function moveTag(id: number, parentId: number | null, position: number): Promise<TagDto> {
  return (await request(`/api/tags/${id}/move`, { method: 'PATCH', ...json({ parentId, position }) })).json()
}

export async function tagUsages(id: number): Promise<UsageDto[]> {
  return (await request(`/api/tags/${id}/usages`)).json()
}

/** Удалить тег: он пропадёт из всех ячеек, содержимое папки поднимется на уровень выше. */
export async function deleteTag(id: number): Promise<void> {
  await request(`/api/tags/${id}`, { method: 'DELETE' })
}

// ───────────────────────── Документы лора ─────────────────────────

/** Дерево папок и документов (без текстов). */
export function useDocTree() {
  return useQuery({
    queryKey: ['docs'],
    queryFn: async (): Promise<DocNode[]> => (await request('/api/docs')).json(),
  })
}

/** Один документ с текстом. */
export function useDoc(id: number | null) {
  return useQuery({
    queryKey: ['doc', id],
    queryFn: async (): Promise<DocDto> => (await request(`/api/docs/${id}`)).json(),
    enabled: id != null,
  })
}

export async function createDoc(body: { title: string; parentId: number | null; isFolder: boolean }): Promise<DocDto> {
  return (await request('/api/docs', { method: 'POST', ...json(body) })).json()
}

/** Меняется только присланное: название и/или текст. */
export async function updateDoc(id: number, body: { title?: string; content?: string }): Promise<DocDto> {
  return (await request(`/api/docs/${id}`, { method: 'PUT', ...json(body) })).json()
}

export async function moveDoc(id: number, parentId: number | null, position: number): Promise<DocDto> {
  return (await request(`/api/docs/${id}/move`, { method: 'PATCH', ...json({ parentId, position }) })).json()
}

/** Удалить документ или папку; содержимое папки поднимается на уровень выше. */
export async function deleteDoc(id: number): Promise<void> {
  await request(`/api/docs/${id}`, { method: 'DELETE' })
}

/** Заменить галерею записи: порядок списка = порядок картинок. */
export async function setGallery(path: string, id: number, urls: string[]): Promise<string[]> {
  return (await request(`/api/${path}/${id}/gallery`, { method: 'PUT', ...json({ urls }) })).json()
}

// ───────────────────────── Резервная копия ─────────────────────────

/** Загрузить резервную копию: заменяет все данные. Ответ: куда сохранено прежнее состояние. */
export async function restoreBackup(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  return (await (await request('/api/backup', { method: 'POST', body: form })).json()).savedCopy
}

// ───────────────────────── Синхронизация через папку ─────────────────────────

/** Состояние синхронизации. Проверяется раз в 10 секунд: копия с другого компьютера может прийти в любой момент. */
export function useSyncStatus() {
  return useQuery({
    queryKey: ['sync-status'],
    queryFn: async (): Promise<SyncStatus> => (await request('/api/sync/status')).json(),
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  })
}

/** Загрузить копию из папки синхронизации (заменяет все данные этого компьютера). */
export async function syncLoad(): Promise<string> {
  return (await (await request('/api/sync/load', { method: 'POST' })).json()).savedCopy
}

/** Оставить данные этого компьютера: выгрузить их в папку поверх. */
export async function syncPush(): Promise<SyncStatus> {
  return (await request('/api/sync/push', { method: 'POST' })).json()
}

/** Выключить Amaray: бэкенд выгружает последние правки в папку синхронизации и закрывается. */
export async function shutdownApp(): Promise<void> {
  await request('/api/system/shutdown', { method: 'POST' })
}
