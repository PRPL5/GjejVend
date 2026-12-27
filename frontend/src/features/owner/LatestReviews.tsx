import { useTranslation } from 'react-i18next'
import { LoadError } from '@/components/Feedback'
import { Card, CardLink, Loading } from '@/components/ui'
import { useOwnerReviews } from '@/features/booking/bookingsApi'
import { useFormat } from '@/features/booking/format'
import { Stars } from '@/features/booking/ReviewForm'

const SHOWN = 3

export function LatestReviews() {
  const { t } = useTranslation('bookings')
  const format = useFormat()
  const reviews = useOwnerReviews()

  return (
    <Card
      title={t('ownerReviews.latest')}
      action={<CardLink to="/owner/reviews">{t('ownerReviews.openAll')}</CardLink>}
    >
      {reviews.isPending ? <Loading /> : null}
      <LoadError query={reviews} />
      {reviews.data?.items.length === 0 ? (
        <p className="text-ink-3">{t('ownerReviews.empty')}</p>
      ) : null}
      {reviews.data?.items.length ? (
        <ul className="-my-3 flex flex-col">
          {reviews.data.items.slice(0, SHOWN).map((review) => (
            <li
              key={review.id}
              className="flex flex-col gap-1 border-b border-line py-3 last:border-0"
            >
              <span className="flex items-center justify-between gap-3">
                <Stars rating={review.rating} label={t('review.stars', { count: review.rating })} />
                <span className="text-sm text-ink-3">{format.day(review.createdAt)}</span>
              </span>
              {review.comment ? <p className="line-clamp-2">{review.comment}</p> : null}
              <span className="text-sm text-ink-3">
                {review.locationName}
                {review.providerResponse ? '' : ` · ${t('ownerReviews.unanswered')}`}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}
