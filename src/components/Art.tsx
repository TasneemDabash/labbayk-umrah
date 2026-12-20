import { useId } from 'react'

export function KaabaArt({ small = false }: { small?: boolean }) {
  const id = useId()
  return <svg className={small ? 'kaaba-small' : 'kaaba-art'} aria-hidden="true" viewBox="0 0 208 158" fill="none">
    <defs>
      <linearGradient id={id} x1="0" x2="1" y1="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#e0c184"/><stop offset="1" stopColor="#9f783e"/>
      </linearGradient>
    </defs>
    <ellipse cx="104" cy="129" rx="82" ry="19" fill="#9b9b76" opacity=".15"/>
    <path d="M19 117c21-14 148-15 169 0m-150 14c20 7 112 7 131 0" stroke="#a68a56" strokeDasharray="3 5" opacity=".5"/>
    <path d="m55 56 48-23 51 21-49 21Z" fill="#393d35"/>
    <path d="m55 56 50 19v59l-50-20Z" fill="#232821"/>
    <path d="m105 75 49-21v60l-49 20Z" fill="#30352b"/>
    <path d="m55 68 50 18 49-20v11l-49 21-50-18Z" fill={'url(#' + id + ')'}/>
    <path d="m133 98 13-5v18l-13 6Z" fill={'url(#' + id + ')'}/>
    <path d="M166 48a15 15 0 1 1-14-22 14 14 0 0 0 14 22Z" fill="#c5a367"/>
    <path d="m52 32 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Zm124 40 1.5 4.5L182 78l-4.5 1.5L176 84l-1.5-4.5L170 78l4.5-1.5L176 72Z" fill="#c5a367"/>
  </svg>
}

export function PilgrimArt() {
  return <svg aria-hidden="true" className="pilgrim-art" viewBox="0 0 78 94" fill="none">
    <ellipse cx="40" cy="87" rx="23" ry="3" fill="#af9471" opacity=".28"/>
    <path d="M23 50q-7 24-6 34h45q-1-20-10-34Z" fill="#256055"/>
    <path d="M38 16c-13 0-20 15-20 24l-7 13c12 2 18 4 27 4 13 0 23-3 29-7l-10-10c1-12-6-24-19-24Z" fill="#cfa98d"/>
    <path d="M35 26c7-3 14-1 16 5 4 11-3 18-10 18-8-1-12-5-12-13Z" fill="#ebc5ab"/>
    <path d="M28 41q8 13 26 12m-32 2q15 15 42-2" stroke="#a67963" opacity=".67"/>
    <path d="M26 62v20m27-20v20" stroke="#6b9a84" opacity=".57"/>
  </svg>
}

export function MadinahArt() {
  return <svg aria-hidden="true" viewBox="0 0 420 168" fill="none" className="madinah-art">
    <path d="M0 144q99-57 197-24t223 8v40H0z" fill="#cfbaa0" opacity=".22"/>
    <path d="M0 152q99-28 197-13t223-4v33H0z" fill="#7c9a84" opacity=".23"/>
    <circle cx="233" cy="58" r="39" fill="#d4aa68" opacity=".27"/>
    <path d="M68 135h285v12H68z" fill="#8c8b63"/>
    <path d="M91 113h235v20H91z" fill="#b9a47c"/>
    <path d="M168 111h84V97c-4-27-36-41-42-45-7 5-37 23-42 44Z" fill="#357158"/>
    <path d="M210 52V40m-6 0q5-5 12 0" stroke="#a87a45" strokeWidth="2"/>
    <path d="M125 113V43h-8V32l12-16 12 16v11h-8v70m160 0V51h-8V40l12-16 12 16v11h-8v62" fill="#c3a979"/>
    <path d="M148 114v18m27-18v18m70-18v18m27-18v18" stroke="#796b49" strokeWidth="5"/>
    <path d="M189 132v-10q10-13 20 0v10m5 0v-10q10-13 20 0v10" fill="#897957"/>
  </svg>
}
