import { Typography } from '@mantine/core'
import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { toHtml } from './html'

/**
 * Показ сохранённого текста. Клик по упоминанию открывает страницу записи
 * без перезагрузки приложения.
 */
export function RichView({ html }: { html: string | null | undefined }) {
  const navigate = useNavigate()
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const a = (e.target as HTMLElement).closest('a[data-type="mention"]')
    if (a) {
      e.preventDefault()
      e.stopPropagation()
      navigate(a.getAttribute('href') ?? '/')
    }
  }
  return (
    <Typography className="rich-view">
      {/* Текст пишет только сам пользователь в своём редакторе */}
      <div onClick={onClick} dangerouslySetInnerHTML={{ __html: toHtml(html) }} />
    </Typography>
  )
}
