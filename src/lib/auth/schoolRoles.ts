export const SCHOOL_ADMIN_ROLES = ['admin', 'school_admin', 'principal', 'proprietor']

export function isSchoolAdminRole(role: string | null | undefined): boolean {
  return !!role && SCHOOL_ADMIN_ROLES.includes(role)
}