'use client'

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from './api';
import { AmendmentPanel } from './AmendmentPanel';
import './registration.css';
import { useTranslations as useTx } from 'next-intl'

type Props = { learnerId: string; isStaff?: boolean };

function windowText(w: api.Options['registration_window'], exception: boolean) {
  const fmt = (v?: string) => (v ? new Date(v).toLocaleString() : '');
  if (exception) return { tone: 'ok', text: 'An approved amendment lets you register or change courses outside the normal window.' };
  switch (w.state) {
    case 'none': return { tone: 'ok', text: 'Registration is open.' };
    case 'open': return { tone: 'ok', text: `Registration is open until ${fmt(w.closes_at)}.` };
    case 'late': return { tone: 'warn', text: `Late registration is open until ${fmt(w.late_closes_at)}.` };
    case 'not_open': return { tone: 'warn', text: `Registration opens on ${fmt(w.opens_at)}.` };
    default: return { tone: 'bad', text: 'Registration is closed. Submit an amendment request below if you need to register or change a course.' };
  }
}

export function RegistrationPage({ learnerId, isStaff = false }: Props) {
  const tx = useTx('auto.featuresRegistrationRegistrationPage')
  const [opts, setOpts] = useState<api.Options | null>(null);
  const [status, setStatus] = useState<api.RegStatus | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [override, setOverride] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [result, setResult] = useState<api.RegisterResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      const [o, s] = await Promise.all([api.getRegistrationOptions(learnerId), api.getRegistrationStatus(learnerId)]);
      setOpts(o); setStatus(s);
      if (!o.error) {
        const pre = new Set<string>();
        o.compulsory_courses.forEach((c) => pre.add(c.id));
        o.elective_groups.forEach((g) => g.courses.forEach((c) => c.already_registered && pre.add(c.id)));
        setSelected(pre);
      }
    } catch (e: any) { setLoadError(e.message); }
  }, [learnerId]);
  useEffect(() => { void load(); }, [load]);

  const registered = useMemo(() => {
    const ids = new Set<string>();
    opts?.compulsory_courses?.forEach((c) => c.already_registered && ids.add(c.id));
    opts?.elective_groups?.forEach((g) => g.courses.forEach((c) => c.already_registered && ids.add(c.id)));
    return ids;
  }, [opts]);

  const allCourses = useMemo(() => [...(opts?.compulsory_courses ?? []), ...(opts?.elective_groups ?? []).flatMap((g) => g.courses)], [opts]);
  const units = allCourses.filter((c) => selected.has(c.id)).reduce((n, c) => n + Number(c.credit_unit || 0), 0);
  const maxUnits = opts?.credit_limits.max != null ? opts.credit_limits.max + (status?.extra_units ?? 0) : null;
  const minUnits = opts?.credit_limits.min ?? null;
  const newIds = [...selected].filter((id) => !registered.has(id));
  const win = opts ? windowText(opts.registration_window, !!status?.window_exception) : null;
  const windowClosed = !!opts && ['closed', 'not_open'].includes(opts.registration_window.state) && !status?.window_exception;

  function toggle(id: string) {
    setSelected((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  async function submit() {
    setBusy(true); setResult(null); setNotice(null);
    try {
      const r = await api.registerCourses(learnerId, newIds, isStaff ? override : undefined);
      setResult(r);
      if (r.success) { setNotice(`Registered ${r.registered_subject_ids?.length ?? 0} course(s). Total units: ${r.total_units}.`); await load(); }
    } catch (e: any) { setResult({ success: false, errors: [e.message] }); }
    finally { setBusy(false); }
  }

  async function drop(c: api.Course) {
    const reason = window.prompt(`Drop ${c.code}? Optionally give a reason:`, '');
    if (reason === null) return;
    setBusy(true); setResult(null); setNotice(null);
    try { await api.dropCourse(learnerId, c.id, isStaff ? (override || reason) : reason); setNotice(`${c.code} dropped.`); await load(); }
    catch (e: any) { setResult({ success: false, errors: [e.message] }); }
    finally { setBusy(false); }
  }

  if (loadError) return <div className="reg-banner bad">{loadError}</div>;
  if (!opts) return <p>{tx('loadingRegistration')}</p>;
  if (opts.error) return <div className="reg-banner warn">{opts.message ?? tx('registrationIsNotAvailableYet')}</div>;

  const needsOverride = isStaff && windowClosed;
  const canSubmit = !busy && newIds.length > 0 && (!needsOverride || override.trim().length > 0);

  return (
    <div className="reg">
      {win && <div className={`reg-banner ${win.tone}`}>{win.text}</div>}

      <div className="reg-units">
        <strong>{units}</strong> {tx('unitsSelected')}
        {minUnits != null && <> {tx('minimum')} {minUnits}</>}
        {maxUnits != null && <> {tx('maximum')} {maxUnits}{status?.extra_units ? ` (includes ${status.extra_units} approved extra)` : ''}</>}
        {(maxUnits != null && units > maxUnits) && <span className="bad"> {tx('overTheLimit')}</span>}
        {(minUnits != null && units < minUnits) && <span className="bad"> {tx('belowTheMinimum')}</span>}
      </div>

      <h3>{tx('compulsoryCourses')}</h3>
      <table className="reg-table">
        <thead><tr><th></th><th>{tx('code')}</th><th>{tx('title')}</th><th>{tx('units')}</th><th>{tx('status')}</th><th></th></tr></thead>
        <tbody>
          {opts.compulsory_courses.map((c) => (
            <tr key={c.id}>
              <td><input type="checkbox" checked disabled /></td>
              <td>{c.code}</td><td>{c.name}</td><td>{c.credit_unit}</td>
              <td>{c.already_registered ? tx('registered') : c.is_carryover ? tx('carryoverMustRetake') : tx('required')}
                {c.prerequisite_satisfied === false && <span className="bad"> {tx('prerequisiteNotMet')}</span>}</td>
              <td>{isStaff && c.already_registered && <button disabled={busy} onClick={() => drop(c)}>{tx('dropOverride')}</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {opts.elective_groups.map((g) => {
        const rule = g.min_select != null || g.max_select != null
          ? `Choose ${g.min_select ?? 0}${g.max_select != null && g.max_select !== g.min_select ? ` to ${g.max_select}` : ''}`
          : g.choose_count != null ? `Choose exactly ${g.choose_count}` : g.choose_credit_units != null ? `Choose ${g.choose_credit_units} credit units` : '';
        const count = g.courses.filter((c) => selected.has(c.id)).length;
        return (
          <div key={g.id}>
            <h3>{g.name} <small>({rule}; {count} {tx('selected')}</small></h3>
            <table className="reg-table">
              <tbody>
                {g.courses.map((c) => (
                  <tr key={c.id}>
                    <td><input type="checkbox" checked={selected.has(c.id)} disabled={busy || (c.prerequisite_satisfied === false && !c.already_registered)} onChange={() => toggle(c.id)} /></td>
                    <td>{c.code}</td><td>{c.name}</td><td>{c.credit_unit}</td>
                    <td>{c.already_registered ? tx('registered') : c.prerequisite_satisfied === false ? <span className="bad">{tx('prerequisiteNotMet2')}</span> : ''}</td>
                    <td>{c.already_registered && <button disabled={busy} onClick={() => drop(c)}>{tx('drop')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {needsOverride && (
        <label className="reg-override">{tx('registryReasonRequiredRegistrationIs')}
          <input value={override} onChange={(e) => setOverride(e.target.value)} placeholder={tx('whyIsThisRegistrationBeing')} />
        </label>
      )}

      <button className="reg-submit" disabled={!canSubmit} onClick={submit}>{busy ? tx('working') : `Register ${newIds.length} new course(s)`}</button>

      {notice && <div className="reg-banner ok">{notice}</div>}
      {result && !result.success && (
        <div className="reg-banner bad">
          <strong>{tx('registrationWasNotSaved')}</strong>
          <ul>{(result.errors ?? []).map((e, i) => <li key={i}>{e}</li>)}</ul>
          {!!result.prerequisite_problems?.length && <p>{tx('prerequisitesMissing')} {result.prerequisite_problems.map((p: any) => `${p.code} needs ${p.requires}`).join(', ')}</p>}
          {!!result.corequisite_problems?.length && <p>{tx('coRequisitesMissing')} {result.corequisite_problems.map((p: any) => `${p.code} needs ${p.requires}`).join(', ')}</p>}
          {!!result.missing_compulsory?.length && <p>{tx('missing')} {result.missing_compulsory.map((m: any) => `${m.code}${m.is_carryover ? ' (carryover)' : ''}`).join(', ')}</p>}
        </div>
      )}

      <AmendmentPanel learnerId={learnerId} status={status} courses={allCourses.map((c) => ({ id: c.id, code: c.code, name: c.name }))} onChanged={load} />
    </div>
  );
}
