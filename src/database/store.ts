import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { useSyncExternalStore } from 'react'
import { profile } from '../profiles/profile'
import { migrateState, newState, stateSchema, type State } from './model'

type AudioFile = { name: string; date: string } & (
  { bytes: ArrayBuffer; type: string } | { blob: Blob }
)

interface LocalDB extends DBSchema {
  data: { key: 'main'; value: unknown }
  meta: { key: string; value: unknown }
  audio: { key: number; value: AudioFile }
}

const PREFIX = profile.namespace
const listeners = new Set<() => void>()
const updates = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel(PREFIX + ':data') : null
let db: Promise<IDBPDatabase<LocalDB>> | undefined
let snapshot: { state: State; ready: boolean; error: string; notice: string } = {
  state: newState(), ready: false, error: '', notice: '',
}
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let storeEpoch = 0
function publish(partial: Partial<typeof snapshot>) {
  snapshot = { ...snapshot, ...partial }
  listeners.forEach(listener => listener())
}
export function announce(notice: string) {
  clearTimeout(noticeTimer)
  publish({ notice })
  noticeTimer = setTimeout(() => publish({ notice: '' }), 4500)
}

export function storageError(error: unknown): string {
  if (error instanceof Error && error.name === 'QuotaExceededError') {
    return 'تعذّر حفظ البيانات. المساحة غير كافية. احذفي التلاوات غير الضرورية أو وفّري مساحة وحاولي مجددًا.'
  }
  if (error instanceof Error && (error.name === 'VersionError' || error.name === 'ZodError')) {
    return 'بيانات التطبيق من إصدار مختلف أو تعذّر التحقق منها. احتُفظ بالبيانات؛ افتحي إصدارًا متوافقًا.'
  }
  if (error instanceof Error && /[\u0600-\u06ff]/.test(error.message)) return error.message
  return 'تعذّر حفظ البيانات أو قراءتها على هذا الجهاز. أعيدي المحاولة وتحققي من إعدادات التخزين.'
}

export function report(error: unknown) {
  publish({ error: storageError(error) })
}
export function clearError() {
  publish({ error: '' })
}

function connect() {
  if (!db) {
    db = openDB<LocalDB>(PREFIX, 2, {
      upgrade(database, previous, _next, transaction) {
        if (previous < 1) database.createObjectStore('data')
        if (previous < 2) {
          database.createObjectStore('meta')
          database.createObjectStore('audio')
          if (previous === 1) {
            const store = transaction.objectStore('data')
            void store.get('main').then(raw => {
              if (raw !== undefined) return store.put(migrateState(raw), 'main')
            }).catch(() => transaction.abort())
          }
        }
      },
      blocked() {
        publish({ error: 'في نسخة مفتوحة من التطبيق. سكّريها ثم حاولي من جديد لإكمال تحديث التخزين.' })
      },
      blocking() {
        void db?.then(open => open.close())
        db = undefined
        publish({ ready: false, error: 'في نسخة ثانية عم تحدّث التخزين. افتحي التطبيق من جديد.' })
      },
      terminated() {
        db = undefined
        publish({ ready: false, error: 'انقطع اتصال التخزين. اضغطي إعادة المحاولة.' })
      },
    }).catch(error => {
      db = undefined
      throw error
    })
  }
  return db
}

export async function persistedState(): Promise<State> {
  return migrateState(await (await connect()).get('data', 'main'))
}

export async function refresh() {
  const epoch = storeEpoch
  try {
    const database = await connect()
    const stored = migrateState(await database.get('data', 'main'))
    if (epoch === storeEpoch && (!snapshot.ready || stored.revision >= snapshot.state.revision)) {
      publish({ state: stored, ready: true })
    }
  } catch (error) {
    if (epoch === storeEpoch) {
      publish({ ready: false })
      report(error)
    }
  }
}

export async function change(apply: (state: State) => boolean | void): Promise<boolean> {
  try {
    const database = await connect()
    const tx = database.transaction('data', 'readwrite')
    try {
      const state = migrateState(await tx.store.get('main'))
      if (apply(state) === false) {
        await tx.done
        return false
      }
      state.revision += 1
      const validated = stateSchema.parse(state)
      await tx.store.put(validated, 'main')
      await tx.done
      storeEpoch += 1
      if (validated.revision >= snapshot.state.revision) publish({ state: validated, ready: true })
      updates?.postMessage('changed')
      return true
    } catch (error) {
      try { tx.abort() } catch { /* The browser already ended the transaction. */ }
      await tx.done.catch(() => {})
      throw error
    }
  } catch (error) {
    report(error)
    return false
  }
}

export async function probeDatabase() {
  let readable = false
  try {
    const database = await connect()
    migrateState(await database.get('data', 'main'))
    readable = true
    const key = 'probe-' + crypto.randomUUID()
    const value = crypto.randomUUID()
    const transaction = database.transaction('meta', 'readwrite')
    await transaction.store.put(value, key)
    const readback = await transaction.store.get(key)
    await transaction.store.delete(key)
    await transaction.done
    return { readable, writable: readback === value, error: '' }
  } catch (error) {
    return { readable, writable: false, error: storageError(error) }
  }
}

export const audioStore = {
  async list() {
    const database = await connect()
    return (await database.getAllKeys('audio')).map(Number)
  },
  async get(surah: number) {
    const value = await (await connect()).get('audio', surah)
    if (!value) return undefined
    const blob = 'blob' in value ? value.blob : new Blob([value.bytes], { type: value.type })
    return { blob, name: value.name, date: value.date }
  },
  async save(surah: number, blob: Blob, name: string) {
    const bytes = await blob.arrayBuffer()
    await (await connect()).put('audio', { bytes, type: blob.type, name, date: new Date().toISOString() }, surah)
  },
  async remove(surah: number) {
    await (await connect()).delete('audio', surah)
  },
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useStore() {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function initializeStore() {
  void refresh()
  if (updates) updates.onmessage = () => { void refresh() }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh() })
  window.addEventListener('pageshow', () => { void refresh() })
  window.addEventListener('focus', () => { void refresh() })
}
