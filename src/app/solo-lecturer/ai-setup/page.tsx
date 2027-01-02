import { requirePersonal } from '@/lib/personal/ctx'
import PersonalAiSetup from '@/components/ai-setup/PersonalAiSetup'

export const dynamic = 'force-dynamic'

export default async function Page() {
  await requirePersonal('solo_lecturer')
  return <PersonalAiSetup flow="solo_lecturer" />
}