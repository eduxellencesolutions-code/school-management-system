'use client'

import { useMemo, useState, useTransition } from 'react'
import { quoteSms, sendSms } from '@/app/solo-lecturer/sms/actions'
import type { QuoteResult, SendResult, SmsInput } from '@/app/solo-lecturer/sms/actions'
import { analyseSms, OPTOUT_PREVIEW } from '@/lib/messaging/sms'
import { useTranslations as useTx } from 'next-intl'

type Course = { id: string; code: string; title: string | null }
type Student = { id: string; label: string; hasPhone: boolean }

const naira = (n: number | undefined) => `NGN ${Number(n ?? 0).toLocaleString('en-NG')}`
const REASONS: Record<string, string> = { no_phone: 'no phone number', invalid_phone: 'invalid phone number', opted_out: 'opted out', duplicate: 'same number as another recipient', no_contact: 'not ready' }

export default function SmsComposer({ courses, students, routeNote }: { courses: Course[]; students: Student[]; routeNote: string | null }) {
  const tx = useTx('auto.componentsPersonalSmsComposer')
  const [mode, setMode] = useState<SmsInput['mode']>('all')
  const [courseIds, setCourseIds] = useState<string[]>([])
  const [studentIds, setStudentIds] = useState<string[]>([])
  const [includeSelf, setIncludeSelf] = useState(true)
  const [purpose, setPurpose] = useState('academic')
  const [body, setBody] = useState('')
  const [quote, setQuote] = useState<QuoteResult | null>(null)
  const [result, setResult] = useState<SendResult | null>(null)
  const [batchId, setBatchId] = useState('')
  const [pending, start] = useTransition()

  const input: SmsInput = { body, purpose, mode, courseIds, studentIds, includeSelf: mode === 'self' ? true : includeSelf }
  const counter = useMemo(() => analyseSms(`${body}\nOpt out: ${OPTOUT_PREVIEW}`), [body])
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  const changed = () => { setQuote(null); setResult(null) }

  function review() {
    setResult(null)
    start(async () => { const q = await quoteSms(input); setQuote(q); if (q.ok) setBatchId(crypto.randomUUID()) })
  }
  function confirmSend() {
    if (!quote?.ok || quote.totalNgn === undefined) return
    start(async () => {
      const r = await sendSms({ ...input, batchId, expectedTotal: quote.totalNgn as number })
      setResult(r)
      if (r.code === 'quote_changed') setQuote({ ...r, ok: true })
      else setQuote(null)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {routeNote && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{routeNote}</p>}

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-ink">{tx('whoShouldGetIt')}</legend>
        {([['all', 'Everyone eligible in my student list'], ['courses', 'Students in the courses I choose'], ['students', 'Individual students I choose'], ['self', 'Only me']] as [SmsInput['mode'], string][]).map(([m, label]) => (
          <label key={m} className="flex items-center gap-2 text-sm"><input type="radio" name="mode" checked={mode === m} onChange={() => { setMode(m); changed() }} /> {label}</label>
        ))}
        {mode === 'courses' && (
          <div className="flex flex-wrap gap-2 pl-6">{courses.map((c) => (
            <label key={c.id} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={courseIds.includes(c.id)} onChange={() => { toggle(courseIds, setCourseIds, c.id); changed() }} /> {c.code}</label>
          ))}{courses.length === 0 && <span className="text-sm text-ink-muted">{tx('noCoursesYet')}</span>}</div>
        )}
        {mode === 'students' && (
          <div className="max-h-48 overflow-y-auto pl-6 flex flex-col gap-1">{students.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={studentIds.includes(s.id)} onChange={() => { toggle(studentIds, setStudentIds, s.id); changed() }} /> {s.label}{!s.hasPhone && <span className="text-xs text-ink-faint">{tx('noPhoneNumber')}</span>}</label>
          ))}</div>
        )}
        {mode !== 'self' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeSelf} onChange={(e) => { setIncludeSelf(e.target.checked); changed() }} /> {tx('alsoSendACopyTo')}</label>}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">{tx('whatIsItFor')}
        <select value={purpose} onChange={(e) => { setPurpose(e.target.value); changed() }} className="rounded border border-surface-200 px-3 py-1.5 w-60">
          <option value="academic">{tx('academicResultsClassesAssignments')}</option><option value="administrative">{tx('administrativeNotice')}</option><option value="emergency">{tx('emergency')}</option>
        </select>
        <span className="text-xs text-ink-faint">{tx('promotionsAndAdvertsCannotBe')}</span>
      </label>

      <label className="flex flex-col gap-1 text-sm">{tx('message')}
        <textarea value={body} onChange={(e) => { setBody(e.target.value); changed() }} rows={4} maxLength={600} className="w-full rounded border border-surface-200 px-3 py-2" />
        <span className="text-xs text-ink-faint">{counter.units} {tx('charactersIncludingTheOptOut')} {counter.segments} {tx('textPartSEach')}</span>
      </label>

      <div><button type="button" className="btn-primary btn" disabled={pending || !body.trim()} onClick={review}>{pending && !quote ? tx('checking') : tx('reviewRecipientsAndPrice')}</button></div>

      {quote && !quote.ok && <p className="text-sm text-red-600">{quote.error}</p>}
      {quote?.ok && (
        <div className="rounded border border-surface-200 p-4 flex flex-col gap-3 bg-white">
          <h3 className="font-semibold text-ink">{tx('reviewBeforeYouSend')}</h3>
          <p className="text-sm"><strong>{quote.recipients}</strong> {tx('recipientS')}{quote.names && quote.names.length > 0 ? `: ${quote.names.slice(0, 8).join(', ')}${(quote.recipients ?? 0) > 8 ? ', ...' : ''}` : ''}</p>
          {quote.ineligible && Object.keys(quote.ineligible).length > 0 && (
            <p className="text-sm text-amber-700">{tx('notIncluded')} {Object.entries(quote.ineligible).map(([k, v]) => `${v} ${REASONS[k] ?? k}`).join(', ')}.</p>
          )}
          <pre className="whitespace-pre-wrap rounded bg-surface-50 p-3 text-sm">{quote.preview}</pre>
          <table className="text-sm w-full max-w-sm">
            <tbody>
              <tr><td className="py-0.5">{tx('networkCost')}</td><td className="text-right">{naira(quote.providerNgn)}</td></tr>
              <tr><td className="py-0.5">{tx('eduxellenceServiceFee')}</td><td className="text-right">{naira(quote.serviceFeeNgn)}</td></tr>
              <tr><td className="py-0.5">{tx('tax')}</td><td className="text-right">{naira(quote.taxNgn)}</td></tr>
              <tr><td className="py-0.5">{tx('roundingUpToWholeNaira')}</td><td className="text-right">{naira(quote.roundingNgn)}</td></tr>
              <tr className="border-t border-surface-200 font-semibold"><td className="py-1">{tx('totalToDeduct')}</td><td className="text-right">{naira(quote.totalNgn)}</td></tr>
              <tr><td className="py-0.5 text-ink-muted">{tx('yourTextWallet')}</td><td className="text-right text-ink-muted">{naira(quote.balanceNgn)}</td></tr>
            </tbody>
          </table>
          {!quote.sufficient && <p className="text-sm text-red-600">{tx('yourWalletDoesNotHave')}</p>}
          {quote.routeReady === false && <p className="text-sm text-red-600">{tx('textingNigerianNumbersIsNot')}</p>}
          <div className="flex items-center gap-3">
            <button type="button" className="btn-primary btn" disabled={pending || !quote.sufficient || !quote.recipients || quote.routeReady === false} onClick={confirmSend}>{pending ? tx('sending') : `Confirm and send (${naira(quote.totalNgn)} will be deducted)`}</button>
            <button type="button" className="btn-secondary btn" disabled={pending} onClick={() => setQuote(null)}>{tx('cancel')}</button>
          </div>
        </div>
      )}

      {result && (
        <p className={`text-sm ${result.ok ? 'text-green-700' : 'text-red-600'}`}>
          {result.ok
            ? `Queued ${result.queued} message(s). Charged ${naira(result.chargedNgn)}. Wallet balance ${naira(result.newBalanceNgn ?? 0)}.${Object.keys(result.failures ?? {}).length ? ` Not sent: ${Object.entries(result.failures ?? {}).map(([k, v]) => `${v} ${k}`).join(', ')}.` : ''} Delivery results appear in the report below.`
            : result.error}
        </p>
      )}
    </div>
  )
}