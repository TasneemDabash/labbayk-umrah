import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { Heading, NavLink, Progress, Toggle } from '../components/ui'
import { ar, arDate, size } from '../content/ar'
import { announce, audioStore, change, report, useStore } from '../database/store'
import { applyUpdate, bootId, checkReadiness, networkUnavailable, operational, requestUpdate, useOffline } from '../offline/client'

const groups = [
  ['shell', 'واجهة التطبيق'], ['routes', 'ملفات التنقّل والصفحات'], ['quran', 'نص القرآن وفهرس السور'], ['adhkar', 'الأذكار'],
  ['guide', 'دليل العمرة'], ['simulation', 'نموذج الكعبة والمطاف'], ['counters', 'عدّادا الطواف والسعي'],
  ['fonts', 'الخطوط العربية'], ['emergency', 'الطوارئ'], ['prayers', 'مكتبة الدعاء'], ['identity', 'الأيقونات والرسوم'],
] as const

export default function Offline() {
  const status = useOffline()
  const { state, ready } = useStore()
  const [audio, setAudio] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const [airplane, setAirplane] = useState(false)
  const [busy, setBusy] = useState(false)
  const [challengeError, setChallengeError] = useState('')
  const [updateError, setUpdateError] = useState('')
  const challenge = state.challenge
  const isReady = operational(status)
  const newRun = Boolean(challenge && challenge.boot !== bootId)
  useEffect(() => {
    let alive = true
    void audioStore.list().then(ids => { if (alive) setAudio(ids.length) }).catch(() => {})
    return () => { alive = false }
  }, [])
  async function start() {
    if (await change(s => {
      s.challenge = { boot: bootId, phrase: 'يا رب يسّر لي هذه الرحلة', practice: false, date: new Date().toISOString() }
    })) {
      setChecked(false)
      setAirplane(false)
      setChallengeError('')
      announce('انحفظ دعاء الاختبار')
    }
  }
  async function finish() {
    if (!checked || !airplane || !challenge?.practice || !newRun || !isReady || !status.installed) return
    setBusy(true)
    setChallengeError('')
    try {
      if (!await networkUnavailable()) { setChallengeError('الجهاز قدر يوصل للإنترنت. فعّلي وضع الطيران وسكّري الواي فاي ثم أعيدي الفحص.'); return }
      if (await change(s => { s.offlineDate = new Date().toISOString(); s.challenge = null })) announce('انحفظ تأكيد فحص وضع الطيران')
    } catch (error) { report(error) }
    finally { setBusy(false) }
  }
  const checks: [string, boolean | null][] = [
    ['خدمة الأوفلاين مسجّلة', status.registered], ['خدمة الأوفلاين نشطة', status.active],
    ['الصفحة تحت إدارة خدمة الأوفلاين', status.controlled], ['مفتوح من الشاشة الرئيسية', status.installed],
    ...groups.map(([key, label]): [string, boolean | null] => {
      const group = status.assets?.groups[key]
      return [label, group ? group.ready === group.total : null]
    }),
    ['قراءة قاعدة البيانات', status.database?.readable ?? null], ['الكتابة التجريبية لقاعدة البيانات', status.database?.writable ?? null],
    ['التحقّق من محتوى كل الملفات', status.assets?.ok ?? null],
  ]
  return <div className="page-stack">
    <Heading title="جاهزية الأوفلاين" subtitle="جهّزي الملفات وافحصيها من الأيقونة المثبّتة على الآيفون قبل السفر."
      actions={<NavLink to="help" search="topic=install" icon="phone" className="btn secondary">طريقة التثبيت</NavLink>}/>
    <section className="card stack offline-lead">
      <div className="row"><div className={'tile-icon ' + (isReady ? 'sage' : 'sand')}><Icon name={isReady ? 'check' : 'download'} size={26}/></div>
        <div><h2>{isReady ? 'الملفات الأساسية جاهزة' : status.checking || !status.active && status.progress ? 'جاري تجهيز التطبيق' : 'افحصي ملفات الأوفلاين'}</h2>
          <p className="subtle">{isReady ? 'التلاوات اختيارية. ضلّ اختبار إعادة الفتح على جهازكِ.' : 'اتّصلي بالإنترنت أثناء التجهيز الأول أو إصلاح الملفات.'}</p></div>
      </div>
      <div className="row wrap">
        <button className="btn primary" disabled={status.checking} onClick={() => void checkReadiness(true)}><Icon name="download"/> تجهيز التطبيق للعمل بدون إنترنت</button>
        <button className="btn secondary" disabled={status.checking} onClick={() => void checkReadiness()}><Icon name="check"/> افحصي جاهزية الأوفلاين</button>
      </div>
      {status.progress && (status.checking || !status.active) && <div className="stack">
        <Progress value={status.progress.checked} max={status.progress.total} label="تقدّم فحص ملفات الأوفلاين"/>
        <p className="subtle">{ar(status.progress.checked)} من {ar(status.progress.total)} ملفات · {size(status.progress.downloaded)} تم تنزيلها</p>
      </div>}
      {status.error && <p className="error-text" role="alert">{status.error}</p>}
      {status.assets && !status.assets.ok && <details className="accordion"><summary>ملفات ناقصة</summary>
        <ul>{status.assets.missing.map(item => <li key={item}><bdi dir="ltr">{item}</bdi></li>)}</ul></details>}
      <p className="subtle">{status.installed ? 'هذا الفحص خاص بالنسخة المثبّتة اللي فتحتيها.' : 'يلزم فتح التطبيق من الشاشة الرئيسية للتحقق من النسخة المثبّتة.'}</p>
    </section>
    <div className="split readiness-detail">
      <section className="card stack"><h2>حالة الملفات والتخزين</h2>
        <dl className="checks">{checks.map(([label, value]) => <div key={label}>
          <dt>{label}</dt><dd className={value === true ? 'good' : undefined}>{value === null ? 'لم يُفحص' : value ? 'جاهز' : 'غير جاهز'}</dd>
        </div>)}</dl>
      </section>
      <section className="card stack"><h2>المساحة والنسخ</h2>
        <dl className="checks">
          <div><dt>حجم الملفات الأساسية</dt><dd>{status.assets ? size(status.assets.bytes) : 'بعد الفحص'}</dd></div>
          <div><dt>التخزين المقدّر للعنوان</dt><dd>{status.usage === null ? 'غير متاح' : size(status.usage)}</dd></div>
          <div><dt>سقف المساحة المقدّر</dt><dd>{status.quota === null ? 'غير متاح' : size(status.quota)}</dd></div>
          <div><dt>وضع التخزين الدائم</dt><dd>{status.persistent === null ? 'غير متاح' : status.persistent ? 'ممنوح' : 'غير ممنوح'}</dd></div>
          <div><dt>التلاوات المحفوظة</dt><dd>{audio === null ? 'لم تُفحص' : ar(audio)}</dd></div>
          <div><dt>آخر تصدير نسخة</dt><dd>{state.backupDate ? arDate(state.backupDate) : 'لسه ما في نسخة'}</dd></div>
          <div><dt>آخر اختبار إعادة فتح مؤكّد منكِ</dt><dd>{state.offlineDate ? arDate(state.offlineDate) : 'لسه ما تمّ'}</dd></div>
        </dl>
        <p className="subtle">التخزين يتأثر بمساحة الجهاز. احتفظي بنسخة تحت «على الـ iPhone الخاص بي» للقراءة بدون اتصال.</p>
        <NavLink to="backup" className="btn secondary" icon="folder">النسخ الاحتياطي</NavLink>
      </section>
    </div>
    <section className="card stack">
      <h2>اختبار وضع الطيران وإعادة الفتح</h2>
      <ol className="instruction-list">
        <li>افتحي التطبيق من الأيقونة اللي ثبّتيها، واكملي تجهيز الملفات.</li>
        <li>احفظي دعاء الاختبار وسجّلي شوطًا تجريبيًا من الزرّين تحت.</li>
        <li>فعّلي وضع الطيران وسكّري الواي فاي. سكّري التطبيق بالكامل من مبدّل التطبيقات.</li>
        <li>افتحي من الأيقونة مجددًا. جرّبي القرآن والأذكار والعدادات والأدعية والأحبّة والرسائل والطوارئ والتخزين.</li>
        <li>ارجعي لهون وتأكّدي إن دعاء الاختبار والشوط بعدها محفوظين، ثم اضغطي تسجيل النتيجة.</li>
      </ol>
      {newRun && <p className="stage-note"><Icon name="check"/> انقرأت بيانات التجربة من تشغيل جديد.</p>}
      {challenge && <div className="stage-note">
        <Icon name="flag" size={20}/><p>{challenge.phrase} · {challenge.practice ? 'شوط تجريبي محفوظ' : 'بانتظار الشوط التجريبي'}</p>
      </div>}
      <div className="row wrap">
        <button className="btn secondary" disabled={!ready || !isReady || Boolean(challenge)} onClick={() => void start()}>احفظي دعاء الاختبار</button>
        <button className="btn secondary" disabled={!challenge || challenge.practice || newRun} onClick={() => void change(s => {
          if (s.challenge) s.challenge.practice = true
        })}>سجّلي شوط الاختبار</button>
        {challenge && <button className="btn ghost compact" onClick={() => void change(s => { s.challenge = null })}>ابدئي اختبارًا جديدًا</button>}
      </div>
      {newRun && <>
        <Toggle label="شفت الدعاء والشوط وفتحت كل الأقسام الأساسية" value={checked} onChange={setChecked}/>
        <Toggle label="شغّلت وضع الطيران وسكّرت الواي فاي" value={airplane} onChange={setAirplane}/>
        <button className="btn primary" disabled={busy || !checked || !airplane || !status.installed || !isReady || !challenge?.practice}
          onClick={() => void finish()}>سجّلي نتيجة وضع الطيران</button>
      </>}
      {challengeError && <p className="error-text" role="alert">{challengeError}</p>}
    </section>
    <section className="card stack">
      <h2>تحديث التطبيق</h2>
      <p className="subtle">{status.waiting ? 'في نسخة جديدة جاهزة. طبّقيها وإنتِ على شاشة هادية.' : 'التحديث يتجهّز عند الاتصال. بتختاري وقت تطبيقه.'}</p>
      <div className="row wrap">
        <button className="btn secondary" onClick={() => void requestUpdate()}><Icon name="rotate"/> افحصي التحديثات</button>
        {status.waiting && <button className="btn primary" onClick={() => {
          setUpdateError(''); void applyUpdate().catch(error => setUpdateError(error.message))
        }}>طبّقي التحديث وأعيدي الفتح</button>}
      </div>
      {updateError && <p className="error-text" role="alert">{updateError}</p>}
    </section>
  </div>
}
