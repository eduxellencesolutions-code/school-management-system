import { getTranslations as getSeoTx } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { Tracker, TrackedLink, DemoVideo } from './FoundingClient'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('founding500Title'), description: tx('founding500Desc') }
}

type Faq = { q: string; a: string }
type Feature = { group: string; title: string; problem: string }

export default async function Founding500Page() {
  const tx = await getTx('auto.founding500Page')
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
          <span className="text-base font-bold">{tx('eduxellenceResults')}</span>
          <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white">{open ? tx('joinTheFounding500') : tx('getStarted')}</TrackedLink>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{tx('yourSchoolDeservesASmarter')}</h1>
            <p className="mt-4 text-lg text-slate-700">{tx('joinTheEduxellenceFounding500')}</p>
            {priceText && open && (
              <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm font-medium text-blue-900">
                {tx('specialFounding500IntroductoryOffer')} {priceText} {tx('perSchoolForTheQualifying')}
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? tx('joinTheFounding500') : tx('viewStandardSubscription')}</TrackedLink>
              {videoUrl && <a href="#demo" className={ghost}>{tx('watchProductDemo')}</a>}
            </div>
          </div>
          {c.hero_image_url ? <img src={String(c.hero_image_url)} alt={tx('eduxellenceResultsApplicationScreens')} className="w-full rounded-xl border border-slate-200 shadow-lg" /> : null}
        </div>
      </section>

      {pub.configured && (
        <section className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-8 text-center">
            <p className="text-xs font-semibold tracking-wide text-slate-600">{tx('joinTheGrowingCommunityOf')}</p>
            <p className="mt-2 text-4xl font-extrabold tabular-nums">{pub.accepted} / {pub.max}</p>
            <p className="mt-1 text-sm text-slate-600">{tx('schoolsEnrolledInTheFounding')}</p>
            {!open && <p className="mt-3 text-sm font-medium text-slate-800">{tx('theFounding500IsNow')}</p>}
          </div>
        </section>
      )}

      {videoUrl && (
        <section id="demo" className="mx-auto max-w-4xl px-4 py-12">
          <h2 className="mb-4 text-2xl font-bold">{tx('seeEduxellenceResultsInAction')}</h2>
          <DemoVideo src={videoUrl} poster={c.video_poster_url || undefined} captions={c.video_captions_url || undefined} />
          <div className="mt-5 text-center">
            <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? tx('joinTheFounding500') : tx('getStarted')}</TrackedLink>
          </div>
        </section>
      )}

      {features.length > 0 && (
        <section className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="text-2xl font-bold">{tx('whatYourSchoolGets')}</h2>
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
        <h2 className="text-2xl font-bold">{tx('theFounding500OfferExplained')}</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-slate-800">
          {priceText && <li>{tx('theIntroductoryFeeIs')} {priceText} {tx('perSchoolItIsNot')}</li>}
          <li>{tx('itAppliesToYourFirst')}</li>
          <li>{tx('youPayWhenYourSchool')}</li>
          <li>{tx('afterTheFirstTermYour')}</li>
          <li>{tx('placesAreConfirmedInOrder')}</li>
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? tx('joinTheFounding500') : tx('getStarted')}</TrackedLink>
          {waHref && <TrackedLink href={waHref} event="whatsapp_click" external className={ghost}>{tx('talkToOurSupportTeam')}</TrackedLink>}
        </div>
      </section>

      {faqs.length > 0 && (
        <section className="bg-slate-50">
          <div className="mx-auto max-w-3xl px-4 py-12">
            <h2 className="text-2xl font-bold">{tx('frequentlyAskedQuestions')}</h2>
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
        <TrackedLink href={open ? joinHref : standardHref} event="cta_click" className={cta}>{open ? tx('joinTheFounding500') : tx('getStarted')}</TrackedLink>
        {waHref && <p className="mt-4 text-sm"><TrackedLink href={waHref} event="whatsapp_click" external className="underline">{tx('talkToOurSupportTeam2')}</TrackedLink></p>}
      </footer>
    </main>
  )
}
