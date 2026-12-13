import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hasFeature } from '@/lib/plans/gating'
import { effectivePlanFor } from '@/lib/plans/config'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export async function POST(req: NextRequest) {
  const supabase = await createClient()

  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase
    .from('users').select('organization_id, subscription_plan, role').eq('id', user.id).single()

  if (!profile?.organization_id) {
    return NextResponse.json({ error: 'Principal remarks are only available for institutions' }, { status: 403 })
  }

  const { data: org } = await supabase
    .from('organizations').select('subscription_plan, type').eq('id', profile.organization_id).single()
  const plan = effectivePlanFor(org?.type, org?.subscription_plan)

  if (!hasFeature(plan, 'aiGeneratedRemarks')) {
    return NextResponse.json(
      { error: 'AI remarks are not available on your current plan. Please upgrade.', upgrade: true },
      { status: 403 }
    )
  }

  const body = await req.json()
  const { learner_name, overall_percentage, grade, strongest_subject, weakest_subject, signatory_title, locale } = body
  const lang: 'en' | 'fr' | 'es' = locale === 'fr' || locale === 'es' ? locale : 'en'

  if (overall_percentage === undefined || !grade) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const title = signatory_title || 'Principal'

  const HF_API_KEY = process.env.HUGGINGFACE_API_KEY
  const HF_MODEL = process.env.HUGGINGFACE_MODEL ?? 'mistralai/Mistral-7B-Instruct-v0.2'

  if (!HF_API_KEY) {
    return NextResponse.json({ remark: generateTemplatePrincipalRemark(overall_percentage, lang), cached: false, source: 'template' })
  }

  const prompt = buildPrincipalPrompt({ overall_percentage, grade, strongest_subject, weakest_subject, title, lang })

  try {
    const hfRes = await fetch(
      `https://api-inference.huggingface.co/models/${HF_MODEL}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputs: prompt,
          parameters: { max_new_tokens: 90, temperature: 0.7, return_full_text: false },
        }),
        signal: AbortSignal.timeout(8000),
      }
    )

    if (!hfRes.ok) {
      return NextResponse.json({ remark: generateTemplatePrincipalRemark(overall_percentage, lang), cached: false, source: 'template_fallback' })
    }

    const hfData = await hfRes.json()
    const raw: string = hfData?.[0]?.generated_text ?? ''
    const remark = cleanRemark(raw) || generateTemplatePrincipalRemark(overall_percentage, lang)

    return NextResponse.json({ remark, cached: false, source: 'ai' })
  } catch {
    return NextResponse.json({ remark: generateTemplatePrincipalRemark(overall_percentage, lang), cached: false, source: 'template_error' })
  }
}

const LANG_NAME = { en: 'English', fr: 'French', es: 'Spanish' } as const

function buildPrincipalPrompt({
  overall_percentage, grade, strongest_subject, weakest_subject, title, lang,
}: {
  overall_percentage: number; grade: string; strongest_subject?: string; weakest_subject?: string; title: string; lang: 'en' | 'fr' | 'es'
}) {
  return `<s>[INST] Write a short, formal ${title.toLowerCase()}'s remark (2 sentences max) in ${LANG_NAME[lang]} for a student's overall term performance on a school report card. Overall score: ${overall_percentage.toFixed(0)}% (Grade ${grade}).${strongest_subject ? ` Strongest subject: ${strongest_subject}.` : ''}${weakest_subject ? ` Weakest subject: ${weakest_subject}.` : ''} Be encouraging but authoritative, addressed generally without using the student's name. Write the whole remark in ${LANG_NAME[lang]}. Just write the comment directly. [/INST]`
}

const TEMPLATES = {
  en: ['An excellent overall result this term. This standard of academic performance is highly commendable.',
       'A very good overall performance this term. Continued diligence will lead to even greater success.',
       'A satisfactory overall performance this term. Consistent effort across all subjects is encouraged.',
       'An average overall performance this term. Greater commitment to studies is advised for improved results.',
       "This term's overall performance requires significant improvement. Closer attention and additional support are strongly recommended."],
  fr: ['Un excellent résultat d\'ensemble ce trimestre. Ce niveau de performance scolaire est tout à fait remarquable.',
       'De très bons résultats d\'ensemble ce trimestre. La persévérance dans l\'effort mènera à une réussite encore plus grande.',
       'Des résultats d\'ensemble satisfaisants ce trimestre. Un effort régulier dans toutes les matières est encouragé.',
       'Des résultats d\'ensemble moyens ce trimestre. Un engagement plus fort dans le travail est conseillé pour progresser.',
       'Les résultats d\'ensemble de ce trimestre doivent s\'améliorer nettement. Une attention accrue et un soutien supplémentaire sont vivement recommandés.'],
  es: ['Un excelente resultado general este trimestre. Este nivel de rendimiento académico es muy digno de elogio.',
       'Un muy buen rendimiento general este trimestre. La constancia en el esfuerzo llevará a un éxito aún mayor.',
       'Un rendimiento general satisfactorio este trimestre. Se recomienda un esfuerzo constante en todas las asignaturas.',
       'Un rendimiento general medio este trimestre. Se aconseja un mayor compromiso con el estudio para mejorar los resultados.',
       'El rendimiento general de este trimestre necesita una mejora significativa. Se recomienda encarecidamente mayor atención y apoyo adicional.'],
} as const

function generateTemplatePrincipalRemark(percentage: number, lang: 'en' | 'fr' | 'es'): string {
  const t = TEMPLATES[lang]
  if (percentage >= 85) return t[0]
  if (percentage >= 70) return t[1]
  if (percentage >= 60) return t[2]
  if (percentage >= 50) return t[3]
  return t[4]
}

function cleanRemark(raw: string): string {
  return raw.replace(/\[INST\].*?\[\/INST\]/gs, '').replace(/^["'\s]+|["'\s]+$/g, '').replace(/\n+/g, ' ').slice(0, 300).trim()
}
