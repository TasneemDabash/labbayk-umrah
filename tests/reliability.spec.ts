import { test, expect, chromium, webkit, type Page, type BrowserContext } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'

const base = '/test-labbayk/'
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

async function fixture() {
  const dist = resolve('dist')
  const original = await readFile(join(dist, 'precache.json'), 'utf8')
  const oldRelease = JSON.parse(original) as { version: string }
  const revision = oldRelease.version[0] === '0' ? '1' + oldRelease.version.slice(1) : '0' + oldRelease.version.slice(1)
  let secondRelease = false
  let online = true
  let missing = false
  const server = createServer(async (request, response) => {
    if (!online) { request.socket.destroy(); return }
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith(base)) { response.writeHead(404).end(); return }
    const path = url.pathname.slice(base.length) || 'index.html'
    const local = resolve(dist, path)
    if (!local.startsWith(dist + sep)) { response.writeHead(404).end(); return }
    if (missing && path === 'data/tanzil-uthmani.txt') { response.writeHead(503).end(); return }
    try {
      let data: string | Buffer = await readFile(local)
      if (secondRelease && ['sw.js', 'precache.json'].includes(path)) {
        data = data.toString().replaceAll(oldRelease.version, revision)
      }
      response.writeHead(200, { 'Content-Type': mime[extname(local)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
      response.end(data)
    } catch { response.writeHead(404).end() }
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  return {
    url: 'http://127.0.0.1:' + port + base,
    transport(value: boolean) { online = value },
    assetMissing(value: boolean) { missing = value },
    nextRelease() { secondRelease = true },
    release: revision,
    close: () => stop(server),
  }
}

async function stop(server: Server) {
  server.closeAllConnections()
  await new Promise<void>(resolve => server.close(() => resolve()))
}

async function welcome(page: Page, url: string) {
  await page.goto(url)
  await page.getByRole('button', { name: 'تخطّي المقدمة' }).click()
  await expect(page.locator('.home-hero')).toBeVisible()
}
async function ready(page: Page) {
  await page.evaluate(() => { location.hash = '#/offline' })
  await expect(page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' })).toBeVisible({ timeout: 30000 })
}
async function forcibleFailure(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    const url = new URL('./precache.json', location.href)
    url.searchParams.set('probe', crypto.randomUUID())
    return fetch(url, { cache: 'no-store' }).then(() => false, () => true)
  })).toBe(true)
}

test('cold persistent-browser restart with the origin transport disconnected', async ({ browserName }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), 'Uses a controlled local fault fixture')
  const server = await fixture()
  const directory = await mkdtemp(join(tmpdir(), 'labbayk-browser-'))
  const engine = browserName === 'webkit' ? webkit : chromium
  let context: BrowserContext | undefined
  try {
    context = await engine.launchPersistentContext(directory, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const initial = context.pages()[0] ?? await context.newPage()
    await welcome(initial, server.url)
    await ready(initial)
    await initial.goto(server.url + '#/tawaf?practice=1')
    await initial.getByRole('button', { name: 'أتممتُ الشوط', exact: true }).click()
    await expect(initial.locator('.count-completed')).toContainText('١ من ٧')
    await context.close()
    context = undefined
    server.transport(false)
    context = await engine.launchPersistentContext(directory, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    const page = context.pages()[0] ?? await context.newPage()
    await page.goto(server.url + '#/tawaf?practice=1')
    await expect(page.locator('.count-completed')).toContainText('١ من ٧')
    await forcibleFailure(page)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'الطواف الآن' })).toBeVisible()
    await page.goto(server.url + '#/quran')
    await expect(page.locator('.surah-link')).toHaveCount(114)
  } finally {
    await context?.close()
    await server.close()
    await rm(directory, { recursive: true })
  }
})

test('incomplete installation and failed update recover, and active counters veto reload', async ({ page, context }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL), 'Uses a controlled local fault fixture')
  const server = await fixture()
  try {
    server.assetMissing(true)
    await welcome(page, server.url)
    await page.goto(server.url + '#/offline')
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller === null)).toBe(true)
    await expect(page.getByText(/انقطع تحميل الملفات/)).toBeVisible({ timeout: 25000 })
    server.assetMissing(false)
    await page.getByRole('button', { name: 'تجهيز التطبيق للعمل بدون إنترنت' }).click()
    await ready(page)
    await page.goto(server.url + '#/tawaf')
    await page.getByRole('button', { name: 'أتممتُ الشوط', exact: true }).click()
    await expect(page.locator('.count-completed')).toContainText('١ من ٧')
    await page.goto(server.url + '#/offline')
    server.nextRelease()
    server.assetMissing(true)
    await page.getByRole('button', { name: 'افحصي التحديثات' }).click()
    await expect(page.getByText(/انقطع تحميل الملفات/)).toBeVisible({ timeout: 25000 })
    const old = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      return { active: !!registration?.active, waiting: !!registration?.waiting }
    })
    expect(old).toEqual({ active: true, waiting: false })
    server.transport(false)
    await forcibleFailure(page)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' })).toBeVisible()
    server.transport(true)
    server.assetMissing(false)
    await page.getByRole('button', { name: 'افحصي التحديثات' }).click()
    const apply = page.getByRole('button', { name: 'طبّقي التحديث وأعيدي الفتح' })
    await expect(apply).toBeVisible({ timeout: 25000 })
    const peer = await context.newPage()
    await peer.goto(server.url + '#/tawaf')
    await expect(peer.locator('.count-completed')).toContainText('١ من ٧')
    await apply.click()
    await expect(page.getByText(/أغلقي عدادات الطواف والسعي/)).toBeVisible()
    await peer.close()
    await Promise.all([page.waitForEvent('load'), apply.click()])
    await ready(page)
    await expect.poll(() => page.evaluate(async version => {
      const cache = (await caches.keys()).find(name => name.endsWith(version))
      const controlled = Boolean(navigator.serviceWorker.controller)
      return Boolean(cache && controlled && (await navigator.serviceWorker.getRegistration())?.waiting === null)
    }, server.release).catch(() => false)).toBe(true)
    await page.goto(server.url + '#/tawaf')
    await expect(page.locator('.count-completed')).toContainText('١ من ٧')
  } finally { await server.close() }
})

test('hold confirmation, quota error and storage recovery', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if ((window as unknown as { testQuota?: boolean }).testQuota && key === 'main') {
        throw new DOMException('Storage full in test', 'QuotaExceededError')
      }
      return original.call(this, value, key)
    }
  })
  await welcome(page, baseURL!)
  await page.goto(baseURL! + '#/plan')
  const confirmation = page.getByRole('switch', { name: /تأكيد الشوط بالضغط المطوّل/ })
  await confirmation.click()
  await expect(confirmation).toBeChecked()
  await page.goto(baseURL! + '#/tawaf')
  const button = page.getByRole('button', { name: 'أتممتُ الشوط', exact: true })
  await button.click()
  await expect(page.locator('.count-completed')).toContainText('٠ من ٧')
  async function hold() {
    await button.scrollIntoViewIfNeeded()
    const box = (await button.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(730)
    await page.mouse.up()
  }
  await hold()
  await expect(page.locator('.count-completed')).toContainText('١ من ٧')
  await page.evaluate(() => { (window as unknown as { testQuota: boolean }).testQuota = true })
  await hold()
  await expect(page.getByRole('alert')).toContainText('المساحة غير كافية')
  await expect(page.locator('.count-completed')).toContainText('١ من ٧')
  await page.evaluate(() => { (window as unknown as { testQuota: boolean }).testQuota = false })
  await hold()
  await expect(page.locator('.count-completed')).toContainText('٢ من ٧')
})

function testWave() {
  const rate = 8000
  const length = rate * 2 * 3
  const file = Buffer.alloc(44 + length)
  file.write('RIFF', 0)
  file.writeUInt32LE(36 + length, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(length, 40)
  return file
}

test('optional local audio validates, plays and seeks offline independently of Quran text', async ({ page, context, baseURL }) => {
  await welcome(page, baseURL!)
  await ready(page)
  await context.setOffline(true)
  await page.goto(baseURL! + '#/quran?surah=1')
  await page.getByText(/التلاوة الصوتية/).click()
  await expect(page.getByText('التلاوة غير محفوظة لهذه السورة.')).toBeVisible()
  const picker = page.getByLabel('استوردي تلاوة لهذه السورة')
  await picker.setInputFiles({ name: 'bad.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('invalid sample') })
  await expect(page.getByText(/تعذّر فتح التلاوة/)).toBeVisible()
  await picker.setInputFiles({ name: 'test-silence.wav', mimeType: 'audio/wav', buffer: testWave() })
  const audio = page.locator('audio')
  await expect(audio).toBeVisible()
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.duration)).toBeCloseTo(3, 1)
  await audio.evaluate(async (node: HTMLAudioElement) => {
    node.muted = true
    await node.play()
    node.currentTime = 1.25
  })
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentTime)).toBeGreaterThan(1.05)
  await page.getByRole('switch', { name: 'تكرار التلاوة' }).check()
  expect(await audio.evaluate((node: HTMLAudioElement) => node.loop)).toBe(true)
  await page.getByRole('button', { name: 'احذفي التلاوة', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'احذفي التلاوة' }).click()
  await expect(audio).toHaveCount(0)
  await expect(page.locator('.verse-item')).toHaveCount(7)
})

test('WebGL failure yields the schematic and text guide with controls', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      if (type.startsWith('webgl')) return null
      return Reflect.apply(original, this, [type, options])
    } as typeof original
  })
  await welcome(page, baseURL!)
  await ready(page)
  await page.context().setOffline(true)
  await page.goto(baseURL! + '#/simulation')
  await expect(page.getByText('العرض ثنائي الأبعاد متاح على هذا الجهاز.')).toBeVisible()
  await page.getByRole('button', { name: 'حِجْر إسماعيل', exact: true }).click()
  await expect(page.getByText(/الطواف يكون من خارج الحِجر/)).toBeVisible()
  const marker = page.locator('.tawaf-diagram .route-marker')
  const first = await marker.getAttribute('cy')
  await page.getByRole('button', { name: 'حرّكي المسار' }).click()
  await expect.poll(() => marker.getAttribute('cy')).not.toBe(first)
  await page.getByRole('button', { name: 'إيقاف المسار' }).click()
  const paused = await marker.getAttribute('cy')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await marker.getAttribute('cy')).toBe(paused)
})
