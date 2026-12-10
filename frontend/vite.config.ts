import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Запросы /api/... пересылаются на бэкенд, поэтому во фронте адрес сервера не пишется
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        // Браузер шлёт Origin с адресом страницы (например http://192.168.43.25:5173 с телефона).
        // Бэкенд разрешает только http://localhost:5173 и отвечал бы 403. Для бэкенда запрос
        // через прокси идёт с того же компьютера, поэтому Origin просто убираем.
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'))
        },
      },
    },
  },
})
