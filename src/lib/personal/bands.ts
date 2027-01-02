export function parseBands(text: string) {
  const out: { letter: string; min: number; max: number; points: number; outcome: string; remark: string | null }[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const parts = (line.includes('|') ? line.split('|') : line.split(',')).map(x => x.trim())
    if (parts.length < 4) throw new Error(`Each band needs: letter, minimum, maximum, grade points. Problem line: "${line}"`)
    const [letter, min, max, points, outcome, ...rest] = parts
    const mn = Number(min), mx = Number(max), pt = Number(points)
    if (!letter || [mn, mx, pt].some(x => !Number.isFinite(x))) throw new Error(`Minimum, maximum and grade points must be numbers. Problem line: "${line}"`)
    out.push({ letter, min: mn, max: mx, points: pt, outcome: outcome || (pt > 0 ? 'pass' : 'fail'), remark: rest.join(', ') || null })
  }
  if (out.length === 0) throw new Error('Add at least one grade band.')
  return out
}

export function bandsText(bands: any[] | undefined): string {
  return (bands ?? []).map(b => [b.letter, b.min, b.max, b.points, b.outcome ?? '', b.remark ?? ''].join(' | ')).join('\n')
}