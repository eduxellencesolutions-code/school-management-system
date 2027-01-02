'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { Loader2, Trophy } from 'lucide-react'
import { RECOGNITION_LABELS } from '@/lib/leaderboard/recognitionLabels'

export default function LeaderboardCard() {
  const t = useTranslations('leaderboardCard')
  const locale = useLocale()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [recognitions, setRecognitions] = useState<any[]>([])

  useEffect(() => {
    fetch('/api/representatives/leaderboard/summary').then(r => r.json()).then(setData).finally(() => setLoading(false))
    fetch('/api/representatives/leaderboard/recognitions').then(r => r.json()).then(d => setRecognitions((d.recognitions ?? []).slice(0, 3)))
  }, [])

  if (loading) return <div className="card p-4 flex justify-center"><Loader2 className="animate-spin" size={16} /></div>
  if (!data || data.error || !data.leaderboard?.has_snapshot) {
    return (
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-1"><Trophy size={14} className="text-amber-500" /><p className="text-sm font-semibold text-ink">{t('title')}</p></div>
        <p className="text-xs text-ink-faint">{t('loading')}</p>
      </div>
    )
  }

  const lb = data.leaderboard
  const rankChangeText = lb.rank_change == null ? null
    : lb.rank_change > 0 ? (lb.rank_change > 1 ? t('movedUpPlural', { n: lb.rank_change }) : t('movedUp', { n: lb.rank_change }))
    : lb.rank_change < 0 ? (Math.abs(lb.rank_change) > 1 ? t('movedDownPlural', { n: Math.abs(lb.rank_change) }) : t('movedDown', { n: Math.abs(lb.rank_change) }))
    : t('noChange')

  const schoolsNeeded = lb.next_growth_level?.schools_needed ?? 0

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2"><Trophy size={14} className="text-amber-500" /><p className="text-sm font-semibold text-ink">{t('title')}</p></div>
        <Link href="/rep/leaderboard" className="text-xs text-brand-600 hover:underline">{t('viewFull')}</Link>
      </div>
      <p className="text-lg font-bold text-ink">🏆 {t('yourRank', { rank: lb.rank, total: lb.total_representatives })}</p>
      <p className="text-sm text-brand-600 font-semibold">{t('performancePoints', { score: lb.performance_score })}</p>
      <p className="text-xs text-ink-muted mt-1">{t('qualifyingSchools', { count: lb.qualifying_schools_count })}</p>
      {lb.next_growth_level && (
        <p className="text-xs text-ink-faint mt-1">⭐ {schoolsNeeded !== 1
          ? t('schoolsToGoPlural', { count: schoolsNeeded, label: lb.next_growth_level.label })
          : t('schoolsToGo', { count: schoolsNeeded, label: lb.next_growth_level.label })}</p>
      )}
      {lb.points_behind_next_rank != null && lb.points_behind_next_rank > 0 && (
        <p className="text-xs text-ink-faint">{t('pointsBehind', { points: lb.points_behind_next_rank })}</p>
      )}
      {rankChangeText && <p className="text-xs text-ink-faint mt-1">{rankChangeText}</p>}
      {recognitions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {recognitions.map((r: any) => {
            const info = RECOGNITION_LABELS[r.category] ?? { emoji: '⭐', label: r.category }
            return (
              <span key={r.id} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                {info.emoji} {info.label}
              </span>
            )
          })}
        </div>
      )}
      <p className="text-[10px] text-ink-faint mt-2 pt-2 border-t border-surface-100">
        {t('rankingCalculated', { date: new Date(lb.computed_at).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) })}
      </p>
    </div>
  )
}