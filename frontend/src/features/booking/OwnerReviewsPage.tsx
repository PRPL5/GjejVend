import { MessageSquare } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Loading, PageHeader } from '@/components/ui'
import { Stars } from '@/features/booking/ReviewForm'
import { EmptyState, ErrorMessage } from '@/components/Feedback'
import { TextAreaField } from '@/components/Field'
import {
  useOwnerReviews,
  useRespondToReview,
  type OwnerReview,
} from '@/features/booking/bookingsApi'
import { useFormat } from '@/features/booking/format'
import { ReportButton } from '@/features/moderation/ReportButton'

function ReviewItem({ review }: { review: OwnerReview }) {
  const { t } = useTranslation('bookings')
  const format = useFormat()
  const respond = useRespondToReview()
  const [reply, setReply] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    respond.mutate({ id: review.id, response: reply.trim() }, { onSuccess: () => setReply('') })
  }

  return (
    <li className="flex flex-col gap-3 border-b border-line py-6 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">{review.locationName}</span>
          <span className="text-sm text-ink-2">{format.dateTime(review.createdAt)}</span>
        </div>
        <Stars rating={review.rating} label={t('review.stars', { count: review.rating })} />
      </div>
      {review.comment && <p className="max-w-[66ch]">{review.comment}</p>}
      {review.providerResponse && (
        <p className="rounded-2xl bg-paper-2 p-3 text-ink-2">
          {t('ownerReviews.yourReply', { reply: review.providerResponse })}
        </p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <TextAreaField
          label={t('ownerReviews.reply')}
          value={reply}
          maxLength={1000}
          onChange={(e) => setReply(e.target.value)}
          required
        />
        {respond.isError && <ErrorMessage error={respond.error} />}
        <Button
          variant="secondary"
          type="submit"
          loading={respond.isPending}
          className="self-start"
        >
          {t('ownerReviews.submit')}
        </Button>
      </form>
      <div className="self-start empty:hidden">
        <ReportButton target={{ reviewId: review.id }} />
      </div>
    </li>
  )
}

export function OwnerReviewsPage() {
  const { t } = useTranslation('bookings')
  const reviews = useOwnerReviews()

  if (reviews.isPending) return <Loading />
  if (reviews.isError)
    return <ErrorMessage error={reviews.error} onRetry={() => void reviews.refetch()} />

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('ownerReviews.title')} />
      {reviews.data.length === 0 ? (
        <EmptyState icon={MessageSquare}>{t('ownerReviews.empty')}</EmptyState>
      ) : (
        <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6 py-2">
          {reviews.data.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </ul>
      )}
    </div>
  )
}
