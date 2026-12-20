import { sealedSchema, type Sealed } from '../database/model'

const ITERATIONS = 600000
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const algorithm = 'AES-GCM/PBKDF2-SHA256' as const

export function base64(buffer: Uint8Array): string {
  const chunks: string[] = []
  for (let offset = 0; offset < buffer.length; offset += 8192) {
    chunks.push(String.fromCharCode(...buffer.subarray(offset, offset + 8192)))
  }
  return btoa(chunks.join(''))
}
export function unbase64(value: string) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0))
}

export function checkPassphrase(passphrase: string) {
  if (Array.from(passphrase).length < 12 || passphrase.length > 1024 || !passphrase.trim()) {
    throw new Error('استخدمي عبارة مرور من ١٢ حرفًا على الأقل. اختاري عدة كلمات يسهل عليك تذكّرها.')
  }
}

export async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations = ITERATIONS) {
  if (!globalThis.crypto?.subtle) throw new Error('التشفير يحتاج HTTPS ومتصفحًا يدعم Web Crypto.')
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
}

export interface SecretKey {
  key: CryptoKey
  salt: string
  iterations: number
}
export async function newKey(passphrase: string): Promise<SecretKey> {
  checkPassphrase(passphrase)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { key: await derive(passphrase, salt), salt: base64(salt), iterations: ITERATIONS }
}

export async function keyFor(passphrase: string, raw: Sealed): Promise<SecretKey> {
  const data = sealedSchema.parse(raw)
  if (!passphrase || passphrase.length > 1024) throw new Error('أدخلي عبارة المرور.')
  return {
    key: await derive(passphrase, unbase64(data.salt), data.iterations),
    salt: data.salt, iterations: data.iterations,
  }
}

function additionalData(purpose: 'vault' | 'backup', salt: string, iterations: number) {
  return encoder.encode(['labbayk', purpose, algorithm, salt, iterations].join('|'))
}

export async function seal(value: unknown, secret: SecretKey, purpose: 'vault' | 'backup'): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const { salt, iterations, key } = secret
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(purpose, salt, iterations) }, key,
    encoder.encode(JSON.stringify(value)),
  )
  return { algorithm, salt, iterations, iv: base64(iv), ciphertext: base64(new Uint8Array(encrypted)) }
}

export async function unseal(data: Sealed, secret: SecretKey, purpose: 'vault' | 'backup'): Promise<unknown> {
  try {
    const result = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unbase64(data.iv), additionalData: additionalData(purpose, data.salt, data.iterations) },
      secret.key, unbase64(data.ciphertext),
    )
    return JSON.parse(decoder.decode(result)) as unknown
  } catch {
    throw new Error('عبارة المرور غير صحيحة أو الملف المشفّر تالف.')
  }
}
