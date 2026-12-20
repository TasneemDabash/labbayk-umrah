import { useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { go, umrahSearch } from '../components/router'
import { Dialog, Heading, NavLink } from '../components/ui'
import { ar } from '../content/ar'
import {
  addUmrahs, MAX_UMRAHS, newId, rememberUmrah, STAGE_COUNT, umrahDestination, umrahLabel, type Session, type UmrahResume,
} from '../database/model'
import { announce, change, useStore } from '../database/store'
import { useUpdateGuard } from '../offline/client'

export default function Umrahs() {
  const { state, ready } = useStore()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const entries = state.umrahs?.entries ?? []
  const choices = [
    { id: null, label: umrahLabel(), session: state.real, resume: state.resume },
    ...entries.map(entry => ({ ...entry, label: umrahLabel(entry) })),
  ]
  const completed = choices.filter(item => item.session.stage === STAGE_COUNT).length
  useUpdateGuard(adding)

  async function open(id: string | null, session: Session, resume: UmrahResume) {
    if (busy || !ready) return
    setBusy(true)
    const saved = await change(draft => rememberUmrah(draft, id))
    setBusy(false)
    if (saved) go(umrahDestination(session, resume), umrahSearch(id))
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    if (busy || !ready || !name.trim()) return
    setBusy(true)
    const saved = await change(draft => addUmrahs(draft, [{ id: newId(), name: name.trim() }]))
    setBusy(false)
    if (saved) {
      setName('')
      setAdding(false)
      announce('انضافت العمرة لقائمتكِ')
    }
  }

  return <div className="page-stack">
    <Heading title="العمرة الفعلية" subtitle="اختاري العمرة اللي بدك تفتحي مناسكها. كل عمرة إلها مراحل وعدّادات مستقلة."
      actions={<button className="btn secondary" disabled={busy || !ready || entries.length >= MAX_UMRAHS}
        onClick={() => setAdding(true)}><Icon name="plus"/> أضيفي عمرة</button>}/>
    <section className="stack" aria-label="عمراتي">
      <p className="subtle">{ar(completed)} من {ar(choices.length)} مكتملة</p>
      <div className="split">
        {choices.map(({ id, label, session, resume }) => {
          const done = session.stage === STAGE_COUNT
          const started = session.stage > 0 || session.tawaf.count > 0 || session.sai.count > 0
          return <button type="button" className="quick-card card umrah-choice" key={id ? 'umrah:' + id : 'self'}
            disabled={busy || !ready} onClick={() => void open(id, session, resume)}>
            <span className={'tile-icon ' + (done ? 'fern' : 'sage')}><Icon name={done ? 'check' : 'kaaba'}/></span>
            <span className="quick-name">{label}
              <small>{done ? 'مكتملة' : started ? 'قيد المتابعة' : 'لسه ما بدأت'}</small>
            </span>
            <Icon className="quick-arrow" name="left" size={15}/>
          </button>
        })}
      </div>
    </section>
    <NavLink to="backup" search="from=umrahs" className="btn secondary umrah-import" icon="folder">استوردي قائمة عمراتي</NavLink>
    {adding && <Dialog title="إضافة عمرة" onClose={() => { if (!busy) setAdding(false) }}>
      <form className="stack" onSubmit={event => void add(event)}>
        <label>اسم الشخص<input required maxLength={180} value={name} onChange={event => setName(event.currentTarget.value)}/></label>
        <button className="btn primary" disabled={busy || !name.trim()} type="submit"><Icon name="check"/> احفظي العمرة</button>
      </form>
    </Dialog>}
  </div>
}
