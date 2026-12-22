import { DEFAULT_SETTINGS, type Dataset } from './types'

const VERSION = 1
const MAGIC = 'finio-backup'

export interface Plain { app: typeof MAGIC; version: number; exportedAt: string; data: Dataset }
export interface Encrypted { app: typeof MAGIC; version: number; encrypted: true; kdf: 'PBKDF2-SHA256'; iterations: number; salt: string; iv: string; data: string }

const b64 = (u: Uint8Array): string => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s) }
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const ITER = 310_000

async function key(pass: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function exportBackup(data: Dataset, passphrase?: string): Promise<string> {
  const plain: Plain = { app: MAGIC, version: VERSION, exportedAt: new Date().toISOString(), data }
  if (!passphrase) return JSON.stringify(plain)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(passphrase, salt, ITER), new TextEncoder().encode(JSON.stringify(plain)))
  const enc: Encrypted = { app: MAGIC, version: VERSION, encrypted: true, kdf: 'PBKDF2-SHA256', iterations: ITER, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(ct)) }
  return JSON.stringify(enc)
}

export const isEncryptedBackup = (text: string): boolean => {
  try { return (JSON.parse(text) as Partial<Encrypted>).encrypted === true } catch { return false }
}

export class BackupError extends Error {}

export async function importBackup(text: string, passphrase?: string): Promise<Dataset> {
  let json: Partial<Plain & Encrypted>
  try { json = JSON.parse(text) } catch { throw new BackupError('This file is not a Finio backup.') }
  if (json.app !== MAGIC) throw new BackupError('This file is not a Finio backup.')
  let plain: Partial<Plain> = json
  if (json.encrypted) {
    if (!passphrase) throw new BackupError('This backup is encrypted. Enter its passphrase.')
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(json.iv!) }, await key(passphrase, unb64(json.salt!), json.iterations!), unb64(json.data as string))
      plain = JSON.parse(new TextDecoder().decode(pt))
    } catch { throw new BackupError('Wrong passphrase, or the file is damaged.') }
  }
  return validate(plain.data)
}

/** Reject malformed data before it can overwrite anything. */
export function validate(d: unknown): Dataset {
  const o = d as Partial<Dataset> | undefined
  if (!o || typeof o !== 'object') throw new BackupError('The backup has no data.')
  for (const k of ['accounts', 'transactions', 'categories', 'rules', 'budgets', 'goals', 'items', 'batches'] as const) {
    if (!Array.isArray(o[k])) throw new BackupError(`The backup is missing "${k}".`)
  }
  for (const t of o.transactions!) {
    if (typeof t.id !== 'string' || typeof t.date !== 'string' || !Number.isInteger(t.amount) || typeof t.accountId !== 'string') throw new BackupError('The backup contains a damaged transaction.')
  }
  // Backups made before investments existed simply have none.
  for (const k of ['trades', 'instruments', 'watchlist', 'alerts'] as const) {
    if (o[k] === undefined) (o as Record<string, unknown>)[k] = []
    else if (!Array.isArray(o[k])) throw new BackupError(`The backup has a damaged "${k}" list.`)
  }
  for (const t of o.trades!) {
    if (typeof t.symbol !== 'string' || typeof t.date !== 'string' || !Number.isFinite(t.quantity) || !Number.isFinite(t.price)) throw new BackupError('The backup contains a damaged trade.')
  }
  return { ...(o as Dataset), settings: { ...DEFAULT_SETTINGS, ...o.settings } }
}
