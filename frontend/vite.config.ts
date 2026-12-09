import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Запросы /api/... пересылаются на бэкенд, поэтому во фронте адрес сервера не пишется
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
