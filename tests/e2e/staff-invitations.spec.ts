// Staff account invitations. Run with:
// npx playwright test -c playwright.terms.config.ts tests/e2e/staff-invitations.spec.ts
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { randomBytes } from 'crypto'
import { BASE, adminDb, adminOrg, signInAsAdmin } from './helpers/common'

const db = adminDb()
const stamp = Date.now()
const sn = (n: number | string) => `E2E-${stamp}-${n}`
const PASSWORD = 'Teach3r-Pass9!'
const API = `${BASE}/api/admin/staff-invitations`

type Created = { id: string; name: string; staffNumber: string; code: string }
let orgId = ''
let otherOrgId: string | null = null
const made: Record<string, Created> = {}

async function cleanup() {
  const { data: inv } = await db.from('staff_invitations').select('id, redeemed_user_id').like('staff_number', 'E2E-%')
  for (const r of inv ?? []) {
    const uid = r.redeemed_user_id as string | null
    if (!uid) continue
    try { await db.from('audit_logs').delete().eq('user_id', uid) } catch {}
    try { await db.from('users').delete().eq('id', uid) } catch {}
    try { await db.auth.admin.deleteUser(uid) } catch {}
  }
  await db.from('staff_invitations').delete().like('staff_number', 'E2E-%')
}

async function adminCreate(page: Page, records: unknown[]) {
  const res = await page.request.post(API, { data: { records } })
  return { res, body: await res.json() }
}

function redeem(request: APIRequestContext, staffNumber: string, code: string, password = PASSWORD, extra: Record<string, unknown> = {}) {
  return request.post(`${BASE}/api/staff/activate`, { data: { staffNumber, code, password, ...extra } })
}

test.describe.serial('Staff account invitations', () => {
  test.beforeAll(async () => {
    orgId = (await adminOrg(db)).orgId
    const { data } = await db.from('organizations').select('id').neq('id', orgId).limit(1)
    otherOrgId = data?.[0]?.id ?? null
    await cleanup()
  })
  test.afterAll(cleanup)

  test('bulk creation reports created, duplicate and rejected rows and stores only hashes', async ({ page }) => {
    test.setTimeout(120_000)
    await signInAsAdmin(page)
    const rec = (k: string, role = 'teacher') => ({ name: `E2E Teacher ${k}`, staffNumber: sn(k), role })
    const { res, body } = await adminCreate(page, [
      rec('A'), rec('L'), rec('R'), rec('V'), rec('X'),
      rec('A'),
      { name: 'Bad Role', staffNumber: sn('BR'), role: 'overlord' },
      { name: 'Bad Email', staffNumber: sn('BE'), role: 'teacher', email: 'not-an-email' },
      { name: '', staffNumber: sn('NN'), role: 'teacher' },
    ])
    expect(res.status(), JSON.stringify(body)).toBe(200)
    expect(body.summary).toMatchObject({ received: 9, created: 5, duplicates: 1, rejected: 3 })
    for (const c of body.created as Created[]) {
      expect(c.code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
      made[c.staffNumber.replace(`E2E-${stamp}-`, '')] = c
    }
    const { data } = await db.from('staff_invitations').select('code_hash, staff_number').eq('id', made.A.id).single()
    expect(data?.code_hash).toHaveLength(64)
    expect(data?.code_hash).not.toContain(made.A.code.replace('-', ''))

    const again = await adminCreate(page, [rec('A')])
    expect(again.body.summary).toMatchObject({ created: 0, duplicates: 1 })

    const revoke = await page.request.post(`${API}/${made.V.id}`, { data: { action: 'revoke' } })
    expect(revoke.status()).toBe(200)
  })

  test('a signed-out visitor cannot use the admin API', async ({ request }) => {
    expect((await request.get(API)).status()).toBe(401)
    expect((await request.post(API, { data: { records: [] } })).status()).toBe(401)
  })

  test('staff activate through the page, and the code cannot be used twice', async ({ browser, request }) => {
    test.setTimeout(120_000)
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await p.goto(`${BASE}/staff/activate`)
    await p.locator('[data-testid="act-staff-id"]').fill(made.A.staffNumber)
    await p.locator('[data-testid="act-code"]').fill(made.A.code)
    await p.locator('[data-testid="act-password"]').fill(PASSWORD)
    await p.locator('[data-testid="act-confirm"]').fill(PASSWORD)
    await p.locator('[data-testid="act-submit"]').click()
    await expect(p.locator('[data-testid="activation-done"]')).toBeVisible({ timeout: 60_000 })
    await expect(p.locator('[data-testid="sign-in-id"]')).toContainText('@staff.eduxellence.org')
    await ctx.close()

    const { data: inv } = await db.from('staff_invitations').select('status, redeemed_user_id').eq('id', made.A.id).single()
    expect(inv?.status).toBe('redeemed')
    const { data: user } = await db.from('users').select('organization_id, role, is_super_admin').eq('id', inv!.redeemed_user_id).single()
    expect(user).toMatchObject({ organization_id: orgId, role: 'teacher', is_super_admin: false })

    const reuse = await redeem(request, made.A.staffNumber, made.A.code)
    expect(reuse.status()).toBe(400)
  })

  test('a weak password is refused without using up the code, and roles cannot be chosen', async ({ request }) => {
    const weak = await redeem(request, made.R.staffNumber, made.R.code, 'short')
    expect(weak.status()).toBe(400)
    expect((await weak.json()).error).toMatch(/password/i)
    const { data: still } = await db.from('staff_invitations').select('status').eq('id', made.R.id).single()
    expect(still?.status).toBe('pending')

    const ok = await redeem(request, made.R.staffNumber, made.R.code, PASSWORD, {
      role: 'principal', organization_id: otherOrgId, organizationId: otherOrgId, is_super_admin: true,
    })
    expect(ok.status(), await ok.text()).toBe(200)
    const { data: inv } = await db.from('staff_invitations').select('redeemed_user_id').eq('id', made.R.id).single()
    const { data: user } = await db.from('users').select('organization_id, role, is_super_admin').eq('id', inv!.redeemed_user_id).single()
    expect(user).toMatchObject({ organization_id: orgId, role: 'teacher', is_super_admin: false })
  })

  test('revoked and expired codes are refused', async ({ request }) => {
    const revoked = await redeem(request, made.V.staffNumber, made.V.code)
    expect(revoked.status()).toBe(400)

    await db.from('staff_invitations').update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq('id', made.X.id)
    const expired = await redeem(request, made.X.staffNumber, made.X.code)
    expect(expired.status()).toBe(400)
    expect((await expired.json()).error).toMatch(/expired/i)
  })

  test('five wrong codes lock the invitation, and a reissued code works', async ({ page, request }) => {
    test.setTimeout(120_000)
    for (let i = 0; i < 5; i++) {
      expect((await redeem(request, made.L.staffNumber, '22222-22222')).status()).toBe(400)
    }
    const locked = await redeem(request, made.L.staffNumber, made.L.code)
    expect(locked.status()).toBe(429)

    await signInAsAdmin(page)
    const re = await page.request.post(`${API}/${made.L.id}`, { data: { action: 'reissue' } })
    expect(re.status()).toBe(200)
    const fresh = (await re.json()).created as Created & { code: string }
    expect(fresh.code).not.toBe(made.L.code)

    const old = await redeem(request, made.L.staffNumber, made.L.code)
    expect(old.status()).toBe(400)
    const good = await redeem(request, made.L.staffNumber, fresh.code)
    expect(good.status(), await good.text()).toBe(200)
  })

  test('an administrator cannot see or revoke another school\'s invitations', async ({ page }) => {
    test.skip(!otherOrgId, 'needs a second organization')
    test.setTimeout(120_000)
    const { data: row, error } = await db.from('staff_invitations').insert({
      organization_id: otherOrgId, full_name: 'Other School Teacher', staff_number: sn('OTHER'),
      intended_role: 'teacher', code_hash: randomBytes(32).toString('hex'),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    }).select('id').single()
    expect(error).toBeNull()

    await signInAsAdmin(page)
    const res = await page.request.post(`${API}/${row!.id}`, { data: { action: 'revoke' } })
    expect(res.status()).toBe(404)
    const list = await (await page.request.get(API)).json()
    expect((list.invitations as { id: string }[]).some(i => i.id === row!.id)).toBe(false)
    const { data: after } = await db.from('staff_invitations').select('status').eq('id', row!.id).single()
    expect(after?.status).toBe('pending')
  })
})
