import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Geliştirmede /api istekleri FastAPI sunucusuna (8000) yönlendirilir.
const API = 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': API,
      '/docs': API,
      '/openapi.json': API,
    },
  },
})
