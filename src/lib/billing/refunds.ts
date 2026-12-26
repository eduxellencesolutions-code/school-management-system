import { createHash } from 'node:crypto'
import { getServiceClient } from '@/lib/auth/requestUser'

type Json = Record<string, unknown>

function hashOf(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 32)
}

export async function recordUnmatchedRefundEvent(provider: string, eventType: string, ref: string, payload: Json): Promise<void> {
  const admin: any = getServiceClient()
  const { error } = await admin.rpc('record_unmatched_refund_event', {
    p_provider: provider, p_event_type: eventType, p_ref: ref && ref.length > 0 ? `${eventType}:${ref}` : `${eventType}:${hashOf(payload)}`, p_payload: payload,
  })
  if (error) throw new Error(`record_unmatched_refund_event failed: ${error.message}`)
}

// Paystack: refund.pending, refund.processing, refund.processed, refund.failed. Disputes go to the review queue.
export async function handlePaystackRefundEvent(event: { event: string; data: Json }): Promise<void> {
  const d = event.data ?? {}
  if (event.event.startsWith('charge.dispute.')) {
    const tx = (d.transaction ?? {}) as Json
    const paymentRef = String(tx.reference ?? d.transaction_reference ?? '')
    const disputeRef = String(d.id ?? '')
    const resolution = String(d.resolution ?? '')
    let state: 'open' | 'won' | 'lost' | null = null
    if (event.event === 'charge.dispute.create' || event.event === 'charge.dispute.remind') state = 'open'
    else if (event.event === 'charge.dispute.resolve') {
      if (['merchant-accepted', 'accepted', 'auto-accepted'].includes(resolution)) state = 'lost'
      else if (resolution === 'declined' && String(tx.status ?? '') === 'success') state = 'won'
    }
    if (!paymentRef || !disputeRef || !state) {
      // Anything unclear keeps the commission on hold and goes to the review list.
      await recordUnmatchedRefundEvent('paystack', event.event, disputeRef, event as unknown as Json)
      return
    }
    const disputed = Number(d.refund_amount) / 100
    const admin: any = getServiceClient()
    const { error } = await admin.rpc('record_payment_dispute', {
      p_provider: 'paystack', p_payment_ref: paymentRef, p_dispute_ref: disputeRef, p_state: state,
      p_amount: Number.isFinite(disputed) && disputed > 0 ? disputed : null, p_currency: String(d.currency ?? '').toUpperCase() || null,
      p_reason: String(d.category ?? 'chargeback'), p_resolution: resolution || null, p_payload: event as unknown as Json,
    })
    if (error) throw new Error(`record_payment_dispute failed: ${error.message}`)
    return
  }
  const paymentRef = String(d.transaction_reference ?? '')
  const refundRef = String(d.refund_reference ?? '')
  const amount = Number(d.amount) / 100
  if (!paymentRef || !refundRef || !Number.isFinite(amount)) {
    await recordUnmatchedRefundEvent('paystack', event.event, refundRef, event as unknown as Json)
    return
  }
  const status = event.event === 'refund.processed' ? 'processed' : event.event === 'refund.failed' ? 'failed' : 'pending'
  const admin: any = getServiceClient()
  const { error } = await admin.rpc('record_payment_refund', {
    p_provider: 'paystack', p_payment_ref: paymentRef, p_refund_ref: refundRef, p_amount: amount,
    p_currency: String(d.currency ?? '').toUpperCase(), p_status: status, p_kind: 'refund', p_reason: null,
    p_payload: event as unknown as Json, p_cumulative: false,
  })
  if (error) throw new Error(`record_payment_refund failed: ${error.message}`)
}

// Polar: order.refunded carries the running refunded total for the order, in cents.
export async function handlePolarOrderRefunded(order: { id: string; refunded_amount?: unknown; currency?: unknown }): Promise<void> {
  const cents = Number(order.refunded_amount)
  if (!Number.isFinite(cents) || cents <= 0) return
  const admin: any = getServiceClient()
  const { error } = await admin.rpc('record_payment_refund', {
    p_provider: 'polar', p_payment_ref: order.id, p_refund_ref: `${order.id}:cum:${cents}`, p_amount: cents / 100,
    p_currency: String(order.currency ?? '').toUpperCase(), p_status: 'processed', p_kind: 'refund', p_reason: 'order refunded',
    p_payload: order as unknown as Json, p_cumulative: true,
  })
  if (error) throw new Error(`record_payment_refund failed: ${error.message}`)
}