// Website builder screen. Run with the terms config:
// npx playwright test -c playwright.terms.config.ts tests/e2e/website-builder.spec.ts
import { test, expect } from '@playwright/test'
import { BASE, adminDb, adminOrg, signInAsAdmin } from './helpers/common'

const db = adminDb()
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
let orgId = ''

async function cleanup() {
  if (!orgId) return
  const { data: media } = await db.from('school_site_media').select('storage_path').eq('organization_id', orgId)
  const paths = (media ?? []).map((m: { storage_path: string }) => m.storage_path)
  if (paths.length) await db.storage.from('site-media').remove(paths)
  await db.from('school_site_media').delete().eq('organization_id', orgId)
  await db.from('school_sites').delete().eq('organization_id', orgId)
  await db.from('school_site_versions').delete().eq('organization_id', orgId)
}

test.describe.serial('Website builder', () => {
  test.beforeAll(async () => { orgId = (await adminOrg(db)).orgId; await cleanup() })
  test.afterAll(cleanup)

  test('an admin can save a draft with a name and welcome text', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/website`)
    await expect(page.getByRole('heading', { name: 'Website' })).toBeVisible({ timeout: 30_000 })
    await page.getByLabel('School name').fill('E2E Builder School')
    await page.getByRole('button', { name: /Welcome message/ }).click()
    await page.getByLabel('Welcome text').fill('We welcome every child and family to our school community.')
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByText('Draft saved.')).toBeVisible({ timeout: 30_000 })
    const { data } = await db.from('school_sites').select('draft_content').eq('organization_id', orgId).single()
    expect(data?.draft_content?.identity?.name).toBe('E2E Builder School')
  })

  test('a picture can be uploaded to the library and appears in the list', async ({ page }) => {
    const log: string[] = []
    page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text().slice(0, 300)) })
    page.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 300)))
    page.on('response', r => {
      const u = r.url()
      if (u.includes('/storage/v1/') || u.includes('school_site_media')) log.push(`${r.status()} ${r.request().method()} ${u.slice(0, 160)}`)
    })
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/website`)
    await page.getByRole('button', { name: /School photographs/ }).click()
    await page.locator('[data-testid="hero-upload"]').setInputFiles({ name: 'campus.png', mimeType: 'image/png', buffer: PNG })
    try {
      await expect(page.locator('[data-testid="hero-list"] li')).toHaveCount(1, { timeout: 30_000 })
      await expect(page.locator('[data-testid="hero-list"] img')).toHaveCount(1, { timeout: 10_000 })
    } catch (e) {
      const status = await page.locator('[role="status"]').allTextContents()
      console.log('DIAG status messages:', JSON.stringify(status))
      console.log('DIAG network and console:\n' + log.join('\n'))
      throw e
    }
    const { data } = await db.from('school_site_media').select('storage_path').eq('organization_id', orgId)
    expect(data ?? []).toHaveLength(1)
  })

  test('publishing makes the site live and unpublishing takes it offline', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/website`)
    await expect(page.getByLabel('School name')).toHaveValue('E2E Builder School', { timeout: 30_000 })
    await page.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(page.getByText('Your website is published.')).toBeVisible({ timeout: 30_000 })
    const { data } = await db.from('school_sites').select('is_published').eq('organization_id', orgId).single()
    expect(data?.is_published).toBe(true)
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Unpublish', exact: true }).click()
    await expect(page.getByText('Your website is offline.')).toBeVisible({ timeout: 30_000 })
    const { data: after } = await db.from('school_sites').select('is_published').eq('organization_id', orgId).single()
    expect(after?.is_published).toBe(false)
  })
})
