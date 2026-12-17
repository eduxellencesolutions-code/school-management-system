// src/lib/site/getPublicSite.ts
// Reads the PUBLISHED website for the current hostname through get_public_site().
// The hostname only selects which published site to show; it never scopes a tenant data query.
import { cache } from 'react'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import type { PublicSite } from './types'

export const getPublicSite = cache(async (): Promise<PublicSite | null> => {
  const h = await headers()
  const host = (h.get('host') ?? '').split(':')[0].trim().toLowerCase()
  if (!host) return null
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('get_public_site', { p_hostname: host })
    if (error || !data) return null
    return data as PublicSite
  } catch {
    return null
  }
})
