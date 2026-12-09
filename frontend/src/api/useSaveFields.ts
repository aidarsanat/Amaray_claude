import { useQueryClient } from '@tanstack/react-query'
import { updateRecord } from './client'

/** Сохранить поля записи и обновить все таблицы. */
export function useSaveFields(path: string, id: number) {
  const queryClient = useQueryClient()
  return async (fields: Record<string, unknown>) => {
    await updateRecord(path, id, { fields })
    await queryClient.invalidateQueries()
  }
}
