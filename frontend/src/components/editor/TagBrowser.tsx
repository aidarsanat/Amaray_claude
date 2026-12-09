import { Badge, Button, Group, Loader, ScrollArea, Stack, Text, UnstyledButton } from '@mantine/core'
import { useTagSuggest, useTagTree } from '../../api/client'
import type { TagDto } from '../../api/types'
import { Breadcrumbs } from './Breadcrumbs'
import { childrenOf } from './helpers'

interface Props {
  category: string
  query: string
  /** Открытые папки, от корня к текущей. */
  path: TagDto[]
  setPath: (p: TagDto[]) => void
  onPick: (t: TagDto) => void
}

/**
 * Выбор тега: без набора видно содержимое текущей папки и переходы по папкам,
 * при наборе список сужается подсказками по всему справочнику.
 */
export function TagBrowser({ category, query, path, setPath, onPick }: Props) {
  const searching = query.trim().length > 0
  const tree = useTagTree(category, !searching)
  const suggest = useTagSuggest(category, query.trim(), searching)

  const current = path[path.length - 1] ?? null
  const crumbs = [
    { label: 'Все', onClick: () => setPath([]) },
    ...path.map((f, i) => ({ label: f.name, onClick: () => setPath(path.slice(0, i + 1)) })),
  ]

  if (searching) {
    if (suggest.isLoading) return <Loader size="sm" />
    const items = suggest.data ?? []
    return (
      <ScrollArea.Autosize mah={260}>
        {items.length === 0 && (
          <Text size="sm" c="dimmed">
            Ничего не найдено
          </Text>
        )}
        <Group gap={6}>
          {items.map((t) => (
            <Badge
              key={t.id}
              color={t.color ?? 'gray'}
              variant="light"
              tt="none"
              style={{ cursor: 'pointer' }}
              onClick={() => onPick(t)}
            >
              {t.name}
            </Badge>
          ))}
        </Group>
      </ScrollArea.Autosize>
    )
  }

  if (tree.isLoading) return <Loader size="sm" />
  const nodes = childrenOf(tree.data ?? [], current?.id ?? null)
  const folders = nodes.filter((n) => n.tag.isFolder)
  const tags = nodes.filter((n) => !n.tag.isFolder)

  return (
    <Stack gap={6}>
      <Breadcrumbs items={crumbs} />
      <ScrollArea.Autosize mah={260}>
        <Stack gap={4}>
          {folders.map((n) => (
            <Group key={n.tag.id} gap={6} wrap="nowrap">
              <UnstyledButton onClick={() => setPath([...path, n.tag])} style={{ flex: 1 }}>
                <Text size="sm">📁 {n.tag.name}</Text>
              </UnstyledButton>
              {n.tag.selectable && (
                <Button size="compact-xs" variant="subtle" onClick={() => onPick(n.tag)}>
                  выбрать
                </Button>
              )}
            </Group>
          ))}
          <Group gap={6}>
            {tags.map((n) => (
              <Badge
                key={n.tag.id}
                color={n.tag.color ?? 'gray'}
                variant="light"
                tt="none"
                style={{ cursor: 'pointer' }}
                onClick={() => onPick(n.tag)}
              >
                {n.tag.name}
              </Badge>
            ))}
          </Group>
          {nodes.length === 0 && (
            <Text size="sm" c="dimmed">
              {current ? 'Папка пуста' : 'Справочник пуст. Наберите название и нажмите «+»'}
            </Text>
          )}
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  )
}
