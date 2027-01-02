import { z } from 'zod'
import { campusStageSchema } from '@/lib/ai-setup/campus/campus'

export const LEVELS = ['nursery', 'primary', 'jss', 'sss'] as const
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
const text = (max: number, min = 1) => z.string().trim().min(min).max(max)

export const K12_STAGE_SCHEMAS = {
  campuses: campusStageSchema,
  levels: z.object({ levels: z.array(z.enum(LEVELS)).min(1) }),
  calendar: z.object({
    session_name: text(30, 3),
    expected_periods: z.number().int().min(1).max(12).optional(),
    terms: z.array(z.object({ name: text(40), start_date: date, end_date: date })).min(1).max(6),
    set_current: z.boolean().default(true),
  }).refine((v) => v.expected_periods == null || v.terms.length <= v.expected_periods, { message: 'More terms than the session allows' }),
  classes: z.object({
    classes: z.array(z.object({ level: z.enum(LEVELS), name: text(60, 2), arms: z.array(text(20)).max(12).default([]) })).min(1).max(300),
  }),
  assessment: z.object({
    name: text(80),
    components: z.array(z.object({ name: text(40), max_score: z.number().positive().max(1000), weight: z.number().positive().max(100).optional() })).min(1).max(8),
  }).refine((v) => Math.abs(v.components.reduce((s, c) => s + (c.weight ?? c.max_score), 0) - 100) < 0.001, { message: 'Component weights must add up to 100' }),
  subjects: z.object({
    subjects: z.array(z.object({
      name: text(80), code: text(20).optional(),
      levels: z.array(z.enum(LEVELS)).optional(),
      classes: z.array(z.object({ name: text(60, 2), arm: text(20).optional() })).optional(),
    }).refine((s) => (s.levels?.length ?? 0) + (s.classes?.length ?? 0) > 0, { message: 'Each subject needs levels or classes' })).min(1).max(200),
    assessment_template_name: text(80).optional(),
  }),
} as const

export type K12Stage = keyof typeof K12_STAGE_SCHEMAS
export const K12_STAGE_ORDER: K12Stage[] = ['campuses', 'levels', 'calendar', 'classes', 'assessment', 'subjects']
