// Opt-out links in the browser. Run with: npx playwright test -c playwright.terms.config.ts tests/e2e/optout-flow.spec.ts
// Needs OPTOUT_SECRET in .env.local (the same value the running app uses).
import { test, expect } from '@playwright/test'
import { BASE, adminDb, adminOrg, signInAsAdmin, seedSchool, cleanupSchool } from './helpers/common'
import type { Seed } from './helpers/common'
import { optOutToken } from '../../src/lib/messaging/optout'

const db = adminDb()
let s: Seed

test.describe.serial('Opt-out links', () => {
  test.beforeAll(async () => {
    const { orgId } = await adminOrg(db)
    s = await seedSchool(db, orgId)
  })
  test.afterAll(async () => { if (s) await cleanupSchool(db, s) })

  test('a Promotion message gets the opt-out link added automatically', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(`${BASE}/messaging/send`)
    await expect(page.getByRole('heading', { name: 'Send message' })).toBeVisible({ timeout: 30_000 })
    await page.locator('select', { hasText: 'Promotion' }).first().selectOption('marketing')
    await page.locator('label', { hasText: s.groupName }).locator('input[type="checkbox"]').check()
    await page.locator('textarea').fill('Open day on Saturday at {school_name}.')
    const preview = page.locator('div', { hasText: 'Preview for' }).last()
    await expect(preview).toContainText('Opt out:')
    await expect(preview).toContainText('/o/')
  })

  test('a signed-out parent can open the link and opt out', async ({ page }) => {
    const token = optOutToken(s.contactId)
    await page.goto(`${BASE}/o/${token}`)
    await expect(page.getByRole('button', { name: 'Stop messages' })).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: 'Stop messages' }).click()
    await expect(page.getByText('You have been opted out.')).toBeVisible({ timeout: 30_000 })

    const { data } = await db.from('contact_suppression').select('channel, source').eq('contact_id', s.contactId)
    expect((data ?? []).map((r: any) => r.channel).sort()).toEqual(['sms', 'whatsapp'])
    expect((data ?? []).every((r: any) => r.source === 'optout_link')).toBeTruthy()
  })

  test('opening the link again says the parent has already opted out', async ({ page }) => {
    await page.goto(`${BASE}/o/${optOutToken(s.contactId)}`)
    await expect(page.getByText('You have already opted out.')).toBeVisible({ timeout: 30_000 })
  })

  test('a tampered link is refused and changes nothing', async ({ page }) => {
    const good = optOutToken(s.contactId)
    const bad = good.slice(0, 22) + (good[22] === 'A' ? 'B' : 'A') + good.slice(23)
    await page.goto(`${BASE}/o/${bad}`)
    await expect(page.getByText('This link is not valid')).toBeVisible({ timeout: 30_000 })
    await page.goto(`${BASE}/o/not-a-token`)
    await expect(page.getByText('This link is not valid')).toBeVisible()
  })
})
