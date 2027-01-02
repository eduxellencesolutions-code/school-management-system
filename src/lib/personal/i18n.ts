import { getTranslations } from 'next-intl/server'

type T = { (k: string): string; has: (k: string) => boolean; raw: (k: string) => unknown }

// Looks up the "personal" message namespace and falls back to the English text passed in.
export async function getPersonalT() {
  const t = (await getTranslations()) as unknown as T
  const text = (key: string, fallback: string): string => {
    const k = `personal.${key}`
    return t.has(k) ? t(k) : fallback
  }
  const list = (key: string, fallback: string[]): string[] => {
    const k = `personal.${key}`
    if (!t.has(k)) return fallback
    const v = t.raw(k)
    return Array.isArray(v) ? v.map(String) : fallback
  }
  return { text, list }
}