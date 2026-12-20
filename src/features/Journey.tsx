import { useState } from 'react'
import { PilgrimArt } from '../components/Art'
import { Icon } from '../components/Icon'
import { Empty, Heading, NavLink, Progress, Sources, useConfirm } from '../components/ui'
import { stages, practiceQuestions } from '../content/guide'
import { ar } from '../content/ar'
import { change, announce, useStore } from '../database/store'
import { umrahSearch } from '../components/router'
import { findUmrah, newSession, rememberUmrah, sessionFor, TOTAL, umrahLabel, type SessionKind } from '../database/model'

export default function Journey({ mode, umrahId }: { mode: SessionKind; umrahId: string | null }) {
  const { state, ready } = useStore()
  const practice = mode === 'practice'
  const current = sessionFor(state, mode, umrahId) ?? state[mode]
  const label = umrahLabel(findUmrah(state, umrahId))
  const [selected, setSelected] = useState<number | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const index = selected ?? Math.min(current.stage, stages.length - 1)
  const stage = stages[index]
  const finished = current.stage === stages.length
  const activeCount = stage.next ? current[stage.next].count : undefined
  async function complete() {
    if (!ready || busy || index !== current.stage) return
    if (activeCount !== undefined && activeCount < TOTAL &&
      !await confirm('تأكيد إتمام المرحلة', 'العدّاد فيه ' + ar(activeCount) + ' أشواط. كمّلي المرحلة إذا تأكّدتِ أنكِ أتممتِ السبعة بالفعل.', 'أتممتُ السبعة')) return
    setBusy(true)
    const wrote = await change(draft => {
      const session = sessionFor(draft, mode, umrahId)
      if (!session || session.stage !== index) return false
      session.stage += 1
      if (!practice) rememberUmrah(draft, umrahId, session.stage === stages.length ? 'home' : 'journey')
    })
    setBusy(false)
    if (wrote) {
      setSelected(null)
      announce(index + 1 === stages.length ? 'اكتملت مراحل الرحلة' : 'انحفظ تقدّمكِ')
    }
  }
  async function restart() {
    if (busy || !await confirm(practice ? 'إعادة التدريب' : 'إعادة ضبط العمرة',
      practice ? 'سيتم تصفير مراحل التدريب وعدّاديه وإجاباته.' : 'رح تتصفّر مراحل وعدّادات العمرة «' + label + '».', 'ابدئي من جديد')) return
    setBusy(true)
    const wrote = await change(draft => {
      const session = sessionFor(draft, mode, umrahId)
      if (!session) return false
      Object.assign(session, newSession())
      if (!practice) rememberUmrah(draft, umrahId, 'journey')
    })
    setBusy(false)
    if (wrote) {
      setAnswers({})
      setSelected(null)
      announce('بدأت جلسة جديدة')
    }
  }
  return <div className="page-stack">
    <Heading title={practice ? 'تدرّبي على العمرة' : 'مناسكي'} subtitle={practice
      ? 'خطوات وتمارين وعدادات تدريبية مستقلة عن عمرتكِ الفعلية.' : 'العمرة ' + label}
      actions={<>
        <NavLink className="btn secondary" icon="flag" to="umrahs">{practice ? 'العمرة الفعلية' : 'عمراتي'}</NavLink>
        {!practice && <NavLink className="btn ghost" icon="spark" to="practice">تدرّبي على العمرة</NavLink>}
      </>}/>
    <div className="journey-layout">
      <section className="card journey-map stack" aria-labelledby="route-heading">
        <div className="section-head"><div><h2 id="route-heading">مسار العمرة</h2><p className="muted">{ar(current.stage)} من {ar(stages.length)} مراحل مكتملة</p></div><PilgrimArt/></div>
        <Progress value={current.stage} max={stages.length} label="تقدّم مسار العمرة"/>
        <div className="mapped-stages">
          {stages.map((item, position) => <button className="map-step" key={item.id} aria-current={position === index ? 'step' : undefined}
            onClick={() => setSelected(position)} type="button">
            <span className={'map-dot' + (position < current.stage ? ' done' : '')}>
              {position < current.stage ? <Icon name="check" size={17}/> : ar(position + 1)}
            </span>
            <span>{item.title}{position === current.stage && <small>المرحلة الحالية</small>}</span>
            {position === current.stage ? <PilgrimArt/> : <Icon name="left" size={15}/>}
          </button>)}
        </div>
        <NavLink to="simulation" className="btn secondary" icon="kaaba">استكشفي الكعبة والمطاف</NavLink>
        <button className="btn ghost" disabled={!ready || busy} onClick={() => void restart()}><Icon name="rotate"/> {practice ? 'إعادة التدريب' : 'إعادة ضبط العمرة'}</button>
      </section>
      <div className="stack">
        {finished && <Empty title={practice ? 'اكتمل التدريب على المراحل' : 'تقبّل الله عمرتكِ'} icon="check"
          message={practice ? 'بتقدري تراجعي أي خطوة أو تعيدي التدريب من جديد.' : 'بتقدري تراجعي المناسك أو تفتحي أدعيتكِ في أي وقت.'}/>}
        <section className="card stage-detail stack" aria-labelledby="stage-title">
          <span className="eyebrow"><Icon name="flag" size={16}/> {stage.level}</span>
          <h2 id="stage-title">{stage.title}</h2>
          <div className="stage-meta"><p><strong>إمتى؟</strong>{stage.when}</p><p><strong>وين؟</strong>{stage.where}</p></div>
          <div><h3>شو أعمل وأقول؟</h3><p>{stage.what}</p></div>
          {stage.prayers && <div className="row wrap">
            {stage.prayers.map((item, order) => <NavLink key={item} to="prayers" search={'read=' + item} className="btn secondary compact" icon="hands">
              {stage.prayers?.length === 1 ? 'افتحي الذكر' : 'ذكر ودعاء ' + ar(order + 1)}
            </NavLink>)}
          </div>}
          <div><h3>انتبهي من</h3><p>{stage.avoid}</p></div>
          <details className="accordion rule-top"><summary>{stage.question[0]}</summary><p>{stage.question[1]}</p></details>
          <details className="accordion rule-top"><summary>خطأ شائع</summary><p>{stage.mistake}</p></details>
          {stage.note && <p className="stage-note"><Icon name="info" size={19}/>{stage.note}</p>}
          {stage.next && <NavLink className="btn secondary" to={stage.next} search={umrahSearch(umrahId, practice)} icon="route">
            {stage.next === 'tawaf' ? 'افتحي عدّاد الطواف' : 'افتحي عدّاد السعي'}
          </NavLink>}
          {index === current.stage && <button className="btn primary" onClick={() => void complete()} disabled={!ready || busy}>
            <Icon name="check"/>{stage.action}
          </button>}
          {index < current.stage && <span className="eyebrow"><Icon name="check" size={16}/> المرحلة محفوظة كمكتملة</span>}
          <div className="row between wrap">
            <button type="button" className="btn ghost" disabled={index === 0} onClick={() => setSelected(index - 1)}><Icon name="right"/>المرحلة السابقة</button>
            <button type="button" className="btn ghost" disabled={index === stages.length - 1} onClick={() => setSelected(index + 1)}>المرحلة التالية<Icon name="left"/></button>
          </div>
        </section>
        <Sources values={stage.sources}/>
      </div>
    </div>
    {practice && <section className="stack" aria-labelledby="practice-questions">
      <div className="section-head"><h2 id="practice-questions">أسئلة للمراجعة</h2><p className="muted">{ar(current.review.length)} من {ar(practiceQuestions.length)} تمت مراجعتها</p></div>
      <div className="split">{practiceQuestions.map(question => {
        const answer = answers[question.id]
        return <div key={question.id} className="card stack">
          <h3>{question.title}</h3>
          <div className="segmented">{question.options.map((option, choice) =>
            <button key={option} aria-pressed={answer === choice} disabled={!ready} onClick={() => {
              setAnswers(previous => ({ ...previous, [question.id]: choice }))
              if (choice === question.correct) void change(s => { if (!s.practice.review.includes(question.id)) s.practice.review.push(question.id) })
            }}>{option}</button>)}</div>
          {answer !== undefined && <p role="status" className={answer === question.correct ? 'muted' : 'stage-note'}>
            {answer === question.correct ? 'صحيح. ' : 'جرّبي مرة ثانية. '} {question.explanation}
          </p>}
        </div>
      })}</div>
    </section>}
  </div>
}
