import { getTranslations as getSeoTx } from 'next-intl/server'
import ProductPage from '@/components/personal/ProductPage'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('productsSoloLecturerTitle'), description: tx('productsSoloLecturerDesc') }
}

export default function Page() {
  return (
    <ProductPage cfg={{
      key: 'solo_lecturer', name: 'Solo Lecturer', signupType: 'solo-lecturer', priceProduct: 'solo_lecturer_term', priceUnit: 'per academic term, per lecturer account.',
      tagline: 'Manage your courses, organise student scores, calculate grades, monitor class performance and generate professional result reports without relying on complicated spreadsheets.',
      problem: 'Lecturers still add up continuous assessment and exam scores by hand, apply grade boundaries from memory, and rebuild result sheets every term. One wrong cell can change a grade, and corrections leave no trail. Solo Lecturer works on its own, with no university subscription needed.',
      features: [
        'Create sessions, terms and several courses, each with its own students, scores and results.',
        'Add students one by one or import a CSV class list, with duplicate matric numbers flagged.',
        'Configure assessment components and weights that must add up to 100. Nothing is hard-coded.',
        'Use 5-point, 4-point or 7-point sample scales, or build your own. Scales are kept as used.',
        'Enter scores in a grid that saves automatically and flags scores above the maximum.',
        'See class average, median, highest, lowest, pass rate and grade distribution.',
        'Finalise results, then correct with a recorded reason. Earlier versions are kept.',
        'Generate course result sheets and term summaries, download CSV or print to PDF.',
        'Invite students to your class with a link or code and release finalised results to them.',
        'Students can query a result but cannot change your grade.',
      ],
      steps: ['Create an account and choose your grading scale from the setup guide.', 'Add a term, your courses and your students.', 'Enter scores and review the class analytics.', 'Finalise the course, then generate your report when you are ready.'],
      trigger: 'When you generate the final report for a term. Setup, score entry, previews and analytics are free. You do not pay per student or per course.',
      freeNote: 'After paying for a term you can regenerate its reports as often as needed at no extra charge. A new term needs a new payment.',
    }} />
  )
}