'use client'

import { useCallback, useEffect, useState } from 'react';
import * as api from './api';
import './registration.css';

// Registry / admin screen: registration windows and course prerequisites.
export function RegistrationSettings() {
  const [terms, setTerms] = useState<any[]>([]);
  const [windows, setWindows] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [prereqs, setPrereqs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [w, setW] = useState({ term_id: '', opens_at: '', closes_at: '', late_closes_at: '', add_drop_closes_at: '', level: '' });
  const [p, setP] = useState({ course: '', requires: '', kind: 'prerequisite' as 'prerequisite' | 'corequisite' });

  const load = useCallback(async () => {
    try {
      setError(null);
      const [t, ws, cs, ps] = await Promise.all([api.listTerms(), api.listWindows(), api.listCourses(), api.listPrerequisites()]);
      setTerms(t); setWindows(ws); setCourses(cs); setPrereqs(ps);
    } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const iso = (v: string) => (v ? new Date(v).toISOString() : null);

  async function addWindow() {
    try {
      await api.saveWindow({
        term_id: w.term_id, opens_at: iso(w.opens_at)!, closes_at: iso(w.closes_at)!,
        late_closes_at: iso(w.late_closes_at), add_drop_closes_at: iso(w.add_drop_closes_at), level: w.level || null,
      });
      setW({ term_id: '', opens_at: '', closes_at: '', late_closes_at: '', add_drop_closes_at: '', level: '' }); await load();
    } catch (e: any) { setError(e.message); }
  }
  async function addPrereq() {
    try { await api.addPrerequisite(p.course, p.requires, p.kind); setP({ ...p, course: '', requires: '' }); await load(); }
    catch (e: any) { setError(e.message); }
  }

  return (
    <div className="reg">
      {error && <div className="reg-banner bad">{error}</div>}

      <h3>Registration windows</h3>
      <p>If a term has no active window, registration stays open. Leave the late and add/drop dates empty if you do not use them.</p>
      <table className="reg-table">
        <thead><tr><th>Term</th><th>Level</th><th>Opens</th><th>Closes</th><th>Late until</th><th>Add/drop until</th><th>Active</th></tr></thead>
        <tbody>
          {windows.map((x) => (
            <tr key={x.id}>
              <td>{x.terms?.name}</td><td>{x.level ?? 'All'}</td>
              <td>{new Date(x.opens_at).toLocaleString()}</td><td>{new Date(x.closes_at).toLocaleString()}</td>
              <td>{x.late_closes_at ? new Date(x.late_closes_at).toLocaleString() : ''}</td>
              <td>{x.add_drop_closes_at ? new Date(x.add_drop_closes_at).toLocaleString() : ''}</td>
              <td><input type="checkbox" checked={x.is_active} onChange={async (e) => { try { await api.setWindowActive(x.id, e.target.checked); await load(); } catch (er: any) { setError(er.message); } }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="reg-form">
        <select value={w.term_id} onChange={(e) => setW({ ...w, term_id: e.target.value })}>
          <option value="">Term…</option>{terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input placeholder="Level (optional)" value={w.level} onChange={(e) => setW({ ...w, level: e.target.value })} />
        <label>Opens <input type="datetime-local" value={w.opens_at} onChange={(e) => setW({ ...w, opens_at: e.target.value })} /></label>
        <label>Closes <input type="datetime-local" value={w.closes_at} onChange={(e) => setW({ ...w, closes_at: e.target.value })} /></label>
        <label>Late until <input type="datetime-local" value={w.late_closes_at} onChange={(e) => setW({ ...w, late_closes_at: e.target.value })} /></label>
        <label>Add/drop until <input type="datetime-local" value={w.add_drop_closes_at} onChange={(e) => setW({ ...w, add_drop_closes_at: e.target.value })} /></label>
        <button disabled={!w.term_id || !w.opens_at || !w.closes_at} onClick={addWindow}>Add window</button>
      </div>

      <h3>Prerequisites and co-requisites</h3>
      <table className="reg-table">
        <thead><tr><th>Course</th><th>Needs</th><th>Type</th><th>Active</th></tr></thead>
        <tbody>
          {prereqs.map((x) => (
            <tr key={x.id}>
              <td>{x.course?.code} · {x.course?.title}</td><td>{x.requires?.code} · {x.requires?.title}</td><td>{x.kind}</td>
              <td><input type="checkbox" checked={x.is_active} onChange={async (e) => { try { await api.setPrerequisiteActive(x.id, e.target.checked); await load(); } catch (er: any) { setError(er.message); } }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="reg-form">
        <select value={p.course} onChange={(e) => setP({ ...p, course: e.target.value })}>
          <option value="">Course…</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
        </select>
        <select value={p.kind} onChange={(e) => setP({ ...p, kind: e.target.value as any })}>
          <option value="prerequisite">requires (already passed)</option><option value="corequisite">needs alongside (same semester)</option>
        </select>
        <select value={p.requires} onChange={(e) => setP({ ...p, requires: e.target.value })}>
          <option value="">Required course…</option>{courses.filter((c) => c.id !== p.course).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
        </select>
        <button disabled={!p.course || !p.requires} onClick={addPrereq}>Add rule</button>
      </div>
    </div>
  );
}
