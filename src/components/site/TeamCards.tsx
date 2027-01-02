import Link from 'next/link'
import type { Branding, TeamCardData } from '@/lib/site/team'
import { useTranslations as useTx } from 'next-intl'

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('')
const digits = (s: string) => s.replace(/[^0-9]/g, '')

export function Avatar({ c, size, color }: { c: TeamCardData; size: number; color: string }) {
  if (c.has_photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/our-team/photo/${c.id}`} alt={`${c.name}, ${c.designation}`} width={size} height={size} loading="lazy" className="rounded-full object-cover" style={{ width: size, height: size }} />
  }
  return <div className="flex items-center justify-center rounded-full text-white font-semibold" style={{ width: size, height: size, background: color, fontSize: size / 3 }} aria-hidden>{initials(c.name)}</div>
}

export function ContactActions({ c, b }: { c: TeamCardData; b: Branding }) {
  const tx = useTx('auto.componentsSiteTeamCards')
  const direct = !!(c.email || c.phone || c.whatsapp)
  const cls = 'inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium'
  const style = { borderColor: b.primary, color: b.primary }
  return (
    <div className="flex flex-wrap gap-2">
      {c.email && <a className={cls} style={style} href={`mailto:${c.email}`}>{tx('email')}</a>}
      {c.phone && <a className={cls} style={style} href={`tel:${digits(c.phone)}`}>{tx('call')}{c.extension ? ` (ext. ${c.extension})` : ''}</a>}
      {c.whatsapp && <a className={cls} style={style} href={`https://wa.me/${digits(c.whatsapp)}`} rel="noopener noreferrer">{tx('whatsapp')}</a>}
      {!direct && b.phone && <a className={cls} style={style} href={`tel:${digits(b.phone)}`}>{tx('contactTheSchoolOffice')}</a>}
      {!direct && !b.phone && b.email && <a className={cls} style={style} href={`mailto:${b.email}`}>{tx('contactTheSchoolOffice')}</a>}
    </div>
  )
}

export function TeamCard({ c, b, big, base = '/our-team' }: { c: TeamCardData; b: Branding; big?: boolean; base?: string }) {
  return (
    <article className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
      <Link href={`${base}/${c.id}`} className="flex flex-col items-center gap-3">
        <Avatar c={c} size={big ? 128 : 96} color={b.primary} />
        <div>
          <h3 className="text-base font-semibold text-slate-900">{c.name}</h3>
          <p className="text-sm font-medium" style={{ color: b.primary }}>{c.designation}</p>
          {c.unit && <p className="text-xs text-slate-500">{c.unit}</p>}
        </div>
      </Link>
      {c.summary && <p className="text-sm text-slate-600 line-clamp-3">{c.summary}</p>}
      <ContactActions c={c} b={b} />
    </article>
  )
}

export function TeamSections({ profiles, b, base }: { profiles: TeamCardData[]; b: Branding; base?: string }) {
  const tx = useTx('auto.componentsSiteTeamCards')
  const featured = profiles.filter((p) => p.featured)
  const groups: { name: string; items: TeamCardData[] }[] = []
  for (const p of profiles) {
    const name = p.category ?? 'Our team'
    const g = groups.find((x) => x.name === name)
    if (g) g.items.push(p)
    else groups.push({ name, items: [p] })
  }
  return (
    <div className="flex flex-col gap-10">
      {featured.length > 0 && (
        <section aria-label={tx('schoolLeadership')}>
          <h2 className="mb-4 text-xl font-bold" style={{ color: b.secondary }}>{tx('leadership')}</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{featured.map((p) => <TeamCard key={p.id} c={p} b={b} big base={base} />)}</div>
        </section>
      )}
      {groups.map((g) => (
        <section key={g.name} aria-label={g.name}>
          <h2 className="mb-4 border-b pb-2 text-xl font-bold" style={{ color: b.secondary, borderColor: b.primary }}>{g.name}</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{g.items.map((p) => <TeamCard key={p.id} c={p} b={b} base={base} />)}</div>
        </section>
      ))}
    </div>
  )
}

export function TeamHeader({ b }: { b: Branding }) {
  const tx = useTx('auto.componentsSiteTeamCards')
  return (
    <header className="border-b bg-white" style={{ borderColor: b.primary }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          {b.logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={b.logo} alt="" className="h-10 w-10 object-contain" />}
          <span className="text-lg font-bold" style={{ color: b.secondary }}>{b.name}</span>
        </Link>
        <Link href="/" className="text-sm font-medium" style={{ color: b.primary }}>{tx('home')}</Link>
      </div>
    </header>
  )
}