import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router-dom'
import { LoadError } from '@/components/Feedback'
import { Loading, pageClass, PageShell } from '@/components/ui'
import { RequireSession } from '@/features/booking/RequireSession'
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
  return <Outlet />
}

export function AdminLayout() {
  return (
    <RequireSession standalone>
      <AdminGuard />
    </RequireSession>
  )
}
