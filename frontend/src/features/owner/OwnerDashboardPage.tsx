import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LoadError } from '@/components/Feedback'
import { buttonClass, Loading, PageHeader } from '@/components/ui'
import { useOutcomeToast } from '@/components/useOutcomeToast'
import { useMe } from '@/features/admin/usersApi'
import { useFormat } from '@/features/booking/format'
import { total } from '@/features/earnings/days'
import { EarningsCard } from '@/features/earnings/EarningsCard'
import { FreeSpotControl } from '@/features/listing/FreeSpotControl'
import { useDailyEarnings } from './api'
import { LatestReviews } from './LatestReviews'
import { PayoutsCard } from './PayoutsCard'
import { TodayArrivals } from './TodayArrivals'

export function OwnerDashboardPage() {
  const { t } = useTranslation()
  const me = useMe()
  const roles = me.data?.roles ?? []

  return (
    <>
      <PageHeader
        title={t('owner.title')}
        actions={
          roles.includes('Provider') ? (
            <Link to="/owner/listings/new" className={buttonClass('secondary')}>
              <Plus aria-hidden className="size-4" />
              {t('listings:mine.add')}
            </Link>
          ) : null
        }
      />
      {me.isPending ? <Loading /> : null}
      <LoadError query={me} />
      {me.data && !roles.includes('Provider') ? (
        <NotAnOwner isAdmin={roles.includes('Admin')} />
      ) : null}
      {roles.includes('Provider') ? <Dashboard /> : null}
    </>
  )
}

function NotAnOwner({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useTranslation()
  return (
    <section className="flex flex-col items-start gap-6 rounded-card bg-surface p-6 shadow-sh-1 sm:p-8">
      <p className="max-w-[52ch] text-lg text-ink-2">{t('owner.notProvider')}</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/owner/listings/new" className={buttonClass('primary')}>
          {t('discover.owners.list')}
        </Link>
        {isAdmin ? (
          <Link to="/admin" className={buttonClass('secondary')}>
            {t('owner.openAdmin')}
          </Link>
        ) : null}
      </div>
    </section>
  )
}

function Dashboard() {
  const { t } = useTranslation()
  const format = useFormat()
  const daily = useDailyEarnings()

  useOutcomeToast('payouts', {
    ready: { tone: 'success', message: t('owner.payoutsReady') },
    refresh: { tone: 'warning', message: t('owner.payoutsRefresh') },
  })

  return (
    <div
      data-wide
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 max-xl:contents">
        <FreeSpotControl />
        <TodayArrivals />
        <div className="max-xl:order-last">
          <LatestReviews />
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 max-xl:contents">
        <EarningsCard
          title={t('owner.net')}
          measure="net"
          query={daily}
          facts={(days) => [
            { label: t('owner.gross'), value: format.money(total(days, 'gross'), 'EUR') },
            {
              label: t('nav.adminSettings'),
              value: format.money(total(days, 'commission'), 'EUR'),
            },
            { label: t('earnings.paidBookings'), value: String(total(days, 'paidBookings')) },
          ]}
        />
        <PayoutsCard />
      </div>
    </div>
  )
}
