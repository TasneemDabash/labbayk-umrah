import { useSyncExternalStore } from 'react'

const routes = [
  'home', 'umrahs', 'journey', 'prayers', 'people', 'more', 'tawaf', 'sai', 'practice',
  'simulation', 'tasbeeh', 'quran', 'adhkar', 'madinah', 'letters', 'emergency',
  'lost', 'offline', 'settings', 'backup', 'help', 'plan',
] as const
export type Route = typeof routes[number]
function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}
export function usePath() {
  return useSyncExternalStore(subscribe, () => window.location.hash, () => '')
}
export function pathTo(p: string): Route {
  const candidate = p.replace(/^#\/?/, '').split('?')[0]
  return routes.includes(candidate as Route) ? candidate as Route : 'home'
}
export function href(route: Route, search = '') {
  return '#/' + (route === 'home' ? '' : route) + (search ? '?' + search : '')
}
export function go(route: Route, search = '') {
  window.location.hash = href(route, search)
}
export function params(path = window.location.hash) {
  return new URLSearchParams(path.split('?')[1] ?? '')
}

export function umrahSearch(umrahId: string | null, practice = false) {
  return practice ? 'practice=1' : umrahId ? new URLSearchParams({ umrah: umrahId }).toString() : ''
}
