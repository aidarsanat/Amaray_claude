import { AppShell, Badge, Group, NavLink, Title } from '@mantine/core'
import { NavLink as RouterNavLink, Navigate, Route, Routes } from 'react-router'
import { useWorldYear } from './api/client'
import { RecordPage } from './pages/RecordPage'
import { TablePage } from './pages/TablePage'
import { TABLES } from './tables'

function WorldYear() {
  const { data: year } = useWorldYear()
  return (
    <Badge size="lg" variant="light" tt="none">
      Текущий год мира: {year ?? 'не задан'}
    </Badge>
  )
}

export default function App() {
  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 220, breakpoint: 'sm' }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Title order={3}>Amaray</Title>
          <WorldYear />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs">
        {TABLES.map((t) => (
          <NavLink key={t.path} component={RouterNavLink} to={`/${t.path}`} label={t.title} />
        ))}
      </AppShell.Navbar>

      <AppShell.Main>
        <Routes>
          <Route path="/" element={<Navigate to="/characters" replace />} />
          <Route path="/:table" element={<TablePage />} />
          <Route path="/:table/:id" element={<RecordPage />} />
        </Routes>
      </AppShell.Main>
    </AppShell>
  )
}
