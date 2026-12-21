import { copyFile, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, join, relative } from 'node:path'

const root = 'dist'
const editions = JSON.parse(await readFile('src/profiles/edition.json', 'utf8'))
const manifest = {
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
function describe(path, data) {
  const group = groups.get(path) ?? (
    path.startsWith('data/tanzil-') ? 'quran' :
    path.endsWith('.woff2') ? 'fonts' :
    path.includes('/index-') || path === 'index.html' || path.endsWith('.css') ? 'shell' :
    path.endsWith('.png') || path.endsWith('.svg') || path.endsWith('.webmanifest') ? 'identity' :
    'routes'
  )
  return { path, bytes: data.byteLength, hash: sha(data), group }
}

const shell = await readFile(join(root, 'index.html'), 'utf8')
const sharedAssets = await Promise.all((await list(root)).sort()
  .filter(file => pathOf(file) !== 'index.html')
  .map(async file => describe(pathOf(file), await readFile(file))))
const worker = await readFile('scripts/service-worker.js', 'utf8')
const childPaths = editions.map(edition => edition.path).filter(Boolean)

for (const edition of editions) {
  const directory = join(root, edition.path)
  const title = 'لَبَّيْك | ' + edition.label
  const shortName = 'لَبَّيْك ' + edition.label
  const html = Buffer.from(shell
    .replace('data-edition="companion"', 'data-edition="' + edition.id + '"')
    .replace('name="apple-mobile-web-app-title" content="لَبَّيْك"', 'name="apple-mobile-web-app-title" content="' + shortName + '"')
    .replace('<title>لَبَّيْك | رفيقة العمرة</title>', '<title>' + title + '</title>'))
  const manifestFile = Buffer.from(json({ ...manifest, id: './?edition=' + edition.id, name: title, short_name: shortName }))
  const descriptions = [...sharedAssets, describe('index.html', html), describe('manifest.webmanifest', manifestFile)]
  for (const input of Object.values(viteManifest)) {
    for (const output of [input.file, ...(input.css ?? []), ...(input.assets ?? [])]) {
      if (!descriptions.some(asset => asset.path === output)) throw new Error('Missing precache entry: ' + output)
    }
  }
  for (const group of [...Object.values(entries), 'shell', 'fonts', 'quran', 'identity']) {
    if (!descriptions.some(asset => asset.group === group)) throw new Error('Missing precache group: ' + group)
  }
  if (edition.path) {
    await Promise.all(sharedAssets.map(async ({ path }) => {
      const destination = join(directory, path)
      await mkdir(dirname(destination), { recursive: true })
      await copyFile(join(root, path), destination)
    }))
  }
  const identity = {
    namespace: 'labbayk-' + edition.id,
    childPaths: edition.path ? [] : childPaths,
  }
  const release = {
    ...identity,
    version: sha(JSON.stringify({ identity, descriptions }) + worker).slice(0, 20),
    bytes: descriptions.reduce((sum, item) => sum + item.bytes, 0),
    assets: descriptions,
  }
  await Promise.all([
    writeFile(join(directory, 'index.html'), html),
    writeFile(join(directory, 'manifest.webmanifest'), manifestFile),
    writeFile(join(directory, 'sw.js'), worker.replace('__LABBAYK_RELEASE__', JSON.stringify(release))),
    writeFile(join(directory, 'precache.json'), json(release)),
  ])
  console.log(edition.id, 'offline release', release.version, '—', release.assets.length, 'assets,', release.bytes, 'bytes')
}
await unlink(join(root, '.vite/manifest.json'))
