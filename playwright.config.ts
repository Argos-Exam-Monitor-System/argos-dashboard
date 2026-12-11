import { randomUUID } from 'node:crypto'
import { defineConfig } from '@playwright/test'
import { dashboardOrigin } from './e2e/environment.ts'

process.env.ARGOS_E2E_RUN ??= randomUUID()

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'e2e-results',
  reporter: process.argv.includes('--list') ? 'list' : './e2e/reporter.ts',
  globalSetup: './e2e/keycloak.ts',
  workers: 1,
  retries: 0,
  // A jornada inclui OIDC e dois ciclos de geração de até 6 s cada.
  timeout: 60_000,
  expect: { timeout: 12_000 },
  use: {
    browserName: 'chromium',
    baseURL: dashboardOrigin,
    viewport: { width: 1440, height: 900 },
    actionTimeout: 12_000,
    navigationTimeout: 15_000,
    serviceWorkers: 'block',
    trace: 'off',
    screenshot: 'off',
  },
  webServer: {
    command: 'node e2e/preview.mjs',
    url: dashboardOrigin,
    reuseExistingServer: false,
    timeout: 60_000,
    stderr: 'pipe',
  },
})
