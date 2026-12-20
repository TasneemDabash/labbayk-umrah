import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.argv[2] ?? 'dist'
const release = JSON.parse(await readFile(join(root, 'precache.json'), 'utf8'))
const hash = data => createHash('sha256').update(data).digest('hex')
const hashes = new Map()
for (const asset of release.assets) {
  const data = await readFile(join(root, asset.path))
  assert.equal(data.length, asset.bytes, asset.path)
  assert.equal(hash(data), asset.hash, asset.path)
  hashes.set(asset.path, asset.hash)
}
assert.equal(hashes.get('data/tanzil-uthmani.txt'), 'bf4f57b968d03f4131c070b1e285da9be0e0a108a21c910e872801ca273312c8')
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(file => file.isFile() && !file.name.startsWith('.'))
  .map(file => join(file.parentPath, file.name).slice(root.length + 1))
  .filter(file => !['sw.js', 'precache.json'].includes(file))
assert.deepEqual(files.sort(), [...hashes.keys()].sort())
assert.ok((await readFile(join(root, 'sw.js'), 'utf8')).includes(JSON.stringify(release)))
console.log('Verified all ' + hashes.size + ' required assets against ' + release.version)
