// Server-only (Node runtime). Checks a custom domain from the outside: DNS, certificate, and the site's response.
import dns from 'node:dns/promises'
import tls from 'node:tls'
import net from 'node:net'

export interface ProbeResult {
  dnsOk: boolean
  dnsDetail: string
  tlsOk: boolean
  tlsExpiresAt: string | null
  tlsError: string | null
  httpStatus: number | null
}

const TIMEOUT_MS = 8000

function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  }
  const v = ip.toLowerCase()
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')
}

async function checkDns(host: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const records = await dns.lookup(host, { all: true })
    if (records.length === 0) return { ok: false, detail: 'no records' }
    if (records.some((r) => isPrivateAddress(r.address))) return { ok: false, detail: 'points to a private address' }
    return { ok: true, detail: records.map((r) => r.address).join(', ') }
  } catch (e: any) {
    return { ok: false, detail: String(e?.code ?? e?.message ?? 'lookup failed') }
  }
}

function checkTls(host: string): Promise<{ ok: boolean; expiresAt: string | null; error: string | null }> {
  return new Promise((resolve) => {
    let settled = false
    const done = (v: { ok: boolean; expiresAt: string | null; error: string | null }) => {
      if (!settled) { settled = true; resolve(v) }
    }
    const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: TIMEOUT_MS }, () => {
      const cert = socket.getPeerCertificate()
      const validTo = cert && cert.valid_to ? new Date(cert.valid_to) : null
      const ok = socket.authorized
      const err = ok ? null : String(socket.authorizationError ?? 'certificate not trusted')
      socket.end()
      done({ ok, expiresAt: validTo && !isNaN(validTo.getTime()) ? validTo.toISOString() : null, error: err })
    })
    socket.on('error', (e: any) => done({ ok: false, expiresAt: null, error: String(e?.code ?? e?.message ?? 'connection failed') }))
    socket.on('timeout', () => { socket.destroy(); done({ ok: false, expiresAt: null, error: 'TIMEOUT' }) })
  })
}

async function checkHttp(host: string): Promise<number | null> {
  try {
    const res = await fetch(`https://${host}/login`, {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': 'Eduxellence-DomainMonitor/1.0' },
    })
    return res.status
  } catch {
    return null
  }
}

export async function probeDomain(host: string): Promise<ProbeResult> {
  const dnsRes = await checkDns(host)
  if (!dnsRes.ok) {
    return { dnsOk: false, dnsDetail: dnsRes.detail, tlsOk: false, tlsExpiresAt: null, tlsError: 'not checked', httpStatus: null }
  }
  const [tlsRes, httpStatus] = await Promise.all([checkTls(host), checkHttp(host)])
  return {
    dnsOk: true,
    dnsDetail: dnsRes.detail,
    tlsOk: tlsRes.ok,
    tlsExpiresAt: tlsRes.expiresAt,
    tlsError: tlsRes.error,
    httpStatus,
  }
}
