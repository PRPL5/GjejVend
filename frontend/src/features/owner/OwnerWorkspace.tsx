import { Car, LayoutDashboard, SquareParking, Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Workspace } from '@/components/Workspace'
import { RequireSession } from '@/features/booking/RequireSession'

function OwnerWorkspace({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <Workspace
      label={t('nav.groups.owner')}
      links={[
        { to: '/owner', label: t('nav.overview'), Icon: LayoutDashboard, end: true },
        { to: '/owner/arrivals', label: t('bookings:nav.arrivals'), Icon: Car },
        { to: '/owner/listings', label: t('listings:nav.myLots'), Icon: SquareParking },
        { to: '/owner/reviews', label: t('bookings:nav.ownerReviews'), Icon: Star },
      ]}
    >
      {children}
    </Workspace>
  )
}

export const ownerPage = (content: ReactNode) => (
  <RequireSession standalone>
    <OwnerWorkspace>{content}</OwnerWorkspace>
  </RequireSession>
)
