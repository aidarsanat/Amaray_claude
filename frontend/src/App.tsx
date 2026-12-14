import { AppShell, Badge, Divider, Group, NavLink, Text, Title } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { NavLink as RouterNavLink, Navigate, Route, Routes } from 'react-router'
import { setWorldYear, useWorldYear } from './api/client'
import { EditableField } from './components/fields/EditableField'
import { SyncBanner, SyncIndicator } from './components/SyncBanner'
import { ShutdownButton } from './components/ShutdownButton'
import { RecordPage } from './pages/RecordPage'
import { TablePage } from './pages/TablePage'
import { TagsPage } from './pages/TagsPage'
import { DocsPage } from './pages/DocsPage'
import { BackupPage } from './pages/BackupPage'
import { TABLES } from './tables'

/** «Текущий год мира»: по нему считается возраст персонажей. Клик и правка. */
function WorldYear() {
  const { data: year } = useWorldYear()
  const queryClient = useQueryClient()
  return (
    <Group gap={6}>
      <Text size="sm" c="dimmed">
        Текущий год мира:
      </Text>
      <EditableField
        kind="number"
        value={year}
        placeholder="не задан"
        onSave={async (v) => {
          await setWorldYear(v as number | null)
          await queryClient.invalidateQueries() // пересчитать возраст во всех таблицах
        }}
        display={
          <Badge size="lg" variant="light" tt="none">
            {year}
          </Badge>
        }
      />
    </Group>
  )
}

export default function App() {
  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 220, breakpoint: 'sm' }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Title order={3}>Amaray</Title>
          <Group gap="lg">
            <SyncIndicator />
            <WorldYear />
            <ShutdownButton />
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs">
        {TABLES.map((t) => (
          <NavLink key={t.path} component={RouterNavLink} to={`/${t.path}`} label={t.title} />
        ))}
        <Divider my="xs" />
        <NavLink component={RouterNavLink} to="/docs" label="Документы" />
        <NavLink component={RouterNavLink} to="/tags" label="Справочники тегов" />
        <NavLink component={RouterNavLink} to="/backup" label="Резервная копия" />
      </AppShell.Navbar>

      <AppShell.Main>
        <SyncBanner />
        <Routes>
          <Route path="/" element={<Navigate to="/characters" replace />} />
          <Route path="/backup" element={<BackupPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/docs/:id" element={<DocsPage />} />
          <Route path="/tags" element={<TagsPage />} />
          <Route path="/tags/:category" element={<TagsPage />} />
          <Route path="/:table" element={<TablePage />} />
          <Route path="/:table/:id" element={<RecordPage />} />
        </Routes>
      </AppShell.Main>
    </AppShell>
  )
}
