import { useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { saveFile } from '../components/files'
import { useReadings } from '../components/hooks'
import { go } from '../components/router'
import { Heading, NavLink, Search, Toggle, VaultAccess, useConfirm } from '../components/ui'
import { stages } from '../content/guide'
import { ar, arDate, normalize, size } from '../content/ar'
import { personalReading } from '../content/prayers'
import {
  applyImport, booklet, exportBackup, exportProfile, mergeVault, readImport, selectedEmergencyText, unpack, type Imported,
} from '../database/backup'
import { emergencyLabels, toggle, type EmergencyKey } from '../database/model'
import { announce, change, report, useStore } from '../database/store'
import { newKey, seal } from '../security/crypto'
import { changeVault, lock, useVault } from '../security/vault'
import exampleProfile from '../../examples/personal-import.example.json?url'
import { useUpdateGuard } from '../offline/client'

export default function Backup({ from }: { from?: 'people' | 'umrahs' }) {
  const { state, ready } = useStore()
  const vault = useVault()
  const readings = useReadings()
  const confirm = useConfirm()
  const [encrypted, setEncrypted] = useState(true)
  const [withPhotos, setPhotos] = useState(false)
  const [withPrivate, setPrivate] = useState(false)
  const [password, setPassword] = useState('')
  const [file, setFile] = useState<{ file: File; createdAt: string }>()
  const [fileInput, setFileInput] = useState<Awaited<ReturnType<typeof readImport>>>()
  const [restored, setRestored] = useState<Imported>()
  const [restorePass, setRestorePass] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [prayerQuery, setQuery] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [selectedFields, setFields] = useState<EmergencyKey[]>([])
  const [document, setDocument] = useState<File>()
  const printRef = useRef<HTMLDivElement>(null)
  useUpdateGuard(busy || Boolean(password || restorePass))

  const available = [...state.prayers.map(prayer => personalReading(prayer)), ...readings]
  const listed = available.filter(item => normalize(item.title + ' ' + item.text).includes(normalize(prayerQuery))).slice(0, 12)
  const selected = chosen.map(id => available.find(item => item.id === id)).filter(item => item !== undefined)
  const emergency = selectedEmergencyText(state, selectedFields)
  const privateAvailable = state.sealed ? Boolean(vault.key && vault.content) : true

  async function prepare(event: FormEvent) {
    event.preventDefault()
    if (busy || !ready) return
    setBusy(true)
    try {
      const data = withPrivate && privateAvailable
        ? state.sealed ? vault.content ?? undefined : { prayers: [], people: [], letters: state.letters } : undefined
      if (encrypted && !password) throw new Error('اكتبي عبارة مرور لتشفير النسخة.')
      const result = await exportBackup(state, withPhotos, data, encrypted ? password : undefined)
      setPassword('')
      setFile(result)
    } catch (error) { report(error) }
    finally { setBusy(false) }
  }
  async function save() {
    if (!file) return
    try {
      if (await saveFile(file.file)) {
        await change(s => { s.backupDate = file.createdAt })
        announce('تمّ تسليم الملف للحفظ')
      }
    } catch (error) { report(error) }
  }
  async function validate(event?: FormEvent) {
    event?.preventDefault()
    if (!fileInput || busy) return
    setBusy(true)
    setRestored(undefined)
    try {
      const data = await unpack(fileInput, restorePass)
      setRestored(data)
      setRestorePass('')
      setMessage('')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'تعذّر فحص الملف.') }
    finally { setBusy(false) }
  }
  async function importData(replace: boolean) {
    if (!restored || busy) return
    const privateData = restored.type === 'backup' ? restored.data.vault : undefined
    if (privateData && state.sealed && !vault.key) { setMessage('افتحي قفل التطبيق قبل دمج أو استبدال المحتوى المشفّر.'); return }
    if (replace && !await confirm(
      'تأكيد استبدال البيانات',
      restored.type === 'profile' ? 'الملف سيستبدل قائمة الأشخاص والأدعية الشخصية الحالية.' : 'رح يكتب الملف فوق بياناتكِ الحالية اللي يشملها. تأكدي إنكِ احتفظتِ بنسخة عنها.',
      'استبدلي البيانات',
    )) return
    setBusy(true)
    try {
      let done: boolean
      if (privateData && state.sealed) {
        done = await changeVault(existing => mergeVault(existing, privateData, replace), current => { applyImport(current, restored, replace) })
      } else if (privateData && restored.type === 'backup' && restored.passphrase) {
        const security = await newKey(restored.passphrase)
        const original = state.letters
        const data = { prayers: [], people: [], letters: [...original] }
        mergeVault(data, privateData, replace)
        const cipher = await seal(data, security, 'vault')
        done = await change(current => {
          if (current.sealed || JSON.stringify(current.letters) !== JSON.stringify(original)) {
            throw new Error('تغيّرت الرسائل في نسخة ثانية. أعيدي المحاولة.')
          }
          applyImport(current, restored, replace)
          current.letters = []
          current.sealed = cipher
        })
        if (done) lock()
      } else done = await change(current => { applyImport(current, restored, replace) })
      if (done) {
        setMessage(privateData && !state.sealed ? 'تمّت الاستعادة. افتحي القفل بعبارة مرور النسخة المستعادة.' : 'تمّت استعادة البيانات على جهازكِ.')
        setRestored(undefined)
        setFileInput(undefined)
        announce('انحفظت البيانات المستعادة')
        if (restored.type === 'profile') {
          if (from === 'people' && restored.data.people.length > 0) go('people')
          if (from === 'umrahs' && restored.data.umrahs?.length) go('umrahs')
        }
      }
    } catch (error) { report(error) }
    finally { setBusy(false) }
  }
  async function load(file: File) {
    setBusy(true)
    setFileInput(undefined)
    setRestored(undefined)
    setMessage('')
    try {
      const value = await readImport(file)
      setFileInput(value)
      if (!value.backup?.encrypted) setRestored(await unpack(value, ''))
    } catch (error) { setMessage(error instanceof Error ? error.message : 'تعذّر فتح الملف.') }
    finally { setBusy(false) }
  }
  const namedUmrahs = restored?.type === 'profile' ? restored.data.umrahs : restored?.data.state.umrahs?.entries
  const importSection = <section className="card stack">
    {!from && <h2>استعادة أو استيراد</h2>}
    <label>اختاري ملف JSON<input type="file" accept="application/json,.json" disabled={busy || !ready} onChange={e => {
      const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void load(file)
    }}/></label>
    {fileInput?.backup?.encrypted && !restored && <form className="stack" onSubmit={event => void validate(event)}>
      <p className="subtle">نسخة مشفّرة · الإصدار {ar(fileInput.backup.version)} · {arDate(fileInput.backup.createdAt)}</p>
      <label>عبارة مرور الاستعادة<input type="password" autoComplete="current-password" value={restorePass} required maxLength={1024}
        onChange={e => setRestorePass(e.currentTarget.value)}/></label>
      <button type="submit" className="btn secondary" disabled={busy}>تحقّقي من الملف</button>
    </form>}
    {restored && <div className="stack">
      <p className="eyebrow"><Icon name="check" size={16}/> الملف صالح للاستعادة</p>
      {from === 'umrahs' ? <p>{namedUmrahs?.length
        ? 'عدد العمرات الإضافية في الملف ' + ar(namedUmrahs.length)
        : 'هذا الملف ما فيه عمرات إضافية. اختاري ملف عمراتي.'}</p>
        : from === 'people' && restored.type === 'profile'
          ? <p>بطاقات أحبّتي في الملف: {ar(restored.data.people.length)}</p>
          : <p>إصدار {ar(restored.version)} · {arDate(restored.createdAt)}</p>}
      <p className="subtle">{from ? 'الدمج بيضيف اللي بالملف وبيحتفظ ببياناتك الحالية.'
        : 'الدمج يضيف العناصر ويجمع المتابعة. الاستبدال يطبّق بيانات النسخة على الأجزاء المشمولة.'}</p>
      {restored.type === 'backup' && restored.data.vault && state.sealed && !vault.key && <VaultAccess compact/>}
      <button className="btn primary" disabled={busy || (from === 'umrahs' && !namedUmrahs?.length)} onClick={() => void importData(false)}>ادمجي البيانات</button>
      {!from && <button className="btn danger" disabled={busy} onClick={() => void importData(true)}>استبدلي البيانات</button>}
    </div>}
    {message && <p className="stage-note" role="status">{message}</p>}
    {!from && <>
      <a className="text-link" href={exampleProfile} download="labbayk-profile-example.json">نزّلي نموذج التخصيص التجريبي <Icon name="download" size={17}/></a>
      <p className="subtle">ملفات التلاوة تبقى على جهازها الأصلي. النسخة تحتوي بيانات القراءة والعدادات والإعدادات.</p>
    </>}
  </section>
  if (from) return <div className="page-stack">
    <Heading title={from === 'people' ? 'استيراد أحبّتي' : 'استيراد عمراتي'}
      subtitle={'اختاري ملف ' + (from === 'people' ? 'أحبّتي' : 'عمراتي') + ' من تطبيق «الملفات» على هالجهاز.'}
      actions={<NavLink to={from} className="btn secondary" icon="right">{from === 'people' ? 'ارجعي لأحبّتي' : 'ارجعي لعمراتي'}</NavLink>}/>
    {importSection}
  </div>
  return <div className="page-stack backup-view">
    <Heading title="النسخ الاحتياطي" subtitle="احفظي بياناتك بملف محلي، واستعيديها من الملفات عند الحاجة."/>
    <div className="split backup-columns">
      <section className="card stack">
        <h2>تصدير نسخة</h2>
        <p className="subtle">اختاري «حفظ في الملفات» ثم «على الـ iPhone الخاص بي» للوصول للنسخة أوفلاين. آخر تصدير {state.backupDate ? arDate(state.backupDate) : 'لسه ما تمّ'}.</p>
        <form className="stack" onSubmit={event => void prepare(event)}>
          <Toggle label="تشفير ملف النسخة الاحتياطية" value={encrypted} onChange={value => {
            setEncrypted(value); if (!value) { setPrivate(false); setPassword('') }
          }}/>
          <Toggle label="تضمين صور الطوارئ" value={withPhotos} onChange={setPhotos}/>
          <Toggle label="تضمين الرسائل والمحتوى الخاص" value={withPrivate} onChange={setPrivate}
            disabled={!encrypted || !privateAvailable} description={privateAvailable ? 'أضيفي المحتوى الخاص عند اختياركِ الصريح مع تشفير الملف.' : 'افتحي قفل الخصوصية لتضمينه.'}/>
          {!privateAvailable && <VaultAccess compact/>}
          {encrypted && <label>عبارة مرور ملف النسخة<input type="password" autoComplete="new-password" value={password}
            onChange={e => setPassword(e.currentTarget.value)} required minLength={12} maxLength={1024}/></label>}
          <button className="btn primary" type="submit" disabled={!ready || busy}><Icon name="folder"/> جهّزي النسخة</button>
        </form>
        {file && <div className="notice row">
          <p>إصدار النسخة ٢، {arDate(file.createdAt)}، {size(file.file.size)}</p>
          <button className="btn secondary" onClick={() => void save()}><Icon name="download"/> احفظي النسخة في الملفات</button>
        </div>}
        <button className="btn ghost" disabled={!ready || busy} onClick={() => void saveFile(exportProfile(state)).catch(report)}>
          <Icon name="download"/> صدّري قائمة الأشخاص والأدعية
        </button>
      </section>
      {importSection}
    </div>
    <section className="card stack">
      <Heading title="كتيّب قابل للطباعة" subtitle="المناسك الأساسية، أدعيتك المختارة، وبيانات طوارئ تختارينها."/>
      <Search label="ابحثي عن دعاء لإضافته للكتيّب" value={prayerQuery} onChange={setQuery}/>
      <fieldset>
        <legend>الأدعية المختارة · {ar(chosen.length)}</legend>
        <div className="split">{listed.map(item => <Toggle key={item.id} label={item.title} value={chosen.includes(item.id)}
          onChange={() => { setChosen(toggle(chosen, item.id)); setDocument(undefined) }}/>)}</div>
      </fieldset>
      <fieldset><legend>بيانات الطوارئ المختارة</legend>
        {state.emergency.reveal.filter(key => state.emergency[key] && !key.endsWith('Photo')).map(key =>
          <Toggle key={key} label={emergencyLabels[key]} value={selectedFields.includes(key)}
            onChange={() => { setFields(toggle(selectedFields, key)); setDocument(undefined) }}/>)}
        {!state.emergency.reveal.some(key => state.emergency[key] && !key.endsWith('Photo')) &&
          <NavLink to="emergency" className="text-link">اختاري بيانات البطاقة من الطوارئ</NavLink>}
      </fieldset>
      <div className="row wrap">
        <button className="btn primary" disabled={busy} onClick={async () => {
          if (document) { await saveFile(document).catch(report); return }
          setBusy(true)
          try { setDocument(await booklet(selected, emergency)) } catch (error) { report(error) }
          finally { setBusy(false) }
        }}><Icon name="download"/> {document ? 'احفظي الكتيّب في الملفات' : 'جهّزي الكتيّب'}</button>
        <button className="btn secondary" disabled={!document} onClick={() => {
          if (!printRef.current) return
          window.print()
        }}>اطبعي الكتيّب</button>
      </div>
    </section>
    <div className="booklet-preview" ref={printRef}>
      {document && <>
        <h1>كتيّب لَبَّيْك</h1>
        <h2>مناسك العمرة</h2>
        {stages.map(stage => <article key={stage.id}><h3>{stage.title}</h3><p>{stage.what}</p><small>{stage.sources[0].name}</small></article>)}
        {selected.length > 0 && <h2>الأدعية المختارة</h2>}
        {selected.map(prayer => <article key={prayer.id}><h3>{prayer.title}</h3><p className={prayer.kind === 'quran' ? 'quran-text' : 'reading'}>{prayer.text}</p><small>{prayer.source.name} · {prayer.source.reference}</small></article>)}
        {emergency && <article><h2>بيانات الطوارئ المختارة</h2><p className="preserve-lines">{emergency}</p></article>}
      </>}
    </div>
  </div>
}
