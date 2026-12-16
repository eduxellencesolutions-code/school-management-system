// Custom Domains screen, using the real form. Run with:
// npx playwright test -c playwright.terms.config.ts tests/e2e/domains-flow.spec.ts
import { test, expect } from '@playwright/test'
import { BASE, adminDb, adminOrg, signInAsAdmin } from './helpers/common'

const db = adminDb()
const tag = Math.random().toString(36).slice(2, 8)
const host = `e2e${tag}.eduxellence.org`
let orgId = ''

test.describe.serial('Custom Domains', () => {
  test.beforeAll(async () => { orgId = (await adminOrg(db)).orgId })
  test.afterAll(async () => { await db.from('organization_domains').delete().eq('organization_id', orgId).eq('hostname', host) })

  test('a subdomain not ending in .eduxellence.org is refused', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/domains`)
    await expect(page.getByRole('heading', { name: 'Custom Domains' })).toBeVisible({ timeout: 30_000 })
    await page.locator('select[name="domain_type"]').selectOption('eduxellence_subdomain')
    await page.locator('input[name="hostname"]').fill('not-ours.example.com')
    await page.getByRole('button', { name: 'Add domain' }).click()
    const errorBox = page.locator('div.bg-red-50').first()
    await expect(errorBox).toBeVisible({ timeout: 30_000 })
    await expect(errorBox).toContainText(/eduxellence\.org|hostname/i)
    const { data } = await db.from('organization_domains').select('id').eq('organization_id', orgId).eq('hostname', 'not-ours.example.com')
    expect(data ?? []).toHaveLength(0)
  })

  test('a valid subdomain is added as pending and can be deleted', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/domains`)
    await page.locator('select[name="domain_type"]').selectOption('eduxellence_subdomain')
    await page.locator('input[name="hostname"]').fill(host)
    await page.getByRole('button', { name: 'Add domain' }).click()
    await expect(page.getByText('Domain added. Follow the verification instructions below.')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(host)).toBeVisible()
    const { data } = await db.from('organization_domains').select('verification_status').eq('organization_id', orgId).eq('hostname', host).single()
    expect(data?.verification_status).toBe('pending')

    page.once('dialog', (d) => d.accept())
    await page.locator('div.card', { hasText: host }).getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText('Domain removed.')).toBeVisible({ timeout: 30_000 })
  })
})
