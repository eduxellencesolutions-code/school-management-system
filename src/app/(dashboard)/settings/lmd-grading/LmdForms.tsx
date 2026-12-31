'use client'

import { useActionState } from 'react'
import { createLmdGrading, saveLmdRules } from './actions'
import { useTranslations as useTx } from 'next-intl'

type Rules = {
  ue_validation?: { min_average?: number }
  ec_eliminatory?: { enabled?: boolean; min_mark?: number }
  compensation?: { enabled?: boolean; min_ue_average?: number; semester_min_average?: number }
  component_mode?: string
}

const input = 'w-full border border-surface-200 rounded px-3 py-2 text-sm'

function Note({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null
  return <p className={state.ok ? 'text-xs text-green-600' : 'text-xs text-red-600'}>{state.message}</p>
}

export default function LmdForms({ config, locked }: { config: { id: string; rules: Rules | null } | null; locked: boolean }) {
  const tx = useTx('auto.dashboardSettingsLmdGradingLmdForms')
  const [createState, createAction, creating] = useActionState(createLmdGrading, null)
  const [saveState, saveAction, saving] = useActionState(saveLmdRules, null)
  const rules: Rules = config?.rules ?? {}

  if (!config) {
    return (
      <form action={createAction} className="card p-6 max-w-lg flex flex-col gap-4">
        <p className="text-sm text-ink">{tx('noLmdGradingIsSet')}</p>
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" name="with_mentions" className="w-4 h-4" />
          <span className="text-sm text-ink">{tx('includeMentionsPassableAssezBien')}</span>
        </label>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={creating} className="btn-primary btn">{creating ? tx('creating') : tx('createLmdGrading')}</button>
          <Note state={createState} />
        </div>
      </form>
    )
  }

  return (
    <form action={saveAction} className="card p-6 max-w-lg flex flex-col gap-5">
      <input type="hidden" name="config_id" value={config.id} />
      {locked && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded p-3">
          {tx('resultsAlreadyExistUnderThis')}
        </p>
      )}
      <fieldset disabled={locked} className="flex flex-col gap-5">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('teachingUnitPassMark20')}</label>
          <input type="number" step="0.01" min={0} max={20} name="ue_min_average" defaultValue={rules.ue_validation?.min_average ?? 10} className={input} />
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" name="ec_enabled" defaultChecked={rules.ec_eliminatory?.enabled ?? false} className="w-4 h-4" />
            <span className="text-sm font-medium text-ink">{tx('eliminatoryCourseMark')}</span>
          </label>
          <input type="number" step="0.01" min={0} max={20} name="ec_min_mark" defaultValue={rules.ec_eliminatory?.min_mark ?? 5} className={input} />
          <p className="text-xs text-ink-faint">{tx('aCourseBelowThisMark')}</p>
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" name="comp_enabled" defaultChecked={rules.compensation?.enabled ?? false} className="w-4 h-4" />
            <span className="text-sm font-medium text-ink">{tx('compensationWithinASemester')}</span>
          </label>
          <label className="block text-xs text-ink-muted">{tx('minimumSemesterAverage20')}</label>
          <input type="number" step="0.01" min={0} max={20} name="comp_sem_min" defaultValue={rules.compensation?.semester_min_average ?? 10} className={input} />
          <label className="block text-xs text-ink-muted">{tx('minimumTeachingUnitAverageTo')}</label>
          <input type="number" step="0.01" min={0} max={20} name="comp_min_ue" defaultValue={rules.compensation?.min_ue_average ?? 8} className={input} />
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('courseTotal')}</label>
          <select name="component_mode" defaultValue={rules.component_mode ?? 'weighted'} className={input}>
            <option value="weighted">{tx('weightedComponents')}</option>
            <option value="raw_sum">{tx('rawSumOfComponents')}</option>
          </select>
        </div>
      </fieldset>
      {!locked && (
        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className="btn-primary btn">{saving ? tx('saving') : tx('saveRules')}</button>
          <Note state={saveState} />
        </div>
      )}
    </form>
  )
}