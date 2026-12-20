const numbers = new Intl.NumberFormat('ar-JO')
const dates = new Intl.DateTimeFormat('ar-JO', { dateStyle: 'medium', timeStyle: 'short' })

export function ar(value: number) {
  return numbers.format(value)
}
export function arDate(value: string | Date) {
  return dates.format(new Date(value))
}
export function size(bytes: number) {
  return bytes < 1024 * 1024 ? ar(Math.ceil(bytes / 1024)) + ' ك.ب' : ar(Math.round(bytes / 1024 / 1024 * 100) / 100) + ' م.ب'
}
export function normalize(value: string) {
  return value.normalize('NFKD')
    .replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u08d3-\u08ff]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, char => String(char.charCodeAt(0) - 0x660))
    .toLowerCase().replace(/\s+/g, ' ').trim()
}
