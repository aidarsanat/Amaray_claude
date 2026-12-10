import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

/**
 * Сохранение текста через паузу после набора (как в Google Документах).
 * flush() сохраняет сразу, например при закрытии редактора.
 */
export function useAutosave(save: (value: string) => Promise<unknown>, delay = 800) {
  const [state, setState] = useState<SaveState>('idle')
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveRef = useRef(save)

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const value = pending.current
    if (value == null) return
    pending.current = null
    setState('saving')
    try {
      await saveRef.current(value)
      setState(pending.current == null ? 'saved' : 'dirty')
      setError(null)
    } catch (e) {
      pending.current = pending.current ?? value // попробуем ещё раз при следующем изменении
      setState('error')
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const change = useCallback(
    (value: string) => {
      pending.current = value
      setState('dirty')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(flush, delay)
    },
    [flush, delay],
  )

  // уходим со страницы с несохранённым текстом: сохраняем
  useEffect(() => () => void flush(), [flush])

  return { state, error, change, flush }
}

export const SAVE_LABEL: Record<SaveState, string> = {
  idle: '',
  dirty: 'Есть изменения…',
  saving: 'Сохраняется…',
  saved: 'Сохранено',
  error: 'Не сохранилось',
}
