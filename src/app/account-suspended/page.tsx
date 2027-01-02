import BlockedNotice from '@/components/account/BlockedNotice'
import { useTranslations as useTx } from 'next-intl'

export default function AccountSuspendedPage() {
  const tx = useTx('auto.accountSuspendedPage')
  return (
    <BlockedNotice
      title={tx('thisSchoolAccountIsSuspended')}
      message="Access for this organisation has been paused. Please contact Eduxellence support or your account representative to restore it."
    />
  )
}