import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { useAutoScroll, useReadings } from '../components/hooks'
import { Empty, Heading, NavLink, Progress, Search, SourceNote, Toggle, useConfirm } from '../components/ui'
import { ar, normalize, size } from '../content/ar'
import { adhkarGroups } from '../content/prayers'
import { loadQuran, QURAN_NOTICE, verseText, type Quran as QuranData } from '../content/quran-data'
import { change, announce, audioStore, report, useStore } from '../database/store'
import { toggle, unique } from '../database/model'
import { profile } from '../profiles/profile'
import { params } from '../components/router'

const PAGE = 32
const MAX_AUDIO = 32 * 1024 * 1024
const mediaTypes: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' }

function audioDuration(url: string, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    const player = new Audio()
    const timer = setTimeout(() => finish(), 7000)
    const abort = () => finish()
    function finish(duration?: number) {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      player.onloadedmetadata = null
      player.onerror = null
      player.removeAttribute('src')
      player.load()
      if (duration && Number.isFinite(duration)) resolve(duration)
      else reject(new Error('تعذّر فتح التلاوة. جرّبي ملف MP3 أو M4A صالحًا.'))
    }
    signal.addEventListener('abort', abort, { once: true })
    player.preload = 'metadata'
    player.onloadedmetadata = () => finish(player.duration)
    player.onerror = () => finish()
    player.src = url
  })
}

function Recitation({ surah, jump }: { surah: number; jump: (id: number) => void }) {
  const [url, setUrl] = useState('')
  const [info, setInfo] = useState<{ bytes: number; name: string }>()
  const [repeat, setRepeat] = useState(false)
  const [pending, setPending] = useState<File>()
  const [progress, setProgress] = useState<number | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')
  const control = useRef<AbortController | null>(null)
  const confirm = useConfirm()
  useEffect(() => {
    let alive = true
    let src = ''
    setUrl('')
    setInfo(undefined)
    void audioStore.get(surah).then(value => {
      if (value && alive) {
        src = URL.createObjectURL(value.blob)
        setUrl(src)
        setInfo({ bytes: value.blob.size, name: value.name })
      }
    }).catch(report)
    return () => { alive = false; if (src) URL.revokeObjectURL(src); control.current?.abort() }
  }, [surah, version])
  useEffect(() => {
    setPending(undefined); setProgress(null); setError('')
  }, [surah])
  async function prepare(file: File) {
    if (control.current) return
    const type = mediaTypes[file.name.toLowerCase().split('.').at(-1) ?? '']
    if (!type || file.size > MAX_AUDIO || !file.size) {
      setError('اختاري ملف MP3 أو M4A أو AAC أو WAV صالحًا، حجمه حتى ٣٢ م.ب.')
      return
    }
    const controller = new AbortController()
    control.current = controller
    setError('')
    setProgress(0)
    setPending(file)
    const reader = file.stream().getReader()
    const cancel = () => { void reader.cancel().catch(() => {}) }
    controller.signal.addEventListener('abort', cancel, { once: true })
    const chunks: ArrayBuffer[] = []
    let bytes = 0
    let testUrl = ''
    try {
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(Uint8Array.from(value).buffer)
        bytes += value.byteLength
        setProgress(Math.floor(bytes / file.size * 95))
      }
      if (controller.signal.aborted) return
      if (bytes !== file.size) throw new Error('قراءة الملف غير مكتملة. أعيدي المحاولة.')
      const blob = new Blob(chunks, { type })
      testUrl = URL.createObjectURL(blob)
      await audioDuration(testUrl, controller.signal)
      if (controller.signal.aborted) return
      await audioStore.save(surah, blob, file.name)
      if (controller.signal.aborted) return
      setPending(undefined)
      setVersion(value => value + 1)
      announce('انحفظت التلاوة للأوفلاين')
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure instanceof Error && /[\u0600-\u06ff]/.test(failure.message)) setError(failure.message)
      else report(failure)
    } finally {
      if (testUrl) URL.revokeObjectURL(testUrl)
      reader.releaseLock()
      control.current = null
      setProgress(null)
    }
  }
  async function remove() {
    if (!await confirm('حذف التلاوة المحفوظة', 'رح يتم تحرير مساحة هذا الملف الصوتي من التطبيق.', 'احذفي التلاوة')) return
    try { await audioStore.remove(surah); setVersion(value => value + 1) } catch (error) { report(error) }
  }
  return <details className="card accordion">
    <summary>التلاوة الصوتية {info ? '· محفوظة ' + size(info.bytes) : '· اختيارية'}</summary>
    <div className="stack">
      <p className="subtle">اختاري تلاوة تملكين حق استخدامها من تطبيق الملفات. النص متاح مع الصوت أو بدونه.</p>
      {url ? <><audio controls preload="metadata" src={url} loop={repeat} aria-label="تشغيل التلاوة المحفوظة"
        onError={() => setError('تعذّر تشغيل التلاوة المحفوظة. احذفي الملف واستوردي نسخة سليمة.')} />
        <div className="row between wrap"><small className="muted">{info?.name} · {info && size(info.bytes)}</small>
          <button className="btn danger compact" onClick={() => void remove()}>احذفي التلاوة</button></div>
        <Toggle label="تكرار التلاوة" value={repeat} onChange={setRepeat}/>
      </> : <p className="muted">التلاوة غير محفوظة لهذه السورة.</p>}
      <label>استوردي تلاوة لهذه السورة<input type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,.mp3,.m4a,.aac,.wav" disabled={progress !== null}
        onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void prepare(file) }}/></label>
      {progress !== null && <div className="stack">
        <Progress value={progress} max={100} label="تقدّم حفظ التلاوة"/><span className="muted">{ar(progress)}٪ من {pending && size(pending.size)}</span>
        <button className="btn secondary" onClick={() => { control.current?.abort(); setError('تمّ إلغاء الاستيراد.') }}>إلغاء الاستيراد</button>
      </div>}
      {pending && progress === null && <button className="btn secondary" onClick={() => void prepare(pending)}>إعادة المحاولة</button>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="row between wrap">
        <button className="btn ghost compact" onClick={() => jump(surah - 1)} disabled={surah <= 1}><Icon name="right"/> السورة السابقة</button>
        <button className="btn ghost compact" onClick={() => jump(surah + 1)} disabled={surah >= 114}>السورة التالية <Icon name="left"/></button>
      </div>
    </div>
  </details>
}

function Adhkar() {
  const readings = useReadings()
  const { state } = useStore()
  const confirm = useConfirm()
  const [selected, setSelected] = useState<(typeof adhkarGroups)[number]['id']>('morning')
  const group = adhkarGroups.find(item => item.id === selected) ?? adhkarGroups[0]
  const travelVerses = useRef<string[]>([])
  const [versesLoaded, setVersesLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    void loadQuran().then(quran => {
      if (alive) {
        travelVerses.current = [13, 14].map(verse => verseText(quran.surahs[42], verse))
        setVersesLoaded(true)
      }
    }).catch(report)
    return () => { alive = false }
  }, [])
  return <div className="page-stack">
    <Heading title="الأذكار" subtitle="اقرئي الذكر ومرجعه. عدّاد القراءة وسيلة شخصية للمتابعة."
      actions={<NavLink to="quran" className="btn secondary" icon="book">القرآن الكريم</NavLink>}/>
    <div className="segmented" aria-label="أقسام الأذكار">{adhkarGroups.map(item => <button key={item.id}
      aria-pressed={group.id === item.id} onClick={() => setSelected(item.id)}>{item.title}</button>)}</div>
    <div className="card stack"><h2>{group.title}</h2>
      {'note' in group && <p className="subtle">{group.note}</p>}
      {group.id === 'travel' && versesLoaded && <div className="stack">
        <p className="reading">{travelVerses.current.join('\n')}</p>
        <NavLink to="quran" search="surah=43&verse=13" className="text-link">الزخرف ١٣–١٤</NavLink>
      </div>}
    </div>
    {group.prayers.map(id => {
      const prayer = readings.find(item => item.id === id)
      if (!prayer) return null
      const count = state.adhkar[group.id + '-' + id] ?? 0
      return <section className="card stack" key={id}>
        <h2>{prayer.title}</h2><blockquote className="reading">{prayer.text}</blockquote><SourceNote source={prayer.source}/>
        <div className="row wrap">
          <button className="btn secondary" onClick={() => void change(s => {
            const key = group.id + '-' + id
            s.adhkar[key] = (s.adhkar[key] ?? 0) + 1
          })}><Icon name="check"/> قرأتُه · {ar(count)}</button>
          {count > 0 && <button className="btn ghost" onClick={async () => {
            if (await confirm('تصفير متابعة الذكر', 'ابدئي متابعة هذا الذكر من جديد.', 'صفّري العدّاد')) {
              void change(s => { delete s.adhkar[group.id + '-' + id] })
            }
          }}>تصفير</button>}
        </div>
      </section>
    })}
  </div>
}

type QuranView = 'index' | 'bookmarks' | 'favorites'
function QuranReader() {
  const { state } = useStore()
  const [quran, setQuran] = useState<QuranData | null>(null)
  const [loadingError, setLoadingError] = useState('')
  const [tryAgain, retry] = useState(0)
  const [surahId, setSurah] = useState<number | null>(() => Number(params().get('surah')) || null)
  const [focusVerse, setFocus] = useState(() => Number(params().get('verse')) || 1)
  const [offset, setOffset] = useState(() => Math.floor((focusVerse - 1) / PAGE) * PAGE)
  const [view, setView] = useState<QuranView>('index')
  const [query, setQuery] = useState('')
  const [verse, setVerse] = useState('')
  const [scroll, setScroll] = useState(false)
  const [speed, setSpeed] = useState(25)
  const [big, setBig] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  useAutoScroll(content, scroll, speed, () => setScroll(false))
  useEffect(() => {
    let alive = true
    setLoadingError('')
    void loadQuran().then(data => { if (alive) setQuran(data) }).catch(error => {
      if (alive) setLoadingError(error instanceof Error ? error.message : 'تعذّر فتح نص القرآن.')
    })
    return () => { alive = false }
  }, [tryAgain])
  const surah = quran && surahId ? quran.surahs[surahId - 1] : null
  useEffect(() => {
    const root = content.current
    if (root) {
      const target = root.querySelector<HTMLElement>('[data-verse="' + focusVerse + '"]')
      root.scrollTop = target ? target.offsetTop - 6 : 0
    }
    setScroll(false)
  }, [offset, focusVerse, surahId, quran])
  const normalized = normalize(query)
  const hits = useMemo(() => {
    if (!quran || normalized.length < 2 || surahId) return []
    const result: { surah: number; verse: number }[] = []
    for (const item of quran.surahs) {
      item.normalized.forEach((text, index) => { if (result.length < 70 && text.includes(normalized)) result.push({ surah: item.id, verse: index + 1 }) })
      if (result.length === 70) break
    }
    return result
  }, [quran, normalized, surahId])

  function open(id: number, number = 1) {
    const selected = quran?.surahs[id - 1]
    if (!selected) return
    const target = Math.max(1, Math.min(selected.count, number))
    setSurah(id)
    setFocus(target)
    setOffset(Math.floor((target - 1) / PAGE) * PAGE)
    setVerse('')
    void change(s => { s.quran.last = id + ':' + target })
  }
  function openKey(key: string) {
    const [chapter, number] = key.split(':').map(Number)
    open(chapter, number)
  }
  const known = view === 'favorites' ? state.quran.favorites : state.quran.bookmarks
  const source = <p className="subtle">{QURAN_NOTICE} <a className="text-link" href="https://tanzil.net/" target="_blank" rel="noreferrer noopener">مشروع تنزيل</a></p>
  if (loadingError) return <div className="page-stack"><Heading title="القرآن الكريم"/><Empty title="تعذّر قراءة النص" message={loadingError}>
    <button className="btn secondary" onClick={() => retry(tryAgain + 1)}>إعادة المحاولة</button><NavLink to="offline" className="btn secondary">جاهزية الأوفلاين</NavLink>
  </Empty></div>
  if (!quran) return <div className="loading" role="status">جاري فتح نصّ القرآن…</div>
  if (!surah) return <div className="page-stack">
    <Heading title="القرآن الكريم" subtitle={ar(quran.surahs.length) + ' سورة بالنص العثماني المحفوظ على جهازكِ.'}
      actions={<NavLink to="adhkar" icon="hands" className="btn secondary">الأذكار</NavLink>}/>
    <div className="card stack">
      <Search value={query} onChange={text => { setQuery(text); setView('index') }} label="ابحثي عن سورة أو كلمات من آية"/>
      <div className="segmented" aria-label="أقسام القرآن">
        {([['index', 'فهرس السور'], ['bookmarks', 'العلامات'], ['favorites', 'الآيات المفضّلة']] as const)
          .map(([value, label]) => <button key={value} aria-pressed={view === value} onClick={() => { setView(value); setQuery('') }}>{label}</button>)}
      </div>
      {state.quran.last && <button className="btn primary" onClick={() => openKey(state.quran.last!)}><Icon name="bookmark"/> كمّلي من آخر قراءة</button>}
      <Progress label="الآيات التي تابعت قراءتها" value={state.quran.read.length} max={6236}/>
      <small>{ar(state.quran.read.length)} من {ar(6236)} آيات مُعلّمة كمقروءة</small>
    </div>
    {view === 'index' ? <>
      <div className="surah-index">{quran.surahs.filter(item => !normalized || normalize(item.name + ' ' + item.id).includes(normalized))
        .map(item => <button className="card surah-link" key={item.id} onClick={() => open(item.id)}>
          <span className="surah-number">{ar(item.id)}</span><strong>{item.name}</strong><small>{ar(item.count)} آية</small><Icon name="left" size={16}/>
        </button>)}</div>
      {normalized && <section className="stack">
        <h2>نتائج البحث في الآيات</h2>
        {!hits.length && <p className="muted">{normalized.length < 2 ? 'اكتبي حرفين على الأقل.' : 'ما لقينا آيات بهالكلمات.'}</p>}
        {hits.map(({ surah: chapter, verse: number }) => <button className="card verse-hit" key={chapter + ':' + number}
          onClick={() => open(chapter, number)}><span className="eyebrow">{quran.surahs[chapter - 1].name} · آية {ar(number)}</span>
          <span className="reading">{verseText(quran.surahs[chapter - 1], number)}</span></button>)}
        {hits.length >= 70 && <p className="subtle">ظهرت أول ٧٠ نتيجة. اكتبي كلمات أكثر لتضييق البحث.</p>}
      </section>}
    </> : <>
      {!known.length && <Empty title={view === 'favorites' ? 'لسه ما في آيات مفضّلة' : 'لسه ما في علامات'} icon="bookmark"/>}
      {known.map(key => {
        const [chapter, number] = key.split(':').map(Number)
        const item = quran.surahs[chapter - 1]
        if (!item || number > item.count) return null
        return <button key={key} className="card verse-hit" onClick={() => openKey(key)}>
          <span className="eyebrow">{item.name} · آية {ar(number)}</span><span className="reading">{verseText(item, number)}</span>
        </button>
      })}
    </>}{source}
  </div>
  const start = Math.max(0, Math.min(offset, Math.floor((surah.count - 1) / PAGE) * PAGE))
  return <div className={'page-stack quran-reader' + (state.quran.night ? ' quran-night' : '')}>
    <Heading title={'سورة ' + surah.name} subtitle={ar(surah.count) + ' آية'}
      actions={<button className="btn secondary" onClick={() => setSurah(null)}><Icon name="right"/> فهرس السور</button>}/>
    <div className="card stack">
      <div className="row wrap">
        <button className="btn secondary compact" aria-pressed={state.quran.night} onClick={() => void change(s => { s.quran.night = !s.quran.night })}><Icon name="moon"/> قراءة ليلية</button>
        <button className="btn secondary compact" aria-pressed={big} onClick={() => setBig(!big)}>خط أكبر</button>
        <button className="btn secondary compact" aria-pressed={scroll} onClick={() => setScroll(!scroll)}>{scroll ? 'أوقفي التمرير' : 'تمرير تلقائي'}</button>
      </div>
      {scroll && <label>سرعة التمرير<input type="range" min="10" max="100" value={speed} onChange={e => setSpeed(Number(e.currentTarget.value))}/></label>}
      <form className="row wrap jump-verse" onSubmit={e => {
        e.preventDefault()
        const number = Number(normalize(verse))
        if (Number.isInteger(number) && number > 0) open(surah.id, number)
      }}>
        <label>رقم الآية<input type="text" inputMode="numeric" value={verse} maxLength={3} onChange={e => setVerse(e.currentTarget.value)}/></label>
        <button type="submit" disabled={!verse} className="btn secondary compact">انتقلي إلى الآية</button>
      </form>
    </div>
    <div ref={content} tabIndex={0} aria-label="قراءة آيات السورة" onTouchStart={() => setScroll(false)} onWheel={() => setScroll(false)}
      className={'card verse-reader' + (big ? ' verse-reader-large' : '')}>
      {start === 0 && surah.opening && <p className="basmala">{surah.opening}</p>}
      {surah.verses.slice(start, start + PAGE).map((_, index) => {
        const number = start + index + 1
        const key = surah.id + ':' + number
        return <article key={key} data-verse={number} className={'verse-item' + (number === focusVerse && number > 1 ? ' verse-highlight' : '')}>
          <p className="quran-text">{verseText(surah, number)} <bdi className="verse-number">{ar(number)}</bdi></p>
          <div className="row wrap">
            <button className="icon-button" aria-label={'علامة الآية ' + ar(number)} aria-pressed={state.quran.bookmarks.includes(key)}
              onClick={() => void change(s => { s.quran.bookmarks = toggle(s.quran.bookmarks, key); s.quran.last = key })}><Icon name="bookmark"/></button>
            <button className="icon-button" aria-label={'تفضيل الآية ' + ar(number)} aria-pressed={state.quran.favorites.includes(key)}
              onClick={() => void change(s => { s.quran.favorites = toggle(s.quran.favorites, key) })}><Icon name="heart"/></button>
            <button className="btn ghost compact" onClick={() => void change(s => {
              s.quran.last = key; s.quran.read = unique([...s.quran.read, key])
            }).then(ok => { if (ok) announce('انحفظ موضع القراءة') })}>
              <Icon name={state.quran.read.includes(key) ? 'check' : 'bookmark'} size={17}/> احفظي موضع القراءة
            </button>
          </div>
        </article>
      })}
    </div>
    <div className="row between wrap">
      <button className="btn secondary" disabled={start === 0} onClick={() => open(surah.id, Math.max(1, start - PAGE + 1))}><Icon name="right"/> الآيات السابقة</button>
      <span className="subtle">{ar(start + 1)}–{ar(Math.min(surah.count, start + PAGE))}</span>
      <button className="btn secondary" disabled={start + PAGE >= surah.count} onClick={() => open(surah.id, start + PAGE + 1)}>الآيات التالية <Icon name="left"/></button>
    </div>
    {profile.features.audio && <Recitation surah={surah.id} jump={open}/>}
    {source}
  </div>
}

export default function Quran({ adhkarOnly }: { adhkarOnly: boolean }) {
  return adhkarOnly ? <Adhkar/> : <QuranReader/>
}
