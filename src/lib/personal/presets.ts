export const PRESETS: { key: string; title: string; lead: string; rows: string[]; note?: string }[] = [
  { key: 'five_point', title: '5-point scale', lead: 'An A is worth 5 points. Used by most Nigerian universities.', rows: ['A 70-100 = 5', 'B 60-69 = 4', 'C 50-59 = 3', 'D 45-49 = 2', 'E 40-44 = 1', 'F 0-39 = 0'] },
  { key: 'four_point', title: '4-point scale', lead: 'An A is worth 4 points. Common in polytechnics and colleges.', rows: ['A 70-100 = 4', 'AB 65-69 = 3.5', 'B 60-64 = 3', 'BC 55-59 = 2.5', 'C 50-54 = 2', 'CD 45-49 = 1.5', 'D 40-44 = 1', 'F 0-39 = 0'] },
  { key: 'seven_point_8', title: '7-point scale (eight grades)', lead: 'An A is worth 7 points, with plus and minus grades.', rows: ['A 70-100 = 7', 'A- 65-69 = 6', 'B+ 60-64 = 5', 'B 55-59 = 4', 'C+ 50-54 = 3', 'C 45-49 = 2', 'D 40-44 = 1', 'F 0-39 = 0'], note: 'Letters below B are examples. Edit them under Grading rules if yours differ.' },
  { key: 'seven_point_6', title: '7-point scale (six grades)', lead: 'An A is worth 7 points, with plain letters A to F.', rows: ['A 70-100 = 7', 'B 60-69 = 6', 'C 50-59 = 5', 'D 45-49 = 4', 'E 40-44 = 3', 'F 0-39 = 0'] },
]

export const REPEAT_RULES: { value: string; title: string; text: string }[] = [
  { value: 'all_attempts', title: 'Every attempt counts', text: 'Each time you took a course, its grade stays in your CGPA. This is the default and matches how many institutions calculate it.' },
  { value: 'latest', title: 'Only the latest attempt counts', text: 'When you repeat a course, the newest grade replaces the older one.' },
  { value: 'highest', title: 'Only the highest grade counts', text: 'When you repeat a course, your best grade is the one used.' },
  { value: 'replace_on_pass', title: 'A pass replaces earlier fails', text: 'Failed attempts drop out once you pass the course. If you never pass, every attempt still counts.' },
  { value: 'average', title: 'Average of the attempts', text: 'The grade points from all attempts are averaged, and the credit units count once.' },
]

export function suggestedSession(): string {
  const now = new Date()
  const y = now.getFullYear()
  return now.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}