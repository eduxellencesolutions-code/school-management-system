'use client'

import { useState, useEffect } from 'react'
import { Loader2, Plus, CreditCard, Ban } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

interface ClassOption { id: string; name: string }
interface Learner { id: string; first_name: string; last_name: string }
interface Charge { id: string; description: string; amount: number; created_at: string }
interface Adjustment { id: string; description: string; amount: number; reason: string | null; voided: boolean; created_at: string }
interface Payment { id: string; amount: number; method: string; reference: string | null; status: string; paid_date: string; voided: boolean }
interface Balance { totalCharged: number; totalAdjusted: number; totalPaid: number; outstanding: number }

export default function FeeLedgerManager({ classes, termId }: { classes: ClassOption[]; termId: string | null }) {
  const tx = useTx('auto.componentsFeesFeeLedgerManager')
  const supabase = createClient()
  const [groupId, setGroupId] = useState(classes[0]?.id ?? '')
  const [learners, setLearners] = useState<Learner[]>([])
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [charges, setCharges] = useState<Charge[]>([])
  const [adjustments, setAdjustments] = useState<Adjustment[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [balance, setBalance] = useState<Balance | null>(null)

  const [chargeDesc, setChargeDesc] = useState('')
  const [chargeAmount, setChargeAmount] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [paymentRef, setPaymentRef] = useState('')

  const [loadingLearners, setLoadingLearners] = useState(false)
  const [loadingLedger, setLoadingLedger] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!groupId) return
    setLoadingLearners(true)
    setSelectedLearnerId(null)
    supabase.from('learners').select('id, first_name, last_name').eq('group_id', groupId).eq('is_active', true).order('last_name')
      .then(({ data }) => { setLearners(data ?? []); setLoadingLearners(false) })
  }, [groupId])

  async function selectLearner(learnerId: string) {
    setSelectedLearnerId(learnerId)
    if (!termId) return
    setLoadingLedger(true)
    setError(null)

    const res = await fetch(`/api/admin/fees/account?learnerId=${learnerId}&termId=${termId}`)
    const data = await res.json()
    if (data.error) {
      setError(data.error)
    } else {
      setAccountId(data.accountId)
      setCharges(data.charges)
      setAdjustments(data.adjustments)
      setPayments(data.payments)
      setBalance(data.balance)
    }
    setLoadingLedger(false)
  }

  async function refreshLedger() {
    if (selectedLearnerId) await selectLearner(selectedLearnerId)
  }

  async function addCharge() {
    if (!accountId || !chargeDesc || !chargeAmount) return
    setSaving(true)
    setError(null)
    const res = await fetch('/api/admin/fees/charge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, description: chargeDesc, amount: Number(chargeAmount) }),
    })
    const data = await res.json()
    if (data.success) {
      setChargeDesc(''); setChargeAmount('')
      await refreshLedger()
    } else {
      setError(data.error ?? tx('failedToAddCharge'))
    }
    setSaving(false)
  }

  async function addPayment() {
    if (!accountId || !paymentAmount) return
    setSaving(true)
    setError(null)
    const res = await fetch('/api/admin/fees/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        amount: Number(paymentAmount),
        method: paymentMethod,
        reference: paymentRef || null,
        status: 'confirmed',
      }),
    })
    const data = await res.json()
    if (data.success) {
      setPaymentAmount(''); setPaymentRef('')
      await refreshLedger()
    } else {
      setError(data.error ?? tx('failedToRecordPayment'))
    }
    setSaving(false)
  }

  async function voidPayment(paymentId: string) {
    const reason = prompt('Reason for voiding this payment?')
    if (!reason) return
    const res = await fetch(`/api/admin/fees/payment/${paymentId}/void`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    })
    const data = await res.json()
    if (data.success) await refreshLedger()
    else setError(data.error ?? tx('failedToVoidPayment'))
  }

  if (!termId) {
    return <div className="card p-8 text-center text-sm text-ink-muted">{tx('noCurrentAcademicTermIs')}</div>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 flex items-center gap-4">
        <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className="border border-surface-200 rounded px-2 py-1.5 text-sm">
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {error && <div className="card p-4 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card">
          <div className="card-header"><h2 className="font-semibold text-sm text-ink">{tx('students')}</h2></div>
          {loadingLearners ? (
            <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> {tx('loading')}</div>
          ) : (
            <div className="divide-y divide-surface-100 max-h-[500px] overflow-y-auto">
              {learners.map((l) => (
                <button key={l.id} onClick={() => selectLearner(l.id)}
                  className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${selectedLearnerId === l.id ? 'bg-brand-50 text-brand-700 font-medium' : 'hover:bg-surface-50 text-ink'}`}>
                  {l.last_name} {l.first_name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 flex flex-col gap-4">
          {!selectedLearnerId ? (
            <div className="card p-8 text-center text-sm text-ink-muted">{tx('selectAStudentToView')}</div>
          ) : loadingLedger ? (
            <div className="card p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> {tx('loadingLedger')}</div>
          ) : (
            <>
              {balance && (
                <div className="card p-4 grid grid-cols-4 gap-2 text-center">
                  <div><p className="text-base font-bold text-ink font-mono">₦{balance.totalCharged.toLocaleString('en-NG')}</p><p className="text-[10px] text-ink-faint">{tx('charged')}</p></div>
                  <div><p className="text-base font-bold text-ink font-mono">₦{balance.totalAdjusted.toLocaleString('en-NG')}</p><p className="text-[10px] text-ink-faint">{tx('adjusted')}</p></div>
                  <div><p className="text-base font-bold text-green-600 font-mono">₦{balance.totalPaid.toLocaleString('en-NG')}</p><p className="text-[10px] text-ink-faint">{tx('paid')}</p></div>
                  <div><p className={`text-base font-bold font-mono ${balance.outstanding > 0 ? 'text-red-600' : 'text-green-600'}`}>₦{balance.outstanding.toLocaleString('en-NG')}</p><p className="text-[10px] text-ink-faint">{tx('outstanding')}</p></div>
                </div>
              )}

              <div className="card p-4 flex flex-col gap-2">
                <p className="text-xs font-semibold text-ink-muted">{tx('addCharge')}</p>
                <div className="flex gap-2">
                  <input type="text" placeholder={tx('descriptionEGTuition')} value={chargeDesc} onChange={(e) => setChargeDesc(e.target.value)}
                    className="flex-1 border border-surface-200 rounded px-2 py-1.5 text-sm" />
                  <input type="number" placeholder={tx('amount')} value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)}
                    className="w-32 border border-surface-200 rounded px-2 py-1.5 text-sm" />
                  <button onClick={addCharge} disabled={saving} className="btn-secondary btn-sm btn flex items-center gap-1"><Plus size={13} /> {tx('add')}</button>
                </div>
              </div>

              <div className="card p-4 flex flex-col gap-2">
                <p className="text-xs font-semibold text-ink-muted">{tx('recordPayment')}</p>
                <div className="flex gap-2 flex-wrap">
                  <input type="number" placeholder={tx('amount')} value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-28 border border-surface-200 rounded px-2 py-1.5 text-sm" />
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="border border-surface-200 rounded px-2 py-1.5 text-sm">
                    <option value="cash">{tx('cash')}</option>
                    <option value="bank_transfer">{tx('bankTransfer')}</option>
                    <option value="card">{tx('card')}</option>
                  </select>
                  <input type="text" placeholder={tx('referenceOptional')} value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)}
                    className="flex-1 border border-surface-200 rounded px-2 py-1.5 text-sm" />
                  <button onClick={addPayment} disabled={saving} className="btn-primary btn-sm btn flex items-center gap-1"><CreditCard size={13} /> {tx('record')}</button>
                </div>
              </div>

              <div className="card">
                <div className="card-header"><h2 className="font-semibold text-sm text-ink">{tx('paymentHistory')}</h2></div>
                <div className="divide-y divide-surface-100">
                  {payments.length === 0 ? (
                    <p className="p-4 text-sm text-ink-muted text-center">{tx('noPaymentsRecordedYet')}</p>
                  ) : payments.map((p) => (
                    <div key={p.id} className={`px-4 py-2.5 flex items-center justify-between ${p.voided ? 'opacity-50' : ''}`}>
                      <div>
                        <p className="text-sm text-ink">₦{p.amount.toLocaleString('en-NG')} · {p.method}</p>
                        <p className="text-xs text-ink-faint">{new Date(p.paid_date).toLocaleDateString('en-NG')} {p.reference && `· ${p.reference}`} {p.voided && '· VOIDED'}</p>
                      </div>
                      {!p.voided && (
                        <button onClick={() => voidPayment(p.id)} className="text-ink-faint hover:text-red-600" title={tx('voidPayment')}>
                          <Ban size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}