// src/components/site/SchoolSite.tsx
import type { PublicSite } from '@/lib/site/types'
import { safeColor, safeHttpsUrl, siteMediaUrl } from '@/lib/site/types'
import type { TeamTeaser } from '@/lib/site/team'
import { TeamCard } from '@/components/site/TeamCards'
import { useTranslations as useTx } from 'next-intl'

const buildSOCIAL_LABELS = (tx: (key: any) => string): Record<string, string> => ({
  facebook: tx('facebook'), instagram: tx('instagram'), x: 'X', youtube: tx('youtube'), whatsapp: tx('whatsapp'), linkedin: tx('linkedin'),
})

function paragraphs(text?: string): string[] {
  return (text ?? '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
}

export default function SchoolSite({ site, preview = false, team = null }: { site: PublicSite; preview?: boolean; team?: TeamTeaser | null }) {
  const tx = useTx('auto.componentsSiteSchoolSite')
  const SOCIAL_LABELS = buildSOCIAL_LABELS(tx)
  const c = site.content
  const id = c.identity ?? {}
  const name = id.name?.trim() || site.org.name
  const motto = id.motto?.trim() || site.org.motto || ''
  const primary = safeColor(id.colors?.primary, '#1d4ed8')
  const secondary = safeColor(id.colors?.secondary, '#0f172a')
  const logo = siteMediaUrl(id.logoPath) ?? site.org.logo_url
  const heroImages = (c.hero?.images ?? []).map(i => ({ ...i, url: siteMediaUrl(i.path) })).filter(i => i.url)
  const photos = (c.photos ?? []).map(i => ({ ...i, url: siteMediaUrl(i.path) })).filter(i => i.url)
  const welcome = paragraphs(c.welcome?.body)
  const social = Object.entries(id.social ?? {})
    .map(([k, v]) => [k, safeHttpsUrl(v)] as const)
    .filter(([, v]) => !!v)
  const hasContact = !!(id.address || id.phone || id.email)

  return (
    <div className={`min-h-screen bg-white text-slate-800${preview ? ' pointer-events-none select-none' : ''}`}>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <a href="/" className="flex items-center gap-3">
            {logo && <img src={logo} alt={`${name} logo`} className="h-10 w-10 rounded object-contain" />}
            <span className="text-lg font-bold" style={{ color: secondary }}>{name}</span>
          </a>
          <nav className="hidden items-center gap-5 text-sm font-medium md:flex">
            {welcome.length > 0 && <a href="#about" className="hover:underline">{tx('about')}</a>}
            {photos.length > 0 && <a href="#gallery" className="hover:underline">{tx('gallery')}</a>}
            {team?.nav && <a href="/our-team" className="hover:underline">{tx('ourTeam')}</a>}
            {hasContact && <a href="#contact" className="hover:underline">{tx('contact')}</a>}
            <a href="/login" className="rounded px-3 py-1.5 text-white" style={{ background: primary }}>{tx('studentLogin')}</a>
          </nav>
          <a href="/login" className="rounded px-3 py-1.5 text-sm font-medium text-white md:hidden" style={{ background: primary }}>{tx('login')}</a>
        </div>
      </header>

      <section
        className="relative flex min-h-[420px] items-center justify-center px-4 py-20 text-center text-white"
        style={{
          background: heroImages[0]?.url
            ? `linear-gradient(rgba(15,23,42,.55), rgba(15,23,42,.55)), url(${heroImages[0].url}) center/cover`
            : `linear-gradient(135deg, ${primary}, ${secondary})`,
        }}
      >
        <div className="max-w-3xl">
          <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">{c.hero?.headline?.trim() || name}</h1>
          {(c.hero?.subheadline?.trim() || motto) && (
            <p className="mt-4 text-lg text-white/90">{c.hero?.subheadline?.trim() || motto}</p>
          )}
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {hasContact && <a href="#contact" className="rounded px-5 py-3 font-semibold text-slate-900 bg-white">{tx('contactUs')}</a>}
            {welcome.length > 0 && <a href="#about" className="rounded border border-white px-5 py-3 font-semibold">{tx('exploreOurSchool')}</a>}
          </div>
        </div>
      </section>

      {heroImages.length > 1 && (
        <section aria-label={tx('schoolPhotographs')} className="bg-slate-50 py-6">
          <div className="mx-auto flex max-w-6xl snap-x snap-mandatory gap-4 overflow-x-auto px-4">
            {heroImages.map(i => (
              <figure key={i.path} className="w-72 shrink-0 snap-start sm:w-96">
                <img src={i.url!} alt={i.alt || i.caption || name} loading="lazy" className="h-56 w-full rounded-lg object-cover" />
                {i.caption && <figcaption className="mt-2 text-sm text-slate-600">{i.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {welcome.length > 0 && (
        <section id="about" className="mx-auto max-w-4xl px-4 py-16">
          <h2 className="text-2xl font-bold sm:text-3xl" style={{ color: secondary }}>{c.welcome?.title?.trim() || `Welcome to ${name}`}</h2>
          <div className="mt-6 space-y-4 text-lg leading-relaxed">
            {welcome.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          {(c.welcome?.author || c.welcome?.role) && (
            <p className="mt-6 font-semibold">{c.welcome?.author}{c.welcome?.role ? `, ${c.welcome.role}` : ''}</p>
          )}
        </section>
      )}

      {team && team.featured.length > 0 && (
        <section id="team" className="bg-slate-50 px-4 py-16">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-2xl font-bold sm:text-3xl" style={{ color: secondary }}>{team.heading}</h2>
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {team.featured.map(p => <TeamCard key={p.id} c={p} b={{ name, motto: motto || null, primary, secondary, logo: logo ?? null, phone: id.phone ?? null, email: id.email ?? null }} />)}
            </div>
            <p className="mt-6"><a href="/our-team" className="font-semibold underline" style={{ color: primary }}>{tx('meetTheWholeTeam')}</a></p>
          </div>
        </section>
      )}

      {c.quotation?.text?.trim() && (
        <section className="px-4 py-14 text-center text-white" style={{ background: primary }}>
          <blockquote className="mx-auto max-w-3xl">
            <p className="text-2xl font-medium italic leading-snug">&ldquo;{c.quotation.text.trim()}&rdquo;</p>
            {(c.quotation.author || c.quotation.role) && (
              <footer className="mt-4 text-white/90">{c.quotation.author}{c.quotation.role ? `, ${c.quotation.role}` : ''}</footer>
            )}
          </blockquote>
        </section>
      )}

      {photos.length > 0 && (
        <section id="gallery" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-2xl font-bold sm:text-3xl" style={{ color: secondary }}>{tx('ourSchoolInPictures')}</h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map(i => (
              <figure key={i.path}>
                <img src={i.url!} alt={i.alt || i.caption || name} loading="lazy" className="h-56 w-full rounded-lg object-cover" />
                {i.caption && <figcaption className="mt-2 text-sm text-slate-600">{i.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="bg-slate-50 px-4 py-14">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="text-2xl font-bold" style={{ color: secondary }}>{tx('schoolPortal')}</h2>
          <p className="mt-2 text-slate-600">{tx('signInToSeeResults')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href="/login" className="rounded px-5 py-3 font-semibold text-white" style={{ background: primary }}>{tx('studentLogin')}</a>
            <a href="/access" className="rounded px-5 py-3 font-semibold text-white" style={{ background: primary }}>{tx('parentAccess')}</a>
            <a href="/login" className="rounded border px-5 py-3 font-semibold" style={{ borderColor: primary, color: primary }}>{tx('teacherAndStaffLogin')}</a>
          </div>
        </div>
      </section>

      {hasContact && (
        <section id="contact" className="mx-auto max-w-4xl px-4 py-16">
          <h2 className="text-2xl font-bold sm:text-3xl" style={{ color: secondary }}>{tx('contactUs')}</h2>
          <ul className="mt-6 space-y-2 text-lg">
            {id.address && <li>{id.address}</li>}
            {id.phone && <li><a href={`tel:${id.phone.replace(/[^+\d]/g, '')}`} className="underline">{id.phone}</a></li>}
            {id.email && <li><a href={`mailto:${id.email}`} className="underline">{id.email}</a></li>}
          </ul>
          {social.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-4 text-sm">
              {social.map(([k, v]) => (
                <li key={k}><a href={v!} rel="noopener noreferrer nofollow" target="_blank" className="underline">{SOCIAL_LABELS[k] ?? k}</a></li>
              ))}
            </ul>
          )}
        </section>
      )}

      <footer className="border-t border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
        <p>&copy; {new Date().getFullYear()} {name}</p>
        {!site.white_label && (
          <p className="mt-1">{tx('poweredBy')} <a href="https://results.eduxellence.org" className="underline">{tx('eduxellence')}</a></p>
        )}
      </footer>
    </div>
  )
}
