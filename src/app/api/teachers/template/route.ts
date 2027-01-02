import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

const ORDER = ['nursery', 'primary', 'jss', 'sss']
const EXAMPLE: Record<string, [string, string]> = {
  nursery: ['Nursery 2', 'Nursery 3'],
  primary: ['Primary 5', 'Primary 6'],
  jss: ['JSS 1', 'JSS 2'],
  sss: ['SSS 1', 'SSS 2'],
}

export async function GET() {
  let a = 'Primary 5'
  let b = 'Primary 6'
  try {
    const supabase = await createClient()
    const { user } = await getAuthenticatedUser(supabase)
    if (user) {
      const { data: p } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
      if (p?.organization_id) {
        const { data: lv } = await supabase.from('school_levels').select('level_key').eq('organization_id', p.organization_id).eq('is_active', true)
        const keys = ORDER.filter((k) => ((lv ?? []) as any[]).some((r) => r.level_key === k))
        if (keys.length > 0) { a = EXAMPLE[keys[0]][0]; b = EXAMPLE[keys[0]][1] }
      }
    }
  } catch {}

  const csv = `name,email,role,class_name,subject_name
John Doe,john@school.com,class_teacher,${a},
Jane Smith,jane@school.com,subject_teacher,${a},Mathematics
Mark Johnson,mark@school.com,subject_teacher,${a},English
Sarah Williams,sarah@school.com,subject_teacher,${b},Science
`

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename=teachers_template.csv',
    },
  })
}