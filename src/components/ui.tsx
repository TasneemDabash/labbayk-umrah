import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { href, type Route } from './router'
import { arDate, ar } from '../content/ar'
import type { Source } from '../content/sources'
import { report, useStore } from '../database/store'
import { enableVault, lock, unlock, useVault } from '../security/vault'

export function NavLink({ to, children, className = '', icon, search, label }: {
  to: Route; children?: ReactNode; className?: string; icon?: IconName; search?: string; label?: string
}) {
  return <a className={className} href={href(to, search)} aria-label={label}>
    {icon && <Icon name={icon}/>} {children}
  </a>
}

export function Heading({ title, subtitle, actions, kicker }: {
  title: string; subtitle?: string; actions?: ReactNode; kicker?: string
}) {
  return <header className="page-heading">
    <div>{kicker && <div className="eyebrow">{kicker}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {actions && <div className="heading-actions">{actions}</div>}
  </header>
}

export function Empty({ title, message, icon = 'spark', children }: {
  title: string; message?: string; icon?: IconName; children?: ReactNode
}) {
  return <section className="empty card">
    <div className="tile-icon"><Icon name={icon} size={25}/></div>
    <h2>{title}</h2>{message && <p>{message}</p>}
    {children}
  </section>
}

export function SourceNote({ source, compact = false }: { source: Source; compact?: boolean }) {
  return <div className="source-note">
    <span>{source.name} · <bdi>{source.reference}</bdi></span>
    {source.notes && <small>{source.notes}</small>}
    {source.disputed && <small>توجد أقوال معتبرة مختلفة في المسألة.</small>}
    {!compact && source.verified && <small>تاريخ المراجعة {arDate(new Date(source.verified + 'T12:00:00')).split('،')[0]}</small>}
    {source.url && <a href={source.url} target="_blank" rel="noreferrer noopener">فتح المرجع عند الاتصال <Icon name="left" size={13}/></a>}
  </div>
}

export function Sources({ values }: { values: readonly Source[] }) {
  return <details className="card accordion"><summary>المراجع</summary>
    <div className="stack">{values.map(source => <SourceNote key={source.url ?? source.reference} source={source}/>)}</div>
  </details>
}

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return <div className="progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemax={max} aria-valuemin={0}>
    <span style={{ width: Math.min(100, value / max * 100) + '%' }}/>
  </div>
}

export function Toggle({ label, value, onChange, description, disabled }: {
  label: string; value: boolean; onChange: (value: boolean) => void; description?: string; disabled?: boolean
}) {
  return <label className="toggle">
    <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
    <input type="checkbox" role="switch" checked={value} onChange={event => onChange(event.currentTarget.checked)} disabled={disabled}/>
  </label>
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    const element = ref.current
    return () => element?.close()
  }, [])
  return <dialog ref={ref} className="dialog" aria-label={title}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="dialog-content">
      <div className="row between"><h2>{title}</h2><button className="icon-button" aria-label="إغلاق" onClick={onClose}><Icon name="close"/></button></div>
      {children}
    </div>
  </dialog>
}

type Confirmation = (title: string, body: string, action?: string) => Promise<boolean>
const ConfirmContext = createContext<Confirmation>(async () => false)
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, set] = useState<{ title: string; body: string; action: string; resolve: (value: boolean) => void }>()
  const ask = useCallback<Confirmation>((title, body, action = 'تأكيد') =>
    new Promise(resolve => set({ title, body, action, resolve })), [])
  const answer = (yes: boolean) => { pending?.resolve(yes); set(undefined) }
  return <ConfirmContext.Provider value={ask}>
    {children}
    {pending && <Dialog title={pending.title} onClose={() => answer(false)}>
      <p>{pending.body}</p>
      <div className="row wrap">
        <button className="btn danger" onClick={() => answer(true)}>{pending.action}</button>
        <button className="btn secondary" onClick={() => answer(false)}>إلغاء</button>
      </div>
    </Dialog>}
  </ConfirmContext.Provider>
}
export const useConfirm = () => useContext(ConfirmContext)

export function Search({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="search">
    <Icon name="search"/><span className="sr-only">{label}</span>
    <input type="search" value={value} placeholder={label} maxLength={180} onChange={e => onChange(e.currentTarget.value)}/>
  </label>
}

export function VaultAccess({ action, compact = false }: { action?: () => void; compact?: boolean }) {
  const { state } = useStore()
  const { key } = useVault()
  const [passphrase, setPassphrase] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(!compact)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const success = state.sealed
        ? await unlock(passphrase, state.sealed).then(() => true)
        : await enableVault(passphrase, acknowledged, state.letters)
      if (success) { setPassphrase(''); action?.() }
    } catch (err) {
      if (err instanceof Error) setError(err.message)
      else report(err)
    } finally { setBusy(false) }
  }
  if (key) return <button className="btn secondary compact" onClick={lock}><Icon name="lock"/> إغلاق القفل</button>
  return <div className={compact ? 'stack' : 'card stack'}>
    {compact && !show ? <button className="btn secondary" onClick={() => setShow(true)}><Icon name="lock"/> {state.sealed ? 'افتحي القفل' : 'إعداد قفل الخصوصية'}</button> : (
      <form noValidate className="stack" onSubmit={submit}>
        <div className="row"><Icon name="lock"/><h3>{state.sealed ? 'افتحي القفل' : 'إعداد قفل الخصوصية'}</h3></div>
        {!state.sealed && <p className="muted">تُشفَّر الرسائل والأدعية والأشخاص الخاصّون بعبارة المرور. احتفظي بها بمكان آمن؛ نسيانها قد يمنع الاستعادة.</p>}
        <label>عبارة المرور<input type="password" autoComplete={state.sealed ? 'current-password' : 'new-password'}
          value={passphrase} maxLength={1024} onChange={e => setPassphrase(e.currentTarget.value)}/></label>
        {!state.sealed && <Toggle label="رح أحفظ عبارة المرور في مكان آمن" value={acknowledged} onChange={setAcknowledged}/>}
        {error && <p className="error-text" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy || !passphrase}>{busy ? 'لحظة…' : state.sealed ? 'فتح القفل' : 'تفعيل التشفير'}</button>
      </form>
    )}
  </div>
}

export function CountLabel({ count, total }: { count: number; total: number }) {
  return <span>{ar(count)} من {ar(total)}</span>
}
