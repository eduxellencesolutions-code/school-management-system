import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getPersonalT } from '@/lib/personal/i18n'
import LocaleSwitch from '@/components/personal/LocaleSwitch'
import { getTranslations as getTx } from 'next-intl/server'

type Faq = { q: string; a: string }
export type ProductConfig = {
  key: 'solo_lecturer' | 'student' | 'postgraduate'
  name: string
  tagline: string
  signupType: 'solo-lecturer' | 'student'
  problem: string
  features: string[]
  steps: string[]
  priceProduct: 'solo_lecturer_term' | 'student_semester'
  priceUnit: string
  trigger: string
  freeNote: string
  extraPricing?: string
}

const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }

export default async function ProductPage({ cfg }: { cfg: ProductConfig }) {
  const tx = await getTx('auto.componentsPersonalProductPage')
  const supabase = await createClient()
  const { text, list } = await getPersonalT()
  const { data } = await (supabase as unknown as { rpc: (n: string) => Promise<{ data: any }> }).rpc('get_personal_site_content')
  const c = (data ?? {}) as Record<string, any>
  const faqs = ((c.faqs?.[cfg.key] ?? []) as Faq[])
  const prices = (c.prices?.[cfg.priceProduct] ?? {}) as Record<string, number>
  const wa = String(c.support?.whatsapp ?? '').replace(/\D/g, '')
  const waHref = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(String(c.support?.message ?? ''))}` : null
  const email = String(c.support?.email ?? '')
  const signup = `/signup?type=${cfg.signupType}`
  const priceLine = ['NGN', 'USD'].filter(k => prices[k] != null).map(k => `${SYMBOL[k]}${Number(prices[k]).toLocaleString('en-NG')}`).join(' / ')
  const p = `products.${cfg.key}`
  const name = text(`${p}.name`, cfg.name)
  const features = list(`${p}.features`, cfg.features)
  const steps = list(`${p}.steps`, cfg.steps)
  const others: [string, string][] = [
    ['/products/solo-lecturer', text('products.solo_lecturer.name', 'Solo Lecturer')],
    ['/products/student-companion', text('products.student.name', 'Student Academic Companion')],
    ['/products/postgraduate-tracker', text('products.postgraduate.name', 'Postgraduate Academic Tracker')],
  ]
  const cta = 'inline-block rounded-lg bg-blue-700 px-6 py-3 text-sm font-bold tracking-wide text-white hover:bg-blue-800'
  return (
    <main className="bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link href="/" className="text-base font-bold">{tx('eduxellenceResults')}</Link>
          <nav className="flex flex-wrap gap-4 text-xs font-medium text-slate-600">{others.map(([h, l]) => <Link key={h} href={h} className="hover:text-slate-900">{l}</Link>)}</nav>
          <div className="flex items-center gap-3"><LocaleSwitch /><Link href={signup} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white">{text('product.getStarted', 'GET STARTED')}</Link></div>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{name}</h1>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">{text(`${p}.tagline`, cfg.tagline)}</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link href={signup} className={cta}>{text('product.createAccount', 'CREATE A FREE ACCOUNT')}</Link>{waHref && <a href={waHref} className="inline-block rounded-lg border border-slate-300 px-6 py-3 text-sm font-bold text-slate-900 hover:bg-slate-50">{text('product.chatWhatsApp', 'CHAT ON WHATSAPP')}</a>}</div>
      </section>

      <section className="bg-slate-50 py-10"><div className="mx-auto max-w-5xl px-4"><h2 className="text-xl font-bold">{text('product.theProblem', 'The problem')}</h2><p className="mt-2 max-w-3xl text-slate-700">{text(`${p}.problem`, cfg.problem)}</p></div></section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <h2 className="text-xl font-bold">{text('product.whatYouCanDo', 'What you can do')}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">{features.map(f => <li key={f} className="rounded-lg border border-slate-200 p-3 text-sm text-slate-700">{f}</li>)}</ul>
      </section>

      <section className="bg-slate-50 py-10"><div className="mx-auto max-w-5xl px-4">
        <h2 className="text-xl font-bold">{text('product.howItWorks', 'How it works')}</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">{steps.map((s, i) => <li key={s} className="flex gap-3 text-sm text-slate-700"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">{i + 1}</span><span>{s}</span></li>)}</ol>
      </div></section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <h2 className="text-xl font-bold">{text('product.pricing', 'Pricing')}</h2>
        <p className="mt-2 text-slate-700"><strong>{priceLine || text('product.pricedAtCheckout', 'Pricing is shown at checkout')}</strong> {priceLine ? text(`${p}.priceUnit`, cfg.priceUnit) : ''}</p>
        <p className="mt-2 text-sm text-slate-600"><strong>{text('product.whenYouPay', 'When you pay:')}</strong> {text(`${p}.trigger`, cfg.trigger)}</p>
        <p className="mt-1 text-sm text-slate-600">{text(`${p}.freeNote`, cfg.freeNote)}</p>
        {cfg.extraPricing && <p className="mt-1 text-sm text-slate-600">{text(`${p}.extraPricing`, cfg.extraPricing)}</p>}
      </section>

      <section className="bg-slate-50 py-10"><div className="mx-auto max-w-5xl px-4">
        <h2 className="text-xl font-bold">{text('product.faq', 'Frequently asked questions')}</h2>
        <div className="mt-4 flex flex-col gap-2">{faqs.map(f => (
          <details key={f.q} className="rounded-lg border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-sm font-semibold">{f.q}</summary><p className="mt-2 text-sm text-slate-700">{f.a}</p></details>
        ))}{faqs.length === 0 && <p className="text-sm text-slate-500">{text('product.faqEmpty', 'Questions will appear here soon.')}</p>}</div>
      </div></section>

      <section className="mx-auto max-w-5xl px-4 py-12 text-center">
        <h2 className="text-2xl font-bold">{text('product.ready', 'Ready to start?')}</h2>
        <div className="mt-4 flex flex-wrap justify-center gap-3"><Link href={signup} className={cta}>{text('product.createAccount', 'CREATE A FREE ACCOUNT')}</Link>{waHref && <a href={waHref} className="inline-block rounded-lg border border-slate-300 px-6 py-3 text-sm font-bold text-slate-900 hover:bg-slate-50">{text('product.askWhatsApp', 'ASK ON WHATSAPP')}</a>}</div>
        {email && <p className="mt-3 text-sm text-slate-600">{text('product.orEmail', 'Or email')} <a href={`mailto:${email}`} className="underline">{email}</a></p>}
      </section>

      <footer className="border-t border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
        {text('product.footer', 'Reports from independent Solo Lecturer and Student accounts are personal or lecturer-prepared documents. They are not official transcripts, Senate-approved results or institutional records.')}
      </footer>
    </main>
  )
}