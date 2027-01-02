import Link from 'next/link'
import AlumniDirectory from '@/components/alumni/AlumniDirectory'
import { useTranslations as useTx } from 'next-intl'

export default function SoloAlumniPage() {
  const tx = useTx('auto.dashboardArchiveAlumniPage')
  return (
    <div className="flex flex-col gap-4">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink">{tx('backToAcademicRecordsArchive')}</Link>
      <AlumniDirectory mode="solo" />
    </div>
  )
}