'use client'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

function money(n: number, cur: string) {
  return new Intl.NumberFormat(cur === 'USD' ? 'en-US' : 'en-NG', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'NGN' ? 0 : 2 }).format(n)
}

export default function SoloSeatPanel({ periodKey = null }: { periodKey?: string | null }) {
  const tx = useTx('auto.componentsBillingSoloSeatPanel')
  const supabase = createClient() as unknown as Rpc
  const [st, setSt] = useState<any>(null)
  const [prev, setPrev] = useState<any>(null)
  const [provider, setProvider] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data: s } = await supabase.rpc('solo_generation_status', { p_term: periodKey })
    setSt(s ?? null)
    if (s && Number(s.seats_needed) > 0 && s.period) {
      const { data: p } = await supabase.rpc('seat_price_preview', { p_period: s.period, p_seats: null })
      setPrev(p ?? null)
      setProvider(cur => cur || p?.billing?.gateways?.[0] || '')
    } else {
      setPrev(null)
    }
  }, [periodKey])
  useEffect(() => { load() }, [load])

  async function pay() {
    if (!st?.period || !prev) return
    setBusy(true)
    const res = await fetch('/api/billing/seats/initiate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, periodKey: st.period, expectedAmount: Number(prev.amount) }),
    })
    const data = await res.json()
    setBusy(false)
    if (res.status === 409) { toast.error(data.error); load(); return }
    if (data.paymentLink) window.location.href = data.paymentLink
    else toast.error(data.error ?? tx('couldNotStartThePayment'))
  }

  if (!st || Number(st.seats_needed) <= 0) return null
  const missing = Math.max(Number(st.seats_needed) - Number(st.seats_owned), 0)
  const gateways: string[] = prev?.billing?.gateways ?? []
  return (
    <div className="card p-5 flex flex-col gap-3 text-sm">
      <h2 className="font-semibold text-ink">{tx('extraStudentSeats')}</h2>
      <p>
        {tx('youHave')} {st.active} {tx('activeStudentsYourPlanCovers')} {st.cap} {tx('perTerm')}
        {Number(st.seats_owned) > 0 ? ', and you have bought ' + st.seats_owned + ' extra seat(s) for this term' : ''}.{' '}
        {missing > 0 ? 'You need ' + missing + ' more seat(s) to generate results for this term.' : tx('youAreFullyCoveredFor')}
      </p>
      {!st.paid && <p className="text-amber-700">{tx('payForTheTermFirst')}</p>}
      {prev?.billing && !prev.billing.ready && <p className="text-ink-muted">{prev.billing.message}</p>}
      {prev && prev.billing?.ready && !prev.available && prev.message && missing > 0 && <p className="text-ink-muted">{prev.message}</p>}
      {prev?.available && (
        <>
          <p>
            {prev.seats_billed} {tx('seatS')} <b>{money(Number(prev.amount), prev.currency)}</b>
            {Number(prev.seats_billed) > missing ? ' (minimum purchase is ' + prev.min_seats + ' seats; unused seats stay available for later this term)' : ''}
          </p>
          <div className="flex gap-4">
            {gateways.map(g => (
              <label key={g} className="flex gap-2 capitalize">
                <input type="radio" name="seat-gw" checked={provider === g} onChange={() => setProvider(g)} /> {g}
              </label>
            ))}
          </div>
          <button onClick={pay} disabled={busy || !provider} className="btn-primary btn w-fit disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : 'Pay ' + money(Number(prev.amount), prev.currency)}
          </button>
        </>
      )}
    </div>
  )
}
