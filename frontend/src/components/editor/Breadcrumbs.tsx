import { Anchor, Group, Text } from '@mantine/core'

export interface Crumb {
  label: string
  onClick: () => void
}

/** Путь по папкам в окне выбора: «Все › Земли › Королевства». Последний пункт не кликается. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length <= 1) return null
  return (
    <Group gap={4} wrap="wrap">
      {items.map((c, i) => {
        const last = i === items.length - 1
        return (
          <Group key={i} gap={4} wrap="nowrap">
            {last ? (
              <Text size="xs" fw={600}>
                {c.label}
              </Text>
            ) : (
              <Anchor size="xs" component="button" type="button" onClick={c.onClick}>
                {c.label}
              </Anchor>
            )}
            {!last && (
              <Text size="xs" c="dimmed">
                ›
              </Text>
            )}
          </Group>
        )
      })}
    </Group>
  )
}
