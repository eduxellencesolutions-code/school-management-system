import Link from 'next/link'
import AlumniDirectory from '@/components/alumni/AlumniDirectory'

export default function SoloAlumniPage() {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink">Back to Academic Records Archive</Link>
      <AlumniDirectory mode="solo" />
    </div>
  )
}