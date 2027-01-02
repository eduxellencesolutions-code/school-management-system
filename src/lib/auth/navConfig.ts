export interface NavItem {
  key: string
  href: string
  label: string
  section: 'primary' | 'more'
  requiredPermission?: string
  superAdminOnly?: boolean
  group?: string
}

export interface NavGroup {
  key: string
  label: string
}

export const NAV_GROUPS: NavGroup[] = [
  { key: 'representatives', label: 'Representatives' },
]

export const NAV_ITEMS: NavItem[] = [
  { key: 'welcome', href: '/welcome', label: 'Welcome', section: 'primary' },
  { key: 'overview', href: '/overview', label: 'Overview', section: 'primary' },
  { key: 'schools', href: '/schools', label: 'Schools', section: 'primary', requiredPermission: 'schools.view' },
  { key: 'solo-teachers', href: '/solo-teachers', label: 'Solo Teachers', section: 'primary', requiredPermission: 'schools.view' },
  { key: 'personal-admin', href: '/personal-admin', label: 'Lecturers and Students', section: 'primary', requiredPermission: 'analytics.view' },
  { key: 'founding-institutions', href: '/founding-institutions', label: 'Founding Institutions', section: 'primary', superAdminOnly: true },
  { key: 'founding-500-admin', href: '/founding-500-admin', label: 'Founding 500', section: 'primary', superAdminOnly: true },
  { key: 'founding-500-campaign', href: '/founding-500-admin/campaign', label: 'Founding 500 Campaign', section: 'primary', superAdminOnly: true },
  { key: 'analytics', href: '/analytics', label: 'Analytics', section: 'primary', requiredPermission: 'analytics.view' },
  { key: 'support', href: '/support', label: 'Support', section: 'primary', requiredPermission: 'support.view' },
  { key: 'commissions', href: '/commissions', label: 'Commissions', section: 'more', requiredPermission: 'commissions.approve' },
  { key: 'withdrawals', href: '/withdrawals', label: 'Withdrawals', section: 'more', requiredPermission: 'commissions.approve' },
  { key: 'representatives', href: '/representatives', label: 'All Representatives', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'rep-performance', href: '/representatives/performance', label: 'Performance', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'school-portfolios', href: '/representatives/school-portfolios', label: 'School Portfolios', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'rep-followups', href: '/representatives/follow-ups', label: 'Follow-ups', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'rep-feedback', href: '/representatives/feedback', label: 'Feedback', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'rep-escalations', href: '/representatives/escalations', label: 'Escalations', section: 'more', requiredPermission: 'support.view', group: 'representatives' },
  { key: 'resources', href: '/resources', label: 'Rep Resources', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'rep-leaderboard', href: '/representatives/leaderboard', label: 'Leaderboard', section: 'more', requiredPermission: 'representatives.view', group: 'representatives' },
  { key: 'billing-ops', href: '/billing-ops', label: 'Billing Ops', section: 'more', requiredPermission: 'billing.view' },
  { key: 'class-billing', href: '/class-billing', label: 'Class Billing', section: 'more', requiredPermission: 'billing.view' },
  { key: 'billing-disputes', href: '/billing-disputes', label: 'Billing Queries', section: 'more', superAdminOnly: true },
  { key: 'gateway-tests', href: '/gateway-tests', label: 'Gateway Tests', section: 'more', requiredPermission: 'billing.view' },
  { key: 'platform-users', href: '/platform-users', label: 'Platform Users', section: 'more', requiredPermission: 'platform_users.view' },
  { key: 'security', href: '/security', label: 'Security', section: 'more', requiredPermission: 'security.dashboard.view' },
  { key: 'domains-ssl', href: '/domains-ssl', label: 'Domain SSL', section: 'more', superAdminOnly: true },
  { key: 'sender-ids', href: '/sender-ids', label: 'Sender ID Requests', section: 'more', superAdminOnly: true },
  { key: 'addons-admin', href: '/addons', label: 'Add-ons', section: 'more', superAdminOnly: true },
  { key: 'domain-health', href: '/domain-health', label: 'Domain Health', section: 'more', superAdminOnly: true },
  { key: 'audit', href: '/audit', label: 'Audit Log', section: 'more', requiredPermission: 'security.audit' },
  { key: 'platform-announcements', href: '/platform-announcements', label: 'Announcements', section: 'more', requiredPermission: 'announcements.manage' },
  { key: 'team', href: '/team', label: 'Team', section: 'more', superAdminOnly: true },
  { key: 'settings', href: '/platform-settings', label: 'Settings', section: 'more', superAdminOnly: true },
]

export interface NavAccess {
  isSuperAdmin: boolean
  permissions: string[]
}

export function canAccessNavItem(item: NavItem, access: NavAccess): boolean {
  if (access.isSuperAdmin) return true
  if (item.superAdminOnly) return false
  if (!item.requiredPermission) return true
  return access.permissions.includes(item.requiredPermission)
}

export function getVisibleNavItems(access: NavAccess): NavItem[] {
  return NAV_ITEMS.filter(item => canAccessNavItem(item, access))
}
