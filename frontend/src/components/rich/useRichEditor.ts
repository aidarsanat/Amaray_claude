import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import { Color, FontFamily, TextStyle } from '@tiptap/extension-text-style'
import { getUploadImageExtension } from '@mantine/tiptap'
import { useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { uploadImage } from '../../api/client'
import { toHtml } from './html'
import { RecordMention } from './mention'

/** Редактор Tiptap со всеми расширениями из дока. onChange получает HTML после каждой правки. */
export function useRichEditor(initial: string, onChange: (html: string) => void) {
  return useEditor({
    extensions: [
      // StarterKit: абзац, полужирный, курсив, отмена и прочее; заголовки только двух уровней
      StarterKit.configure({ heading: { levels: [1, 2] }, link: { openOnClick: false } }),
      TextStyle,
      Color,
      FontFamily,
      Highlight.configure({ multicolor: true }),
      // Картинки: при вставке, перетаскивании или выборе файла грузятся на сервер, в тексте только ссылка
      getUploadImageExtension(Image, { onImageUpload: uploadImage }),
      RecordMention,
    ],
    content: toHtml(initial),
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  })
}
