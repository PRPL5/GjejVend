import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { EmptyState } from '@/components/Feedback'
import { pageClass } from '@/components/ui'
import { useSession } from '@/features/auth/session'

export function RequireSession({
  children,
  standalone = false,
}: {
  children: ReactNode
  standalone?: boolean
}) {
  const { t } = useTranslation('bookings')
  const location = useLocation()
  const signedIn = useSession((s) => s.session !== null)
  if (signedIn) return children
  const prompt = (
    <EmptyState>
      <Link to="/sign-in" state={{ from: `${location.pathname}${location.search}` }}>
        {t('signInRequired')}
      </Link>
    </EmptyState>
  )
  return standalone ? <main className={pageClass}>{prompt}</main> : prompt
}
