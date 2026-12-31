'use client'

import { useCallback, useEffect, useState } from 'react';
import * as api from './api';
import './registration.css';
import { useTranslations as useTx } from 'next-intl'

const buildLABEL = (tx: (key: any) => string): Record<string, string> => ({
  late_registration: tx('lateRegistrationAddDrop'), prerequisite_waiver: tx('prerequisiteWaiver'), extra_units: tx('extraCreditUnits'),
});

// role="adviser": requests waiting for the adviser. role="registry": requests the adviser has already approved.
export function AmendmentQueue({ role }: { role: 'adviser' | 'registry' }) {
  const tx = useTx('auto.featuresRegistrationAmendmentQueue')
  const LABEL = buildLABEL(tx)
  const [rows, setRows] = useState<api.QueueRow[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [days, setDays] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setError(null); setRows(await api.listQueue(role === 'adviser' ? 'pending_adviser' : 'pending_registry')); }
    catch (e: any) { setError(e.message); }
  }, [role]);
  useEffect(() => { void load(); }, [load]);

  async function decide(id: string, approve: boolean) {
    setBusyId(id); setError(null);
    try {
      if (role === 'adviser') await api.adviserDecide(id, approve, notes[id]);
      else await api.registryDecide(id, approve, notes[id], days[id]);
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusyId(null); }
  }

  return (
    <div className="reg">
      <h3>{role === 'adviser' ? tx('requestsWaitingForAdviserApproval') : tx('requestsWaitingForRegistryDecision')}</h3>
      {error && <div className="reg-banner bad">{error}</div>}
      <table className="reg-table">
        <thead><tr><th>{tx('student')}</th><th>{tx('request')}</th><th>{tx('reason')}</th>{role === 'registry' && <th>{tx('adviserNote')}</th>}<th>{tx('note')}</th>{role === 'registry' && <th>{tx('validDays')}</th>}<th></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.learners ? `${r.learners.first_name} ${r.learners.last_name}` : tx('student')}</td>
              <td>{LABEL[r.request_type] ?? r.request_type}{r.tertiary_courses ? ` (${r.tertiary_courses.code})` : ''}{r.extra_units ? ` (+${r.extra_units})` : ''}</td>
              <td>{r.reason}</td>
              {role === 'registry' && <td>{r.adviser_note}</td>}
              <td><input value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} placeholder={tx('requiredToReject')} /></td>
              {role === 'registry' && <td><input type="number" min={1} max={90} value={days[r.id] ?? ''} onChange={(e) => setDays({ ...days, [r.id]: Number(e.target.value) })} placeholder="default" style={{ width: 70 }} /></td>}
              <td>
                <button disabled={busyId === r.id} onClick={() => decide(r.id, true)}>{tx('approve')}</button>{' '}
                <button disabled={busyId === r.id} onClick={() => decide(r.id, false)}>{tx('reject')}</button>
              </td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7}>{tx('nothingWaiting')}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
