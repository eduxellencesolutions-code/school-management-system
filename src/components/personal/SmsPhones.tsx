'use client'

import { useState, useTransition } from 'react'
import { savePhones } from '@/app/solo-lecturer/sms/actions'
import { useTranslations as useTx } from 'next-intl'

export default function SmsPhones() {
  const tx = useTx('auto.componentsPersonalSmsPhones')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-ink-muted">{tx('addOneStudentPerLine')}</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder={'ECO/2021/001, 08012345678\nECO/2021/002, +2348098765432'} className="w-full rounded border border-surface-200 px-3 py-2 text-sm font-mono" />
      <div className="flex items-center gap-3">
        <button type="button" className="btn-secondary btn" disabled={pending} onClick={() => start(async () => {
          const r = await savePhones(text)
          setMsg(r.ok ? `Saved ${r.updated}. ${r.notFound ? `${r.notFound} matric number(s) not found. ` : ''}${r.invalid ? `${r.invalid} invalid number(s).` : ''}` : (r.error ?? tx('couldNotSave')))
          if (r.ok) setText('')
        })}>{pending ? tx('saving') : tx('saveNumbers')}</button>
        {msg && <span className="text-sm text-ink-muted">{msg}</span>}
      </div>
    </div>
  )
}