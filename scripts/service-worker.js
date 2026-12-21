/* The build inserts the immutable asset inventory below. */
const release = __LABBAYK_RELEASE__
const scope = new URL(self.registration.scope)
const childScopes = release.childPaths.map(path => new URL(path + '/', scope).pathname)
const prefix = release.namespace + ':assets:' + scope.pathname + ':'
const cacheName = prefix + release.version
const completePath = new URL('__labbayk_complete__', scope).href
const urlFor = path => new URL(path, scope).href
const assets = new Map(release.assets.map(asset => [urlFor(asset.path), asset]))
const entry = assets.get(urlFor('index.html'))
const bootAssets = release.assets.filter(asset => asset.group === 'shell' && asset.path !== 'index.html')
const votes = new Map()

function owns(url) {
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname) &&
    !childScopes.some(path => url.pathname === path.slice(0, -1) || url.pathname.startsWith(path))
}

function hex(buffer) {
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function verified(response, asset) {
  if (!response || response.status !== 200 || response.redirected) return false
  const buffer = await response.clone().arrayBuffer()
  return buffer.byteLength === asset.bytes && hex(await crypto.subtle.digest('SHA-256', buffer)) === asset.hash
}

async function fetchAsset(asset) {
  const response = await fetch(asset.path === 'index.html' ? scope.href : urlFor(asset.path), { cache: 'reload', redirect: 'error', credentials: 'same-origin' })
  if (!response.ok) throw new Error('network')
  if (!await verified(response, asset)) throw new Error('integrity')
  return response
}

async function windows() {
  return (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .filter(client => owns(new URL(client.url)))
}

async function broadcast(message) {
  for (const client of await windows()) client.postMessage(message)
}

async function walk(items, visit) {
  let offset = 0
  async function work() {
    while (offset < items.length) {
      const item = items[offset++]
      await visit(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, items.length) }, work))
}

let operation = Promise.resolve()
function serial(work) {
  const task = operation.then(work)
  operation = task.catch(() => {})
  return task
}

async function inspect(repair, progress) {
  const cache = await caches.open(cacheName)
  const missing = []
  const groups = {}
  let checked = 0
  let downloaded = 0
  let error = ''
  for (const { group } of release.assets) groups[group] = { total: 0, ready: 0 }
  await walk(release.assets, async asset => {
    const url = urlFor(asset.path)
    const group = groups[asset.group]
    group.total += 1
    let valid = await verified(await cache.match(url), asset).catch(() => false)
    if (!valid && repair) {
      try {
        await cache.put(url, await fetchAsset(asset))
        downloaded += asset.bytes
        valid = true
      } catch (failure) {
        if (failure?.name === 'QuotaExceededError') error = 'quota'
        else if (!error) error = failure?.message === 'integrity' ? 'integrity' : 'network'
      }
    }
    if (valid) group.ready += 1
    else missing.push(asset.path)
    checked += 1
    if (checked === 1 || checked % 4 === 0 || checked === release.assets.length) {
      progress?.({ type: 'PROGRESS', checked, total: release.assets.length, downloaded, bytes: release.bytes, version: release.version })
    }
  })
  if (repair) {
    if (missing.length === 0) await cache.put(completePath, new Response(release.version))
    else await cache.delete(completePath)
  }
  return { ok: missing.length === 0, missing, groups, error, version: release.version, files: release.assets.length, bytes: release.bytes }
}

self.addEventListener('install', event => {
  event.waitUntil(serial(async () => {
    try {
      const result = await inspect(true, progress => { void broadcast(progress).catch(() => {}) })
      if (!result.ok) {
        await broadcast({ type: 'INSTALL_FAILURE', error: result.error })
        throw new Error('Incomplete offline installation')
      }
    } catch (failure) {
      await caches.delete(cacheName)
      throw failure
    }
  }))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const known = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
    const marked = await Promise.all(known.map(async name => ({ name, ready: Boolean(await (await caches.open(name)).match(completePath)) })))
    const previous = marked.filter(item => item.ready).at(-1)?.name
    await Promise.all(known.filter(name => name !== previous).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

async function assetResponse(asset, fallback, ensureIntegrity = false) {
  const cache = await caches.open(cacheName)
  const url = urlFor(asset.path)
  const found = await cache.match(url)
  if (found && (!ensureIntegrity || await verified(found, asset).catch(() => false))) return found
  try {
    const response = await fetchAsset(asset)
    try { await cache.put(url, response.clone()) } catch { /* Readiness will report the failed storage write. */ }
    return response
  } catch {
    return fallback
  }
}

function unavailable() {
  return new Response('الملف غير متاح دون اتصال.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

const coldFailure = () => new Response(
  '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>لَبَّيْك</title><body style="font:1.1rem system-ui;background:#f6f4ea;color:#193e33;margin:10vw"><h1>تعذّر فتح لَبَّيْك</h1><p>ملفات التشغيل الأساسية ناقصة. عند عودة الاتصال افتحي الأيقونة وأعيدي تجهيز الأوفلاين. إذا احتجتِ معلومات الطوارئ الآن، افتحي البطاقة اللي حفظتيها في الصور أو الملفات.</p><p><a href="' + scope.pathname + '">إعادة المحاولة</a></p></body></html>',
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
)

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (!owns(url)) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      if (url.pathname !== scope.pathname && url.pathname !== scope.pathname + 'index.html') {
        return Response.redirect(scope.href)
      }
      const boot = await Promise.all(bootAssets.map(asset => assetResponse(asset, null, true)))
      if (boot.some(response => !response)) return coldFailure()
      return assetResponse(entry, coldFailure(), true)
    })())
    return
  }

  const asset = assets.get(url.href)
  if (asset) {
    event.respondWith(assetResponse(asset, unavailable()))
    return
  }
  if (!url.search && url.pathname.startsWith(scope.pathname + 'assets/')) {
    event.respondWith((async () => {
      const previous = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName).at(-1)
      const old = previous && await (await caches.open(previous)).match(url.href)
      return old || fetch(request).catch(unavailable)
    })())
  }
})

async function canActivate() {
  const clients = await windows()
  if (clients.length === 0) return true
  const token = crypto.randomUUID()
  return new Promise(resolve => {
    const awaiting = new Set(clients.map(client => client.id))
    function finish(allowed) {
      clearTimeout(timer)
      votes.delete(token)
      resolve(allowed)
    }
    const timer = setTimeout(() => finish(false), 1800)
    votes.set(token, (id, allowed) => {
      if (!awaiting.has(id)) return
      if (!allowed) finish(false)
      else {
        awaiting.delete(id)
        if (!awaiting.size) finish(true)
      }
    })
    for (const client of clients) client.postMessage({ type: 'UPDATE_VOTE', token })
  })
}

self.addEventListener('message', event => {
  const data = event.data
  if (!data || !event.source?.url || !owns(new URL(event.source.url))) return
  if (data.type === 'UPDATE_VOTE') {
    votes.get(data.token)?.(event.source.id, data.allowed === true)
    return
  }
  const port = event.ports[0]
  if (!port) return
  if (data.type === 'CHECK' || data.type === 'PREPARE') {
    event.waitUntil(serial(async () => {
      const report = await inspect(data.type === 'PREPARE', progress => port.postMessage(progress))
      port.postMessage({ type: 'REPORT', report })
    }).catch(() => port.postMessage({ type: 'FAILURE' })))
  } else if (data.type === 'APPLY_UPDATE') {
    event.waitUntil(serial(async () => {
      const report = await inspect(false)
      if (!report.ok || !await canActivate()) {
        port.postMessage({ type: 'UPDATE_BLOCKED', files: !report.ok })
        return
      }
      port.postMessage({ type: 'UPDATE_OK' })
      await self.skipWaiting()
    }).catch(() => port.postMessage({ type: 'FAILURE' })))
  }
})
