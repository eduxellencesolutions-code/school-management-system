'use client'

import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import toast from 'react-hot-toast'
import { User, Upload, Send, ArrowLeft } from 'lucide-react'
import Link from 'next/link'

interface Props {
  classes: { id: string; name: string }[]
  subjects: { id: string; name: string; group_id: string; group?: { name: string } | null }[]
  orgId: string
  roleOptions?: { value: string; label: string }[]
}

type Created = { id: string; name: string; staffNumber: string; role: string; code: string; expiresAt: string }
type Delivery = { name: string; channel: string; ok: boolean; note: string }

export default function TeacherForm({ classes, subjects, orgId, roleOptions }: Props) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [uploadingSig, setUploadingSig] = useState(false)
  const [sigPreview, setSigPreview] = useState<string | null>(null)
  const [sigPath, setSigPath] = useState<string | null>(null)
  const [sendEmail, setSendEmail] = useState(true)
  const [sendSms, setSendSms] = useState(false)
  const [result, setResult] = useState<{ created: Created; delivery: Delivery[] } | null>(null)
  const resultRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => { if (result) resultRef.current?.scrollIntoView({ block: 'start' }) }, [result])

  const defaultRoleOptions = [
    { value: 'teacher', label: 'Teacher' },
    { value: 'class_teacher', label: 'Class Teacher' },
    { value: 'principal', label: 'Principal / Head Teacher' },
  ]
  const roles = roleOptions || defaultRoleOptions

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'teacher' as string,
    selectedClasses: [] as string[],
    selectedSubjects: [] as string[],
    isClassTeacher: false,
    classTeacherOf: '',
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }))
  }

  const handleClassToggle = (classId: string) => {
    setFormData(prev => ({
      ...prev,
      selectedClasses: prev.selectedClasses.includes(classId)
        ? prev.selectedClasses.filter(id => id !== classId)
        : [...prev.selectedClasses, classId],
    }))
  }

  const handleSubjectToggle = (subjectId: string) => {
    setFormData(prev => ({
      ...prev,
      selectedSubjects: prev.selectedSubjects.includes(subjectId)
        ? prev.selectedSubjects.filter(id => id !== subjectId)
        : [...prev.selectedSubjects, subjectId],
    }))
  }

  // Store the storage path, not a public URL. The preview uses a short-lived signed URL.
  const handleSignatureUpload = async (file: File) => {
    setUploadingSig(true)
    try {
      const ext = file.name.split('.').pop()
      const path = `${orgId}/teacher_${Date.now()}.${ext}`
      const { error } = await supabase.storage.from('signatures').upload(path, file, { upsert: true })
      if (error) throw error
      setSigPath(path)
      const { data: signed } = await supabase.storage.from('signatures').createSignedUrl(path, 3600)
      setSigPreview(signed?.signedUrl ?? null)
      toast.success('Signature uploaded')
    } catch {
      toast.error('Failed to upload signature')
    } finally {
      setUploadingSig(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim()) { toast.error('Name is required'); return }
    if (!formData.email.trim() && !formData.phone.trim()) {
      toast.error('Add an email address or a phone number so the invitation can be delivered')
      return
    }

    setLoading(true)
    try {
      const role = formData.role === 'class_teacher' ? 'teacher' : formData.role
      const isPrincipal = role === 'principal'
      const classTeacher = !isPrincipal && (formData.isClassTeacher || formData.role === 'class_teacher')
      const subjectGroupMap: Record<string, string> = {}
      subjects.forEach(s => { subjectGroupMap[s.id] = s.group_id })

      const res = await fetch('/api/admin/staff-invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          records: [{
            name: formData.name.trim(),
            email: formData.email.trim(),
            phone: formData.phone.trim(),
            role,
            autoStaffNumber: true,
            signatureUrl: sigPath ?? undefined,
            assignments: isPrincipal ? undefined : {
              classTeacherOf: classTeacher ? formData.classTeacherOf || undefined : undefined,
              subjectIds: formData.selectedSubjects,
              subjectGroupMap,
            },
          }],
          expiresInDays: 7,
          send: { email: sendEmail && !!formData.email.trim(), sms: sendSms && !!formData.phone.trim() },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error(data.error ?? 'Could not create the invitation'); return }
      if (!data.created?.length) {
        const problem = data.rejected?.[0] ?? data.duplicates?.[0]
        toast.error(problem?.reason ?? 'Could not create the invitation')
        return
      }
      setResult({ created: data.created[0], delivery: data.delivery ?? [] })
    } catch (err) {
      console.error('Error inviting staff:', err)
      toast.error('Failed to create the invitation')
    } finally {
      setLoading(false)
    }
  }

  const availableSubjects = formData.selectedClasses.length > 0
    ? subjects.filter(s => formData.selectedClasses.includes(s.group_id))
    : subjects

  const getRoleHelpText = (role: string) => {
    switch (role) {
      case 'principal':
        return 'Principal will receive report approval notifications and can approve reports. Principals must set up an authenticator app at first sign-in.'
      case 'class_teacher':
        return 'Class Teacher can generate and submit reports for assigned classes'
      default:
        return 'Teacher can enter scores for assigned subjects'
    }
  }

  if (result) {
    const exp = new Date(result.created.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    return (
      <div ref={resultRef} className="card p-6 flex flex-col gap-4 max-w-2xl scroll-mt-4" data-testid="teacher-invite-result">
        <h2 className="font-semibold text-ink">Invitation created for {result.created.name}</h2>
        <p className="text-sm text-ink-muted">
          They activate at /staff/activate with the Staff ID and code below, then choose their own password.
          Their classes and subjects are applied automatically when they activate.
        </p>
        <div className="rounded border border-surface-200 p-4 text-sm">
          <p>Staff ID: <b data-testid="invite-staff-id">{result.created.staffNumber}</b></p>
          <p className="mt-1">Code: <b className="font-mono text-lg tracking-widest" data-testid="invite-code">{result.created.code}</b></p>
          <p className="mt-1 text-ink-faint">Valid until {exp}. This code is shown only once.</p>
        </div>
        {result.delivery.length > 0 && (
          <ul className="list-disc pl-5 text-sm" data-testid="invite-delivery">
            {result.delivery.map((d, i) => (
              <li key={i}>{d.channel === 'sms' ? 'SMS' : 'Email'}: {d.ok ? d.note : `Not sent. ${d.note}`}</li>
            ))}
          </ul>
        )}
        <div className="flex gap-3">
          <Link href="/settings/teachers" className="btn-primary btn">Done</Link>
          <Link href="/settings/staff-invitations" className="btn-secondary btn">Track invitations</Link>
          <button type="button" className="btn-secondary btn" onClick={() => window.location.reload()}>Add another</button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 max-w-2xl">
      <div className="card p-6 flex flex-col gap-4">
        <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
          <User size={15} className="text-brand-500" /> Staff Information
        </h2>

        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-ink mb-1">Full name *</label>
            <input name="name" type="text" value={formData.name} onChange={handleChange}
              className="input" placeholder="e.g. Amara Okafor" required />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">Email address</label>
            <input name="email" type="email" value={formData.email} onChange={handleChange}
              className="input" placeholder="teacher@school.com" />
            <p className="text-xs text-ink-faint mt-1">The invitation is sent here, and they sign in with it</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">Phone</label>
            <input name="phone" type="tel" value={formData.phone} onChange={handleChange}
              className="input" placeholder="+2348012345678" />
          </div>

          <div className="col-span-2">
            <label className="block text-xs font-medium text-ink mb-1">Role *</label>
            <select name="role" value={formData.role} onChange={handleChange} className="input">
              {roles.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <p className="text-xs text-ink-muted mt-1">{getRoleHelpText(formData.role)}</p>
          </div>

          <div className="col-span-2 flex flex-col gap-2">
            <p className="text-xs font-medium text-ink">How should we deliver the invitation?</p>
            <label className="flex items-center gap-2 text-sm">
              <input data-testid="email-toggle" type="checkbox" checked={sendEmail} onChange={e => setSendEmail(e.target.checked)} />
              Email the Staff ID and code
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input data-testid="sms-toggle" type="checkbox" checked={sendSms} onChange={e => setSendSms(e.target.checked)} />
              Also text it by SMS (charged to your communication wallet)
            </label>
            <p className="text-xs text-ink-faint">No password is set by you. The staff member chooses their own when they activate.</p>
          </div>
        </div>
      </div>

      <div className="card p-6 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
          <Upload size={15} className="text-brand-500" /> Signature <span className="text-ink-faint font-normal text-xs">(optional)</span>
        </h2>
        <div className="flex items-center gap-4">
          <div className="w-32 h-20 rounded border border-surface-200 flex items-center justify-center overflow-hidden bg-surface-50">
            {sigPreview
              ? <img src={sigPreview} alt="Signature" className="w-full h-full object-contain" />
              : <span className="text-xs text-ink-faint">No signature</span>}
          </div>
          <div>
            <label className="btn-secondary btn-sm btn cursor-pointer">
              {uploadingSig ? 'Uploading...' : 'Upload signature'}
              <input type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handleSignatureUpload(f) }}
                disabled={uploadingSig} />
            </label>
            <p className="text-xs text-ink-muted mt-1">PNG or JPG, transparent background preferred</p>
          </div>
        </div>
      </div>

      <div className="card p-6 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Class Assignment</h2>

        {formData.role !== 'principal' && (
          <>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="isClassTeacher" checked={formData.isClassTeacher}
                onChange={handleChange} className="w-4 h-4 rounded border-surface-300 text-brand-500" />
              <span className="text-sm text-ink">Assign as Class Teacher</span>
            </label>

            {(formData.isClassTeacher || formData.role === 'class_teacher') && (
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Class teacher of</label>
                <select name="classTeacherOf" value={formData.classTeacherOf} onChange={handleChange} className="input max-w-xs">
                  <option value="">Select class...</option>
                  {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
          </>
        )}

        {formData.role === 'principal' && (
          <p className="text-xs text-ink-muted">Principals do not have class or subject assignments. They approve reports submitted by class teachers.</p>
        )}

        <div>
          <label className="block text-xs font-medium text-ink mb-2">Classes this teacher has access to</label>
          <div className="flex flex-wrap gap-2">
            {classes.map(c => (
              <label key={c.id} style={{ position: 'relative' }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs cursor-pointer transition-colors
                ${formData.selectedClasses.includes(c.id)
                  ? 'border-brand-500 bg-brand-50 text-brand-700'
                  : 'border-surface-200 text-ink-muted hover:border-brand-300'}`}>
                <input type="checkbox" className="sr-only"
                  checked={formData.selectedClasses.includes(c.id)}
                  onChange={() => handleClassToggle(c.id)} />
                {c.name}
              </label>
            ))}
            {classes.length === 0 && <p className="text-xs text-ink-faint">No classes yet. Create a class first</p>}
          </div>
        </div>
      </div>

      <div className="card p-6 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Subject Assignment</h2>
        {formData.role !== 'principal' ? (
          <>
            <p className="text-xs text-ink-muted">
              {formData.selectedClasses.length > 0
                ? 'Showing subjects from selected classes'
                : 'Select classes above to filter subjects, or assign from all subjects'}
            </p>
            <div className="flex flex-wrap gap-2">
              {availableSubjects.map(s => (
                <label key={s.id} style={{ position: 'relative' }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs cursor-pointer transition-colors
                  ${formData.selectedSubjects.includes(s.id)
                    ? 'border-green-500 bg-green-50 text-green-700'
                    : 'border-surface-200 text-ink-muted hover:border-green-300'}`}>
                  <input type="checkbox" className="sr-only"
                    checked={formData.selectedSubjects.includes(s.id)}
                    onChange={() => handleSubjectToggle(s.id)} />
                  {s.name}
                  {s.group?.name && <span className="text-ink-faint ml-1">({s.group.name})</span>}
                </label>
              ))}
              {availableSubjects.length === 0 && <p className="text-xs text-ink-faint">No subjects available</p>}
            </div>
          </>
        ) : (
          <p className="text-xs text-ink-muted">Principals do not have subject assignments. They approve reports submitted by class teachers.</p>
        )}
      </div>

      <div className="flex gap-3">
        <Link href="/settings/teachers" className="btn-secondary btn">
          <ArrowLeft size={14} /> Cancel
        </Link>
        <button type="submit" disabled={loading} className="btn-primary btn" data-testid="send-invitation">
          <Send size={14} /> {loading ? 'Creating invitation...' : 'Send invitation'}
        </button>
      </div>
    </form>
  )
}
