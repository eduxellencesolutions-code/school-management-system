import EN from './pdfLabels.en.json'

export type PdfLabels = typeof EN
export const PDF_EN: PdfLabels = EN

export function pdfLabelsFrom(t: any): PdfLabels {
  const base = PDF_EN as Record<string, string>
  const out: Record<string, string> = {}
  for (const k of Object.keys(base)) {
    try { out[k] = typeof t.has === 'function' && !t.has(k) ? base[k] : t(k) } catch { out[k] = base[k] }
  }
  return out as PdfLabels
}

export async function loadPdfLabels(locale?: string | null): Promise<PdfLabels> {
  const raw = locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '')
  const l = String(raw || '').slice(0, 2).toLowerCase()
  try {
    if (l === 'fr') return { ...PDF_EN, ...(await import('./pdfLabels.fr.json')).default, dateLocale: 'fr-FR' }
    if (l === 'es') return { ...PDF_EN, ...(await import('./pdfLabels.es.json')).default, dateLocale: 'es-ES' }
  } catch { /* fall back to English */ }
  return PDF_EN
}

export async function loadOrgPdfLabels(): Promise<PdfLabels> {
  try {
    const { createClient } = await import('@/lib/supabase/client')
    const { data } = await (createClient() as any).rpc('my_report_language')
    if (typeof data === 'string' && data) return loadPdfLabels(data)
  } catch { /* use the viewer's language */ }
  return loadPdfLabels()
}
