// tests/e2e/messaging-screens.spec.ts
// Needs the same setup as phase1-application-logic.spec.ts: `next dev` running, hosts-file entries, .fixtures.json.
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import fs from 'fs'

const fixtures = JSON.parse(fs.readFileSync('tests/e2e/.fixtures.json', 'utf-8'))
const PORT = 3000
const HOST = 'e2e-test-active.eduxellence.org'

async function signIn(page: Page, email: string, password: string, urlPattern: RegExp) {
  await page.goto(`http://${HOST}:${PORT}/login`)
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', password)
  await page.click('button[type="submit"]')
  await page.waitForURL(urlPattern, { timeout: 60_000 })
}

test.describe('Messaging screens', () => {
  test('signed-out visitors are sent to the login page', async ({ page }) => {
    await page.goto(`http://${HOST}:${PORT}/messaging/contacts`)
    await expect(page).toHaveURL(/\/login/)
    await page.goto(`http://${HOST}:${PORT}/messaging/wallet`)
    await expect(page).toHaveURL(/\/login/)
  })

  test('school admin can open the wallet and sees the price table', async ({ page }) => {
    await signIn(page, fixtures.staffA.email, fixtures.password, /\/(dashboard|workspaces)/)
    await page.goto(`http://${HOST}:${PORT}/messaging/wallet`)
    await expect(page.getByRole('heading', { name: 'Messaging wallet' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Available balance')).toBeVisible()
    await expect(page.getByText('What a message costs')).toBeVisible()
  })

  test('school admin can add a contact and then finds it in the list', async ({ page }) => {
    const suffix = Math.random().toString(36).slice(2, 8)
    const phone = `0803${Math.floor(1000000 + Math.random() * 8999999)}`
    await signIn(page, fixtures.staffA.email, fixtures.password, /\/(dashboard|workspaces)/)
    await page.goto(`http://${HOST}:${PORT}/messaging/contacts`)
    await expect(page.getByRole('heading', { name: 'Contacts', exact: true })).toBeVisible({ timeout: 30_000 })

    await page.getByText('Add a contact').click()
    await page.fill('input[name="first_name"]', `E2E${suffix}`)
    await page.fill('input[name="phone"]', phone)
    await page.getByRole('button', { name: 'Save contact' }).click()

    await expect(page.getByText('Contact added.')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(`E2E${suffix}`).first()).toBeVisible()
  })

  test('an invalid phone number is rejected with a clear message', async ({ page }) => {
    await signIn(page, fixtures.staffA.email, fixtures.password, /\/(dashboard|workspaces)/)
    await page.goto(`http://${HOST}:${PORT}/messaging/contacts`)
    await page.getByText('Add a contact').click()
    await page.fill('input[name="first_name"]', 'Bad Number')
    await page.fill('input[name="phone"]', '12345')
    await page.getByRole('button', { name: 'Save contact' }).click()
    await expect(page.getByText('Enter a valid phone number', { exact: false })).toBeVisible({ timeout: 30_000 })
  })

  test('a student cannot open the messaging screens', async ({ page }) => {
    await signIn(page, fixtures.student.email, fixtures.password, /\/student/)
    await page.goto(`http://${HOST}:${PORT}/messaging/contacts`)
    await expect(page).not.toHaveURL(/\/messaging\/contacts/)
  })
})
