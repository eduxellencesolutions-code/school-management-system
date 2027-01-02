import { getTranslations as getSeoTx } from 'next-intl/server'
import ProductPage from '@/components/personal/ProductPage'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('productsPostgraduateTrackerTitle'), description: tx('productsPostgraduateTrackerDesc') }
}

export default function Page() {
  return (
    <ProductPage cfg={{
      key: 'postgraduate', name: 'Postgraduate Academic Tracker', signupType: 'student', priceProduct: 'student_semester', priceUnit: 'per coursework semester report.',
      tagline: 'For postgraduate diploma, Master\'s, MPhil and PhD students: keep your coursework, research milestones, supervisors and deadlines in one place.',
      problem: 'Postgraduate programmes mix coursework and research, and the paperwork is spread across notebooks, emails and chat messages. Proposal dates slip, supervisor feedback is forgotten and nobody remembers what was agreed.',
      features: [
        'Choose your qualification and whether your programme is coursework, research or mixed.',
        'Research-only students get no made-up GPA. Coursework and mixed programmes keep their GPA and CGPA.',
        'Milestone templates for diploma projects, Master\'s theses and MPhil or PhD research that you can edit.',
        'Record dates, status, feedback, notes and files for each milestone.',
        'Record approved extensions with the reason and who approved them. The history is kept.',
        'Keep supervisors, meetings, notes, action points and the feedback you are waiting for.',
        'A dashboard of your stage, progress, key deadlines, latest feedback and next action.',
        'Flags for overdue milestones, upcoming meetings and pending feedback.',
      ],
      steps: ['Create a Student account and set up your postgraduate programme.', 'Add the template milestones that fit your programme.', 'Record supervisors, meetings and feedback as they happen.', 'Check your dashboard for what needs attention next.'],
      trigger: 'Research tracking has no separate charge. If your programme has coursework, you pay when you generate a semester GPA report.',
      freeNote: 'The tracker is a progress-management tool. It cannot approve proposals, ethical clearance, defences or awards, and supervisor details you enter are labelled student-provided.',
      extraPricing: 'Reminders appear on your dashboard. Email and SMS reminders are not available yet.',
    }} />
  )
}