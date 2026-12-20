import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { Heading, NavLink, SourceNote, Toggle } from '../components/ui'
import { copyText, saveFile } from '../components/files'
import { emergencyNumbers } from '../content/sources'
import { announce, change, report, useStore } from '../database/store'
import { emergencyKeys, emergencyLabels, toggle, type Emergency as Details, type EmergencyKey } from '../database/model'
import { useUpdateGuard } from '../offline/client'

const arabicMessage = 'أنا تائهة عن مجموعتي. ممكن تساعدني أتواصل معهم أو أوصل إلى الفندق؟ شكرًا.'
const englishMessage = 'I am separated from my group. Please help me contact them or get to my hotel. Thank you.'
const photos = ['hotelPhoto', 'busPhoto'] as const
const phoneKeys = new Set<EmergencyKey>(['hotelPhone', 'leaderPhone', 'familyPhone', 'familyPhone2'])
function isPhoto(key: EmergencyKey): key is typeof photos[number] {
  return key === 'hotelPhoto' || key === 'busPhoto'
}
function dial(value: string) {
  const converted = value.replace(/[٠-٩۰-۹]/g, char => String(char.charCodeAt(0) - (char.charCodeAt(0) < 0x6f0 ? 0x660 : 0x6f0))).replace(/[\s()\-.]/g, '')
  return /^\+?\d{3,20}$/.test(converted) ? converted : ''
}
function image(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const result = new Image()
    result.onload = () => resolve(result)
    result.onerror = () => reject(new Error('تعذّر فتح الصورة. اختاري صورة JPEG أو PNG من جهازكِ.'))
    result.src = src
  })
}
async function compress(file: File) {
  if (file.size > 40 * 1024 * 1024) throw new Error('الصورة أكبر من ٤٠ م.ب. اختاري نسخة أصغر.')
  const url = URL.createObjectURL(file)
  try {
    const source = await image(url)
    if (!source.naturalWidth || !source.naturalHeight) throw new Error('تعذّر قراءة حجم الصورة.')
    const scale = Math.min(1, 1080 / Math.max(source.naturalWidth, source.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(source.naturalWidth * scale)
    canvas.height = Math.round(source.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('تعذّرت معالجة الصورة.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', .78)
  } finally { URL.revokeObjectURL(url) }
}

function disclosure(data: Details) {
  return emergencyKeys.filter(key => data.reveal.includes(key) && data[key])
}
async function cardImage(data: Details, selection: EmergencyKey[], qr: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('تعذّر تجهيز الصورة.')
  await document.fonts.load('31px "Plex Arabic"').catch(() => [])
  const loaded = await Promise.all(selection.filter(isPhoto).map(key => image(data[key]).then(bitmap => ({ key, bitmap }))))
  const qrImage = qr ? await image(qr) : null
  type PrintLine = { value: string; rtl: boolean; font: string; leading: number }
  const lines: PrintLine[] = []
  function paragraph(words: string, rtl: boolean, font: string, leading: number) {
    ctx!.font = font
    for (const paragraph of words.split('\n')) {
      let line = ''
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + ' ' + word : word
        if (line && ctx!.measureText(next).width > 780) {
          lines.push({ value: line, rtl, font, leading })
          line = word
        } else line = next
      }
      lines.push({ value: line, rtl, font, leading })
    }
  }
  paragraph('الطوارئ والمساعدة', true, '600 56px "Plex Arabic"', 75)
  paragraph(arabicMessage, true, '35px "Plex Arabic"', 54)
  paragraph(englishMessage, false, '28px system-ui', 44)
  selection.filter(key => !isPhoto(key)).forEach(key => {
    paragraph(emergencyLabels[key], true, '600 23px "Plex Arabic"', 38)
    paragraph(data[key], !phoneKeys.has(key) && key !== 'hotelEnglish', '31px "Plex Arabic"', 46)
  })
  const height = 136 + lines.reduce((sum, line) => sum + line.leading, 0) + loaded.length * 312 + (qrImage ? 220 : 0)
  canvas.width = 900
  canvas.height = height
  ctx.fillStyle = '#faf5e9'
  ctx.fillRect(0, 0, 900, height)
  ctx.fillStyle = '#24473a'
  ctx.fillRect(0, 0, 900, 19)
  let y = 95
  for (const line of lines) {
    ctx.font = line.font
    ctx.direction = line.rtl ? 'rtl' : 'ltr'
    ctx.textAlign = line.rtl ? 'right' : 'left'
    ctx.fillText(line.value, line.rtl ? 842 : 58, y, 780)
    y += line.leading
  }
  for (const picture of loaded) {
    const scale = Math.min(780 / picture.bitmap.width, 236 / picture.bitmap.height)
    ctx.font = '600 25px "Plex Arabic"'; ctx.direction = 'rtl'; ctx.textAlign = 'right'
    ctx.fillText(emergencyLabels[picture.key], 842, y)
    ctx.drawImage(picture.bitmap, 842 - scale * picture.bitmap.width, y + 12, scale * picture.bitmap.width, scale * picture.bitmap.height)
    y += 312
  }
  if (qrImage) ctx.drawImage(qrImage, 622, y - 20, 218, 218)
  const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!png) throw new Error('تعذّر حفظ صورة بطاقة الطوارئ.')
  return new File([png], 'labbayk-emergency.png', { type: 'image/png' })
}

function LostCard({ data }: { data: Details }) {
  const selection = disclosure(data)
  const [qrSelection, setSelection] = useState<EmergencyKey[]>([])
  const [qr, setQr] = useState('')
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<File | undefined>()
  const qrCandidates = selection.filter(key => phoneKeys.has(key) || ['hotel', 'hotelEnglish', 'address', 'meeting'].includes(key))
  useEffect(() => { setQr(''); setFile(undefined) }, [data, qrSelection])
  async function generate() {
    const contents = qrSelection.filter(key => qrCandidates.includes(key)).map(key => emergencyLabels[key] + ' · ' + data[key]).join('\n')
    if (!contents) return
    try {
      const { default: lib } = await import('qrcode')
      setQr(await lib.toDataURL(contents, { width: 340, margin: 2, errorCorrectionLevel: 'M' }))
    } catch { report(new Error('تعذّر إنشاء رمز QR. اختاري معلومات أقصر.')) }
  }
  return <div className="page-stack lost-view">
    <Heading title="أنا ضعت" subtitle="اعرضي البطاقة لشخص تثقين فيه أو لأحد المشرفين."
      actions={<NavLink to="emergency" className="btn secondary" icon="right">الرجوع للطوارئ</NavLink>}/>
    <section className="card stack lost-card">
      <h2>{arabicMessage}</h2><p className="emergency-english" lang="en" dir="ltr">{englishMessage}</p>
      {!selection.length && <p className="subtle">حدّدي البيانات اللي بدّك تظهر في إعدادات البطاقة.</p>}
      {selection.map(key => <div className="emergency-item rule-top" key={key}>
        <h3>{emergencyLabels[key]}</h3>
        {isPhoto(key) ? <img className="emergency-photo" src={data[key]} alt={emergencyLabels[key]}/> : phoneKeys.has(key) && dial(data[key])
          ? <a className="btn secondary" href={'tel:' + dial(data[key])}><Icon name="phone"/><bdi dir="ltr">{data[key]}</bdi></a>
          : <p className="preserve-lines"><bdi dir={key === 'hotelEnglish' ? 'ltr' : 'auto'}>{data[key]}</bdi></p>}
      </div>)}
      {selection.includes('address') && <button className="btn secondary" onClick={() => void copyText(data.address).catch(report)}><Icon name="copy"/> انسخي عنوان الفندق</button>}
      {qr && <img className="emergency-qr" src={qr} alt="رمز QR للمعلومات التي اخترتِ مشاركتها"/>}
    </section>
    {qrCandidates.length > 0 && <details className="card accordion">
      <summary>إنشاء رمز QR اختياري</summary>
      <div className="stack">
        <p className="subtle">أي شخص يمسح الرمز بقدر يقرأ المعلومات اللي بتختاريها هون.</p>
        {qrCandidates.map(key => <Toggle key={key} label={emergencyLabels[key]} value={qrSelection.includes(key)} onChange={() => setSelection(toggle(qrSelection, key))}/>)}
        <button className="btn secondary" disabled={!qrSelection.some(key => qrCandidates.includes(key))} onClick={() => void generate()}>إنشاء الرمز</button>
      </div>
    </details>}
    <div className="card stack">
      <p className="subtle">قراءة البطاقة متاحة أوفلاين. المكالمات تحتاج شبكة هاتف مناسبة.</p>
      <button className="btn primary" disabled={busy} onClick={async () => {
        if (file) { try { await saveFile(file) } catch (failure) { report(failure) }; return }
        setBusy(true)
        try { setFile(await cardImage(data, selection, qr)) } catch (failure) { report(failure) } finally { setBusy(false) }
      }}><Icon name="download"/> {file ? 'احفظي الصورة في الصور أو الملفات' : busy ? 'جاري تجهيز الصورة…' : 'جهّزي صورة البطاقة'}</button>
    </div>
  </div>
}

export default function Emergency({ lost }: { lost: boolean }) {
  const { state, ready } = useStore()
  const [data, setData] = useState(state.emergency)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [photosBusy, setPhotosBusy] = useState(false)
  useUpdateGuard(editing)
  useEffect(() => { if (!editing) setData(state.emergency) }, [state.emergency, editing])
  if (lost) return <LostCard data={state.emergency}/>
  return <div className="page-stack">
    <Heading title="الطوارئ والمساعدة" subtitle="خلي بيانات الفندق وجهات الاتصال بمتناولكِ وقت الحاجة."/>
    <div className="lost-banner card row between wrap">
      <div className="row"><span className="tile-icon rose"><Icon name="shield" size={28}/></span><div><h2>بطاقة المساعدة</h2><p className="subtle">بتعرض بس المعلومات اللي بتختاريها.</p></div></div>
      <NavLink to="lost" className="btn danger" icon="shield">أنا ضعت</NavLink>
    </div>
    <section className="card stack">
      <div className="section-head"><h2>بياناتكِ للطوارئ</h2>
        <button className="btn secondary" disabled={!ready} onClick={() => { setData(state.emergency); setEditing(!editing) }}>{editing ? 'إلغاء التعديل' : 'تعديل البيانات'}</button>
      </div>
      {editing ? <form className="stack" onSubmit={async event => {
        event.preventDefault()
        if (busy || photosBusy) return
        setBusy(true)
        if (await change(s => { s.emergency = data })) { setEditing(false); announce('انحفظت بيانات الطوارئ') }
        setBusy(false)
      }}>
        <div className="form-grid">
          {emergencyKeys.filter(key => !isPhoto(key)).map(key => <label key={key}>{emergencyLabels[key]}
            {key === 'notes' || key === 'address' || key === 'meeting' ? <textarea maxLength={1200} rows={2} value={data[key]}
              onChange={e => setData({ ...data, [key]: e.currentTarget.value })}/>
              : <input type={phoneKeys.has(key) ? 'tel' : 'text'} dir={phoneKeys.has(key) || key === 'hotelEnglish' ? 'ltr' : 'auto'}
                maxLength={180} value={data[key]} onChange={e => setData({ ...data, [key]: e.currentTarget.value })}/>}
          </label>)}
          {photos.map(key => <div className="stack" key={key}>
            <label>{emergencyLabels[key]}<input type="file" accept="image/*" disabled={photosBusy} onChange={async e => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!file) return
              setPhotosBusy(true)
              try { const picture = await compress(file); setData(current => ({ ...current, [key]: picture })) }
              catch (failure) { report(failure) } finally { setPhotosBusy(false) }
            }}/></label>
            {data[key] && <><img className="emergency-photo" src={data[key]} alt={emergencyLabels[key]}/>
              <button className="btn secondary" type="button" onClick={() => setData({ ...data, [key]: '' })}>إزالة الصورة</button></>}
          </div>)}
        </div>
        <fieldset><legend>اختاري ما يظهر في بطاقة «أنا ضعت»</legend>
          {emergencyKeys.filter(key => data[key]).map(key => <Toggle key={key} label={emergencyLabels[key]} value={data.reveal.includes(key)}
            onChange={() => setData(current => ({ ...current, reveal: toggle(current.reveal, key) }))}/>)}
          {!emergencyKeys.some(key => data[key]) && <p className="subtle">اكتبي التفاصيل أولًا لتختاري ما يظهر.</p>}
        </fieldset>
        <button type="submit" className="btn primary" disabled={busy || photosBusy}><Icon name="check"/> احفظي بيانات الطوارئ</button>
      </form> : <div className="stack">
        {emergencyKeys.some(key => state.emergency[key]) ? <p>{arFields(state.emergency)}</p>
          : <p className="muted">لسه ما ضفتِ معلومات. اكتبي العنوان ورقم مسؤول المجموعة أو جهة اتصال بتثقي فيها.</p>}
      </div>}
    </section>
    <div className="split">
      {emergencyNumbers.map(country => <section className="card stack" key={country.country}>
        <h2>الطوارئ في {country.country}</h2>
        {country.contacts.map(item => <a className="emergency-number row between" href={'tel:' + item.phone} key={item.phone}>
          <span>{item.label}</span><span className="count-pill" dir="ltr">{item.phone}</span>
        </a>)}
        <SourceNote source={country.source}/>
      </section>)}
    </div>
    <p className="subtle">المعلومات المحفوظة بتظل مقروءة بدون إنترنت. الاتصال يحتاج شبكة هاتف متاحة.</p>
  </div>
}

function arFields(data: Details) {
  const visible = disclosure(data)
  return visible.length ? visible.map(key => emergencyLabels[key]).join('، ') : 'المعلومات محفوظة على جهازكِ. اختاري من الإعدادات اللي بدّك يبين في البطاقة.'
}
