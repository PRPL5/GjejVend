import { ChevronRight, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ApiError } from '@/api/http'
import { EmptyState, LoadError, StatusDot, type Tone } from '@/components/Feedback'
import { buttonClass, Loading, MoreButton, PageHeader } from '@/components/ui'
import { useLotsBeingDeleted, useMyLots, type ListingStatus } from './lotsApi'

export const listingTones: Record<ListingStatus, Tone> = {
  Draft: 'muted',
  PendingReview: 'warning',
  Published: 'available',
  Suspended: 'danger',
}

export function MyLotsPage() {
  const { t } = useTranslation('listings')
  const lots = useMyLots()
  const deleting = useLotsBeingDeleted()
  const shown = lots.data?.items.filter((lot) => !deleting.includes(lot.id))
  const notAnOwnerYet =
    lots.error instanceof ApiError &&
    lots.error.status === 403 &&
    lots.error.code !== 'owner_access_removed'

  const add = (
    <Link to="/owner/listings/new" className={buttonClass('primary')}>
      <Plus aria-hidden className="size-4" />
      {t('mine.add')}
    </Link>
  )

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('mine.title')} description={t('mine.sub')} actions={add} />

      {lots.isPending ? <Loading /> : null}
      {notAnOwnerYet ? null : <LoadError query={lots} />}
      {notAnOwnerYet || shown?.length === 0 ? <EmptyState>{t('mine.empty')}</EmptyState> : null}
      {shown?.some((lot) => lot.listingStatus === 'PendingReview') ? (
        <p className="text-ink-2">{t('mine.reviewing')}</p>
      ) : null}

      {shown?.length ? (
        <ul className="flex flex-col gap-3">
          {shown.map((lot) => {
            const status = lot.listingStatus ?? 'Draft'
            return (
              <li key={lot.id}>
                <Link
                  to={`/owner/listings/${lot.id}`}
                  className="flex items-center gap-4 rounded-card bg-surface p-5 text-ink no-underline shadow-sh-1 transition-shadow hover:shadow-sh-2"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-display text-xl font-extrabold tracking-[-0.02em]">
                      {lot.name}
                    </span>
                    <span className="truncate text-sm text-ink-3">
                      {[lot.addressLine, lot.neighbourhood].filter(Boolean).join(', ')}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <StatusDot tone={listingTones[status]}>{t(`status.${status}`)}</StatusDot>
                      <span className="tabular text-sm text-ink-2">
                        {t('mine.spots', { count: lot.totalCapacity ?? 0 })}
                      </span>
                    </span>
                  </span>
                  <span className="sr-only">{t('mine.edit')}</span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-3" />
                </Link>
              </li>
            )
          })}
        </ul>
      ) : null}
      <MoreButton list={lots} />
    </div>
  )
}
