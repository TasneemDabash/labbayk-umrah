import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, relative, sep } from 'node:path'
import assert from 'node:assert/strict'

const editions = JSON.parse(await readFile('src/profiles/edition.json', 'utf8'))
const hash = data => createHash('sha256').update(data).digest('hex')

async function verify(root, edition) {
  const release = JSON.parse(await readFile(join(root, 'precache.json'), 'utf8'))
  const childPaths = release.childPaths ?? []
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
    .map(file => relative(root, join(file.parentPath, file.name)).split(sep).join('/'))
    .filter(file => !['sw.js', 'precache.json'].includes(file) && !childPaths.some(path => file.startsWith(path + '/')))
  assert.deepEqual(files.sort(), [...hashes.keys()].sort())
  assert.ok((await readFile(join(root, 'sw.js'), 'utf8')).includes(JSON.stringify(release)))
  if (edition) {
    const manifest = JSON.parse(await readFile(join(root, 'manifest.webmanifest'), 'utf8'))
    assert.equal(release.namespace, 'labbayk-' + edition.id)
    assert.deepEqual(release.childPaths, edition.path ? [] : editions.map(edition => edition.path).filter(Boolean))
    assert.equal(manifest.id, './?edition=' + edition.id)
    assert.equal(manifest.scope, './')
    assert.equal(manifest.start_url, './')
    assert.ok((await readFile(join(root, 'index.html'), 'utf8')).includes('data-edition="' + edition.id + '"'))
  }
  console.log('Verified ' + release.namespace + ': ' + hashes.size + ' required assets against ' + release.version)
}

if (process.argv[2]) await verify(process.argv[2])
else for (const edition of editions) await verify(join('dist', edition.path), edition)
