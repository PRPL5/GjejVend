import { BadgeCheck, Banknote, Flag, History, LayoutDashboard, Percent, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router-dom'
import { LoadError } from '@/components/Feedback'
import { Loading, pageClass, PageShell } from '@/components/ui'
import { Workspace } from '@/components/Workspace'
import { RequireSession } from '@/features/booking/RequireSession'
import { useReports, useVerifications } from './api'
import { useMe } from './usersApi'

function AdminGuard() {
  const { t } = useTranslation()
  const me = useMe()

  if (me.isPending)
    return (
      <main className={pageClass}>
        <Loading />
      </main>
    )
  if (me.isError)
    return (
      <main className={pageClass}>
        <LoadError query={me} />
      </main>
    )
  if (!me.data.roles?.includes('Admin'))
    return (
      <PageShell title={t('admin.forbidden.title')}>
        <p className="text-ink-2">{t('admin.forbidden.body')}</p>
      </PageShell>
    )
  return <AdminWorkspace />
}

function AdminWorkspace() {
  const { t } = useTranslation()
  const verifications = useVerifications('Pending').data?.total
  const reports = useReports('Open').data?.total

  return (
    <Workspace
      label={t('nav.admin')}
      links={[
        { to: '/admin', label: t('nav.overview'), Icon: LayoutDashboard, end: true },
        {
          to: '/admin/verifications',
          label: t('nav.adminVerifications'),
          Icon: BadgeCheck,
          count: verifications,
        },
        { to: '/admin/reports', label: t('nav.adminReports'), Icon: Flag, count: reports },
        { to: '/admin/payouts', label: t('nav.adminPayouts'), Icon: Banknote },
        { to: '/admin/users', label: t('nav.adminUsers'), Icon: Users },
        { to: '/admin/settings', label: t('nav.adminSettings'), Icon: Percent },
        { to: '/admin/audit', label: t('nav.adminAudit'), Icon: History },
      ]}
    >
      <Outlet />
    </Workspace>
  )
}

export function AdminLayout() {
  return (
    <RequireSession standalone>
      <AdminGuard />
    </RequireSession>
  )
}
