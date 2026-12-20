import { useEffect, useSyncExternalStore } from 'react'
import { change, persistedState, report, useStore } from '../database/store'
import { emptyVault, vaultDataSchema, type VaultData, type Sealed, type State } from '../database/model'
import { keyFor, newKey, seal, unseal, type SecretKey } from './crypto'

let current: { key: SecretKey | null; content: VaultData | null } = { key: null, content: null }
let token = 0
let known: string | undefined
let queue = Promise.resolve()
const subscribers = new Set<() => void>()
function subscribe(listener: () => void) {
  subscribers.add(listener)
  return () => { subscribers.delete(listener) }
}
function set(key: SecretKey | null, content: VaultData | null, iv?: string) {
  current = { key, content }
  known = iv
  subscribers.forEach(listener => listener())
}
export function lock() {
  token += 1
  set(null, null)
}
export async function unlock(passphrase: string, sealed: Sealed) {
  const ticket = ++token
  const key = await keyFor(passphrase, sealed)
  const content = vaultDataSchema.parse(await unseal(sealed, key, 'vault'))
  if (ticket === token && !document.hidden) set(key, content, sealed.iv)
  else throw new Error('افتحي القفل والتطبيق ظاهر على الشاشة.')
}
export async function enableVault(passphrase: string, confirmed: boolean, letters: VaultData['letters']) {
  if (!confirmed) throw new Error('أكدي إنكِ رح تحفظي عبارة المرور بمكان آمن.')
  const ticket = ++token
  const key = await newKey(passphrase)
  const content = { ...emptyVault(), letters }
  const encrypted = await seal(content, key, 'vault')
  const wrote = await change(state => {
    if (state.sealed || JSON.stringify(state.letters) !== JSON.stringify(letters)) {
      throw new Error('تغيّرت الرسائل في نسخة ثانية. أعيدي فتح الإعدادات وحاولي مجددًا.')
    }
    state.sealed = encrypted
    state.letters = []
  })
  if (wrote && ticket === token && !document.hidden) set(key, content, encrypted.iv)
  return wrote
}
export function changeVault(apply: (data: VaultData) => void, applyState?: (state: State) => void): Promise<boolean> {
  const ticket = token
  const { key } = current
  if (!key) {
    report(new Error('افتحي القفل لتعديل محتواك الخاص.'))
    return Promise.resolve(false)
  }
  const task = queue.then(async () => {
    const state = await persistedState()
    const stored = state.sealed
    if (!stored || stored.salt !== key.salt || stored.iterations !== key.iterations) {
      throw new Error('تغيّر القفل في نسخة ثانية من التطبيق. افتحيه من جديد.')
    }
    const previous = stored.iv
    const next = vaultDataSchema.parse(await unseal(stored, key, 'vault'))
    apply(next)
    const encrypted = await seal(vaultDataSchema.parse(next), key, 'vault')
    const wrote = await change(state => {
      if (state.sealed?.iv !== previous) throw new Error('تغيّر القفل في نسخة ثانية من التطبيق. افتحيه من جديد.')
      applyState?.(state)
      state.sealed = encrypted
    })
    if (wrote && ticket === token) set(key, next, encrypted.iv)
    return wrote
  }).catch(error => { report(error); return false })
  queue = task.then(() => {})
  return task
}

export function useVault() {
  return useSyncExternalStore(subscribe, () => current)
}

export function useVaultLifecycle() {
  const { state } = useStore()
  const { key } = useVault()
  const { lockMinutes, lockBackground } = state.prefs
  const sealed = state.sealed
  useEffect(() => {
    if (current.key && sealed?.iv !== known) {
      const ticket = token
      void queue.then(async () => {
        const previousKey = current.key
        if (!previousKey || ticket !== token || sealed?.iv === known) return
        if (!sealed || sealed.salt !== previousKey.salt || sealed.iterations !== previousKey.iterations) { lock(); return }
        try {
          const contents = vaultDataSchema.parse(await unseal(sealed, previousKey, 'vault'))
          if (ticket === token) set(previousKey, contents, sealed.iv)
        } catch { lock() }
      })
    }
  }, [sealed, key])
  useEffect(() => {
    if (!key) return
    let last = Date.now()
    let timer: ReturnType<typeof setTimeout>
    const activity = () => {
      last = Date.now()
      clearTimeout(timer)
      timer = setTimeout(lock, lockMinutes * 60000)
    }
    const visibility = () => {
      if (document.hidden && lockBackground || Date.now() - last >= lockMinutes * 60000) lock()
    }
    activity()
    window.addEventListener('pointerdown', activity, { passive: true })
    window.addEventListener('keydown', activity)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', activity)
      window.removeEventListener('keydown', activity)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [key, lockBackground, lockMinutes])
}
