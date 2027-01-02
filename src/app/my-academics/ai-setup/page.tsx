import { requirePersonal } from '@/lib/personal/ctx'
import PersonalAiSetup from '@/components/ai-setup/PersonalAiSetup'

export const dynamic = 'force-dynamic'

export default async function Page() {
  await requirePersonal('student')
  return <PersonalAiSetup flow="student" />
}