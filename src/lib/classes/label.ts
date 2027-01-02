export type ClassLabelInput = { name?: string | null; arm?: string | null }

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function classLabel(c: ClassLabelInput | null | undefined): string {
  const name = (c?.name ?? '').trim()
  const arm = (c?.arm ?? '').trim()
  if (!arm) return name
  if (!name) return arm
  const lastWord = name.split(/\s+/).pop()?.toLowerCase()
  if (lastWord === arm.toLowerCase()) return name
  if (new RegExp('\\d' + escapeRegExp(arm) + '$', 'i').test(name)) return name
  return `${name} ${arm}`
}