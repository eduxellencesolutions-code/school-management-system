// Messaging screens in the browser. Nothing is sent: the tests stop before the Send button.
// Run with: npx playwright test -c playwright.terms.config.ts tests/e2e/messaging-flows.spec.ts
import { test, expect } from '@playwright/test'
import { BASE, adminDb, adminOrg, signInAsAdmin, seedSchool, cleanupSchool } from './helpers/common'
import type { Seed } from './helpers/common'

const db = adminDb()
let s: Seed

test.describe.serial('Messaging flows', () => {
  test.beforeAll(async () => {
    const { orgId } = await adminOrg(db)
    s = await seedSchool(db, orgId)
  })
  test.afterAll(async () => {
    if (!s) return
    await db.from('message_automation_settings').update({
      results_enabled: false, absence_parent_enabled: false, absence_staff_enabled: false, fee_enabled: false, templates: {},
    }).eq('organization_id', s.orgId)
    await cleanupSchool(db, s)
  })

  test('send screen: class selection, merge-field preview and recipient count', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/messaging/send`)
    await expect(page.getByRole('heading', { name: 'Send message' })).toBeVisible({ timeout: 30_000 })

    await page.locator('label', { hasText: s.groupName }).locator('input[type="checkbox"]').check()
    await page.locator('textarea').fill('Dear {parent_name}, {student_name} in {class} at {school_name}')

    await expect(page.getByText('Preview for')).toBeVisible()
    await expect(page.getByText(/Recipients:\s*1/)).toBeVisible()
    const preview = page.locator('div', { hasText: 'Preview for' }).last()
    await expect(preview).toContainText('Dear Test Parent')
    await expect(preview).toContainText(s.learnerName)
    await expect(preview).toContainText(`in ${s.groupName}`)
  })

  test('send screen: an unknown merge field blocks sending', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/messaging/send`)
    await page.locator('label', { hasText: s.groupName }).locator('input[type="checkbox"]').check()
    await page.locator('textarea').fill('Hello {bogus}')
    await expect(page.getByText('Unknown field {bogus}')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send message' })).toBeDisabled()
  })

  test('history screen opens and the CSV export downloads', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/messaging/history`)
    await expect(page.getByRole('heading', { name: 'Message history' })).toBeVisible({ timeout: 30_000 })
    const href = await page.getByRole('link', { name: 'Download CSV' }).getAttribute('href')
    expect(href).toContain('/api/messaging/history/export')
    const res = await page.request.get(`${BASE}${href}`)
    expect(res.ok()).toBeTruthy()
    expect(res.headers()['content-type']).toContain('text/csv')
    expect(await res.text()).toContain('Date (UTC)')
  })

  test('automatic messages: settings save, persist, and a bad field is refused', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/messaging/automations`)
    await expect(page.getByRole('heading', { name: 'Automatic messages' })).toBeVisible({ timeout: 30_000 })

    await page.locator('input[name="results_enabled"]').check()
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByText('Settings saved.')).toBeVisible({ timeout: 30_000 })
    await page.goto(`${BASE}/messaging/automations`)
    await expect(page.locator('input[name="results_enabled"]')).toBeChecked()

    await page.locator('textarea[name="tpl_result"]').fill('Hello {nope}')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByText('Unknown field {nope}')).toBeVisible({ timeout: 30_000 })
  })
})
