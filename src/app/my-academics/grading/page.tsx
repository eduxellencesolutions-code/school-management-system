import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { bandsText } from '@/lib/personal/bands'
import { PRESETS } from '@/lib/personal/presets'
import { chooseScaleAction, saveScaleAction, makeDefaultScaleAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function StudentGradingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsGradingPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.from('personal_grading_scales').select('*').is('archived_at', null).order('created_at')
  const scales = (data ?? []) as any[]
  const editing = scales.find(x => x.id === pickParam(sp, 'edit'))
  const B = '/my-academics/grading'
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('gradingRules')}</h1><p className="page-subtitle">{tx('howScoresBecomeGradesAnd')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title={tx('yourScales')}>
        <div className="flex flex-col gap-3">
          {scales.map(sc => (
            <div key={sc.id} className="border border-surface-200 rounded p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ink">{sc.name} {sc.is_default && <Pill tone="blue">{tx('default')}</Pill>} {sc.locked_at && <Pill tone="amber">{tx('locked')}</Pill>}</p>
                <span className="flex items-center gap-3">
                  {!sc.is_default && <form action={makeDefaultScaleAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={sc.id} /><button type="submit" className="text-xs text-brand-600 hover:underline">{tx('makeDefault')}</button></form>}
                  <a href={`${B}?edit=${sc.id}`} className="text-xs text-brand-600 hover:underline">{sc.locked_at ? tx('saveANewVersion') : tx('edit')}</a>
                </span>
              </div>
              <p className="text-xs text-ink-faint mt-1">{(sc.bands as any[]).map(b => `${b.letter} ${b.min}-${b.max} (${b.points})`).join(', ')}</p>
            </div>
          ))}
          {scales.length === 0 && <p className="text-sm text-ink-faint">{tx('noScalesYetAddA')}</p>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-surface-100 pt-3">
          {PRESETS.map(p => (
            <form key={p.key} action={chooseScaleAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="key" value={p.key} /><button type="submit" className="btn-secondary btn-sm btn">{tx('add')} {p.title}</button></form>
          ))}
        </div>
        <p className="text-[11px] text-ink-faint">{tx('presetsAreCommonExamplesConfirm')}</p>
      </Section>
      <Section title={editing ? `Edit: ${editing.name}` : 'New grading scale'} hint="One band per line: letter | minimum | maximum | grade points | outcome (pass or fail) | remark. Bands must not overlap or leave gaps of more than 1 mark.">
        <form action={saveScaleAction} className="flex flex-col gap-3">
          <input type="hidden" name="back" value={B} />
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-2 md:grid-cols-4">
            <input name="name" required defaultValue={editing?.name ?? ''} placeholder={tx('scaleName')} className="input input-sm md:col-span-2" />
            <select name="kind" defaultValue={editing?.kind ?? 'custom'} className="input input-sm"><option value="5_point">{tx('t50Scale')}</option><option value="4_point">{tx('t40Scale')}</option><option value="7_point">{tx('t70Scale')}</option><option value="percentage">{tx('percentage')}</option><option value="custom">{tx('custom')}</option></select>
            <input name="max_point" type="number" step="0.01" defaultValue={editing?.max_point ?? ''} placeholder={tx('maximumGradePoint')} className="input input-sm" />
          </div>
          <textarea name="bands" rows={8} required defaultValue={bandsText(editing?.bands)} className="input font-mono text-xs" placeholder={'A | 70 | 100 | 5 | pass | Excellent\nB | 60 | 69 | 4 | pass | Very good\nF | 0 | 39 | 0 | fail | Fail'} />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1">{tx('roundScoresBeforeGrading')}
              <select name="rounding_method" defaultValue={editing?.rounding?.method ?? 'none'} className="input input-sm"><option value="none">{tx('noRounding')}</option><option value="half_up">{tx('nearestHalfUp')}</option><option value="floor">{tx('down')}</option><option value="ceil">{tx('up')}</option></select>
            </label>
            <label className="flex items-center gap-1">{tx('to')} <input name="rounding_decimals" type="number" min={0} max={2} defaultValue={editing?.rounding?.decimals ?? 0} className="input input-sm w-16" /> {tx('decimalPlaces')}</label>
            <label className="flex items-center gap-1"><input type="checkbox" name="make_default" defaultChecked={!!editing?.is_default} /> {tx('useAsMyDefault')}</label>
          </div>
          <div><button type="submit" className="btn-primary btn-sm btn">{editing?.locked_at ? tx('saveAsNewVersion') : tx('saveScale')}</button></div>
        </form>
      </Section>
    </div>
  )
}