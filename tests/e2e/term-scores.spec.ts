// Term-scoped scores in the browser: Term 2 never touches Term 1, closed terms are read-only.
// Run with: npx playwright test -c playwright.terms.config.ts tests/e2e/term-scores.spec.ts
import { test, expect } from '@playwright/test'
import { BASE, adminDb, adminOrg, signInAsAdmin, seedSchool, cleanupSchool } from './helpers/common'
import type { Seed } from './helpers/common'

const db = adminDb()
let s: Seed

async function rows() {
  const { data } = await db.from('scores').select('score, term_id').eq('learner_id', s.learnerId)
  return ((data ?? []) as { score: number; term_id: string }[])
    .map((r) => ({ term: r.term_id, score: Number(r.score) }))
    .sort((a, b) => a.term.localeCompare(b.term))
}
const scoresUrl = () => `${BASE}/scores?class=${s.groupId}&subject=${s.subjectId}`
const cell = (page: import('@playwright/test').Page) => page.locator('input.score-cell').first()

test.describe.serial('Term-scoped scores', () => {
  test.beforeAll(async () => {
    const { orgId } = await adminOrg(db)
    s = await seedSchool(db, orgId)
  })
  test.afterAll(async () => { if (s) await cleanupSchool(db, s) })

  test('Term 1 scores are saved against Term 1', async ({ page }) => {
    await signInAsAdmin(page)
    await page.goto(scoresUrl())
    await expect(page.locator('p', { hasText: 'Entering scores for' })).toContainText(s.t1.name, { timeout: 30_000 })
    await cell(page).fill('40')
    await expect.poll(rows, { timeout: 20_000 }).toEqual([{ term: s.t1.id, score: 40 }])
  })

  test('Term 2 starts empty and leaves Term 1 untouched', async ({ page }) => {
    await db.from('organizations').update({ current_term_id: s.t2.id }).eq('id', s.orgId)
    await signInAsAdmin(page)
    await page.goto(scoresUrl())
    await expect(page.locator('p', { hasText: 'Entering scores for' })).toContainText(s.t2.name, { timeout: 30_000 })
    await expect(cell(page)).toHaveValue('')
    await cell(page).fill('70')
    await expect.poll(async () => (await rows()).length, { timeout: 20_000 }).toBe(2)
    const all = await rows()
    expect(all.find((r) => r.term === s.t1.id)?.score).toBe(40)
    expect(all.find((r) => r.term === s.t2.id)?.score).toBe(70)
  })

  test('switching back to Term 1 shows only Term 1 scores', async ({ page }) => {
    await db.from('organizations').update({ current_term_id: s.t1.id }).eq('id', s.orgId)
    await signInAsAdmin(page)
    await page.goto(scoresUrl())
    await expect(page.locator('p', { hasText: 'Entering scores for' })).toContainText(s.t1.name, { timeout: 30_000 })
    await expect(cell(page)).toHaveValue('40')
  })

  test('the subject breakdown count can be limited to one term', async () => {
    const all = await db.from('subjects').select('id, score_count:scores(count)').eq('id', s.subjectId).single()
    expect(all.data?.score_count?.[0]?.count).toBe(2)
    const one = await db.from('subjects').select('id, score_count:scores(count)').eq('id', s.subjectId).eq('score_count.term_id', s.t1.id).single()
    expect(one.error).toBeNull()
    expect(one.data?.score_count?.[0]?.count).toBe(1)
  })

  test('a closed term is read-only in the screen and in the database', async ({ page }) => {
    await db.from('terms').update({ status: 'closed', is_active: false }).eq('id', s.t1.id)
    await signInAsAdmin(page)
    await page.goto(scoresUrl())
    await expect(page.locator('p', { hasText: 'Entering scores for' })).toContainText('closed', { timeout: 30_000 })
    await expect(cell(page)).toBeDisabled()
    await expect(cell(page)).toHaveValue('40')

    const edit = await db.from('scores').update({ score: 99 }).eq('learner_id', s.learnerId).eq('term_id', s.t1.id)
    expect(edit.error?.message ?? '').toContain('closed')
    const remove = await db.from('scores').delete().eq('learner_id', s.learnerId).eq('term_id', s.t1.id)
    expect(remove.error?.message ?? '').toContain('closed')
    expect((await rows()).find((r) => r.term === s.t1.id)?.score).toBe(40)
  })

  test('a score cannot be moved to another term', async () => {
    const move = await db.from('scores').update({ term_id: s.t1.id }).eq('learner_id', s.learnerId).eq('term_id', s.t2.id)
    expect(move.error?.message ?? '').toContain('cannot be moved')
  })
})