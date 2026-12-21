import { createServer } from 'node:http'
import { stat, readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const root = resolve(process.env.APP_DIST ?? 'dist')
const base = process.env.APP_MOUNT ?? '/labbayk-umrah/'
const port = Number(process.env.APP_PORT ?? 4280)
const mimes = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
}
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === base.slice(0, -1) && base !== '/') {
    res.writeHead(302, { Location: base })
    return res.end()
  }
  if (!url.pathname.startsWith(base)) { res.writeHead(404); return res.end() }
  let file = resolve(root, url.pathname.slice(base.length))
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); return res.end() }
  try {
    let entry = await stat(file)
    if (entry.isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        res.writeHead(302, { Location: url.pathname + '/' })
        return res.end()
      }
      file = resolve(file, 'index.html')
      entry = await stat(file)
    }
    if (!entry.isFile()) throw new Error('Not a file')
    const data = await readFile(file)
    res.writeHead(200, {
      'Content-Type': mimes[extname(file)] ?? 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': file.includes(sep + 'assets' + sep) ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    return res.end(req.method === 'HEAD' ? undefined : data)
  } catch {
    res.writeHead(404)
    return res.end('Not found')
  }
}).listen(port, '127.0.0.1', () => console.log('Production preview running under ' + base + ' on ' + port))
