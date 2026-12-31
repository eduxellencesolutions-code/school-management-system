'use client'

import { useState } from 'react';
import * as api from './api';
import { useTranslations as useTx } from 'next-intl'

type Props = {
  learnerId: string;
  status: api.RegStatus | null;
  courses: { id: string; code: string; name: string }[];
  onChanged: () => void | Promise<void>;
};

const buildLABEL = (tx: (key: any) => string): Record<string, string> => ({
  late_registration: tx('lateRegistrationOrAddDrop'),
  prerequisite_waiver: tx('prerequisiteWaiver'),
  extra_units: tx('extraCreditUnits'),
});
const buildSTATUS = (tx: (key: any) => string): Record<string, string> => ({
  pending_adviser: tx('waitingForAdviser'), pending_registry: tx('waitingForRegistry'), approved: tx('approved'), rejected: tx('rejected'), cancelled: tx('cancelled'),
});

export function AmendmentPanel({ learnerId, status, courses, onChanged }: Props) {
  const tx = useTx('auto.featuresRegistrationAmendmentPanel')
  const LABEL = buildLABEL(tx)
  const STATUS = buildSTATUS(tx)
  const [type, setType] = useState<api.RequestRow['type']>('late_registration');
  const [courseId, setCourseId] = useState('');
  const [units, setUnits] = useState(2);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      await api.requestAmendment({
        learnerId, type, reason,
        courseId: type === 'prerequisite_waiver' ? courseId : undefined,
        extraUnits: type === 'extra_units' ? units : undefined,
      });
      setReason(''); await onChanged();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  async function cancel(id: string) {
    setBusy(true); setError(null);
    try { await api.cancelAmendment(id); await onChanged(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <section className="reg-amend">
      <h3>{tx('amendmentRequests')}</h3>
      {!!status?.exceptions.length && (
        <ul className="reg-exceptions">
          {status.exceptions.map((e) => (
            <li key={e.id}>
              {e.kind === 'window' && tx('registrationWindowExtended')}
              {e.kind === 'prerequisite_waiver' && `Prerequisite waived for ${e.course_code}`}
              {e.kind === 'extra_units' && `${e.extra_units} extra credit units allowed`}
              {' '}{tx('until')} {new Date(e.expires_at).toLocaleString()}
            </li>
          ))}
        </ul>
      )}
      <table className="reg-table">
        <thead><tr><th>{tx('request')}</th><th>{tx('reason')}</th><th>{tx('status')}</th><th>{tx('notes')}</th><th></th></tr></thead>
        <tbody>
          {(status?.requests ?? []).map((r) => (
            <tr key={r.id}>
              <td>{LABEL[r.type]}{r.course_code ? ` (${r.course_code})` : ''}{r.extra_units ? ` (+${r.extra_units})` : ''}</td>
              <td>{r.reason}</td>
              <td>{STATUS[r.status] ?? r.status}</td>
              <td>{[r.adviser_note, r.registry_note].filter(Boolean).join(' / ')}</td>
              <td>{r.status.startsWith('pending') && <button disabled={busy} onClick={() => cancel(r.id)}>{tx('cancel')}</button>}</td>
            </tr>
          ))}
          {!status?.requests.length && <tr><td colSpan={5}>{tx('noRequestsThisTerm')}</td></tr>}
        </tbody>
      </table>

      <h4>{tx('newRequest')}</h4>
      <div className="reg-form">
        <select value={type} onChange={(e) => setType(e.target.value as api.RequestRow['type'])}>
          {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {type === 'prerequisite_waiver' && (
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">{tx('chooseTheCourse')}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </select>
        )}
        {type === 'extra_units' && <input type="number" min={1} value={units} onChange={(e) => setUnits(Number(e.target.value))} />}
        <textarea placeholder={tx('reasonAtLeast5Characters')} value={reason} onChange={(e) => setReason(e.target.value)} />
        <button disabled={busy || reason.trim().length < 5 || (type === 'prerequisite_waiver' && !courseId)} onClick={submit}>{tx('submitRequest')}</button>
      </div>
      {error && <div className="reg-banner bad">{error}</div>}
    </section>
  );
}
