import { deflateSync, crc32 } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

function chunk(label, data) {
  const name = Buffer.from(label)
  const head = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([head, name, data, tail])
}
function polygon(point, vertices) {
  let inside = false
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const [xi, yi] = vertices[i]
    const [xj, yj] = vertices[j]
    if ((yi > point[1]) !== (yj > point[1]) && point[0] < (xj - xi) * (point[1] - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const left = [[88, 110], [165, 88], [165, 181], [88, 202]]
const right = [[165, 88], [232, 109], [232, 201], [165, 181]]
const roof = [[88, 110], [155, 69], [232, 109], [165, 130]]
const bandL = [[88, 127], [165, 148], [165, 160], [88, 139]]
const bandR = [[165, 148], [232, 127], [232, 139], [165, 160]]
function color(x, y) {
  const bg = Math.max(0, 1 - Math.hypot(x - 160, y - 130) / 210)
  const backdrop = [12 + bg * 8, 42 + bg * 24, 36 + bg * 17]
  const arch = y > 120 ? Math.abs(Math.abs(x - 160) - 102) : Math.abs(Math.hypot(x - 160, y - 120) - 102)
  if (arch < 1.3 && y < 232 || y > 230 && y < 232 && Math.abs(x - 160) < 103) return [178, 145, 83]
  const p = [x, y]
  if (polygon(p, bandL) || polygon(p, bandR)) return [218, 182, 109]
  if (x > 199 && x < 214 && y > 154 && y < 181) return [160, 125, 67]
  if (polygon(p, roof)) return [41, 47, 41]
  if (polygon(p, left)) return [18, 23, 20]
  if (polygon(p, right)) return [36, 40, 33]
  if (Math.hypot(x - 208, y - 57) < 12 && Math.hypot(x - 213, y - 52) > 11) return [231, 199, 130]
  return backdrop
}
function make(size, filename) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 2
  const stride = size * 3 + 1
  const pixels = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const projected = color((x + 0.5) * 320 / size, (y + 0.5) * 320 / size)
    const index = y * stride + x * 3 + 1
    projected.forEach((value, channel) => { pixels[index + channel] = Math.round(value) })
  }
  writeFileSync(filename, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
  ]))
}
mkdirSync('public/icons', { recursive: true })
make(180, 'public/icons/apple-touch-icon.png')
make(192, 'public/icons/icon-192.png')
make(512, 'public/icons/icon-512.png')
make(512, 'public/icons/icon-maskable.png')
