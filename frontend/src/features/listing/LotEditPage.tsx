import { ChevronLeft, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '@/api/http'
import { EmptyState, ErrorMessage, StatusDot } from '@/components/Feedback'
import { buttonClass, Loading, Notice, PageHeader } from '@/components/ui'
import { DeleteSection } from './edit/DeleteSection'
import { DetailsSection } from './edit/DetailsSection'
import { FeaturesSection } from './edit/FeaturesSection'
import { HoursSection } from './edit/HoursSection'
import { OverridesSection } from './edit/OverridesSection'
import { PhotosSection } from './edit/PhotosSection'
import { PriceSection } from './edit/PriceSection'
import { SpacesSection } from './edit/SpacesSection'
import { SubmitSection } from './edit/SubmitSection'
import { useLot, useReviewStatus, type Lot } from './lotsApi'
import { listingTones } from './MyLotsPage'

export function LotEditPage() {
  const { t } = useTranslation('listings')
  const { locationId = '' } = useParams()
  const lot = useLot(locationId)
  const missing =
    lot.error instanceof ApiError && (lot.error.status === 404 || lot.error.status === 403)

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/owner/listings"
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-ink-2 no-underline hover:text-ink"
      >
        <ChevronLeft aria-hidden className="size-4" />
        {t('edit.back')}
      </Link>
      {lot.isPending ? <Loading /> : null}
      {missing ? <EmptyState>{t('edit.notFound')}</EmptyState> : null}
      {lot.isError && !missing ? (
        <ErrorMessage error={lot.error} onRetry={() => void lot.refetch()} />
      ) : null}
      {lot.isSuccess ? <LotEditor lot={lot.data} /> : null}
    </div>
  )
}

function LotEditor({ lot }: { lot: Lot }) {
  const { t } = useTranslation('listings')
  const status = lot.listingStatus ?? 'Draft'
  const review = useReviewStatus(lot.id)
  const notes = review.data?.requestStatus === 'Rejected' ? review.data.reviewNotes : null

  return (
    <>
      <PageHeader
        title={lot.name ?? ''}
        description={<StatusDot tone={listingTones[status]}>{t(`status.${status}`)}</StatusDot>}
        actions={
          status === 'Published' ? (
            <Link to={`/parking/${lot.id}`} className={buttonClass('secondary')}>
              <ExternalLink aria-hidden className="size-4" />
              {t('edit.view')}
            </Link>
          ) : null
        }
      />
      {status === 'Suspended' ? <Notice tone="warning">{t('edit.suspended')}</Notice> : null}
      {status === 'PendingReview' ? <Notice tone="warning">{t('edit.pending')}</Notice> : null}
      {status === 'Draft' ? <Notice tone="warning">{t('edit.draft')}</Notice> : null}
      {notes ? <Notice tone="warning">{t('edit.rejected', { notes })}</Notice> : null}

      <DetailsSection lot={lot} />
      <PriceSection locationId={lot.id} />
      <HoursSection locationId={lot.id} />
      <OverridesSection lot={lot} />
      <SpacesSection lot={lot} />
      <FeaturesSection locationId={lot.id} />
      <PhotosSection locationId={lot.id} />
      {status === 'Draft' ? <SubmitSection locationId={lot.id} /> : null}
      <DeleteSection locationId={lot.id} />
    </>
  )
}
