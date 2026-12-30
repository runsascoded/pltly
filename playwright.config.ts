import { defineConfig, devices } from '@playwright/test'

/** Override to test a second server, e.g. one started with another `PLOTLY_UNDER_TEST`. */
const PORT = Number(process.env.PLTLY_E2E_PORT ?? 5274)

/** Specs CI runs in shards of their own (`.github/workflows/ci.yml`'s matrix), by project */
const PARITY = ['svg-hover-parity', 'svg-interaction-parity']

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
  // (the parity specs take over half the suite's time: projects of their own, so CI shards each apart from the rest)
  projects: [
    ...PARITY.map(name => ({ name, testMatch: new RegExp(`/${name}\\.spec\\.ts$`), use: { ...devices['Desktop Chrome'] } })),
    { name: 'chromium', testIgnore: PARITY.map(name => new RegExp(`/${name}\\.spec\\.ts$`)), use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `pnpm -C demo exec vite --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
