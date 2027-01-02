'use client'
import { useTranslations } from 'next-intl'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import '../registration/registration.css'
import { useTranslations as useTx } from 'next-intl'

const sb = () => createClient() as any

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
async function rows(q: any): Promise<any[]> {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return data ?? []
}

type Msg = { kind: 'ok' | 'bad'; text: string } | null

export default function AdmissionsConsole() {
  const tx = useTx('auto.featuresAdmissionsAdmissionsConsole')
  const t = useTranslations('admissionsConsole')

  const [apps, setApps] = useState<any[]>([])
  const [intakes, setIntakes] = useState<any[]>([])
  const [programmes, setProgrammes] = useState<any[]>([])
  const [versions, setVersions] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [selected, setSelected] = useState<any | null>(null)
  const [offers, setOffers] = useState<any[]>([])
  const [conditions, setConditions] = useState<Record<string, any[]>>({})
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({ intake_id: '', first_name: '', last_name: '', email: '', date_of_birth: '', gender: '' })
  const [offer, setOffer] = useState({ programme_id: '', level: '100', expires: '', conds: [{ type: 'document', description: '', mandatory: true }] })

  const load = useCallback(async () => {
    try {
      const [a, i, p, v, s] = await Promise.all([
        rows(sb().from('admission_applications').select('*').order('created_at', { ascending: false }).limit(100)),
        rows(sb().from('admission_intakes').select('id, name, status')),
        rows(sb().from('programmes').select('id, name')),
        rows(sb().from('curriculum_versions').select('id, label, version_year, status').eq('status', 'approved')),
        rows(sb().from('tertiary_student_records')
          .select('id, learner_id, academic_status, matriculation_number, current_level, learners(first_name, last_name, admission_number)')
          .in('academic_status', ['pending_enrolment', 'active']).limit(100)),
      ])
      setApps(a); setIntakes(i); setProgrammes(p); setVersions(v); setStudents(s)
    } catch (e: any) { setMsg({ kind: 'bad', text: e.message }) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function run(okText: string, fn: () => Promise<any>) {
    setBusy(true); setMsg(null)
    try { const r = await fn(); setMsg({ kind: 'ok', text: okText + (r && typeof r === 'object' ? ' ' + JSON.stringify(r).slice(0, 240) : '') }); await load(); if (selected) await openApp(selected) }
    catch (e: any) { setMsg({ kind: 'bad', text: e.message }) }
    finally { setBusy(false) }
  }

  async function openApp(app: any) {
    setSelected(app)
    try {
      const o = await rows(sb().from('admission_offers').select('*').eq('application_id', app.id).order('created_at', { ascending: false }))
      setOffers(o)
      const map: Record<string, any[]> = {}
      for (const x of o) map[x.id] = await rows(sb().from('admission_offer_conditions').select('*').eq('offer_id', x.id))
      setConditions(map)
    } catch (e: any) { setMsg({ kind: 'bad', text: e.message }) }
  }

  async function createApplication() {
    await run('Application created.', async () => {
      const { data: u } = await sb().auth.getUser()
      const { data: me, error: e1 } = await sb().from('users').select('organization_id').eq('id', u.user?.id ?? '').single()
      if (e1) throw new Error(e1.message)
      const row: any = { organization_id: me.organization_id, intake_id: form.intake_id, first_name: form.first_name, last_name: form.last_name }
      if (form.email) row.email = form.email
      if (form.date_of_birth) row.date_of_birth = form.date_of_birth
      if (form.gender) row.gender = form.gender
      const { error } = await sb().from('admission_applications').insert(row)
      if (error) throw new Error(error.message)
      setForm({ intake_id: form.intake_id, first_name: '', last_name: '', email: '', date_of_birth: '', gender: '' })
    })
  }

  const label = (s: any) => String(s ?? '').replace(/_/g, ' ')

  return (
    <div className="reg">
      {msg && <div className={`reg-banner ${msg.kind === 'ok' ? 'ok' : 'bad'}`}>{msg.text}</div>}

      <h3>{t('newApplication')}</h3>
      <div className="reg-form">
        <select value={form.intake_id} onChange={(e) => setForm({ ...form, intake_id: e.target.value })}>
          <option value="">{t('intakeOption')}</option>
          {intakes.map((i) => <option key={i.id} value={i.id}>{i.name} {i.status ? `(${i.status})` : ''}</option>)}
        </select>
        <input placeholder={t('firstNamePh')} value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
        <input placeholder={t('lastNamePh')} value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
        <input placeholder={t('emailPh')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} />
        <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
          <option value="">{t('genderOption')}</option><option value="F">{t('female')}</option><option value="M">{t('male')}</option>
        </select>
        <button disabled={busy || !form.intake_id || !form.first_name || !form.last_name} onClick={createApplication}>{t('createApplication')}</button>
      </div>

      <h3>{t('applicationsTitle')}</h3>
      <table className="reg-table">
        <thead><tr><th>{t('colName')}</th><th>{t('colEmail')}</th><th>{t('colAdmissionNo')}</th><th>{t('colStatus')}</th><th></th></tr></thead>
        <tbody>
          {apps.map((a) => (
            <tr key={a.id}>
              <td>{a.first_name} {a.last_name}</td><td>{a.email}</td><td>{a.admission_number}</td><td>{label(a.status)}</td>
              <td><button onClick={() => openApp(a)}>{t('open')}</button></td>
            </tr>
          ))}
          {!apps.length && <tr><td colSpan={5}>{t('noApplications')}</td></tr>}
        </tbody>
      </table>

      {selected && (
        <section className="reg-amend">
          <h3>{selected.first_name} {selected.last_name} <small>({label(selected.status)})</small></h3>

          <h4>{t('offersTitle')}</h4>
          {offers.map((o) => (
            <div key={o.id} className="reg-banner">
              <strong>{tx('offer')} {label(o.status)}</strong>
              {o.level ? ` · level ${o.level}` : ''}{o.expires_at ? ` · expires ${new Date(o.expires_at).toLocaleDateString()}` : ''}
              <div className="reg-form">
                <button disabled={busy} onClick={() => run('Offer accepted.', () => rpc('respond_admission_offer', { p_offer_id: o.id, p_accept: true }))}>{t('recordAcceptance')}</button>
                <button disabled={busy} onClick={() => run('Offer declined.', () => rpc('respond_admission_offer', { p_offer_id: o.id, p_accept: false }))}>{t('recordDecline')}</button>
              </div>
              <table className="reg-table">
                <tbody>
                  {(conditions[o.id] ?? []).map((c) => (
                    <tr key={c.id}>
                      <td>{c.description ?? c.condition_type ?? c.type}</td>
                      <td>{(c.is_mandatory ?? c.mandatory) ? tx('mandatory') : tx('optional')}</td>
                      <td>{label(c.status)}</td>
                      <td>
                        <button disabled={busy} onClick={() => run('Condition verified.', () => rpc('set_offer_condition_status', { p_condition_id: c.id, p_status: 'verified', p_reason: null }))}>{t('verify')}</button>{' '}
                        <button disabled={busy} onClick={() => { const r = window.prompt(t('promptWaiveReason')); if (r) void run('Condition waived.', () => rpc('set_offer_condition_status', { p_condition_id: c.id, p_status: 'waived', p_reason: r })) }}>{t('waive')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {!offers.length && <p>{t('noOfferYet')}</p>}

          <h4>{t('issueAnOffer')}</h4>
          <div className="reg-form">
            <select value={offer.programme_id} onChange={(e) => setOffer({ ...offer, programme_id: e.target.value })}>
              <option value="">{t('programmeOption')}</option>{programmes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input placeholder={t('levelPh')} value={offer.level} onChange={(e) => setOffer({ ...offer, level: e.target.value })} style={{ width: 80 }} />
            <label>{t('expires')}<input type="date" value={offer.expires} onChange={(e) => setOffer({ ...offer, expires: e.target.value })} /></label>
          </div>
          {offer.conds.map((c, idx) => (
            <div className="reg-form" key={idx}>
              <input placeholder={t('condTypePh')} value={c.type} onChange={(e) => setOffer({ ...offer, conds: offer.conds.map((x, i) => i === idx ? { ...x, type: e.target.value } : x) })} />
              <input placeholder={t('condDescPh')} value={c.description} onChange={(e) => setOffer({ ...offer, conds: offer.conds.map((x, i) => i === idx ? { ...x, description: e.target.value } : x) })} />
              <label><input type="checkbox" checked={c.mandatory} onChange={(e) => setOffer({ ...offer, conds: offer.conds.map((x, i) => i === idx ? { ...x, mandatory: e.target.checked } : x) })} /> {t('mandatory')}</label>
            </div>
          ))}
          <div className="reg-form">
            <button onClick={() => setOffer({ ...offer, conds: [...offer.conds, { type: 'document', description: '', mandatory: true }] })}>{t('addCondition')}</button>
            <button disabled={busy || !offer.programme_id} onClick={() => run('Offer issued.', () => rpc('issue_admission_offer', {
              p_application_id: selected.id, p_programme_id: offer.programme_id, p_level: offer.level || null,
              p_expires_at: offer.expires ? new Date(offer.expires).toISOString() : null,
              p_conditions: offer.conds.filter((c) => c.description.trim()),
            }))}>{t('issueOfferBtn')}</button>
          </div>

          <div className="reg-form">
            <button disabled={busy} onClick={() => run('Application converted to a student.', () => rpc('convert_admission_to_student', { p_application_id: selected.id }))}>{t('convertToStudent')}</button>
            <button disabled={busy} onClick={() => { const r = window.prompt(t('promptRejectReason')); if (r) void run('Application rejected.', () => rpc('reject_admission_application', { p_application_id: selected.id, p_reason: r })) }}>{t('rejectApplication')}</button>
          </div>
        </section>
      )}

      <h3>{t('studentsSectionTitle')}</h3>
      <table className="reg-table">
        <thead><tr><th>{t('colStudent')}</th><th>{t('colAdmissionNo2')}</th><th>{t('colLevel')}</th><th>{t('colStatus2')}</th><th>{t('colMatricNo')}</th><th></th></tr></thead>
        <tbody>
          {students.map((s) => (
            <tr key={s.id}>
              <td>{s.learners?.first_name} {s.learners?.last_name}</td><td>{s.learners?.admission_number}</td><td>{s.current_level}</td>
              <td>{label(s.academic_status)}</td><td>{s.matriculation_number}</td>
              <td>
                {s.academic_status === 'pending_enrolment' && (
                  <button disabled={busy} onClick={() => run('Enrolment completed.', () => rpc('complete_student_enrolment', { p_student_record_id: s.id, p_issue_activation: true }))}>{t('completeEnrolment')}</button>
                )}{' '}
                {s.academic_status === 'active' && !s.matriculation_number && (
                  <button disabled={busy} onClick={() => run('Student matriculated.', () => rpc('matriculate_student', { p_student_record_id: s.id, p_existing_number: null, p_reason: null }))}>{t('matriculate')}</button>
                )}{' '}
                {s.academic_status === 'active' && (
                  <button disabled={busy} onClick={() => {
                    const names = versions.map((v, i) => `${i + 1}. ${v.label ?? v.version_year}`).join('\n')
                    const pick = window.prompt(t('promptMoveCurriculum', { names }))
                    const v = versions[Number(pick) - 1]
                    if (!v) return
                    const reason = window.prompt(t('promptReasonRequired'))
                    if (reason) void run('Curriculum version changed.', () => rpc('assign_student_curriculum', { p_student_record_id: s.id, p_override_version_id: v.id, p_reason: reason }))
                  }}>{t('changeCurriculum')}</button>
                )}
              </td>
            </tr>
          ))}
          {!students.length && <tr><td colSpan={6}>{t('noStudents')}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
