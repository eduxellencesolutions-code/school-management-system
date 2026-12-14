type Tr = { has: (k: string) => boolean } & ((k: string) => string)

export function labelText(
  t: Tr,
  group: 'capability' | 'feature' | 'excluded' | 'issue',
  key: string,
): string {
  if (/^[a-z0-9_.]+$/i.test(key)) {
    const path = `${group}.${key.replace(/\./g, '_')}`
    if (t.has(path)) return t(path)
  }
  return key.replace(/_/g, ' ')
}