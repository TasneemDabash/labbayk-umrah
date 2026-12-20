import { z } from 'zod'
import { profile } from '../profiles/profile'

export const SCHEMA = 4
export const TOTAL = 7
export const STAGE_COUNT = 8
export const PLAN_NOTE = 'هذا التقسيم للتنظيم الشخصي فقط، ولا يوجد دعاء مخصوص واجب لكل شوط.'
export const DEFAULT_PLAN = [
  'المغفرة والتوبة', 'أمي وأبوي', 'العائلة والأحباب', 'الدراسة والمستقبل',
  'الزواج والأمنيات', 'المرضى والمتوفون وفلسطين', 'كل ما في قلبي والآخرة',
]
export const PERSON_CATEGORIES = [
  'العائلة', 'الأقارب', 'الأصدقاء', 'الزملاء', 'الطلاب', 'المرضى',
  'المتوفون', 'أشخاص طلبوا مني الدعاء', 'أخرى',
]
export const TRACKS = ['tawaf', 'sai', 'sujud', 'madinah', 'general'] as const
export const LETTER_CATEGORIES = [
  'يا رب أتمنى', 'يا رب أخاف', 'يا رب أسألك', 'يا رب اشفِ', 'يا رب حقق لي',
  'الحمد لله على', 'أسرار بيني وبين ربي',
]
export const BUILTIN_DHIKR = [
  'سبحان الله', 'الحمد لله', 'الله أكبر', 'أستغفر الله', 'لا إله إلا الله',
  'لا حول ولا قوة إلا بالله', 'الصلاة على النبي ﷺ',
]
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,96}$/)
const short = z.string().max(180)
const text = z.string().max(12000)
const searchText = z.string().max(1200)
const ids = z.array(id).max(12000)
const optionalDate = z.string().datetime().nullable()
const time = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
const b64 = /^[A-Za-z0-9+/]+={0,2}$/

export const prayerSchema = z.object({
  id, title: short.min(1), text: text.min(1), category: short.min(1), people: ids,
  favorite: z.boolean().optional(), read: z.boolean().optional(),
})
export const personSchema = z.object({
  id, name: short.min(1), nickname: short, relationship: short, category: short,
  gender: z.enum(['female', 'male', 'neutral']),
  prayers: z.array(text.min(1)).max(100), notes: text,
  favorite: z.boolean(), tracked: z.array(z.enum(TRACKS)).max(5),
  openedAt: time.optional(),
})
export const newPersonPrayersSchema = z.object({ general: text.min(1), deceased: text.min(1) })
const peopleOrderSchema = z.enum(['manual', 'name', 'recent', 'oldest'])
export const letterSchema = z.object({
  id, title: short, text, category: short, favorite: z.boolean(), fulfilled: z.boolean(),
})
export const vaultDataSchema = z.object({
  prayers: z.array(prayerSchema).max(10000),
  people: z.array(personSchema).max(10000),
  letters: z.array(letterSchema).max(10000),
})
export const sealedSchema = z.object({
  algorithm: z.literal('AES-GCM/PBKDF2-SHA256'),
  iterations: z.number().int().min(600000).max(1200000),
  salt: z.string().length(24).regex(b64),
  iv: z.string().length(16).regex(b64),
  ciphertext: z.string().min(24).max(42000000).regex(b64),
})
export const preferencesSchema = z.object({
  name: short, welcome: z.boolean(), intro: z.boolean(),
  theme: z.enum(['system', 'day', 'night', 'haram']),
  font: z.number().int().min(100).max(200),
  line: z.number().min(1.4).max(3),
  reduced: z.boolean(), contrast: z.boolean(), lowPower: z.boolean(),
  wake: z.boolean(), feedback: z.boolean(), vibration: z.boolean(), sound: z.boolean(),
  hold: z.boolean(), lockBackground: z.boolean(),
  lockMinutes: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(10)]),
})
export const initialPreferences: Preferences = {
  name: '', welcome: false, intro: true, theme: profile.defaults.theme,
  font: profile.defaults.font, line: 1.85, reduced: profile.defaults.reduced,
  contrast: profile.defaults.contrast, lowPower: false, wake: false,
  feedback: true, vibration: false, sound: false, hold: false, lockBackground: true, lockMinutes: 3,
}

const counterSchema = z.object({ count: z.number().int().min(0).max(TOTAL), paused: z.boolean(), lastAt: time })
const sessionSchema = z.object({
  stage: z.number().int().min(0).max(STAGE_COUNT),
  tawaf: counterSchema,
  sai: counterSchema,
  review: ids,
})
const resumeSchema = z.enum(['home', 'journey', 'tawaf', 'sai'])
const umrahTargetSchema = z.object({ id, name: short.trim().min(1) })
export const MAX_UMRAHS = 300
const distinctUmrahs = (items: UmrahTarget[]) => new Set(items.map(item => item.id)).size === items.length
export const umrahTargetsSchema = z.array(umrahTargetSchema).max(MAX_UMRAHS).refine(distinctUmrahs)
const umrahEntrySchema = umrahTargetSchema.extend({ session: sessionSchema, resume: resumeSchema })
const umrahsSchema = z.object({
  entries: z.array(umrahEntrySchema).max(MAX_UMRAHS).refine(distinctUmrahs),
  selected: id.nullable(),
}).refine(value => value.selected === null || value.entries.some(item => item.id === value.selected))
const planItemSchema = z.object({ label: short, prayers: ids })
export const emergencyKeys = [
  'hotel', 'hotelEnglish', 'address', 'hotelPhone', 'room', 'leader', 'leaderPhone', 'family',
  'familyPhone', 'family2', 'familyPhone2', 'bus', 'meeting', 'coordinates', 'notes', 'hotelPhoto', 'busPhoto',
] as const
export type EmergencyKey = typeof emergencyKeys[number]
export const emergencyLabels: Record<EmergencyKey, string> = {
  hotel: 'اسم الفندق بالعربي', hotelEnglish: 'اسم الفندق بالإنجليزي', address: 'عنوان الفندق',
  hotelPhone: 'هاتف الفندق', room: 'رقم الغرفة', leader: 'اسم مسؤول المجموعة',
  leaderPhone: 'هاتف مسؤول المجموعة', family: 'اسم جهة الاتصال الأولى', familyPhone: 'هاتف جهة الاتصال الأولى',
  family2: 'اسم جهة الاتصال الثانية', familyPhone2: 'هاتف جهة الاتصال الثانية',
  bus: 'رقم الحافلة', meeting: 'نقطة اللقاء', coordinates: 'إحداثيات الفندق',
  notes: 'ملاحظات الطوارئ', hotelPhoto: 'صورة الفندق', busPhoto: 'صورة الحافلة',
}
const photo = z.string().max(950000).refine(value => !value || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
const emergencySchema = z.object({
  hotel: short, hotelEnglish: short, address: searchText, hotelPhone: short,
  room: short, leader: short, leaderPhone: short, family: short, familyPhone: short,
  family2: short, familyPhone2: short, bus: short, meeting: searchText, coordinates: short, notes: searchText,
  hotelPhoto: photo, busPhoto: photo, reveal: z.array(z.enum(emergencyKeys)).max(emergencyKeys.length),
})
const dhikrSchema = z.object({
  id, label: short.min(1), target: z.number().int().min(1).max(100000),
  count: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
})
const verseKey = z.string().regex(/^[1-9]\d{0,2}:[1-9]\d{0,2}$/)
const quranSchema = z.object({
  last: verseKey.nullable(), bookmarks: z.array(verseKey).max(6236),
  favorites: z.array(verseKey).max(6236), read: z.array(verseKey).max(6236), night: z.boolean(),
})
const challengeSchema = z.object({
  boot: id, phrase: short, practice: z.boolean(), date: z.string().datetime(),
})
export const stateSchema = z.object({
  schema: z.literal(SCHEMA), revision: time,
  prefs: preferencesSchema,
  real: sessionSchema, practice: sessionSchema,
  prayers: z.array(prayerSchema).max(10000), people: z.array(personSchema).max(10000),
  categories: z.array(short.min(1)).max(300),
  favorites: ids, recent: ids, read: ids, personLast: id.nullable(),
  planEnabled: z.boolean(), plan: z.array(planItemSchema).length(TOTAL), saiList: ids,
  dhikr: z.array(dhikrSchema).max(10000), adhkar: z.record(id, time),
  quran: quranSchema,
  emergency: emergencySchema,
  letters: z.array(letterSchema).max(10000), sealed: sealedSchema.nullable(),
  backupDate: optionalDate, offlineDate: optionalDate, challenge: challengeSchema.nullable(),
  resume: resumeSchema.default('home'),
  umrahs: umrahsSchema.optional(),
  peopleOrder: peopleOrderSchema.optional(),
  newPersonPrayers: newPersonPrayersSchema.optional(),
})

export type Prayer = z.infer<typeof prayerSchema>
export type Person = z.infer<typeof personSchema>
export type PeopleOrder = z.infer<typeof peopleOrderSchema>
export type NewPersonPrayers = z.infer<typeof newPersonPrayersSchema>
export type Letter = z.infer<typeof letterSchema>
export type VaultData = z.infer<typeof vaultDataSchema>
export type Sealed = z.infer<typeof sealedSchema>
export type Preferences = z.infer<typeof preferencesSchema>
export type State = z.infer<typeof stateSchema>
export type Session = z.infer<typeof sessionSchema>
export type UmrahTarget = z.infer<typeof umrahTargetSchema>
export type UmrahResume = z.infer<typeof resumeSchema>
export type Counter = z.infer<typeof counterSchema>
export type CountKind = 'tawaf' | 'sai'
export type SessionKind = 'real' | 'practice'
export type Emergency = z.infer<typeof emergencySchema>

export function newSession(): Session {
  return { stage: 0, tawaf: { count: 0, paused: false, lastAt: 0 }, sai: { count: 0, paused: false, lastAt: 0 }, review: [] }
}

export function findUmrah(state: State, umrahId: string | null) {
  return umrahId ? state.umrahs?.entries.find(item => item.id === umrahId) : undefined
}

export function umrahLabel(umrah?: UmrahTarget) {
  return umrah ? 'عن ' + umrah.name : 'عن حالي'
}

export function sessionFor(state: State, mode: SessionKind, umrahId: string | null) {
  return mode === 'real' && umrahId ? findUmrah(state, umrahId)?.session : state[mode]
}

export function rememberUmrah(state: State, umrahId: string | null, resume?: UmrahResume) {
  const entry = findUmrah(state, umrahId)
  if (umrahId && !entry) return false
  if (state.umrahs) state.umrahs.selected = umrahId
  if (resume) {
    if (entry) entry.resume = resume
    else state.resume = resume
  }
}

export function umrahDestination(session: Session, resume: UmrahResume) {
  return (resume === 'tawaf' || resume === 'sai') && session.stage < STAGE_COUNT && session[resume].count < TOTAL
    ? resume : 'journey'
}

export function addUmrahs(state: State, items: UmrahTarget[]) {
  if (!items.length) return
  const plan = state.umrahs ??= { entries: [], selected: null }
  for (const { id, name } of items) {
    if (!plan.entries.some(item => item.id === id)) plan.entries.push({ id, name, session: newSession(), resume: 'journey' })
  }
  if (plan.entries.length > MAX_UMRAHS) throw new Error('وصلتِ للحدّ الأقصى لعدد العمرات المحفوظة.')
}

export function emptyEmergency(): Emergency {
  return {
    hotel: '', hotelEnglish: '', address: '', hotelPhone: '', room: '',
    leader: '', leaderPhone: '', family: '', familyPhone: '', family2: '', familyPhone2: '', bus: '',
    meeting: '', coordinates: '', notes: '', hotelPhoto: '', busPhoto: '', reveal: [],
  }
}

export function emptyVault(): VaultData {
  return { prayers: [], people: [], letters: [] }
}

export function newState(): State {
  return {
    schema: SCHEMA, revision: 0, prefs: { ...initialPreferences }, real: newSession(), practice: newSession(),
    prayers: [], people: [], categories: [], favorites: [], recent: [], read: [], personLast: null,
    planEnabled: false, plan: DEFAULT_PLAN.map(label => ({ label, prayers: [] })), saiList: [],
    dhikr: BUILTIN_DHIKR.map((label, index) => ({ id: 'dhikr-' + index, label, count: 0, target: 33 })),
    adhkar: {}, quran: { last: null, bookmarks: [], favorites: [], read: [], night: false },
    emergency: emptyEmergency(), letters: [], sealed: null,
    backupDate: null, offlineDate: null, challenge: null, resume: 'home',
  }
}

export function migrateState(raw: unknown): State {
  if (raw === undefined) return newState()
  if (raw && typeof raw === 'object' && 'schema' in raw && (raw.schema === 2 || raw.schema === 3)) {
    return stateSchema.parse({ ...raw, schema: SCHEMA })
  }
  if (raw && typeof raw === 'object' && 'schema' in raw && raw.schema === 1) {
    const legacy = raw as Partial<State>
    const fresh = newState()
    return stateSchema.parse({
      ...fresh, ...legacy, schema: SCHEMA, prefs: { ...fresh.prefs, ...legacy.prefs },
      quran: { ...fresh.quran, ...legacy.quran }, emergency: { ...fresh.emergency, ...legacy.emergency },
    })
  }
  return stateSchema.parse(raw)
}

export function confirmCount(counter: Counter, expected: number, now: number): boolean {
  if (counter.count !== expected || counter.count === TOTAL || counter.paused) return false
  if (counter.lastAt && now >= counter.lastAt && now - counter.lastAt < 650) return false
  counter.count += 1
  counter.lastAt = now
  return true
}

export const saiStops = ['الصفا', 'المروة'] as const
export function saiDirection(completed: number) {
  const index = Math.min(completed, TOTAL - 1)
  return { from: saiStops[index % 2], to: saiStops[(index + 1) % 2] }
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)]
}

export function toggle<T>(items: T[], value: T): T[] {
  return items.includes(value) ? items.filter(item => item !== value) : [...items, value]
}

export function move<T>(items: T[], index: number, direction: -1 | 1): void {
  const other = index + direction
  if (index >= 0 && index < items.length && other >= 0 && other < items.length) {
    const entry = items[index]
    items[index] = items[other]
    items[other] = entry
  }
}

export function newId() {
  return crypto.randomUUID()
}
