import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { bandsText } from '@/lib/personal/bands'
import { PRESETS } from '@/lib/personal/presets'
import { chooseScaleAction, saveScaleAction, makeDefaultScaleAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function StudentGradingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.from('personal_grading_scales').select('*').is('archived_at', null).order('created_at')
  const scales = (data ?? []) as any[]
  const editing = scales.find(x => x.id === pickParam(sp, 'edit'))
  const B = '/my-academics/grading'
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Grading rules</h1><p className="page-subtitle">How scores become grades and grade points. A scale used by a generated report is locked; changes are saved as a new version.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title="Your scales">
        <div className="flex flex-col gap-3">
          {scales.map(sc => (
            <div key={sc.id} className="border border-surface-200 rounded p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ink">{sc.name} {sc.is_default && <Pill tone="blue">Default</Pill>} {sc.locked_at && <Pill tone="amber">Locked</Pill>}</p>
                <span className="flex items-center gap-3">
                  {!sc.is_default && <form action={makeDefaultScaleAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={sc.id} /><button type="submit" className="text-xs text-brand-600 hover:underline">Make default</button></form>}
                  <a href={`${B}?edit=${sc.id}`} className="text-xs text-brand-600 hover:underline">{sc.locked_at ? 'Save a new version' : 'Edit'}</a>
                </span>
              </div>
              <p className="text-xs text-ink-faint mt-1">{(sc.bands as any[]).map(b => `${b.letter} ${b.min}-${b.max} (${b.points})`).join(', ')}</p>
            </div>
          ))}
          {scales.length === 0 && <p className="text-sm text-ink-faint">No scales yet. Add a preset or create your own below.</p>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-surface-100 pt-3">
          {PRESETS.map(p => (
            <form key={p.key} action={chooseScaleAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="key" value={p.key} /><button type="submit" className="btn-secondary btn-sm btn">Add: {p.title}</button></form>
          ))}
        </div>
        <p className="text-[11px] text-ink-faint">Presets are common examples. Confirm the bands against your institution&apos;s handbook.</p>
      </Section>
      <Section title={editing ? `Edit: ${editing.name}` : 'New grading scale'} hint="One band per line: letter | minimum | maximum | grade points | outcome (pass or fail) | remark. Bands must not overlap or leave gaps of more than 1 mark.">
        <form action={saveScaleAction} className="flex flex-col gap-3">
          <input type="hidden" name="back" value={B} />
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-2 md:grid-cols-4">
            <input name="name" required defaultValue={editing?.name ?? ''} placeholder="Scale name" className="input input-sm md:col-span-2" />
            <select name="kind" defaultValue={editing?.kind ?? 'custom'} className="input input-sm"><option value="5_point">5.0 scale</option><option value="4_point">4.0 scale</option><option value="7_point">7.0 scale</option><option value="percentage">Percentage</option><option value="custom">Custom</option></select>
            <input name="max_point" type="number" step="0.01" defaultValue={editing?.max_point ?? ''} placeholder="Maximum grade point" className="input input-sm" />
          </div>
          <textarea name="bands" rows={8} required defaultValue={bandsText(editing?.bands)} className="input font-mono text-xs" placeholder={'A | 70 | 100 | 5 | pass | Excellent\nB | 60 | 69 | 4 | pass | Very good\nF | 0 | 39 | 0 | fail | Fail'} />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1">Round scores before grading
              <select name="rounding_method" defaultValue={editing?.rounding?.method ?? 'none'} className="input input-sm"><option value="none">No rounding</option><option value="half_up">Nearest (half up)</option><option value="floor">Down</option><option value="ceil">Up</option></select>
            </label>
            <label className="flex items-center gap-1">to <input name="rounding_decimals" type="number" min={0} max={2} defaultValue={editing?.rounding?.decimals ?? 0} className="input input-sm w-16" /> decimal places</label>
            <label className="flex items-center gap-1"><input type="checkbox" name="make_default" defaultChecked={!!editing?.is_default} /> Use as my default</label>
          </div>
          <div><button type="submit" className="btn-primary btn-sm btn">{editing?.locked_at ? 'Save as new version' : 'Save scale'}</button></div>
        </form>
      </Section>
    </div>
  )
}