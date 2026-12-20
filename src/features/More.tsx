import { useEffect, useState } from 'react'
import { MadinahArt } from '../components/Art'
import { Icon, type IconName } from '../components/Icon'
import { Heading, NavLink, Sources, Toggle, VaultAccess } from '../components/ui'
import { go, params, type Route } from '../components/router'
import { ar } from '../content/ar'
import { madinah } from '../content/guide'
import { announce, change, useStore } from '../database/store'
import type { Preferences } from '../database/model'
import { profile, type Theme } from '../profiles/profile'

const tools: { to: Route; title: string; detail: string; icon: IconName; tone: string }[] = [
  { to: 'quran', title: 'القرآن الكريم', detail: 'النص الكامل وعلامات القراءة', icon: 'book', tone: 'sage' },
  { to: 'adhkar', title: 'الأذكار', detail: 'أذكار اليوم والعمرة', icon: 'spark', tone: 'sand' },
  { to: 'tasbeeh', title: 'المسبحة', detail: 'عدادات الذكر', icon: 'beads', tone: 'rose' },
  { to: 'letters', title: 'رسالتي إلى الله', detail: 'اكتبي اللي بقلبكِ', icon: 'mail', tone: 'sand' },
  { to: 'madinah', title: 'المدينة المنورة', detail: 'الزيارة وآدابها', icon: 'mosque', tone: 'sage' },
  { to: 'simulation', title: 'الكعبة والمطاف', detail: 'استكشاف المعالم والاتجاه', icon: 'kaaba', tone: 'fern' },
  { to: 'practice', title: 'تدرّبي على العمرة', detail: 'مراجعة تفاعلية وعدّادات مستقلة', icon: 'flag', tone: 'rose' },
  { to: 'emergency', title: 'الطوارئ والمساعدة', detail: 'بطاقة الفندق والاتصال', icon: 'shield', tone: 'rose' },
  { to: 'offline', title: 'جاهزية الأوفلاين', detail: 'تجهيز الملفات واختبار وضع الطيران', icon: 'plane', tone: 'fern' },
  { to: 'backup', title: 'النسخ الاحتياطي', detail: 'حفظ واستعادة وكتيّب', icon: 'folder', tone: 'sand' },
  { to: 'settings', title: 'الإعدادات', detail: 'المظهر والنص والخصوصية', icon: 'settings', tone: 'sage' },
  { to: 'help', title: 'دليل الاستخدام', detail: 'التثبيت والإعداد خطوة بخطوة', icon: 'info', tone: 'fern' },
]
const themes: Record<Theme, string> = { system: 'حسب الجهاز', day: 'نهاري', night: 'ليلي', haram: 'وضع الحرم' }

function Settings() {
  const { state, ready } = useStore()
  const { prefs } = state
  const [name, setName] = useState(prefs.name)
  useEffect(() => setName(prefs.name), [prefs.name])
  function preference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    void change(s => { s.prefs[key] = value })
  }
  return <div className="page-stack">
    <Heading title="الإعدادات" subtitle="اختاري الأسلوب المريح إلكِ. إعداداتكِ بتظل على جهازكِ."/>
    <form className="card stack" onSubmit={async e => {
      e.preventDefault()
      if (await change(s => { s.prefs.name = name.trim(); s.prefs.welcome = true })) announce('انحفظ الاسم على جهازكِ')
    }}>
      <h2>تخصيص رحلتكِ</h2>
      <label>اسمكِ (اختياري)<input value={name} maxLength={180} onChange={e => setName(e.currentTarget.value)} autoComplete="off"/></label>
      <div className="row wrap">
        <button className="btn primary" disabled={!ready} type="submit"><Icon name="check"/> احفظي الاسم</button>
        <NavLink to="backup" className="btn secondary" icon="folder">استوردي تخصيصًا محليًا</NavLink>
      </div>
    </form>
    <div className="split">
      <section className="card stack">
        <h2>المظهر والقراءة</h2>
        <div className="segmented" aria-label="المظهر">
          {(Object.entries(themes) as [Theme, string][]).map(([key, name]) => <button key={key} disabled={!ready}
            aria-pressed={prefs.theme === key} onClick={() => preference('theme', key)}>{name}</button>)}
        </div>
        <label>حجم الخط · {ar(prefs.font)}٪<input type="range" min={100} max={200} step={10} value={prefs.font} disabled={!ready}
          onChange={e => preference('font', Number(e.currentTarget.value))}/></label>
        <label>تباعد سطور القراءة · {ar(prefs.line)}<input type="range" min={1.4} max={3} step=".05" value={prefs.line} disabled={!ready}
          onChange={e => preference('line', Number(e.currentTarget.value))}/></label>
        <p className="reading">يا رب يسّر لي الخير حيث كان.</p>
        <Toggle label="تباين أعلى" value={prefs.contrast} disabled={!ready} onChange={value => preference('contrast', value)}/>
        <Toggle label="تقليل الحركة" value={prefs.reduced} disabled={!ready} onChange={value => preference('reduced', value)}/>
        <Toggle label="عرض موفّر للطاقة" value={prefs.lowPower} disabled={!ready} description="يعرض مخطط الكعبة ثنائي الأبعاد." onChange={value => preference('lowPower', value)}/>
        <Toggle label="حركة المقدّمة" value={prefs.intro} disabled={!ready} onChange={value => preference('intro', value)}/>
        <button className="btn ghost" disabled={!ready} onClick={() => void change(s => { s.prefs.welcome = false }).then(ok => { if (ok) go('home') })}>
          إعادة فتح المقدّمة
        </button>
      </section>
      <div className="stack">
        <section className="card stack">
          <h2>العبادة والعدّادات</h2>
          <Toggle label="إبقاء الشاشة مضاءة أثناء العدّ" value={prefs.wake} disabled={!ready || !navigator.wakeLock}
            description={!navigator.wakeLock ? 'هذه الإمكانية غير متاحة في متصفحك.' : 'التفعيل عند دعم المتصفح وأثناء عرض العداد.'}
            onChange={value => preference('wake', value)}/>
          <Toggle label="الضغط المطوّل لتأكيد الشوط" value={prefs.hold} disabled={!ready} onChange={value => preference('hold', value)}/>
          <Toggle label="المؤشّرات الاختيارية" value={prefs.feedback} disabled={!ready} onChange={value => preference('feedback', value)}/>
          <Toggle label="الصوت الاختياري للمسبحة" value={prefs.sound} disabled={!ready || !prefs.feedback} onChange={value => preference('sound', value)}/>
          <Toggle label="الاهتزاز الاختياري" value={prefs.vibration && typeof navigator.vibrate === 'function'}
            disabled={!ready || !prefs.feedback || typeof navigator.vibrate !== 'function'} onChange={value => preference('vibration', value)}/>
        </section>
        <section className="card stack">
          <h2>الخصوصية</h2>
          <Toggle label="إغلاق القفل عند مغادرة التطبيق" value={prefs.lockBackground} disabled={!ready} onChange={value => preference('lockBackground', value)}/>
          <label>القفل عند عدم الاستخدام<select value={prefs.lockMinutes} onChange={e => preference('lockMinutes', Number(e.currentTarget.value) as Preferences['lockMinutes'])}>
            {[1, 3, 5, 10].map(minutes => <option key={minutes} value={minutes}>{ar(minutes)} د</option>)}
          </select></label>
          <VaultAccess compact/>
        </section>
      </div>
    </div>
  </div>
}

function Madinah() {
  const [place, setPlace] = useState<(typeof madinah)[number]['id']>('nabawi')
  const active = madinah.find(item => item.id === place) ?? madinah[0]
  return <div className="page-stack">
    <Heading title="المدينة المنورة" subtitle="زيارة المدينة مستقلة عن مناسك العمرة."/>
    <div className="card madinah-hero"><MadinahArt/><p>المسجد النبوي وما حوله</p></div>
    <div className="split">
      <section className="card stack">
        <h2>معالم الزيارة</h2>
        <div className="segmented">{madinah.map(item => <button key={item.id} aria-pressed={active.id === item.id}
          onClick={() => setPlace(item.id)}>{item.title}</button>)}</div>
        <p className="subtle">ترتيب مكاني تقريبي للتعلّم. لحركة المشاة اتّبعي الإشارات الرسمية.</p>
        <div className="madinah-map" aria-label="مخطط معالم المدينة">
          <button aria-pressed={active.id === 'uhud'} className="map-uhud" onClick={() => setPlace('uhud')}><Icon name="pin" size={16}/> أُحد</button>
          <button aria-pressed={active.id === 'nabawi'} className="map-nabawi" onClick={() => setPlace('nabawi')}><Icon name="mosque" size={17}/> المسجد النبوي</button>
          <button aria-pressed={active.id === 'baqi'} className="map-baqi" onClick={() => setPlace('baqi')}><Icon name="pin" size={16}/> البقيع</button>
          <button aria-pressed={active.id === 'quba'} className="map-quba" onClick={() => setPlace('quba')}><Icon name="pin" size={16}/> قباء</button>
        </div>
      </section>
      <div className="stack">
        <section className="card stack"><span className="eyebrow">{active.category}</span><h2>{active.title}</h2><p>{active.body}</p>
          {active.id === 'nabawi' && <div className="row wrap">
            <NavLink to="prayers" search="read=h-enter" className="btn ghost">دعاء الدخول</NavLink>
            <NavLink to="prayers" search="read=h-exit" className="btn ghost">دعاء الخروج</NavLink>
          </div>}
        </section>
        <Sources values={active.sources}/>
      </div>
    </div>
  </div>
}

function Help() {
  const installOpen = params().get('topic') === 'install'
  return <div className="page-stack help-view">
    <Heading title="دليل استخدام لَبَّيْك" subtitle="التثبيت، الأوفلاين، والخصوصية."/>
    <details open={installOpen} className="card accordion"><summary>ثبّتي التطبيق على الآيفون</summary>
      <ol className="instruction-list">
        <li>افتحي رابط التطبيق في Safari على الآيفون.</li>
        <li>اضغطي «مشاركة». في بعض ترتيبات Safari افتحي قائمة الصفحة أولًا، ثم «مشاركة».</li>
        <li>اختاري «إضافة إلى الشاشة الرئيسية». إذا ما ظهرت، انزلي إلى «تعديل الإجراءات» وأضيفيها.</li>
        <li>فعّلي «الفتح كتطبيق ويب» إذا ظهر الخيار، واضغطي «إضافة».</li>
        <li>سكّري Safari وافتحي لَبَّيْك من الأيقونة الجديدة. جهّزي الأوفلاين داخل هذه النسخة.</li>
      </ol>
      <p className="subtle">النسخ المثبّتة وSafari ممكن يكون عندها مساحات تخزين مختلفة. انقلي بياناتكِ بالنسخ الاحتياطي عند الحاجة.</p>
      <a className="text-link" href="https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios" target="_blank" rel="noreferrer noopener">دليل Apple عند الاتصال</a>
    </details>
    <details className="card accordion" open={!installOpen}><summary>جهّزي الأوفلاين قبل السفر</summary>
      <ol className="instruction-list">
        <li>من الأيقونة المثبّتة، افتحي «جاهزية الأوفلاين» ثم «تجهيز التطبيق للعمل بدون إنترنت».</li>
        <li>استني اكتمال الملفات، واضغطي «افحصي جاهزية الأوفلاين».</li>
        <li>احفظي دعاء الاختبار وشوطه، وشغّلي وضع الطيران مع إغلاق الواي فاي.</li>
        <li>سكّري التطبيق من مبدّل التطبيقات وارجعي افتحيه من الأيقونة. جرّبي المناسك والقرآن والأدعية والطوارئ.</li>
        <li>ارجعي إلى الجاهزية وسجّلي نتيجة الاختبار. احتفظي بنسخة وكتيّب وبطاقة طوارئ في الملفات.</li>
      </ol>
      <NavLink to="offline" className="btn secondary" icon="plane">افتحي فحص الجاهزية</NavLink>
    </details>
    <details className="card accordion"><summary>أضيفي دعاءً وشخصًا</summary>
      <p>من «أدعيتي» اختاري «إضافة دعاء»، واكتبي العنوان والنص ثم احفظيه. من «أحبّتي» اضغطي «إضافة شخص» وسجّلي معلوماته والأدعية اللي بتحبّي تتذكّريها.</p>
      <p>اختاري «خاص» عند إضافة دعاء أو شخص مشفّر. من «رسالتي إلى الله» بتقدري تفعّلي كلمة المرور للرسائل.</p>
    </details>
    <details className="card accordion"><summary>احفظي نسخة وأعيديها</summary>
      <p>من «النسخ الاحتياطي» اختاري التشفير والصور والمحتوى الخاص حسب رغبتك. جهّزي النسخة، ثم احفظيها في «على الـ iPhone الخاص بي».</p>
      <p>للاستعادة اختاري ملف JSON، وأدخلي عبارة مرور النسخة إذا كانت مشفّرة. بعد التحقّق اختاري دمج البيانات أو الاستبدال بعد التأكيد.</p>
      <NavLink to="backup" className="text-link">افتحي النسخ الاحتياطي <Icon name="left"/></NavLink>
    </details>
    <details className="card accordion"><summary>الخصوصية ومصادر الإرشاد</summary>
      <p>الأسماء والدعاء والرسائل والصور تُحفَظ محليًا. عبارة المرور تُستخدم لفك التشفير داخل التطبيق. احتفظي بها عند اختيار تشفير أي محتوى أو نسخة.</p>
      <p>كل مرحلة تعرض مراجعها. عند ظرف خاص في النسك تواصلي مع جهة إفتاء معروفة، وعند الخطر اتبعي توجيهات الجهات في المكان.</p>
    </details>
  </div>
}

export default function More({ route }: { route: Route }) {
  if (route === 'settings') return <Settings/>
  if (route === 'help') return <Help/>
  if (route === 'madinah' && profile.features.madinah) return <Madinah/>
  return <div className="page-stack">
    <Heading title="المزيد" subtitle="القراءة والذكر، وأدواتكِ خلال الرحلة."/>
    <div className="more-grid">
      {tools.filter(item => (item.to !== 'letters' || profile.features.letters) && (item.to !== 'madinah' || profile.features.madinah))
        .map(item => <NavLink to={item.to} className="card more-card" key={item.to}>
          <span className={'tile-icon ' + item.tone}><Icon name={item.icon}/></span>
          <span><strong>{item.title}</strong><small>{item.detail}</small></span><Icon name="left" size={16}/>
        </NavLink>)}
    </div>
  </div>
}
