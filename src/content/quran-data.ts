import { normalize } from './ar'

export type Surah = { id: number; name: string; count: number; opening: string | null; verses: string[]; normalized: string[] }
export type Quran = { surahs: Surah[]; basmala: string }
export const QURAN_NOTICE = 'نص القرآن بالرسم العثماني، إصدار ١٫١. حقوق النص © مشروع تنزيل ٢٠٠٧–٢٠٢٦، CC BY 3.0.'

export function parseQuran(text: string, metadata: string): Quran {
  const surahs: Surah[] = []
  const names = /<sura index="(\d+)" ayas="(\d+)" start="\d+" name="([^"]+)"/g
  for (const [, id, count, name] of metadata.matchAll(names)) {
    if (Number(id) !== surahs.length + 1) throw new Error('تعذّر التحقق من فهرس السور.')
    surahs.push({ id: Number(id), name, count: Number(count), opening: null, verses: [], normalized: [] })
  }
  const pattern = /^(\d+)\|(\d+)\|([^|\r\n]+)\r?$/gm
  let verseCount = 0
  for (const [, id, verse, content] of text.matchAll(pattern)) {
    const surah = surahs[Number(id) - 1]
    if (!surah || Number(verse) !== surah.verses.length + 1) throw new Error('تعذّر التحقق من تسلسل الآيات.')
    surah.verses.push(content)
    verseCount += 1
  }
  if (surahs.length !== 114 || verseCount !== 6236 || surahs.some(surah => surah.count !== surah.verses.length)) {
    throw new Error('ملفات القرآن ناقصة. ارجعي إلى جاهزية الأوفلاين لإصلاحها.')
  }
  const basmala = surahs[0].verses[0]
  const normalizedBasmala = normalize(basmala)
  for (const surah of surahs) {
    const prefix = surah.verses[0].split(' ', 4).join(' ')
    const beginsWithBasmala = normalize(prefix) === normalizedBasmala
    if (beginsWithBasmala !== (surah.id !== 9)) throw new Error('تعذّر التحقق من مواضع البسملة.')
    if (surah.id !== 1 && beginsWithBasmala) surah.opening = prefix
    surah.normalized = surah.verses.map((_, index) => normalize(verseText(surah, index + 1)))
  }
  return { surahs, basmala }
}

let pending: Promise<Quran> | undefined
export function loadQuran() {
  if (!pending) {
    const get = async (file: string) => {
      const response = await fetch(import.meta.env.BASE_URL + 'data/' + file)
      if (!response.ok) throw new Error('تعذّر فتح ملفات القرآن. افحصي جاهزية الأوفلاين وحاولي مجددًا.')
      return response.text()
    }
    pending = Promise.all([get('tanzil-uthmani.txt'), get('tanzil-metadata.xml')])
      .then(([text, metadata]) => parseQuran(text, metadata))
      .catch(error => { pending = undefined; throw error })
  }
  return pending
}

export function verseText(surah: Surah, number: number) {
  const text = surah.verses[number - 1] ?? ''
  return number === 1 && surah.opening ? text.slice(surah.opening.length + 1) : text
}
