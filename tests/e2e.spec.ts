import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)

const route = (page: Page, path: string) => page.goto('#/' + path)
const readCount = (page: Page) => page.locator('.count-completed')
const persisted = (page: Page, field: string[]) => page.evaluate(keys => new Promise<unknown>((resolve, reject) => {
  const open = indexedDB.open('labbayk-companion')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    try {
      const tx = db.transaction('data', 'readonly')
      const query = tx.objectStore('data').get('main')
      query.onsuccess = () => {
        let value = query.result
        for (const key of keys) value = value?.[key]
        db.close()
        resolve(value)
      }
      query.onerror = () => { db.close(); reject(query.error) }
    } catch (error) { db.close(); reject(error) }
  }
}), field)

async function fresh(page: Page) {
  await page.goto('./')
  const skip = page.getByRole('button', { name: 'تخطّي المقدمة' })
  if (await skip.isVisible().catch(() => false)) await skip.click()
  else {
    await Promise.race([skip.waitFor({ state: 'visible' }).catch(() => {}), page.locator('.home-hero').waitFor().catch(() => {})])
    if (await skip.isVisible()) await skip.click()
  }
  await expect(page.locator('.home-hero')).toBeVisible()
}
async function prepare(page: Page) {
  await fresh(page)
  await route(page, 'offline')
  await expect(page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' })).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('التحقّق من محتوى كل الملفات')).toBeVisible()
}
async function block(context: BrowserContext) {
  await context.setOffline(true)
}
async function online(context: BrowserContext) {
  await context.setOffline(false)
}
async function addPrayer(page: Page, title: string, text: string) {
  await route(page, 'prayers')
  await page.getByRole('button', { name: 'إضافة دعاء', exact: true }).click()
  await page.getByLabel('عنوان الدعاء').fill(title)
  await page.getByLabel('نص الدعاء').fill(text)
  await page.getByRole('button', { name: 'احفظي الدعاء' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
async function addPerson(page: Page, name: string) {
  await route(page, 'people')
  await page.getByRole('button', { name: 'إضافة شخص' }).click()
  await page.getByLabel('الاسم', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'احفظي الشخص' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('first visit, cold offline restart and every essential route under a subdirectory', async ({ page, context }) => {
  const errors: string[] = []
  const external: string[] = []
  const monitor = (target: Page) => {
    target.on('pageerror', error => errors.push(error.message))
    target.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    target.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()) })
  }
  monitor(page)
  page.on('request', request => {
    if (!new URL(request.url()).origin.includes(new URL(page.url()).host) && page.url() !== 'about:blank') external.push(request.url())
  })
  await fresh(page)
  await expect(page.getByRole('link', { name: 'الأوفلاين جاهز' })).toBeVisible({ timeout: 30000 })
  const opened = page.url().split('#')[0]
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]') as HTMLLinkElement
    const value = await fetch(link.href).then(r => r.json())
    const registration = await navigator.serviceWorker.getRegistration()
    return { value, scope: registration?.scope, reference: link.href }
  })
  expect(manifest.scope).toBe(opened)
  expect(new URL(manifest.value.start_url, manifest.reference).href).toBe(opened)
  expect(manifest.value.display).toBe('standalone')
  await block(context)
  await page.close()
  const reopened = await context.newPage()
  monitor(reopened)
  await reopened.goto(opened + '#/tawaf')
  await expect(reopened.getByRole('heading', { name: 'الطواف الآن' })).toBeVisible()
  await reopened.reload()
  await expect(reopened.getByRole('heading', { name: 'الطواف الآن' })).toBeVisible()
  const destinations = [
    ['', 'لَبَّيْك يا ربّ'], ['umrahs', 'العمرة الفعلية'], ['journey', 'مناسكي'], ['practice', 'تدرّبي على العمرة'], ['sai', 'السعي الآن'],
    ['simulation', 'الكعبة والمطاف'], ['people', 'أحبّتي'], ['prayers', 'أدعيتي'], ['plan', 'خطة الدعاء'],
    ['quran', 'القرآن الكريم'], ['adhkar', 'الأذكار'], ['madinah', 'المدينة المنورة'],
    ['tasbeeh', 'المسبحة'], ['letters', 'رسالتي إلى الله'], ['more', 'المزيد'],
    ['backup', 'النسخ الاحتياطي'], ['emergency', 'الطوارئ والمساعدة'], ['lost', 'أنا ضعت'],
    ['settings', 'الإعدادات'], ['help', 'دليل استخدام لَبَّيْك'], ['offline', 'جاهزية الأوفلاين'],
  ]
  for (const [path, heading] of destinations) {
    await route(reopened, path)
    await expect(reopened.getByRole('heading', { name: heading, level: 1, exact: true })).toBeVisible()
  }
  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('manual Tawaf and Sa’i counts, debounce, pause, undo and independent practice offline', async ({ page, context }) => {
  await prepare(page)
  await block(context)
  await route(page, 'tawaf')
  const lap = page.getByRole('button', { name: 'أتممتُ الشوط', exact: true })
  await lap.dblclick({ delay: 0 })
  await expect(readCount(page)).toContainText('١ من ٧')
  await page.getByRole('button', { name: 'توقّف مؤقت', exact: true }).click()
  await expect(page.getByRole('button', { name: 'استئناف العدّاد', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'استئناف العدّاد', exact: true }).click()
  await page.getByRole('button', { name: 'تراجع عن آخر شوط', exact: true }).click()
  await expect(readCount(page)).toContainText('٠ من ٧')
  for (let index = 1; index <= 7; index++) {
    await lap.click()
    await expect.poll(() => persisted(page, ['real', 'tawaf', 'count'])).toBe(index)
    if (index < 7) await page.waitForTimeout(670)
  }
  await page.reload()
  await expect(readCount(page)).toContainText('٧ من ٧')
  await route(page, 'sai')
  await expect(readCount(page)).toContainText('٠ من ٧')
  for (let index = 1; index <= 7; index++) {
    await page.getByRole('button', { name: index % 2 === 1 ? 'وصلتُ إلى المروة' : 'وصلتُ إلى الصفا', exact: true }).click()
    await expect.poll(() => persisted(page, ['real', 'sai', 'count'])).toBe(index)
    if (index < 7) await page.waitForTimeout(670)
  }
  await expect(page.getByText('اكتمل السعي عند المروة', { exact: true })).toBeVisible()
  await route(page, 'tawaf?practice=1')
  await expect(page.getByText('عداد تدريب', { exact: true })).toBeVisible()
  await lap.click()
  await expect.poll(() => persisted(page, ['practice', 'tawaf', 'count'])).toBe(1)
  expect(await persisted(page, ['real', 'tawaf', 'count'])).toBe(7)
  expect(await persisted(page, ['real', 'sai', 'count'])).toBe(7)
})

test('offline personal editing, search, people, tasbeeh and Quran navigation survive refresh', async ({ page, context }) => {
  await prepare(page)
  await block(context)
  await addPrayer(page, 'دُعاء الامتحان', 'يا رب يسّر الفهم في الاختبار.')
  await page.getByRole('searchbox').fill('دعاء الامتحان')
  await page.getByRole('button', { name: /دُعاء الامتحان.*يسّر/ }).click()
  await page.getByRole('button', { name: 'تعديل', exact: true }).click()
  await page.getByLabel('نص الدعاء').fill('يا رب زدنا فهمًا في هذا الاختبار.')
  await page.getByRole('button', { name: 'احفظي الدعاء' }).click()
  await expect(page.getByText(/زدنا فهمًا/)).toBeVisible()
  await addPerson(page, 'شخص للتجربة')
  await page.getByRole('button', { name: /شخص للتجربة.*العائلة/ }).click()
  await page.getByRole('button', { name: 'أضيفي دعاءً', exact: true }).click()
  await page.getByLabel('دعاء جديد').fill('يا رب آته الخير.')
  await page.getByRole('button', { name: 'احفظي الدعاء' }).click()
  await expect(page.getByText('يا رب آته الخير.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('شخص للتجربة', { exact: true })).toBeVisible()
  await route(page, 'tasbeeh')
  await page.getByRole('button', { name: 'أضيفي تسبيحة' }).evaluate(button => {
    for (let index = 0; index < 31; index++) (button as HTMLButtonElement).click()
  })
  await expect.poll(() => persisted(page, ['dhikr', '0', 'count'])).toBe(31)
  await route(page, 'quran')
  await expect(page.locator('.surah-link')).toHaveCount(114)
  await page.getByRole('button', { name: /الفاتحة/ }).click()
  await page.getByRole('button', { name: 'علامة الآية ١', exact: true }).click()
  await expect.poll(() => persisted(page, ['quran', 'bookmarks'])).toEqual(['1:1'])
  await page.reload()
  await page.getByRole('button', { name: 'العلامات', exact: true }).click()
  await expect(page.locator('.verse-hit')).toHaveCount(1)
  await page.getByRole('searchbox').fill('اياك نعبد')
  await expect(page.locator('.verse-hit').first()).toContainText('الفاتحة')
  expect((await persisted(page, ['prayers', '0', 'text'])) as string).toContain('زدنا فهمًا')
})

test('private letters and backups are protected, validated, restored and excluded from ordinary search', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }))
  await prepare(page)
  await block(context)
  await route(page, 'letters')
  await page.getByRole('button', { name: 'رسالة جديدة' }).click()
  await page.getByLabel('عنوان الرسالة').fill('رسالة تجربة سرّيّة')
  await page.getByLabel('نص الرسالة').fill('محتوى تجريبي خاص للاختبار')
  await expect.poll(() => persisted(page, ['letters', '0', 'text'])).toBe('محتوى تجريبي خاص للاختبار')
  await page.getByRole('button', { name: 'أغلقي الرسالة' }).click()
  await page.getByRole('button', { name: 'إعداد قفل الخصوصية' }).click()
  const phrase = 'a long private test passphrase'
  await page.getByLabel('عبارة المرور', { exact: true }).fill(phrase)
  await page.getByRole('switch', { name: 'رح أحفظ عبارة المرور في مكان آمن' }).check()
  await page.getByRole('button', { name: 'تفعيل التشفير' }).click()
  await expect(page.getByRole('button', { name: 'إغلاق القفل', exact: true })).toBeVisible()
  expect(await persisted(page, ['letters'])).toEqual([])
  expect(await persisted(page, ['sealed', 'ciphertext'])).not.toContain('محتوى تجريبي')
  await page.getByRole('button', { name: 'إغلاق القفل', exact: true }).click()
  await expect(page.getByText('رسالة تجربة سرّيّة')).toHaveCount(0)
  await page.getByLabel('عبارة المرور', { exact: true }).fill('a deliberately wrong password')
  await page.getByRole('button', { name: 'فتح القفل' }).click()
  await expect(page.getByText(/عبارة المرور غير صحيحة/)).toBeVisible()
  await page.getByLabel('عبارة المرور', { exact: true }).fill(phrase)
  await page.getByRole('button', { name: 'فتح القفل' }).click()
  await expect(page.getByText('رسالة تجربة سرّيّة', { exact: true })).toBeVisible()

  await route(page, 'prayers')
  await page.getByRole('button', { name: 'إضافة دعاء', exact: true }).click()
  await page.getByLabel('عنوان الدعاء').fill('سر الدعاء التجريبي')
  await page.getByLabel('نص الدعاء').fill('يا رب تقبّل دعوتي التجريبية.')
  await page.getByRole('switch', { name: 'دعاء خاص ومشفّر' }).check()
  await page.getByRole('button', { name: 'احفظي الدعاء' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('searchbox').fill('سر الدعاء التجريبي')
  await expect(page.getByText('سر الدعاء التجريبي', { exact: true })).toHaveCount(0)

  await route(page, 'backup')
  await page.getByRole('switch', { name: 'تضمين الرسائل والمحتوى الخاص' }).check()
  await page.getByLabel('عبارة مرور ملف النسخة').fill(phrase)
  await page.getByRole('button', { name: 'جهّزي النسخة' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'احفظي النسخة في الملفات' }).click(),
  ])
  const bytes = await readFile(await download.path())
  expect(bytes.toString()).toContain('AES-GCM')
  expect(bytes.toString()).not.toContain('محتوى تجريبي')
  const picker = page.getByLabel('اختاري ملف JSON')
  await picker.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{broken') })
  await expect(page.getByText(/الملف تالف/)).toBeVisible()
  await picker.setInputFiles({ name: 'restore.json', mimeType: 'application/json', buffer: bytes })
  await page.getByLabel('عبارة مرور الاستعادة').fill(phrase)
  await page.getByRole('button', { name: 'تحقّقي من الملف' }).click()
  await expect(page.getByText('الملف صالح للاستعادة', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'ادمجي البيانات' }).click()
  await expect(page.getByText('تمّت استعادة البيانات على جهازكِ.', { exact: true })).toBeVisible()

  const clean = await context.newPage()
  await clean.goto(page.url())
  await expect(clean.getByRole('heading', { name: 'النسخ الاحتياطي' })).toBeVisible()
  expect(await persisted(clean, ['letters'])).toEqual([])
})

test('emergency disclosure, local photo, QR and readable booklet exports offline', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }))
  await prepare(page)
  await block(context)
  await route(page, 'emergency')
  await page.getByRole('button', { name: 'تعديل البيانات', exact: true }).click()
  await page.getByLabel('اسم الفندق بالعربي', { exact: true }).fill('فندق مثال تجريبي')
  await page.getByLabel('عنوان الفندق', { exact: true }).fill('شارع المثال، مكة')
  await page.getByLabel('رقم الغرفة', { exact: true }).fill('123')
  await page.getByLabel('صورة الفندق', { exact: true }).setInputFiles('public/icons/icon-192.png')
  await expect(page.getByRole('img', { name: 'صورة الفندق' })).toBeVisible()
  for (const name of ['اسم الفندق بالعربي', 'عنوان الفندق', 'صورة الفندق']) await page.getByRole('switch', { name, exact: true }).check()
  await page.getByRole('button', { name: 'احفظي بيانات الطوارئ' }).click()
  await page.getByRole('link', { name: 'أنا ضعت', exact: true }).click()
  await expect(page.getByText('شارع المثال، مكة', { exact: true })).toBeVisible()
  await expect(page.getByText('123', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'صورة الفندق' })).toBeVisible()
  await page.getByText('إنشاء رمز QR اختياري').click()
  await page.getByRole('switch', { name: 'عنوان الفندق', exact: true }).check()
  await page.getByRole('button', { name: 'إنشاء الرمز', exact: true }).click()
  await expect(page.getByRole('img', { name: /رمز QR/ })).toBeVisible()
  await page.getByRole('button', { name: 'جهّزي صورة البطاقة' }).click()
  const [image] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'احفظي الصورة في الصور أو الملفات' }).click()])
  expect((await readFile(await image.path())).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  await route(page, 'backup')
  await page.getByRole('switch', { name: 'عنوان الفندق', exact: true }).check()
  await page.getByRole('button', { name: 'جهّزي الكتيّب' }).click()
  const [booklet] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'احفظي الكتيّب في الملفات' }).click()])
  const printable = await readFile(await booklet.path(), 'utf8')
  expect(printable).toContain('dir="rtl"')
  expect(printable).toContain('font/woff2;base64')
  expect(printable).toContain('شارع المثال، مكة')
  expect(printable).not.toContain('رقم الغرفة')
  const reader = await context.newPage()
  await reader.setContent(printable)
  await expect(reader.getByRole('heading', { name: 'كتيّب لَبَّيْك' })).toBeVisible()
  await expect(reader.getByText('شارع المثال، مكة', { exact: false })).toBeVisible()
})

test('readiness detects missing or corrupted responses, reports failed repair and retries the affected asset', async ({ page, context }) => {
  await prepare(page)
  await page.evaluate(async () => {
    const name = (await caches.keys()).find(key => key.includes(':assets:'))!
    const cache = await caches.open(name)
    const target = new URL('data/tanzil-uthmani.txt', location.href).href
    await cache.put(target, new Response('invalid body', { status: 200 }))
  })
  await page.getByRole('button', { name: 'افحصي جاهزية الأوفلاين' }).click()
  await expect(page.getByText('توجد ملفات ناقصة. استخدمي زر التجهيز لإصلاحها عند الاتصال.', { exact: true })).toBeVisible()
  await block(context)
  await page.getByRole('button', { name: 'تجهيز التطبيق للعمل بدون إنترنت' }).click()
  await expect(page.getByText(/انقطع تحميل الملفات/)).toBeVisible()
  await online(context)
  await page.getByRole('button', { name: 'تجهيز التطبيق للعمل بدون إنترنت' }).click()
  await expect(page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' })).toBeVisible()
})

test('missing entry bundle gives an offline recovery screen and repairs on reconnect', async ({ page, context }) => {
  await prepare(page)
  await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find(key => key.includes(':assets:'))!)
    const entries = (await cache.keys()).filter(request => {
      const name = new URL(request.url).pathname.split('/').at(-1) ?? ''
      return name.startsWith('index-') && name.endsWith('.js')
    })
    if (entries.length !== 1) throw new Error('Expected one entry module in service-worker cache')
    await cache.delete(entries[0])
  })
  await block(context)
  const response = await page.reload()
  expect(response?.status()).toBe(503)
  await expect(page.getByRole('heading', { name: 'تعذّر فتح لَبَّيْك' })).toBeVisible()
  await online(context)
  await page.getByRole('link', { name: 'إعادة المحاولة' }).click()
  await expect(page.locator('.home-hero')).toBeVisible()
})

test('small and large mobile viewports, landscape, 200% Arabic type, themes and WCAG scan', async ({ page }) => {
  await prepare(page)
  const screen = [[320, 568], [375, 667], [390, 844], [393, 852], [414, 896], [430, 932], [440, 956], [852, 393]]
  for (const [width, height] of screen) {
    await page.setViewportSize({ width, height })
    await route(page, '')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    expect(dimensions[0], width + '×' + height).toBeLessThanOrEqual(dimensions[1] + 1)
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await route(page, 'settings')
  await page.getByRole('button', { name: 'ليلي', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
  await page.getByLabel(/حجم الخط/).evaluate(node => {
    const input = node as HTMLInputElement
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '200')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect(page.locator('html')).toHaveCSS('font-size', '32px')
  const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, visual: visualViewport?.width }))
  expect(dimensions.scroll).toBeLessThanOrEqual(321)
  expect(dimensions.visual).toBeGreaterThan(318)
  await page.getByRole('button', { name: 'وضع الحرم', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'haram')
  await route(page, 'sai')
  await expect(page.getByRole('button', { name: 'وصلتُ إلى المروة', exact: true })).toBeVisible()
  await page.evaluate(await readFile(require.resolve('axe-core/axe.min.js'), 'utf8'))
  const violations = await page.evaluate(async () => {
    const browser = window as unknown as {
      axe: { run: (options: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> }
    }
    const result = await browser.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })
    return result.violations.map(({ id, nodes }) => ({ id, selectors: nodes.map(node => node.target) }))
  })
  expect(violations).toEqual([])
})

test('two tabs updating the same counter cannot double count it', async ({ page, context }) => {
  await prepare(page)
  const peer = await context.newPage()
  await Promise.all([route(page, 'tawaf'), peer.goto(page.url().split('#')[0] + '#/tawaf')])
  const buttons = [page, peer].map(tab => tab.getByRole('button', { name: 'أتممتُ الشوط', exact: true }))
  await Promise.all(buttons.map(button => expect(button).toBeEnabled()))
  const sameInstant = Date.now()
  await Promise.all([page, peer].map(tab => tab.evaluate(instant => { Date.now = () => instant }, sameInstant)))
  await Promise.all(buttons.map(button => button.evaluate(node => (node as HTMLButtonElement).click())))
  await expect.poll(() => persisted(page, ['real', 'tawaf', 'count'])).toBe(1)
  await expect(readCount(peer)).toContainText('١ من ٧')
  expect(await persisted(peer, ['real', 'tawaf', 'count'])).toBe(1)
})

test('six real Umrahs keep separate stages and counters offline', async ({ page, context }) => {
  await prepare(page)
  await block(context)
  await route(page, 'tawaf')
  await page.getByRole('button', { name: 'أتممتُ الشوط', exact: true }).click()
  await expect(readCount(page)).toContainText('١ من ٧')

  await route(page, '')
  await page.getByRole('link', { name: 'العمرة الفعلية', exact: true }).click()
  await page.getByRole('link', { name: 'استوردي قائمة عمراتي' }).click()
  const sample = {
    kind: 'labbayk-profile', version: 1, createdAt: new Date().toISOString(), people: [], prayers: [],
    umrahs: Array.from({ length: 5 }, (_, i) => ({ id: 'sample-' + i, name: 'قريب تجريبي ' + (i + 1) })),
  }
  await page.getByLabel('اختاري ملف JSON').setInputFiles({
    name: 'example.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sample)),
  })
  await page.getByRole('button', { name: 'ادمجي البيانات' }).click()
  await expect(page.getByText('٠ من ٦ مكتملة')).toBeVisible()
  await expect(page.getByRole('region', { name: 'عمراتي' }).getByRole('button')).toHaveCount(6)

  await page.getByRole('button', { name: /^عن قريب تجريبي 1/ }).click()
  await page.getByRole('button', { name: 'تهيّأتُ للإحرام' }).click()
  await expect(page.getByRole('progressbar', { name: 'تقدّم مسار العمرة' })).toHaveAttribute('aria-valuenow', '1')
  await page.getByRole('button', { name: 'الطواف حول الكعبة' }).click()
  await page.getByRole('link', { name: 'افتحي عدّاد الطواف' }).click()
  await expect(page.getByText('العمرة عن قريب تجريبي 1', { exact: true })).toBeVisible()
  await expect(readCount(page)).toContainText('٠ من ٧')
  await page.getByRole('button', { name: 'أتممتُ الشوط', exact: true }).click()
  await expect(readCount(page)).toContainText('١ من ٧')
  await page.getByRole('link', { name: 'عداد السعي' }).click()
  await expect(readCount(page)).toContainText('٠ من ٧')
  await page.getByRole('button', { name: 'وصلتُ إلى المروة' }).click()
  await expect(readCount(page)).toContainText('١ من ٧')
  await page.reload()
  await expect(readCount(page)).toContainText('١ من ٧')
  await page.getByRole('button', { name: 'المناسك', exact: true }).click()
  await expect(page.getByRole('progressbar', { name: 'تقدّم مسار العمرة' })).toHaveAttribute('aria-valuenow', '1')
  for (const label of ['أحرمتُ من الميقات', 'راجعتُ محظورات الإحرام', 'وصلتُ إلى المطاف', 'أتممتُ سبعة أشواط',
    'جاهزة للسعي', 'أتممتُ سبعة أشواط', 'أتممتُ العمرة']) {
    await page.getByRole('button', { name: label, exact: true }).click()
    if (label === 'أتممتُ سبعة أشواط') {
      await page.getByRole('dialog').getByRole('button', { name: 'أتممتُ السبعة' }).click()
    }
  }

  await page.getByRole('link', { name: 'عمراتي', exact: true }).click()
  await expect(page.getByText('١ من ٦ مكتملة')).toBeVisible()
  await page.getByRole('button', { name: /^عن قريب تجريبي 2/ }).click()
  await expect(page.getByRole('progressbar', { name: 'تقدّم مسار العمرة' })).toHaveAttribute('aria-valuenow', '0')
  await page.getByRole('link', { name: 'عمراتي', exact: true }).click()
  await page.getByRole('button', { name: /^عن حالي/ }).click()
  await expect(page.getByText('العمرة عن حالي', { exact: true })).toBeVisible()
  await expect(readCount(page)).toContainText('١ من ٧')

  expect(await persisted(page, ['umrahs', 'entries', '0', 'session', 'tawaf', 'count'])).toBe(1)
  expect(await persisted(page, ['umrahs', 'entries', '0', 'session', 'sai', 'count'])).toBe(1)
  expect(await persisted(page, ['practice', 'tawaf', 'count'])).toBe(0)
})

test('the empty People list imports names and prayers locally and clears filters', async ({ page, context }) => {
  await prepare(page)
  await block(context)
  await route(page, 'people')
  await page.getByRole('link', { name: 'استوردي قائمة أحبّتي' }).click()
  await expect(page.getByRole('heading', { name: 'استيراد أحبّتي' })).toBeVisible()
  await page.getByLabel('اختاري ملف JSON').setInputFiles('examples/personal-import.example.json')
  await expect(page.getByText('بطاقات أحبّتي في الملف: ١')).toBeVisible()
  await page.getByRole('button', { name: 'ادمجي البيانات' }).click()
  await expect(page).toHaveURL(/#\/people$/)
  const person = page.getByRole('button', { name: /^شخص تجريبي/ })
  await expect(person).toBeVisible()
  await page.reload()
  await expect(person).toBeVisible()
  await page.getByRole('button', { name: 'المفضّلون' }).click()
  await page.getByRole('searchbox', { name: 'ابحثي عن شخص' }).fill('بحث تجريبي')
  await expect(person).toHaveCount(0)
  await page.getByRole('button', { name: 'اعرضي كل الأسماء' }).click()
  await person.click()
  await expect(page.getByRole('dialog').getByText('يا رب يسّر لي ولأحبّتي الخير.')).toBeVisible()
})

test('People sorts by name or last visit and prefills a new card offline', async ({ page, context }) => {
  await prepare(page)
  await block(context)
  await route(page, 'people')
  await page.getByRole('link', { name: 'استوردي قائمة أحبّتي' }).click()
  const sample = {
    kind: 'labbayk-profile', version: 1, createdAt: new Date().toISOString(), prayers: [],
    people: ['هدى', 'أمينة', 'بلال'].map((name, i) => ({
      id: 'sample-' + i, name, nickname: '', relationship: '', gender: 'neutral', category: 'أخرى',
      prayers: [], notes: '', favorite: false, tracked: [],
    })),
    newPersonPrayers: { general: 'يا رب ارزق السعادة وراحة البال.', deceased: 'يا رب ارحم هذه الروح.' },
  }
  await page.getByLabel('اختاري ملف JSON').setInputFiles({
    name: 'example.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sample)),
  })
  await page.getByRole('button', { name: 'ادمجي البيانات' }).click()
  const sort = page.getByLabel('ترتيب الأسماء')
  const cards = page.locator('.person-entry strong')
  await expect(cards).toHaveText(['هدى', 'أمينة', 'بلال'])
  await sort.selectOption('name')
  await expect(cards).toHaveText(['أمينة', 'بلال', 'هدى'])
  const dialog = page.getByRole('dialog')
  const close = dialog.getByRole('button', { name: 'إغلاق' })
  for (const name of ['بلال', 'هدى', 'أمينة']) {
    await page.locator('.person-open').filter({ hasText: name }).click()
    await close.click()
  }
  await sort.selectOption('recent')
  await expect(cards).toHaveText(['أمينة', 'هدى', 'بلال'])
  await sort.selectOption('oldest')
  await expect(cards).toHaveText(['بلال', 'هدى', 'أمينة'])
  await page.locator('.person-open').filter({ hasText: 'بلال' }).click()
  const next = dialog.getByRole('button', { name: 'الشخص التالي' })
  await next.click()
  await expect(dialog).toHaveAccessibleName('هدى')
  await next.click()
  await expect(dialog).toHaveAccessibleName('أمينة')
  await close.click()
  await page.reload()
  await expect(sort).toHaveValue('oldest')
  await expect(cards).toHaveText(['بلال', 'هدى', 'أمينة'])

  await page.getByRole('button', { name: 'إضافة شخص' }).click()
  const prayer = dialog.getByLabel('الدعاء ١')
  await expect(prayer).toHaveValue(sample.newPersonPrayers.general)
  await dialog.getByLabel('التصنيف').selectOption('المتوفون')
  await expect(prayer).toHaveValue(sample.newPersonPrayers.deceased)
  await dialog.getByLabel('الاسم', { exact: true }).fill('شخص جديد')
  await dialog.getByRole('button', { name: 'احفظي الشخص' }).click()
  await page.locator('.person-open').filter({ hasText: 'شخص جديد' }).click()
  await expect(dialog.getByText(sample.newPersonPrayers.deceased)).toBeVisible()
})

test('reduced-motion route steps and offline run manually confirmed in simulated standalone mode', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true }))
  await prepare(page)
  await route(page, 'simulation')
  await expect(page.getByRole('img', { name: /مخطط يبيّن/ })).toBeVisible()
  const marker = page.locator('.tawaf-diagram .route-marker')
  const first = await marker.getAttribute('cy')
  const advance = page.getByRole('button', { name: 'حرّكي المسار' })
  await advance.click()
  await expect(page.getByText('سيري والكعبة عن يساركِ', { exact: true })).toBeVisible()
  await expect(marker).not.toHaveAttribute('cy', first!)
  await advance.click()
  await expect(page.getByText('كوني خارج الحِجر', { exact: true })).toBeVisible()
  await advance.click()
  await expect(page.getByText('مرّي بالركن اليماني', { exact: true })).toBeVisible()
  await advance.click()
  await expect(page.getByText('ارجعي للمحاذاة لإكمال الشوط', { exact: true })).toBeVisible()
  expect(Number(await marker.getAttribute('cy'))).toBeCloseTo(Number(first))
  await advance.click()
  await expect(page.getByText('سيري والكعبة عن يساركِ', { exact: true })).toBeVisible()
  await route(page, 'offline')
  await expect(page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' })).toBeVisible()
  await page.getByRole('button', { name: 'احفظي دعاء الاختبار' }).click()
  await page.getByRole('button', { name: 'سجّلي شوط الاختبار' }).click()
  await expect(page.getByText(/شوط تجريبي محفوظ/)).toBeVisible()
  await block(context)
  await page.reload()
  await expect(page.getByText('انقرأت بيانات التجربة من تشغيل جديد.')).toBeVisible()
  await page.getByRole('switch', { name: /شفت الدعاء والشوط/ }).check()
  await page.getByRole('switch', { name: /شغّلت وضع الطيران/ }).check()
  await page.getByRole('button', { name: 'سجّلي نتيجة وضع الطيران' }).click()
  await expect.poll(() => persisted(page, ['offlineDate'])).toMatch(/T/)
  expect(await persisted(page, ['real', 'tawaf', 'count'])).toBe(0)
})
