'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  User, Building, Users, BookOpen, FileText,
  CreditCard, Wallet, LogOut, Bell, Shield, MessageSquare, Calendar, Globe, Palette, Newspaper, UserPlus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface Props {
  isInstitution: boolean
  isAdmin: boolean
  isTertiary?: boolean
}

type Item = { key: string; href: string; icon: any; label?: string }

export default function SettingsSidebar({ isInstitution, isAdmin, isTertiary = false }: Props) {
  const t = useTranslations('settingsNav')
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const items: Item[] = [
    { key: 'profile', href: '/settings', icon: User },
    { key: 'account', href: '/settings/account', icon: Shield },
    { key: 'notifications', href: '/settings/notifications', icon: Bell },
  ]

  if (isInstitution && isAdmin) {
    items.push(
      { key: 'institution', href: '/settings/institution', icon: Building }, { key: 'schoolProfile', href: '/settings/school-profile', icon: Building, label: isTertiary ? 'Institution profile' : 'School profile' },
      { key: 'domains', href: '/settings/domains', icon: Globe },
      { key: 'branding', href: '/settings/branding', icon: Palette },
      { key: 'website', href: '/settings/website', icon: Newspaper },
      { key: 'teachers', href: '/settings/teachers', icon: Users },
      { key: 'staffInvitations', href: '/settings/staff-invitations', icon: UserPlus },
      { key: 'remarks', href: '/settings/remarks', icon: MessageSquare },
    )
  }

  items.push(
    { key: 'templates', href: '/settings/templates', icon: FileText },
    { key: 'subjects', href: '/settings/subjects', icon: BookOpen },
    ...(isInstitution && !isAdmin ? [] : [
      { key: 'academic', href: '/settings/academic', icon: Calendar },
      ...(isTertiary ? [{ key: 'tertiaryGrading', href: '/settings/tertiary-grading', icon: Calendar }] : []),
      { key: 'billing', href: '/settings#billing', icon: CreditCard },
      ...(isInstitution ? [{ key: 'wallet', href: '/settings/wallet', icon: Wallet }] : []),
        ...(isInstitution ? [{ key: 'senderIds', href: '/settings/sender-ids', icon: MessageSquare }] : []),
    ]),
  )

  const handleLogout = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (response.ok) {
        localStorage.clear()
        router.push('/login')
        router.refresh()
      } else {
        await supabase.auth.signOut()
        localStorage.clear()
        router.push('/login')
      }
    } catch (error) {
      console.error('Logout error:', error)
      try {
        await supabase.auth.signOut()
        localStorage.clear()
        router.push('/login')
      } catch (err) {
        window.location.href = '/login'
      }
    }
  }

  return (
    <div className="w-64 flex-shrink-0">
      <div className="card p-2">
        <nav className="flex flex-col gap-0.5">
          {items.map((item) => {
            const isActive = item.href === '/settings'
              ? pathname === '/settings'
              : pathname?.startsWith(item.href.split('#')[0] + '/') || pathname === item.href.split('#')[0]

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-700 font-medium'
                    : 'text-ink-muted hover:bg-surface-50 hover:text-ink'
                }`}
              >
                <item.icon size={16} className={isActive ? 'text-brand-500' : 'text-ink-faint'} />
                {item.label ?? t(item.key)}
              </Link>
            )
          })}

          <div className="border-t border-surface-200 mt-2 pt-2">
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors text-red-600 hover:bg-red-50 w-full"
            >
              <LogOut size={16} className="text-red-500" />
              {t('logout')}
            </button>
          </div>
        </nav>
      </div>
    </div>
  )
}
