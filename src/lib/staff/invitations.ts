import { createHmac, randomInt } from 'crypto'

export const STAFF_INVITE_ROLES = ['teacher', 'lecturer', 'assistant', 'principal'] as const
export type StaffInviteRole = (typeof STAFF_INVITE_ROLES)[number]

export const DEFAULT_EXPIRY_DAYS = 7
export const MAX_EXPIRY_DAYS = 30
export const MAX_BATCH = 500
export const MAX_FAILED_ATTEMPTS = 5
export const LOCK_MINUTES = 30

// 31 characters, no 0/O/1/I/L, so codes survive printing and hand copying.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateCode(): string {
  let raw = ''
  for (let i = 0; i < 10; i++) raw += ALPHABET[randomInt(ALPHABET.length)]
  return `${raw.slice(0, 5)}-${raw.slice(5)}`
}

export function normaliseCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function hashCode(code: string): string {
  const secret = process.env.STAFF_INVITE_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('STAFF_INVITE_SECRET is missing or shorter than 32 characters')
  }
  return createHmac('sha256', secret).update(normaliseCode(code)).digest('hex')
}

export function expiryFromDays(days?: number): Date {
  const d = Number.isFinite(days) && (days as number) >= 1 ? Math.min(Math.floor(days as number), MAX_EXPIRY_DAYS) : DEFAULT_EXPIRY_DAYS
  return new Date(Date.now() + d * 24 * 60 * 60 * 1000)
}

export function effectiveStatus(row: { status: string; expires_at: string }): 'pending' | 'redeemed' | 'revoked' | 'expired' {
  if (row.status === 'pending' && new Date(row.expires_at).getTime() <= Date.now()) return 'expired'
  return row.status as 'pending' | 'redeemed' | 'revoked'
}

export const PUBLIC_COLUMNS =
  'id, full_name, staff_number, email, phone, intended_role, status, expires_at, send_count, last_sent_at, redeemed_at, revoked_at, reissued_from, created_at'
