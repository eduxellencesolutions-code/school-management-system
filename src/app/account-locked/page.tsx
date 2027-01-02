import BlockedNotice from '@/components/account/BlockedNotice'
import { useTranslations as useTx } from 'next-intl'

export default function AccountLockedPage() {
  const tx = useTx('auto.accountLockedPage')
  return (
    <BlockedNotice
      title={tx('yourAccountIsLocked')}
      message="Access to this account has been turned off. Please contact your school administrator or Eduxellence support to have it restored."
    />
  )
}