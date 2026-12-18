import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'

const tabs = [
  { to: '/admin/verifications', key: 'nav.adminVerifications' },
  { to: '/admin/reports', key: 'nav.adminReports' },
  { to: '/admin/settings', key: 'nav.adminSettings' },
  { to: '/admin/payouts', key: 'nav.adminPayouts' },
  { to: '/admin/audit', key: 'nav.adminAudit' },
  { to: '/admin/users', key: 'nav.adminUsers' },
]

const tab = ({ isActive }: { isActive: boolean }) =>
  `inline-flex h-11 shrink-0 items-center rounded-full px-4 font-semibold whitespace-nowrap no-underline transition-colors ${
    isActive ? 'bg-ink text-surface' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'
  }`

export function AdminNav() {
  const { t } = useTranslation()
  return (
    <nav
      aria-label="Admin"
      className="-mx-4 overflow-x-auto overflow-y-hidden px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      <div className="flex min-w-max gap-1">
        {tabs.map(({ to, key }) => (
          <NavLink key={to} to={to} className={tab}>
            {t(key)}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
