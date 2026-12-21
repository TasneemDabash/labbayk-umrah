import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const editions: { id: string; path: string }[] = JSON.parse(readFileSync(new URL('../src/profiles/edition.json', import.meta.url), 'utf8'))
const emptyPeople = 'قائمة أحبّتي على هالجهاز فاضية'

async function prepareEdition(page: Page, site: string, id: string) {
  await page.goto(site + '#/offline')
  await expect(page.getByRole('heading', { name: 'الملفات الأساسية جاهزة' })).toBeVisible({ timeout: 30000 })
  await expect(page.locator('html')).toHaveAttribute('data-edition', id)
  const installed = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!
    const manifest = await fetch(link.href).then(response => response.json())
    return {
      id: new URL(manifest.id, link.href).href,
      start: new URL(manifest.start_url, link.href).href,
      scope: (await navigator.serviceWorker.getRegistration())?.scope,
      controller: navigator.serviceWorker.controller?.scriptURL,
      mode: manifest.display,
    }
  })
  expect(installed).toEqual({
    id: site + '?edition=' + id, start: site, scope: site, controller: site + 'sw.js', mode: 'standalone',
  })
}

const targetedProfile = {
  name: 'example.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({
    kind: 'labbayk-profile', version: 1, createdAt: '2026-12-21T00:00:00.000Z', edition: 'companion',
    prayers: [], people: [{
      id: 'example-owner-person', name: 'شخص تجريبي', nickname: '', relationship: '', category: 'أخرى', gender: 'neutral',
      prayers: [], notes: '', favorite: false, tracked: [],
    }],
  })),
}

test('each edition reopens offline with its own people and the shared prayer picker', async ({ page, context, baseURL }, testInfo) => {
  testInfo.setTimeout(105000)
  const home = new URL('./', baseURL!).href
  const [owner, ...others] = editions
  await prepareEdition(page, home, owner.id)
  const copies = await Promise.all(others.map(async edition => {
    const sister = await context.newPage()
    const site = new URL(edition.path + '/', home).href
    await prepareEdition(sister, site, edition.id)
    return { edition, page: sister, site }
  }))
  await context.setOffline(true)
  await page.goto(home + '#/people')
  await page.getByRole('link', { name: 'استوردي قائمة أحبّتي' }).click()
  await page.getByLabel('اختاري ملف JSON').setInputFiles(targetedProfile)
  await page.getByRole('button', { name: 'ادمجي البيانات' }).click()
  await page.locator('.person-open').filter({ hasText: 'شخص تجريبي' }).click()
  await page.getByRole('button', { name: 'أضيفي دعاءً', exact: true }).click()
  await page.getByLabel('اختاري من الأدعية العامة').selectOption({ label: 'راحة البال وطمأنينة القلب' })
  await expect(page.getByLabel('دعاء جديد')).toHaveValue('يا رب ارزق شخص تجريبي راحة البال وطمأنينة القلب.')
  await page.getByLabel('دعاء جديد').fill('يا رب ارزق شخص تجريبي راحة البال.')
  await page.getByRole('button', { name: 'احفظي الدعاء' }).click()
  await expect(page.getByRole('dialog').getByText('يا رب ارزق شخص تجريبي راحة البال.', { exact: true })).toBeVisible()

  await Promise.all(copies.map(async ({ edition, page: sister, site }) => {
    await sister.goto(site + '#/people')
    await sister.reload()
    await expect(sister.getByRole('heading', { name: emptyPeople })).toBeVisible()
    if (edition.id === copies[0].edition.id) {
      await sister.getByRole('link', { name: 'استوردي قائمة أحبّتي' }).click()
      await sister.getByLabel('اختاري ملف JSON').setInputFiles(targetedProfile)
      await expect(sister.getByRole('status').filter({ hasText: 'الملف تابع لنسخة ثانية' })).toBeVisible()
      await sister.getByRole('link', { name: 'ارجعي لأحبّتي' }).click()
    }
    await sister.getByRole('button', { name: 'إضافة شخص' }).click()
    const dialog = sister.getByRole('dialog')
    await dialog.getByLabel('الاسم', { exact: true }).fill('بطاقة ' + edition.id)
    await dialog.getByLabel('اختاري من الأدعية العامة').selectOption({ label: 'الرزق الحلال والبركة' })
    await expect(dialog.getByLabel('الدعاء ٢')).toHaveValue('يا رب ارزق بطاقة ' + edition.id + ' رزقًا واسعًا حلالًا مباركًا فيه.')
    await dialog.getByRole('button', { name: 'احفظي الشخص' }).click()
    await expect(sister.locator('.person-entry strong')).toHaveText(['بطاقة ' + edition.id])
    await sister.goto(site + '#/quran')
    await expect(sister.locator('.surah-link')).toHaveCount(114)
    await sister.goto(site + '#/tawaf')
    await expect(sister.getByRole('heading', { name: 'الطواف الآن' })).toBeVisible()
    await sister.goto(site + '#/people')
    await sister.reload()
    await expect(sister.locator('.person-entry strong')).toHaveText(['بطاقة ' + edition.id])
  }))

  await page.reload()
  await expect(page.locator('.person-entry strong')).toHaveText(['شخص تجريبي'])
})
