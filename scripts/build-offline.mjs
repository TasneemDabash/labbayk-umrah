import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'

const root = 'dist'
const identity = JSON.parse(await readFile('src/profiles/edition.json', 'utf8'))
const manifest = {
  id: './?edition=' + identity.id,
  name: 'لَبَّيْك | رفيقة العمرة',
  short_name: 'لَبَّيْك',
  description: 'مناسك العمرة والدعاء والقرآن على جهازكِ.',
  lang: 'ar',
  dir: 'rtl',
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: '#f6f4ea',
  theme_color: '#f6f4ea',
  icons: [
    { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: './icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'الطوارئ والمساعدة', url: './#/emergency' },
    { name: 'عداد الطواف', url: './#/tawaf' },
  ],
}
const json = value => JSON.stringify(value, null, 2) + '\n'
await writeFile(join(root, 'manifest.webmanifest'), json(manifest))
await writeFile(join(root, '.nojekyll'), '')
await mkdir(join(root, 'licenses'), { recursive: true })
for (const font of ['ibm-plex-sans-arabic', 'amiri', 'amiri-quran']) {
  await writeFile(join(root, 'licenses', font + '.txt'), await readFile('node_modules/@fontsource/' + font + '/LICENSE'))
}

const libraries = ['react', 'react-dom', 'scheduler', 'idb', 'zod', 'three', 'qrcode', 'dijkstrajs']
const licenses = await Promise.all(libraries.map(async name => {
  const folder = 'node_modules/' + name
  const entry = (await readdir(folder)).find(name => /^license(?:\..+)?$/i.test(name))
  if (!entry) throw new Error('Missing third-party license for ' + name)
  return name + '\n\n' + await readFile(join(folder, entry), 'utf8')
}))
await writeFile(join(root, 'licenses', 'third-party.txt'), licenses.join('\n\n'))

const viteManifest = JSON.parse(await readFile(join(root, '.vite/manifest.json'), 'utf8'))
const groups = new Map()
const entries = {
  Prayers: 'prayers', Quran: 'adhkar', Journey: 'guide', Simulator: 'simulation',
  Scene: 'simulation', Live: 'counters', Emergency: 'emergency',
}
for (const [key, item] of Object.entries(viteManifest)) {
  const prefix = Object.keys(entries).find(name => key.endsWith('/' + name + '.tsx'))
  if (prefix) groups.set(item.file, entries[prefix])
}
const pathOf = (file) => relative(root, file).split('\\').join('/')
const sha = data => createHash('sha256').update(data).digest('hex')
async function list(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const all = await Promise.all(entries.filter(entry => !entry.name.startsWith('.')).map(entry => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? list(path) : [path]
  }))
  return all.flat()
}
const descriptions = await Promise.all((await list(root)).sort().map(async file => {
  const path = pathOf(file)
  const data = await readFile(file)
  const group = groups.get(path) ?? (
    path.startsWith('data/tanzil-') ? 'quran' :
    path.endsWith('.woff2') ? 'fonts' :
    path.includes('/index-') || path === 'index.html' || path.endsWith('.css') ? 'shell' :
    path.endsWith('.png') || path.endsWith('.svg') || path.endsWith('.webmanifest') ? 'identity' :
    'routes'
  )
  return { path, bytes: data.byteLength, hash: sha(data), group }
}))

for (const input of Object.values(viteManifest)) {
  for (const output of [input.file, ...(input.css ?? []), ...(input.assets ?? [])]) {
    if (!descriptions.some(asset => asset.path === output)) throw new Error('Missing precache entry: ' + output)
  }
}
for (const group of [...Object.values(entries), 'shell', 'fonts', 'quran', 'identity']) {
  if (!descriptions.some(asset => asset.group === group)) throw new Error('Missing precache group: ' + group)
}
const worker = await readFile('scripts/service-worker.js', 'utf8')
const release = {
  namespace: identity.namespace,
  version: sha(JSON.stringify(descriptions) + worker).slice(0, 20),
  bytes: descriptions.reduce((sum, item) => sum + item.bytes, 0),
  assets: descriptions,
}
await writeFile(join(root, 'sw.js'), worker.replace('__LABBAYK_RELEASE__', JSON.stringify(release)))
await writeFile(join(root, 'precache.json'), json(release))
await unlink(join(root, '.vite/manifest.json'))
console.log('Offline release', release.version, '—', release.assets.length, 'assets,', release.bytes, 'bytes')
