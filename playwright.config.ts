import { defineConfig, devices } from '@playwright/test'

// Roda dentro da imagem do Playwright, na rede do compose: BASE_URL aponta para o
// serviço (dev ou prod). Os três motores desde já, porque a 1.13 precisa deles.
export default defineConfig({
  testDir: 'e2e',
  outputDir: '/tmp/pw-results',
  reporter: 'list',
  use: { baseURL: process.env.BASE_URL ?? 'http://frontend:5176' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
})
