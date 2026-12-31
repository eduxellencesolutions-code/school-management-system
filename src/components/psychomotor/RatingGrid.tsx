'use client'

import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

interface ClassOption {
  id: string
  name: string
}

interface Learner {
  id: string
  first_name: string
  last_name: string
  admission_number: string | null
}

interface Props {
  classes: ClassOption[]
  termId: string
}

// `name` is what is stored in the database (keep English). `key` is used for display.
const AFFECTIVE_TRAITS = [
  { key: 'punctuality', name: 'Punctuality' },
  { key: 'regularity', name: 'Regularity/Attendance' },
  { key: 'neatness', name: 'Neatness' },
  { key: 'responsibility', name: 'Responsibility' },
  { key: 'selfControl', name: 'Self-Control' },
  { key: 'cooperation', name: 'Cooperation' },
  { key: 'respect', name: 'Respect' },
  { key: 'honesty', name: 'Honesty' },
  { key: 'leadership', name: 'Leadership' },
  { key: 'initiative', name: 'Initiative' },
  { key: 'perseverance', name: 'Perseverance' },
  { key: 'attitude', name: 'Attitude to Learning' },
  { key: 'obedience', name: 'Obedience' },
  { key: 'courtesy', name: 'Courtesy' },
  { key: 'relationships', name: 'Relationship with Others' },
]

const PSYCHOMOTOR_TRAITS = [
  { key: 'handwriting', name: 'Handwriting' },
  { key: 'drawing', name: 'Drawing/Artistic Skills' },
  { key: 'practical', name: 'Practical Skills' },
  { key: 'fitness', name: 'Physical Fitness' },
  { key: 'coordination', name: 'Coordination' },
  { key: 'dexterity', name: 'Manual Dexterity' },
  { key: 'sports', name: 'Sports Participation' },
  { key: 'tools', name: 'Use of Tools/Equipment' },
  { key: 'creativity', name: 'Creativity' },
  { key: 'craftsmanship', name: 'Craftsmanship' },
]

// Ratings are stored as the English label (matches the existing `rating text` column).
const buildRATING_SCALE = (tx: (key: any) => string) => ([
  { value: 5, key: 'excellent', label: tx('excellent') },
  { value: 4, key: 'veryGood', label: tx('veryGood') },
  { value: 3, key: 'good', label: tx('good') },
  { value: 2, key: 'fair', label: tx('fair') },
  { value: 1, key: 'needsImprovement', label: tx('needsImprovement') },
])

type DomainType = 'affective' | 'psychomotor'

export default function RatingGrid({ classes, termId }: Props) {
  const tx = useTx('auto.componentsPsychomotorRatingGrid')
  const RATING_SCALE = buildRATING_SCALE(tx)
  const t = useTranslations('psy')
  const supabase = createClient()
  const [groupId, setGroupId] = useState(classes[0]?.id ?? '')
  const [domain, setDomain] = useState<DomainType>('affective')
  const [learners, setLearners] = useState<Learner[]>([])
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null)
  const [ratings, setRatings] = useState<Record<string, string>>({}) // stored trait name -> stored label
  const [loadingLearners, setLoadingLearners] = useState(false)
  const [loadingRatings, setLoadingRatings] = useState(false)
  const [savingTrait, setSavingTrait] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const traits = domain === 'affective' ? AFFECTIVE_TRAITS : PSYCHOMOTOR_TRAITS
  const scaleFor = (label?: string) => RATING_SCALE.find((s) => s.label === label)

  // Load students when class changes
  useEffect(() => {
    if (!groupId) return
    setLoadingLearners(true)
    setSelectedLearnerId(null)
    setError(null)

    supabase
      .from('learners')
      .select('id, first_name, last_name, admission_number')
      .eq('group_id', groupId)
      .eq('is_active', true)
      .order('last_name')
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError(t('loadLearnersFail'))
          setLearners([])
        } else {
          setLearners(data ?? [])
          if (data && data.length > 0) setSelectedLearnerId(data[0].id)
        }
        setLoadingLearners(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId])

  // Load this student's existing ratings for the selected domain + term
  useEffect(() => {
    if (!selectedLearnerId) {
      setRatings({})
      return
    }
    setLoadingRatings(true)
    setError(null)

    fetch(`/api/domain-ratings?learnerId=${selectedLearnerId}&termId=${termId}`)
      .then((r) => r.json())
      .then((data) => {
        const map: Record<string, string> = {}
        ;(data.ratings ?? [])
          .filter((r: { domain_type: string }) => r.domain_type === domain)
          .forEach((r: { trait_name: string; rating: string }) => {
            map[r.trait_name] = r.rating
          })
        setRatings(map)
      })
      .catch(() => setError(t('loadRatingsFail')))
      .finally(() => setLoadingRatings(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLearnerId, domain, termId])

  async function saveRating(trait: { key: string; name: string }, label: string) {
    if (!selectedLearnerId) return
    setSavingTrait(trait.name)
    setError(null)

    const res = await fetch('/api/domain-ratings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        learnerId: selectedLearnerId,
        termId,
        domainType: domain,
        traitName: trait.name,
        rating: label,
      }),
    })

    const data = await res.json()
    if (data.success) {
      setRatings((prev) => ({ ...prev, [trait.name]: label }))
    } else {
      if (data.error) console.error('Rating save error:', data.error)
      setError(t('saveFail', { trait: t(`traits.${trait.key}`) }))
    }
    setSavingTrait(null)
  }

  const selectedLearner = learners.find((l) => l.id === selectedLearnerId)

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 flex items-center gap-4 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-ink-muted">{t('class')}</label>
          <select
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className="border border-surface-200 rounded px-2 py-1.5 text-sm"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-ink-muted">{t('domain')}</label>
          <div className="flex gap-1">
            <button
              onClick={() => setDomain('affective')}
              className={`btn-sm btn ${domain === 'affective' ? 'btn-primary' : 'btn-secondary'}`}
            >
              {t('affective')}
            </button>
            <button
              onClick={() => setDomain('psychomotor')}
              className={`btn-sm btn ${domain === 'psychomotor' ? 'btn-primary' : 'btn-secondary'}`}
            >
              {t('psychomotor')}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="card p-4 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card">
          <div className="card-header">
            <h2 className="font-semibold text-sm text-ink">{t('students')}</h2>
          </div>
          {loadingLearners ? (
            <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" /> {t('loading')}
            </div>
          ) : learners.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-muted">{t('noStudents')}</div>
          ) : (
            <div className="divide-y divide-surface-100 max-h-[500px] overflow-y-auto">
              {learners.map((l) => (
                <button
                  key={l.id}
                  onClick={() => setSelectedLearnerId(l.id)}
                  className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                    selectedLearnerId === l.id
                      ? 'bg-brand-50 text-brand-700 font-medium'
                      : 'hover:bg-surface-50 text-ink'
                  }`}
                >
                  {l.last_name} {l.first_name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 card">
          <div className="card-header">
            <h2 className="font-semibold text-sm text-ink">
              {selectedLearner ? `${selectedLearner.last_name} ${selectedLearner.first_name}` : t('selectStudent')}
              {' \u2014 '}
              {domain === 'affective' ? t('affDomain') : t('psyDomain')}
            </h2>
          </div>

          {loadingRatings ? (
            <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" /> {t('loadingRatings')}
            </div>
          ) : !selectedLearnerId ? (
            <div className="p-8 text-center text-sm text-ink-muted">{t('selectToBegin')}</div>
          ) : (
            <div className="divide-y divide-surface-100">
              {traits.map((trait) => {
                const current = scaleFor(ratings[trait.name])
                return (
                  <div key={trait.key} className="px-5 py-3 flex items-center justify-between">
                    <span className="text-sm text-ink">{t(`traits.${trait.key}`)}</span>
                    <div className="flex items-center gap-1">
                      {RATING_SCALE.map((scale) => (
                        <button
                          key={scale.key}
                          onClick={() => saveRating(trait, scale.label)}
                          disabled={savingTrait === trait.name}
                          title={t(`scale.${scale.key}`)}
                          className={`btn-sm btn ${
                            ratings[trait.name] === scale.label ? 'bg-brand-100 text-brand-700' : 'btn-secondary'
                          }`}
                        >
                          {scale.value}
                        </button>
                      ))}
                      <span className="text-xs text-ink-faint w-28 text-right ml-2">
                        {current ? t(`scale.${current.key}`) : (ratings[trait.name] ?? '\u2014')}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}