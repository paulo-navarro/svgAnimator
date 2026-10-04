import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  define: {
    __BUILD_ID__: JSON.stringify(process.env.BUILD_ID ?? new Date().toISOString().slice(0, 16)),
  },
  server: {
    port: 5176,
    strictPort: true,
    // Alcançável pela LAN, para abrir no celular.
    host: true,
    allowedHosts: true,
  },
  test: {
    // Os testes de DOM (parse) pedem jsdom por arquivo; o resto roda em node e prova que não depende de DOM.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
