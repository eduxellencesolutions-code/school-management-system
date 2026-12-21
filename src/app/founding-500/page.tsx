import { createClient } from '@/lib/supabase/server'
import { Tracker, TrackedLink, DemoVideo } from './FoundingClient'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Eduxellence Founding 500 | School management and reporting for Nigerian schools',
  description: 'Join the Eduxellence Founding 500: a limited introductory offer for Nursery, Primary and Secondary schools.',
}

type Faq = { q: string; a: string }
type Feature = { group: string; title: string; problem: string }

export default async function Founding500Page() {
  const supabase = await createClient()
  const { data } = await supabase.rpc('get_founding_500_public')
  const pub = (data ?? {}) as Record<string, any>
  const c = (pub.content ?? {}) as Record<string, any>
  const priceText = pub.price ? `\u20A6${Number(pub.price).toLocaleString('en-NG')}` : null
  const open = Boolean(pub.configured && pub.open)
  const joinHref = '/signup?campaign=founding-500'
  const standardHref = '/signup'
  const wa = String(c.support_whatsapp ?? '').replace(/\D/g, '')
  const waHref = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(String(c.whatsapp_message ?? ''))}` : null
  const faqs = (Array.isArray(c.faqs) ? c.faqs : []) as Faq[]
  const features = (Array.isArray(c.features) ? c.features : []) as Feature[]
  const videoUrl = String(c.video_url ?? '')
  const cta = 'inline-block rounded-lg bg-blue-700 px-6 py-3 text-sm font-bold tracking-wide text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-400'
  const ghost = 'inline-block rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-bold tracking-wide text-slate-900 hover:bg-slate-50'

  return (
    <main className="bg-white text-slate-900">
      <Tracker />
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <span className="text-base font-bold">Eduxellence Results</span>
          <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white">{open ? 'JOIN THE FOUNDING 500' : 'GET STARTED'}</TrackedLink>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">YOUR SCHOOL DESERVES A SMARTER WAY TO MANAGE, REPORT AND CONNECT.</h1>
            <p className="mt-4 text-lg text-slate-700">Join the Eduxellence Founding 500 and experience a smarter approach to school administration, academic reporting and parent engagement.</p>
            {priceText && open && (
              <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm font-medium text-blue-900">
                Special Founding 500 introductory offer: {priceText} per school for the qualifying first term. This is not the permanent subscription price.
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? 'JOIN THE FOUNDING 500' : 'VIEW STANDARD SUBSCRIPTION'}</TrackedLink>
              {videoUrl && <a href="#demo" className={ghost}>WATCH PRODUCT DEMO</a>}
            </div>
          </div>
          {c.hero_image_url ? <img src={String(c.hero_image_url)} alt="Eduxellence Results application screens" className="w-full rounded-xl border border-slate-200 shadow-lg" /> : null}
        </div>
      </section>

      {pub.configured && (
        <section className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-8 text-center">
            <p className="text-xs font-semibold tracking-wide text-slate-600">JOIN THE GROWING COMMUNITY OF FOUNDING SCHOOLS</p>
            <p className="mt-2 text-4xl font-extrabold tabular-nums">{pub.accepted} / {pub.max}</p>
            <p className="mt-1 text-sm text-slate-600">Schools enrolled in the Founding 500 programme</p>
            {!open && <p className="mt-3 text-sm font-medium text-slate-800">The Founding 500 is now complete. You can still join on the standard subscription.</p>}
          </div>
        </section>
      )}

      {videoUrl && (
        <section id="demo" className="mx-auto max-w-4xl px-4 py-12">
          <h2 className="mb-4 text-2xl font-bold">See Eduxellence Results in action</h2>
          <DemoVideo src={videoUrl} poster={c.video_poster_url || undefined} captions={c.video_captions_url || undefined} />
          <div className="mt-5 text-center">
            <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? 'JOIN THE FOUNDING 500' : 'GET STARTED'}</TrackedLink>
          </div>
        </section>
      )}

      {features.length > 0 && (
        <section className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="text-2xl font-bold">What your school gets</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f, i) => (
                <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{f.group}</p>
                  <h3 className="mt-1 text-base font-bold">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-700">{f.problem}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-4xl px-4 py-12">
        <h2 className="text-2xl font-bold">The Founding 500 offer, explained clearly</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-slate-800">
          {priceText && <li>The introductory fee is {priceText} per school. It is not charged per student.</li>}
          <li>It applies to your first qualifying term. It is not the permanent subscription price, and it does not cover future terms.</li>
          <li>You pay when your school first generates official results. You can set up your school and prepare your records before that point.</li>
          <li>After the first term, your school moves to the standard subscription price that applies at the time.</li>
          <li>Places are confirmed in order of payment, and the counter above counts only schools that have enrolled.</li>
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? 'JOIN THE FOUNDING 500' : 'GET STARTED'}</TrackedLink>
          {waHref && <TrackedLink href={waHref} event="whatsapp_click" external className={ghost}>TALK TO OUR SUPPORT TEAM</TrackedLink>}
        </div>
      </section>

      {faqs.length > 0 && (
        <section className="bg-slate-50">
          <div className="mx-auto max-w-3xl px-4 py-12">
            <h2 className="text-2xl font-bold">Frequently asked questions</h2>
            <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {faqs.map((f, i) => (
                <details key={i} className="group p-4">
                  <summary className="cursor-pointer list-none text-sm font-semibold">{f.q}</summary>
                  <p className="mt-2 text-sm text-slate-700">{f.a.split('{price}').join(priceText ?? 'the introductory fee')}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="mx-auto max-w-6xl px-4 py-10 text-center">
        <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? 'JOIN THE FOUNDING 500' : 'GET STARTED'}</TrackedLink>
        {waHref && <p className="mt-4 text-sm"><TrackedLink href={waHref} event="whatsapp_click" external className="underline">Talk to our support team on WhatsApp</TrackedLink></p>}
      </footer>
    </main>
  )
}
