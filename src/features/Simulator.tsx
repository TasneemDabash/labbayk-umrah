import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { Heading, NavLink, Sources } from '../components/ui'
import { sources } from '../content/sources'
import { useStore } from '../database/store'

const Scene = lazy(() => import('./Scene'))
export const landmarks = [
  { id: 'black', title: 'الحجر الأسود', x: 275, y: 200, color: '#252622', text: 'في الركن الجنوبي الشرقي. من محاذاته يبدأ الشوط، ومن المحاذاة نفسها ينتهي.' },
  { id: 'door', title: 'باب الكعبة', x: 275, y: 151, color: '#ca9f52', text: 'على الضلع الشرقي قريبًا من طرف الحجر الأسود.' },
  { id: 'maqam', title: 'مقام إبراهيم', x: 323, y: 137, color: '#a5763d', text: 'شرق الكعبة قبالة جهتها التي فيها الباب. تابعي مسار المطاف حوله وفق الإرشاد الميداني.' },
  { id: 'hijr', title: 'حِجْر إسماعيل', x: 221, y: 57, color: '#628776', text: 'الحائط الهلالي بمحاذاة الضلع الشمالي. الطواف يكون من خارج الحِجر.' },
  { id: 'yemeni', title: 'الركن اليماني', x: 165, y: 200, color: '#a87e65', text: 'الركن الجنوبي الغربي. تمرّين به قبل الرجوع إلى محاذاة الحجر الأسود.' },
] as const
const MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const STOPS = [
  { title: 'ابدئي عند محاذاة الحجر الأسود', landmark: 0, angle: Math.PI / 4 },
  { title: 'سيري والكعبة عن يساركِ', landmark: 1, angle: 0 },
  { title: 'كوني خارج الحِجر', landmark: 3, angle: -Math.PI / 2 },
  { title: 'مرّي بالركن اليماني', landmark: 4, angle: -5 * Math.PI / 4 },
  { title: 'ارجعي للمحاذاة لإكمال الشوط', landmark: 0, angle: -7 * Math.PI / 4 },
]

function Diagram({ moving, index, angle }: { moving: boolean; index: number; angle: number }) {
  const active = landmarks[index]
  const marker = useRef<SVGCircleElement>(null)
  const phase = useRef(angle)
  useEffect(() => { phase.current = angle }, [angle])
  useEffect(() => {
    const circle = marker.current
    if (!circle || !moving) return
    let frame = 0
    let previous = 0
    const tick = (now: number) => {
      if (previous) phase.current -= Math.min(45, now - previous) * (2 * Math.PI / 8500)
      previous = now
      circle.setAttribute('cx', String(220 + 140 * Math.cos(phase.current)))
      circle.setAttribute('cy', String(147 + 116 * Math.sin(phase.current)))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [moving, angle])
  return <svg role="img" aria-label="مخطط يبيّن مواقع معالم الكعبة واتجاه الطواف عكس عقارب الساعة"
    className="tawaf-diagram" viewBox="0 0 440 295" fill="none">
    <defs>
      <pattern id="diagram-grid" width="22" height="22" patternUnits="userSpaceOnUse">
        <path d="M22 0H0v22M0 0l22 22M22 0 0 22" stroke="#829887" strokeWidth=".6" opacity=".24"/>
      </pattern>
      <marker id="route-arrow" markerWidth="9" markerHeight="8" refX="6" refY="4" orient="auto">
        <path d="M0 1l7 3-7 3 2-3Z" fill="#397960"/>
      </marker>
    </defs>
    <rect width="440" height="295" rx="20" fill="#edf0e4"/>
    <rect width="440" height="295" rx="20" fill="url(#diagram-grid)"/>
    <path d="M319 229A140 116 0 0 0 319 65A140 116 0 0 0 121 65A140 116 0 0 0 121 229A140 116 0 0 0 319 229"
      stroke="#397960" strokeWidth="3" strokeDasharray="7 7" markerMid="url(#route-arrow)" markerEnd="url(#route-arrow)"/>
    <path d="M184 98a38 42 0 0 1 74 0" stroke="#668575" strokeWidth="8" strokeLinecap="round"/>
    <rect x="165" y="99" width="110" height="101" rx="2" fill="#292e29"/>
    <path d="M170 108h100v10H170z" fill="#bda063"/>
    <path d="M270 142h11v18h-11z" fill="#d3ab63"/>
    <circle cx="323" cy="137" r="10" fill="#d6b57a" stroke="#8a6e42" strokeWidth="3"/>
    <circle ref={marker} className="route-marker" cx={220 + 140 * Math.cos(angle)} cy={147 + 116 * Math.sin(angle)}
      r="9" fill="#d1a857" stroke="#fff8df" strokeWidth="3"/>
    {landmarks.map(point => <circle key={point.id} cx={point.x} cy={point.y} r="7" fill={point.color} stroke="#f8f4e6" strokeWidth="2"/>)}
    <circle cx={active.x} cy={active.y} r="15" fill="transparent" stroke="#8a6029" strokeWidth="2"/>
    <path d="M390 46v-24l-5 7m5-7 5 7" stroke="#405f53" strokeWidth="2" strokeLinecap="round"/>
    <text x="390" y="60" textAnchor="middle" fontSize="12" fill="#405f53">شمال</text>
  </svg>
}

export default function Simulator() {
  const { state } = useStore()
  const { prefs } = state
  const [systemReduce, setSystemReduce] = useState(() => matchMedia(MOTION_QUERY).matches)
  const [failed, setFailed] = useState(false)
  const [compact, setCompact] = useState(false)
  const [moving, setMoving] = useState(false)
  const [index, setIndex] = useState(0)
  const [step, setStep] = useState(0)
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const reduced = prefs.reduced || systemReduce || prefs.theme === 'haram'
  const needsDiagram = failed || reduced || prefs.lowPower || Boolean(memory && memory <= 2)
  const fallback = compact || needsDiagram
  const playing = moving && !reduced
  const stop = STOPS[step]
  useEffect(() => {
    const media = matchMedia(MOTION_QUERY)
    const toggle = () => setSystemReduce(media.matches)
    media.addEventListener('change', toggle)
    return () => media.removeEventListener('change', toggle)
  }, [])
  useEffect(() => { if (reduced) setMoving(false) }, [reduced])
  function selectStep(next: number) {
    setMoving(false)
    setStep(next)
    setIndex(STOPS[next].landmark)
  }
  const active = landmarks[index]
  const diagram = <Diagram moving={playing} index={index} angle={stop.angle}/>
  return <div className="page-stack">
    <Heading title="الكعبة والمطاف" subtitle="رسم تعليمي تقريبي للاتجاه والمعالم. اتّبعي اللوحات ومشرفي الحشود أثناء العمرة."
      actions={<NavLink to="practice" className="btn secondary" icon="spark">تدرّبي على العمرة</NavLink>}/>
    <div className="split simulation-layout">
      <section className="card stack">
        <div className="section-head"><h2>{fallback ? 'مخطط المطاف' : 'نموذج الكعبة'}</h2>
          <button className="btn secondary compact" aria-pressed={fallback} disabled={needsDiagram}
            onClick={() => setCompact(!compact)}>{compact ? 'العرض ثلاثي الأبعاد' : 'العرض ثنائي الأبعاد'}</button></div>
        {fallback ? diagram :
          <Suspense fallback={diagram}>
            <Scene moving={playing} point={active.id} angle={stop.angle} onFailure={setFailed}/>
          </Suspense>}
        <div className="row wrap">
          <button className="btn primary" onClick={() => {
            if (reduced) selectStep(step === STOPS.length - 1 ? 1 : step + 1)
            else setMoving(!moving)
          }}>
            <Icon name={playing ? 'pause' : 'play'}/>{playing ? 'إيقاف المسار' : 'حرّكي المسار'}
          </button>
          {reduced ? <span className="subtle">كل ضغطة بتحرّك المؤشّر خطوة.</span> :
            fallback && <span className="subtle">{failed ? 'العرض ثنائي الأبعاد متاح على هذا الجهاز.' : 'المخطط من أعلى'}</span>}
        </div>
        <h3>خطوات الشوط</h3>
        <p role="status">{stop.title}</p>
        <div className="row between wrap">
          <button className="btn secondary compact" onClick={() => selectStep(step - 1)} disabled={step === 0}><Icon name="right"/> السابقة</button>
          <button className="btn secondary compact" onClick={() => selectStep(step + 1)} disabled={step === STOPS.length - 1}>التالية <Icon name="left"/></button>
        </div>
      </section>
      <section className="card stack">
        <h2>تعرّفي على المعالم</h2>
        <div className="segmented landmarks">
          {landmarks.map((point, position) => <button key={point.id} aria-pressed={index === position} onClick={() => setIndex(position)}>
            <span className="landmark-dot" style={{ backgroundColor: point.color }}/>{point.title}
          </button>)}
        </div>
        <div aria-live="polite" className="stage-note"><Icon name="pin" size={19}/><div><h3>{active.title}</h3><p>{active.text}</p></div></div>
      </section>
    </div>
    <Sources values={[sources.umrah, sources.blackStone, sources.kaaba, sources.maqam, sources.hijr, sources.yemeni]}/>
  </div>
}
