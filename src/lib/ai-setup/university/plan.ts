import { z } from 'zod'
import { campusStageSchema } from '@/lib/ai-setup/campus/campus'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
const text = (max: number, min = 1) => z.string().trim().min(min).max(max)

export const UNI_STAGE_SCHEMAS = {
  campuses: campusStageSchema,
  structure: z
    .object({
      faculties: z.array(z.object({ name: text(120, 2), code: text(20).optional() })).max(60).default([]),
      departments: z.array(z.object({ faculty: text(120), name: text(120, 2), code: text(20).optional() })).max(300).default([]),
      programmes: z
        .array(
          z.object({
            department: text(120),
            name: text(160, 2),
            code: text(20).optional(),
            degree_type: text(40).optional(),
            duration_years: z.number().int().min(1).max(10).optional(),
            min_credit_units: z.number().int().min(1).max(400).optional(),
          }),
        )
        .max(600)
        .default([]),
    })
    .refine((v) => v.faculties.length + v.departments.length + v.programmes.length > 0, { message: 'Add at least one faculty, department or programme' }),
  calendar: z.object({
    session_name: text(30, 3),
    expected_periods: z.number().int().min(1).max(12).optional(),
    terms: z.array(z.object({ name: text(40), start_date: date, end_date: date })).min(1).max(6),
    set_current: z.boolean().default(true),
  }).refine((v) => v.expected_periods == null || v.terms.length <= v.expected_periods, { message: 'More semesters than the session allows' }),
  cohorts: z.object({
    cohorts: z
      .array(z.object({ name: text(200, 2), programme: text(160), level: text(20), session: text(30, 3), term: text(40) }))
      .min(1)
      .max(300),
  }),
} as const

export type UniStage = keyof typeof UNI_STAGE_SCHEMAS
export const UNI_STAGE_ORDER: UniStage[] = ['campuses', 'structure', 'calendar', 'cohorts']
export const UNI_TITLES: Record<UniStage, string> = {
  campuses: 'Campuses',
  structure: 'Faculties, departments and programmes',
  calendar: 'Academic session and semesters',
  cohorts: 'Cohorts',
}
