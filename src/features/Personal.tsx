import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { Dialog, Empty, Heading, Progress, Search, Toggle, VaultAccess, useConfirm } from '../components/ui'
import { ar, normalize } from '../content/ar'
import { announce, change, useStore } from '../database/store'
import { LETTER_CATEGORIES, letterSchema, newId, type Letter } from '../database/model'
import { useUpdateGuard } from '../offline/client'
import { changeVault, lock, useVault } from '../security/vault'

function Beads({ active }: { active: number }) {
  const id = useId()
  return <svg className="beads-art" aria-hidden="true" viewBox="0 0 330 218" fill="none">
    <defs><radialGradient id={id} cx=".33" cy=".28" r=".73"><stop stopColor="#93b59c"/><stop offset=".54" stopColor="#497d65"/><stop offset="1" stopColor="#1b4c3e"/></radialGradient></defs>
    <ellipse cx="166" cy="91" rx="119" ry="66" stroke="#a68856" strokeWidth="2"/>
    <ellipse cx="166" cy="91" rx="111" ry="60" fill="#adc7ae" opacity=".12"/>
    {Array.from({ length: 24 }, (_, index) => {
      const theta = Math.PI / 2 + index * Math.PI / 12
      const x = 166 + 118 * Math.cos(theta)
      const y = 91 + 66 * Math.sin(theta)
      return <g key={index} className={active % 24 === index ? 'bead active' : 'bead'}>
        <ellipse cx={x} cy={y + 3} rx="10.3" ry="8.5" fill="#213c25" opacity=".18"/>
        <ellipse cx={x} cy={y} rx="10.6" ry="9.1" fill={active % 24 === index ? '#d7b57a' : 'url(#' + id + ')'} stroke="#2a4d3d" strokeWidth=".5"/>
        <ellipse cx={x - 2.8} cy={y - 2.5} rx="3" ry="2.2" fill="#e1e6cb" opacity=".53"/>
      </g>
    })}
    <path d="M166 159v17m-8-10h16v14h-16z" stroke="#ae8b52" strokeWidth="2"/>
    <path d="M158 178c-3 8-10 18-14 29 11 5 30 5 44 0-5-12-13-21-14-29" fill="#b49058"/>
    <path d="M163 181l-9 28m14-28v29m3-29 10 28" stroke="#ebc888" strokeWidth="2" opacity=".73"/>
  </svg>
}

function Tasbeeh() {
  const { state, ready } = useStore()
  const confirm = useConfirm()
  const [id, setId] = useState(state.dhikr[0]?.id ?? '')
  const [adding, setAdding] = useState(false)
  const [label, setLabel] = useState('')
  const [target, setTarget] = useState(33)
  const [settings, setSettings] = useState(false)
  const sound = useRef<AudioContext | null>(null)
  useEffect(() => () => { if (sound.current) void sound.current.close().catch(() => {}) }, [])
  const current = state.dhikr.find(item => item.id === id) ?? state.dhikr[0]
  function feedback() {
    if (!state.prefs.feedback) return
    if (state.prefs.vibration && typeof navigator.vibrate === 'function') navigator.vibrate(14)
    if (state.prefs.sound && typeof AudioContext === 'function') {
      try {
        const context = sound.current ?? new AudioContext()
        sound.current = context
        void context.resume().then(() => {
          if (context.state !== 'running') return
          const oscillator = context.createOscillator()
          const volume = context.createGain()
          const now = context.currentTime
          oscillator.frequency.value = 348
          volume.gain.setValueAtTime(.045, now)
          volume.gain.exponentialRampToValueAtTime(.001, now + .055)
          oscillator.connect(volume).connect(context.destination)
          oscillator.start()
          oscillator.stop(now + .06)
          oscillator.onended = () => { oscillator.disconnect(); volume.disconnect() }
        }).catch(() => {})
      } catch { /* Visual and persistent feedback remain available. */ }
    }
  }
  async function increment(direction: -1 | 1) {
    if (!current || !ready) return
    if (direction === 1) feedback()
    await change(s => {
      const saved = s.dhikr.find(item => item.id === current.id)
      if (!saved) return false
      saved.count = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, saved.count + direction))
    })
  }
  async function reset() {
    if (!current || !await confirm('تصفير المسبحة', 'رح يرجع عدّاد «' + current.label + '» للصفر.', 'صفّري العدّاد')) return
    await change(s => { const item = s.dhikr.find(item => item.id === current.id); if (item) item.count = 0 })
  }
  return <div className="page-stack tasbeeh">
    <Heading title="المسبحة" subtitle="اذكري الله باللي تيسّر لكِ. الأهداف هنا للتنظيم الشخصي."
      actions={<button className="btn secondary" onClick={() => setAdding(true)} disabled={!ready}><Icon name="plus"/> ذكر جديد</button>}/>
    <label>اختاري الذكر<select value={current?.id ?? ''} onChange={e => setId(e.currentTarget.value)}>
      {state.dhikr.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}
    </select></label>
    {current && <section className="card stack beads-card">
      <h2>{current.label}</h2>
      <button className="beads-touch" type="button" disabled={!ready} onClick={() => void increment(1)} aria-label="أضيفي تسبيحة">
        <Beads active={state.prefs.feedback ? current.count : 0}/><strong aria-live="polite">{ar(current.count)}</strong>
        <span>المسي للعدّ</span>
      </button>
      <Progress label="تقدّم عدّاد الذكر" value={Math.min(current.count, current.target)} max={current.target}/>
      <p className="subtle">الهدف {ar(current.target)} · المتبقّي {ar(Math.max(current.target - current.count, 0))}</p>
      <div className="row wrap">
        <button className="btn secondary" disabled={!ready || !current.count} onClick={() => void increment(-1)}><Icon name="undo"/> تراجع</button>
        <button className="btn secondary" disabled={!ready} onClick={() => { setTarget(current.target); setSettings(true) }}><Icon name="settings"/> تعديل الهدف</button>
        <button className="btn ghost" disabled={!ready || !current.count} onClick={() => void reset()}>تصفير</button>
      </div>
    </section>}
    <div className="card">
      <Toggle label="مؤشرات لمسية وبصرية اختيارية" value={state.prefs.feedback} onChange={value => void change(s => { s.prefs.feedback = value })}/>
      <Toggle label="صوت خفيف عند اللمس" value={state.prefs.sound} disabled={!state.prefs.feedback || typeof AudioContext !== 'function'}
        onChange={value => void change(s => { s.prefs.sound = value })}/>
      <Toggle label="اهتزاز عند اللمس" value={state.prefs.vibration && typeof navigator.vibrate === 'function'}
        disabled={!state.prefs.feedback || typeof navigator.vibrate !== 'function'} description={typeof navigator.vibrate !== 'function' ? 'الاهتزاز غير متاح في هذا المتصفح.' : undefined}
        onChange={value => void change(s => { s.prefs.vibration = value })}/>
    </div>
    {(adding || settings) && <Dialog title={adding ? 'أضيفي ذكرًا' : 'تعديل الهدف'} onClose={() => { setAdding(false); setSettings(false) }}>
      <form className="stack" onSubmit={async event => {
        event.preventDefault()
        if (!Number.isInteger(target) || target < 1 || target > 100000 || adding && !label.trim()) return
        const newCounter = adding ? newId() : ''
        if (await change(s => {
          if (adding) s.dhikr.push({ id: newCounter, label: label.trim(), count: 0, target })
          else { const item = s.dhikr.find(item => item.id === current?.id); if (item) item.target = target }
        })) {
          if (newCounter) setId(newCounter)
          setLabel(''); setAdding(false); setSettings(false); announce('انحفظ العدّاد')
        }
      }}>
        {adding && <label>الذكر<input required maxLength={180} value={label} onChange={e => setLabel(e.currentTarget.value)}/></label>}
        <label>الهدف الشخصي<input required type="number" min="1" max="100000" value={target || ''} onChange={e => setTarget(Number(e.currentTarget.value))}/></label>
        <button type="submit" className="btn primary">احفظي</button>
      </form>
    </Dialog>}
  </div>
}

function LetterEnvelope({ open }: { open: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 300 180" className={'envelope-art' + (open ? ' opened' : '')}>
    <ellipse cx="150" cy="161" rx="115" ry="9" fill="#846c4a" opacity=".17"/>
    <rect x="37" y="39" width="227" height="117" rx="15" fill="#c59e70"/>
    <rect className="envelope-paper" x="60" y="34" width="180" height="105" rx="8" fill="#fff2d8" stroke="#ccb38b" strokeWidth="1.5"/>
    <path className="envelope-flap" d="M38 50q1-10 14-11h195q14 1 16 11l-99 65a25 25 0 0 1-27 0Z" fill="#ddbd90"/>
    <path d="m38 50 99 65-89 37m215-102-99 65 89 37M51 155h198" fill="none" stroke="#ae8658" strokeWidth="1.4"/>
    <path d="M151 99c5-8 15-4 15 3 0 7-9 12-15 17-6-5-15-10-15-17 0-7 10-11 15-3Z" fill="#885147"/>
    <path d="M155 104q5-5 8-2" fill="none" stroke="#c88b79" strokeWidth="1.4"/>
  </svg>
}

function LetterEditor({ letter, encrypted, close }: { letter: Letter; encrypted: boolean; close: () => void }) {
  const [draft, setDraft] = useState(letter)
  const [status, setStatus] = useState('انحفظت المسوّدة')
  const revision = useRef(0)
  useUpdateGuard(true)
  function update<K extends keyof Letter>(property: K, value: Letter[K]) {
    const turn = ++revision.current
    setDraft(current => ({ ...current, [property]: value }))
    setStatus('جاري الحفظ…')
    const edit = (letters: Letter[]) => {
      const current = letters.find(item => item.id === letter.id)
      if (!current) throw new Error('تغيّرت الرسالة في نسخة ثانية من التطبيق.')
      current[property] = value
      letterSchema.parse(current)
    }
    const task = encrypted ? changeVault(vault => edit(vault.letters)) : change(s => {
      if (s.sealed) throw new Error('تم تفعيل القفل في نافذة ثانية. افتحي رسالتكِ من جديد.')
      edit(s.letters)
    })
    void task.then(wrote => { if (turn === revision.current) setStatus(wrote ? 'انحفظت المسوّدة' : 'تعذّر حفظ التغيير') })
  }
  return <div className="card stack letter-paper">
    <div className="row between wrap"><h2>اكتبي رسالتكِ</h2><button className="btn secondary compact" onClick={close}><Icon name="mail"/> أغلقي الرسالة</button></div>
    <label>عنوان الرسالة<input value={draft.title} maxLength={180} onChange={e => update('title', e.currentTarget.value)}/></label>
    <label>موضوع الرسالة<select value={draft.category} onChange={e => update('category', e.currentTarget.value)}>
      {LETTER_CATEGORIES.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <label>نص الرسالة<textarea rows={9} maxLength={12000} value={draft.text} onChange={e => update('text', e.currentTarget.value)}/></label>
    <p role="status" className="subtle">{status}</p>
    <div>
      <Toggle label="رسالة مفضّلة" value={draft.favorite} onChange={value => update('favorite', value)}/>
      <Toggle label="تحققت الأمنية" value={draft.fulfilled} onChange={value => update('fulfilled', value)}/>
    </div>
  </div>
}

function Letters() {
  const { state, ready } = useStore()
  const { key, content } = useVault()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'favorite' | 'fulfilled'>('all')
  const [editing, setEditing] = useState<string>()
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const vaultLocked = Boolean(state.sealed && !key)
  const letters = state.sealed ? content?.letters ?? [] : state.letters
  const selection = letters.find(letter => letter.id === editing)
  const visible = letters.filter(item => normalize(item.title + ' ' + item.text + ' ' + item.category).includes(normalize(query)) &&
    (filter === 'all' || (filter === 'favorite' ? item.favorite : item.fulfilled)))
  useEffect(() => {
    if (vaultLocked) { setEditing(undefined); setQuery('') }
  }, [vaultLocked])
  async function add() {
    if (busy || !ready) return
    setBusy(true)
    const entry: Letter = { id: newId(), title: '', text: '', category: LETTER_CATEGORIES[0], favorite: false, fulfilled: false }
    const saved = state.sealed ? await changeVault(vault => { vault.letters.unshift(entry) }) : await change(s => {
      if (s.sealed) throw new Error('القفل مفعّل. افتحيه ثم أضيفي رسالة.')
      s.letters.unshift(entry)
    })
    setBusy(false)
    if (saved) setEditing(entry.id)
  }
  async function remove(entry: Letter) {
    if (!await confirm('حذف الرسالة', 'رح يتم حذف هذه الرسالة من جهازكِ.', 'احذفي الرسالة')) return
    const saved = state.sealed ? await changeVault(vault => { vault.letters = vault.letters.filter(item => item.id !== entry.id) })
      : await change(s => { s.letters = s.letters.filter(item => item.id !== entry.id) })
    if (saved) { if (editing === entry.id) setEditing(undefined); announce('تمّ حذف الرسالة') }
  }
  return <div className="page-stack letters-view">
    <Heading title="رسالتي إلى الله" subtitle="مساحة شخصية للدعاء والرجاء والامتنان."
      actions={!vaultLocked && <button className="btn primary" disabled={busy || !ready} onClick={() => void add()}><Icon name="plus"/> رسالة جديدة</button>}/>
    <div className="letter-hero card">
      <LetterEnvelope open={Boolean(selection)}/>
      <div className="stack">
        <h2>{vaultLocked ? 'الرسائل تحت القفل' : 'اكتبي اللي بقلبكِ'}</h2>
        <p>الرسائل محفوظة على جهازكِ، وبتقدري تفعّلي تشفيرها بعبارة مرور.</p>
        {key ? <button className="btn secondary" onClick={lock}><Icon name="lock"/> إغلاق القفل</button> : !state.sealed && <VaultAccess compact/>}
      </div>
    </div>
    {vaultLocked ? <VaultAccess/> : <>
      {selection && <LetterEditor key={selection.id} letter={selection} encrypted={Boolean(state.sealed)} close={() => setEditing(undefined)}/>}
      <Search label="ابحثي في رسائلكِ" value={query} onChange={setQuery}/>
      <div className="segmented">
        {([['all', 'كل الرسائل'], ['favorite', 'المفضّلة'], ['fulfilled', 'أمنيات تحققت']] as const).map(([value, label]) =>
          <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      {!visible.length && <Empty title="ما في رسائل بهالعرض" message="افتحي رسالة جديدة واكتبي قد ما بتحبّي." icon="mail"/>}
      {visible.map(item => <article key={item.id} className="card list-row">
        <button className="btn ghost" onClick={() => setEditing(item.id)}><Icon name="mail"/>{item.title || item.category}</button>
        <button className="icon-button" aria-label="حذف الرسالة" onClick={() => void remove(item)}><Icon name="trash"/></button>
      </article>)}
    </>}
  </div>
}

export default function Personal({ letters }: { letters: boolean }) {
  return letters ? <Letters/> : <Tasbeeh/>
}
