import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const base = new URL(process.argv[2] ?? 'https://tasneemdabash.github.io/labbayk-umrah/')
assert.equal(base.protocol, 'https:')
const sha = buffer => createHash('sha256').update(buffer).digest('hex')
async function get(path) {
  const response = await fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200, String(path))
  return response
}
const [inventoryResponse, manifestResponse, workerResponse] = await Promise.all([
  get('precache.json'), get('manifest.webmanifest'), get('sw.js'),
])
const expected = await inventoryResponse.json()
const manifest = await manifestResponse.json()
assert.equal(new URL(manifest.id, base).pathname, base.pathname)
assert.equal(new URL(manifest.scope, base).href, base.href)
assert.equal(new URL(manifest.start_url, base).href, base.href)
assert.equal(manifest.display, 'standalone')
assert.match(workerResponse.headers.get('content-type') ?? '', /javascript/)
assert.ok((await workerResponse.text()).includes(expected.version))
const all = new Map()
for (const { path, hash, bytes } of expected.assets) {
  const response = await get(path === 'index.html' ? './' : path)
  const body = Buffer.from(await response.arrayBuffer())
  assert.equal(body.length, bytes, path)
  assert.equal(sha(body), hash, path)
  const type = response.headers.get('content-type') ?? ''
  if (path.endsWith('.js')) assert.match(type, /javascript/, path)
  if (path.endsWith('.css')) assert.match(type, /text\/css/, path)
  if (path.endsWith('.png')) assert.match(type, /image\/png/, path)
  if (path === 'index.html') assert.match(type, /text\/html/, path)
  all.set(path, { type, body })
}
for (const icon of [...manifest.icons, { src: './icons/apple-touch-icon.png', sizes: '180x180' }]) {
  const image = all.get(icon.src.replace('./', '')).body
  const [width, height] = icon.sizes.split('x').map(Number)
  assert.equal(image.readUInt32BE(16), width)
  assert.equal(image.readUInt32BE(20), height)
}
console.log(JSON.stringify({
  url: base.href, namespace: expected.namespace, release: expected.version, assets: all.size, bytes: expected.bytes,
  manifestMime: manifestResponse.headers.get('content-type'),
  workerMime: workerResponse.headers.get('content-type'),
  javascript: all.get(expected.assets.find(asset => /\/index-.+\.js$/.test(asset.path)).path).type,
  css: [...all.entries()].find(([path]) => path.endsWith('.css'))[1].type,
}, null, 2))
