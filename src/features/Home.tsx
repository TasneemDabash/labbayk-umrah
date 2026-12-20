import { useState, type FormEvent } from 'react'
import { KaabaArt } from '../components/Art'
import { Icon, type IconName } from '../components/Icon'
import { CountLabel, NavLink, Progress } from '../components/ui'
import { ar } from '../content/ar'
import { authentic } from '../content/hadith'
import { stages } from '../content/guide'
import { findUmrah, umrahDestination, umrahLabel } from '../database/model'
import { change, useStore } from '../database/store'
import { operational, useOffline } from '../offline/client'
import { localSubtitle, profile } from '../profiles/profile'
import { umrahSearch, type Route } from '../components/router'

const shortcuts: { route: Route; name: string; note: string; icon: IconName; tone: string }[] = [
  { route: 'tawaf', name: 'الطواف', note: 'عدّاد الأشواط', icon: 'kaaba', tone: 'sage' },
  { route: 'sai', name: 'السعي', note: 'من الصفا إلى المروة', icon: 'route', tone: 'sand' },
  { route: 'prayers', name: 'أدعيتي', note: 'مكتبة الدعاء', icon: 'hands', tone: 'rose' },
  { route: 'people', name: 'أحبّتي', note: 'ناس بقلبي', icon: 'people', tone: 'fern' },
]

const heroImage = import.meta.env.BASE_URL + 'icons/haram-night.svg'
const today = new Date()
const daily = authentic.filter(item => ['h-good', 'h-ease', 'h-health', 'h-gratitude', 'h-humility', 'h-calm'].includes(item.id))[
  (today.getFullYear() * 366 + today.getMonth() * 31 + today.getDate()) % 6
]

export function Intro() {
  const { state } = useStore()
  const [personalize, setPersonalize] = useState(false)
  const [name, setName] = useState(state.prefs.name)
  const [keep, setKeep] = useState(state.prefs.intro)
  const [busy, setBusy] = useState(false)
  async function finish(event?: FormEvent, generic = false) {
    event?.preventDefault()
    if (busy) return
    setBusy(true)
    await change(draft => {
      draft.prefs.welcome = true
      draft.prefs.intro = keep
      if (!generic) draft.prefs.name = name.trim()
    })
    setBusy(false)
  }
  return <main className={'intro' + (keep ? '' : ' still')} id="main" tabIndex={-1}>
    <div className="intro-top">
      <button className="btn ghost light" onClick={() => void finish(undefined, true)}>تخطّي المقدمة</button>
      <NavLink to="emergency" className="btn ghost light" icon="shield">الطوارئ</NavLink>
    </div>
    <div className="intro-scene">
      <img src={heroImage} alt="" decoding="async"/>
      <div className="intro-stars" aria-hidden="true"><i/><i/><i/><i/><i/></div>
    </div>
    <div className="intro-copy">
      <p className="intro-reflection">جئتُك يا الله، وفي قلبي الكثير،<br/>وأنت أعلم بما فيه.</p>
      <p className="intro-reflection-label">خاطرة شخصية</p>
      <h1>{profile.title}</h1>
      <p className="intro-subtitle">{localSubtitle(name)}</p>
      {personalize ? <form className="intro-form" onSubmit={event => void finish(event)}>
        <label htmlFor="first-name">اسمكِ (اختياري)</label>
        <input id="first-name" placeholder="اكتبي اسمكِ" maxLength={40} autoComplete="off" value={name} onChange={e => setName(e.currentTarget.value)}/>
        <button className="btn gold" type="submit" disabled={busy}>احفظي وافتحي التطبيق <Icon name="arrowLeft"/></button>
        <button className="btn ghost light" type="button" onClick={() => void finish(undefined, true)}>المتابعة بدون اسم</button>
      </form> : <button className="btn gold" onClick={() => setPersonalize(true)}>بسم الله، نبدأ رحلتي <Icon name="arrowLeft"/></button>}
      <label className="intro-check"><input type="checkbox" checked={!keep} onChange={e => setKeep(!e.currentTarget.checked)}/> تعطيل حركة المقدّمة مستقبلًا</label>
    </div>
  </main>
}

export default function Home() {
  const { state, ready } = useStore()
  const offline = useOffline()
  const { prefs } = state
  const umrahId = state.umrahs?.selected ?? null
  const selected = findUmrah(state, umrahId)
  const session = selected?.session ?? state.real
  const search = umrahSearch(umrahId)
  const completed = session.stage === stages.length
  const active = stages[session.stage]
  const showShortcuts = shortcuts.filter(item => item.route !== 'people' || profile.features.people)
  return <div className="home page-stack">
    <NavLink to="umrahs" className="btn primary home-umrah-entry" icon="kaaba">العمرة الفعلية <Icon name="left" size={17}/></NavLink>
    <section className="home-hero" aria-labelledby="welcome-title">
      <div className="hero-image"><img src={heroImage} alt="" width="780" height="530" fetchPriority="high"/></div>
      <div className="hero-copy">
        <span className="hero-kicker"><Icon name="spark" size={17}/> {prefs.name ? 'أهلًا ' + prefs.name : 'رفيقة العمرة'}</span>
        <h1 id="welcome-title">{profile.title}</h1>
        <p>{prefs.name ? localSubtitle(prefs.name) + ' · مناسككِ ودعاؤكِ في مكان واحد.' : 'مناسككِ ودعاؤكِ معكِ في كل خطوة.'}</p>
      </div>
      <div className="hero-star star-a" aria-hidden="true">✦</div>
      <div className="hero-star star-b" aria-hidden="true">✧</div>
    </section>
    <section className="home-core" aria-label="تقدّمكِ والوصول السريع">
      <div className="journey-summary card">
        <div className="summary-top row between">
          <div className="row"><div className="tile-icon sage"><Icon name="flag"/></div><div><h2>عمرتي {umrahLabel(selected)}</h2><p>{completed ? 'تقبّل الله منكِ' : active.title}</p></div></div>
          <div className="count-pill"><CountLabel count={session.stage} total={stages.length}/></div>
        </div>
        <Progress value={session.stage} max={stages.length} label="تقدّم مراحل العمرة"/>
        <NavLink to={umrahDestination(session, selected?.resume ?? state.resume)} search={search} className="text-link">
          {completed ? 'راجعي المناسك' : session.stage || session.tawaf.count || session.sai.count ? 'تابعي من حيث توقّفتِ' : 'افتحي المناسك'}
          <Icon name="left" size={15}/>
        </NavLink>
      </div>
      <div className="home-offline card">
        <div className="row">
          <div className="tile-icon sand"><Icon name={operational(offline) ? 'check' : 'download'}/></div>
          <div><h2>جاهزية الأوفلاين</h2><p>{operational(offline) ? 'الملفات الأساسية جاهزة' : offline.active ? 'افحصي الملفات قبل السفر' : 'التجهيز من الشاشة الرئيسية'}</p></div>
        </div>
        <NavLink to="offline" className="icon-button secondary" label="افتحي جاهزية الأوفلاين" icon="left"/>
      </div>
    </section>
    <section aria-labelledby="home-shortcuts" className="home-shortcut-section">
      <div className="section-head"><h2 id="home-shortcuts">وصول سريع</h2><NavLink to="more" className="text-link">كل الأدوات <Icon name="left" size={15}/></NavLink></div>
      <div className="quick-grid">
        {showShortcuts.map(({ route, name, note, icon, tone }) =>
          <NavLink to={route} search={route === 'tawaf' || route === 'sai' ? search : undefined} className="quick-card card" key={route}>
            <span className={'tile-icon ' + tone}><Icon name={icon}/></span>
            <span className="quick-name">{name}<small>{route === 'tawaf' && session.tawaf.count > 0 ? ar(session.tawaf.count) + ' أشواط محفوظة' :
              route === 'sai' && session.sai.count > 0 ? ar(session.sai.count) + ' أشواط محفوظة' : note}</small></span>
            <Icon className="quick-arrow" name="left" size={14}/>
          </NavLink>)}
      </div>
    </section>
    <div className="home-personal">
      <section className="daily card" aria-labelledby="daily-title">
        <div className="section-head"><div><span className="eyebrow"><Icon name="spark" size={15}/> من السنّة الصحيحة</span><h2 id="daily-title">دعاء اليوم</h2></div><Icon className="daily-decoration" name="hands" size={32}/></div>
        <blockquote lang="ar">{daily.text}</blockquote>
        <div className="row between wrap"><small>{daily.source.name} · <bdi>{daily.source.reference}</bdi></small>
          <NavLink className="text-link" to="prayers" search={'read=' + daily.id}>افتحي الدعاء <Icon name="left" size={15}/></NavLink></div>
      </section>
      <section className="home-tools card" aria-label="المفضلة والمظهر">
        <NavLink to="prayers" search="view=favorites" className="home-tool"><span><Icon name="heart"/> الأدعية المفضّلة</span><Icon name="left" size={15}/></NavLink>
        <button className="home-tool" disabled={!ready} onClick={() => void change(s => { s.prefs.theme = s.prefs.theme === 'haram' ? 'system' : 'haram' })}>
          <span><Icon name="kaaba"/> {prefs.theme === 'haram' ? 'إيقاف وضع الحرم' : 'وضع الحرم'}</span><Icon name={prefs.theme === 'haram' ? 'check' : 'left'} size={15}/>
        </button>
        <div className="tool-buttons">
          <button className="icon-button" aria-label={prefs.theme === 'night' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'} disabled={!ready}
            onClick={() => void change(s => { s.prefs.theme = s.prefs.theme === 'night' ? 'day' : 'night' })}><Icon name={prefs.theme === 'night' ? 'sun' : 'moon'}/></button>
          <button className="icon-button type-icon" aria-label="تكبير الخط" disabled={!ready || prefs.font >= 200} onClick={() => void change(s => { s.prefs.font = Math.min(200, s.prefs.font + 10) })}>أ+</button>
          <button className="icon-button type-icon" aria-label="تصغير الخط" disabled={!ready || prefs.font <= 100} onClick={() => void change(s => { s.prefs.font = Math.max(100, s.prefs.font - 10) })}>أ−</button>
          <NavLink to="settings" className="icon-button" icon="settings" label="الإعدادات"/>
        </div>
      </section>
    </div>
    <div className="haram-note card"><KaabaArt small/><div><h2>وضع الحرم</h2><p>خط كبير وأدوات العبادة أمامكِ.</p></div><NavLink className="btn secondary" to="emergency">الطوارئ</NavLink></div>
  </div>
}
