'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import toast from 'react-hot-toast'
import { Plus, Trash2, BookOpen } from 'lucide-react'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

interface Subject {
  id: string
  name: string
  code?: string
  template_id?: string
  instructor: { name: string } | null
}
interface Template { id: string; name: string }

interface Props {
  groupId: string
  subjects: Subject[]
  templates: Template[]
}

export default function SubjectManager({ groupId, subjects, templates }: Props) {
  const t = useTranslations('subjectMgr')
  const supabase = createClient()
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '')
  const [canManage, setCanManage] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return
      const { data: me } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
      const ok = !me?.organization_id || ['admin', 'school_admin', 'principal', 'proprietor'].includes(String(me.role))
      if (active) setCanManage(ok)
    })()
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function addSubject() {
    if (!name.trim()) { toast.error(t('nameRequired')); return }
    setLoading(true)

    const { user } = await getAuthenticatedUser(supabase)
    const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()

    const { error } = await supabase.from('subjects').insert({
      organization_id: profile?.organization_id ?? null,
      group_id: groupId,
      name: name.trim(),
      code: code.trim() || null,
      template_id: templateId || null,
      instructor_id: profile?.organization_id ? null : user!.id,
      is_active: true,
    })

    if (error) {
      toast.error(t('addFail'))
    } else {
      toast.success(t('added', { name }))
      setName('')
      setCode('')
      setAdding(false)
      router.refresh()
    }
    setLoading(false)
  }

  async function removeSubject(id: string, subjectName: string) {
    if (!confirm(t('removeConfirm', { name: subjectName }))) return

    const { error } = await supabase
      .from('subjects')
      .update({ is_active: false })
      .eq('id', id)

    if (error) {
      toast.error(t('removeFail'))
    } else {
      toast.success(t('removed', { name: subjectName }))
      router.refresh()
    }
  }

  const templatesLink = (chunks: React.ReactNode) => (
    <Link href="/settings?tab=templates" className="text-brand-500 hover:underline">{chunks}</Link>
  )

  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <h2 className="font-semibold text-sm text-ink">
          {t('heading')} <span className="text-ink-faint font-normal">({subjects.length})</span>
        </h2>
        {canManage && !adding && (
          <button onClick={() => setAdding(true)} className="btn-primary btn-sm btn">
            <Plus size={13} /> {t('addSubject')}
          </button>
        )}
      </div>

      {/* Add subject form */}
      {canManage && adding && (
        <div className="border-b border-surface-200 px-5 py-4 bg-brand-50">
          <p className="text-xs font-semibold text-brand-700 uppercase tracking-wider mb-3">{t('newSubject')}</p>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">{t('subjectName')}</label>
                <input
                  autoFocus
                  type="text"
                  placeholder={t('namePh')}
                  className="input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addSubject()}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">{t('code')}</label>
                <input
                  type="text"
                  placeholder={t('codePh')}
                  className="input font-mono"
                  value={code}
                  onChange={e => setCode(e.target.value)}
                />
              </div>
            </div>

            {templates.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-ink mb-1">{t('template')}</label>
                <select
                  className="input"
                  value={templateId}
                  onChange={e => setTemplateId(e.target.value)}
                >
                  <option value="">{t('noTemplate')}</option>
                  {templates.map(tp => (
                    <option key={tp.id} value={tp.id}>{tp.name}</option>
                  ))}
                </select>
                <p className="text-xs text-ink-muted mt-1">
                  {t.rich('templatesHelp', { a: templatesLink })}
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <button onClick={addSubject} disabled={loading} className="btn-primary btn-sm btn">
                {loading ? t('adding') : t('add')}
              </button>
              <button onClick={() => { setAdding(false); setName(''); setCode('') }} className="btn-secondary btn-sm btn">
                {t('cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subject list */}
      <div className="divide-y divide-surface-200">
        {subjects.length > 0 ? (
          subjects.map((s) => {
            const instructor = s.instructor as { name: string } | null
            return (
              <div key={s.id} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-50 transition-colors group">
                <div className="w-8 h-8 rounded bg-green-50 text-green-600 text-xs font-bold flex items-center justify-center shrink-0">
                  {s.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-ink">{s.name}</p>
                    {s.code && <span className="badge badge-gray font-mono text-[10px]">{s.code}</span>}
                    {s.template_id && <span className="badge badge-blue text-[10px]">{t('templateBadge')}</span>}
                  </div>
                  {instructor && (
                    <p className="text-xs text-ink-muted">{instructor.name}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Link
                    href={`/scores?class=${groupId}&subject=${s.id}`}
                    className="btn-secondary btn-sm btn text-xs"
                  >
                    {t('scores')}
                  </Link>
                  <button
                    onClick={() => removeSubject(s.id, s.name)}
                    style={canManage ? undefined : { display: 'none' }}
                    className="p-1.5 rounded text-ink-faint hover:text-red-500 hover:bg-red-50 transition-colors"
                    title={t('remove')}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })
        ) : (
          <div className="px-5 py-10 text-center">
            <BookOpen size={28} className="text-surface-200 mx-auto mb-2" />
            <p className="text-sm text-ink-muted mb-1">{t('noSubjects')}</p>
            <p className="text-xs text-ink-faint">{t('noSubjectsHelp')}</p>
          </div>
        )}
      </div>
    </div>
  )
}