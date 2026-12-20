export const VERIFIED = '2026-12-20'

export interface Source {
  name: string
  reference: string
  url?: string
  verified: string
  notes?: string
  disputed?: boolean
}

const source = (name: string, reference: string, url: string, notes?: string, disputed = false): Source =>
  ({ name, reference, url, verified: VERIFIED, notes, disputed })
const binbaz = (number: number, title: string, disputed = false) =>
  source('موقع الشيخ ابن باز', title.replace(/-/g, ' '), 'https://binbaz.org.sa/fatwas/' + number + '/' + title, undefined, disputed)
const saudipedia = (title: string) => source('سعوديبيديا، نقلًا عن هيئة العناية بالحرمين', title, 'https://saudipedia.com/' + title.replace(/ /g, '-'))

export function hadith(book: 'bukhari' | 'muslim' | 'abudawud', number: string, notes?: string): Source {
  const label = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم', abudawud: 'سنن أبي داود' }[book]
  return source(label, number, 'https://sunnah.com/' + book + ':' + number, notes)
}
export function quranSource(surah: number, first: number, last = first): Source {
  const ref = surah + ':' + first
  return source('القرآن الكريم · تنزيل، رسم عثماني', ref + (last === first ? '' : '–' + last), 'https://tanzil.net/#' + ref)
}

export const sources = {
  umrah: source('نسك · وزارة الحج والعمرة', 'صفة العمرة من الإحرام إلى التحلل', 'https://www.nusuk.sa/coming-for-umrah/how-to-perform-umrah/'),
  guide: source('نسك · وزارة الحج والعمرة', 'دليل العمرة والزيارة، قسم النسك', 'https://media.nusuk.sa/v2/cms/media/umrah_and_visit_guide_ar_31c27d9d77.pdf#page=9'),
  rawdah: source('نسك · وزارة الحج والعمرة', 'دليل العمرة والزيارة، قسم الإثراء', 'https://media.nusuk.sa/v2/cms/media/umrah_and_visit_guide_ar_31c27d9d77.pdf#page=13'),
  nusuk: source('نسك · الخدمة الرسمية', 'خدمات العمرة والروضة الشريفة', 'https://www.nusuk.sa/'),
  details: source('موقع الشيخ ابن باز', 'أعمال مناسك العمرة', 'https://binbaz.org.sa/articles/196/اعمال-مناسك-العمرة'),
  miqat: hadith('bukhari', '1524'),
  jaber: hadith('muslim', '1218a', 'حديث جابر في صفة الحج، ويشتمل على أعمال الطواف والسعي.'),
  menstruation: hadith('bukhari', '305'),
  womensSai: binbaz(15751, 'كيفية-سعي-المراة'),
  menstruationSai: binbaz(11765, 'حكم-من-اتتها-الدورة-الشهرية-اثناء-السعي'),
  clothing: binbaz(15162, 'حكم-تغطية-المراة-المحرمة-لوجهها-وكفيها'),
  certainty: binbaz(4524, 'الشك-في-عدد-الطواف'),
  interruption: binbaz(15746, 'ماذا-يصنع-من-اقيمت-الصلاة-وهو-يطوف', true),
  afterDoubt: binbaz(15728, 'حكم-من-شك-هل-اتم-سبعة-اشواط-ام-لا'),
  ziyaraWomen: binbaz(7677, 'حكم-زيارة-المراة-لقبر-النبي-عليه-الصلاة-والسلام-وصاحبيه', true),
  ziyaraPermitted: source('دار الإفتاء المصرية', 'حكم زيارة النساء للقبور', 'https://www.dar-alifta.org/ar/fatwa/details/13492/حكم-زيارة-النساء-للقبور', undefined, true),
  kaaba: saudipedia('قائمة العناصر الخارجية للكعبة المشرفة'),
  blackStone: saudipedia('الحجر الأسود'),
  yemeni: saudipedia('الركن اليماني'),
  hijr: saudipedia('حِجْر إسماعيل'),
  maqam: saudipedia('مقام إبراهيم'),
  saudiEmergency: source('المنصة الوطنية السعودية', 'أرقام التواصل في حالات الطوارئ', 'https://my.gov.sa/ar/emergency-contact'),
  jordanEmergency: source('مديرية الأمن العام الأردنية', 'هواتف ضرورية، خدمة الطوارئ الموحدة', 'https://psd.gov.jo/ar-jo/هواتف-ضرورية/?MC=&SC=&page=1'),
  localWriting: { name: 'صياغة عامة من مكتبة لَبَّيْك', reference: 'دعاء جائز في معناه', verified: VERIFIED, notes: 'صياغة شخصية مقترحة.' },
} satisfies Record<string, Source>

export const emergencyNumbers = [
  { country: 'السعودية', source: sources.saudiEmergency, contacts: [
    { label: 'الطوارئ الموحّدة في منطقة مكة المكرمة', phone: '911' },
    { label: 'الإسعاف · الهلال الأحمر', phone: '997' },
    { label: 'الشرطة', phone: '999' },
    { label: 'الدفاع المدني', phone: '998' },
  ] },
  { country: 'الأردن', source: sources.jordanEmergency, contacts: [
    { label: 'الطوارئ الموحّدة', phone: '911' },
  ] },
]
