import Link from 'next/link'
import TranscriptTemplateList from '@/components/alumni/TranscriptTemplateList'

export const dynamic = 'force-dynamic'

export default function TranscriptTemplatesPage() {
  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h1 className="page-title">Transcript templates</h1>
        <p className="page-subtitle">Put your letterhead behind school transcripts. The results table runs across as many pages as needed.</p>
      </div>
      <TranscriptTemplateList />
      <Link href="/alumni/templates" className="text-sm text-ink-muted hover:text-ink">Certificate templates</Link>
    </div>
  )
}
