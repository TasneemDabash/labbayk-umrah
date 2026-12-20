import type { ReactNode } from 'react'

const glyphs = {
  home: <><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/></>,
  kaaba: <><path d="m3 7 9-4 9 4v11l-9 4-9-4V7zm0 0 9 4 9-4M12 11v11M3 12l9 4 9-4"/><path d="m16 19 0-3 2-1v3"/></>,
  hands: <><path d="M12 20c-2-5-5-3-7-7l-2-4a1.5 1.5 0 0 1 2.6-1.4l2.4 3 1-5a1.3 1.3 0 0 1 2.6.2v6m.4 8c2-5 5-3 7-7l2-4a1.5 1.5 0 0 0-2.6-1.4l-2.4 3-1-5a1.3 1.3 0 0 0-2.6.2v6"/><path d="M7 21h10"/></>,
  people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/></>,
  shield: <><path d="M12 22s8-3 8-11V6l-8-3-8 3v5c0 8 8 11 8 11Z"/><path d="M12 8v7m-3.5-3.5h7"/></>,
  wifi: <><path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-10 4a5 5 0 0 1 6 0"/><circle cx="12" cy="20" r=".8"/></>,
  offline: <><path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-10 4a5 5 0 0 1 6 0"/><path d="m3 3 18 18"/></>,
  left: <path d="m14 6-6 6 6 6"/>,
  right: <path d="m10 6 6 6-6 6"/>,
  arrowLeft: <path d="M20 12H4m7-7-7 7 7 7"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  check: <path d="m4 12 5 5L20 6"/>,
  moon: <path d="M21 14a9 9 0 0 1-11-11 9.5 9.5 0 1 0 11 11Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  route: <><circle cx="5" cy="17" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 17h8a3 3 0 0 0 0-6H9a2.5 2.5 0 1 1 0-5h8"/></>,
  book: <><path d="M12 6C8 3 5 3 3 4v15c4-1 7 0 9 2 2-2 5-3 9-2V4c-2-1-5-1-9 2v15Z"/><path d="m6 8 3 1m-3 3 3 1m6-4 3-1m-3 5 3-1"/></>,
  spark: <><path d="M12 2c0 6 3 9 9 10-6 1-9 4-9 10-1-6-4-9-10-10 6-1 9-4 10-10Z"/><path d="m19 2 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/></>,
  arrow: <path d="M20 12H4m7-7-7 7 7 7"/>,
  heart: <path d="M20.8 8.5c0 4.2-5.1 7.8-8.8 11.1C8.3 16.3 3.2 12.7 3.2 8.5c0-2.6 1.9-4.2 4.2-4.2 2 0 3.5 1 4.6 2.5 1.1-1.5 2.7-2.5 4.6-2.5 2.3 0 4.2 1.6 4.2 4.2Z"/>,
  search: <><circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 5 5"/></>,
  settings: <><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--surface)"/><circle cx="16" cy="12" r="2" fill="var(--surface)"/><circle cx="10" cy="18" r="2" fill="var(--surface)"/></>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  play: <path d="m8 4 12 8-12 8Z"/>,
  pause: <path d="M8 5v14m8-14v14"/>,
  undo: <path d="M9 4 4 9l5 5M4 9h9a6 6 0 0 1 0 12h-3"/>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 6 8 7 8-7"/></>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/></>,
  rotate: <path d="M4 11a8 8 0 1 1 1 6M4 4v7h7"/>,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>,
  bookmark: <path d="M6 4h12v17l-6-4-6 4Z"/>,
  beads: <><path d="M12 3a8 8 0 0 0-8 8c0 4 5 8 8 9 3-1 8-5 8-9a8 8 0 0 0-8-8Zm0 17v3"/><circle cx="12" cy="3" r="1.55"/><circle cx="6" cy="6" r="1.55"/><circle cx="4" cy="12" r="1.55"/><circle cx="18" cy="6" r="1.55"/><circle cx="20" cy="12" r="1.55"/><circle cx="16" cy="17" r="1.55"/><circle cx="8" cy="17" r="1.55"/></>,
  flag: <path d="M5 22V3c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>,
  folder: <path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>,
  sort: <><path d="M6 4v16m-3-3 3 3 3-3m9 3V4m-3 3 3-3 3 3"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 15H4V4h11v1"/></>,
  trash: <path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>,
  plane: <path d="M21 15v-2l-7-4V4a2 2 0 0 0-4 0v5l-7 4v2l7-2v5l-2 2v1l4-1 4 1v-1l-2-2v-5z"/>,
  phone: <path d="M20 16c-1-1-3-2-4-1l-2 2c-3-1-6-4-7-7l2-2c1-1 0-3-1-4H4c-1 0-1 2-1 3 1 7 7 13 14 14 1 0 3 0 3-1z"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.3"/></>,
  mosque: <><path d="M2 21h20M5 21v-5m14 5v-5M8 21v-7c0-4 4-6 4-6s4 2 4 6v7M3 16h4m10 0h4m-9-8V5"/><path d="M14 2a3 3 0 0 1-4 3 3 3 0 0 1 1-5 3 3 0 0 0 3 2Z"/></>,
  music: <><path d="M9 18V5l12-2v13"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/></>,
  sunLow: <><path d="M2 19h20M5 15h14M8 15a4 4 0 0 1 8 0m-4-11v2M5 8l2 2m12-2-2 2"/></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof glyphs
export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {glyphs[name]}
    </svg>
  )
}
