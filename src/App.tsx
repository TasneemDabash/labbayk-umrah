import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './components/Icon'
import { ConfirmProvider, Empty, NavLink } from './components/ui'
import { go, href, params, pathTo, umrahSearch, usePath, type Route } from './components/router'
import Home, { Intro } from './features/Home'
import { findUmrah, rememberUmrah, STAGE_COUNT, TOTAL, type State } from './database/model'
import { change, clearError, refresh, useStore } from './database/store'
import { applyUpdate, checkReadiness, operational, useOffline } from './offline/client'
import { useVaultLifecycle } from './security/vault'
import { profile } from './profiles/profile'

const Journey = lazy(() => import('./features/Journey'))
const Umrahs = lazy(() => import('./features/Umrahs'))
const Live = lazy(() => import('./features/Live'))
const Prayers = lazy(() => import('./features/Prayers'))
const People = lazy(() => import('./features/People'))
const Simulator = lazy(() => import('./features/Simulator'))
const Quran = lazy(() => import('./features/Quran'))
const Emergency = lazy(() => import('./features/Emergency'))
const Backup = lazy(() => import('./features/Backup'))
const Offline = lazy(() => import('./features/Offline'))
const Personal = lazy(() => import('./features/Personal'))
const More = lazy(() => import('./features/More'))

const tabs: { route: Route; name: string; icon: IconName; active: Route[] }[] = [
  { route: 'home', name: 'الرئيسية', icon: 'home', active: ['home'] },
  { route: 'journey', name: 'مناسكي', icon: 'kaaba', active: ['umrahs', 'journey', 'tawaf', 'sai', 'practice', 'simulation', 'plan'] },
  { route: 'prayers', name: 'أدعيتي', icon: 'hands', active: ['prayers'] },
  { route: 'people', name: 'أحبّتي', icon: 'people', active: ['people'] },
  { route: 'more', name: 'المزيد', icon: 'grid', active: ['more', 'settings', 'tasbeeh', 'quran', 'adhkar', 'madinah', 'letters', 'emergency', 'lost', 'offline', 'backup', 'help'] },
]

function Screen({ route, path, state, ready }: { route: Route; path: string; state: State; ready: boolean }) {
  if (route === 'home') return <Home/>
  if (route === 'umrahs') return <Umrahs/>
  if (route === 'journey' || route === 'practice' || route === 'tawaf' || route === 'sai') {
    const query = params(path)
    const mode = route === 'practice' || (route !== 'journey' && query.get('practice') === '1') ? 'practice' : 'real'
    const umrahId = mode === 'real' ? query.get('umrah') || null : null
    if (umrahId && !findUmrah(state, umrahId)) {
      return ready ? <Empty title="العمرة مش موجودة على هالجهاز" icon="kaaba">
        <NavLink to="umrahs" className="btn primary">افتحي قائمة عمراتي</NavLink>
      </Empty> : <div className="loading" role="status">جاري فتح العمرة…</div>
    }
    const key = umrahId ? 'umrah:' + umrahId : mode
    return route === 'tawaf' || route === 'sai'
      ? <Live key={key} kind={route} mode={mode} umrahId={umrahId}/>
      : <Journey key={key} mode={mode} umrahId={umrahId}/>
  }
  if (route === 'simulation') return <Simulator/>
  if (route === 'prayers' || route === 'plan') return <Prayers plan={route === 'plan'} path={path}/>
  if (route === 'people' && profile.features.people) return <People/>
  if (route === 'quran' || route === 'adhkar') return <Quran adhkarOnly={route === 'adhkar'}/>
  if (route === 'emergency' || route === 'lost') return <Emergency lost={route === 'lost'}/>
  if (route === 'offline') return <Offline/>
  if (route === 'backup') {
    const from = params(path).get('from')
    return <Backup from={from === 'people' || from === 'umrahs' ? from : undefined}/>
  }
  if (route === 'tasbeeh' || route === 'letters' && profile.features.letters) return <Personal letters={route === 'letters'}/>
  return <More route={route}/>
}

class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="card stack">
      <h1>تعذّر فتح الشاشة</h1>
      <p>عند توفر اتصال، أصلحي ملفات الأوفلاين ثم افتحي الصفحة من جديد.</p>
      <div className="row wrap">
        <NavLink to="home" className="btn secondary">الرئيسية</NavLink>
        <button className="btn primary" onClick={() => void checkReadiness(true).then(() => window.location.reload())}>إصلاح الملفات وإعادة الفتح</button>
      </div>
      <NavLink to="emergency" className="text-link">الطوارئ والمساعدة</NavLink>
    </section>
  }
}

function Layout() {
  const path = usePath()
  const route = pathTo(path)
  const { state, ready, error, notice } = useStore()
  const offline = useOffline()
  const { prefs } = state
  const umrahId = state.umrahs?.selected ?? null
  const currentUmrah = findUmrah(state, umrahId)
  const main = useRef<HTMLElement>(null)
  const initialized = useRef(false)
  const previous = useRef(route)
  const [updateError, setUpdateError] = useState('')
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useVaultLifecycle()

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const changeTheme = () => setSystemDark(media.matches)
    media.addEventListener('change', changeTheme)
    return () => media.removeEventListener('change', changeTheme)
  }, [])
  useEffect(() => {
    const root = document.documentElement
    const mode = prefs.theme === 'system' ? (systemDark ? 'night' : 'day') : prefs.theme
    root.dataset.theme = mode
    root.dataset.reduced = String(prefs.reduced || mode === 'haram')
    root.dataset.contrast = String(prefs.contrast)
    root.style.fontSize = prefs.font + '%'
    root.style.setProperty('--read-line', String(prefs.line))
    root.style.setProperty('--edition-day', profile.palette.day.page)
    root.style.setProperty('--edition-accent', profile.palette.day.accent)
    root.style.setProperty('--edition-night', profile.palette.night.page)
    root.style.setProperty('--edition-night-accent', profile.palette.night.accent)
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content', mode === 'night' ? profile.palette.night.page : mode === 'haram' ? '#ffffff' : profile.palette.day.page,
    )
  }, [prefs, systemDark])
  useEffect(() => {
    if (!ready || initialized.current) return
    initialized.current = true
    const current = currentUmrah?.resume ?? state.resume
    const session = currentUmrah?.session ?? state.real
    if (!path && prefs.welcome && current !== 'home' && session.stage < STAGE_COUNT &&
      (current === 'journey' || (session[current].count > 0 && session[current].count < TOTAL))) go(current, umrahSearch(umrahId))
  }, [path, ready, prefs.welcome, state, currentUmrah, umrahId])
  useEffect(() => {
    if (previous.current === route) return
    previous.current = route
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [route])

  const showIntro = ready && route === 'home' && !prefs.welcome && !error
  if (showIntro) return <Intro/>
  const live = route === 'tawaf' || route === 'sai'
  const navigation = tabs.filter(tab => tab.route !== 'people' || profile.features.people)
  return <div className={'layout' + (live ? ' live-layout' : '')} data-zoomed={prefs.font >= 150}>
    <a href="#main" className="skip-link" onClick={e => { e.preventDefault(); main.current?.focus() }}>انتقلي إلى المحتوى</a>
    <header className="top-bar">
      <div className="top-inner">
        <a href={href('home')} className="brand" aria-label="لَبَّيْك، الرئيسية">
          <span className="brand-mark"><Icon name="kaaba" size={22}/></span>
          <span><strong>لَبَّيْك</strong><small>{profile.subtitle}</small></span>
        </a>
        <div className="row top-actions">
          {!live && <NavLink to="offline" icon={operational(offline) ? 'check' : 'offline'} className={'status-pill' + (operational(offline) ? ' verified' : '')}>
            <span>{operational(offline) ? 'الأوفلاين جاهز' : 'جاهزية الأوفلاين'}</span>
          </NavLink>}
          <NavLink to="emergency" className="emergency-link" icon="shield">الطوارئ</NavLink>
        </div>
      </div>
    </header>
    <main id="main" ref={main} tabIndex={-1} className="container" aria-busy={!ready && !error}>
      {error && <div className="notice error" role="alert">
        <span>{error}</span>
        {!ready && <button className="btn secondary compact" onClick={() => { clearError(); void refresh() }}>إعادة المحاولة</button>}
        {ready && <button className="icon-button" aria-label="إغلاق الرسالة" onClick={clearError}><Icon name="close"/></button>}
      </div>}
      {offline.waiting && !live && <aside className="notice" aria-label="تحديث التطبيق">
        <span>في إصدار جديد من لَبَّيْك جاهز.</span>
        <NavLink to="offline" className="text-link">خيارات التحديث</NavLink>
      </aside>}
      {!ready && !error && route === 'home' ? <div className="loading" role="status">جاري فتح لَبَّيْك…</div> :
        <ScreenBoundary key={route}>
          <Suspense fallback={<div className="loading" role="status">جاري فتح الصفحة…</div>}>
            <Screen key={route} route={route} path={path} state={state} ready={ready}/>
          </Suspense>
        </ScreenBoundary>}
      {route === 'more' && offline.waiting && <div className="card row wrap">
        <button className="btn secondary" onClick={() => { setUpdateError(''); void applyUpdate().catch(e => setUpdateError(e.message)) }}>تثبيت التحديث وإعادة الفتح</button>
        {updateError && <p className="error-text" role="alert">{updateError}</p>}
      </div>}
    </main>
    {!live && <nav className="tabbar" aria-label="التنقّل الرئيسي">
      <div className="tab-inner">{navigation.map(tab => {
        const active = tab.active.includes(route)
        return <a href={href(tab.route, tab.route === 'journey' ? umrahSearch(umrahId) : '')}
          className={'tab' + (active ? ' active' : '')} aria-current={active ? 'page' : undefined} key={tab.route}
          onClick={() => {
            if (tab.route === 'home' && (currentUmrah?.resume ?? state.resume) !== 'home') {
              void change(s => rememberUmrah(s, umrahId, 'home'))
            }
          }}>
          <span className="tab-icon"><Icon name={tab.icon}/></span><span>{tab.name}</span>
        </a>
      })}</div>
    </nav>}
    <div className={'toast' + (notice ? ' visible' : '')} role="status">{notice && <><Icon name="check"/>{notice}</>}</div>
  </div>
}

export default function App() {
  return <ConfirmProvider><Layout/></ConfirmProvider>
}
