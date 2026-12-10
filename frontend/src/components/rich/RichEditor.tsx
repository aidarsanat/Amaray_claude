import { ColorSwatch, Group, Popover, Select, SimpleGrid, Tooltip } from '@mantine/core'
import { RichTextEditor, useRichTextEditorContext } from '@mantine/tiptap'
import { useEditorState, type Editor } from '@tiptap/react'
import { useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { uploadImage } from '../../api/client'

/** Шрифты для выбора (по доку 3–5 штук, задаются вручную). Все системные, интернет не нужен. */
const FONTS = [
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Times New Roman", serif', label: 'Times New Roman' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
  { value: '"Courier New", monospace', label: 'Courier New' },
]

const TEXT_COLORS = ['#e03131', '#f08c00', '#2f9e44', '#1971c2', '#9c36b5', '#868e96', '#ffffff', '#000000']
const HIGHLIGHTS = ['#ffec99', '#b2f2bb', '#a5d8ff', '#ffc9c9', '#eebefa', '#ffd8a8']

/** Выбор шрифта: пустое значение возвращает шрифт по умолчанию. */
function FontControl() {
  const { editor } = useRichTextEditorContext()
  const current = useEditorState({
    editor,
    selector: (s) => (s.editor?.getAttributes('textStyle').fontFamily as string | undefined) ?? null,
  })
  return (
    <Select
      size="xs"
      w={150}
      placeholder="Шрифт"
      clearable
      data={FONTS}
      value={current}
      onChange={(v) => {
        const chain = editor?.chain().focus()
        if (v) chain?.setFontFamily(v).run()
        else chain?.unsetFontFamily().run()
      }}
      comboboxProps={{ withinPortal: true }}
    />
  )
}

/** Выделение цветом (маркер) с выбором цвета. */
function HighlightControl() {
  const { editor } = useRichTextEditorContext()
  const [opened, setOpened] = useState(false)
  return (
    <Popover opened={opened} onChange={setOpened} withinPortal>
      <Popover.Target>
        <RichTextEditor.Control onClick={() => setOpened((o) => !o)} title="Выделение цветом" aria-label="Выделение цветом">
          <span style={{ background: '#ffec99', color: '#000', padding: '0 3px', borderRadius: 2, fontSize: 12 }}>A</span>
        </RichTextEditor.Control>
      </Popover.Target>
      <Popover.Dropdown p={6}>
        <SimpleGrid cols={4} spacing={6}>
          {HIGHLIGHTS.map((c) => (
            <ColorSwatch
              key={c}
              color={c}
              size={22}
              style={{ cursor: 'pointer' }}
              onClick={() => {
                editor?.chain().focus().setHighlight({ color: c }).run()
                setOpened(false)
              }}
            />
          ))}
          <Tooltip label="Убрать выделение">
            <ColorSwatch
              color="transparent"
              size={22}
              style={{ cursor: 'pointer', border: '1px dashed gray' }}
              onClick={() => {
                editor?.chain().focus().unsetHighlight().run()
                setOpened(false)
              }}
            />
          </Tooltip>
        </SimpleGrid>
      </Popover.Dropdown>
    </Popover>
  )
}

/**
 * Редактор текста (по доку): два уровня заголовков и обычный текст, полужирный, курсив,
 * цвет текста, выделение цветом, шрифты, картинки. Плюс упоминания записей через «@».
 */
export function RichEditor({ editor, minHeight = 160 }: { editor: Editor | null; minHeight?: number }) {
  const navigate = useNavigate()
  // В режиме правки упоминание открывается по Ctrl+клику (обычный клик ставит курсор)
  const onClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a[data-type="mention"]')
    if (a && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      navigate(a.getAttribute('href') ?? '/')
    }
  }
  return (
    <RichTextEditor editor={editor} onImageUpload={uploadImage} onClick={onClick}>
      <RichTextEditor.Toolbar sticky stickyOffset={56}>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Undo />
          <RichTextEditor.Redo />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.H1 />
          <RichTextEditor.H2 />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Bold />
          <RichTextEditor.Italic />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.ColorPicker colors={TEXT_COLORS} />
          <RichTextEditor.UnsetColor />
          <HighlightControl />
        </RichTextEditor.ControlsGroup>
        <FontControl />
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.ImageUpload />
          <RichTextEditor.ClearFormatting />
        </RichTextEditor.ControlsGroup>
        <Group gap={4} ml="auto" c="dimmed" fz="xs">
          «@» — упомянуть запись, Ctrl+клик — открыть
        </Group>
      </RichTextEditor.Toolbar>
      <RichTextEditor.Content style={{ minHeight }} />
    </RichTextEditor>
  )
}
