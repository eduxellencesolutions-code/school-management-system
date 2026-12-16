// Smoke tests for the Add-ons, Custom Domains and Branding screens. Run with:
// npx playwright test -c playwright.terms.config.ts tests/e2e/addons-domains-smoke.spec.ts
import { test, expect } from '@playwright/test'
import { BASE, signInAsAdmin } from './helpers/common'

test.describe('Add-ons, domains and branding screens', () => {
  test('signed-out visitors are sent to the login page', async ({ page }) => {
    for (const path of ['/settings/billing/addons', '/settings/domains', '/settings/branding']) {
      await page.goto(`${BASE}${path}`)
      await expect(page).toHaveURL(/\/login/)
    }
  })

  test('a school admin can open the Add-ons screen', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/billing/addons`)
    await expect(page.getByRole('heading', { name: 'Add-ons' })).toBeVisible({ timeout: 30_000 })
  })

  test('a school admin can open the Custom Domains screen', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/domains`)
    await expect(page.getByRole('heading', { name: 'Custom Domains' })).toBeVisible({ timeout: 30_000 })
  })

  test('a school admin can open the Branding screen', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/settings/branding`)
    await expect(page).not.toHaveURL(/\/login/)
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 30_000 })
  })
})
