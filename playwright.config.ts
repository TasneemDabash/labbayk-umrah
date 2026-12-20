import { defineConfig, devices } from '@playwright/test'

const localUrl = 'http://127.0.0.1:4280/labbayk-umrah/'
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? localUrl
const chromium = { ...devices['iPhone 14'], defaultBrowserType: 'chromium' as const }

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 75000,
  expect: { timeout: 10000 },
  fullyParallel: true,
  workers: 2,
  reporter: [['list'], ['json', { outputFile: 'test-results/summary.json' }]],
  use: { baseURL, trace: 'retain-on-failure', reducedMotion: 'reduce' },
  projects: [
    { name: 'chromium', use: { ...chromium, browserName: 'chromium', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } },
    { name: 'webkit', use: { ...devices['iPhone 14'], browserName: 'webkit' } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    command: 'node scripts/serve.mjs',
    url: localUrl,
    reuseExistingServer: !process.env.CI,
  },
})
