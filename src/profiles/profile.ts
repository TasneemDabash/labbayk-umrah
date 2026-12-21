import editions from './edition.json'

export type Theme = 'system' | 'day' | 'night' | 'haram'

export interface Edition {
  id: string
  namespace: string
  title: string
  subtitle: string
  gender: 'female' | 'male'
  palette: {
    day: { page: string; accent: string }
    night: { page: string; accent: string }
  }
  defaults: { theme: Theme; font: number; reduced: boolean; contrast: boolean }
  features: {
    people: boolean; letters: boolean; madinah: boolean; audio: boolean
    travelChecklist: false; travelDiary: false
  }
  prayerCategories: readonly string[]
}

const editionId = typeof document === 'undefined' ? undefined : document.documentElement.dataset.edition
const identity = editions.find(edition => edition.id === editionId) ?? editions[0]

export const profile: Edition = {
  id: identity.id,
  namespace: 'labbayk-' + identity.id,
  title: 'لَبَّيْك يا ربّ',
  subtitle: 'رفيقة العمرة',
  gender: 'female',
  palette: {
    day: { page: '#f6f4ea', accent: '#1a5042' },
    night: { page: '#101b2c', accent: '#dfc18a' },
  },
  defaults: { theme: 'system', font: 100, reduced: false, contrast: false },
  features: {
    people: true, letters: true, madinah: true, audio: true,
    travelChecklist: false, travelDiary: false,
  },
  prayerCategories: ['أدعيتي الخاصة', 'أسراري'],
}

export function localSubtitle(name: string) {
  return name ? 'عُمرة ' + name : profile.subtitle
}
