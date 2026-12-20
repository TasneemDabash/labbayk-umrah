import { chromium, devices, webkit } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

const base = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:4280/labbayk-umrah/'
const output = process.env.LABBAYK_SCREENSHOT_DIR ?? 'reports/screenshots'
await mkdir(output, { recursive: true })
const area = { width: 390, height: 844 }
const styles = { animations: 'disabled', scale: 'css', caret: 'hide' }

async function onboarding(page) {
  await page.goto(base)
  await page.getByRole('button', { name: 'تخطّي المقدمة' }).click()
  await page.locator('.home-hero').waitFor()
}
async function fonts(page) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
}
async function time(engine, label) {
  const browser = await engine.launch()
  const values = []
  try {
    for (let i = 0; i < 5; i++) {
      const context = await browser.newContext({ viewport: area, reducedMotion: 'reduce' })
      const page = await context.newPage()
      await page.goto(base)
      await page.getByRole('button', { name: 'تخطّي المقدمة' }).waitFor()
      const online = await page.evaluate(() => Math.round(performance.now()))
      await page.getByRole('button', { name: 'تخطّي المقدمة' }).click()
      await page.goto(base + '#/offline')
      await page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' }).waitFor({ timeout: 30000 })
      await context.setOffline(true)
      await page.close()
      const offline = await context.newPage()
      await offline.goto(base + '#/tawaf')
      await offline.getByRole('heading', { name: 'الطواف الآن' }).waitFor()
      values.push({ online, offline: await offline.evaluate(() => Math.round(performance.now())) })
      await context.close()
    }
    return { engine: label, version: browser.version(), values }
  } finally { await browser.close() }
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let snapshot
try {
  const mobile = await browser.newContext({ ...devices['iPhone 14'], viewport: area, reducedMotion: 'reduce' })
  const page = await mobile.newPage()
  await page.goto(base)
  await page.getByRole('heading', { name: 'لَبَّيْك يا ربّ' }).waitFor()
  await fonts(page)
  await page.screenshot({ ...styles, path: join(output, '01-welcome.png') })
  await page.getByRole('button', { name: 'تخطّي المقدمة' }).click()
  await page.locator('.home-hero').waitFor()
  await page.goto(base + '#/offline')
  await page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' }).waitFor({ timeout: 30000 })
  const captures = [
    ['', '02-home.png', '.home-hero'],
    ['journey', '03-journey.png', '.journey-map'], ['tawaf', '04-tawaf.png', '.counter-ring'],
    ['sai', '05-sai.png', '.sai-path'], ['prayers?read=h-good', '06-prayers.png', '.dialog[open]'],
    ['quran?surah=1', '07-quran.png', '.quran-text'], ['emergency', '08-emergency.png', '.lost-banner'],
    ['offline', '09-offline.png', '.offline-lead'],
  ]
  for (const [route, filename, selector] of captures) {
    await page.goto(base + '#/' + route)
    await page.locator(selector).first().waitFor()
    await fonts(page)
    await page.screenshot({ ...styles, path: join(output, filename) })
  }
  await page.goto(base + '#/')
  await page.locator('.home-hero').waitFor()
  await fonts(page)
  const before = await page.screenshot(styles)
  await mobile.setOffline(true)
  await page.reload()
  await page.locator('.home-hero').waitFor()
  await page.getByText('الملفات الأساسية جاهزة', { exact: true }).waitFor()
  await fonts(page)
  const after = await page.screenshot(styles)
  snapshot = { identical: before.equals(after), bytesOnline: before.length, bytesOffline: after.length }
  await mobile.close()
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1050 }, reducedMotion: 'reduce' })
  const wide = await desktop.newPage()
  await onboarding(wide)
  await fonts(wide)
  await wide.screenshot({ ...styles, path: join(output, '10-desktop.png') })
  await wide.emulateMedia({ reducedMotion: 'no-preference' })
  await wide.goto(base + '#/simulation')
  try {
    await wide.locator('.scene-container canvas').waitFor({ timeout: 6500 })
    await wide.getByRole('button', { name: 'تدوير', exact: true }).click()
    await wide.screenshot({ ...styles, path: join(output, '11-kaaba-3d.png') })
  } catch {
    await wide.locator('.tawaf-diagram').waitFor()
    await wide.screenshot({ ...styles, path: join(output, '11-kaaba-2d.png') })
  }
  await desktop.close()
} finally { await browser.close() }
const metrics = await Promise.all([time(chromium, 'Chromium'), time(webkit, 'WebKit')])
const release = JSON.parse(await readFile('dist/precache.json', 'utf8'))
let gzip = 0
for (const asset of release.assets) gzip += gzipSync(await readFile(join('dist', asset.path))).length
const entry = release.assets.find(asset => /\/index-.+\.js$/.test(asset.path))
const result = { source: base, release: release.version, bytes: release.bytes, files: release.assets.length, gzip, entry, snapshot, metrics }
await writeFile(join(output, '..', 'measurements.json'), JSON.stringify(result, null, 2) + '\n')
process.stdout.write(JSON.stringify(result, null, 2) + '\n')
