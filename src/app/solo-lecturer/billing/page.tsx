import { requirePersonal } from '@/lib/personal/ctx'
import BillingPanel from '@/components/personal/BillingPanel'

export const dynamic = 'force-dynamic'

export default async function BillingPage() {
  const { c } = await requirePersonal('solo_lecturer')
  return <BillingPanel c={c} kind="solo_lecturer" />
}