import '@mantine/core/styles.css'
import '@mantine/tiptap/styles.css'
import './rich.css'
import './cells.css'
import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import { ApiError } from './api/client'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Ярлык открывает сайт сразу, а бэкенд запускается секунд 10–20: пока он не ответил
      // (ошибка 5xx от прокси), запросы повторяются каждые 2 секунды до минуты.
      // Ошибки самого бэкенда вроде 404 повторять бессмысленно.
      retry: (count, error) => (error instanceof ApiError && error.status < 500 ? false : count < 30),
      retryDelay: 2000,
      refetchOnWindowFocus: false,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider defaultColorScheme="dark">
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </MantineProvider>
  </StrictMode>,
)
