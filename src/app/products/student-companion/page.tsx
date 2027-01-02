import { getTranslations as getSeoTx } from 'next-intl/server'
import ProductPage from '@/components/personal/ProductPage'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('productsStudentCompanionTitle'), description: tx('productsStudentCompanionDesc') }
}

export default function Page() {
  return (
    <ProductPage cfg={{
      key: 'student', name: 'Student Academic Companion', signupType: 'student', priceProduct: 'student_semester', priceUnit: 'per semester report.',
      tagline: 'Organise your courses, record your grades, calculate GPA and CGPA, monitor carryovers and keep track of your academic journey.',
      problem: 'Students juggle scores, grade points and credit units across semesters, and CGPA rules differ between institutions and for repeated courses. Mistakes in these sums cost sleep, and old results get lost.',
      features: [
        'A short setup guide to pick your grading scale: 5-point, 4-point, 7-point or your own.',
        'Add semesters and courses, then enter a score or a letter grade. Both save automatically.',
        'Semester GPA and CGPA weighted by credit units, following the repeat rule you choose.',
        'Carryover tracker for courses you failed and have not yet passed.',
        'What-if planner: what GPA do I need to reach a target CGPA? Nothing in it changes your records.',
        'Attach result slips or screenshots privately. Each grade carries a trust label.',
        'Accept results your lecturer releases to you, or query them.',
        'Semester report with GPA, CGPA, courses, scale used and verification status.',
      ],
      steps: ['Create a Student account and pick your grading scale.', 'Add your semester and courses.', 'Enter your grades as they are released and watch your GPA update.', 'Generate the semester report when you need it.'],
      trigger: 'When you generate the report for a semester. Entering courses, seeing your GPA and CGPA, carryovers and the planner are free.',
      freeNote: 'Your CGPA to date is included in each semester report with no second charge. Regenerating the same paid semester costs nothing and every version is kept.',
    }} />
  )
}