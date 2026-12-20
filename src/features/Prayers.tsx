import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { useAutoScroll, useReadings, useSwipe } from '../components/hooks'
import { copyText, shareText } from '../components/files'
import { params } from '../components/router'
import { Dialog, Empty, Heading, NavLink, Search, SourceNote, Toggle, VaultAccess, useConfirm } from '../components/ui'
import { ar, normalize } from '../content/ar'
import { categories, kinds, personalReading, type Reading } from '../content/prayers'
import { announce, change, report, useStore } from '../database/store'
import { DEFAULT_PLAN, move, newId, PLAN_NOTE, toggle, unique, type Prayer, type State } from '../database/model'
import { useUpdateGuard } from '../offline/client'
import { changeVault, useVault } from '../security/vault'

type View = 'all' | 'favorites' | 'personal' | 'recent' | 'private'

function personalDraft(): Prayer {
  return { id: '', title: '', text: '', category: 'أدعيتي الخاصة', people: [] }
}

function prune(s: State, id: string) {
  s.favorites = s.favorites.filter(item => item !== id)
  s.recent = s.recent.filter(item => item !== id)
  s.read = s.read.filter(item => item !== id)
  s.plan.forEach(item => { item.prayers = item.prayers.filter(prayer => prayer !== id) })
  s.saiList = s.saiList.filter(item => item !== id)
}

function PrayerPlan({ readings }: { readings: Reading[] }) {
  const { state, ready } = useStore()
  const confirm = useConfirm()
  const [selected, setSelected] = useState(0)
  const [choice, setChoice] = useState('')
  const [saiChoice, setSaiChoice] = useState('')
  const lista = [...state.prayers.map(p => personalReading(p)), ...readings]
  const item = state.plan[selected]
  const [label, setLabel] = useState(item.label)
  useEffect(() => { setLabel(item.label) }, [item.label, selected])
  const choices = (list: string[]) => lista.filter(p => !list.includes(p.id))
  function selection(value: string, setValue: (value: string) => void, existing: string[], label: string) {
    return <label>{label}<select value={value} onChange={e => setValue(e.currentTarget.value)}>
      <option value="">اختاري دعاءً…</option>{choices(existing).map(p => <option value={p.id} key={p.id}>{p.title}</option>)}
    </select></label>
  }
  function ordered(list: string[], draftList: (s: State) => string[], label: string) {
    return list.length ? <ol className="ordering-list" aria-label={label}>{list.map((id, index) => <li key={id} className="list-row">
      <span>{lista.find(p => p.id === id)?.title ?? 'دعاء محفوظ'}</span>
      <div className="row wrap">
        <button type="button" className="icon-button" aria-label="حرّكي الدعاء للأعلى" disabled={index === 0}
          onClick={() => void change(s => { const ids = draftList(s); move(ids, ids.indexOf(id), -1) })}><Icon name="right" className="turn-up"/></button>
        <button type="button" className="icon-button" aria-label="حرّكي الدعاء للأسفل" disabled={index === list.length - 1}
          onClick={() => void change(s => { const ids = draftList(s); move(ids, ids.indexOf(id), 1) })}><Icon name="right" className="turn-down"/></button>
        <button type="button" className="icon-button" aria-label="إزالة الدعاء من الخطة" onClick={() => void change(s => {
          const ids = draftList(s); const index = ids.indexOf(id); if (index >= 0) ids.splice(index, 1)
        })}><Icon name="close"/></button>
      </div>
    </li>)}</ol> : <p className="muted">رح تظهر أدعية من المكتبة إلى أن تضيفي اختياراتكِ.</p>
  }
  return <div className="page-stack">
    <Heading title="خطة الدعاء" subtitle={PLAN_NOTE} actions={<NavLink to="prayers" className="btn secondary" icon="hands">مكتبة الدعاء</NavLink>}/>
    <section className="card stack">
      <Toggle label="تفعيل تنظيم أدعية الطواف" value={state.planEnabled} onChange={enabled => void change(s => { s.planEnabled = enabled })} disabled={!ready}/>
      <Toggle label="تأكيد الشوط بالضغط المطوّل" value={state.prefs.hold} onChange={enabled => void change(s => { s.prefs.hold = enabled })} disabled={!ready}
        description="يُضاف الشوط بعد تثبيت الضغط لحوالي ثلثي ثانية."/>
      <div className="segmented" aria-label="اختاري شوطًا">{state.plan.map((_, index) => <button key={index} aria-label={'الشوط ' + ar(index + 1)}
        aria-pressed={selected === index} onClick={() => { setSelected(index); setChoice('') }}>{ar(index + 1)}</button>)}</div>
      <label>عنوان الشوط {ar(selected + 1)}<input value={label} maxLength={180} onChange={e => setLabel(e.currentTarget.value)}
        onBlur={() => { if (label !== item.label) void change(s => { s.plan[selected].label = label.trim() }) }}/></label>
      <button className="btn secondary" disabled={!ready} onClick={() => void change(s => { s.plan[selected].label = label.trim() }).then(ok => { if (ok) announce('انحفظ عنوان الشوط') })}>حفظ العنوان</button>
      {ordered(item.prayers, s => s.plan[selected].prayers, 'أدعية الشوط')}
      {selection(choice, setChoice, item.prayers, 'اختاري دعاءً للطواف')}
      <button className="btn secondary" disabled={!ready || !choice} onClick={() => {
        void change(s => { s.plan[selected].prayers = unique([...s.plan[selected].prayers, choice]) })
        setChoice('')
      }}><Icon name="plus"/> أضيفي للشوط</button>
      <button className="btn ghost" onClick={async () => {
        if (await confirm('استعادة الخطة المقترحة', 'رح ترجع العناوين المقترحة وتنفكّ روابط الأدعية من الأشواط.', 'استعادة')) {
          void change(s => { s.plan = DEFAULT_PLAN.map(label => ({ label, prayers: [] })) })
        }
      }}>استعادة الخطة المقترحة</button>
    </section>
    <section className="card stack">
      <h2>قائمة قراءة السعي</h2>
      {ordered(state.saiList, s => s.saiList, 'أدعية السعي')}
      {selection(saiChoice, setSaiChoice, state.saiList, 'اختاري دعاءً للسعي')}
      <button className="btn secondary" disabled={!ready || !saiChoice} onClick={() => {
        void change(s => { s.saiList = unique([...s.saiList, saiChoice]) })
        setSaiChoice('')
      }}><Icon name="plus"/> أضيفي للسعي</button>
    </section>
  </div>
}

function PrayerEditor({ value, isPrivate, categoriesList, close }: {
  value: Prayer; isPrivate: boolean; categoriesList: string[]; close: () => void
}) {
  const { state } = useStore()
  const { key, content } = useVault()
  const [draft, setDraft] = useState(value)
  const [secret, setSecret] = useState(isPrivate)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useUpdateGuard(true)
  const people = secret ? [...state.people, ...(content?.people ?? [])] : state.people
  const visibleCategories = categoriesList.filter(item => item !== 'أسراري' || secret)
  if (isPrivate && !key) return <Dialog title="القفل مغلق" onClose={close}><p>افتحي القفل للرجوع إلى دعائكِ الخاص.</p><button className="btn secondary" onClick={close}>إغلاق</button></Dialog>
  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!draft.title.trim() || !draft.text.trim()) { setError('اكتبي عنوان ونص الدعاء.'); return }
    if (secret && !key) { setError('افتحي قفل الخصوصية قبل الحفظ.'); return }
    const entry = { ...draft, id: draft.id || newId(), title: draft.title.trim(), text: draft.text.trim(),
      category: secret ? 'أسراري' : draft.category === 'أسراري' ? 'أدعيتي الخاصة' : draft.category,
      people: draft.people.filter(id => people.some(person => person.id === id)) }
    setSaving(true)
    const savePublic = (s: State) => {
      const index = s.prayers.findIndex(item => item.id === entry.id)
      if (index >= 0) s.prayers[index] = entry
      else s.prayers.unshift(entry)
    }
    const saved = secret || isPrivate ? await changeVault(vault => {
      const previous = vault.prayers.findIndex(item => item.id === entry.id)
      if (secret) {
        if (previous >= 0) vault.prayers[previous] = entry
        else vault.prayers.unshift(entry)
      } else vault.prayers = vault.prayers.filter(item => item.id !== entry.id)
    }, s => {
      if (secret) { s.prayers = s.prayers.filter(item => item.id !== entry.id); prune(s, entry.id) }
      else savePublic(s)
    }) : await change(savePublic)
    setSaving(false)
    if (saved) { announce('انحفظ الدعاء'); close() }
  }
  return <Dialog title={draft.id ? 'تعديل دعاء' : 'إضافة دعاء'} onClose={close}>
    <form className="stack" onSubmit={event => void save(event)}>
      <label>عنوان الدعاء<input required maxLength={180} value={draft.title} onChange={e => setDraft({ ...draft, title: e.currentTarget.value })}/></label>
      <label>نص الدعاء<textarea required maxLength={12000} rows={5} value={draft.text} onChange={e => setDraft({ ...draft, text: e.currentTarget.value })}/></label>
      {!secret && <label>التصنيف<select value={draft.category} onChange={e => setDraft({ ...draft, category: e.currentTarget.value })}>
        {visibleCategories.map(category => <option key={category}>{category}</option>)}
      </select></label>}
      <Toggle label="دعاء خاص ومشفّر" value={secret} onChange={setSecret}/>
      {secret && !key && <VaultAccess compact/>}
      {people.length > 0 && <details className="accordion">
        <summary>اربطي الدعاء بأحبّتكِ</summary>
        {people.map(person => <label key={person.id} className="check-row">
          {person.name}<input type="checkbox" checked={draft.people.includes(person.id)} onChange={() => setDraft({ ...draft, people: toggle(draft.people, person.id) })}/>
        </label>)}
      </details>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="btn primary" disabled={saving || secret && !key} type="submit"><Icon name="check"/> {saving ? 'جاري الحفظ…' : 'احفظي الدعاء'}</button>
    </form>
  </Dialog>
}

export default function Prayers({ plan, path }: { plan: boolean; path: string }) {
  const { state, ready } = useStore()
  const { content, key } = useVault()
  const confirm = useConfirm()
  const readings = useReadings()
  const parameters = params(path)
  const [view, setView] = useState<View>(parameters.get('view') === 'favorites' ? 'favorites' : 'all')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState<string | null>(parameters.get('read'))
  const [editing, setEditing] = useState<{ item: Prayer; secret: boolean }>()
  const [custom, setCustom] = useState(false)
  const [customName, setCustomName] = useState('')
  const [fontLarge, setFontLarge] = useState(true)
  const [scroll, setScroll] = useState(false)
  const [speed, setSpeed] = useState(28)
  const [addTo, setAddTo] = useState(false)
  const [slot, setSlot] = useState(0)
  const [limit, setLimit] = useState(24)
  const body = useRef<HTMLDivElement>(null)
  const privateView = view === 'private'
  const availableCategories = unique([...categories, ...state.categories])
  useEffect(() => {
    const next = params(path)
    if (next.get('read')) setSelected(next.get('read'))
    if (next.get('view') === 'favorites') setView('favorites')
  }, [path])
  useEffect(() => {
    if (!key) {
      setEditing(value => value?.secret ? undefined : value)
    }
  }, [key])
  const entries = useMemo(() => [...state.prayers.map(p => personalReading(p)), ...readings], [state.prayers, readings])
  const visible = useMemo(() => {
    const normalized = normalize(query)
    const initial = privateView ? (content?.prayers ?? []).map(p => personalReading(p, true)) : entries
    return initial.filter(p => {
      if (!privateView && view === 'favorites' && !state.favorites.includes(p.id)) return false
      if (!privateView && view === 'recent' && !state.recent.includes(p.id)) return false
      if (view === 'personal' && p.kind !== 'personal') return false
      if (category === 'القرآن الكريم' && p.kind !== 'quran') return false
      if (category === 'الأدعية النبوية الصحيحة' && p.kind !== 'sunnah') return false
      if (category && !['القرآن الكريم', 'الأدعية النبوية الصحيحة'].includes(category) && p.category !== category) return false
      return !normalized || normalize(p.title + ' ' + p.text + ' ' + p.category).includes(normalized)
    }).sort((a, b) => view === 'recent' ? state.recent.indexOf(a.id) - state.recent.indexOf(b.id) : 0)
  }, [query, privateView, content?.prayers, entries, view, state.favorites, state.recent, category])
  const current = (privateView ? visible : entries).find(item => item.id === selected)
  const readerList = current && visible.some(item => item.id === current.id) ? visible : entries
  const index = readerList.findIndex(item => item.id === selected)
  useEffect(() => {
    if (!current || current.private || state.recent[0] === current.id) return
    void change(s => {
      if (s.recent[0] === current.id) return false
      s.recent = [current.id, ...s.recent.filter(id => id !== current.id)].slice(0, 75)
    })
  }, [current, state.recent])
  useEffect(() => { if (body.current) body.current.scrollTop = 0; setScroll(false) }, [selected])
  useAutoScroll(body, scroll, speed, () => setScroll(false))
  function turn(offset: number) {
    if (readerList.length > 1 && index >= 0) setSelected(readerList[(index + offset + readerList.length) % readerList.length].id)
  }
  const gesture = useSwipe(() => turn(-1), () => turn(1), () => setScroll(false))
  if (plan) return <PrayerPlan readings={readings}/>
  const switchView = (next: View) => { setView(next); setCategory(''); setQuery(''); setSelected(null); setLimit(24) }
  const open = (id: string) => { setSelected(id); setAddTo(false) }
  const close = () => { setSelected(null); setScroll(false); setAddTo(false) }
  const edit = (entry: Reading) => {
    const item = (entry.private ? content?.prayers : state.prayers)?.find(p => p.id === entry.id)
    if (item) setEditing({ item, secret: Boolean(entry.private) })
  }
  async function remove(entry: Reading) {
    if (!await confirm('حذف الدعاء', 'رح ينحذف الدعاء «' + entry.title + '» من مكتبتكِ.', 'احذفي الدعاء')) return
    const done = entry.private ? await changeVault(vault => { vault.prayers = vault.prayers.filter(item => item.id !== entry.id) })
      : await change(s => { s.prayers = s.prayers.filter(item => item.id !== entry.id); prune(s, entry.id) })
    if (done) { close(); announce('تمّ حذف الدعاء') }
  }
  async function duplicate(entry: Reading) {
    const record = { ...personalDraft(), title: ('نسخة من ' + entry.title).slice(0, 180), text: entry.text,
      category: entry.private ? 'أسراري' : 'أدعيتي الخاصة' }
    setEditing({ item: record, secret: Boolean(entry.private) })
  }
  async function saveCategory(e: FormEvent) {
    e.preventDefault()
    const name = customName.trim()
    if (!name) return
    if (availableCategories.some(item => normalize(item) === normalize(name))) { report(new Error('هذا التصنيف موجود.')); return }
    if (await change(draft => { draft.categories = unique([...draft.categories, name]) })) {
      setCustom(false); setCustomName(''); setCategory(name); setView('all'); announce('انحفظ التصنيف')
    }
  }
  function favorite(entry: Reading) {
    if (entry.private) void changeVault(data => {
      const prayer = data.prayers.find(item => item.id === entry.id)
      if (prayer) prayer.favorite = !prayer.favorite
    })
    else void change(draft => { draft.favorites = toggle(draft.favorites, entry.id) })
  }
  function reorder(id: string, offset: -1 | 1) {
    if (privateView) void changeVault(draft => move(draft.prayers, draft.prayers.findIndex(item => item.id === id), offset))
    else void change(draft => move(draft.prayers, draft.prayers.findIndex(item => item.id === id), offset))
  }
  return <div className="page-stack">
    <Heading title="أدعيتي" subtitle="ادعي بما في قلبكِ، أو اختاري دعاءً من المكتبة."
      actions={<button className="btn primary" disabled={!ready || privateView && !key} onClick={() => setEditing({ item: personalDraft(), secret: privateView })}><Icon name="plus"/> إضافة دعاء</button>}/>
    <div className="card stack prayer-filters">
      <div className="segmented" aria-label="عرض الأدعية">
        {([['all', 'الكل'], ['favorites', 'المفضّلة'], ['personal', 'أدعيتي الخاصة'], ['recent', 'قُرئت مؤخرًا'], ['private', 'أسراري']] as const)
          .map(([key, label]) => <button key={key} aria-pressed={view === key} onClick={() => switchView(key)}>{label}</button>)}
      </div>
      {(!privateView || key) && <>
        <div className="split">
          <Search value={query} onChange={text => { setQuery(text); setLimit(24) }} label="ابحثي في الأدعية"/>
          {!privateView && <label className="select-field"><span className="sr-only">التصنيف</span><select value={category} onChange={e => {
            setCategory(e.currentTarget.value); setLimit(24)
          }}><option value="">كل التصنيفات</option>{availableCategories.filter(item => item !== 'أسراري').map(item => <option key={item}>{item}</option>)}</select></label>}
        </div>
        <div className="row wrap">
          {!privateView && <button className="btn ghost compact" onClick={() => {
            const pool = visible.length ? visible : entries
            if (pool.length) open(pool[Math.floor(Math.random() * pool.length)].id)
          }}><Icon name="spark"/> دعاء عشوائي</button>}
          {!privateView && <button className="btn ghost compact" disabled={!ready} onClick={() => setCustom(true)}><Icon name="plus"/> تصنيف جديد</button>}
          <NavLink to="plan" className="btn ghost compact" icon="route">خطة الدعاء</NavLink>
        </div>
      </>}
    </div>
    {privateView && <VaultAccess/>}
    {(!privateView || key) && <>
      <p className="subtle">{ar(visible.length)} دعاء</p>
      {!visible.length ? <Empty title="ما في أدعية بهالعرض" message={privateView ? 'أضيفي أول دعاء خاص.' : 'جرّبي بحثًا ثانيًا أو أضيفي دعاء من كتابتكِ.'} icon="hands"/>
        : <div className="prayer-grid">{visible.slice(0, limit).map(entry => <article className="card prayer-card" key={entry.id}>
          <button className="prayer-open" onClick={() => open(entry.id)}>
            <span className="eyebrow">{kinds[entry.kind]}</span><strong>{entry.title}</strong>
            <span className="prayer-preview">{entry.text}</span>
          </button>
          <div className="row wrap prayer-card-actions">
            <button className="icon-button" aria-label={'مفضّلة، ' + entry.title} aria-pressed={entry.private ? !!entry.favorite : state.favorites.includes(entry.id)} onClick={() => favorite(entry)}><Icon name="heart"/></button>
            {entry.kind === 'personal' && (view === 'personal' || privateView) && <>
              <button className="icon-button" aria-label="ترتيب للأعلى" disabled={(entry.private ? content?.prayers[0] : state.prayers[0])?.id === entry.id} onClick={() => reorder(entry.id, -1)}><Icon name="right" className="turn-up"/></button>
              <button className="icon-button" aria-label="ترتيب للأسفل" disabled={(entry.private ? content?.prayers.at(-1) : state.prayers.at(-1))?.id === entry.id} onClick={() => reorder(entry.id, 1)}><Icon name="right" className="turn-down"/></button>
            </>}
            {(entry.private ? entry.read : state.read.includes(entry.id)) && <span className="eyebrow"><Icon name="check" size={15}/> مقروء</span>}
          </div>
        </article>)}</div>}
      {visible.length > limit && <button className="btn secondary" onClick={() => setLimit(limit + 24)}>عرض المزيد من الأدعية</button>}
    </>}
    {current && (!current.private || key) && <Dialog title={current.title} onClose={close}>
      <div className="reader-tools row wrap">
        <span className="tag">{kinds[current.kind]}</span>
        <button className="btn secondary compact" aria-pressed={fontLarge} onClick={() => setFontLarge(!fontLarge)}>قراءة بخط كبير</button>
        <button className="btn secondary compact" aria-pressed={scroll} onClick={() => setScroll(!scroll)}>{scroll ? 'إيقاف التمرير' : 'تمرير تلقائي'}</button>
      </div>
      {scroll && <label>سرعة التمرير<input type="range" min="10" max="95" value={speed} step="5" onChange={e => setSpeed(Number(e.currentTarget.value))}/></label>}
      <div ref={body} className={'reading reader-body' + (current.kind === 'quran' ? ' quran-text' : '') + (fontLarge ? ' reading-large' : '')} tabIndex={0} onWheel={() => setScroll(false)} {...gesture}>{current.text}</div>
      <SourceNote source={current.source}/>
      <div className="row between wrap">
        <button className="btn ghost compact" disabled={readerList.length < 2} onClick={() => turn(-1)}><Icon name="right"/> السابق</button>
        <button className="btn ghost compact" disabled={readerList.length < 2} onClick={() => turn(1)}>التالي <Icon name="left"/></button>
      </div>
      <div className="row wrap">
        <button className="icon-button" aria-label="حفظ بالمفضّلة" aria-pressed={current.private ? !!current.favorite : state.favorites.includes(current.id)} onClick={() => favorite(current)}><Icon name="heart"/></button>
        <button className="btn secondary compact" aria-pressed={current.private ? !!current.read : state.read.includes(current.id)} onClick={() => {
          if (current.private) void changeVault(vault => {
            const item = vault.prayers.find(item => item.id === current.id)
            if (item) item.read = !item.read
          })
          else void change(s => { s.read = toggle(s.read, current.id) })
        }}>علّمي كمقروء</button>
        {!current.private && <>
          <button className="btn secondary compact" onClick={() => void copyText(current.text).catch(report)}><Icon name="copy"/> نسخ</button>
          <button className="btn secondary compact" onClick={() => void shareText(current.title, current.text).catch(report)}>مشاركة</button>
          <button className="btn secondary compact" onClick={() => setAddTo(!addTo)}>أضيفي لخطة الدعاء</button>
        </>}
        <button className="btn secondary compact" onClick={() => { void duplicate(current); close() }}>اعملي نسخة</button>
        {current.kind === 'personal' && <>
          <button className="btn secondary compact" onClick={() => { edit(current); close() }}>تعديل</button>
          <button className="btn danger compact" onClick={() => void remove(current)}><Icon name="trash"/> حذف</button>
        </>}
      </div>
      {addTo && !current.private && <div className="stack rule-top">
        <p className="subtle">{PLAN_NOTE}</p>
        <label>شوط الطواف<select value={slot} onChange={e => setSlot(Number(e.currentTarget.value))}>
          {state.plan.map((item, i) => <option value={i} key={i}>{ar(i + 1)} · {item.label}</option>)}</select></label>
        <div className="row wrap">
          <button className="btn primary compact" onClick={() => void change(s => {
            s.plan[slot].prayers = unique([...s.plan[slot].prayers, current.id]); s.planEnabled = true
          }).then(ok => { if (ok) announce('انضاف الدعاء للطواف') })}>أضيفي للطواف</button>
          <button className="btn secondary compact" onClick={() => void change(s => { s.saiList = unique([...s.saiList, current.id]) }).then(ok => { if (ok) announce('انضاف الدعاء للسعي') })}>أضيفي للسعي</button>
        </div>
      </div>}
    </Dialog>}
    {editing && (!editing.secret || key) && <PrayerEditor value={editing.item} isPrivate={editing.secret}
      categoriesList={availableCategories} close={() => setEditing(undefined)}/>}
    {custom && <Dialog title="تصنيف جديد" onClose={() => setCustom(false)}><form className="stack" onSubmit={e => void saveCategory(e)}>
      <label>اسم التصنيف<input maxLength={180} required value={customName} onChange={e => setCustomName(e.currentTarget.value)}/></label>
      <button type="submit" className="btn primary">احفظي التصنيف</button>
    </form></Dialog>}
  </div>
}
