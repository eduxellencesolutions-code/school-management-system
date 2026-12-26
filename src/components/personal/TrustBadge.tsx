import { Pill } from '@/components/personal/ui'

const MAP: Record<string, { label: string; tone: 'gray' | 'blue' | 'green' }> = {
  self_recorded: { label: 'Self-recorded', tone: 'gray' },
  evidence_attached: { label: 'Evidence attached', tone: 'blue' },
  lecturer_released: { label: 'Lecturer-released', tone: 'green' },
  institution_verified: { label: 'Institution-verified', tone: 'green' },
}

export function trustLabel(source: string): string {
  return MAP[source]?.label ?? source
}

export default function TrustBadge({ source }: { source: string }) {
  const m = MAP[source] ?? { label: source, tone: 'gray' as const }
  return <Pill tone={m.tone}>{m.label}</Pill>
}