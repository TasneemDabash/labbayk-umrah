import { useEffect, useSyncExternalStore } from 'react'
import { probeDatabase } from '../database/store'

export interface AssetReport {
  ok: boolean
  missing: string[]
  groups: Record<string, { total: number; ready: number }>
  error: 'quota' | 'integrity' | 'network' | ''
  version: string
  files: number
  bytes: number
}
type Progress = { checked: number; total: number; downloaded: number; bytes: number }
interface Readiness {
  supported: boolean
  registered: boolean
  active: boolean
  controlled: boolean
  installed: boolean
  waiting: boolean
  checking: boolean
  progress: Progress | null
  assets: AssetReport | null
  database: Awaited<ReturnType<typeof probeDatabase>> | null
  persistent: boolean | null
  usage: number | null
  quota: number | null
  error: string
}
const listeners = new Set<() => void>()
const guards = new Set<symbol>()
const display = typeof window !== 'undefined' ? window.matchMedia('(display-mode: standalone)') : null
const standalone = () => Boolean(display?.matches || (navigator as Navigator & { standalone?: boolean }).standalone)
let snapshot: Readiness = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator, registered: false,
  active: false, controlled: false, installed: false, waiting: false, checking: false,
  progress: null, assets: null, database: null, persistent: null, usage: null, quota: null, error: '',
}
let registration: ServiceWorkerRegistration | undefined
let registering: Promise<ServiceWorkerRegistration | undefined> | undefined
let reloading = false
let started = false
let queuedCheck = false
let verifiedWorker: ServiceWorker | undefined
const observed = new WeakSet<ServiceWorker>()
const boot = typeof crypto === 'undefined' ? '' : crypto.randomUUID?.() ?? String(Date.now())
export const bootId = boot
export const UPDATE_MESSAGE = 'أغلقي عدادات الطواف والسعي وأي شاشة كتابة مفتوحة في النسخ الثانية، ثم حاولي مجددًا.'

function update(patch: Partial<Readiness>) {
  snapshot = { ...snapshot, ...patch }
  listeners.forEach(listener => listener())
}

function observe(worker: ServiceWorker | null | undefined) {
  if (!worker || observed.has(worker)) return
  observed.add(worker)
  worker.addEventListener('statechange', () => {
    flags()
    if (worker.state === 'activated') syncReadiness()
    if (worker.state === 'redundant' && !snapshot.error && !registration?.waiting && !registration?.active) {
      update({ error: assetError('network'), progress: null })
    }
  })
}

function workerUrl() {
  return new URL('sw.js', new URL(import.meta.env.BASE_URL, document.baseURI)).href
}

function appController() {
  const worker = navigator.serviceWorker?.controller
  return worker?.scriptURL === workerUrl() ? worker : undefined
}

function flags() {
  const controller = appController()
  const active = registration?.active
  observe(controller)
  observe(active)
  observe(registration?.installing)
  observe(registration?.waiting)
  update({
    registered: Boolean(registration),
    active: active?.state === 'activated' || controller?.state === 'activated' || Boolean(controller && controller === verifiedWorker),
    controlled: Boolean(controller),
    installed: standalone(),
    waiting: Boolean(registration?.waiting),
  })
}

function registered() {
  if (!snapshot.supported || !import.meta.env.PROD) return Promise.resolve(undefined)
  if (!registering) {
    const scope = new URL(import.meta.env.BASE_URL, document.baseURI)
    registering = navigator.serviceWorker.register(new URL('sw.js', scope), {
      scope: scope.pathname, updateViaCache: 'none',
    }).then(reg => {
      registration = reg
      flags()
      reg.addEventListener('updatefound', flags)
      return reg
    }).catch(() => {
      registering = undefined
      update({ error: 'تعذّر تسجيل خدمة الأوفلاين. تحقّقي من الاتصال وافتحي التطبيق عبر HTTPS.' })
      return undefined
    })
  }
  return registering
}

function assetError(error: AssetReport['error'] | undefined) {
  if (error === 'quota') return 'المساحة غير كافية لحفظ الملفات. وفّري مساحة وأعيدي المحاولة.'
  if (error === 'integrity') return 'أحد الملفات مختلف عن إصدار التطبيق. انتظري اكتمال النشر ثم حاولي مجددًا.'
  if (error === 'network') return 'انقطع تحميل الملفات. عند عودة الاتصال اضغطي تجهيز للتكميل.'
  return 'توجد ملفات ناقصة. استخدمي زر التجهيز لإصلاحها عند الاتصال.'
}

type WorkerResult = {
  type: string
  report?: AssetReport
  files?: boolean
  checked?: number; total?: number; downloaded?: number; bytes?: number
}

function message(worker: ServiceWorker, type: string, time = 90000): Promise<WorkerResult> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    const timer = setTimeout(() => {
      channel.port1.close()
      reject(new Error('تأخّر الرد. أعيدي المحاولة.'))
    }, time)
    channel.port1.onmessage = (event: MessageEvent<WorkerResult>) => {
      const data = event.data
      if (data.type === 'PROGRESS') {
        update({ progress: { checked: data.checked ?? 0, total: data.total ?? 0, downloaded: data.downloaded ?? 0, bytes: data.bytes ?? 0 } })
        return
      }
      clearTimeout(timer)
      channel.port1.close()
      if (data.type === 'FAILURE') reject(new Error('تعذّر الوصول إلى ملفات الأوفلاين.'))
      else resolve(data)
    }
    worker.postMessage({ type }, [channel.port2])
  })
}

export async function checkReadiness(prepare = false) {
  if (snapshot.checking) return
  update({ checking: true, error: '', progress: null })
  try {
    const reg = await registered()
    if (prepare && reg && !reg.active && !reg.installing) {
      try { await reg.update() } catch {
        registration = undefined
        registering = undefined
        await registered()
      }
    }
    if (prepare && navigator.storage?.persist) await navigator.storage.persist().catch(() => false)
    flags()
    const worker = appController() ?? registration?.active
    const [database, estimate, persistent, result] = await Promise.all([
      probeDatabase(),
      navigator.storage?.estimate?.().catch(() => undefined),
      navigator.storage?.persisted?.().catch(() => null),
      worker ? message(worker, prepare ? 'PREPARE' : 'CHECK') : Promise.resolve(undefined),
    ])
    const assets = result?.report ?? null
    if (assets && worker === appController()) verifiedWorker = worker ?? undefined
    update({ database, assets, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, persistent: persistent ?? null,
      error: database.error || (assets && !assets.ok ? assetError(assets.error) :
        (!reg?.active && !reg?.installing && reg ? snapshot.error || assetError('network') : snapshot.error)),
    })
  } catch (error) {
    update({ assets: null, error: error instanceof Error ? error.message : 'تعذّر فحص الأوفلاين.' })
  } finally {
    flags()
    update({ checking: false })
    if (queuedCheck) { queuedCheck = false; void checkReadiness() }
  }
}

function syncReadiness() {
  if (snapshot.checking) queuedCheck = true
  else void checkReadiness()
}

export function operational(status: Readiness) {
  return Boolean(status.active && status.controlled && status.assets?.ok && status.database?.writable)
}

export async function applyUpdate() {
  if (guards.size) throw new Error(UPDATE_MESSAGE)
  const worker = registration?.waiting
  if (!worker) throw new Error('ما في تحديث جاهز حاليًا.')
  reloading = true
  try {
    const result = await message(worker, 'APPLY_UPDATE', 20000)
    if (result.type !== 'UPDATE_OK') throw new Error(result.files ? 'ملفات التحديث ناقصة. النسخة الحالية مستمرّة.' : UPDATE_MESSAGE)
  } catch (error) { reloading = false; throw error }
}

export async function requestUpdate() {
  const reg = await registered()
  if (!reg) return
  try { await reg.update(); flags() } catch { update({ error: 'تعذّر البحث عن إصدار جديد. جرّبي عند عودة الاتصال.' }) }
}

export function initializeOffline() {
  if (started || !snapshot.supported) return
  started = true
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    flags()
    if (reloading) { window.location.reload(); return }
    syncReadiness()
  })
  navigator.serviceWorker.addEventListener('message', event => {
    if (!(event.source instanceof ServiceWorker) || event.source.scriptURL !== workerUrl()) return
    const { type, token, error } = event.data ?? {}
    if (type === 'UPDATE_VOTE') {
      event.source.postMessage({ type, token, allowed: guards.size === 0 })
    } else if (type === 'INSTALL_FAILURE') {
      update({ error: assetError(error), progress: null })
    } else if (type === 'PROGRESS' && !snapshot.active) {
      update({ progress: event.data })
    }
  })
  display?.addEventListener('change', flags)
  window.addEventListener('pageshow', flags)
  void checkReadiness()
}

export async function networkUnavailable() {
  const check = new URL(import.meta.env.BASE_URL + 'precache.json', document.baseURI)
  check.searchParams.set('connection-check', crypto.randomUUID())
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4500)
  try {
    await fetch(check, { cache: 'no-store', signal: controller.signal })
    return false
  } catch {
    return true
  } finally { clearTimeout(timer) }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useOffline() {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function useUpdateGuard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const key = Symbol()
    guards.add(key)
    return () => { guards.delete(key) }
  }, [active])
}
