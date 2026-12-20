import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { KaabaArt } from '../components/Art'
import { Icon } from '../components/Icon'
import { useReadings, useWakeLock } from '../components/hooks'
import { go, umrahSearch } from '../components/router'
import { CountLabel, NavLink, Sources, useConfirm } from '../components/ui'
import { ar } from '../content/ar'
import { walkingGuidance } from '../content/guide'
import { personalReading } from '../content/prayers'
import { sources } from '../content/sources'
import { change, announce, useStore } from '../database/store'
import {
  confirmCount, findUmrah, PLAN_NOTE, rememberUmrah, saiDirection, sessionFor, TOTAL, umrahLabel,
  type CountKind, type SessionKind,
} from '../database/model'
import { useUpdateGuard } from '../offline/client'
import { profile } from '../profiles/profile'

function HoldButton({ active, disabled, children, onConfirm }: {
  active: boolean; disabled: boolean; children: string; onConfirm: () => void
}) {
  const confirm = useConfirm()
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const press = useRef<{ x: number; y: number } | undefined>(undefined)
  const [holding, setHolding] = useState(false)
  const lastMode = useRef(onConfirm)
  lastMode.current = onConfirm
  function cancel() {
    if (timeout.current !== null) clearTimeout(timeout.current)
    timeout.current = null
    press.current = undefined
    setHolding(false)
  }
  useEffect(() => {
    function hidden() {
      if (document.hidden) cancel()
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      if (timeout.current !== null) clearTimeout(timeout.current)
    }
  }, [])
  function start(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || !active || !event.isPrimary || event.button !== 0) return
    press.current = { x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    setHolding(true)
    timeout.current = setTimeout(() => { cancel(); lastMode.current() }, 650)
  }
  async function tap(event: MouseEvent) {
    if (!active) onConfirm()
    else if (event.detail === 0 && await confirm('تأكيد إتمام الشوط', 'أكّدي تسجيل الشوط في العدّاد.', children)) onConfirm()
  }
  return <button className={'btn primary count-action' + (holding ? ' holding' : '')} disabled={disabled}
    onPointerDown={start} onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onPointerMove={event => {
      const point = press.current
      if (point && Math.hypot(point.x - event.clientX, point.y - event.clientY) > 19) cancel()
    }} onClick={event => void tap(event)} aria-describedby={active ? 'hold-help' : undefined}>
    <span><Icon name="check"/> {children}</span>
  </button>
}

function SaiPath({ count }: { count: number }) {
  return <div className="sai-path" data-direction={count === TOTAL ? 'done' : count % 2 ? 'return' : 'out'}>
    <svg aria-hidden="true" viewBox="0 0 420 97" fill="none" preserveAspectRatio="xMidYMid meet">
      <path d="m5 85 58-64 25 23 16-15 34 56m144 0 39-53 18 16 22-26 56 63" fill="currentColor" opacity=".16"/>
      <path d="M64 72h293" stroke="currentColor" strokeWidth="2" strokeDasharray="8 9" opacity=".49"/>
      <circle cx="64" cy="72" r="7" fill="currentColor"/><circle cx="357" cy="72" r="7" fill="currentColor"/>
      <circle className="sai-marker" cx={count === TOTAL ? 64 : 209} cy="72" r="11" fill="#ca9f55"/>
    </svg>
    <div className="row between"><strong>الصفا</strong><span aria-hidden="true">{count === TOTAL ? '✓' : count % 2 ? '→' : '←'}</span><strong>المروة</strong></div>
  </div>
}

export default function Live({ kind, mode, umrahId }: { kind: CountKind; mode: SessionKind; umrahId: string | null }) {
  const { state, ready } = useStore()
  const { prefs } = state
  const [prayerCursor, setCursor] = useState(0)
  const [favoritesOnly, setFavorites] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const live = useRef(false)
  const readings = useReadings()
  const confirm = useConfirm()
  const session = sessionFor(state, mode, umrahId) ?? state[mode]
  const counter = session[kind]
  const practice = mode === 'practice'
  const tawaf = kind === 'tawaf'
  const finished = counter.count >= TOTAL
  const direction = saiDirection(counter.count)
  const wake = useWakeLock((prefs.wake || prefs.theme === 'haram') && !counter.paused && !finished && !practice)
  useUpdateGuard(true)

  const plan = tawaf && state.planEnabled ? state.plan[Math.min(counter.count, TOTAL - 1)] : undefined
  const ids = tawaf ? plan?.prayers ?? [] : state.saiList
  const publicReadings = [...state.prayers.map(item => personalReading(item)), ...readings]
  const planned = ids.map(id => publicReadings.find(item => item.id === id)).filter(item => item !== undefined)
  const defaults = (tawaf ? ['q-dunya', 'h-good', 'h-ease', 'h-master'] : ['h-safa', 'q-accept', 'h-health', 'h-calm'])
    .map(id => readings.find(item => item.id === id)).filter(item => item !== undefined)
  const selectedList = favoritesOnly ? publicReadings.filter(item => state.favorites.includes(item.id)) : planned.length ? planned : defaults
  const prayer = selectedList.length ? selectedList[prayerCursor % selectedList.length] : undefined
  const people = state.people.filter(person => !person.tracked.includes(kind))
  const person = people.length ? people[Math.min(counter.count, 6) % people.length] : undefined
  const buttonLabel = tawaf ? 'أتممتُ الشوط' : 'وصلتُ إلى ' + direction.to

  async function count() {
    if (live.current || busy || !ready || finished || counter.paused) return
    live.current = true
    setBusy(true)
    const allowed = await change(draft => {
      const saved = sessionFor(draft, mode, umrahId)?.[kind]
      if (!saved || !confirmCount(saved, counter.count, Date.now())) return false
      if (!practice) rememberUmrah(draft, umrahId, kind)
    })
    live.current = false
    setBusy(false)
    if (allowed) {
      setCursor(0)
      setFeedback(counter.count + 1 === TOTAL ? 'اكتملت الأشواط السبعة.' : 'انحفظ الشوط ' + ar(counter.count + 1) + '.')
      if (prefs.feedback && prefs.vibration && typeof navigator.vibrate === 'function') navigator.vibrate(22)
    }
  }
  async function undo() {
    if (live.current || busy) return
    setBusy(true)
    const wrote = await change(draft => {
      const saved = sessionFor(draft, mode, umrahId)?.[kind]
      if (!saved?.count || saved.count !== counter.count) return false
      saved.count -= 1
      saved.lastAt = 0
      if (!practice) rememberUmrah(draft, umrahId, kind)
    })
    setBusy(false)
    if (wrote) { setFeedback('تمّ التراجع عن آخر شوط.'); setCursor(0) }
  }
  async function pause() {
    const wrote = await change(draft => {
      const saved = sessionFor(draft, mode, umrahId)?.[kind]
      if (!saved || saved.paused !== counter.paused) return false
      saved.paused = !saved.paused
      if (!practice) rememberUmrah(draft, umrahId, kind)
    })
    if (wrote) setFeedback(counter.paused ? 'استأنفتِ العدّاد.' : 'العدّاد متوقّف مؤقتًا.')
  }
  async function leave() {
    if (busy) return
    if (!practice) {
      const saved = await change(draft => rememberUmrah(draft, umrahId, 'journey'))
      if (!saved) return
    }
    go(practice ? 'practice' : 'journey', umrahSearch(umrahId))
  }
  async function prayed() {
    if (!person || practice) return
    if (await change(draft => {
      const record = draft.people.find(item => item.id === person.id)
      if (record && !record.tracked.includes(kind)) record.tracked.push(kind)
    })) announce('انحفظت متابعة الدعاء')
  }
  async function resetCounter() {
    if (!await confirm('تصفير العدّاد', 'رح ترجعي إلى الشوط الأول في هذا العدّاد.', 'صفّري العدّاد')) return
    if (await change(draft => {
      const session = sessionFor(draft, mode, umrahId)
      if (!session) return false
      session[kind] = { count: 0, paused: false, lastAt: 0 }
    })) {
      setFeedback('تمّ تصفير العدّاد.'); setCursor(0)
    }
  }
  return <div className="live page-stack">
    <div className="live-title row between wrap">
      <button className="btn ghost compact" onClick={() => void leave()} disabled={busy}><Icon name="right"/> المناسك</button>
      {practice && <span className="tag gold-tone">عداد تدريب</span>}
      <NavLink to={tawaf ? 'sai' : 'tawaf'} search={umrahSearch(umrahId, practice)} className="btn secondary compact" icon="route">
        {tawaf ? 'عداد السعي' : 'عداد الطواف'}
      </NavLink>
    </div>
    <section className="card worship-count" aria-labelledby="counter-title">
      <div className="row between"><div>
        <h1 id="counter-title">{tawaf ? 'الطواف الآن' : 'السعي الآن'}</h1>
        {!practice && <p className="subtle">العمرة {umrahLabel(findUmrah(state, umrahId))}</p>}
      </div>
        {counter.paused ? <span className="tag gold-tone">توقّف مؤقت</span> : wake === 'active' ? <span className="tag">الشاشة قيد التشغيل</span> : null}
      </div>
      <div className="count-body">
        <div className="counter-ring" aria-hidden="true">
          <svg viewBox="0 0 160 160"><circle className="ring-base" cx="80" cy="80" r="71"/><circle className="ring-value" cx="80" cy="80" r="71"
            pathLength={7} strokeDasharray="7 7" strokeDashoffset={7 - counter.count}/></svg>
          <div><small>{finished ? 'تمّ العدّ' : 'الشوط الحالي'}</small>
            <strong>{finished ? <Icon name="check" size={52}/> : ar(counter.count + 1)}</strong>
          </div>
        </div>
        <div className="count-details">
          {tawaf ? <KaabaArt small/> : <SaiPath count={counter.count}/>}
          <p className="count-completed"><CountLabel count={counter.count} total={TOTAL}/><span> أشواط مكتملة</span></p>
          {!tawaf && <p>{finished ? 'اكتمل السعي عند المروة' : 'من ' + direction.from + ' إلى ' + direction.to}</p>}
          {!tawaf && !finished && <small className="muted">باقي {ar(TOTAL - counter.count)} أشواط</small>}
          {tawaf && !finished && <small className="muted">الكعبة عن يساركِ</small>}
        </div>
      </div>
      <div className="count-status" role="status">{feedback || (counter.paused ? 'اضغطي استئناف لترجعي تعدّي.' : finished ? 'اكتملت الأشواط السبعة.' : '')}</div>
    </section>
    <div className="live-actions">
      {finished ? <button className="btn primary count-action" onClick={() => void leave()}><Icon name="flag"/> ارجعي للمناسك</button>
        : counter.paused ? <button className="btn primary count-action" onClick={() => void pause()}><Icon name="play"/> استئناف العدّاد</button>
        : <HoldButton active={prefs.hold} disabled={!ready || busy} onConfirm={() => void count()}>{buttonLabel}</HoldButton>}
      {prefs.hold && !finished && !counter.paused && <small id="hold-help" className="muted">اضغطي باستمرار لتسجيل الشوط.</small>}
      <div className="counter-secondary">
        <button className="btn secondary compact" onClick={() => void undo()} disabled={!ready || busy || counter.count === 0}><Icon name="undo"/> تراجع عن آخر شوط</button>
        {!finished && <button className="btn secondary compact" onClick={() => void pause()} disabled={!ready || busy}>
          <Icon name={counter.paused ? 'play' : 'pause'}/>{counter.paused ? 'استئناف' : 'توقّف مؤقت'}
        </button>}
      </div>
    </div>
    {plan && <div className="card stack"><h2>{plan.label || 'خطة الدعاء'}</h2><p className="subtle">{PLAN_NOTE}</p></div>}
    <section className="card stack current-prayer">
      <div className="section-head"><h2>دعاؤكِ الآن</h2><button className="icon-button" aria-label="المفضّلات فقط" aria-pressed={favoritesOnly}
        onClick={() => { setFavorites(!favoritesOnly); setCursor(0) }}><Icon name="heart"/></button></div>
      {prayer ? <><blockquote className={prayer.kind === "quran" ? "reading quran-text" : "reading"}>{prayer.text}</blockquote><small className="muted">{prayer.source.name} · <bdi>{prayer.source.reference}</bdi></small></>
        : <p className="muted">لسه ما عندكِ أدعية مفضّلة. اختاري دعاء من المكتبة واحفظيه.</p>}
      <div className="row between wrap">
        <button className="btn ghost compact" disabled={selectedList.length < 2} onClick={() => setCursor(cursor => cursor + selectedList.length - 1)}><Icon name="right"/> دعاء سابق</button>
        <button className="btn ghost compact" disabled={selectedList.length < 2} onClick={() => setCursor(cursor => cursor + 1)}>الدعاء التالي <Icon name="left"/></button>
      </div>
    </section>
    {person && profile.features.people && <section className="card stack">
      <span className="eyebrow"><Icon name="people" size={17}/> من أحبّتي</span><h2>{person.name}</h2>
      {person.prayers[0] && <p className="reading">{person.prayers[0]}</p>}
      {!practice && <button className="btn secondary" onClick={() => void prayed()}><Icon name="check"/> {person.gender === 'female' ? 'دعوتُ لها' : person.gender === 'male' ? 'دعوتُ له' : 'دعوتُ لهذا الشخص'}</button>}
    </section>}
    <div className="card stack">
      <p className="subtle">انتبهِي للممرّات والناس من حولكِ. اضغطي على العداد فقط بعد إتمام الشوط.</p>
      {wake === 'unavailable' && <p className="subtle">المتصفح لم يُفعّل إبقاء الشاشة مضاءة.</p>}
      {!tawaf && <p>{walkingGuidance}</p>}
      <div className="row wrap">
        <NavLink className="btn ghost compact" to="plan" icon="settings">خطة الدعاء والتأكيد</NavLink>
        {counter.count > 0 && <button className="btn ghost compact" disabled={busy} onClick={() => void resetCounter()}>تصفير العدّاد</button>}
      </div>
    </div>
    <Sources values={tawaf ? [sources.umrah, sources.certainty, sources.interruption] : [sources.guide, sources.womensSai, sources.menstruationSai]}/>
  </div>
}
