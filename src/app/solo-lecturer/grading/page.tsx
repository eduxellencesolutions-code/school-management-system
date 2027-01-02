import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { seedScalesAction, saveScaleAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

function bandsText(bands: any[] | undefined): string {
  return (bands ?? []).map(b => [b.letter, b.min, b.max, b.points, b.outcome ?? '', b.remark ?? ''].join(' | ')).join('\n')
}

export default async function GradingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerGradingPage')
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data } = await c.from('personal_grading_scales').select('*').is('archived_at', null).order('created_at')
  const scales = (data ?? []) as any[]
  const editId = pickParam(sp, 'edit')
  const editing = scales.find(x => x.id === editId)
  const B = '/solo-lecturer/grading'
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('gradingRules')}</h1><p className="page-subtitle">{tx('defineHowACourseTotal')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title={tx('yourScales')} hint="Presets are examples to start from. Check them against your institution's regulations.">
        <form action={seedScalesAction}><input type="hidden" name="back" value={B} /><button type="submit" className="btn-secondary btn-sm btn">{tx('addThe50And')}</button></form>
        <div className="flex flex-col gap-4">
          {scales.map(sc => (
            <div key={sc.id} className="border border-surface-200 rounded p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ink">{sc.name} {sc.is_default && <Pill tone="blue">{tx('default')}</Pill>} {sc.locked_at && <Pill tone="amber">{tx('locked')}</Pill>}</p>
                <a href={`${B}?edit=${sc.id}`} className="text-xs text-brand-600 hover:underline">{sc.locked_at ? tx('saveANewVersion') : tx('edit')}</a>
              </div>
              <p className="text-xs text-ink-faint mt-1">{(sc.bands as any[]).map(b => `${b.letter} ${b.min}-${b.max} (${b.points})`).join(', ')}</p>
            </div>
          ))}
          {scales.length === 0 && <p className="text-sm text-ink-faint">{tx('noScalesYetAddThe')}</p>}
        </div>
      </Section>
      <Section title={editing ? `Edit: ${editing.name}` : 'New grading scale'} hint="One band per line: letter | minimum | maximum | grade points | outcome (pass or fail) | remark. Bands must not overlap or leave gaps of more than 1 mark.">
        <form action={saveScaleAction} className="flex flex-col gap-3">
          <input type="hidden" name="back" value={B} />
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-2 md:grid-cols-4">
            <input name="name" required defaultValue={editing?.name ?? ''} placeholder={tx('scaleName')} className="input input-sm md:col-span-2" />
            <select name="kind" defaultValue={editing?.kind ?? 'custom'} className="input input-sm">
              <option value="5_point">{tx('t50Scale')}</option><option value="4_point">{tx('t40Scale')}</option><option value="7_point">{tx('t70Scale')}</option><option value="percentage">{tx('percentage')}</option><option value="custom">{tx('custom')}</option>
            </select>
            <input name="max_point" type="number" step="0.01" defaultValue={editing?.max_point ?? ''} placeholder={tx('maximumGradePoint')} className="input input-sm" />
          </div>
          <textarea name="bands" rows={8} required defaultValue={bandsText(editing?.bands)} className="input font-mono text-xs" placeholder={'A | 70 | 100 | 5 | pass | Excellent\nB | 60 | 69 | 4 | pass | Very good\nF | 0 | 39 | 0 | fail | Fail'} />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1">{tx('roundTotalsBeforeGrading')}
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