// Signed opt-out links. Server-only. A link is 33 characters: the contact id (22) plus an 11-character signature.
import crypto from 'node:crypto'

const secret = () => process.env.OPTOUT_SECRET ?? ''
const base = () => (process.env.OPTOUT_BASE_URL || 'https://results.eduxellence.org').replace(/\/+$/, '')

export function optOutConfigured(): boolean {
  return secret().length >= 24
}

function signature(id: Buffer): Buffer {
  return crypto.createHmac('sha256', secret()).update('optout:v1:').update(id).digest().subarray(0, 8)
}

export function optOutToken(contactId: string): string {
  const id = Buffer.from(contactId.replace(/-/g, ''), 'hex')
  if (id.length !== 16) throw new Error('bad contact id')
  return id.toString('base64url') + signature(id).toString('base64url')
}

export function optOutLink(contactId: string): string {
  return `${base()}/o/${optOutToken(contactId)}`
}

// Returns the contact id when the link is genuine, otherwise null.
export function verifyOptOutToken(token: string): string | null {
  if (!optOutConfigured() || typeof token !== 'string' || token.length !== 33 || !/^[A-Za-z0-9_-]+$/.test(token)) return null
  const id = Buffer.from(token.slice(0, 22), 'base64url')
  const given = Buffer.from(token.slice(22), 'base64url')
  if (id.length !== 16 || given.length !== 8) return null
  const expected = signature(id)
  if (!crypto.timingSafeEqual(given, expected)) return null
  const h = id.toString('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
