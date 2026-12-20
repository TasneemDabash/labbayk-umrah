import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { openDB } from 'idb'
import { addUmrahs, confirmCount, migrateState, newSession, newState, rememberUmrah, saiDirection, SCHEMA, sessionFor } from '../src/database/model'
import { normalize } from '../src/content/ar'
import { parseQuran, verseText } from '../src/content/quran-data'
import { categories, getReadings } from '../src/content/prayers'
import { profile } from '../src/profiles/profile'
import { change, persistedState, probeDatabase } from '../src/database/store'
import { exportBackup, exportProfile, applyImport, readImport, unpack, mergePeople, mergePrayers } from '../src/database/backup'
import { newKey, seal, unseal, keyFor } from '../src/security/crypto'

const text = readFileSync('public/data/tanzil-uthmani.txt', 'utf8')
const tanzil = readFileSync('public/data/tanzil-metadata.xml', 'utf8')

describe('data library', () => {
  it('preserves the licensed text checksum, counts, numbers and Basmala convention', () => {
    expect(createHash('sha256').update(text).digest('hex')).toBe('bf4f57b968d03f4131c070b1e285da9be0e0a108a21c910e872801ca273312c8')
    const quran = parseQuran(text, tanzil)
    expect(quran.surahs).toHaveLength(114)
    expect(quran.surahs.reduce((total, item) => total + item.count, 0)).toBe(6236)
    expect(quran.surahs[0].verses[0]).toBe(quran.basmala)
    expect(quran.surahs[1].verses[0]).toBe(quran.basmala + ' ' + verseText(quran.surahs[1], 1))
    expect(quran.surahs[8].verses[0].startsWith(quran.basmala)).toBe(false)
    expect(verseText(quran.surahs[26], 30)).toContain(quran.basmala)
    expect(() => parseQuran(text.replace(/^1\|2\|.*\n/m, ''), tanzil)).toThrow()
  })

  it('normalizes Arabic queries without altering displayed Quran text', () => {
    expect(normalize('أُمِّي   وأَبُوي ١٢')).toBe('امي وابوي 12')
    const quran = parseQuran(text, tanzil)
    expect(quran.surahs[0].normalized[0]).toContain('بسم الله الرحمن الرحيم')
    expect(quran.surahs[0].verses[0]).not.toBe(quran.surahs[0].normalized[0])
  })

  it('resolves every authored entry with distinct normalized content and traceable attributions', async () => {
    vi.stubGlobal('fetch', vi.fn(async (file: string) => new Response(file.endsWith('.xml') ? tanzil : text)))
    try {
      const library = await getReadings()
      expect(library.length).toBeGreaterThanOrEqual(120)
      expect(new Set(library.map(p => p.id)).size).toBe(library.length)
      expect(new Set(library.map(p => normalize(p.text))).size).toBe(library.length)
      expect(categories).toHaveLength(32)
      expect(library.every(p => p.kind === 'general' || p.source.url && p.source.verified)).toBe(true)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('manual counters and persistent storage', () => {
  beforeAll(async () => {
    const database = await openDB(profile.namespace, 1, {
      upgrade(db) { db.createObjectStore('data') },
    })
    const state = newState()
    await database.put('data', {
      schema: 1, revision: 4, real: { ...state.real, stage: 2, tawaf: { count: 3, paused: false, lastAt: 43 } },
      prayers: [{ id: 'legacy-prayer', title: 'تجربة', category: 'أدعيتي الخاصة', text: 'نص تجريبي', people: [] }],
    }, 'main')
    database.close()
  })

  it('debounces explicit completions, caps seven and leaves practice independent', () => {
    const session = newSession()
    const practice = newSession()
    expect(confirmCount(session.tawaf, 0, 1000)).toBe(true)
    expect(confirmCount(session.tawaf, 0, 2000)).toBe(false)
    expect(confirmCount(session.tawaf, 1, 1030)).toBe(false)
    for (let count = 1; count < 7; count++) expect(confirmCount(session.tawaf, count, (count + 1) * 1000)).toBe(true)
    expect(confirmCount(session.tawaf, 7, 8000)).toBe(false)
    expect(confirmCount(practice.tawaf, 0, 8000)).toBe(true)
    expect(session.sai.count).toBe(0)
    expect(practice.tawaf.count).toBe(1)
    expect(Array.from({ length: 7 }, (_, index) => saiDirection(index).to)).toEqual(['المروة', 'الصفا', 'المروة', 'الصفا', 'المروة', 'الصفا', 'المروة'])
    expect(saiDirection(7).to).toBe('المروة')
  })

  it('migrates a populated version 1 IndexedDB without resetting personal data', async () => {
    const state = await persistedState()
    expect(state.schema).toBe(SCHEMA)
    expect(state.real.tawaf.count).toBe(3)
    expect(state.prayers[0].id).toBe('legacy-prayer')
    expect(state.prefs.font).toBe(100)
    expect((await probeDatabase()).writable).toBe(true)
    expect(() => migrateState({ schema: 99, prayers: [] })).toThrow()
  })

  it('serializes concurrent writes and rolls back a failed update', async () => {
    await Promise.all(Array.from({ length: 37 }, () => change(s => { s.dhikr[0].count += 1 })))
    const state = await persistedState()
    expect(state.dhikr[0].count).toBe(37)
    const failed = await change(s => { s.real.tawaf.count = 8 })
    expect(failed).toBe(false)
    expect((await persistedState()).real.tawaf.count).toBe(3)
  })
})

describe('backup and local encryption', () => {
  const phrase = 'a long test phrase about local backups'
  it('authenticates the encrypted envelope and rejects an incorrect password', async () => {
    const key = await newKey(phrase)
    const value = await seal({ content: 'بيانات تجربة' }, key, 'vault')
    const second = await seal({ content: 'بيانات تجربة' }, key, 'vault')
    expect(second.iv).not.toBe(value.iv)
    expect(value.ciphertext).not.toContain('بيانات')
    expect(await unseal(value, await keyFor(phrase, value), 'vault')).toEqual({ content: 'بيانات تجربة' })
    await expect(unseal(value, await keyFor('incorrect passphrase', value), 'vault')).rejects.toThrow('غير صحيحة')
    await expect(unseal(value, key, 'backup')).rejects.toThrow('غير صحيحة')
  })

  it('exports selected photos and private content only with consent, restores, and rejects corrupted files', async () => {
    const state = newState()
    state.prayers.push({ id: 'a', title: 'مثال', text: 'صياغة تجريبية', category: 'أخرى', people: [] })
    state.real.tawaf.count = 2
    state.peopleOrder = 'oldest'
    state.newPersonPrayers = { general: 'دعاء عام تجريبي', deceased: 'دعاء تجريبي للمتوفّى' }
    addUmrahs(state, [{ id: 'relative-1', name: 'قريب تجريبي' }])
    sessionFor(state, 'real', 'relative-1')!.sai.count = 3
    rememberUmrah(state, 'relative-1', 'sai')
    state.emergency.hotelPhoto = 'data:image/jpeg;base64,YQ=='
    const vault = { people: [], prayers: [], letters: [{ id: 'private', title: 'سر تجريبي', text: 'قيمة خاصّة تجريبية', category: 'أسرار بيني وبين ربي', favorite: false, fulfilled: false }] }
    const plain = await exportBackup(state, false, undefined, undefined)
    const encrypted = await exportBackup(state, true, vault, phrase)
    expect(await plain.file.text()).not.toContain('data:image/jpeg')
    expect(await encrypted.file.text()).not.toContain('قيمة خاصّة')
    const recovered = await unpack(await readImport(encrypted.file), phrase)
    expect(recovered.type).toBe('backup')
    if (recovered.type !== 'backup') throw new Error('Expected backup')
    expect(recovered.data.vault?.letters[0].id).toBe('private')
    expect(recovered.data.state.emergency.hotelPhoto).toContain('image/jpeg')
    const current = newState()
    applyImport(current, recovered, false)
    applyImport(current, recovered, false)
    expect(current.prayers).toHaveLength(1)
    expect(current.real.tawaf.count).toBe(2)
    expect(current.peopleOrder).toBe('oldest')
    expect(current.newPersonPrayers).toEqual(state.newPersonPrayers)
    expect(sessionFor(current, 'real', 'relative-1')?.sai.count).toBe(3)
    expect(current.umrahs?.selected).toBe('relative-1')
    await expect(readImport(new File(['{"broken"'], 'data.json'))).rejects.toThrow('تالف')
    await expect(exportBackup(state, false, vault, undefined)).rejects.toThrow('مشفّرة')
  })

  it.each([2, 3])('restores a version %i backup and migrates its real progress to the self session', async version => {
    const source = newState()
    source.real.stage = 4
    source.real.tawaf.count = 5
    source.resume = 'tawaf'
    const saved = JSON.parse(await (await exportBackup(source, false, undefined, undefined)).file.text())
    saved.data.state.schema = version
    saved.checksum = createHash('sha256').update(JSON.stringify(saved.data)).digest('hex')
    const file = new File([JSON.stringify(saved)], 'old.labbayk-backup.json')
    const restored = await unpack(await readImport(file), '')
    const current = newState()
    applyImport(current, restored, true)
    expect(current.schema).toBe(SCHEMA)
    expect(current.real.tawaf.count).toBe(5)
    expect(current.resume).toBe('tawaf')
    expect(migrateState({ ...source, schema: version }).real).toEqual(source.real)
  })

  it('imports a repeatable profile, remaps deduped people and preserves prayer links', async () => {
    const source = newState()
    const contact = { id: 'source', name: 'شخص تجريبي', nickname: '', gender: 'neutral' as const, relationship: 'صديق',
      category: 'أخرى', prayers: [], notes: '', favorite: false, tracked: [] }
    source.people.push(contact)
    source.newPersonPrayers = { general: 'دعاء عام تجريبي', deceased: 'دعاء تجريبي للمتوفّى' }
    addUmrahs(source, [{ id: 'relative-1', name: 'قريب تجريبي' }])
    source.prayers.push({ id: 'a', title: 'مثال', text: 'صياغة تجريبية', category: 'أخرى', people: ['source'] })
    const current = newState()
    current.people.push({ ...contact, id: 'local' })
    const parsed = await unpack(await readImport(exportProfile(source)), '')
    applyImport(current, parsed, false)
    sessionFor(current, 'real', 'relative-1')!.tawaf.count = 1
    applyImport(current, parsed, false)
    expect(current.umrahs?.entries).toHaveLength(1)
    expect(sessionFor(current, 'real', 'relative-1')?.tawaf.count).toBe(1)
    expect(current.people.map(p => p.id)).toEqual(['local'])
    expect(current.newPersonPrayers).toEqual(source.newPersonPrayers)
    expect(current.prayers[0].people).toEqual(['local'])
    const index = mergePeople(current.people, [])
    const ids = mergePrayers(current.prayers, source.prayers, index)
    expect(ids.get('a')).toBe('a')
  })
})
