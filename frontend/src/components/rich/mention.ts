import { mergeAttributes } from '@tiptap/core'
import Mention from '@tiptap/extension-mention'
import { ReactRenderer } from '@tiptap/react'
import type { SuggestionProps } from '@tiptap/suggestion'
import { request } from '../../api/client'
import type { RefDto, RefType } from '../../api/types'
import { tableByType, TABLES } from '../../tables'
import { MentionList, type ListHandle } from './MentionList'

/**
 * Упоминания записей в тексте: набираете @ и начало названия, выбираете запись из любой таблицы.
 * В HTML упоминание хранится ссылкой:
 *   <a data-type="mention" class="mention" href="/characters/5" data-id="CHARACTER:5" data-label="Сарнах">@Сарнах</a>
 * id содержит таблицу, поэтому по клику открывается нужная страница (RichView ловит клик).
 */

const ALL_TYPES: RefType[] = TABLES.map((t) => t.type)

/** Ссылка на страницу записи по data-id упоминания («CHARACTER:5» → /characters/5). */
export function mentionPath(dataId: string | null | undefined): string | null {
  if (!dataId) return null
  const [type, id] = dataId.split(':')
  const table = tableByType(type as RefType)
  return table && id ? `/${table.path}/${id}` : null
}

export const RecordMention = Mention.extend({
  // читаем и новый вид (<a>), и стандартный вид Tiptap (<span>)
  parseHTML() {
    return [{ tag: 'a[data-type="mention"]' }, { tag: 'span[data-type="mention"]' }]
  },
}).configure({
  renderHTML: ({ node }) => {
    const id = String(node.attrs.id ?? '')
    const label = String(node.attrs.label ?? node.attrs.id ?? '')
    return [
      'a',
      mergeAttributes({
        'data-type': 'mention',
        class: 'mention',
        href: mentionPath(id) ?? '#',
        'data-id': id,
        'data-label': label,
      }),
      `@${label}`,
    ]
  },
  renderText: ({ node }) => `@${node.attrs.label ?? node.attrs.id}`,
  suggestion: {
    char: '@',
    items: async ({ query }) => {
      const params = new URLSearchParams({ types: ALL_TYPES.join(','), q: query })
      const list: RefDto[] = await (await request(`/api/refs/suggest?${params}`)).json()
      return list.slice(0, 8)
    },
    render: () => {
      let component: ReactRenderer<ListHandle, SuggestionProps<RefDto>> | null = null
      let box: HTMLDivElement | null = null

      const place = (props: SuggestionProps<RefDto>) => {
        const rect = props.clientRect?.()
        if (!rect || !box) return
        box.style.left = `${rect.left + window.scrollX}px`
        box.style.top = `${rect.bottom + window.scrollY + 4}px`
      }

      return {
        onStart: (props) => {
          component = new ReactRenderer(MentionList, { props, editor: props.editor })
          box = document.createElement('div')
          box.style.position = 'absolute'
          box.style.zIndex = '1000'
          box.appendChild(component.element)
          document.body.appendChild(box)
          place(props)
        },
        onUpdate: (props) => {
          component?.updateProps(props)
          place(props)
        },
        onKeyDown: (props) => {
          if (props.event.key === 'Escape') {
            box?.remove()
            return true
          }
          return component?.ref?.onKeyDown(props) ?? false
        },
        onExit: () => {
          box?.remove()
          component?.destroy()
          box = null
          component = null
        },
      }
    },
  },
})
