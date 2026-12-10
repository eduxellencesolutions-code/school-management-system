'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { HelpCircle } from 'lucide-react'

interface Props {
  text: string
}

export default function NeedHelp({ text }: Props) {
  const t = useTranslations('comp')
  const [open, setOpen] = useState(false)

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
      >
        <HelpCircle size={13} />
        {t('needHelp')}
      </button>

      {open && (
        <div className="absolute z-10 top-full left-0 mt-1 w-64 rounded-md border border-gray-200 bg-white p-3 shadow-lg text-left">
          <p className="text-xs text-gray-600">{text}</p>
          <Link href="/setup-guide" className="text-xs font-medium text-blue-600 hover:text-blue-700 mt-2 inline-block">
            {t('openGuide')}
          </Link>
        </div>
      )}
    </div>
  )
}