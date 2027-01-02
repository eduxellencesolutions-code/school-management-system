// FILE: src/app/(dashboard)/faculties/new/page.tsx
'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createFaculty } from '../actions'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

const schema = z.object({
  name: z.string().min(2, 'Faculty name is required'),
  code: z.string().optional(),
  description: z.string().optional(),
})
type FormData = z.infer<typeof schema>

export default function NewFacultyPage() {
  const tx = useTx('auto.dashboardFacultiesNewPage')
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) })

  async function onValidSubmit(data: FormData) {
    setIsSubmitting(true)
    const fd = new FormData()
    fd.set('name', data.name)
    if (data.code) fd.set('code', data.code)
    if (data.description) fd.set('description', data.description)
    await createFaculty(fd)
  }

  return (
    <div className="max-w-lg">
      <div className="flex items-center gap-2 mb-6">
        <Link href="/faculties" className="text-sm text-ink-muted hover:text-ink">{tx('faculties')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-sm text-ink font-medium">{tx('newFaculty')}</span>
      </div>
      <h1 className="page-title mb-6">{tx('addAFaculty')}</h1>

      {error && <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4"><p className="text-sm text-red-700">{decodeURIComponent(error)}</p></div>}

      <form onSubmit={handleSubmit(onValidSubmit)} className="card p-6 flex flex-col gap-4">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('facultyName')} <span className="text-red-500">*</span></label>
          <input type="text" placeholder="e.g. Faculty of Agriculture" className="input" {...register('name')} />
          {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('codeOptional')}</label>
          <input type="text" placeholder="e.g. AGR" className="input" {...register('code')} />
        </div>
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('descriptionOptional')}</label>
          <textarea className="input" rows={2} {...register('description')} />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="submit" className="btn-primary btn flex-1" disabled={isSubmitting}>{isSubmitting ? tx('creating') : tx('createFaculty')}</button>
          <Link href="/faculties" className="btn-secondary btn">{tx('cancel')}</Link>
        </div>
      </form>
    </div>
  )
}