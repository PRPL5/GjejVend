import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router-dom'
import { ErrorMessage } from '@/components/Feedback'
import { Loading, Notice, pageClass, PageShell } from '@/components/ui'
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
        <ErrorMessage error={me.error} onRetry={() => void me.refetch()} />
      </main>
    )
  if (!me.data.roles?.includes('Admin'))
    return (
      <PageShell title={t('admin.forbidden.title')}>
        <Notice tone="warning">{t('admin.forbidden.body')}</Notice>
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
