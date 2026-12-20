import { announce } from '../database/store'

export async function copyText(text: string) {
  if (!text) return
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable')
    await navigator.clipboard.writeText(text)
  } catch {
    const selection = document.getSelection()
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null
    const active = document.activeElement
    const field = document.createElement('textarea')
    field.value = text
    field.readOnly = true
    field.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:.01;pointer-events:none'
    document.body.append(field)
    field.select()
    const copied = document.execCommand('copy')
    field.remove()
    if (range) { selection?.removeAllRanges(); selection?.addRange(range) }
    if (active instanceof HTMLElement) active.focus({ preventScroll: true })
    if (!copied) throw new Error('النسخ غير متاح الآن. ظلّلي النص وانسخيه يدويًا.')
  }
  announce('تمّ النسخ')
}

export function fileDownload(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function saveFile(file: File) {
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file] }); return true }
    catch (error) { if (error instanceof Error && error.name === 'AbortError') return false }
  }
  fileDownload(file)
  return true
}

export async function shareText(title: string, text: string) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return }
    catch (error) { if (error instanceof Error && error.name === 'AbortError') return }
  }
  await copyText(text)
}

export const escapeHTML = (text: string) => text.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character] ?? '')
