import { z } from 'zod'
import { stages } from '../content/guide'
import type { Reading } from '../content/prayers'
import { QURAN_NOTICE } from '../content/quran-data'
import { escapeHTML } from '../components/files'
import { profile as appProfile } from '../profiles/profile'
import {
  addUmrahs, newPersonPrayersSchema, newState, personSchema, prayerSchema, SCHEMA, sealedSchema, stateSchema,
  umrahTargetsSchema, unique, vaultDataSchema,
  type Person, type Prayer, type Session, type State, type VaultData,
} from './model'
import { base64, keyFor, newKey, seal, unseal } from '../security/crypto'
import { emergencyKeys, emergencyLabels } from './model'
import amiriFont from '@fontsource/amiri/files/amiri-arabic-400-normal.woff2?url'
import quranFont from '@fontsource/amiri-quran/files/amiri-quran-arabic-400-normal.woff2?url'

const FORMAT = 2
const MAX_BYTES = 32 * 1024 * 1024
const date = z.string().datetime()
const stateExport = stateSchema.omit({ revision: true, sealed: true, letters: true, challenge: true, backupDate: true, offlineDate: true })
const version3StateExport = stateExport.omit({ peopleOrder: true, newPersonPrayers: true }).extend({ schema: z.literal(3) })
const version2StateExport = version3StateExport.omit({ umrahs: true }).extend({ schema: z.literal(2) })
const payloadSchema = z.object({
  state: z.discriminatedUnion('schema', [stateExport, version3StateExport, version2StateExport]),
  vault: vaultDataSchema.optional(),
})
const backupSchema = z.object({
  kind: z.literal('labbayk-backup'), version: z.literal(FORMAT), createdAt: date,
  data: payloadSchema.optional(), checksum: z.string().regex(/^[a-f0-9]{64}$/).optional(), encrypted: sealedSchema.optional(),
}).refine(item => Boolean(item.data) !== Boolean(item.encrypted) && (!item.data || Boolean(item.checksum)) && !item.data?.vault)
const profileSchema = z.object({
  kind: z.literal('labbayk-profile'), version: z.literal(1), createdAt: date,
  name: z.string().max(180).optional(), prayers: z.array(prayerSchema).max(10000),
  people: z.array(personSchema).max(10000), categories: z.array(z.string().min(1).max(180)).max(300).default([]),
  umrahs: umrahTargetsSchema.optional(),
  newPersonPrayers: newPersonPrayersSchema.optional(),
  edition: z.string().regex(/^[a-z0-9-]{3,48}$/).optional(),
})
type StoredPayload = z.infer<typeof payloadSchema>
export type Payload = { state: z.infer<typeof stateExport>; vault?: VaultData }
type Profile = z.infer<typeof profileSchema>
export type Imported = {
  type: 'backup'; createdAt: string; version: number; data: Payload; passphrase?: string
} | {
  type: 'profile'; createdAt: string; version: number; data: Profile
}

function validateReferences(data: Payload) {
  for (const list of [data.state.prayers, data.state.people, data.state.dhikr, data.vault?.letters, data.vault?.prayers, data.vault?.people]) {
    if (list && new Set(list.map(item => item.id)).size !== list.length) throw new Error('الملف فيه معرّفات مكرّرة.')
  }
  if (data.vault && (
    data.vault.prayers.some(item => data.state.prayers.some(prayer => prayer.id === item.id)) ||
    data.vault.people.some(item => data.state.people.some(person => person.id === item.id))
  )) throw new Error('الملف يضع بعض العناصر في القائمتين العامة والخاصة.')
  return data
}

function restorePayload(data: StoredPayload) {
  const state: Payload['state'] = data.state.schema === SCHEMA ? data.state : { ...data.state, schema: SCHEMA }
  return validateReferences({ ...data, state })
}

async function checksum(value: StoredPayload) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function exportBackup(state: State, photos: boolean, vault: VaultData | undefined, passphrase: string | undefined) {
  if (vault && !passphrase) throw new Error('الرسائل والمحتوى الخاص يحتاجان نسخة مشفّرة.')
  const data = stateExport.parse(state)
  if (!photos) { data.emergency.hotelPhoto = ''; data.emergency.busPhoto = '' }
  const payload = restorePayload(payloadSchema.parse({ state: data, vault }))
  const createdAt = new Date().toISOString()
  const document = passphrase ? {
    kind: 'labbayk-backup', version: FORMAT, createdAt, encrypted: await seal(payload, await newKey(passphrase), 'backup'),
  } : { kind: 'labbayk-backup', version: FORMAT, createdAt, data: payload, checksum: await checksum(payload) }
  const file = new File([JSON.stringify(document)], 'labbayk-' + createdAt.slice(0, 10) + '.labbayk-backup.json', { type: 'application/json' })
  if (file.size > MAX_BYTES) throw new Error('النسخة أكبر من ٣٢ م.ب. خفّفي حجمها باستبعاد الصور أو المحتوى الخاص.')
  return { createdAt, file }
}

export function exportProfile(state: State) {
  const data = profileSchema.parse({
    kind: 'labbayk-profile', version: 1, createdAt: new Date().toISOString(),
    name: state.prefs.name, prayers: state.prayers, people: state.people, categories: state.categories,
    umrahs: state.umrahs?.entries.map(({ id, name }) => ({ id, name })),
    newPersonPrayers: state.newPersonPrayers,
  })
  return new File([JSON.stringify(data, null, 2)], 'labbayk.labbayk-profile.json', { type: 'application/json' })
}

export async function readImport(file: File) {
  if (file.size > MAX_BYTES || !file.size) throw new Error('حجم الملف غير مناسب. اختاري ملف JSON أقل من ٣٢ م.ب.')
  let raw: unknown
  try { raw = JSON.parse(await file.text()) } catch { throw new Error('الملف تالف أو ليس بتنسيق JSON.') }
  const profile = profileSchema.safeParse(raw)
  if (profile.success) {
    if (profile.data.edition && profile.data.edition !== appProfile.id) {
      throw new Error('هاد الملف تابع لنسخة ثانية من لَبَّيْك. افتحي النسخة اللي الملف إلها.')
    }
    for (const list of [profile.data.people, profile.data.prayers]) {
      if (unique(list.map(item => item.id)).length !== list.length) throw new Error('الملف فيه معرّفات مكرّرة.')
    }
    return { profile: profile.data, backup: null }
  }
  const backup = backupSchema.safeParse(raw)
  if (!backup.success) throw new Error('تعذّر التحقّق من الملف. اختاري نسخة لَبَّيْك من إصدار متوافق.')
  if (backup.data.data && await checksum(backup.data.data) !== backup.data.checksum) throw new Error('ملف النسخة تالف أو تغيّر بعد تصديره.')
  return { profile: null, backup: backup.data }
}

export async function unpack(file: Awaited<ReturnType<typeof readImport>>, passphrase: string): Promise<Imported> {
  if (file.profile) return { type: 'profile', createdAt: file.profile.createdAt, version: 1, data: file.profile }
  const { data, encrypted, createdAt } = file.backup!
  if (data) return { type: 'backup', createdAt, version: FORMAT, data: restorePayload(data) }
  if (!encrypted || !passphrase) throw new Error('أدخلي عبارة مرور النسخة المشفّرة.')
  const unlocked = await unseal(encrypted, await keyFor(passphrase, encrypted), 'backup')
  const checked = payloadSchema.safeParse(unlocked)
  if (!checked.success) throw new Error('تم فتح التشفير، لكن بنية الملف غير متوافقة.')
  return { type: 'backup', createdAt, version: FORMAT, data: restorePayload(checked.data), passphrase }
}

function identity(items: { id: string }[]) {
  return new Map(items.map(item => [item.id, item.id]))
}

export function mergePeople(current: Person[], incoming: Person[]) {
  const targets = identity(current)
  for (const item of incoming) {
    const previous = current.find(person => person.id === item.id || person.name === item.name && person.relationship === item.relationship &&
      person.category === item.category && person.nickname === item.nickname)
    if (!previous) current.push(structuredClone(item))
    else {
      previous.prayers = unique([...previous.prayers, ...item.prayers])
      previous.tracked = unique([...previous.tracked, ...item.tracked])
      previous.favorite ||= item.favorite
      previous.notes ||= item.notes
      if (item.openedAt !== undefined && item.openedAt > (previous.openedAt ?? 0)) previous.openedAt = item.openedAt
    }
    targets.set(item.id, previous?.id ?? item.id)
  }
  return targets
}
export function mergePrayers(current: Prayer[], incoming: Prayer[], people: Map<string, string>) {
  const targets = identity(current)
  for (const item of incoming) {
    const previous = current.find(prayer => prayer.id === item.id || (prayer.title === item.title && prayer.text === item.text && prayer.category === item.category))
    const ids = item.people.map(person => people.get(person)).filter(id => id !== undefined)
    if (previous) previous.people = unique([...previous.people, ...ids])
    else current.push({ ...item, people: unique(ids) })
    targets.set(item.id, previous?.id ?? item.id)
  }
  return targets
}

function mergeSession(local: Session, incoming: Session) {
  local.stage = Math.max(local.stage, incoming.stage)
  local.review = unique([...local.review, ...incoming.review])
  for (const counter of ['tawaf', 'sai'] as const) {
    if (incoming[counter].count > local[counter].count) local[counter] = incoming[counter]
  }
}

export function applyImport(current: State, parsed: Imported, replace: boolean) {
  const data = parsed.type === 'backup' ? parsed.data.state : parsed.data
  if (replace && parsed.type === 'backup') {
    Object.assign(current, structuredClone(parsed.data.state))
    for (const key of ['umrahs', 'peopleOrder', 'newPersonPrayers'] as const) {
      if (parsed.data.state[key] === undefined) delete current[key]
    }
    return
  }
  if (replace) {
    current.prayers = []
    current.people = []
    current.personLast = null
  }
  const people = mergePeople(current.people, data.people)
  const prayers = mergePrayers(current.prayers, data.prayers, people)
  current.categories = unique([...current.categories, ...data.categories])
  if (parsed.type === 'profile') {
    addUmrahs(current, parsed.data.umrahs ?? [])
    if (parsed.data.newPersonPrayers) current.newPersonPrayers = parsed.data.newPersonPrayers
    if (parsed.data.name && (replace || !current.prefs.name)) {
      current.prefs.name = parsed.data.name
      current.prefs.welcome = true
    }
    return
  }
  const remote = parsed.data.state
  const mapped = (ids: string[]) => ids.map(id => prayers.get(id) ?? id)
  const defaults = newState().prefs
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
    const fill = <K extends keyof typeof defaults>(k: K) => {
      if (current.prefs[k] === defaults[k]) current.prefs[k] = remote.prefs[k]
    }
    fill(key)
  }
  current.favorites = unique([...current.favorites, ...mapped(remote.favorites)])
  current.recent = unique([...current.recent, ...mapped(remote.recent)]).slice(0, 75)
  current.read = unique([...current.read, ...mapped(remote.read)])
  current.personLast ??= remote.personLast ? people.get(remote.personLast) ?? null : null
  current.peopleOrder ??= remote.peopleOrder
  current.newPersonPrayers ??= remote.newPersonPrayers
  current.saiList = unique([...current.saiList, ...mapped(remote.saiList)])
  current.planEnabled ||= remote.planEnabled
  const defaultsPlan = newState().plan
  current.plan.forEach((item, i) => {
    if (!item.label || item.label === defaultsPlan[i].label) item.label = remote.plan[i].label
    item.prayers = unique([...item.prayers, ...mapped(remote.plan[i].prayers)])
  })
  mergeSession(current.real, remote.real)
  mergeSession(current.practice, remote.practice)
  if (remote.umrahs) {
    if (!current.umrahs) current.umrahs = structuredClone(remote.umrahs)
    else {
      const plan = current.umrahs
      for (const entry of remote.umrahs.entries) {
        const existing = plan.entries.find(item => item.id === entry.id)
        if (existing) mergeSession(existing.session, entry.session)
        else plan.entries.push(structuredClone(entry))
      }
    }
  }
  for (const key of emergencyKeys) if (!current.emergency[key]) current.emergency[key] = remote.emergency[key]
  current.emergency.reveal = unique([...current.emergency.reveal, ...remote.emergency.reveal])
  for (const item of remote.dhikr) {
    const existing = current.dhikr.find(entry => entry.id === item.id || entry.label === item.label)
    if (!existing) current.dhikr.push(item)
    else if (item.count > existing.count) { existing.count = item.count; existing.target = item.target }
  }
  for (const [id, count] of Object.entries(remote.adhkar)) {
    current.adhkar[id] = Math.max(current.adhkar[id] ?? 0, count)
  }
  current.quran.last ??= remote.quran.last
  current.quran.bookmarks = unique([...current.quran.bookmarks, ...remote.quran.bookmarks])
  current.quran.favorites = unique([...current.quran.favorites, ...remote.quran.favorites])
  current.quran.read = unique([...current.quran.read, ...remote.quran.read])
}

export function mergeVault(current: VaultData, incoming: VaultData, replace: boolean) {
  if (replace) {
    Object.assign(current, structuredClone(incoming))
    return
  }
  const people = mergePeople(current.people, incoming.people)
  const copy = current.letters
  for (const item of incoming.letters) {
    if (!copy.some(letter => letter.id === item.id || (letter.title === item.title && letter.text === item.text && letter.category === item.category))) copy.push(item)
  }
  const external = new Map(incoming.prayers.flatMap(item => item.people.map(id => [id, id])))
  mergePrayers(current.prayers, incoming.prayers, new Map([...external, ...people]))
}

export async function booklet(readings: Reading[], selectedEmergency: string) {
  const bundle = await Promise.all([amiriFont, quranFont].map(async url => {
    const response = await fetch(url)
    if (!response.ok) throw new Error('خط الكتيّب غير متاح. افحصي ملفات الأوفلاين.')
    return base64(new Uint8Array(await response.arrayBuffer()))
  }))
  const parts = readings.map(prayer => '<article><h3>' + escapeHTML(prayer.title) + '</h3><p class="' +
    (prayer.kind === 'quran' ? 'quran' : 'prayer') + '">' + escapeHTML(prayer.text) + '</p><small>' +
    escapeHTML(prayer.source.name + ' · ' + prayer.source.reference) + '</small></article>').join('')
  const guide = stages.map(stage => '<article><h3>' + escapeHTML(stage.title) + '</h3><p>' +
    escapeHTML(stage.what) + '</p><small>' + escapeHTML(stage.sources[0].name) + '</small></article>').join('')
  const html = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; font-src data:; base-uri \'none\'; form-action \'none\'">' +
    '<title>كتيّب لَبَّيْك</title><style>@font-face{font-family:Amiri;src:url(data:font/woff2;base64,' + bundle[0] +
    ')}@font-face{font-family:Quran;src:url(data:font/woff2;base64,' + bundle[1] +
    ')}body{background:#faf5e9;color:#1d352b;font:1.25rem/1.75 Amiri,serif;max-width:46rem;margin:1.2rem auto;padding:0 1rem}h1,h2,h3{line-height:1.35}article{break-inside:avoid;border-bottom:1px solid #bcae91;padding:.5em 0}p{white-space:pre-wrap;overflow-wrap:anywhere}.prayer{font-size:1.35em}.quran{font:1.27em/2.2 Quran,serif}small{color:#384e40}@media print{body{background:white;color:black;margin:0;max-width:none}}</style>' +
    '<main><h1>كتيّب لَبَّيْك</h1><section><h2>مناسك العمرة</h2>' + guide + '</section>' +
    (parts ? '<section><h2>الأدعية المختارة</h2>' + parts + '</section>' : '') +
    (selectedEmergency ? '<section><h2>بيانات الطوارئ المختارة</h2><p>' + escapeHTML(selectedEmergency) + '</p></section>' : '') +
    (readings.some(p => p.kind === 'quran') ? '<p>' + QURAN_NOTICE + ' <a href="https://tanzil.net/">تنزيل</a></p>' : '') +
    '</main></html>'
  return new File([html], 'labbayk-prayer-booklet.html', { type: 'text/html' })
}

export function selectedEmergencyText(s: State, fields: State['emergency']['reveal']) {
  return fields.filter(key => s.emergency.reveal.includes(key) && s.emergency[key] && !key.endsWith('Photo'))
    .map(key => emergencyLabels[key] + ' · ' + s.emergency[key]).join('\n')
}
