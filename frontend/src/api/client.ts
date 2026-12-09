import { useQuery, keepPreviousData } from '@tanstack/react-query'
import type { PageResult, RecordDto, TagNode } from './types'

// Все запросы идут на /api/... Vite пересылает их на бэкенд (localhost:8080), см. vite.config.ts.

/** Ошибка бэкенда с текстом из GlobalExceptionHandler. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request(url: string, init?: RequestInit): Promise<Response> {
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
