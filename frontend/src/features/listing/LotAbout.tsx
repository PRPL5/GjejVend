import { MapPin, Star } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { useFormat } from '@/features/booking/format'
import { ReportButton } from '@/features/moderation/ReportButton'
import { useLotReviews, usePublicLot } from './lotsApi'

export function LotArrival({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const lot = usePublicLot(locationId)
  if (!lot.isSuccess) return null
  const { description, arrivalInstructions } = lot.data
  if (!description && !arrivalInstructions) return null

  return (
    <section className="flex flex-col gap-3 rounded-card bg-surface p-6 shadow-sh-1">
      {description ? <p className="text-ink-2">{description}</p> : null}
      {arrivalInstructions ? (
        <>
          <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.02em]">
            <MapPin aria-hidden className="size-5" />
            {t('public.arrival')}
          </h2>
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {arrivalInstructions
              .split(/\r?\n/)
              .map((step) => step.trim())
              .filter(Boolean)
              .map((step, index) => (
                <li key={index}>{step}</li>
              ))}
          </ol>
        </>
      ) : null}
    </section>
  )
}

const FIRST_REVIEWS = 3
const MORE_REVIEWS = 5

export function LotReviews({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const format = useFormat()
  const reviews = useLotReviews(locationId)
  const loaded = reviews.data?.items ?? []
  const total = reviews.data?.total ?? 0
  const [visible, setVisible] = useState(FIRST_REVIEWS)
  if (total === 0) return null

  function showMore() {
    const wanted = visible + MORE_REVIEWS
    setVisible(wanted)
    if (wanted > loaded.length && reviews.hasNextPage) void reviews.fetchNextPage()
  }

  return (
    <section className="rounded-card bg-surface p-6 shadow-sh-1">
      <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
        {t('public.review')}
      </h2>
      {loaded.slice(0, visible).map((review) => (
        <article
          key={review.id}
          className="flex flex-col gap-3 border-b border-line py-4 last:border-0 last:pb-0"
        >
          <p
            className="flex items-center gap-1 font-semibold"
            aria-label={t('public.stars', { count: review.rating ?? 0 })}
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Star
                key={index}
                aria-hidden
                className={`size-4 ${index < (review.rating ?? 0) ? 'fill-ink text-ink' : 'text-ink-3'}`}
              />
            ))}
            <span className="ml-2 text-sm font-normal text-ink-3">
              {format.dateTime(review.createdAt ?? '')}
            </span>
          </p>
          {review.comment ? <p>{review.comment}</p> : null}
          {review.providerResponse ? (
            <p className="rounded-2xl bg-paper-2 p-4 text-sm text-ink-2">
              <span className="font-semibold text-ink">{t('public.ownerReply')} </span>
              {review.providerResponse}
            </p>
          ) : null}
          {review.id ? (
            <div className="self-start empty:hidden">
              <ReportButton target={{ reviewId: review.id }} />
            </div>
          ) : null}
        </article>
      ))}
      {total > visible ? (
        <Button variant="secondary" className="mt-4" onClick={showMore}>
          {t('public.moreReviews')}
        </Button>
      ) : null}
    </section>
  )
}
