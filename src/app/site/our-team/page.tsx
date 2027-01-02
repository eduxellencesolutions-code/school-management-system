import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { loadTeam } from '@/lib/site/team'
import { TeamHeader, TeamSections } from '@/components/site/TeamCards'
import EnquiryForm from '@/components/site/EnquiryForm'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
type SP = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export async function generateMetadata(): Promise<Metadata> {
  const t = await loadTeam({})
  if (t.state !== 'ok') return { robots: { index: false, follow: false } }
  const index = t.allowIndexing && t.level === 0
  return { title: `${t.heading} | ${t.branding.name}`, description: t.intro ?? `The people behind ${t.branding.name}.`, robots: { index, follow: index } }
}

export default async function OurTeamPage({ searchParams }: { searchParams: SP }) {
  const tx = await getTx('auto.siteOurTeamPage')
  const sp = await searchParams
  const q = one(sp.q), category = one(sp.category), unit = one(sp.unit)
  const t = await loadTeam({ q, category, unit })
  if (t.state === 'off') notFound()
  if (t.state === 'restricted') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">{t.heading}</h1>
        <p className="mt-3 text-slate-600">{tx('thisPageIsForThe')}</p>
        <Link href="/login" className="mt-6 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white">{tx('signIn')}</Link>
      </main>
    )
  }
  const b = t.branding
  const filtered = !!(q || category || unit)
  return (
    <div className="min-h-screen bg-slate-50">
      <TeamHeader b={b} />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-bold" style={{ color: b.secondary }}>{t.heading}</h1>
        {t.intro && <p className="mt-2 max-w-3xl text-slate-600">{t.intro}</p>}
        <form method="get" className="my-6 flex flex-wrap items-end gap-3" role="search">
          <label className="flex flex-col gap-1 text-sm text-slate-700">{tx('searchByNameOrPosition')}
            <input name="q" defaultValue={q} className="w-64 rounded-md border border-slate-300 px-3 py-2" maxLength={60} />
          </label>
          {t.categories.length > 1 && (
            <label className="flex flex-col gap-1 text-sm text-slate-700">{tx('group')}
              <select name="category" defaultValue={category} className="rounded-md border border-slate-300 px-3 py-2"><option value="">{tx('all')}</option>{t.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </label>
          )}
          {t.units.length > 0 && (
            <label className="flex flex-col gap-1 text-sm text-slate-700">{tx('departmentOrSection')}
              <select name="unit" defaultValue={unit} className="rounded-md border border-slate-300 px-3 py-2"><option value="">{tx('all')}</option>{t.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            </label>
          )}
          <button type="submit" className="rounded-md px-4 py-2 text-sm font-medium text-white" style={{ background: b.primary }}>{tx('search')}</button>
          {filtered && <Link href="/our-team" className="text-sm text-slate-600 underline">{tx('clear')}</Link>}
        </form>
        {t.profiles.length === 0
          ? <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">{filtered ? tx('noOneMatchesYourSearch') : tx('ourTeamPageIsBeing')}</p>
          : <TeamSections profiles={filtered ? t.profiles.map((p) => ({ ...p, featured: false })) : t.profiles} b={b} />}
        <section id="contact" className="mt-12 max-w-2xl"><h2 className="mb-3 text-xl font-bold" style={{ color: b.secondary }}>{tx('contactTheSchoolOffice')}</h2><EnquiryForm color={b.primary} /></section>
        {(b.phone || b.email) && <p className="mt-10 text-sm text-slate-600">{tx('schoolOffice')} {b.phone && <a className="underline" href={`tel:${b.phone.replace(/[^0-9+]/g, '')}`}>{b.phone}</a>} {b.email && <a className="ml-2 underline" href={`mailto:${b.email}`}>{b.email}</a>}</p>}
      </main>
    </div>
  )
}