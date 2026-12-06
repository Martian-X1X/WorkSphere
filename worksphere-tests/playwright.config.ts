import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.test' })

export default defineConfig({
  testDir: './specs',
  // Multi-user (presence/typing/realtime) tests share seeded accounts, so
  // running specs serially keeps those sessions from stepping on each other.
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  retries: 1,
  reporter: [['html', { open: 'never' }], ['line']],
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.BASE_URL,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    permissions: ['clipboard-read', 'clipboard-write'],
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
