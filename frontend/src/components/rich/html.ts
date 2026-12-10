/** Старый простой текст без разметки превращаем в абзацы, чтобы переносы строк не слиплись. */
export function toHtml(value: string | null | undefined): string {
  if (!value) return ''
  if (/<\w+[^>]*>/.test(value)) return value
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return value
    .split(/\n{2,}|\n/)
    .map((line) => `<p>${esc(line)}</p>`)
    .join('')
}

/** Пустой редактор отдаёт «<p></p>»; такое сохраняем как null. */
export function isEmptyHtml(html: string): boolean {
  return html.replace(/<p>\s*<\/p>/g, '').trim() === ''
}
