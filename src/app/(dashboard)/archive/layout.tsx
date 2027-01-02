import type { ReactNode } from 'react'
import InstitutionOnlyGate from '@/components/layout/InstitutionOnlyGate'

export default function Layout({ children }: { children: ReactNode }) {
  return <InstitutionOnlyGate>{children}</InstitutionOnlyGate>
}
