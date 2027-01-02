'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import SheetFill from '@/components/personal/SheetFill'
import TemplateLink from '@/components/personal/TemplateLink'
import { importCatalogueAction, importCoursesAction } from '@/app/my-academics/catalogue-actions'
import type { ImportResult } from '@/lib/personal/importTypes'
import { useTranslations as useTx } from 'next-intl'

export default function ImportPanel({ kind, termId, placeholder }: { kind: 'catalogue' | 'courses'; termId?: string; placeholder: string }) {
  const tx = useTx('auto.componentsPersonalImportPanel')
  const router = useRouter()
  const [text, setText] = useState('')
  const [res, setRes] = useState<ImportResult | null>(null)
  const [pending, start] = useTransition()

  function run(commit: boolean) {
    start(async () => {
      const r = kind === 'catalogue' ? await importCatalogueAction({ text, commit }) : await importCoursesAction({ termId: termId ?? '', text, commit })
      setRes(r)
      if (r.ok && r.committed) { setText(''); router.refresh() }
    })
  }

  return (
    <form className="flex flex-col gap-2" onSubmit={e => e.preventDefault()}>
      <TemplateLink fileName={`${kind}_template.csv`} headers={placeholder.split(/\r?\n/)[0].split(',').map(h => h.trim()).filter(Boolean)} />
      <SheetFill />
      <textarea name="text" rows={5} value={text} onChange={e => { setText(e.target.value); setRes(null) }} placeholder={placeholder} className="input font-mono text-xs" />
      <div className="flex gap-2">
        <button type="button" disabled={pending || !text.trim()} onClick={() => run(false)} className="btn-secondary btn-sm btn">{tx('preview')}</button>
        <button type="button" disabled={pending || !text.trim()} onClick={() => run(true)} className="btn-primary btn-sm btn">{tx('import')}</button>
        {pending && <span className="text-xs text-ink-faint self-center">{tx('working')}</span>}
      </div>
      {res && (
        <div className={`text-xs ${res.ok ? 'text-ink' : 'text-red-600'}`}>
          <p>{res.message}</p>
          {res.problems.length > 0 && <ul className="mt-1 list-disc list-inside text-amber-800">{res.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </div>
      )}
    </form>
  )
}