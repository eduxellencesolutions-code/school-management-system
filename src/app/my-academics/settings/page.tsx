import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import ProfileForm from '@/components/personal/ProfileForm'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsSettingsPage')
  const sp = await searchParams
  const { profile } = await requirePersonal('student')
  const ok = pickParam(sp, 'ok')
  const err = pickParam(sp, 'err')
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <div><h1 className="page-title">{tx('profileAndSettings')}</h1></div>
      {err ? <p className="text-sm text-red-600">{err}</p> : ok ? <p className="text-sm text-green-700">{ok}</p> : null}
      <ProfileForm kind="student" profile={profile} back="/my-academics/settings" />
    </div>
  )
}