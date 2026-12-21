import { defineConfig, devices } from '@playwright/test'

/** Override to test a second server, e.g. one started with another `PLOTLY_UNDER_TEST`. */
const PORT = Number(process.env.PLTLY_E2E_PORT ?? 5274)

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // not UTC (CI's), so time-zone bugs show everywhere: date axes read a number in `range` as local time
    timezoneId: 'America/New_York',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm -C demo exec vite --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
