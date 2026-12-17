// Public school website. Run with the dev server up and the main config:
// $env:E2E_BASE_URL='http://e2e-test-active.eduxellence.org:3000'; npx playwright test tests/e2e/site-public.spec.ts
import { test, expect } from '@playwright/test'
import { adminDb } from './helpers/common'

const db = adminDb()
const ACTIVE = 'e2e-test-active.eduxellence.org'
const OTHER = 'e2e-test-mismatch.eduxellence.org'
const PORT = 3000
const headline = `Welcome ${Math.random().toString(36).slice(2, 8)}`
let orgId = ''

async function cleanup() {
  if (!orgId) return
  await db.from('school_sites').delete().eq('organization_id', orgId)
  await db.from('school_site_versions').delete().eq('organization_id', orgId)
}

test.describe.serial('Public school website', () => {
  test.beforeAll(async () => {
    const { data, error } = await db.from('organization_domains').select('organization_id').eq('hostname', ACTIVE).single()
    if (error || !data) throw new Error('Test hostname not found: ' + (error?.message ?? ACTIVE))
    orgId = data.organization_id
    await cleanup()
  })
  test.afterAll(cleanup)

  test('a school with no published site sends visitors to its login page', async ({ page }) => {
    await page.goto(`http://${ACTIVE}:${PORT}/`)
    await expect(page).toHaveURL(/\/login/)
  })

  test('a published site shows on the school hostname, without draft content', async ({ page }) => {
    const { data: ver, error } = await db.from('school_site_versions').insert({
      organization_id: orgId, version_no: 1, template_key: 'modern',
      content: {
        identity: { name: 'E2E Academy', motto: 'Learning together', phone: '+2348000000000' },
        hero: { headline },
        welcome: { body: 'We are glad you are here.' },
        quotation: { text: 'Education opens every door.', author: 'The Proprietor' },
      },
    }).select('id').single()
    if (error || !ver) throw new Error('Could not create version: ' + error?.message)
    const { error: siteErr } = await db.from('school_sites').upsert({
      organization_id: orgId, template_key: 'modern',
      draft_content: { identity: { name: 'E2E Academy' }, hero: { headline: 'SECRET DRAFT TEXT' } },
      published_version_id: ver.id, is_published: true,
    })
    if (siteErr) throw new Error('Could not create site: ' + siteErr.message)

    await page.goto(`http://${ACTIVE}:${PORT}/`)
    await expect(page.getByRole('heading', { name: headline })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Student login' }).first()).toBeVisible()
    await expect(page.getByText('Powered by')).toBeVisible()
    await expect(page.getByText('SECRET DRAFT TEXT')).toHaveCount(0)
  })

  test('another school hostname does not show this school site', async ({ page }) => {
    await page.goto(`http://${OTHER}:${PORT}/`)
    await expect(page.getByText(headline)).toHaveCount(0)
  })

  test('unpublishing removes the site again', async ({ page }) => {
    await db.from('school_sites').update({ is_published: false }).eq('organization_id', orgId)
    await page.goto(`http://${ACTIVE}:${PORT}/`)
    await expect(page).toHaveURL(/\/login/)
  })
})
