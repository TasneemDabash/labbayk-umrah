import { useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { useSwipe } from '../components/hooks'
import { Dialog, Empty, Heading, NavLink, Progress, Search, Toggle, VaultAccess, useConfirm } from '../components/ui'
import { ar, normalize } from '../content/ar'
import { announce, change, useStore } from '../database/store'
import { move, newId, PERSON_CATEGORIES, toggle, TRACKS, type Person, type State } from '../database/model'
import { useUpdateGuard } from '../offline/client'
import { changeVault, useVault } from '../security/vault'

const locations = ['في الطواف', 'في السعي', 'في السجود', 'في المدينة', ''] as const
function defaultPerson(): Person {
  return { id: '', name: '', nickname: '', relationship: '', category: PERSON_CATEGORIES[0], gender: 'neutral',
    prayers: [], notes: '', favorite: false, tracked: [] }
}

function PersonEditor({ entry, priv, close }: { entry: Person; priv: boolean; close: () => void }) {
  const { key } = useVault()
  const [draft, setDraft] = useState(entry)
  const [secret, setSecret] = useState(priv)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useUpdateGuard(true)
  function field<K extends keyof Person>(name: K, value: Person[K]) {
    setDraft(previous => ({ ...previous, [name]: value }))
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!draft.name.trim()) { setError('اكتبي اسم أو لقب الشخص.'); return }
    if (secret && !key) { setError('افتحي قفل الخصوصية قبل الحفظ.'); return }
    const person = { ...draft, id: draft.id || newId(), name: draft.name.trim(),
      nickname: draft.nickname.trim(), prayers: draft.prayers.map(value => value.trim()).filter(Boolean) }
    const update = (items: Person[]) => {
      const index = items.findIndex(item => item.id === person.id)
      if (index < 0) items.push(person)
      else items[index] = person
    }
    setBusy(true)
    const done = secret || priv ? await changeVault(data => {
      if (secret) update(data.people)
      else {
        data.people = data.people.filter(item => item.id !== person.id)
        data.prayers.forEach(item => { item.people = item.people.filter(id => id !== person.id) })
      }
    }, s => {
      if (secret) {
        s.people = s.people.filter(item => item.id !== person.id)
        s.prayers.forEach(item => { item.people = item.people.filter(id => id !== person.id) })
        if (s.personLast === person.id) s.personLast = null
      } else update(s.people)
    }) : await change(s => update(s.people))
    setBusy(false)
    if (done) { announce('انحفظ الشخص في أحبّتي'); close() }
  }
  return <Dialog title={entry.id ? 'تعديل شخص' : 'إضافة شخص'} onClose={close}>
    <form className="stack" onSubmit={e => void submit(e)}>
      <label>الاسم<input value={draft.name} required maxLength={180} onChange={e => field('name', e.currentTarget.value)}/></label>
      <div className="form-grid">
        <label>اللقب (اختياري)<input value={draft.nickname} maxLength={180} onChange={e => field('nickname', e.currentTarget.value)}/></label>
        <label>صلة القرابة أو المعرفة<input value={draft.relationship} maxLength={180} onChange={e => field('relationship', e.currentTarget.value)}/></label>
        <label>التصنيف<select value={draft.category} onChange={e => field('category', e.currentTarget.value)}>
          {PERSON_CATEGORIES.map(item => <option key={item}>{item}</option>)}</select></label>
        <label>صيغة المتابعة<select value={draft.gender} onChange={e => field('gender', e.currentTarget.value as Person['gender'])}>
          <option value="neutral">صيغة عامة</option><option value="female">مؤنّث</option><option value="male">مذكّر</option>
        </select></label>
      </div>
      <fieldset className="stack">
        <legend>أدعية لهذا الشخص</legend>
        {draft.prayers.map((prayer, index) => <div key={index} className="stack">
          <label>الدعاء {ar(index + 1)}<textarea rows={2} value={prayer} maxLength={12000}
            onChange={e => field('prayers', draft.prayers.map((item, order) => order === index ? e.currentTarget.value : item))}/></label>
          <button type="button" className="btn ghost compact" onClick={() => field('prayers', draft.prayers.filter((_, i) => i !== index))}>إزالة هذا الدعاء</button>
        </div>)}
        <button type="button" className="btn secondary" disabled={draft.prayers.length >= 100} onClick={() => field('prayers', [...draft.prayers, ''])}><Icon name="plus"/> أضيفي دعاء</button>
      </fieldset>
      <label>ملاحظات (اختياري)<textarea value={draft.notes} maxLength={12000} rows={3} onChange={e => field('notes', e.currentTarget.value)}/></label>
      <Toggle label="شخص مفضّل" value={draft.favorite} onChange={value => field('favorite', value)}/>
      <Toggle label="شخص خاص ومشفّر" value={secret} onChange={setSecret}/>
      {secret && !key && <VaultAccess compact/>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="btn primary" type="submit" disabled={busy || secret && !key}><Icon name="check"/> احفظي الشخص</button>
    </form>
  </Dialog>
}

export default function People() {
  const { state, ready } = useStore()
  const { content, key } = useVault()
  const confirm = useConfirm()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'favorites'>('all')
  const [privateList, setPrivate] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ person: Person; secret: boolean }>()
  const [prayerIndex, setPrayerIndex] = useState(0)
  const [append, setAppend] = useState(false)
  const [newPrayer, setNewPrayer] = useState('')
  const items = privateList ? content?.people ?? [] : state.people
  const normalized = normalize(query)
  const visible = items.filter(person =>
    (!category || category === person.category) && (filter !== 'pending' || !person.tracked.length) &&
    (filter !== 'favorites' || person.favorite) &&
    (!normalized || normalize([person.name, person.nickname, person.relationship].join(' ')).includes(normalized)),
  )
  const person = items.find(person => person.id === selected)
  const linked = (privateList ? [...content?.prayers ?? [], ...state.prayers] : state.prayers)
    .filter(prayer => person && prayer.people.includes(person.id)).map(prayer => prayer.text)
  const cards = [...person?.prayers ?? [], ...linked]
  const completed = items.filter(person => person.tracked.length > 0).length
  const index = visible.findIndex(person => person.id === selected)
  useUpdateGuard(append)
  useEffect(() => {
    if (!key && privateList) { setSelected(null); setEditor(undefined); setAppend(false); setNewPrayer('') }
  }, [key, privateList])

  function open(id: string) {
    setSelected(id)
    setPrayerIndex(0)
    setAppend(false)
    if (!privateList) void change(draft => { if (draft.personLast === id) return false; draft.personLast = id })
  }
  function close() {
    setSelected(null); setAppend(false); setNewPrayer('')
  }
  function turn(direction: number) {
    if (visible.length > 1 && index >= 0) open(visible[(index + direction + visible.length) % visible.length].id)
  }
  function stepPrayer(step: number) {
    setPrayerIndex(position => (position + step + cards.length) % cards.length)
  }
  const gesture = useSwipe(() => cards.length > 1 ? stepPrayer(-1) : turn(-1), () => cards.length > 1 ? stepPrayer(1) : turn(1))

  function updatePerson(target: string, update: (record: Person) => void) {
    if (privateList) return changeVault(vault => {
      const person = vault.people.find(item => item.id === target)
      if (person) update(person)
    })
    return change(draft => {
      const person = draft.people.find(item => item.id === target)
      if (!person) return false
      update(person)
    })
  }
  function reorder(id: string, offset: -1 | 1) {
    if (privateList) void changeVault(vault => move(vault.people, vault.people.findIndex(item => item.id === id), offset))
    else void change(s => move(s.people, s.people.findIndex(item => item.id === id), offset))
  }
  async function remove(item: Person) {
    if (!await confirm('حذف من أحبّتي', 'رح ينحذف سجل «' + item.name + '» وأدعيته المكتوبة فيه.', 'احذفي الشخص')) return
    const detachPublic = (s: State) => {
      s.people = s.people.filter(p => p.id !== item.id)
      if (s.personLast === item.id) s.personLast = null
      s.prayers.forEach(p => { p.people = p.people.filter(id => id !== item.id) })
    }
    const wrote = privateList ? await changeVault(vault => {
      vault.people = vault.people.filter(p => p.id !== item.id)
      vault.prayers.forEach(p => { p.people = p.people.filter(id => id !== item.id) })
    }) : await change(detachPublic)
    if (wrote) { close(); announce('تمّ الحذف') }
  }
  async function resetTracking() {
    if (!await confirm('تصفير متابعة الدعاء', 'بتنمسح علامات المتابعة من القائمة الحالية، وبتقدري تبدئي المتابعة من جديد.', 'صفّري المتابعة')) return
    if (privateList) await changeVault(vault => { vault.people.forEach(p => { p.tracked = [] }) })
    else await change(s => { s.people.forEach(p => { p.tracked = [] }) })
    announce('أُعيد ضبط المتابعة')
  }
  async function saveNewPrayer(event: FormEvent) {
    event.preventDefault()
    if (!person || !newPrayer.trim()) return
    if (await updatePerson(person.id, record => {
      if (record.prayers.length >= 100) throw new Error('هذه البطاقة فيها ١٠٠ دعاء. اربطي دعاءً من المكتبة أو عدّلي البطاقة.')
      record.prayers.push(newPrayer.trim())
    })) {
      setPrayerIndex(person.prayers.length)
      setAppend(false); setNewPrayer(''); announce('انضاف الدعاء للشخص')
    }
  }
  return <div className="page-stack">
    <Heading title="أحبّتي" subtitle="الأسماء والدعوات اللي بدّك تتذكّريها وإنتِ في العمرة."
      actions={<button className="btn primary" disabled={!ready || privateList && !key} onClick={() => setEditor({ person: defaultPerson(), secret: privateList })}><Icon name="plus"/> إضافة شخص</button>}/>
    <div className="card stack">
      <div className="segmented" aria-label="نوع القائمة">
        <button aria-pressed={!privateList} onClick={() => { setPrivate(false); close() }}>قائمتي</button>
        <button aria-pressed={privateList} onClick={() => { setPrivate(true); close() }}><Icon name="lock" size={16}/> القائمة الخاصة</button>
      </div>
      {(!privateList || key) && items.length > 0 && <>
        <div className="section-head"><h2>متابعة الدعاء</h2><span className="tag">{ar(completed)} من {ar(items.length)}</span></div>
        <Progress value={completed} max={Math.max(items.length, 1)} label="الأشخاص الذين دعوت لهم"/>
        <p className="subtle">علامات الدعاء للتنظيم الشخصي.</p>
        <div className="split">
          <Search value={query} onChange={setQuery} label="ابحثي عن شخص"/>
          <label><span className="sr-only">تصنيف الأشخاص</span><select value={category} onChange={e => setCategory(e.currentTarget.value)}>
            <option value="">كل التصنيفات</option>{PERSON_CATEGORIES.map(item => <option key={item}>{item}</option>)}
          </select></label>
        </div>
        <div className="segmented" aria-label="تصفية الأشخاص">
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل</button>
          <button aria-pressed={filter === 'pending'} onClick={() => setFilter('pending')}>لسه ما دعوت</button>
          <button aria-pressed={filter === 'favorites'} onClick={() => setFilter('favorites')}>المفضّلون</button>
        </div>
        {!privateList && <div className="row wrap">
          <button className="btn ghost compact" disabled={!visible.length} onClick={() => open(visible[Math.floor(Math.random() * visible.length)].id)}><Icon name="spark"/> شخص عشوائي</button>
          {state.personLast && items.some(item => item.id === state.personLast) && <button className="btn ghost compact" onClick={() => { if (state.personLast) open(state.personLast) }}>تابعي من آخر شخص</button>}
        </div>}
      </>}
    </div>
    {privateList && <VaultAccess/>}
    {ready && (!privateList || key) && (!visible.length
      ? items.length > 0
        ? <Empty title="ما في أسماء بتطابق البحث أو التصفية" icon="people">
          <button className="btn secondary" onClick={() => { setQuery(''); setCategory(''); setFilter('all') }}>اعرضي كل الأسماء</button>
        </Empty>
        : privateList
          ? <Empty title="القائمة الخاصة فاضية" icon="people" message="أضيفي شخصًا وأدعيته من زر «إضافة شخص»."/>
          : <Empty title="قائمة أحبّتي على هالجهاز فاضية" icon="people"
            message="إذا عندك ملف أحبّتي، استورديه من الملفات عشان تظهر الأسماء والأدعية هون.">
            <NavLink to="backup" search="from=people" className="btn primary" icon="folder">استوردي قائمة أحبّتي</NavLink>
          </Empty>
      : <div className="split">{visible.map((item, order) => <article className="card stack person-entry" key={item.id}>
        <div className="list-row">
          <button className="person-open" onClick={() => open(item.id)}>
            <span className="tile-icon"><Icon name="people"/></span>
            <span><strong>{item.name}</strong><small>{[item.nickname, item.relationship || item.category].filter(Boolean).join(' · ')}</small></span>
          </button>
          <button className="icon-button" aria-label={'مفضّل، ' + item.name} aria-pressed={item.favorite}
            onClick={() => void updatePerson(item.id, p => { p.favorite = !p.favorite })}><Icon name="heart"/></button>
        </div>
        <div className="row between wrap">
          <span className="subtle">{ar(item.prayers.length)} أدعية {item.tracked.length ? '· متابعة محفوظة' : ''}</span>
          <div className="row">
            <button className="icon-button" aria-label="حرّكي الشخص للأعلى" disabled={items[0]?.id === item.id} onClick={() => reorder(item.id, -1)}><Icon name="right" className="turn-up"/></button>
            <button className="icon-button" aria-label="حرّكي الشخص للأسفل" disabled={items.at(-1)?.id === item.id} onClick={() => reorder(item.id, 1)}><Icon name="right" className="turn-down"/></button>
            <span className="sr-only">الشخص {ar(order + 1)}</span>
          </div>
        </div>
      </article>)}</div>)}
    <div className="row wrap">
      {completed > 0 && <button className="btn ghost" onClick={() => void resetTracking()}><Icon name="rotate"/> تصفير المتابعة</button>}
      <NavLink to="backup" className="btn ghost" icon="folder">استيراد وتصدير الأسماء والأدعية</NavLink>
    </div>
    {person && (!privateList || key) && <Dialog title={person.name} onClose={close}>
      <p className="subtle">{[person.nickname, person.category, person.relationship].filter(Boolean).join(' · ')}</p>
      <div className="person-card-reading" {...gesture}>
        {cards.length ? <><p className="reading">{cards[Math.min(cards.length - 1, prayerIndex)]}</p>
          <div className="row between wrap">
            <button className="btn ghost compact" disabled={cards.length < 2} onClick={() => stepPrayer(-1)}><Icon name="right"/> دعاء سابق</button>
            <span className="subtle">{ar(prayerIndex + 1)} من {ar(cards.length)}</span>
            <button className="btn ghost compact" disabled={cards.length < 2} onClick={() => stepPrayer(1)}>الدعاء التالي<Icon name="left"/></button>
          </div></> : <p className="muted">أضيفي دعاء لهذا الشخص.</p>}
      </div>
      {person.notes && <p className="preserve-lines">{person.notes}</p>}
      <details className="accordion">
        <summary>متابعة الدعاء</summary>
        {TRACKS.map((track, index) => <Toggle key={track}
          label={'دعوتُ ' + (person.gender === 'female' ? 'لها ' : person.gender === 'male' ? 'له ' : '') + locations[index]}
          value={person.tracked.includes(track)} onChange={() => void updatePerson(person.id, p => { p.tracked = toggle(p.tracked, track) })}/>)}
      </details>
      {append && <form className="stack" onSubmit={e => void saveNewPrayer(e)}>
        <label>دعاء جديد<textarea value={newPrayer} required maxLength={12000} onChange={e => setNewPrayer(e.currentTarget.value)}/></label>
        <button className="btn primary" type="submit">احفظي الدعاء</button>
      </form>}
      <div className="row wrap">
        <button className="btn secondary compact" onClick={() => setAppend(!append)}><Icon name="plus"/> أضيفي دعاءً</button>
        <button className="btn secondary compact" onClick={() => { setEditor({ person, secret: privateList }); close() }}>تعديل</button>
        <button className="btn danger compact" onClick={() => void remove(person)}><Icon name="trash"/> حذف</button>
      </div>
      <div className="row between wrap rule-top">
        <button className="btn ghost compact" disabled={visible.length < 2 || index < 0} onClick={() => turn(-1)}><Icon name="right"/> الشخص السابق</button>
        <button className="btn ghost compact" disabled={visible.length < 2 || index < 0} onClick={() => turn(1)}>الشخص التالي <Icon name="left"/></button>
      </div>
    </Dialog>}
    {editor && (!editor.secret || key) && <PersonEditor entry={editor.person} priv={editor.secret} close={() => setEditor(undefined)}/>}
  </div>
}
