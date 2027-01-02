export interface CertificateDesign {
  key: string
  label: string
  group: 'k12' | 'higher' | 'general'
  title: string
  wording: string
  accent: string
}

export const CERTIFICATE_DESIGNS: CertificateDesign[] = [
  { key: 'k12_nursery', label: 'Nursery / Early Years completion', group: 'k12', title: 'Certificate of Completion', wording: 'has successfully completed the Nursery / Early Years programme', accent: '#b45309' },
  { key: 'k12_primary', label: 'Primary School completion', group: 'k12', title: 'Primary School Completion Certificate', wording: 'has successfully completed the Primary School programme', accent: '#153a88' },
  { key: 'k12_junior_secondary', label: 'Junior Secondary School completion', group: 'k12', title: 'Junior Secondary School Certificate', wording: 'has successfully completed the Junior Secondary School programme', accent: '#0f766e' },
  { key: 'k12_senior_secondary', label: 'Senior Secondary School completion', group: 'k12', title: 'Senior Secondary School Certificate', wording: 'has successfully completed the Senior Secondary School programme', accent: '#7f1d1d' },
  { key: 'k12_general', label: 'General school graduation / completion', group: 'general', title: 'Certificate of Graduation', wording: 'has completed the requirements of {class} and graduated', accent: '#1f2937' },
  { key: 'higher_diploma', label: 'Diploma', group: 'higher', title: 'Diploma Certificate', wording: 'has satisfied the requirements for the award of the Diploma in {qualification}', accent: '#1e3a5f' },
  { key: 'higher_nd_hnd', label: 'National / Higher National Diploma', group: 'higher', title: 'Diploma Certificate', wording: 'has satisfied the requirements for the award of the Diploma in {qualification}', accent: '#14532d' },
  { key: 'higher_bachelors', label: "Bachelor's degree", group: 'higher', title: 'Degree Certificate', wording: 'has satisfied the requirements for the degree of Bachelor in {qualification}', accent: '#4c1d95' },
  { key: 'higher_pgd', label: 'Postgraduate Diploma', group: 'higher', title: 'Postgraduate Diploma Certificate', wording: 'has satisfied the requirements for the Postgraduate Diploma in {qualification}', accent: '#9a3412' },
  { key: 'higher_masters', label: "Master's degree", group: 'higher', title: 'Degree Certificate', wording: 'has satisfied the requirements for the degree of Master in {qualification}', accent: '#831843' },
  { key: 'higher_mphil', label: 'MPhil', group: 'higher', title: 'Degree Certificate', wording: 'has satisfied the requirements for the degree of Master of Philosophy in {qualification}', accent: '#134e4a' },
  { key: 'higher_doctorate', label: 'Doctoral degree', group: 'higher', title: 'Doctoral Degree Certificate', wording: 'has satisfied the requirements for the degree of Doctor of Philosophy in {qualification}', accent: '#713f12' },
  { key: 'higher_custom', label: 'Other qualification (write your own wording)', group: 'higher', title: 'Certificate of Award', wording: 'has satisfied the requirements for the award of {qualification}', accent: '#1f2937' },
]

export function designByKey(key: unknown): CertificateDesign {
  return CERTIFICATE_DESIGNS.find(d => d.key === key) ?? CERTIFICATE_DESIGNS.find(d => d.key === 'k12_general')!
}

export function fillWording(text: string, snap: Record<string, any>): string {
  const map: Record<string, string> = {
    class: String(snap.class ?? ''),
    session: String(snap.session ?? ''),
    qualification: String(snap.qualification ?? snap.class ?? ''),
    name: String(snap.name ?? ''),
  }
  return text.replace(/\{(class|session|qualification|name)\}/g, (_m, k: string) => map[k] || '').replace(/\s+/g, ' ').trim()
}
