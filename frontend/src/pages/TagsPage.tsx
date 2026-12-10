import { Alert, Group, Loader, NavLink, ScrollArea, Stack, Text, Title } from '@mantine/core'
import { NavLink as RouterNavLink, useParams } from 'react-router'
import { useTagTree } from '../api/client'
import { TagTree } from '../components/tags/TagTree'
import { CATEGORY_GROUPS, categoryInfo } from '../tagCategories'

/** Справочники тегов: слева список по таблицам, справа дерево выбранного справочника. */
export function TagsPage() {
  const { category } = useParams()
  const info = categoryInfo(category)
  const tree = useTagTree(category ?? '', !!info)

  return (
    <Group align="flex-start" gap="xl" wrap="nowrap">
      <ScrollArea w={240} style={{ flexShrink: 0 }}>
        <Stack gap={2}>
          {CATEGORY_GROUPS.map((g) => (
            <Stack key={g.table} gap={0} mb={6}>
              <Text size="xs" c="dimmed" fw={700} tt="uppercase" px="xs">
                {g.table}
              </Text>
              {g.items.map((i) => (
                <NavLink key={i.category} component={RouterNavLink} to={`/tags/${i.category}`} label={i.title} py={4} />
              ))}
            </Stack>
          ))}
        </Stack>
      </ScrollArea>

      <Stack style={{ flex: 1 }} gap="sm">
        {!info ? (
          <Text c="dimmed">Выберите справочник слева</Text>
        ) : (
          <>
            <Title order={2}>
              {info.table}: {info.title}
            </Title>
            {info.isType && (
              <Alert color="blue" p="xs">
                Папки этого справочника — это ещё и папки, по которым выбираются записи «{info.table}» в других таблицах
                (например, фракция персонажа выбирается по папкам типа фракции).
              </Alert>
            )}
            {tree.isLoading && <Loader />}
            {tree.error && <Alert color="red">{tree.error.message}</Alert>}
            {tree.data && <TagTree category={category!} tree={tree.data} />}
          </>
        )}
      </Stack>
    </Group>
  )
}
